import type { Posicion } from "./errores.ts";
import type { Tipo, InfoFuncion, Simbolo, DefEnumeracion, DefEstructura, Operador } from "./tipos.ts";

export interface TipoEscrito {
  pos: Posicion; nombre: string; original: string; args: TipoEscrito[];
  /** En `m.Factura`, el nombre que se le dio al módulo. */
  modulo?: Nombre;
  nulable: boolean; params?: TipoEscrito[]; retorno?: TipoEscrito;
  tupla?: TipoEscrito[];
}
export interface Nombre { nombre: string; original: string; pos: Posicion; sim?: Simbolo }
/** Dónde va cada parte de un valor: `(a, b)`, `[primero, ...resto]` o `{nombre, base: b}`. */
export type Destino = { pos: Posicion; tipo?: Tipo } & (
  | { k: "nombre"; a: Nombre }
  | { k: "tupla"; partes: Destino[] }
  | { k: "lista"; partes: Destino[]; resto?: Destino }
  | { k: "campos"; partes: { campo: Nombre; a: Destino }[] }
);
export interface Parametro extends Nombre { tipo?: TipoEscrito; defecto?: Expr; resto?: boolean }
export interface Funcion {
  k: "funcion"; pos: Posicion; nombre?: string; original?: string; genericos: string[];
  params: Parametro[]; retorno?: TipoEscrito; cuerpo?: Sent[]; suspende?: boolean;
  info?: InfoFuncion; tipo?: Tipo; conv?: Conversion;
}
export interface Argumento { nombre?: string; pos: Posicion; valor: Expr; esBloque?: boolean }

/** Lo que puede haber a la izquierda de `=>` en un `según`. */
export type Patron = { pos: Posicion } & (
  /**
   * Un caso de la enumeración o una estructura que cumple la interfaz, con nombres para sus datos.
   * Con cualquier otro tipo, es una constante.
   */
  | { k: "caso"; nombre: string; original: string; vars?: Nombre[]; valor?: Expr; estructura?: Simbolo }
  | { k: "valor"; valor: Expr }
  | { k: "rango"; desde: Expr; hasta: Expr; excluye: boolean }
);
export interface Rama { pos: Posicion; patrones: Patron[]; guarda?: Expr; cuerpo?: Sent[]; valor?: Expr }
/** `sino` va aparte porque siempre es la última rama. */
export interface Segun { pos: Posicion; valor: Expr; ramas: Rama[]; sino?: Rama; completo?: boolean }
export interface Caso extends Nombre { campos: Parametro[] }

/** Cambio que hay que hacer al valor al pasarlo a otro tipo. */
export type Conversion = { c: "decimal" } | { c: "comprobar"; a: Tipo } | { c: "sql" };
interface Base { pos: Posicion; tipo?: Tipo; conv?: Conversion }

export type Expr =
  | (Base & { k: "numero"; valor: string })
  | (Base & { k: "texto"; partes: (string | Expr)[] })
  | (Base & { k: "logico"; valor: boolean })
  | (Base & { k: "nulo" })
  | (Base & { k: "este"; sim?: Simbolo })
  | (Base & { k: "nombre"; nombre: string; original: string; sim?: Simbolo })
  | (Base & { k: "lista"; elementos: Expr[] })
  | (Base & { k: "tupla"; partes: Expr[] })
  | (Base & { k: "mapa"; pares: { clave: string; valor: Expr }[] })
  | (Base & { k: "unario"; op: "-" | "no"; expr: Expr; propio?: Operador })
  | (Base & { k: "binario"; op: string; izq: Expr; der: Expr; propio?: Operador })
  | (Base & { k: "rango"; desde: Expr; hasta: Expr; excluye: boolean })
  | (Base & { k: "elegir"; cond: Expr; siSi: Expr; siNo: Expr })
  /** Como valor se escribe en una función aparte: `info` dice si se pausa. */
  | (Base & Segun & { k: "segun"; info?: InfoFuncion })
  | (Base & { k: "miembro"; obj: Expr; nombre: string; original: string; sim?: Simbolo })
  | (Base & { k: "indice"; obj: Expr; indice: Expr })
  /** `obj?.resto`: en el resto, `hueco` es el valor de `obj`, cuando no es nulo. `info` dice si se pausa. */
  | (Base & { k: "quizas"; obj: Expr; hueco: Hueco; resto: Expr; info?: InfoFuncion })
  | Hueco
  /** Solo donde puede no hacer falta un valor: tras `??`, y en las salidas de `si … entonces` y de `según`. */
  | (Base & { k: "lanzar"; valor: Expr })
  | (Base & { k: "llamada"; fn: Expr; args: Argumento[]; plan?: PlanLlamada; /** Dónde está en el código, con su bloque. */ inicio: number; fin?: number })
  | Funcion;
