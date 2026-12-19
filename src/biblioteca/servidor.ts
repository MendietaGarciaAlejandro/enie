import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import type { SQL } from "../ejecucion/runtime.ts";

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

export const datos: Biblioteca = {
  firmas: `
estructura Conexión {
  /* Devuelve las filas */
  suspende función consultar(consulta: SQL): Lista<Cualquiera>
  /* Cambia datos y devuelve cuántas filas */
  suspende función ejecutar(consulta: SQL): Número
  /* O se guardan todos los cambios del bloque, o ninguno */
  suspende función transacción(bloque: () => Nada)
  /* Cierra la base de datos */
  función cerrar()
}
/* Abre una base de datos SQLite. Con ":memoria:" no se guarda en disco. */
función abrir(ruta: Texto): Conexión
`,
  crear: ($) => ({
    abrir(ruta: string) {
      const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
      const bd = new DatabaseSync(ruta === ":memoria:" ? ":memory:" : ruta);
      const preparar = (c: SQL) => ({
        orden: bd.prepare(c.textos.join("?")),
        valores: c.valores.map((v) => {
          if (v == null) return null;
          if (typeof v === "boolean") return Number(v);
          if (typeof v === "number" || typeof v === "string") return v;
          if (v instanceof $.Decimal || (v instanceof $.Caso && !v.valores.length)) return v.toString();
          // Una estructura que se lee desde un texto también se guarda como texto.
          if ((v as { constructor?: { $desde?: unknown } }).constructor?.$desde) return $.aTexto(v);
          throw new ErrorEjecucion(`No se puede guardar ${$.aTexto(v)} en una base de datos`);
        }),
      });
      const enSql = <T>(f: () => T): T => {
        try { return f(); } catch (e) {
          if (e instanceof ErrorEjecucion) throw e;
          throw new ErrorEjecucion(`La base de datos no acepta la consulta: ${(e as Error).message}`, e);
        }
      };
      return {
        consultar: (c: SQL) => enSql(() => {
          const { orden, valores } = preparar(c);
          const filas = orden.all(...valores);
          for (const f of filas) $.filas.add(f);
          return filas;
        }),
        ejecutar: (c: SQL) => enSql(() => { const { orden, valores } = preparar(c); return Number(orden.run(...valores).changes); }),
        /** O se guardan todos los cambios del bloque, o ninguno. */
        *transaccion(bloque: unknown) {
          bd.exec("BEGIN");
          let bien = false;
          try { yield* $.llamar(bloque); bd.exec("COMMIT"); bien = true; } finally { if (!bien) bd.exec("ROLLBACK"); }
          return null;
        },
        cerrar: () => { bd.close(); return null; },
      };
    },
  }),
};
