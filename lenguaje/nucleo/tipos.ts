import type { Posicion } from "./errores.ts";

export type Tipo =
  | { c: "numero" | "texto" | "logico" | "decimal" | "nulo" | "nada" | "sql" }
  /** `sinDeducir`: aún no se sabe, como el tipo de `Opción.Nada`; vale cualquiera que venga después. */
  | { c: "cualquiera"; sinDeducir?: boolean }
  | { c: "lista" | "secuencia" | "mapa" | "nulable"; de: Tipo }
  | { c: "tupla"; partes: Tipo[] }
  | { c: "funcion"; params: Tipo[]; retorno: Tipo }
  | { c: "estructura" | "interfaz"; def: DefEstructura; args: Tipo[] }
  | { c: "enumeracion"; def: DefEnumeracion; args: Tipo[] }
  /** `libre`: todavía por deducir en una llamada. */
  | { c: "generico"; nombre: string; libre?: boolean }
  | { c: "modulo"; nombre: string; exporta: Map<string, Simbolo> };

/** Dónde se define algo. */
export interface Lugar { modulo: string; pos: Posicion }
export interface ParametroTipo { nombre: string; original: string; tipo: Tipo; opcional: boolean; resto?: boolean; lugar?: Lugar }
export interface InfoFuncion {
  nombre: string;
  /** Qué hace, según el comentario que tiene encima. */
  doc?: string;
  lugar?: Lugar;
  params: ParametroTipo[];
  genericos: string[];
  retorno?: Tipo;
  /** Puede pausarse (esperar un pulso, una consulta…). Se deduce; nadie tiene que escribirlo. */
  suspende: boolean;
  /** Se sabe con seguridad que se pausa; `suspende` incluye también las que solo podrían. */
  espera?: boolean;
  /** Contiene `producir`: devuelve una secuencia, y su cuerpo se ejecuta al recorrerla. */
  produce?: boolean;
  /** Es `comprobar`, de ñ/pruebas: al fallar enseña los dos valores que compara. */
  comprueba?: boolean;
  /** A quién llama el cuerpo de una secuencia. No pausa a quien la crea. */
  dentro?: Set<InfoFuncion>;
  /** Escrita en JavaScript. */
  nativa?: boolean;
  /** En una interfaz, los métodos sin cuerpo son obligatorios. */
  conCuerpo?: boolean;
  llamadas: Set<InfoFuncion>;
  revisar?: () => void;
}
/** `operador +(otro: T)` para los valores de tipo `tipo`. Sin parámetro, es el signo menos. */
export interface Operador {
  simbolo: string; tipo: Tipo; genericos: string[]; info: InfoFuncion;
  js: string;
  /** Lo define la propia estructura: se llama como método, sin importar de qué módulo venga. */
  metodo: boolean;
}
/** Una estructura o una interfaz. */
export interface DefEstructura {
  id: string; nombre: string; nativa: boolean;
  campos: ParametroTipo[];
  metodos: Map<string, InfoFuncion>;
  operadores: Operador[];
  /** Cómo se crea a partir de un texto: `Fecha.desde("2026-12-31")`. */
  desde?: InfoFuncion;
  /** Sus tipos genéricos, con un identificador único: `T@7`. */
  genericos: string[];
  /** Las interfaces que cumple, y con qué tipos. */
  interfaces: Map<DefEstructura, Tipo[]>;
}
export interface DefEnumeracion {
  id: string; nombre: string;
  genericos: string[];
  casos: Map<string, { original: string; campos: ParametroTipo[]; lugar?: Lugar }>;
}
export interface Simbolo {
  nombre: string; original: string; js: string; tipo: Tipo;
  clase: "variable" | "constante" | "funcion" | "estructura" | "interfaz" | "enumeracion" | "modulo";
  info?: InfoFuncion;
  lugar?: Lugar;
  doc?: string;
  /** El mismo en todas las copias, al pasar de un módulo a otro. */
  identidad?: object;
  def?: DefEstructura;
  interfaz?: DefEstructura;
  enumeracion?: DefEnumeracion;
}

