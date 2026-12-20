import { Decimal } from "./decimal.ts";
import { ErrorEjecucion, traducir } from "./errores.ts";
import { esEspera, Hilo, origen, pulso, type Gen } from "./hilos.ts";

type F = (...a: any[]) => any;
type Clase = { new (...a: any[]): any; $nombre: string; $campos: [string, string, Forma, boolean][]; $interfaces?: Set<string>; $desde?: (texto: string) => unknown };
interface Interfaz { id: string; nombre: string; metodos: object }
/**
 * Tipo con el que se comprueba un valor: "numero", ["lista", "texto"], "#modulo#Factura"…
 * `Caja<Número>` es ["tipo", "#modulo#Caja", ["numero"]], y dentro de Caja, T es ["generico", 0].
 */
type Forma = null | string | ["lista" | "mapa" | "nulable", Forma] | ["tupla", Forma[]] | ["tipo", string, Forma[]] | ["generico", number];

/** Pone los tipos de `args` donde una definición usa sus genéricos. */
function completar(f: Forma, args: Forma[]): Forma {
  if (!Array.isArray(f)) return f;
  if (f[0] === "generico") return args[f[1]] ?? null;
  if (f[0] === "tupla") return ["tupla", f[1].map((x) => completar(x, args))];
  return f[0] === "tipo" ? ["tipo", f[1], f[2].map((x) => completar(x, args))] : [f[0], completar(f[1], args)];
}

/** Una consulta con los valores aparte, para que nunca se confundan con el SQL. */
export class SQL {
  textos: string[];
  valores: unknown[];
  constructor(textos: string[], valores: unknown[]) { this.textos = textos; this.valores = valores; }
}

/** Un valor de una enumeración: `Pago.Tarjeta("1234")`. */
export class Caso {
  readonly enumeracion: DatosEnumeracion;
  readonly caso: string;
  readonly valores: unknown[];
  constructor(enumeracion: DatosEnumeracion, caso: string, valores: unknown[]) { this.enumeracion = enumeracion; this.caso = caso; this.valores = valores; }
  private get datos(): DatosCaso { return this.enumeracion.casos.get(this.caso)!; }
  /** Como se escribe: `Pagada` o `Tarjeta(numero: "1234")`. */
  toString(): string {
    const { original, campos } = this.datos;
    return campos.length ? `${original}(${campos.map(([, o], i) => `${o}: ${aTexto(this.valores[i], true)}`).join(", ")})` : original;
  }
  toJSON(): unknown {
    const { original, campos } = this.datos;
    return campos.length ? { caso: original, ...Object.fromEntries(campos.map(([, o], i) => [o, this.valores[i]])) } : original;
  }
}
interface DatosCaso { original: string; campos: [string, string, Forma][] }
interface DatosEnumeracion { id: string; nombre: string; casos: Map<string, DatosCaso> }

/** Valores que van juntos y no cambian: `(Do4, 0.5)`. Para JavaScript es un array. */
export class Tupla extends Array<unknown> {}

/** Valores que se calculan al recorrerlos. Cada recorrido empieza desde el principio. */
export class Secuencia {
  static $nombre = "una Secuencia";
  private crear: () => Iterator<unknown>;
  constructor(crear: () => Iterator<unknown>) { this.crear = crear; }
  [Symbol.iterator](): Iterator<unknown> { return this.crear(); }
  toString(): string { return "Secuencia"; }
}

const ProtoGeneradora = Object.getPrototypeOf(function* () {});
const esGeneradora = (f: unknown) => typeof f === "function" && Object.getPrototypeOf(f) === ProtoGeneradora;
const esGen = (v: any): v is Gen => v != null && typeof v === "object" && typeof v.next === "function" && typeof v.throw === "function" && typeof v[Symbol.iterator] === "function";
const esPromesa = (v: any): v is PromiseLike<unknown> => v != null && typeof v === "object" && typeof v.then === "function";
const esMapa = (v: any): v is Record<string, unknown> => v != null && typeof v === "object" && (Object.getPrototypeOf(v) === null || Object.getPrototypeOf(v) === Object.prototype);
const fallo = (m: string): never => { throw new ErrorEjecucion(m); };

