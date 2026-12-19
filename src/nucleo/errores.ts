export interface Posicion { linea: number; columna: number }

/** Un error de Ñ con su lugar en el código y, si se puede, una pista para arreglarlo. */
export class ErrorEnie extends Error {
  posicion: Posicion;
  pista?: string;
  modulo = "";
  constructor(mensaje: string, posicion: Posicion, pista?: string) {
    super(mensaje);
    this.name = "ErrorEnie";
    this.posicion = posicion;
    this.pista = pista;
  }
}

export class ErroresCompilacion extends Error {
  errores: ErrorEnie[];
  constructor(errores: ErrorEnie[]) {
    super(errores.map((e) => `${e.modulo}:${e.posicion.linea}:${e.posicion.columna} ${e.message}`).join("\n"));
    this.name = "ErroresCompilacion";
    this.errores = errores;
  }
}

/** Dibuja el error señalando la línea del código. */
export function dibujarError(e: ErrorEnie, fuente?: string): string {
  const { linea, columna } = e.posicion;
  let s = `Error en ${e.modulo}, línea ${linea}: ${e.message}`;
  const texto = fuente?.split(/\r?\n/)[linea - 1];
  if (texto !== undefined) {
    const n = String(linea);
    s += `\n  ${n} | ${texto}\n  ${" ".repeat(n.length)} | ${texto.slice(0, columna - 1).replace(/[^\t]/g, " ")}^`;
  }
  if (e.pista) s += `\n  Pista: ${e.pista}`;
  return s;
}

function distancia(a: string, b: string): number {
  let previa = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      fila[j] = Math.min(previa[j] + 1, fila[j - 1] + 1, previa[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previa = fila;
  }
  return previa[b.length];
}

export function parecido(nombre: string, opciones: Iterable<string>): string | undefined {
  let mejor: string | undefined;
  let min = Math.max(1, Math.floor(nombre.length / 3)) + 1;
  for (const o of opciones) {
    const d = distancia(nombre.toLowerCase(), o.toLowerCase());
    if (d < min) { min = d; mejor = o; }
  }
  return mejor;
}
