import type { MotorMusical, Sonado } from "../src/biblioteca/musica.ts";

/** Lo que se ve de la música: el código que suena, iluminado, y las notas pasando. */

const COLORES = ["#4fc3ff", "#ffc247", "#7be36b", "#ff8fa3", "#c9a2ff", "#5fe0cf", "#ffa05c", "#d6e06a"];
/** Segundos de música que caben en el dibujo, y en qué punto está el ahora. */
const VENTANA = 6, AHORA = 0.94;
/** Un golpe dura poco: se ilumina al menos esto, para que se vea. */
const DESTELLO = 0.12;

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

export class Vista {
  private luces: Luces;
  private lienzo: HTMLCanvasElement;
  private dibujo: CanvasRenderingContext2D;
  private sonados: ConTramos[] = [];
  private colores = new Map<string, string>();
  private grave = 60;
  private aguda = 72;

  constructor(codigo: HTMLTextAreaElement, pintado: HTMLElement, lienzo: HTMLCanvasElement) {
    this.luces = new Luces(codigo, pintado);
    this.lienzo = lienzo;
    this.dibujo = lienzo.getContext("2d")!;
  }

  color(bucle: string): string {
    let c = this.colores.get(bucle);
    if (!c) this.colores.set(bucle, c = COLORES[this.colores.size % COLORES.length]);
    return c;
  }
  sono(s: Sonado): void {
    // Con la ventana tapada no se dibuja, y nadie más los quitaría.
    if (this.sonados.length > 2000) this.sonados.splice(0, 1000);
    this.sonados.push({ ...s, tramos: tramosDe(s) });
  }
  callar(): void { this.sonados = []; }
  repintado(): void { this.luces.repintado(); }

  /** `t` es el segundo que se está oyendo. */
  dibujar(t: number, motor: MotorMusical, onda: Float32Array): void {
    this.sonados = this.sonados.filter((s) => s.cuando + s.duracion > t - VENTANA);
    this.luces.iluminar(t, this.sonados);
    const { lienzo, dibujo: d } = this, dpr = devicePixelRatio || 1, w = lienzo.clientWidth, h = lienzo.clientHeight;
    if (!w || !h) return;
    if (lienzo.width !== Math.round(w * dpr) || lienzo.height !== Math.round(h * dpr)) { lienzo.width = Math.round(w * dpr); lienzo.height = Math.round(h * dpr); }
    d.setTransform(dpr, 0, 0, dpr, 0, 0);
    d.clearRect(0, 0, w, h);
    const x = (seg: number) => (AHORA + (seg - t) / VENTANA) * w;

    // La onda, al fondo.
    d.beginPath();
    for (let i = 0; i < onda.length; i += 4) d.lineTo((i / (onda.length - 4)) * w, h / 2 - Math.max(-1, Math.min(1, onda[i] * 1.6)) * (h / 2 - 4));
    d.strokeStyle = "#2b86c266";
    d.lineWidth = 2;
    d.stroke();

    // Los pulsos, con el principio de cada compás más marcado.
    if (motor.sonando) {
      for (let p = Math.max(0, Math.ceil(motor.pulsoEn(t - VENTANA))), fin = motor.pulsoEn(t + VENTANA * (1 - AHORA)); p <= fin; p++) {
        d.fillStyle = p % 4 ? "#ffffff14" : "#ffffff3d";
        d.fillRect(Math.round(x(motor.segundos(p))), 0, 1, h);
      }
    }

    // Abajo, una fila por percusión; arriba, las notas según su altura.
    const golpes = [...new Set(this.sonados.flatMap((s) => s.muestra ?? []))].sort(), tonos = this.sonados.flatMap((s) => s.tono ?? []);
    const fila = Math.min(12, (h * 0.55) / Math.max(1, golpes.length)), suelo = h - 5 - fila * golpes.length;
    const grave = Math.min(...tonos, 60) - 1, aguda = Math.max(...tonos, grave + 13) + 1;
    this.grave += (grave - this.grave) * 0.08;
    this.aguda += (aguda - this.aguda) * 0.08;
    const alto = Math.max(3, Math.min(9, (suelo - 8) / (this.aguda - this.grave)));
    for (const s of this.sonados) {
      const a = x(s.cuando), b = x(s.cuando + s.duracion), suena = t >= s.cuando && t < s.cuando + Math.max(DESTELLO, s.duracion);
      d.fillStyle = suena ? "#fff" : this.color(s.bucle);
      d.shadowColor = this.color(s.bucle);
      d.shadowBlur = suena ? 12 : 0;
      d.globalAlpha = Math.min(1, 0.35 + s.volumen * 0.65);
      if (s.muestra !== undefined) {
        const y = suelo + (golpes.indexOf(s.muestra) + 0.5) * fila, r = Math.min(4.5, fila * 0.42);
        d.beginPath();
        d.roundRect(a, y - r, Math.max(r * 2, Math.min(b - a, w) - 2), r * 2, r);
        d.fill();
      } else {
        const y = suelo - 4 - ((s.tono! - this.grave) / (this.aguda - this.grave)) * (suelo - 8);
        d.beginPath();
        d.roundRect(a, y - alto / 2, Math.max(3, b - a - 1.5), alto, 2);
        d.fill();
      }
    }
    d.globalAlpha = 1;
    d.shadowBlur = 0;
    d.fillStyle = "#eaffffb3";
    d.fillRect(Math.round(x(t)), 0, 1, h);
  }
}