export const NUMERO: Tipo = { c: "numero" }, TEXTO: Tipo = { c: "texto" }, LOGICO: Tipo = { c: "logico" };
export const DECIMAL: Tipo = { c: "decimal" }, NULO: Tipo = { c: "nulo" }, NADA: Tipo = { c: "nada" };
export const CUALQUIERA: Tipo = { c: "cualquiera" }, SQL: Tipo = { c: "sql" };
export const SIMPLES: Record<string, Tipo> = {
  Numero: NUMERO, Texto: TEXTO, Logico: LOGICO, Decimal: DECIMAL, Nada: NADA, Cualquiera: CUALQUIERA, SQL,
};

export const lista = (de: Tipo): Tipo => ({ c: "lista", de });
export const nulable = (de: Tipo): Tipo => (de.c === "nulable" || de.c === "nulo" || de.c === "cualquiera" ? de : { c: "nulable", de });

export function describir(t: Tipo): string {
  switch (t.c) {
    case "numero": return "Número";
    case "texto": return "Texto";
    case "logico": return "Lógico";
    case "decimal": return "Decimal";
    case "nulo": return "nulo";
    case "nada": return "Nada";
    case "cualquiera": return "Cualquiera";
    case "sql": return "SQL";
    case "lista": return `Lista<${describir(t.de)}>`;
    case "secuencia": return `Secuencia<${describir(t.de)}>`;
    case "mapa": return `Mapa<${describir(t.de)}>`;
    case "nulable": return `${describir(t.de)}?`;
    case "tupla": return `(${t.partes.map(describir).join(", ")})`;
    case "funcion": return `(${t.params.map(describir).join(", ")}) => ${describir(t.retorno)}`;
    case "estructura": case "interfaz": case "enumeracion": return t.def.nombre + (t.args.length ? `<${t.args.map(describir).join(", ")}>` : "");
    case "generico": return t.libre ? "Cualquiera" : t.nombre.replace(/@.*/, "");
    case "modulo": return `módulo ${t.nombre}`;
  }
}

const listar = (ps: ParametroTipo[]) => ps.map((p) => `${p.resto ? "..." : ""}${p.original}: ${describir(p.tipo)}${p.opcional ? " = …" : ""}`).join(", ");
/** Cómo se escribiría la primera línea de una función. */
export function describirFuncion(info: InfoFuncion, quien = "función"): string {
  const genericos = info.genericos.length ? `<${info.genericos.map((g) => g.replace(/@.*/, "")).join(", ")}>` : "";
  const r = info.retorno;
  return `${quien} ${info.nombre}${genericos}(${listar(info.params)})${!r || r.c === "nada" ? "" : `: ${describir(r)}`}`;
}
export function describirSimbolo(s: Simbolo): string {
  if (s.info && s.clase === "funcion") return describirFuncion(s.info);
  if (s.def) return `estructura ${s.def.nombre}(${listar(s.def.campos)})`;
  if (s.interfaz) return `interfaz ${s.interfaz.nombre}`;
  if (s.enumeracion) return `enumeración ${s.enumeracion.nombre} { ${[...s.enumeracion.casos.values()].map((c) => c.original).join(", ")} }`;
  return s.tipo.c === "modulo" ? `módulo "${s.tipo.nombre}"` : `${s.clase} ${s.original}: ${describir(s.tipo)}`;
}

export function iguales(a: Tipo, b: Tipo): boolean {
  if (a === b) return true;
  if (a.c !== b.c) return false;
  if ("de" in a && "de" in b) return iguales(a.de, b.de);
  if ("args" in a && "args" in b) return a.def === b.def && a.args.every((x, i) => iguales(x, b.args[i]));
  if (a.c === "tupla" && b.c === "tupla") return a.partes.length === b.partes.length && a.partes.every((x, i) => iguales(x, b.partes[i]));
  if (a.c === "generico" && b.c === "generico") return a.nombre === b.nombre;
  if (a.c === "funcion" && b.c === "funcion") {
    return a.params.length === b.params.length && a.params.every((p, i) => iguales(p, b.params[i])) && iguales(a.retorno, b.retorno);
  }
  return a.c !== "modulo";
}