const originales = new WeakMap<Function, Function>(), envueltas = new WeakMap<Function, Function>();
let hayEnvueltas = false;
/** Prepara una función de Ñ que se pausa para que JavaScript pueda llamarla. */
function haciaJs(f: unknown): unknown {
  if (!esGeneradora(f)) return f;
  let e = envueltas.get(f as F);
  if (!e) {
    e = (...a: unknown[]) => new Hilo((f as F)(...a)).iniciar().fin;
    hayEnvueltas = true;
    envueltas.set(f as F, e);
    originales.set(e, f as F);
  }
  return e;
}

/** Espera el resultado si hace falta: de otra función de Ñ o de una promesa. */
export function* esperar(r: unknown): Gen {
  if (esGen(r)) r = yield* r;
  if (esPromesa(r) || esEspera(r)) r = yield r;
  return r ?? null;
}
/** Si es de las cosas que `esperar` espera. */
const hayQueEsperar = (r: unknown): boolean => typeof r === "object" && r !== null && (esGen(r) || esPromesa(r) || esEspera(r));
/** La función de Ñ que hay detrás de un valor que se quiere llamar. */
function funcion(f: unknown): F {
  if (typeof f !== "function") return fallo(f == null ? "Se intentó llamar a un valor nulo" : `Esto no es una función: ${aTexto(f)}`);
  return ((hayEnvueltas ? originales.get(f) : undefined) ?? f) as F;
}
export function* llamar(f: unknown, ...args: unknown[]): Gen { return yield* esperar(funcion(f)(...args)); }

/** Por aquí se llega de cualquier valor a las tripas de JavaScript, y de ahí a ejecutar lo que sea. Quien lo necesite tiene `usar "js"`. */
const VEDADOS = new Set(["constructor", "prototype", "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__"]);
/** Un dato sí se puede llamar así, como en { constructor: "Obras Peña" }. */
function vedado(o: any, n: unknown, original: unknown = n): boolean {
  const cual = [n, original].find((x) => VEDADOS.has(String(x)));
  return cual !== undefined && !(typeof o === "object" && o !== null && Object.hasOwn(o, cual as string));
}

/** Anota de qué parte del código sale la llamada que viene justo después. */
function en<T>(desde: number, hasta: number, valor: T): T { origen.tramo = [desde, hasta]; return valor; }

/** Si la función usa algún valor de los que se le pasan. */
export const recibe = (f: unknown): boolean => typeof f === "function" && ((originales.get(f) ?? f) as Function).length > 0;

/** Ejecuta de una vez algo que podría pausarse; si de verdad se pausa, es un error. */
export function ya(r: unknown): unknown {
  if (!esGen(r)) return r;
  const paso = r.next();
  if (!paso.done) { r.return(undefined); fallo("Una secuencia no puede esperar mientras calcula sus valores"); }
  return paso.value;
}

export function tipoDe(v: unknown): string {
  if (v == null) return "nulo";
  switch (typeof v) {
    case "number": return "numero";
    case "string": return "texto";
    case "boolean": return "logico";
    case "function": return "funcion";
  }
  if (v instanceof Tupla) return "tupla";
  if (Array.isArray(v)) return "lista";
  if (v instanceof Decimal) return "decimal";
  if (v instanceof Secuencia) return "secuencia";
  return esMapa(v) ? "mapa" : "otro";
}
function nombreTipo(v: unknown): string {
  if (v instanceof Caso) return v.enumeracion.nombre;
  const t = tipoDe(v);
  const n: Record<string, string> = { numero: "Número", texto: "Texto", logico: "Lógico", decimal: "Decimal", lista: "una Lista", tupla: "una tupla", mapa: "un Mapa", nulo: "nulo", funcion: "una función" };
  return n[t] ?? (v as any).constructor?.$nombre ?? "un objeto";
}

