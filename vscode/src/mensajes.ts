import type { Programa } from "@enie/lenguaje/nucleo/compilador.ts";
import type { Tramo } from "@enie/musica/sonido/luces.ts";

/** Lo que se dicen la extensión, que conoce los archivos, y el panel, que es el que puede sonar. */

export type AlPanel =
  /** `version` identifica lo que se toca: las luces dicen de cuál son. */
  | { que: "tocar"; version: number; programa: Programa; codigo: string }
  | { que: "parar" }
  /** Algo que contar sin haber llegado a tocar, como que el programa tiene errores. */
  | { que: "decir"; texto: string };

export interface Estado {
  sonando: boolean;
  /** El pulso que se está oyendo, desde 0. */
  pulso: number | null;
  /** Cuántos pulsos tiene un compás. */
  compas: number;
  bucles: string[];
  /** Si está esperando a que alguien pulse en el panel: sin eso, puede que no deje sonar. */
  dormido: boolean;
}
export type DelPanel =
  | { que: "listo" }
  | { que: "parar" }
  | { que: "estado"; estado: Estado }
  | { que: "luces"; luces: [version: number, ...Tramo][] }
  | { que: "fallo"; mensaje: string; modulo?: string; linea?: number };
