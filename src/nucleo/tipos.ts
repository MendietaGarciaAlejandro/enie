export type Tipo =
  | { c: "numero" | "texto" | "logico" | "decimal" | "nulo" | "nada" | "cualquiera" | "sql" }
  | { c: "lista" | "mapa" | "nulable"; de: Tipo }
  | { c: "funcion"; params: Tipo[]; retorno: Tipo }
  | { c: "estructura"; def: DefEstructura }
  | { c: "interfaz"; def: DefEstructura }
  | { c: "enumeracion"; def: DefEnumeracion }
  /** `libre`: todavía por deducir en una llamada. */
  | { c: "generico"; nombre: string; libre?: boolean }
  | { c: "modulo"; nombre: string; exporta: Map<string, Simbolo> };

export interface ParametroTipo { nombre: string; original: string; tipo: Tipo; opcional: boolean; resto?: boolean }
export interface InfoFuncion {
  nombre: string;
  params: ParametroTipo[];
  genericos: string[];
  retorno?: Tipo;
  /** Puede pausarse (esperar un pulso, una consulta…). Se deduce; nadie tiene que escribirlo. */
  suspende: boolean;
  /** Escrita en JavaScript. */
  nativa?: boolean;
  /** En una interfaz, los métodos sin cuerpo son obligatorios. */
  conCuerpo?: boolean;
  llamadas: Set<InfoFuncion>;
  revisar?: () => void;
}
/** Una estructura o una interfaz. */
export interface DefEstructura {
  id: string; nombre: string; nativa: boolean;
  campos: ParametroTipo[];
  metodos: Map<string, InfoFuncion>;
  /** Las interfaces que cumple. */
  interfaces: Set<DefEstructura>;
}
export interface DefEnumeracion {
  id: string; nombre: string;
  casos: Map<string, { original: string; campos: ParametroTipo[] }>;
}
export interface Simbolo {
  nombre: string; original: string; js: string; tipo: Tipo;
  clase: "variable" | "constante" | "funcion" | "estructura" | "interfaz" | "enumeracion" | "modulo";
  info?: InfoFuncion;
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
    case "numero": return "Numero";
    case "texto": return "Texto";
    case "logico": return "Logico";
    case "decimal": return "Decimal";
    case "nulo": return "nulo";
    case "nada": return "Nada";
    case "cualquiera": return "Cualquiera";
    case "sql": return "SQL";
    case "lista": return `Lista<${describir(t.de)}>`;
    case "mapa": return `Mapa<${describir(t.de)}>`;
    case "nulable": return `${describir(t.de)}?`;
    case "funcion": return `(${t.params.map(describir).join(", ")}) => ${describir(t.retorno)}`;
    case "estructura": case "interfaz": case "enumeracion": return t.def.nombre;
    case "generico": return t.libre ? "Cualquiera" : t.nombre;
    case "modulo": return `módulo ${t.nombre}`;
  }
}

export function iguales(a: Tipo, b: Tipo): boolean {
  if (a === b) return true;
  if (a.c !== b.c) return false;
  if ("de" in a && "de" in b) return iguales(a.de, b.de);
  if ((a.c === "estructura" && b.c === "estructura") || (a.c === "interfaz" && b.c === "interfaz") || (a.c === "enumeracion" && b.c === "enumeracion")) return a.def === b.def;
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
  if ((a.c === "lista" && de.c === "lista") || (a.c === "mapa" && de.c === "mapa")) return asignable(de.de, a.de);
  if (a.c === "interfaz" && de.c === "estructura") return de.def.interfaces.has(a.def) ? "si" : "no";
  if (a.c === "funcion" && de.c === "funcion") {
    if (de.params.length > a.params.length) return "no";
    if (de.params.some((p, i) => asignable(a.params[i], p) === "no")) return "no";
    return a.retorno.c === "nada" || asignable(de.retorno, a.retorno) !== "no" ? "si" : "no";
  }
  return "no";
}

export function unir(a: Tipo, b: Tipo): Tipo {
  if (iguales(a, b)) return a;
  if (a.c === "nulo") return nulable(b);
  if (b.c === "nulo") return nulable(a);
  if (a.c === "nulable" || b.c === "nulable") return nulable(unir(a.c === "nulable" ? a.de : a, b.c === "nulable" ? b.de : b));
  // [Círculo(1), Cuadrado(2)] es una lista de lo único que tienen en común.
  const interfaces = (t: Tipo) => (t.c === "estructura" ? [...t.def.interfaces] : t.c === "interfaz" ? [t.def] : []);
  const comunes = interfaces(a).filter((i) => interfaces(b).includes(i));
  if (comunes.length === 1) return { c: "interfaz", def: comunes[0] };
  return CUALQUIERA;
}

export function sustituir(t: Tipo, m: Map<string, Tipo>): Tipo {
  if (t.c === "generico") return m.get(t.nombre) ?? t;
  if ("de" in t) return { c: t.c, de: sustituir(t.de, m) };
  if (t.c === "funcion") return { c: "funcion", params: t.params.map((p) => sustituir(p, m)), retorno: sustituir(t.retorno, m) };
  return t;
}

/** Los genéricos que no se pudieron deducir pasan a ser `Cualquiera`. */
export function cerrar(t: Tipo): Tipo {
  if (t.c === "generico") return t.libre ? CUALQUIERA : t;
  if ("de" in t) return { c: t.c, de: cerrar(t.de) };
  if (t.c === "funcion") return { c: "funcion", params: t.params.map(cerrar), retorno: cerrar(t.retorno) };
  return t;
}
export function tieneLibres(t: Tipo): boolean {
  if (t.c === "generico") return !!t.libre;
  if ("de" in t) return tieneLibres(t.de);
  return t.c === "funcion" && (t.params.some(tieneLibres) || tieneLibres(t.retorno));
}

export function deducir(param: Tipo, arg: Tipo, m: Map<string, Tipo>): void {
  if (param.c === "generico" && param.libre) {
    if (!m.has(param.nombre) && arg.c !== "nada" && arg.c !== "nulo") m.set(param.nombre, arg);
  } else if (param.c === "nulable") deducir(param.de, arg.c === "nulable" ? arg.de : arg, m);
  else if ("de" in param && "de" in arg && param.c === arg.c) deducir(param.de, arg.de, m);
  else if (param.c === "funcion" && arg.c === "funcion") {
    param.params.forEach((p, i) => arg.params[i] && arg.params[i].c !== "cualquiera" && deducir(p, arg.params[i], m));
    deducir(param.retorno, arg.retorno, m);
  }
}
