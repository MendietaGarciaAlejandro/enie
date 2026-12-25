import { analizarLexico, normalizar, sinTildes, type Token } from "@enie/lenguaje/nucleo/lexico.ts";

/**
 * La canción que hay escrita en un programa, para verla y moverla como una línea de tiempo.
 * El código es lo único que se guarda: aquí se lee `canción([ … ])` y se cambia en su sitio, sin tocar lo demás.
 */

export interface BloquePuesto { nombre: string; compas: number; dura: number }
/** Los ajustes de una pista que se escriben solo si no son los de siempre. */
export interface Ajustes { volumen: number; lado: number; eco: number; reverberacion: number; callada: boolean; /** El canal por el que sale hacia otro programa, o 0. */ midi: number; /** El nombre de la salida; vacío, la primera. */ salida: string }
export interface PistaPuesta extends Ajustes { nombre: string; bloques: BloquePuesto[] }
const NORMALES: Ajustes = { volumen: 1, lado: 0, eco: 0, reverberacion: 0, callada: false, midi: 0, salida: "" };
const CLAVES = Object.keys(NORMALES) as (keyof Ajustes)[], SE_ESCRIBE: Partial<Record<keyof Ajustes, string>> = { reverberacion: "reverberación" };
export const pistaNueva = (nombre: string): PistaPuesta => ({ nombre, bloques: [], ...NORMALES });
/** Un trozo del código con su sitio. */
interface Sitio { inicio: number; fin: number }
/** Los pulsos de un compás si no se dice nada. */
const PULSOS = 4;
interface Leida { pistas: PistaPuesta[]; pulsos: number; /** Desde la lista de pistas hasta el último paréntesis. */ suCompas: Sitio; sitio: Sitio; /** Dónde están los dos números de cada bloque, si están escritos. */ numeros: ([Sitio, Sitio] | undefined)[][]; /** Dónde están el nombre y los ajustes de cada pista. */ partes: { nombre: Sitio; ajustes: Sitio }[] }

/** No está escrita de una forma que se pueda mover con el ratón: hay cuentas, listas hechas aparte… */
class AMano extends Error {}