export function aTexto(v: unknown, dentro = false): string {
  if (v == null) return "nulo";
  if (typeof v === "string") return dentro ? JSON.stringify(v) : v;
  if (typeof v === "boolean") return v ? "verdadero" : "falso";
  if (typeof v === "function") return "función";
  if (typeof v !== "object") return String(v);
  if (v instanceof Decimal || v instanceof Date || v instanceof Caso || v instanceof Secuencia) return v.toString();
  if (v instanceof ErrorEjecucion) return v.mensaje;
  if (v instanceof Error) return v.message;
  if (v instanceof Tupla) return `(${Array.from(v, (x) => aTexto(x, true)).join(", ")})`;
  if (Array.isArray(v)) return `[${v.map((x) => aTexto(x, true)).join(", ")}]`;
  const clase = v.constructor as Clase | undefined;
  if (clase?.$campos && typeof clase.prototype.a_texto === "function") return String(ya(clase.prototype.a_texto.call(v)));
  if (clase?.$campos) return `${clase.$nombre}(${clase.$campos.map(([n, o]) => `${o}: ${aTexto((v as any)[n], true)}`).join(", ")})`;
  if (esMapa(v)) return `{ ${Object.entries(v).map(([k, x]) => `${/^[\p{L}_][\p{L}\p{N}_]*$/u.test(k) ? k : JSON.stringify(k)}: ${aTexto(x, true)}`).join(", ")} }`.replace("{  }", "{}");
  return String(v);
}

export function igual(a: any, b: any): boolean {
  if (a === b || (a == null && b == null)) return true;
  if (a == null || b == null || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof Decimal && b instanceof Decimal) return a.comparar(b) === 0;
  if (a instanceof Caso && b instanceof Caso) return a.enumeracion.id === b.enumeracion.id && a.caso === b.caso && igual(a.valores, b.valores);
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  if (!esMapa(a) && !a.constructor?.$campos) return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && igual(a[k], b[k]));
}
const orden = new Intl.Collator("es");
export function comparar(a: any, b: any): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "string" && typeof b === "string") return orden.compare(a, b);
  if (a instanceof Decimal && b instanceof Decimal) return a.comparar(b);
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  if (typeof a?.$menor === "function" && a.constructor === b?.constructor) return ya(a.$menor(b)) ? -1 : ya(b.$menor(a)) ? 1 : 0;
  return fallo(`No se puede comparar ${nombreTipo(a)} con ${nombreTipo(b)}`);
}

function operacion(verbo: string, num: (a: number, b: number) => number, dec: (a: Decimal, b: Decimal) => Decimal) {
  return (a: any, b: any): any => {
    if (typeof a === "number" && typeof b === "number") return num(a, b);
    if (a instanceof Decimal && b instanceof Decimal) return dec(a, b);
    return fallo(`No se puede ${verbo} ${nombreTipo(a)} y ${nombreTipo(b)}`);
  };
}
const noCero = (b: number) => (b === 0 ? fallo("No se puede dividir entre cero") : b);
const sumarNumeros = operacion("sumar", (a, b) => a + b, (a, b) => a.mas(b));
export const sumar = (a: any, b: any): any => {
  if (typeof a === "string" && typeof b === "string") return a + b;
  if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
  return sumarNumeros(a, b);
};

/** Lo mismo cuando ya se sabe que son números. */
const dividirNumeros = (a: number, b: number): number => a / noCero(b);
const restoNumeros = (a: number, b: number): number => a % noCero(b);

const hay = (l: ArrayLike<unknown>, i: number) => {
  if (Number.isInteger(i) && i >= 0 && i < l.length) return i;
  return fallo(l.length ? `No existe la posición ${i}: hay ${l.length} y se cuentan desde 0 (de 0 a ${l.length - 1})` : `No existe la posición ${i}: no hay ningún elemento`);
};
const numero = (l: string | unknown[], n: number) => (n <= 0 ? l.length + n : n);

// ── Métodos de los tipos del lenguaje ──────────────────────────