/** "comprobar": vale, pero hay que verificar el valor al ejecutar porque viene de `Cualquiera`. */
export function asignable(de: Tipo, a: Tipo): "si" | "comprobar" | "no" {
  if (iguales(de, a)) return "si";
  if (a.c === "generico" && a.libre) return de.c === "nada" ? "no" : "si";
  if (a.c === "cualquiera") return de.c === "nada" || de.c === "modulo" ? "no" : "si";
  if (a.c === "nada") return "no";
  if (de.c === "cualquiera") return a.c === "generico" || a.c === "funcion" ? "si" : a.c === "sql" ? "no" : "comprobar";
  if (a.c === "nulable") return de.c === "nulo" ? "si" : asignable(de.c === "nulable" ? de.de : de, a.de);
  // Una secuencia solo se lee, así que una lista sirve como secuencia.
  if (a.c === "secuencia" && (de.c === "secuencia" || de.c === "lista")) return asignable(de.de, a.de);
  if ((a.c === "lista" && de.c === "lista") || (a.c === "mapa" && de.c === "mapa")) return asignable(de.de, a.de);
  if (a.c === "tupla" && de.c === "tupla") {
    // Le pueden faltar los últimos, si pueden ser nulos. Al ejecutar se completa.
    const faltan = a.partes.slice(de.partes.length);
    if (a.partes.length < de.partes.length || faltan.some((x) => x.c !== "nulable")) return "no";
    const rs = de.partes.map((x, i) => asignable(x, a.partes[i]));
    return rs.includes("no") ? "no" : faltan.length || rs.includes("comprobar") ? "comprobar" : "si";
  }
  if ("args" in a && "args" in de) {
    // Caja<Numero> no vale como Caja<Numero?>: quien la reciba podría guardar un nulo dentro.
    const suyos = a.def === de.def ? de.args : a.c === "interfaz" ? argsDeInterfaz(de, a.def) : undefined;
    return suyos?.every((x, i) => {
      const y = a.args[i];
      return iguales(x, y) || x.c === "cualquiera" || y.c === "cualquiera" || ((tieneLibres(x) || tieneLibres(y)) && asignable(x, y) !== "no");
    }) ? "si" : "no";
  }
  if (a.c === "funcion" && de.c === "funcion") {
    if (de.params.length > a.params.length) return "no";
    if (de.params.some((p, i) => asignable(a.params[i], p) === "no")) return "no";
    // Si se espera cualquier cosa, también vale no devolver nada: es nulo.
    if (de.retorno.c === "nada" && a.retorno.c === "cualquiera") return "si";
    return a.retorno.c === "nada" || asignable(de.retorno, a.retorno) !== "no" ? "si" : "no";
  }
  return "no";
}

export function unir(a: Tipo, b: Tipo): Tipo {
  if (iguales(a, b)) return a;
  if (a.c === "nulo") return nulable(b);
  if (b.c === "nulo") return nulable(a);
  if (a.c === "nulable" || b.c === "nulable") return nulable(unir(a.c === "nulable" ? a.de : a, b.c === "nulable" ? b.de : b));
  if (a.c === "tupla" && b.c === "tupla" && a.partes.length === b.partes.length) return { c: "tupla", partes: a.partes.map((x, i) => unir(x, b.partes[i])) };
  // [Círculo(1), Cuadrado(2)] es una lista de lo único que tienen en común.
  if (!("args" in a && "args" in b)) return CUALQUIERA;
  const juntar = (xs: Tipo[], ys: Tipo[]) => xs.map((x, i) => {
    const y = ys[i];
    return x.c === "cualquiera" && x.sinDeducir ? y : y.c === "cualquiera" && y.sinDeducir ? x : iguales(x, y) ? x : CUALQUIERA;
  });
  if (a.def === b.def) return { ...a, args: juntar(a.args, b.args) } as Tipo;
  const interfaces = (t: Tipo) => (t.c === "estructura" ? [...t.def.interfaces.keys()] : t.c === "interfaz" ? [t.def] : []);
  const comunes = interfaces(a).filter((i) => interfaces(b).includes(i));
  if (comunes.length === 1) return { c: "interfaz", def: comunes[0], args: juntar(argsDeInterfaz(a, comunes[0])!, argsDeInterfaz(b, comunes[0])!) };
  return CUALQUIERA;
}

