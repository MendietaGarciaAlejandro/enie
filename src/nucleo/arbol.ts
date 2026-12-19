import type { Posicion } from "./errores.ts";
import type { Tipo, InfoFuncion, Simbolo, DefEstructura } from "./tipos.ts";

export interface TipoEscrito {
  pos: Posicion; nombre: string; original: string; args: TipoEscrito[];
  nulable: boolean; params?: TipoEscrito[]; retorno?: TipoEscrito;
}
export interface Nombre { nombre: string; original: string; pos: Posicion; sim?: Simbolo }
export interface Parametro extends Nombre { tipo?: TipoEscrito; defecto?: Expr; resto?: boolean }
export interface Funcion {
  k: "funcion"; pos: Posicion; nombre?: string; original?: string; genericos: string[];
  params: Parametro[]; retorno?: TipoEscrito; cuerpo?: Sent[]; suspende?: boolean;
  info?: InfoFuncion; tipo?: Tipo; conv?: Conversion;
}
export interface Argumento { nombre?: string; pos: Posicion; valor: Expr; esBloque?: boolean }

/** Cambio que hay que hacer al valor al pasarlo a otro tipo. */
export type Conversion = { c: "decimal" } | { c: "comprobar"; a: Tipo } | { c: "sql" };
interface Base { pos: Posicion; tipo?: Tipo; conv?: Conversion }

export type Expr =
  | (Base & { k: "numero"; valor: string })
  | (Base & { k: "texto"; partes: (string | Expr)[] })
  | (Base & { k: "logico"; valor: boolean })
  | (Base & { k: "nulo" })
  | (Base & { k: "este" })
  | (Base & { k: "nombre"; nombre: string; original: string; sim?: Simbolo })
  | (Base & { k: "lista"; elementos: Expr[] })
  | (Base & { k: "mapa"; pares: { clave: string; valor: Expr }[] })
  | (Base & { k: "unario"; op: "-" | "no"; expr: Expr })
  | (Base & { k: "binario"; op: string; izq: Expr; der: Expr })
  | (Base & { k: "rango"; desde: Expr; hasta: Expr; excluye: boolean })
  | (Base & { k: "elegir"; cond: Expr; siSi: Expr; siNo: Expr })
  | (Base & { k: "miembro"; obj: Expr; nombre: string; original: string; sim?: Simbolo })
  | (Base & { k: "indice"; obj: Expr; indice: Expr })
  | (Base & { k: "llamada"; fn: Expr; args: Argumento[]; plan?: PlanLlamada })
  | Funcion;
export type Llamada = Extract<Expr, { k: "llamada" }>;

export type PlanLlamada = { args: (Expr | undefined)[] } & (
  | { c: "funcion"; info: InfoFuncion }
  | { c: "metodo"; info: InfoFuncion; obj: Expr; nombre: string }
  /** Método de un tipo del lenguaje; `llama` es la función que recibe, si recibe una. */
  | { c: "propio"; de: string; obj: Expr; nombre: string; llama?: InfoFuncion | "desconocida"; ceroDecimal?: boolean }
  | { c: "construir"; fn: Expr }
  | { c: "convertir"; a: Tipo }
  | { c: "dinamica" }
);

export type Sent =
  | { k: "declarar"; pos: Posicion; constante: boolean; nombre: string; original: string; tipo?: TipoEscrito; valor: Expr; exportar: boolean; sim?: Simbolo }
  | { k: "asignar"; pos: Posicion; op: string; destino: Expr; valor: Expr; suma?: Expr }
  | { k: "expresion"; pos: Posicion; expr: Expr }
  | { k: "definir"; pos: Posicion; fn: Funcion; exportar: boolean; sim?: Simbolo }
  | { k: "estructura"; pos: Posicion; nombre: string; original: string; campos: Parametro[]; metodos: Funcion[]; exportar: boolean; def?: DefEstructura; sim?: Simbolo }
  | { k: "usar"; pos: Posicion; modulo: string; alias?: Nombre; nombres?: Nombre[]; id?: string; js?: string }
  | { k: "si"; pos: Posicion; cond: Expr; siSi: Sent[]; siNo?: Sent[] }
  | { k: "mientras"; pos: Posicion; cond: Expr; cuerpo: Sent[] }
  | { k: "repetir"; pos: Posicion; veces: Expr; cuerpo: Sent[] }
  | { k: "para"; pos: Posicion; vars: Nombre[]; en: Expr; cuerpo: Sent[] }
  | { k: "devolver"; pos: Posicion; valor?: Expr }
  | { k: "romper"; pos: Posicion }
  | { k: "continuar"; pos: Posicion }
  | { k: "lanzar"; pos: Posicion; valor: Expr }
  | { k: "intentar"; pos: Posicion; cuerpo: Sent[]; error?: Nombre; captura?: Sent[]; finalmente?: Sent[] };