const metodos: Record<string, Record<string, F>> = {
  texto: {
    longitud: (s: string) => s.length,
    mayusculas: (s: string) => s.toUpperCase(),
    minusculas: (s: string) => s.toLowerCase(),
    recortar: (s: string) => s.trim(),
    dividir: (s: string, sep: string) => s.split(sep),
    contiene: (s: string, t: string) => s.includes(t),
    empieza_con: (s: string, t: string) => s.startsWith(t),
    termina_con: (s: string, t: string) => s.endsWith(t),
    posicion: (s: string, t: string) => { const i = s.indexOf(t); return i < 0 ? null : i; },
    reemplazar: (s: string, a: string, b: string) => s.replaceAll(a, () => b),
    parte: (s: string, a: number, b = 0) => s.slice(a, numero(s, b)),
    repetido: (s: string, n: number) => (n >= 0 ? s.repeat(n) : fallo("No se puede repetir un texto menos de 0 veces")),
    rellenar: (s: string, n: number, con = " ") => s.padEnd(n, con),
  },
  numero: {
    redondear: (n: number, d = 0) => { const r = Decimal.leer(String(n)); return r ? Number(r.redondear(d).toString()) : n; },
    absoluto: Math.abs, piso: Math.floor, techo: Math.ceil, es_entero: Number.isInteger,
  },
  decimal: {
    redondear: (n: Decimal, d = 0) => n.redondear(d),
    absoluto: (n: Decimal) => (n.n < 0n ? n.negado() : n),
    fijo: (n: Decimal, d: number) => n.fijo(d),
  },
  lista: {
    longitud: (l: any[]) => l.length,
    esta_vacia: (l: any[]) => l.length === 0,
    agregar: (l: any[], x: any) => { l.push(x); return null; },
    insertar: (l: any[], i: number, x: any) => { if (i !== l.length) hay(l, i); l.splice(i, 0, x); return null; },
    quitar: (l: any[], i: number) => l.splice(hay(l, i), 1)[0],
    vaciar: (l: any[]) => { l.length = 0; return null; },
    contiene: (l: any[], x: any) => l.some((y) => igual(x, y)),
    posicion: (l: any[], x: any) => { const i = l.findIndex((y) => igual(x, y)); return i < 0 ? null : i; },
    primero: (l: any[]) => l[0] ?? null,
    ultimo: (l: any[]) => l.at(-1) ?? null,
    parte: (l: any[], a: number, b = 0) => l.slice(a, numero(l, b)),
    unida: (l: any[], m: any[]) => [...l, ...m],
    unir: (l: any[], sep = ", ") => l.map((x) => aTexto(x)).join(sep),
    invertida: (l: any[]) => l.toReversed(),
    sumar: (l: any[], cero?: any) => (l.length ? l.reduce(sumar) : cero ?? 0),
    mapear: (l: any[], f: F) => l.map((x) => f(x)),
    filtrar: (l: any[], f: F) => l.filter((x) => f(x)),
    buscar: (l: any[], f: F) => l.find((x) => f(x)) ?? null,
    alguno: (l: any[], f: F) => l.some((x) => f(x)),
    todos: (l: any[], f: F) => l.every((x) => f(x)),
    reducir: (l: any[], ini: any, f: F) => l.reduce((a, x) => f(a, x), ini),
    ordenada: (l: any[], f: F) => ordenar(l, l.map((x) => f(x))),
    secuencia: (l: any[]) => new Secuencia(() => l[Symbol.iterator]()),
    emparejar: (l: any[], m: any[]) => l.slice(0, m.length).map((x, i) => Tupla.of(x, m[i])),
  },
  // También reciben listas, que valen como secuencias.
  secuencia: {
    tomar: (s: Iterable<any>, n: number) => perezosa(function* () { if (n < 1) return; let i = 0; for (const x of s) { yield x; if (++i >= n) return; } }),
    saltar: (s: Iterable<any>, n: number) => perezosa(function* () { let i = 0; for (const x of s) if (i++ >= n) yield x; }),
    tomar_mientras: (s: Iterable<any>, f: F) => perezosa(function* () { for (const x of s) { if (!ya(f(x))) return; yield x; } }),
    mapear: (s: Iterable<any>, f: F) => perezosa(function* () { for (const x of s) yield ya(f(x)); }),
    filtrar: (s: Iterable<any>, f: F) => perezosa(function* () { for (const x of s) if (ya(f(x))) yield x; }),
    acumular: (s: Iterable<any>, a: any, f: F) => perezosa(function* () { let t = a; for (const x of s) yield t = ya(f(t, x)); }),
    combinar: (s: Iterable<any>, otra: Iterable<any>, f: F) => perezosa(function* () {
      const it = otra[Symbol.iterator]();
      try { for (const x of s) { const y = it.next(); if (y.done) return; yield ya(f(x, y.value)); } } finally { it.return?.(); }
    }),
    emparejar: (s: Iterable<any>, otra: Iterable<any>) => metodos.secuencia.combinar(s, otra, (x: any, y: any) => Tupla.of(x, y)),
    unida: (s: Iterable<any>, otra: Iterable<any>) => perezosa(function* () { yield* s; yield* otra; }),
    repetida: (s: Iterable<any>) => perezosa(function* () { for (let hay = true; hay;) { hay = false; for (const x of s) { hay = true; yield x; } } }),
    primero: (s: Iterable<any>) => { for (const x of s) return x; return null; },
    buscar: (s: Iterable<any>, f: F) => { for (const x of finita(s)) if (ya(f(x))) return x; return null; },
    reducir: (s: Iterable<any>, a: any, f: F) => { for (const x of finita(s)) a = ya(f(a, x)); return a; },
    a_lista: (s: Iterable<any>) => [...finita(s)],
    lector: (s: Iterable<any>) => { const it = s[Symbol.iterator](); return () => { const r = it.next(); return r.done ? null : r.value; }; },
  },
  mapa: {
    longitud: (m: any) => Object.keys(m).length,
    tiene: (m: any, k: string) => Object.hasOwn(m, k),
    obtener: (m: any, k: string) => (Object.hasOwn(m, k) ? m[k] : null),
    quitar: (m: any, k: string) => { delete m[k]; return null; },
    claves: (m: any) => Object.keys(m),
    valores: (m: any) => Object.values(m),
    pares: (m: any) => Object.entries(m).map(([k, v]) => Tupla.of(k, v)),
  },
};
const perezosa = (f: () => Iterator<unknown>) => new Secuencia(f);
const MUCHOS = 10_000_000;
/** Corta una secuencia infinita antes de que agote la memoria. */
function* finita(s: Iterable<any>): Iterable<any> {
  let n = 0;
  for (const x of s) { if (++n > MUCHOS) fallo("Esta secuencia no parece acabar nunca: usa antes tomar(…) para quedarte con una parte"); yield x; }
}
const ordenar = (l: any[], claves: any[]) => l.map((x, i) => [x, claves[i]]).sort((a, b) => comparar(a[1], b[1])).map(([x]) => x);

