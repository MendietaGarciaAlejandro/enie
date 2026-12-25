import { ErrorEnie, type Posicion } from "./errores.ts";

export type ParteTexto = string | Token[];
export interface Token {
  tipo: "numero" | "texto" | "nombre" | "clave" | "simbolo" | "fin";
  /** Para nombres y palabras clave, sin tildes: `función` y `funcion` son lo mismo. */
  valor: string;
  original: string;
  pos: Posicion;
  /** Hay un salto de línea justo antes. */
  salto: boolean;
  partes?: ParteTexto[];
  /** Dónde empieza y acaba en el código normalizado. */
  inicio: number;
  fin: number;
  /** Lo que no se sabe hasta analizar la sintaxis; lo usa el formateador. */
  papel?: "signo" | "angulo" | "operador" | "palabra" | "definido";
}

export const CLAVES = new Set([
  "variable", "constante", "funcion", "devolver", "si", "sino", "mientras", "para", "en", "repetir",
  "romper", "continuar", "estructura", "usar", "exportar", "verdadero", "falso", "nulo", "no",
  "intentar", "capturar", "finalmente", "lanzar", "este", "enumeracion", "segun", "interfaz", "ampliar", "producir",
]);

const SIMBOLOS = [
  "..<", "...", "..", "=>", "==", "!=", "<=", ">=", "+=", "-=", "*=", "/=", "??", "?.", "**",
  "+", "-", "*", "/", "%", "=", "<", ">", "(", ")", "[", "]", "{", "}", ",", ".", ":", ";", "?",
];
const CONFUSIONES: [string, string][] = [["&&", "y"], ["||", "o"], ["!", "no"]];
const ESCAPES: Record<string, string> = { n: "\n", t: "\t", '"': '"', "\\": "\\", "{": "{", "}": "}" };

/** Quita tildes y diéresis, pero conserva la ñ: `año` y `ano` son nombres distintos. */
export function sinTildes(s: string): string {
  return s.normalize("NFC").replace(/[áéíóúüÁÉÍÓÚÜ]/g, (c) => c.normalize("NFD")[0]);
}

export const normalizar = (fuente: string) => fuente.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").normalize("NFC");

export function analizarLexico(fuente: string): Token[] {
  const s = normalizar(fuente);
  const reNumero = /\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?/y;
  const reNombre = /[\p{L}_][\p{L}\p{N}_]*/uy;
  let i = 0, linea = 1, inicioLinea = 0, salto = false;
  const pos = (): Posicion => ({ linea, columna: i - inicioLinea + 1 });
  const nuevaLinea = () => { linea++; inicioLinea = i + 1; };
  const casar = (re: RegExp) => { re.lastIndex = i; return re.exec(s)?.[0]; };

  function saltarBlancos() {
    for (;;) {
      const c = s[i];
      if (c === "\n") { nuevaLinea(); i++; salto = true; }
      else if (c === " " || c === "\t" || c === "\u00a0") i++;
      else if (s.startsWith("//", i)) { while (i < s.length && s[i] !== "\n") i++; }
      else if (s.startsWith("/*", i)) {
        const p = pos();
        i += 2;
        while (!s.startsWith("*/", i)) {
          if (i >= s.length) throw new ErrorEnie("Este comentario no se cierra", p, "Ciérralo con */");
          if (s[i] === "\n") { nuevaLinea(); salto = true; }
          i++;
        }
        i += 2;
      } else return;
    }
  }

  function leerTexto(p: Posicion): ParteTexto[] {
    const triple = s.startsWith('"""', i);
    const cierre = triple ? '"""' : '"';
    i += cierre.length;
    const partes: ParteTexto[] = [];
    let t = "";
    while (!s.startsWith(cierre, i)) {
      const c = s[i];
      if (c === undefined || (c === "\n" && !triple)) {
        throw new ErrorEnie("Este texto no se cierra", p, 'Termínalo con " (o usa """ para textos de varias líneas)');
      }
      if (c === "\\") {
        const e = ESCAPES[s[i + 1]];
        if (e === undefined) throw new ErrorEnie(`No conozco el carácter especial \\${s[i + 1] ?? ""}`, pos(), "Para escribir una barra, usa \\\\");
        t += e;
        i += 2;
      } else if (c === "{") {
        const pLlave = pos();
        i++;
        if (t) partes.push(t);
        t = "";
        const dentro: Token[] = [];
        for (let nivel = 0; ;) {
          const k = leer();
          if (k.tipo === "fin") throw new ErrorEnie("Falta cerrar esta llave dentro del texto", pLlave, "Para escribir una llave normal, usa \\{");
          if (k.tipo === "simbolo" && k.valor === "{") nivel++;
          if (k.tipo === "simbolo" && k.valor === "}" && nivel-- === 0) {
            if (!dentro.length) throw new ErrorEnie("No hay nada entre las llaves", pLlave, "Para escribir una llave normal, usa \\{");
            dentro.push({ ...k, tipo: "fin", valor: "", original: "}" });
            break;
          }
          dentro.push(k);
        }
        partes.push(dentro);
      } else {
        if (c === "\n") nuevaLinea();
        t += c;
        i++;
      }
    }
    i += cierre.length;
    if (t || !partes.length) partes.push(t);
    return partes;
  }

  function leer(): Token {
    saltarBlancos();
    const p = pos(), antes = salto, inicio = i;
    salto = false;
    const crear = (tipo: Token["tipo"], valor: string, original = valor): Token => ({ tipo, valor, original, pos: p, salto: antes, inicio, fin: i });
    if (i >= s.length) return crear("fin", "", "el final del archivo");
    const num = casar(reNumero);
    if (num) {
      i += num.length;
      if (/[\p{L}_]/u.test(s[i] ?? "")) throw new ErrorEnie("Un nombre no puede empezar por un número", p);
      return crear("numero", num.replaceAll("_", ""), num);
    }
    const nom = casar(reNombre);
    if (nom) {
      i += nom.length;
      const v = sinTildes(nom);
      return crear(CLAVES.has(v) ? "clave" : "nombre", v, nom);
    }
    if (s[i] === '"') {
      const partes = leerTexto(p);
      salto = false;
      return { ...crear("texto", partes.length === 1 && typeof partes[0] === "string" ? partes[0] : "", "un texto"), partes };
    }
    for (const sim of SIMBOLOS) if (s.startsWith(sim, i)) { i += sim.length; return crear("simbolo", sim); }
    for (const [mal, bien] of CONFUSIONES) {
      if (s.startsWith(mal, i)) throw new ErrorEnie(`En Ñ no existe ${mal}`, p, `Usa «${bien}»`);
    }
    if (s[i] === "'") throw new ErrorEnie("Los textos van entre comillas dobles", p, 'Escribe "así"');
    throw new ErrorEnie(`No entiendo el carácter ${String.fromCodePoint(s.codePointAt(i)!)}`, p);
  }

  const tokens: Token[] = [];
  do tokens.push(leer()); while (tokens.at(-1)!.tipo !== "fin");
  return tokens;
}
