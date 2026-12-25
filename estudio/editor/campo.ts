import { CLAVES, sinTildes } from "@enie/lenguaje/nucleo/lexico.ts";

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
/** Pone algo alrededor de lo seleccionado, o del cursor. Una llave al final de la línea abre un bloque. */
export function teclear(codigo: HTMLTextAreaElement, antes: string, despues = ""): void {
  codigo.focus();
  const { value, selectionStart: a, selectionEnd: b } = codigo, inicio = value.lastIndexOf("\n", a - 1) + 1, salto = value.indexOf("\n", b);
  const delante = value.slice(inicio, a), detras = value.slice(b, salto < 0 ? undefined : salto);
  if (antes === "{" && despues === "}" && a === b && delante.trim() && !detras.trim()) {
    const margen = /^[ \t]*/.exec(delante)![0], abre = `${/\s$/.test(delante) ? "" : " "}{\n${margen}    `;
    insertar(codigo, `${abre}\n${margen}}`);
    codigo.setSelectionRange(a + abre.length, a + abre.length);
  } else if (a !== b) {
    insertar(codigo, antes + value.slice(a, b) + despues);
    codigo.setSelectionRange(a + antes.length, b + antes.length);
  } else {
    // Lo de delante, al final: así la ayuda al escribir ve el cursor en su sitio.
    if (despues) { insertar(codigo, despues); codigo.setSelectionRange(a, a); }
    insertar(codigo, antes);
  }
}
export function moverCursor(codigo: HTMLTextAreaElement, letras: number): void {
  codigo.focus();
  const { selectionStart: a, selectionEnd: b } = codigo, p = a !== b ? (letras < 0 ? a : b) : Math.max(0, Math.min(codigo.value.length, a + letras));
  codigo.setSelectionRange(p, p);
}
/** Lo que se espera de un editor: sangrar al saltar de línea, con el tabulador y al cerrar una llave. */
export function ayudarAEscribir(codigo: HTMLTextAreaElement): void {
  const saltar = () => {
    const { value, selectionStart: a } = codigo, margen = /^[ \t]*/.exec(value.slice(value.lastIndexOf("\n", a - 1) + 1, a))![0];
    insertar(codigo, `\n${margen}${value[a - 1] === "{" ? "    " : ""}`);
  };
  const cerrarLlave = () => {
    const { value, selectionStart: a, selectionEnd: b } = codigo;
    if (a !== b || !/^ {4,}$/.test(value.slice(value.lastIndexOf("\n", a - 1) + 1, a))) return false;
    codigo.setSelectionRange(a - 4, a);
    insertar(codigo, "}");
    return true;
  };
  // Los teclados de los móviles no siempre dicen qué tecla se pulsa, pero sí qué van a poner.
  let poniendo = false;
  codigo.addEventListener("beforeinput", (e) => {
    if (poniendo || !e.cancelable) return;
    poniendo = true;
    try {
      if (e.inputType === "insertLineBreak") { e.preventDefault(); saltar(); }
      else if (e.inputType === "insertText" && e.data === "}" && cerrarLlave()) e.preventDefault();
    } finally { poniendo = false; }
  });
  codigo.addEventListener("keydown", (e) => {
    const { selectionStart: a, selectionEnd: b } = codigo;
    if (e.key === "Tab" && !e.shiftKey && a === b) { e.preventDefault(); insertar(codigo, "    "); }
    else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      saltar();
    } else if (e.key === "}" && cerrarLlave()) e.preventDefault();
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
