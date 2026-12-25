import { type Anotacion, type Sugerencia } from "./comprobador.ts";
import { modulosDisponibles, revisar, type Entorno } from "./compilador.ts";
import type { ErrorEnie } from "./errores.ts";
import { normalizar, sinTildes } from "./lexico.ts";
import { ACORDES, EFECTOS_DISPONIBLES, ESCALAS, MUESTRAS, SINTES } from "../biblioteca/musica.ts";

/** Lo que un editor necesita saber de un programa mientras se escribe. No ejecuta nada. */

export interface Analisis { errores: ErrorEnie[]; anotaciones: Anotacion[]; /** Las que usa el programa, también a través de otros archivos. */ bibliotecas: ReadonlySet<string> }

export function analizar(id: string, entorno: Entorno): Analisis {
  const anotaciones: Anotacion[] = [];
  const { errores, bibliotecas } = revisar(id, entorno, { anotar: (a) => anotaciones.push(a) });
  return { errores, anotaciones, bibliotecas };
}

/** Qué hay en una posición; línea y columna se cuentan desde 1. */
export function buscar({ anotaciones }: Analisis, linea: number, columna: number): Anotacion | undefined {
  // Si hay varias, la última es la más completa: una llamada se anota después que su nombre.
  return anotaciones.findLast((a) => a.pos.linea === linea && columna >= a.pos.columna && columna <= a.pos.columna + a.largo);
}

/** Las palabras del lenguaje, con un ejemplo y lo que hacen. */
const CLAVES: Record<string, [ejemplo: string, que: string]> = {
  variable: ["variable puntos = 0", "Guarda un valor con un nombre, y se puede cambiar"],
  constante: ["constante nombre = \"Ana\"", "Guarda un valor con un nombre, que siempre será ese"],
  función: ["función doble(n: Número): Número { devolver n * 2 }", "Crea una orden nueva"],
  devolver: ["devolver n * 2", "Termina la función y da ese valor"],
  si: ["si puntos > 10 { … } sino { … }", "Hace algo solo si se cumple una condición. Como valor: si a entonces b sino c"],
  sino: ["si puntos > 10 { … } sino { … }", "Lo que se hace si no se cumple la condición"],
  entonces: ["si puntos > 10 entonces \"bien\" sino \"mal\"", "Lo que vale si se cumple la condición"],
  no: ["si no lista.está_vacía() { … }", "Lo contrario: verdadero si lo que sigue es falso"],
  mientras: ["mientras puntos < 10 { … }", "Repite el bloque mientras se cumpla una condición"],
  para: ["para x en lista { … }", "Repite el bloque con cada valor de una lista o de un rango, como 1..10"],
  repetir: ["repetir 4 veces { … }", "Hace el bloque varias veces"],
  romper: ["romper", "Sale del bucle"],
  continuar: ["continuar", "Pasa a la siguiente vuelta del bucle"],
  estructura: ["estructura Punto { x: Número, y: Número }", "Varios datos que van juntos, con sus funciones"],
  interfaz: ["interfaz Figura { función área(): Número }", "Lo que varias estructuras prometen tener"],
  enumeración: ["enumeración Estado { Pendiente, Pagada }", "Un valor que solo puede ser uno de varios casos"],
  ampliar: ["ampliar Texto { función gritar() { … } }", "Añade funciones a un tipo que ya existe"],
  según: ["según n { 1 => \"uno\", sino => \"otro\" }", "Compara un valor con varios casos, y usa el primero que sirve"],
  usar: ["usar \"ñ/música\"", "Trae lo que hay en una biblioteca o en otro archivo"],
  exportar: ["exportar función doble(n: Número) { … }", "Deja que otros archivos puedan usarlo"],
  verdadero: ["verdadero", "Lo que sí se cumple"],
  falso: ["falso", "Lo que no se cumple"],
  nulo: ["nulo", "Que no hay ningún valor"],
  intentar: ["intentar { … } capturar e { mostrar(e.mensaje) }", "Hace algo que puede fallar"],
  capturar: ["intentar { … } capturar e { mostrar(e.mensaje) }", "Lo que se hace si algo ha fallado"],
  finalmente: ["intentar { … } finalmente { … }", "Lo que se hace al final, haya fallado o no"],
  lanzar: ["lanzar \"No queda sitio\"", "Detiene lo que se está haciendo con un error"],
  producir: ["producir x", "Da el siguiente valor de una secuencia"],
  este: ["este.nombre", "La estructura sobre la que se llama la función"],
};