export type Hueco = Base & { k: "hueco"; es?: Tipo };
export type Llamada = Extract<Expr, { k: "llamada" }>;

export type PlanLlamada = { args: (Expr | undefined)[] } & (
  | { c: "funcion"; info: InfoFuncion }
  | { c: "metodo"; info: InfoFuncion; obj: Expr; nombre: string }
  /** Método de un tipo del lenguaje; `llama` es la función que recibe, si recibe una. */
  /** Método añadido con `ampliar`: una función que recibe el objeto. */
  | { c: "ampliado"; info: InfoFuncion; js: string; obj: Expr }
  | { c: "propio"; de: string; obj: Expr; nombre: string; llama?: InfoFuncion | "desconocida"; ceroDecimal?: boolean }
  | { c: "construir"; fn: Expr }
  | { c: "caso"; fn: Expr }
  | { c: "convertir"; a: Tipo }
  | { c: "dinamica" }
);

export type Sent =
  | { k: "declarar"; pos: Posicion; constante: boolean; nombre: string; original: string; tipo?: TipoEscrito; valor: Expr; exportar: boolean; sim?: Simbolo }
  | { k: "separar"; pos: Posicion; constante: boolean; destino: Destino; valor: Expr }
  /** `(a, b) = (b, a)` */
  | { k: "asignar_varias"; pos: Posicion; destinos: Extract<Expr, { k: "nombre" }>[]; valor: Expr }
  | { k: "asignar"; pos: Posicion; op: string; destino: Expr; valor: Expr; suma?: Expr }
  | { k: "expresion"; pos: Posicion; expr: Expr }
  | { k: "definir"; pos: Posicion; fn: Funcion; exportar: boolean; sim?: Simbolo }
  | { k: "estructura"; pos: Posicion; nombre: string; original: string; campos: Parametro[]; metodos: Funcion[]; operadores: Funcion[]; desde?: Funcion; cumple: TipoEscrito[]; genericos: string[]; exportar: boolean; def?: DefEstructura; sim?: Simbolo; interfaces?: Simbolo[] }
  | { k: "interfaz"; pos: Posicion; nombre: string; original: string; genericos: string[]; campos: Parametro[]; metodos: Funcion[]; exportar: boolean; def?: DefEstructura; sim?: Simbolo }
  | { k: "enumeracion"; pos: Posicion; nombre: string; original: string; genericos: string[]; casos: Caso[]; exportar: boolean; enumeracion?: DefEnumeracion; sim?: Simbolo }
  | (Segun & { k: "segun" })
  /** `js`: el nombre de la función de cada método, y después el de cada operador. */
  | { k: "ampliar"; pos: Posicion; tipo: TipoEscrito; genericos: string[]; metodos: Funcion[]; operadores: Funcion[]; exportar: boolean; js?: string[] }
  | { k: "usar"; pos: Posicion; modulo: string; alias?: Nombre; nombres?: Nombre[]; id?: string; js?: string; exportar?: boolean }
  | { k: "si"; pos: Posicion; cond: Expr; siSi: Sent[]; siNo?: Sent[] }
  | { k: "mientras"; pos: Posicion; cond: Expr; cuerpo: Sent[] }
  | { k: "repetir"; pos: Posicion; veces: Expr; cuerpo: Sent[] }
  | { k: "para"; pos: Posicion; vars: Nombre[]; en: Expr; cuerpo: Sent[] }
  | { k: "devolver"; pos: Posicion; valor?: Expr }
  | { k: "producir"; pos: Posicion; valor: Expr }
  | { k: "romper"; pos: Posicion }
  | { k: "continuar"; pos: Posicion }
  | { k: "lanzar"; pos: Posicion; valor: Expr }
  | { k: "intentar"; pos: Posicion; cuerpo: Sent[]; error?: Nombre; captura?: Sent[]; finalmente?: Sent[] };
