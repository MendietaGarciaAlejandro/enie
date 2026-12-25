import type { Biblioteca } from "./ejecucion/ejecutor.ts";
import type { Gen } from "./ejecucion/hilos.ts";

/** Por qué no se puede usar algo que no hay en un navegador. */
export const SOLO_FUERA = "No se puede usar en una página";

/** Lo que otro paquete añade al lenguaje. El lenguaje no sabe cuáles hay: se los da quien lo usa. */
export interface Paquete {
  /** Dónde está. De ahí salen terminal.ts, que va en los programas compilados, y navegador.ts, que va en las páginas. */
  carpeta: string;
  /** Sus bibliotecas escritas en Ñ, con el nombre como se escribe: "ñ/música". */
  escritas?: Record<string, string>;
  /** Textos que valen en un parámetro, para sugerirlos: "acorde.tipo" → mayor, menor… Con «*», en el de cualquier función. */
  valores?: Record<string, readonly string[]>;
  /** Las que están en JavaScript, para la terminal. Es el «preparar» de terminal.ts. */
  terminal?: PrepararTerminal;
  /** Cuáles de ellas hay también en una página. Las pone el «preparar» de navegador.ts, y solo si la página usa alguna. */
  enPagina?: readonly string[];
  /** Por qué no se pueden usar otras en una página. */
  ausentes?: Record<string, string>;
  /** Sus páginas ejecutan programas de Ñ escritos en ellas, así que hay que dejarles crear código. */
  creaCodigo?: boolean;
}

/** Lo que pone un paquete al ejecutar un programa que lo usa. */
export interface Parte {
  bibliotecas: Record<string, Biblioteca>;
  /** Para que lo ejecute el paquete, y no como a los demás: la música va con su propio reloj. Lo que haya que hacer al acabar va antes de pararlo. */
  ejecutar?(programa: Gen, alAcabar?: () => Promise<void>): Promise<unknown>;
  /** Con qué datos empieza lo que haga alguien al usar la página. */
  datos?(): Record<symbol, unknown>;
}
export type Fallar = (e: unknown, donde?: string) => void;
export type PrepararTerminal = (fallar: Fallar) => Parte;
/** `usadas` son las bibliotecas de JavaScript que usa la página. */
export type PrepararPagina = (fallar: Fallar, usadas: readonly string[]) => Parte | Promise<Parte>;

/** Las de JavaScript que pone en la terminal. */
export const nativasDe = (q: Paquete): Record<string, Biblioteca> => q.terminal?.(() => {}).bibliotecas ?? {};
/** Los que hacen falta para un programa, de los que hay. */
export const enTerminal = (paquetes: readonly Paquete[], bibliotecas: readonly string[]): Paquete[] => paquetes.filter((q) => q.terminal && Object.keys(nativasDe(q)).some((n) => bibliotecas.includes(n)));
export const enPagina = (paquetes: readonly Paquete[], bibliotecas: readonly string[]): Paquete[] => paquetes.filter((q) => q.enPagina?.some((n) => bibliotecas.includes(n)));