/** Los mismos métodos cuando la función que reciben puede pausarse. */
const metodosPausa: Record<string, Record<string, (...a: any[]) => Gen>> = {
  lista: {
    // Se espera solo lo que de verdad se pausa, que es lo raro.
    *mapear(l: any[], f) { const g = funcion(f), r = []; for (const x of l) { const v = g(x); r.push(hayQueEsperar(v) ? yield* esperar(v) : v ?? null); } return r; },
    *filtrar(l: any[], f) { const g = funcion(f), r = []; for (const x of l) { const v = g(x); if (hayQueEsperar(v) ? yield* esperar(v) : v) r.push(x); } return r; },
    *buscar(l: any[], f) { const g = funcion(f); for (const x of l) { const v = g(x); if (hayQueEsperar(v) ? yield* esperar(v) : v) return x; } return null; },
    *alguno(l: any[], f) { const g = funcion(f); for (const x of l) { const v = g(x); if (hayQueEsperar(v) ? yield* esperar(v) : v) return true; } return false; },
    *todos(l: any[], f) { const g = funcion(f); for (const x of l) { const v = g(x); if (!(hayQueEsperar(v) ? yield* esperar(v) : v)) return false; } return true; },
    *reducir(l: any[], a, f) { const g = funcion(f); for (const x of l) { const v = g(a, x); a = hayQueEsperar(v) ? yield* esperar(v) : v ?? null; } return a; },
    *ordenada(l: any[], f) { return ordenar(l, (yield* metodosPausa.lista.mapear(l, f)) as any[]); },
  },
};

function* numerar(s: Iterable<unknown>): Iterable<[unknown, unknown]> { let i = 0; for (const x of s) yield [i++, x]; }

export interface OpcionesRuntime {
  escribir: (linea: string) => void;
  /** Recibe los errores de los hilos que nadie espera. */
  fallar: (error: unknown) => void;
}