/** Lo que se sabe que vale en el texto de un parámetro. Con `*`, en el de cualquier función. */
const VALORES: Record<string, readonly string[]> = {
  "*.sinte": SINTES, "sinte.x": SINTES, "con_efecto.efecto": Object.keys(EFECTOS_DISPONIBLES), "efecto.nombre": Object.keys(EFECTOS_DISPONIBLES),
  "escala.tipo": Object.keys(ESCALAS), "acorde.tipo": Object.keys(ACORDES), "golpes.muestras": MUESTRAS, "tocar.muestra": MUESTRAS, "pulsos_de.muestra": MUESTRAS,
};
const CON_TILDE: Record<string, string> = Object.fromEntries(["triángulo", "ácido", "órgano", "colchón", "eléctrico", "reverberación", "distorsión", "trémolo", "vaivén", "séptima", "pentatónica", "pentatónica_menor", "dórica",
  "menor_armónica", "menor_melódica", "cromática", "húngara", "batería_120", "ñ/música", "ñ/matemáticas"].map((x) => [sinTildes(x), x]));
const conTilde = (n: string) => CON_TILDE[n] ?? n;

export interface Explicacion { texto: string; doc?: string }
/** Qué es lo que hay en una posición y qué hace. */
export function explicar(id: string, entorno: Entorno, linea: number, columna: number): Explicacion | undefined {
  const l = normalizar(entorno.leer(id) ?? "").split("\n")[linea - 1] ?? "";
  const palabra = /[\p{L}\p{N}_]*$/u.exec(l.slice(0, columna - 1))![0] + /^[\p{L}\p{N}_]*/u.exec(l.slice(columna - 1))![0];
  const a = buscar(analizar(id, entorno), linea, columna);
  if (a) return { texto: a.texto(), doc: a.doc };
  const clave = Object.keys(CLAVES).find((x) => sinTildes(x) === sinTildes(palabra));
  // En un texto o en un comentario, es una palabra como otra cualquiera.
  if (!clave || dentroDeTexto(l.slice(0, columna - 1)) || /\/\//.test(l.slice(0, columna - 1))) return undefined;
  return { texto: CLAVES[clave][0], doc: CLAVES[clave][1] };
}

/** Lo que falta por cerrar al final de un trozo de código: `f([1` necesita `])`. */
function porCerrar(s: string): string {
  const pila: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i], arriba = pila.at(-1);
    if (arriba === '"' || arriba === '"""') {
      if (c === "\\") i++;
      else if (s.startsWith(arriba, i)) { pila.pop(); i += arriba.length - 1; } else if (c === "{") pila.push("}");
      // Un texto de una línea no sigue en la siguiente.
      else if (c === "\n" && arriba === '"') pila.pop();
    } else if (c === '"') { const t = s.startsWith('"""', i) ? '"""' : '"'; pila.push(t); i += t.length - 1; } else if (s.startsWith("//", i)) { const fin = s.indexOf("\n", i); if (fin < 0) break; i = fin; } else if (s.startsWith("/*", i)) { const fin = s.indexOf("*/", i + 2); if (fin < 0) break; i = fin + 1; } else if (c === "(") pila.push(")");
    else if (c === "[") pila.push("]");
    else if (c === "{") pila.push("}");
    else if (c === arriba) pila.pop();
  }
  return pila.reverse().join("");
}

/** Si al final de esta línea, hasta el cursor, hay un texto abierto. Lo que va entre llaves dentro de él es código. */
function dentroDeTexto(linea: string): boolean {
  const abiertos: string[] = [];
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i], arriba = abiertos.at(-1);
    if (arriba === '"') { if (c === "\\") i++; else if (c === '"') abiertos.pop(); else if (c === "{") abiertos.push("{"); } else if (c === '"') abiertos.push('"');
    else if (c === "{" && arriba) abiertos.push("{"); else if (c === "}" && arriba) abiertos.pop();
    else if (!arriba && linea.startsWith("//", i)) return false;
  }
  return abiertos.at(-1) === '"';
}

