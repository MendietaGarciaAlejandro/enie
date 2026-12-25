import type { Sonado } from "../biblioteca/musica.ts";

/** De qué parte del código sale lo que suena, para iluminarla. */

/** Un golpe dura poco: se ilumina al menos esto, para que se vea. */
const DESTELLO = 0.12;

/** Las funciones que se iluminan: las que suenan y las que ponen en marcha un bucle. Es lo que se le da al compilador en `origen`. */
export const SE_ILUMINAN: ReadonlySet<string> = new Set(["nota", "tocar", "midi", "en_vivo", "sonar"]);

export type Tramo = [desde: number, hasta: number];

/** Dónde está ahora un trozo del código que se ejecutó, aunque se haya seguido escribiendo en otra parte. */
export function situar(antes: string, ahora: string): (t: Tramo) => Tramo | undefined {
  if (antes === ahora) return (t) => t;
  const corto = Math.min(antes.length, ahora.length);
  let igual = 0, cola = 0;
  while (igual < corto && antes[igual] === ahora[igual]) igual++;
  while (cola < corto - igual && antes[antes.length - 1 - cola] === ahora[ahora.length - 1 - cola]) cola++;
  const mueve = ahora.length - antes.length;
  return ([a, b]) => (b <= igual ? [a, b] : a >= antes.length - cola ? [a + mueve, b + mueve] : undefined);
}

/** Los trozos de código de los que sale un sonido. */
export function tramosDe({ fuente, tramo, zona, marcas }: Pick<Sonado, "fuente" | "tramo" | "zona" | "marcas">): Tramo[] {
  if (tramo) return [tramo];
  if (!fuente || !marcas) return [];
  const buscar = (texto: string, [a, b]: Tramo): number[] => {
    const r: number[] = [];
    for (let i = fuente.indexOf(`"${texto}"`, a); i >= 0 && i < b; i = fuente.indexOf(`"${texto}"`, i + 1)) r.push(i + 1);
    return r;
  };
  return marcas.flatMap(([texto, a, b]) => {
    // El texto suele estar en la propia llamada; si no, en una constante de cualquier sitio.
    let sitios = zona ? buscar(texto, zona) : [];
    if (!sitios.length) sitios = buscar(texto, [0, fuente.length]);
    return sitios.map((i): Tramo => [i + a, i + b]);
  });
}

/** Algo que suena, con los trozos del código de los que sale. */
export type ConTramos = Sonado & { tramos: Tramo[] };

/** Ilumina en el código lo que suena en cada momento. */
export class Luces {
  private codigo: HTMLTextAreaElement;
  private pintado: HTMLElement;
  private situados = new Map<string, (t: Tramo) => Tramo | undefined>();
  private iluminado = "";
  private nodos?: { nodo: Text; desde: number }[];
  private luces = typeof Highlight === "function" && CSS.highlights ? new Highlight() : undefined;
  constructor(codigo: HTMLTextAreaElement, pintado: HTMLElement) {
    this.codigo = codigo;
    this.pintado = pintado;
    if (this.luces) CSS.highlights.set("suena", this.luces);
  }
  /** El código se ha vuelto a pintar: los nodos de antes ya no valen. */
  repintado(): void {
    this.nodos = undefined;
    this.iluminado = "";
    this.situados.clear();
  }
  private donde(i: number): [Text, number] | undefined {
    if (!this.nodos) {
      this.nodos = [];
      const w = document.createTreeWalker(this.pintado, NodeFilter.SHOW_TEXT);
      for (let desde = 0, n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) { this.nodos.push({ nodo: n, desde }); desde += n.length; }
    }
    const n = this.nodos.findLast((x) => x.desde <= i);
    return n && i - n.desde <= n.nodo.length ? [n.nodo, i - n.desde] : undefined;
  }
  /** `t` es el segundo que se está oyendo. */
  iluminar(t: number, sonados: readonly ConTramos[]): void {
    if (!this.luces) return;
    const tramos = new Map<string, Tramo>();
    for (const s of sonados) {
      if (t < s.cuando || t >= s.cuando + Math.max(DESTELLO, s.duracion) || !s.fuente) continue;
      let f = this.situados.get(s.fuente);
      if (!f) this.situados.set(s.fuente, f = situar(s.fuente, this.codigo.value));
      for (const x of s.tramos) { const y = f(x); if (y) tramos.set(y.join(), y); }
    }
    const clave = [...tramos.keys()].sort().join(" ");
    if (clave === this.iluminado) return;
    this.iluminado = clave;
    this.luces.clear();
    for (const [a, b] of tramos.values()) {
      const x = this.donde(a), y = this.donde(b);
      if (!x || !y) continue;
      const r = new Range();
      r.setStart(...x);
      r.setEnd(...y);
      this.luces.add(r);
    }
  }
}