/** Crea el objeto `$` que usa el código generado. */
export function crearRuntime({ escribir, fallar }: OpcionesRuntime) {
  const clases = new Map<string, Clase>(), enumeraciones = new Map<string, DatosEnumeracion>(), interfaces = new Map<string, Interfaz>();
  /** Filas de una base de datos: ahí un Lógico se guarda como 0 o 1. */
  const filas = new WeakSet<object>();

  /** Comprueba que un valor de tipo Cualquiera es lo que se espera, y lo adapta si se puede. */
  function a(v: any, forma: Forma, deFila = false): any {
    if (forma === null) return v;
    let args: Forma[] = [];
    if (Array.isArray(forma) && forma[0] === "tipo") [, forma, args] = forma;
    if (Array.isArray(forma)) {
      if (forma[0] === "generico") return v;
      if (forma[0] === "tupla") {
        const ps = forma[1];
        const puedeFaltar = (f: Forma) => Array.isArray(f) && f[0] === "nulable";
        if (!Array.isArray(v) || v.length > ps.length || !ps.slice(v.length).every(puedeFaltar)) return fallo(`Esperaba una tupla de ${ps.length} valores, pero el valor es ${Array.isArray(v) ? `de ${v.length}` : nombreTipo(v)}`);
        const xs = ps.map((f, i) => a(v[i], f, deFila));
        return v instanceof Tupla && v.length === ps.length && xs.every((x, i) => x === v[i]) ? v : Tupla.of(...xs);
      }
      const [c, de] = forma;
      if (c === "nulable") return v == null ? null : a(v, de, deFila);
      if (c === "lista" ? !Array.isArray(v) : !esMapa(v)) return fallo(`Esperaba ${c === "lista" ? "una Lista" : "un Mapa"}, pero el valor es ${nombreTipo(v)}`);
      let cambia = false;
      const pares = Object.entries(v).map(([k, x]) => { const y = a(x, de, filas.has(v)); cambia ||= y !== x; return [k, y] as const; });
      return !cambia ? v : c === "lista" ? pares.map((p) => p[1]) : mapa(pares);
    }
    if (forma[0] === "#") {
      const clase = clases.get(forma.slice(1))!;
      if (v instanceof clase) return v;
      if (typeof v === "string" && clase.$desde) return ya(clase.$desde(v));
      if (!esMapa(v)) return fallo(`Esperaba ${clase.$nombre}, pero el valor es ${nombreTipo(v)}`);
      const fila = filas.has(v);
      return new clase(...clase.$campos.map(([n, original, f, opcional]) => {
        const de = completar(f, args);
        const k = [original, n].find((k) => Object.hasOwn(v, k));
        if (k === undefined) return opcional || (Array.isArray(de) && de[0] === "nulable") ? undefined : fallo(`Para crear ${clase.$nombre} falta «${original}»`);
        try { return a(v[k], de, fila); } catch (e) { return fallo(`En «${original}» de ${clase.$nombre}: ${traducir(e).mensaje}`); }
      }).map((x, i) => (x === undefined && !clase.$campos[i][3] ? null : x)));
    }
    if (forma[0] === "&") {
      const id = forma.slice(1);
      return (v?.constructor as Clase | undefined)?.$interfaces?.has(id) ? v : fallo(`Esperaba ${interfaces.get(id)!.nombre}, pero el valor es ${nombreTipo(v)}`);
    }
    if (forma[0] === "@") {
      const en = enumeraciones.get(forma.slice(1))!;
      if (v instanceof Caso && v.enumeracion.id === en.id) return v;
      // De fuera llega como texto ("Pagada") o como { caso: "Tarjeta", numero: "1234" }.
      const nombre = typeof v === "string" ? v : esMapa(v) ? v.caso : undefined;
      const caso = [...en.casos].find(([n, c]) => n === nombre || c.original === nombre);
      if (!caso) return fallo(`Esperaba ${en.nombre}, pero el valor es ${nombreTipo(v)}${typeof nombre === "string" ? ` ("${nombre}")` : ""}`);
      const [n, { original, campos }] = caso;
      return new Caso(en, n, campos.map(([c, o, f]) => {
        const de = completar(f, args);
        const k = [o, c].find((k) => esMapa(v) && Object.hasOwn(v, k));
        if (k === undefined) return Array.isArray(de) && de[0] === "nulable" ? null : fallo(`Para crear ${original} falta «${o}»`);
        return a(v[k], de);
      }));
    }
    const t = tipoDe(v);
    if (t === forma) return v;
    if (forma === "decimal" && (t === "numero" || t === "texto")) { const d = Decimal.leer(String(v)); if (d) return d; }
    if (forma === "numero" && deFila && t === "decimal") return Number(v.toString());
    if (forma === "logico" && deFila && (v === 0 || v === 1)) return v === 1;
    const nombres: Record<string, string> = { numero: "Número", texto: "Texto", logico: "Lógico", decimal: "Decimal", nulo: "nulo" };
    return fallo(`Esperaba ${nombres[forma]}, pero el valor es ${nombreTipo(v)}${v == null || typeof v === "object" ? "" : ` (${aTexto(v, true)})`}`);
  }

  function mapa(pares: (readonly [string, unknown])[]): Record<string, unknown> {
    const m = Object.create(null);
    for (const [k, v] of pares) m[k] = v;
    return m;
  }
  const miembro = (o: any, n: string, original: string) => {
    if (o == null) return fallo(`Se intentó leer «${original}» de un valor nulo`);
    if (vedado(o, n, original)) return fallo(`«${original}» no se puede leer así`);
    return (n in Object(o) ? o[n] : o[original]) ?? null;
  };

  return {
    funcion, hayQueEsperar, dividirNumeros, restoNumeros, a, mapa, miembro, filas, aTexto, igual, comparar, sumar, llamar, esperar, ya, pulso, en, metodos, metodosPausa,
    Hilo, SQL, Decimal, Caso, fallar, ErrorEjecucion,
    restar: operacion("restar", (a, b) => a - b, (a, b) => a.menos(b)),
    multiplicar: operacion("multiplicar", (a, b) => a * b, (a, b) => a.por(b)),
    dividir: operacion("dividir", (a, b) => a / noCero(b), (a, b) => a.entre(b)),
    resto: operacion("calcular el resto de", (a, b) => a % noCero(b), (a, b) => a.resto(b)),
    elevar: operacion("elevar", (a, b) => a ** b, (a, b) => a.elevado(b)),
    tupla: (...v: unknown[]) => Tupla.of(...v),
    secuencia: (f: (...a: any[]) => Iterator<unknown>, args: unknown[]) => new Secuencia(() => f(...args)),
    negar: (v: any) => (v instanceof Decimal ? v.negado() : typeof v === "number" ? -v : fallo(`No se puede cambiar el signo de ${nombreTipo(v)}`)),
    dec: (s: string) => Decimal.leer(s)!,
    sql: (textos: string[], valores: unknown[]) => new SQL(textos, valores),
    registrar(id: string, c: Clase, cumple: Interfaz[]) {
      clases.set(id, c);
      c.$interfaces = new Set(cumple.map((i) => i.id));
      for (const { metodos } of cumple) {
        for (const n of Object.getOwnPropertyNames(metodos)) {
          if (n !== "constructor" && !Object.hasOwn(c.prototype, n)) Object.defineProperty(c.prototype, n, Object.getOwnPropertyDescriptor(metodos, n)!);
        }
      }
    },
    interfaz(id: string, nombre: string, c: Clase): Interfaz {
      const i = { id, nombre, metodos: c.prototype };
      interfaces.set(id, i);
      return i;
    },
    enumeracion(id: string, nombre: string, casos: [string, string, DatosCaso["campos"]][]) {
      const datos: DatosEnumeracion = { id, nombre, casos: new Map(casos.map(([n, original, campos]) => [n, { original, campos }])) };
      enumeraciones.set(id, datos);
      return mapa(casos.map(([n, , campos]) => [n, campos.length ? (...v: unknown[]) => new Caso(datos, n, v) : new Caso(datos, n, [])]));
    },
    error: (v: unknown) => (v instanceof ErrorEjecucion ? v : new ErrorEjecucion(aTexto(v))),
    /** Como valor: deja a medias lo que se estuviera calculando. */
    lanzar(v: unknown): never { throw v instanceof ErrorEjecucion ? v : new ErrorEjecucion(aTexto(v)); },
    capturar: traducir,
    mostrar: (...v: unknown[]) => { escribir(v.map((x) => aTexto(x)).join(" ")); return null; },
    nuevo: (C: any, ...args: unknown[]) => new C(...args.map(haciaJs)),

    convertir(v: any, t: string): unknown {
      if (t === "texto") return aTexto(v);
      if (t === tipoDe(v)) return v;
      if (t === "numero") {
        if (v instanceof Decimal) return Number(v.toString());
        if (typeof v === "boolean") return Number(v);
        if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
      }
      if (t === "decimal" && Number.isSafeInteger(v)) return new Decimal(BigInt(v), 0);
      if (t === "decimal" && (typeof v === "string" || typeof v === "number")) { const d = Decimal.leer(String(v)); if (d) return d; }
      if (t === "logico") { if (v === "verdadero" || v === 1) return true; if (v === "falso" || v === 0) return false; }
      return fallo(`No se puede convertir ${aTexto(v, true)} a ${{ numero: "Número", decimal: "Decimal", logico: "Lógico" }[t]}`);
    },
    indice(o: any, i: any): unknown {
      if (o == null) return fallo("Se intentó usar [ ] con un valor nulo");
      if (Array.isArray(o) || typeof o === "string") return o[hay(o, i)];
      if (esMapa(o)) return Object.hasOwn(o, i) ? o[i] ?? null : fallo(`No existe la clave ${aTexto(i, true)}`);
      if (vedado(o, i)) return fallo(`«${i}» no se puede leer así`);
      return o[i] ?? null;
    },
    /** Como `indice`, cuando se sabe que es una lista, una tupla o un texto. En un sitio que no existe no hay nada, y entonces se mira por qué. */
    elemento(o: any, i: any): unknown {
      const v = o[i];
      return v !== undefined ? v : o[hay(o, i)];
    },
    ponerEn(o: unknown[], i: number, v: unknown): void { o[i >= 0 && i < o.length && Number.isInteger(i) ? i : hay(o, i)] = v; },
    poner(o: any, i: any, v: unknown): void {
      if (o == null) fallo("Se intentó usar [ ] con un valor nulo");
      if (Array.isArray(o)) hay(o, i);
      else if (Object.getPrototypeOf(Object(o)) !== null && vedado(o, i)) fallo(`«${i}» no se puede cambiar así`);
      o[i] = v;
    },
    ponerMiembro(o: any, n: string, original: string, v: unknown): void {
      if (o == null) fallo(`Se intentó cambiar «${original}» de un valor nulo`);
      if (Object.getPrototypeOf(Object(o)) !== null && vedado(o, n, original)) fallo(`«${original}» no se puede cambiar así`);
      o[n in Object(o) ? n : original] = haciaJs(v);
    },
    *llamarMetodo(o: any, n: string, original: string, ...args: unknown[]): Gen {
      if (o == null) return fallo(`Se intentó usar «${original}» de un valor nulo`);
      const t = tipoDe(o);
      if (Object.hasOwn(metodos, t) && Object.hasOwn(metodos[t], n)) {
        const pausa = metodosPausa[t]?.[n];
        return pausa ? yield* pausa(o, ...args) : metodos[t][n](o, ...args);
      }
      const clase = o.constructor as Clase | undefined;
      const f = miembro(o, n, original);
      if (typeof f !== "function") return fallo(`${nombreTipo(o)} no tiene «${original}»`);
      return yield* esperar(f.apply(o, clase?.$campos ? args : args.map(haciaJs)));
    },
    rango(a: number, b: number, excluye: boolean): number[] {
      const r = [];
      for (let i = a; excluye ? i < b : i <= b; i++) r.push(i);
      return r;
    },
    recorrer(v: any): Iterable<unknown> {
      if (esMapa(v)) return Object.keys(v);
      if (v != null && typeof v[Symbol.iterator] === "function") return v;
      return fallo(`No se puede recorrer ${nombreTipo(v)}`);
    },
    pares(v: any): Iterable<[unknown, unknown]> {
      if (esMapa(v)) return Object.entries(v);
      if (v instanceof Secuencia) return numerar(v as Iterable<unknown>);
      if (v != null && typeof v[Symbol.iterator] === "function") return Array.from(v as Iterable<unknown>).entries();
      return fallo(`No se puede recorrer ${nombreTipo(v)}`);
    },
  };
}
export type Runtime = ReturnType<typeof crearRuntime>;
