/** Un error mientras se ejecuta un programa de Ñ. Es lo que recibe «capturar». */
export class ErrorEjecucion extends Error {
  static $nombre = "Error";
  mensaje: string;
  constructor(mensaje: string, causa?: unknown) {
    super(mensaje);
    this.name = "Error";
    this.mensaje = mensaje;
    // La línea que importa es la del error original.
    if (causa instanceof Error && causa.stack) this.stack = causa.stack;
  }
}

/** Pasa a español los errores de JavaScript que puede provocar un programa de Ñ. */
export function traducir(e: unknown): ErrorEjecucion {
  if (e instanceof ErrorEjecucion) return e;
  const m = e instanceof Error ? e.message : String(e);
  const nuevo = (s: string) => new ErrorEjecucion(s, e);
  if (/call stack|too much recursion/i.test(m)) return nuevo("Demasiadas llamadas anidadas: ¿una función se llama a sí misma sin parar?");
  if (/(of|reading|properties of) ?(null|undefined)|(null|undefined) \(|is (null|undefined)/i.test(m)) return nuevo("Se intentó usar un valor nulo");
  const sinValor = /access '?([^' ]+)'? before init|lexical declaration '([^']+)' before/i.exec(m);
  if (sinValor) return nuevo(`Se usó «${(sinValor[1] ?? sinValor[2]).replace(/\$\d+$/, "")}» antes de darle un valor`);
  return nuevo(m);
}

/**
 * Busca en el error la línea de Ñ: devuelve el módulo y la línea de JavaScript.
 * Si el error salta dentro de una biblioteca escrita en Ñ, importa quién la llamó.
 */
export function lugar(e: Error): { modulo: string; linea: number } | undefined {
  const todos = [...(e.stack ?? "").matchAll(/enie:\/\/\/([^\s():]+):(\d+):\d+/g)].map((m) => ({ modulo: decodeURIComponent(m[1]), linea: Number(m[2]) }));
  return todos.find((l) => !l.modulo.startsWith("ñ/")) ?? todos[0];
}
