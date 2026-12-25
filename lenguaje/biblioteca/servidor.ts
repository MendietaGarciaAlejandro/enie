import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { StatementSync } from "node:sqlite";
import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import { Hilo, type Gen } from "../ejecucion/hilos.ts";
import type { SQL } from "../ejecucion/runtime.ts";
import { conectar, esServidor, motorDe, type Cliente, type Valor } from "./servidores.ts";

/** Bibliotecas que necesitan Node: no existen en el navegador. */

export const archivos: Biblioteca = {
  firmas: `
/* El texto de un archivo */
función leer(ruta: Texto): Texto
/* Guarda un texto en un archivo. Si ya existe, lo cambia entero */
función escribir(ruta: Texto, contenido: Texto)
/* Si hay un archivo en esa ruta */
función existe(ruta: Texto): Lógico
`,
  crear: () => ({
    leer: (r: string) => { if (!existsSync(r)) throw new ErrorEjecucion(`No existe el archivo ${r}`); return readFileSync(r, "utf8"); },
    escribir: (r: string, c: string) => { writeFileSync(r, c); return null; },
    existe: existsSync,
  }),
};

const OTRA = "Ya hay una transacción en marcha: no puede empezar otra hasta que acabe";

export const datos: Biblioteca = {
  firmas: `
estructura Conexión {
  /* sqlite, postgresql o mysql: por si una consulta se escribe distinta en cada una. */
  motor: Texto
  /* Devuelve las filas */
  suspende función consultar(consulta: SQL): Lista<Cualquiera>
  /* Cambia datos y devuelve cuántas filas */
  suspende función ejecutar(consulta: SQL): Número
  /* O se guardan todos los cambios del bloque, o ninguno */
  suspende función transacción(bloque: () => Nada)
  /* Cierra la base de datos */
  función cerrar()
}
/* Abre una base de datos: un archivo de SQLite, o un servidor con postgres://usuario:contraseña@servidor/base o mysql://… Con ":memoria:" no se guarda en disco. */
suspende función abrir(ruta: Texto): Conexión
`,
  crear: ($) => {
    /** Un valor de Ñ como lo entiende una base de datos. Los lógicos, cada una a su manera. */
    const preparar = (v: unknown): Valor => {
      if (v == null) return null;
      if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") return v;
      if (v instanceof $.Decimal || (v instanceof $.Caso && !v.valores.length)) return v.toString();
      // Una estructura que se lee desde un texto también se guarda como texto.
      if ((v as { constructor?: { $desde?: unknown } }).constructor?.$desde) return $.aTexto(v);
      throw new ErrorEjecucion(`No se puede guardar ${$.aTexto(v)} en una base de datos`);
    };
    const noAcepta = (e: unknown) => (e instanceof ErrorEjecucion ? e : new ErrorEjecucion(`La base de datos no acepta la consulta: ${(e as Error).message}`, e));
    const marcar = (filas: object[]) => { for (const f of filas) $.filas.add(f); return filas; };

    /** Un archivo. Contesta en el acto, así que nadie espera. */
    const deArchivo = (ruta: string) => {
      const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
      const bd = new DatabaseSync(ruta === ":memoria:" ? ":memory:" : ruta);
      const enSql = <T>(f: (orden: StatementSync, valores: (null | string | number)[]) => T) => (c: SQL): T => {
        const valores = c.valores.map((v) => { const x = preparar(v); return typeof x === "boolean" ? Number(x) : x; });
        try { return f(bd.prepare(c.textos.join("?")), valores); } catch (e) { throw noAcepta(e); }
      };
      return {
        motor: "sqlite",
        consultar: enSql((o, v) => marcar(o.all(...v) as object[])),
        ejecutar: enSql((o, v) => Number(o.run(...v).changes)),
        *transaccion(bloque: unknown) {
          if (bd.isTransaction) throw new ErrorEjecucion(OTRA);
          bd.exec("BEGIN");
          let bien = false;
          try { yield* $.llamar(bloque); bd.exec("COMMIT"); bien = true; } finally { if (!bien && bd.isTransaction) bd.exec("ROLLBACK"); }
          return null;
        },
        cerrar: () => { bd.close(); return null; },
      };
    };

    /** Un servidor. Cada transacción va por su propia conexión, y la usa todo lo que se pida desde su hilo. */
    const deServidor = async (ruta: string) => {
      const servidor = await conectar($, ruta), SUYA = Symbol("transacción");
      type Suya = { cliente: Cliente; viva: boolean };
      const suya = () => { const t = Hilo.actual?.datos[SUYA] as Suya | undefined; return t?.viva ? t : undefined; };
      const pedir = async (c: SQL) => {
        const cliente = suya()?.cliente ?? servidor, valores = c.valores.map(preparar);
        try { return await cliente.pedir(c.textos, valores); } catch (e) { throw noAcepta(e); }
      };
      return {
        motor: motorDe(ruta),
        consultar: async (c: SQL) => marcar((await pedir(c)).filas),
        ejecutar: async (c: SQL) => (await pedir(c)).cuantas,
        *transaccion(bloque: unknown): Gen {
          if (suya()) throw new ErrorEjecucion(OTRA);
          const hilo = Hilo.actual!, cliente = (yield servidor.apartar()) as Awaited<ReturnType<typeof servidor.apartar>>, t: Suya = { cliente, viva: true };
          let bien = false;
          try {
            yield cliente.pedir(["BEGIN"], []);
            hilo.datos[SUYA] = t;
            yield* $.llamar(bloque);
            yield cliente.pedir(["COMMIT"], []);
            bien = true;
          } finally {
            t.viva = false;
            delete hilo.datos[SUYA];
            // Aunque el hilo se haya cancelado y ya no pueda esperar, la conexión se deshace antes de que la use otro.
            if (bien) cliente.soltar(false); else void cliente.pedir(["ROLLBACK"], []).then(() => cliente.soltar(false), () => cliente.soltar(true));
          }
          return null;
        },
        cerrar: () => { servidor.cerrar(); return null; },
      };
    };

    return {
      abrir(ruta: string) {
        if (esServidor(ruta)) return deServidor(ruta);
        if (/^[a-z]+:\/\//i.test(ruta)) throw new ErrorEjecucion(`No sé abrir «${ruta.slice(0, ruta.indexOf(":"))}»: puede ser postgres://, mysql:// o un archivo`);
        return deArchivo(ruta);
      },
    };
  },
};
