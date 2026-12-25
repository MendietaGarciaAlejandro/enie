import { MUESTRAS, NOTAS, SINTES } from "@enie/musica/biblioteca/musica.ts";
import { funcionesDe } from "./cancion.ts";
import { analizarLexico, normalizar, sinTildes, type Token } from "@enie/lenguaje/nucleo/lexico.ts";

/**
 * Los bloques que se pueden dibujar: una función que solo tiene una `rejilla({ … })` o unas `notas([ … ])`.
 * Como con la canción, el código es lo único que se guarda: aquí se lee y se cambia en su sitio.
 */

export interface FilaDeRitmo { muestra: string; /** Un signo por paso: «x» un golpe, «o» uno suave, y «.» nada. */ pasos: string }
export interface NotaPuesta { tono: number; pulso: number; dura: number; /** 1 es lo normal. */ fuerza: number }
export interface BloqueVisual { clase: "ritmo" | "melodía"; filas: FilaDeRitmo[]; paso: number; notas: NotaPuesta[]; dura: number; sinte: string; volumen: number }
interface Sitio { inicio: number; fin: number }

const NADA: Omit<BloqueVisual, "clase"> = { filas: [], paso: 0.25, notas: [], dura: 4, sinte: "triangulo", volumen: 0.7 };
/** De cada altura, su nombre con sostenidos: 61 es Do4s. */
const NOMBRES = new Map(Object.entries(NOTAS).filter(([n]) => !n.endsWith("b")).sort(([a], [b]) => b.length - a.length).map(([n, t]) => [t, n]));
export const nombreDeNota = (tono: number): string => NOMBRES.get(tono) ?? String(tono);
export const percusiones = (): string[] => [...MUESTRAS];
export const instrumentos = (): string[] => [...SINTES];

const es = (t: Token | undefined, v: string) => !!t && (t.tipo === "simbolo" || t.tipo === "nombre" || t.tipo === "clave") && t.valor === v;
class AMano extends Error {}

interface Leido { visual: BloqueVisual; /** Desde «rejilla» o «notas» hasta su paréntesis. */ sitio: Sitio; /** Los textos de la rejilla, en orden. */ textos: Sitio[]; /** Qué funciones hay en el código, y dónde empieza esta. */ desde: number }
function leer(codigo: string, nombre: string): Leido | undefined {
  const f = funcionesDe(codigo).find((x) => sinTildes(x.nombre) === sinTildes(nombre));
  if (!f) return undefined;
  const ts = analizarLexico(f.codigo);
  let i = ts.findIndex((t) => es(t, "{")) + 1;
  const pedir = (v: string) => { if (!es(ts[i], v)) throw new AMano(); return ts[i++]; }, si = (v: string) => es(ts[i], v) && !!++i;
  const texto = (): Token & { valor: string } => { const t = ts[i++]; if (t?.tipo !== "texto" || t.partes!.some((p) => typeof p !== "string")) throw new AMano(); return { ...t, valor: t.partes!.join("") }; };
  const numero = () => { const t = ts[i++]; if (t?.tipo !== "numero") throw new AMano(); return Number(t.valor); };
  const separados = (fin: string, uno: () => void) => { while (!si(fin)) { uno(); if (!si(",")) { pedir(fin); break; } } };
  /** Los que van detrás de lo principal, siempre con su nombre. */
  const ajustes = (leer: Record<string, () => void>) => { while (si(",") && !es(ts[i], ")")) { const n = ts[i++].valor; if (!Object.hasOwn(leer, n)) throw new AMano(); pedir(":"); leer[n](); } };
  try {
    const { inicio } = ts[i], textos: Sitio[] = [], ritmo = es(ts[i], "rejilla"), b: BloqueVisual = { clase: ritmo ? "ritmo" : "melodía", ...NADA, filas: [], notas: [] };
    if (!ritmo && !es(ts[i], "notas")) return undefined;
    i++;
    pedir("(");
    if (ritmo) {
      pedir("{");
      separados("}", () => {
        const t = ts[i], muestra = t.tipo === "texto" ? texto().valor : t.tipo === "nombre" ? (i++, t.original) : undefined;
        if (muestra === undefined) throw new AMano();
        pedir(":");
        const p = texto();
        if (/[^xo.]/.test(p.valor)) throw new AMano();
        b.filas.push({ muestra, pasos: p.valor });
        textos.push(p);
      });
      ajustes({ paso: () => { b.paso = numero(); } });
      // Todas las filas tienen que medir lo mismo para verse como una cuadrícula.
      if (new Set(b.filas.map((x) => x.pasos.length)).size > 1) throw new AMano();
    } else {
      pedir("[");
      separados("]", () => {
        pedir("(");
        const t = ts[i++], tono = t.tipo === "numero" ? Number(t.valor) : t.tipo === "nombre" && Object.hasOwn(NOTAS, t.valor) ? NOTAS[t.valor] : undefined;
        if (tono === undefined || !Number.isInteger(tono)) throw new AMano();
        pedir(","); const pulso = numero(); pedir(","); const dura = numero(), fuerza = si(",") && !es(ts[i], ")") ? numero() : 1; si(","); pedir(")");
        b.notas.push({ tono, pulso, dura, fuerza });
      });
      ajustes({ dura: () => { b.dura = numero(); }, sinte: () => { b.sinte = texto().valor; }, volumen: () => { b.volumen = numero(); } });
    }
    const { fin } = pedir(")");
    si(";");
    pedir("}");
    if (ts[i].tipo !== "fin") return undefined;
    return { visual: b, sitio: { inicio, fin }, textos, desde: f.sitio.inicio };
  } catch (e) { if (e instanceof AMano) return undefined; throw e; }
}