/** Con qué tipos cumple `t` la interfaz `i`, o `undefined` si no la cumple. */
export function argsDeInterfaz(t: Tipo, i: DefEstructura): Tipo[] | undefined {
  if (t.c === "interfaz") return t.def === i ? t.args : undefined;
  if (t.c !== "estructura") return undefined;
  const m = new Map(t.def.genericos.map((g, n) => [g, t.args[n]]));
  return t.def.interfaces.get(i)?.map((x) => sustituir(x, m));
}
/** Qué son, en `t`, los genéricos de su definición y los de sus interfaces. */
export function genericosDe(t: Tipo): Map<string, Tipo> {
  const m = new Map<string, Tipo>();
  if (!("args" in t)) return m;
  t.def.genericos.forEach((g, n) => m.set(g, t.args[n]));
  if (t.c === "estructura") for (const i of t.def.interfaces.keys()) i.genericos.forEach((g, n) => m.set(g, argsDeInterfaz(t, i)![n]));
  return m;
}

export function sustituir(t: Tipo, m: Map<string, Tipo>): Tipo {
  if (t.c === "generico") return m.get(t.nombre) ?? t;
  if ("de" in t) return { c: t.c, de: sustituir(t.de, m) };
  if ("args" in t) return t.args.length ? { ...t, args: t.args.map((x) => sustituir(x, m)) } as Tipo : t;
  if (t.c === "tupla") return { c: "tupla", partes: t.partes.map((x) => sustituir(x, m)) };
  if (t.c === "funcion") return { c: "funcion", params: t.params.map((p) => sustituir(p, m)), retorno: sustituir(t.retorno, m) };
  return t;
}

/** Los genéricos que no se pudieron deducir pasan a ser `Cualquiera`. */
export function cerrar(t: Tipo): Tipo {
  if (t.c === "generico") return t.libre ? CUALQUIERA : t;
  if ("de" in t) return { c: t.c, de: cerrar(t.de) };
  if ("args" in t) return t.args.length ? { ...t, args: t.args.map((x) => (x.c === "generico" && x.libre ? { c: "cualquiera", sinDeducir: true } : cerrar(x))) } as Tipo : t;
  if (t.c === "tupla") return { c: "tupla", partes: t.partes.map(cerrar) };
  if (t.c === "funcion") return { c: "funcion", params: t.params.map(cerrar), retorno: cerrar(t.retorno) };
  return t;
}
export function tieneLibres(t: Tipo): boolean {
  if (t.c === "generico") return !!t.libre;
  if ("de" in t) return tieneLibres(t.de);
  if ("args" in t) return t.args.some(tieneLibres);
  if (t.c === "tupla") return t.partes.some(tieneLibres);
  return t.c === "funcion" && (t.params.some(tieneLibres) || tieneLibres(t.retorno));
}

export function deducir(param: Tipo, arg: Tipo, m: Map<string, Tipo>): void {
  if (param.c === "generico" && param.libre) {
    if (!m.has(param.nombre) && arg.c !== "nada" && arg.c !== "nulo" && !(arg.c === "cualquiera" && arg.sinDeducir)) m.set(param.nombre, arg);
  } else if (param.c === "nulable") deducir(param.de, arg.c === "nulable" ? arg.de : arg, m);
  else if ("de" in param && "de" in arg && (param.c === arg.c || (param.c === "secuencia" && arg.c === "lista"))) deducir(param.de, arg.de, m);
  else if (param.c === "tupla" && arg.c === "tupla") param.partes.forEach((p, i) => arg.partes[i] && deducir(p, arg.partes[i], m));
  else if ("args" in param && "args" in arg) {
    const suyos = param.def === arg.def ? arg.args : param.c === "interfaz" ? argsDeInterfaz(arg, param.def) : undefined;
    suyos?.forEach((x, i) => deducir(param.args[i], x, m));
  } else if (param.c === "funcion" && arg.c === "funcion") {
    param.params.forEach((p, i) => arg.params[i] && arg.params[i].c !== "cualquiera" && deducir(p, arg.params[i], m));
    deducir(param.retorno, arg.retorno, m);
  }
}
