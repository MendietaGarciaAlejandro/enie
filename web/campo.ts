import { CLAVES, sinTildes } from "../src/nucleo/lexico.ts";

/** Dónde se escribe el código: un campo transparente sobre el mismo texto con colores. */

const PALABRAS = new Set([...CLAVES, "y", "o", "veces", "entonces", "como", "de"]);
const PIEZAS = /(\/\/.*|\/\*[\s\S]*?(?:\*\/|$))|("""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?)|(\d[\d_]*(?:\.\d+)?)|([\p{L}_][\p{L}\p{N}_]*)/gu;
const escapar = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

export function colorear(s: string): string {
  let r = "", ultimo = 0;
  for (const m of s.matchAll(PIEZAS)) {
    r += escapar(s.slice(ultimo, m.index));
    ultimo = m.index + m[0].length;
    const clase = m[1] ? "comentario" : m[2] ? "texto" : m[3] ? "numero"
      : PALABRAS.has(sinTildes(m[4])) ? "clave" : /^\s?[("]/.test(s.slice(ultimo, ultimo + 2)) ? "funcion" : /^\p{Lu}/u.test(m[4]) ? "constante" : "";
    r += clase ? `<span class="${clase}">${escapar(m[0])}</span>` : escapar(m[0]);
  }
  return r + escapar(s.slice(ultimo));
}
export const numerar = (s: string, mal: ReadonlySet<number>): string => s.split("\n").map((_, i) => (mal.has(i + 1) ? `<span class="mal">${i + 1}</span>` : i + 1)).join("\n");

/** Cambia lo seleccionado conservando el historial de deshacer. */
export function insertar(codigo: HTMLTextAreaElement, texto: string): void {
  if (!document.execCommand("insertText", false, texto)) codigo.setRangeText(texto, codigo.selectionStart, codigo.selectionEnd, "end");
}
/** Lo que se espera de un editor: sangrar al saltar de línea, con el tabulador y al cerrar una llave. */
export function ayudarAEscribir(codigo: HTMLTextAreaElement): void {
  codigo.addEventListener("keydown", (e) => {
    const { value, selectionStart: a, selectionEnd: b } = codigo;
    const inicio = value.lastIndexOf("\n", a - 1) + 1;
    if (e.key === "Tab" && !e.shiftKey && a === b) { e.preventDefault(); insertar(codigo, "    "); }
    else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const margen = /^[ \t]*/.exec(value.slice(inicio, a))![0];
      insertar(codigo, `\n${margen}${value[a - 1] === "{" ? "    " : ""}`);
    } else if (e.key === "}" && a === b && /^ {4,}$/.test(value.slice(inicio, a))) {
      e.preventDefault();
      codigo.setSelectionRange(a - 4, a);
      insertar(codigo, "}");
    }
  });
}
export function irA(codigo: HTMLTextAreaElement, linea: number, columna = 1): void {
  const p = codigo.value.split("\n").slice(0, linea - 1).reduce((n, l) => n + l.length + 1, 0) + columna - 1;
  codigo.focus();
  codigo.setSelectionRange(p, p);
}
/** Cambia todo el texto y deja el cursor en la misma línea, al final de lo que tenía delante. */
export function reemplazar(codigo: HTMLTextAreaElement, despues: string): void {
  const hasta = codigo.value.slice(0, codigo.selectionStart).split("\n");
  codigo.focus();
  codigo.select();
  insertar(codigo, despues);
  const linea = despues.split("\n")[hasta.length - 1] ?? "";
  irA(codigo, hasta.length, Math.min(linea.length, /^\s*/.exec(linea)![0].length + hasta.at(-1)!.trimStart().length) + 1);
}