const entreComillas = (s: string) => `"${s.replace(/[\\"{}]/g, "\\$&").replaceAll("\n", "\\n")}"`, corto = (n: number) => String(+n.toFixed(4));
function escribir(b: BloqueVisual): string {
  if (b.clase === "ritmo") {
    const clave = (m: string) => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(m) ? m : entreComillas(m));
    return `rejilla({\n${b.filas.map((f) => `        ${clave(f.muestra)}: "${f.pasos}",\n`).join("")}    }${b.paso === NADA.paso ? "" : `, paso: ${corto(b.paso)}`})`;
  }
  const notas = b.notas.toSorted((x, y) => x.pulso - y.pulso || y.tono - x.tono).map((n) => `        (${nombreDeNota(n.tono)}, ${corto(n.pulso)}, ${corto(n.dura)}${n.fuerza === 1 ? "" : `, ${corto(n.fuerza)}`}),\n`).join("");
  return `notas([${notas ? `\n${notas}    ` : ""}]${b.dura === NADA.dura ? "" : `, dura: ${corto(b.dura)}`}${b.sinte === NADA.sinte ? "" : `, sinte: ${entreComillas(b.sinte)}`}${b.volumen === NADA.volumen ? "" : `, volumen: ${corto(b.volumen)}`})`;
}

/** Cómo se dibuja esa función, o nada si está escrita de otra forma. */
export const bloqueVisual = (codigo: string, nombre: string): BloqueVisual | undefined => leer(codigo, nombre)?.visual;

/** Cambia el dibujo de un bloque. Si en una rejilla solo cambian golpes, se tocan esos textos y nada más. */
export function cambiarBloque(codigo: string, nombre: string, b: BloqueVisual): string {
  const s = normalizar(codigo), l = leer(s, nombre);
  if (!l) return codigo;
  const poner = (t: string, { inicio, fin }: Sitio, por: string) => t.slice(0, l.desde + inicio) + por + t.slice(l.desde + fin);
  const { visual: v } = l;
  if (v.clase === "ritmo" && b.clase === "ritmo" && v.paso === b.paso && v.filas.length === b.filas.length && v.filas.every((f, i) => f.muestra === b.filas[i].muestra)) {
    return b.filas.reduceRight((t, f, i) => (f.pasos === v.filas[i].pasos ? t : poner(t, l.textos[i], `"${f.pasos}"`)), s);
  }
  return poner(s, l.sitio, escribir(b));
}

/** Una función con ese dibujo. Lo que no se diga es lo normal. */
export const funcionDibujada = (nombre: string, b: Partial<BloqueVisual> & Pick<BloqueVisual, "clase">): string => `función ${nombre}() {\n    ${escribir({ ...NADA, ...b })}\n}`;

/** El código de un bloque para empezar, de un compás. */
export function bloqueNuevo(clase: BloqueVisual["clase"], pulsos = 4): string {
  const b: BloqueVisual = { ...NADA, clase, filas: ["bombo", "caja", "charles"].map((muestra) => ({ muestra, pasos: ".".repeat(Math.round(pulsos / NADA.paso)) })), notas: [], dura: clase === "ritmo" ? NADA.dura : pulsos, sinte: clase === "ritmo" ? NADA.sinte : "piano" };
  return `función ${clase}() {\n    ${escribir(b)}\n}`;
}

/** Cambia el nombre de una función en todo el programa. Nada si ese nombre no vale o ya se usa. */
export function llamarFuncion(codigo: string, de: string, a: string): string | undefined {
  const s = normalizar(codigo), nuevo = a.trim().replace(/\s+/g, "_");
  let ts: Token[];
  try { ts = analizarLexico(s); const [t, fin] = analizarLexico(nuevo); if (t.tipo !== "nombre" || fin?.tipo !== "fin") return undefined; } catch { return undefined; }
  const viejo = sinTildes(de), usos: Sitio[] = [];
  /** También dentro de los textos, en lo que va entre llaves. */
  const mirar = (lista: Token[]): boolean => lista.every((t, i) => {
    if (t.tipo === "texto") return t.partes!.every((p) => typeof p === "string" || mirar(p));
    if (t.tipo !== "nombre" || es(lista[i - 1], ".")) return true;
    if (t.valor === viejo) usos.push(t); else if (t.valor === sinTildes(nuevo)) return false;
    return true;
  });
  if (!mirar(ts)) return undefined;
  return usos.sort((x, y) => y.inicio - x.inicio).reduce((t, { inicio, fin }) => t.slice(0, inicio) + nuevo + t.slice(fin), s);
}
