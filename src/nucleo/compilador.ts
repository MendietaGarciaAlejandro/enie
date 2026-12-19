import type { Sent } from "./arbol.ts";
import { FECHAS } from "../biblioteca/fechas.ts";
import { Comprobador, propagar, type Exportados } from "./comprobador.ts";
import { ErroresCompilacion, ErrorEnie, parecido } from "./errores.ts";
import { generar, type CodigoModulo, type Opciones } from "./generador.ts";
import { sinTildes } from "./lexico.ts";
import { analizarSintaxis } from "./sintaxis.ts";

export interface Entorno {
  /** Código de un archivo, o `undefined` si no existe. */
  leer(id: string): string | undefined;
  /** Identifica el archivo `ruta` visto desde el módulo `desde`. */
  resolver(desde: string, ruta: string): string;
  /** Firmas de cada biblioteca: "ñ/musica" → "función nota(…)". */
  firmas: Record<string, string>;
  /** Bibliotecas que existen, pero no en este entorno. */
  ausentes?: Record<string, string>;
}
export interface Modulo extends CodigoModulo { id: string }
export interface Programa { modulos: Modulo[]; entrada: string; externos: string[]; bibliotecas: string[] }

/** Bibliotecas escritas en Ñ: se compilan con el programa, como un archivo más. */
const ESCRITAS: Record<string, string> = { "ñ/fechas": FECHAS };

const firmasListas = new Map<string, Exportados>();
function exportaBiblioteca(id: string, firmas: string): Exportados {
  let e = firmasListas.get(firmas);
  if (!e) firmasListas.set(firmas, e = new Comprobador(id, true).declararFirmas(firmas));
  return e;
}

export function compilar(entrada: string, entorno: Entorno, opciones: Opciones = {}): Programa {
  const hechos = new Map<string, Exportados>();
  const arboles: { id: string; arbol: Sent[] }[] = [];
  const enCurso: string[] = [];
  const externos = new Set<string>(), bibliotecas = new Set<string>();
  const comprobadores: Comprobador[] = [];
  const errores = () => comprobadores.flatMap((c) => c.errores);

  const fallo = (modulo: string, e: ErrorEnie): never => {
    e.modulo = modulo;
    throw new ErroresCompilacion([...errores(), e]);
  };

  function modulo(id: string, fuente: string): void {
    enCurso.push(id);
    let arbol: Sent[];
    try { arbol = analizarSintaxis(fuente); } catch (e) {
      if (e instanceof ErrorEnie) return fallo(id, e);
      throw e;
    }
    for (const s of arbol) {
      if (s.k !== "usar") continue;
      if (s.modulo === "js" || s.modulo.startsWith("js:")) { s.id = s.modulo; externos.add(s.modulo); continue; }
      const nombre = sinTildes(s.modulo);
      if (Object.hasOwn(entorno.firmas, nombre)) {
        s.id = nombre;
        bibliotecas.add(nombre);
        hechos.set(nombre, exportaBiblioteca(nombre, entorno.firmas[nombre]));
        continue;
      }
      if (Object.hasOwn(ESCRITAS, nombre)) {
        s.id = nombre;
        if (!hechos.has(nombre)) modulo(nombre, ESCRITAS[nombre]);
        continue;
      }
      const ausente = entorno.ausentes?.[nombre];
      if (ausente) fallo(id, new ErrorEnie(`"${s.modulo}" no está disponible aquí`, s.pos, ausente));
      if (!s.modulo.startsWith(".")) {
        const p = parecido(nombre, [...Object.keys(entorno.firmas), ...Object.keys(ESCRITAS)]);
        fallo(id, new ErrorEnie(`No existe el módulo "${s.modulo}"`, s.pos, p ? `¿Querías decir "${p}"?` : `Para usar un archivo tuyo: usar "./${s.modulo}"`));
      }
      s.id = entorno.resolver(id, s.modulo);
      if (hechos.has(s.id)) continue;
      if (enCurso.includes(s.id)) fallo(id, new ErrorEnie(`"${s.modulo}" ya está usando este archivo, y no pueden usarse el uno al otro`, s.pos, "Mueve lo que comparten a un tercer archivo"));
      const f = entorno.leer(s.id);
      if (f === undefined) fallo(id, new ErrorEnie(`No encuentro el archivo "${s.modulo}"`, s.pos));
      modulo(s.id, f!);
    }
    const c = new Comprobador(id);
    c.comprobar(arbol, (m) => hechos.get(m)!);
    comprobadores.push(c);
    hechos.set(id, c.exporta);
    arboles.push({ id, arbol });
    enCurso.pop();
  }

  const fuente = entorno.leer(entrada);
  if (fuente === undefined) throw new Error(`No encuentro el archivo ${entrada}`);
  modulo(entrada, fuente);
  propagar(comprobadores);
  if (errores().length) throw new ErroresCompilacion(errores());
  return {
    entrada, externos: [...externos], bibliotecas: [...bibliotecas],
    modulos: arboles.map(({ id, arbol }) => ({ id, ...generar(arbol, opciones) })),
  };
}
