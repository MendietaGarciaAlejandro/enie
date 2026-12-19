import { type Anotacion, type Sugerencia } from "./comprobador.ts";
import { modulosDisponibles, revisar, type Entorno } from "./compilador.ts";
import type { ErrorEnie } from "./errores.ts";
import { normalizar } from "./lexico.ts";

/** Lo que un editor necesita saber de un programa mientras se escribe. No ejecuta nada. */

export interface Analisis { errores: ErrorEnie[]; anotaciones: Anotacion[] }

export function analizar(id: string, entorno: Entorno): Analisis {
  const anotaciones: Anotacion[] = [];
  const { errores } = revisar(id, entorno, { anotar: (a) => anotaciones.push(a) });
  return { errores, anotaciones };
}

/** Qué hay en una posición; línea y columna se cuentan desde 1. */
export function buscar({ anotaciones }: Analisis, linea: number, columna: number): Anotacion | undefined {
  // Si hay varias, la última es la más completa: una llamada se anota después que su nombre.
  return anotaciones.findLast((a) => a.pos.linea === linea && columna >= a.pos.columna && columna <= a.pos.columna + a.largo);
}

const CLAVES = ["variable", "constante", "función", "devolver", "si", "sino", "mientras", "para", "repetir", "romper", "continuar", "estructura",
  "interfaz", "enumeración", "ampliar", "según", "usar", "exportar", "verdadero", "falso", "nulo", "intentar", "capturar", "finalmente", "lanzar", "producir", "este"];
const MARCA = "marca_del_cursor";

/**
 * Qué se puede escribir donde está el cursor. Pone un nombre inventado en su lugar, revisa el
 * programa y mira qué habría valido allí.
 */
export function completar(id: string, entorno: Entorno, linea: number, columna: number): Sugerencia[] {
  const s = normalizar(entorno.leer(id) ?? "");
  const cursor = s.split("\n").slice(0, linea - 1).reduce((n, l) => n + l.length + 1, 0) + columna - 1;
  const antes = s.slice(0, cursor), enLinea = antes.slice(antes.lastIndexOf("\n") + 1);
  if (/^\s*usar\b[^"]*"[^"]*$/.test(enLinea)) return modulosDisponibles(entorno).map((nombre) => ({ nombre, clase: "modulo", detalle: "" }));

  const escrito = /[\p{L}\p{N}_]*$/u.exec(antes)![0], inicio = antes.slice(0, cursor - escrito.length);
  if (/^\d/.test(escrito) || /\d\.$/.test(inicio)) return [];
  const despues = s.slice(cursor).replace(/^[\p{L}\p{N}_]*/u, "");
  const tras = inicio.trimEnd().at(-1), esMiembro = tras === "." && !inicio.trimEnd().endsWith("..");

  // A medio escribir, a la línea le puede faltar algo para ser correcta: un caso, un bloque…
  for (const resto of ["", " => nulo", " {}"]) {
    let r: Sugerencia[] | undefined;
    const { sintaxisCorrecta } = revisar(id, { ...entorno, leer: (x) => (x === id ? inicio + MARCA + resto + despues : entorno.leer(x)) }, { marca: MARCA, sugerir: (x) => { r ??= x; } });
    if (!sintaxisCorrecta) continue;
    if (!r) return [];
    return esMiembro || r.some((x) => x.clase === "caso" || x.clase === "tipo" && !r!.some((y) => y.clase === "funcion")) ? r : [...r, ...CLAVES.map((nombre): Sugerencia => ({ nombre, clase: "clave", detalle: "" }))];
  }
  if (esMiembro) return [];
  // Con el programa a medias, al menos los nombres que ya aparecen en él.
  const nombres = new Set([...CLAVES, ...(s.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? [])]);
  nombres.delete(escrito);
  return [...nombres].map((nombre) => ({ nombre, clase: CLAVES.includes(nombre) ? "clave" : "variable", detalle: "" }));
}