function tokens(codigo: string): Token[] | undefined { try { return analizarLexico(codigo); } catch { return undefined; } }
const es = (t: Token | undefined, v: string) => !!t && (t.tipo === "simbolo" || t.tipo === "nombre" || t.tipo === "clave") && t.valor === v;
/** Los que están fuera de cualquier paréntesis o llave. */
function* sueltos(ts: Token[]): Generator<number> {
  let dentro = 0;
  for (const [i, t] of ts.entries()) {
    if (t.tipo === "simbolo" && /^[)\]}]$/.test(t.valor)) dentro--;
    if (!dentro) yield i;
    if (t.tipo === "simbolo" && /^[([{]$/.test(t.valor)) dentro++;
  }
}

/** Nada si el programa no tiene canción, y `"a mano"` si la tiene pero no se puede leer así. */
function leer(codigo: string): Leida | "a mano" | undefined {
  const ts = tokens(codigo);
  if (!ts) return "a mano";
  let i = -1;
  for (const j of sueltos(ts)) if (es(ts[j], "cancion") && es(ts[j + 1], "(") && !es(ts[j - 1], "funcion")) { if (i >= 0) return "a mano"; i = j; }
  if (i < 0) return undefined;
  const inicio = ts[i].inicio, pistas: PistaPuesta[] = [], numeros: Leida["numeros"] = [], partes: Leida["partes"] = [];
  const pedir = (v: string) => { if (!es(ts[i], v)) throw new AMano(); return ts[i++]; }, si = (v: string) => es(ts[i], v) && !!++i;
  const numero = (): [number, Sitio] => { const t = ts[i++]; if (t?.tipo !== "numero" || !Number.isInteger(Number(t.valor)) || Number(t.valor) < 1) throw new AMano(); return [Number(t.valor), t]; };
  /** `[ a, b, c ]`, con coma final o sin ella. */
  const lista = (uno: () => void) => { pedir("["); while (!si("]")) { uno(); if (!si(",")) { pedir("]"); break; } } };
  try {
    i++;
    pedir("(");
    lista(() => {
      pedir("pista"); pedir("(");
      const t = ts[i++];
      if (t?.tipo !== "texto" || t.partes!.some((p) => typeof p !== "string")) throw new AMano();
      const p = pistaNueva(t.partes!.join("")), suyos: Leida["numeros"][number] = [];
      pedir(",");
      lista(() => {
        pedir("bloque"); pedir("(");
        const n = ts[i++];
        if (n?.tipo !== "nombre") throw new AMano();
        const b: BloquePuesto = { nombre: n.original, compas: 1, dura: 4 }, donde: { compas?: Sitio; dura?: Sitio } = {};
        for (const orden of ["compas", "dura"] as const) {
          if (!si(",") || es(ts[i], ")")) break;
          const cual = es(ts[i + 1], ":") ? ts[i].valor : orden;
          if (cual !== "compas" && cual !== "dura") throw new AMano();
          if (es(ts[i + 1], ":")) i += 2;
          [b[cual], donde[cual]] = numero();
        }
        si(",");
        pedir(")");
        p.bloques.push(b);
        suyos.push(donde.compas && donde.dura ? [donde.compas, donde.dura] : undefined);
      });
      const desde = ts[i - 1].fin;
      while (si(",") && !es(ts[i], ")")) {
        const cual = ts[i++].valor as keyof Ajustes;
        if (!CLAVES.includes(cual)) throw new AMano();
        pedir(":");
        if (cual === "salida") {
          const s = ts[i++];
          if (s?.tipo !== "texto" || s.partes!.some((x) => typeof x !== "string")) throw new AMano();
          p.salida = s.partes!.join("");
        } else if (cual === "callada") { p.callada = es(ts[i], "verdadero"); if (!p.callada) pedir("falso"); else i++; } else {
          const menos = si("-"), n = ts[i++];
          if (n?.tipo !== "numero") throw new AMano();
          p[cual] = (menos ? -1 : 1) * Number(n.valor);
        }
      }
      const cierra = pedir(")");
      partes.push({ nombre: t, ajustes: { inicio: desde, fin: cierra.inicio } });
      pistas.push(p);
      numeros.push(suyos);
    });
    const desde = ts[i - 1].fin;
    let pulsos = PULSOS;
    if (si(",") && !es(ts[i], ")")) {
      if (es(ts[i + 1], ":")) { pedir("pulsos"); pedir(":"); }
      [pulsos] = numero();
      si(",");
    }
    const cierra = pedir(")");
    return { pistas, pulsos, suCompas: { inicio: desde, fin: cierra.inicio }, sitio: { inicio, fin: cierra.fin }, numeros, partes };
  } catch (e) { if (e instanceof AMano) return "a mano"; throw e; }
}

const texto = (s: string) => `"${s.replace(/[\\"{}]/g, "\\$&").replaceAll("\n", "\\n")}"`;
const comoSeEscribe = (x: number | boolean | string) => (typeof x === "boolean" ? (x ? "verdadero" : "falso") : typeof x === "string" ? texto(x) : String(+x.toFixed(2)));
const ajustes = (p: Ajustes) => CLAVES.filter((k) => p[k] !== NORMALES[k]).map((k) => `, ${SE_ESCRIBE[k] ?? k}: ${comoSeEscribe(p[k])}`).join("");
const conPulsos = (n: number) => (n === PULSOS ? "" : `, pulsos: ${n}`);
function escribir(pistas: PistaPuesta[], pulsos = PULSOS): string {
  const deUna = (p: PistaPuesta) => (p.bloques.length
    ? `    pista(${texto(p.nombre)}, [\n${p.bloques.map((b) => `        bloque(${b.nombre}, compás: ${b.compas}, dura: ${b.dura}),\n`).join("")}    ]${ajustes(p)}),\n`
    : `    pista(${texto(p.nombre)}, []${ajustes(p)}),\n`);
  return `canción([\n${pistas.map(deUna).join("")}]${conPulsos(pulsos)})`;
}
const cambiar = (s: string, { inicio, fin }: Sitio, por: string) => s.slice(0, inicio) + por + s.slice(fin);

/** Las pistas, o nada si la canción no se puede leer. Sin canción, ninguna. */
export function pistasDe(codigo: string): PistaPuesta[] | undefined {
  const l = leer(codigo);
  return l === "a mano" ? undefined : l?.pistas ?? [];
}

/** Cuántos pulsos tiene cada compás de la canción. */
export function pulsosDe(codigo: string): number {
  const l = leer(codigo);
  return typeof l === "object" ? l.pulsos : PULSOS;
}
export function cambiarPulsos(codigo: string, pulsos: number): string {
  const s = normalizar(codigo), l = leer(s);
  return typeof l === "object" && l.pulsos !== pulsos ? cambiar(s, l.suCompas, conPulsos(pulsos)) : codigo;
}

/** Cambia la canción del programa. Si solo se mueven bloques, se tocan sus números y nada más: los comentarios siguen ahí. */
export function cambiarCancion(codigo: string, como: (pistas: PistaPuesta[]) => void): string {
  const s = normalizar(codigo), l = leer(s);
  if (l === "a mano") return codigo;
  const pistas = structuredClone(l?.pistas ?? []);
  como(pistas);
  for (const p of pistas) p.bloques.sort((a, b) => a.compas - b.compas);
  if (!l) {
    const usa = /^[ \t]*(exportar\s+)?usar\s+"ñ\/estudio"/m.test(s) ? "" : 'usar "ñ/estudio"\n';
    return `${usa}${s.trimEnd()}\n\n${escribir(pistas)}\n`;
  }
  const iguales = pistas.length === l.pistas.length && pistas.every((p, i) => p.bloques.length === l.pistas[i].bloques.length && p.bloques.every((b, j) => b.nombre === l.pistas[i].bloques[j].nombre && l.numeros[i][j]));
  if (!iguales) return cambiar(s, l.sitio, escribir(pistas, l.pulsos));
  const cambios = pistas.flatMap((p, i): [Sitio, string][] => [
    ...p.bloques.flatMap((b, j): [Sitio, string][] => { const [c, d] = l.numeros[i][j]!; return [[c, String(b.compas)], [d, String(b.dura)]]; }),
    ...(p.nombre === l.pistas[i].nombre ? [] : [[l.partes[i].nombre, texto(p.nombre)] as [Sitio, string]]),
    ...(ajustes(p) === ajustes(l.pistas[i]) ? [] : [[l.partes[i].ajustes, ajustes(p)] as [Sitio, string]]),
  ]);
  // De atrás adelante, para que un cambio no mueva los que faltan.
  return cambios.sort(([a], [b]) => b.inicio - a.inicio).reduce((t, [donde, por]) => (t.slice(donde.inicio, donde.fin) === por ? t : cambiar(t, donde, por)), s);
}

export interface Funcion { nombre: string; codigo: string; sitio: Sitio; suNombre: Sitio }
/** Las funciones que pueden ser un bloque: las que no reciben nada. Con el comentario que tengan justo encima. */
export function funcionesDe(codigo: string): Funcion[] {
  const s = normalizar(codigo), ts = tokens(s) ?? [], r: Funcion[] = [];
  for (const i of sueltos(ts)) {
    if (!es(ts[i], "funcion") || ts[i + 1]?.tipo !== "nombre" || !es(ts[i + 2], "(") || !es(ts[i + 3], ")")) continue;
    let j = i + 4, dentro = 0;
    while (j < ts.length && !es(ts[j], "{")) j++;
    for (; j < ts.length; j++) { if (es(ts[j], "{")) dentro++; if (es(ts[j], "}") && !--dentro) break; }
    if (j >= ts.length) continue;
    let { inicio } = ts[i];
    for (;;) { const m = /(?:^|\n)([ \t]*\/\/[^\n]*\n)[ \t]*$/.exec(s.slice(0, inicio)); if (!m) break; inicio -= s.slice(0, inicio).length - s.slice(0, inicio).lastIndexOf(m[1]); }
    r.push({ nombre: ts[i + 1].original, codigo: s.slice(inicio, ts[j].fin), sitio: { inicio, fin: ts[j].fin }, suNombre: { inicio: ts[i + 1].inicio - inicio, fin: ts[i + 1].fin - inicio } });
  }
  return r;
}

/** Mete una función en el programa, antes de la canción. Si ya hay otra distinta con su nombre, le pone un número. */
export function meterFuncion(codigo: string, suya: string): { nombre: string; codigo: string } | undefined {
  const [f] = funcionesDe(suya), s = normalizar(codigo);
  if (!f) return undefined;
  const hay = funcionesDe(s);
  if (hay.some((x) => x.codigo === f.codigo)) return { nombre: f.nombre, codigo: s };
  const usados = new Set((tokens(s) ?? []).filter((t) => t.tipo === "nombre").map((t) => t.valor));
  let nombre = f.nombre;
  for (let n = 2; usados.has(sinTildes(nombre)); n++) nombre = `${f.nombre}_${n}`;
  const nueva = cambiar(f.codigo, f.suNombre, nombre), l = leer(s), en = typeof l === "object" ? l.sitio.inicio : s.length;
  return { nombre, codigo: `${s.slice(0, en).trimEnd()}\n\n${nueva}\n\n${s.slice(en)}`.replace(/^\n+/, "") };
}

/** El mismo programa, con todas las pistas calladas menos una. */
export const soloPista = (codigo: string, pista: number): string => cambiarCancion(codigo, (ps) => { for (const [i, p] of ps.entries()) p.callada = i !== pista; });

/** El mismo programa, pero en lugar de la canción suena solo una de sus funciones. */
export function soloFuncion(codigo: string, nombre: string): string {
  const s = normalizar(codigo), l = leer(s), bucle = `en_vivo(${texto(nombre)}) { ${nombre}() }`;
  return typeof l === "object" ? cambiar(s, l.sitio, bucle) : `${s.trimEnd()}\n${bucle}\n`;
}
