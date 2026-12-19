import { analizarLexico, normalizar, type Token } from "./lexico.ts";
import { tokensConPapel } from "./sintaxis.ts";

/**
 * Da siempre el mismo aspecto al código: sangría, espacios, líneas en blanco y tildes de las
 * palabras del lenguaje. Respeta dónde se parten las líneas, los textos y los comentarios.
 * Si el código tiene un error de sintaxis, lanza ese error.
 */
export function formatear(fuente: string): string {
  const s = normalizar(fuente), tokens = tokensConPapel(fuente);
  const r = escribir(agrupar(piezas(s, tokens)));
  comprobar(tokens, analizarLexico(r));
  return r;
}

const SANGRIA = "    ";
/** Las palabras del lenguaje que llevan tilde, por si se escribieron sin ella. */
const CON_TILDE: Record<string, string> = { funcion: "función", segun: "según", enumeracion: "enumeración", Numero: "Número", Logico: "Lógico" };

/** Un token o un comentario. */
interface Pieza { texto: string; token?: Token; saltos: number; hueco: number }

const es = (t: Token | undefined, ...vs: string[]) => t?.tipo === "simbolo" && vs.includes(t.valor);
const abre = (t: Token | undefined) => es(t, "(", "[", "{");
const cierra = (t: Token | undefined) => es(t, ")", "]", "}");
/** Un símbolo entre dos valores, que deja la expresión a medias si acaba la línea. */
const enlaza = (t: Token | undefined) => t?.papel === "operador" ||
  (!t?.papel && es(t, "+", "-", "*", "/", "%", "**", "==", "!=", "<", ">", "<=", ">=", "??", "=", "+=", "-=", "*=", "/=", "=>"));

function piezas(s: string, tokens: Token[]): Pieza[] {
  const r: Pieza[] = [];
  let i = 0;
  tokens.forEach((token, n) => {
    const hueco = s.slice(i, token.inicio);
    let saltos = 0, blancos = 0;
    for (const [texto] of hueco.matchAll(/\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\//g)) {
      if (/^\s/.test(texto)) { saltos += texto.split("\n").length - 1; blancos = texto.length; continue; }
      r.push({ texto: texto.trimEnd(), saltos, hueco: blancos });
      saltos = blancos = 0;
    }
    if (token.tipo !== "fin") r.push({ texto: escrito(token, s, tokens[n - 1], tokens[n + 1]), token, saltos, hueco: blancos });
    i = token.fin;
  });
  return r;
}
function escrito(t: Token, s: string, antes: Token | undefined, despues: Token): string {
  // Tras un punto o ante dos puntos es el nombre de un campo o de una clave, y se deja como está.
  const libre = es(antes, ".", "?.") || es(despues, ":");
  if (!libre && (t.tipo === "clave" || t.tipo === "nombre") && Object.hasOwn(CON_TILDE, t.valor)) return CON_TILDE[t.valor];
  return s.slice(t.inicio, t.fin);
}

function agrupar(ps: Pieza[]): Pieza[][] {
  const lineas: Pieza[][] = [];
  ps.forEach((p, i) => { if (i === 0 || p.saltos) lineas.push([p]); else lineas.at(-1)!.push(p); });
  return lineas;
}

function escribir(lineas: Pieza[][]): string {
  /** `empezado`: ya hay alguna línea suya. Si no, lo que sigue continúa lo que iba tras el paréntesis. */
  const abiertos: { linea: number; dentro: number; empezado?: boolean }[] = [];
  let r = "", previo: Token | undefined;
  lineas.forEach((linea, n) => {
    const ts = linea.flatMap((p) => p.token ?? []);
    // Un comentario suelto va con lo que tiene debajo.
    const primero = ts[0] ?? lineas.slice(n + 1).flat().find((p) => p.token)?.token;
    const cierres = ts.findIndex((t) => !cierra(t)), cuantos = cierres < 0 ? ts.length : cierres;
    let nivel = abiertos.at(-1)?.dentro ?? 0;
    if (cuantos) nivel = abiertos.at(-cuantos)!.linea;
    else if (es(primero, ".", "?.", "??") || (enlaza(previo) && !cierra(primero))) {
      // sonar("a", notas(x)
      //     .rápido(2))
      if (!abiertos.length || abiertos.at(-1)!.empezado) nivel++;
    } else if (abiertos.length) abiertos.at(-1)!.empezado = true;

    const arriba = lineas[n - 1]?.at(-1);
    if (arriba && linea[0].saltos > 1 && !abre(arriba.token) && !cierra(ts[0])) r += "\n";
    r += SANGRIA.repeat(nivel);
    linea.forEach((p, i) => {
      const a = linea[i - 1];
      if (a) r += !p.token ? " ".repeat(Math.max(1, p.hueco)) : !a.token ? (p.hueco && !es(p.token, ",", ";", ")", "]") ? " " : "") : separa(a.token, p.token) ? " " : "";
      r += p.texto;
      if (abre(p.token)) abiertos.push({ linea: nivel, dentro: nivel + 1 });
      else if (cierra(p.token)) abiertos.pop();
      previo = p.token ?? previo;
    });
    r += "\n";
  });
  return r;
}

/** ¿Va un espacio entre estos dos tokens? */
function separa(a: Token, b: Token): boolean {
  if (es(b, ",", ";", ")", "]", "?", ":", ".", "?.", "..", "..<") || es(a, "(", "[", ".", "?.", "..", "..<", "...")) return false;
  if (a.papel === "signo" || (es(a, "{") && es(b, "}"))) return false;
  if (es(a, "{") || es(b, "{", "}")) return true;
  if (b.papel === "angulo") return false;
  if (a.papel === "angulo") return es(a, ">") && !es(b, "(");
  if (a.papel === "definido") return false;
  if (es(b, "(", "[")) {
    if (a.tipo === "nombre") return !!a.papel;
    if (a.tipo === "clave") return a.valor !== "este" && !(a.valor === "funcion" && es(b, "("));
    return a.tipo === "simbolo" && !cierra(a) && !es(a, "?");
  }
  return true;
}

/** Nunca se cambia lo que dice el programa: si algo no cuadra, es un fallo de este archivo. */
function comprobar(antes: Token[], despues: Token[]): void {
  const firma = (t: Token) => JSON.stringify([t.tipo, t.valor, t.salto && t.tipo !== "fin", t.partes?.map((p) => (typeof p === "string" ? p : p.map((x) => x.original)))]);
  const i = antes.findIndex((t, n) => !despues[n] || firma(t) !== firma(despues[n]));
  if (i >= 0 || antes.length !== despues.length) throw new Error(`No he sabido dar formato a la línea ${antes[Math.max(i, 0)].pos.linea}. El código queda como estaba`);
}