const MARCA = "marca_del_cursor";

/**
 * Qué se puede escribir donde está el cursor. Pone un nombre inventado en su lugar, revisa el
 * programa y mira qué habría valido allí. `propios`: más textos para un parámetro, como los de VALORES.
 */
export function completar(id: string, entorno: Entorno, linea: number, columna: number, propios: Record<string, readonly string[]> = {}): Sugerencia[] {
  const s = normalizar(entorno.leer(id) ?? "");
  const cursor = s.split("\n").slice(0, linea - 1).reduce((n, l) => n + l.length + 1, 0) + columna - 1;
  const antes = s.slice(0, cursor), enLinea = antes.slice(antes.lastIndexOf("\n") + 1);
  if (/^\s*usar\b[^"]*"[^"]*$/.test(enLinea)) return modulosDisponibles(entorno).map((nombre) => ({ nombre: conTilde(nombre), clase: "modulo", detalle: "" }));

  const escrito = /[\p{L}\p{N}_]*$/u.exec(antes)![0], inicio = antes.slice(0, cursor - escrito.length);
  if (/^\d/.test(escrito) || /\d\.$/.test(inicio)) return [];
  const despues = s.slice(cursor).replace(/^[\p{L}\p{N}_]*/u, "");
  const tras = inicio.trimEnd().at(-1), esMiembro = tras === "." && !inicio.trimEnd().endsWith("..");

  const salto = despues.indexOf("\n"), suLinea = salto < 0 ? despues : despues.slice(0, salto), siguientes = despues.slice(suLinea.length);
  /** El programa con la marca en el cursor. A medio escribir suelen faltar cierres: los paréntesis se cierran en su línea, y las llaves, al final. */
  const conMarca = (resto: string) => {
    const linea = inicio.slice(inicio.lastIndexOf("\n") + 1) + MARCA + resto + suLinea;
    const s = inicio + MARCA + resto + suLinea + porCerrar(linea).replace(/[^)\]].*$/s, "") + siguientes;
    return `${s}\n${porCerrar(s)}`;
  };

  if (dentroDeTexto(inicio.slice(inicio.lastIndexOf("\n") + 1))) {
    for (const resto of ["", '"', '") {}', '" {}']) {
      let valen: readonly string[] | undefined;
      const { sintaxisCorrecta } = revisar(id, { ...entorno, leer: (x) => (x === id ? conMarca(resto) : entorno.leer(x)) }, {
        marca: MARCA, enTexto: (f, p) => { const n = sinTildes(p), v = (t: typeof VALORES) => t[`${sinTildes(f)}.${n}`] ?? t[`*.${n}`] ?? []; valen ??= [...v(propios), ...v(VALORES)]; },
      });
      if (sintaxisCorrecta) return (valen ?? []).map((n) => ({ nombre: conTilde(n), clase: "texto", detalle: "" }));
    }
    return [];
  }

  // A medio escribir, a la línea le puede faltar algo para ser correcta: un caso, un bloque…
  for (const resto of ["", " => nulo", " {}"]) {
    let r: Sugerencia[] | undefined;
    const { sintaxisCorrecta } = revisar(id, { ...entorno, leer: (x) => (x === id ? conMarca(resto) : entorno.leer(x)) }, { marca: MARCA, sugerir: (x) => { r ??= x; } });
    if (!sintaxisCorrecta) continue;
    if (!r) return [];
    return esMiembro || r.some((x) => x.clase === "caso" || x.clase === "tipo" && !r!.some((y) => y.clase === "funcion")) ? r : [...r, ...Object.entries(CLAVES).map(([nombre, [detalle, doc]]): Sugerencia => ({ nombre, clase: "clave", detalle, doc }))];
  }
  if (esMiembro) return [];
  // Con el programa a medias, al menos los nombres que ya aparecen en él.
  const nombres = new Set([...Object.keys(CLAVES), ...(s.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? [])]);
  nombres.delete(escrito);
  return [...nombres].map((nombre) => ({ nombre, clase: Object.hasOwn(CLAVES, nombre) ? "clave" : "variable", detalle: "" }));
}
