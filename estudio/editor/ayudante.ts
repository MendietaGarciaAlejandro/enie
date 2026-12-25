import type { Explicacion } from "@enie/lenguaje/nucleo/asistente.ts";
import type { Sugerencia } from "@enie/lenguaje/nucleo/comprobador.ts";
import { sinTildes } from "@enie/lenguaje/nucleo/lexico.ts";
import { colorear, insertar } from "./campo.ts";

/** La ayuda mientras se escribe: qué se puede poner donde está el cursor, y qué hace cada cosa. */

export interface Preguntas {
  /** Línea y columna se cuentan desde 1. */
  sugerir(texto: string, linea: number, columna: number): Sugerencia[];
  explicar(texto: string, linea: number, columna: number): Explicacion | undefined;
}

const A_LA_VISTA = 60, CALMA_MS = 400;
const LETRA = /[\p{L}\p{N}_]/u;
const llano = (s: string) => sinTildes(s).toLowerCase();

/** Las que encajan con lo escrito: primero las que empiezan así, y las palabras del lenguaje detrás de los nombres. */
export function filtrar(todas: Sugerencia[], escrito: string): Sugerencia[] {
  const e = llano(escrito);
  const puntos = (s: Sugerencia) => {
    const n = llano(s.nombre);
    const como = n.startsWith(e) ? 0 : n.includes(`_${e}`) ? 2 : e.length > 2 && n.includes(e) ? 4 : 99;
    return como + (s.clase === "clave" ? 1 : 0);
  };
  return todas.map((s) => ({ s, p: puntos(s) })).filter((x) => x.p < 99).sort((a, b) => a.p - b.p).map((x) => x.s);
}

/** Lo que se pone al elegir una, con el sitio del cursor marcado con un `\0`. */
export function plantilla(s: Sugerencia, detras: string, margen: string): string {
  if (s.recibe === undefined || /^\s*\(/.test(detras)) return `${s.nombre}\0`;
  if (s.bloque && detras.trim() === "") {
    const solo = !/\(.*,/.test(s.detalle);
    return `${s.nombre} ${solo ? "" : '"\0" '}{\n${margen}    ${solo ? "\0" : ""}\n${margen}}`;
  }
  return s.recibe ? `${s.nombre}(\0)` : `${s.nombre}()\0`;
}

let serie = 0;
export class Ayudante {
  private codigo: HTMLTextAreaElement;
  private pintado: HTMLElement;
  private preguntas: Preguntas;
  private caja = document.createElement("div");
  private lista = document.createElement("ul");
  private detalle = document.createElement("div");
  private nota = document.createElement("div");
  private todas: Sugerencia[] = [];
  private vistas: Sugerencia[] = [];
  private elegida = 0;
  /** Se ha movido por la lista: entonces Intro elige, y no salta de línea. */
  private movida = false;
  /** Dónde empieza la palabra que se está escribiendo. */
  private desde = 0;
  private abierta = false;
  private poniendo = false;
  private espera?: ReturnType<typeof setTimeout>;

  constructor(codigo: HTMLTextAreaElement, pintado: HTMLElement, preguntas: Preguntas) {
    this.codigo = codigo;
    this.pintado = pintado;
    this.preguntas = preguntas;
    const id = `sugerencias-${++serie}`;
    this.caja.className = "sugerencias";
    this.caja.hidden = true;
    this.lista.id = id;
    this.lista.setAttribute("role", "listbox");
    this.lista.setAttribute("aria-label", "Sugerencias");
    this.detalle.className = "detalle";
    this.caja.append(this.lista, this.detalle);
    this.nota.className = "nota-ayuda";
    this.nota.setAttribute("role", "status");
    document.body.append(this.caja, this.nota);
    codigo.setAttribute("aria-autocomplete", "list");
    codigo.setAttribute("aria-controls", id);

    codigo.addEventListener("input", (e) => this.escrito(e as InputEvent));
    // Antes que las teclas del editor, que usa Intro y el tabulador para sangrar.
    codigo.addEventListener("keydown", (e) => this.tecla(e), true);
    codigo.addEventListener("blur", () => this.cerrar());
    codigo.addEventListener("pointerdown", () => this.cerrar());
    // Al escribir abajo del todo, el editor se desplaza: la lista va detrás, mientras se vea dónde se escribe.
    const editor = codigo.closest(".editor");
    editor?.addEventListener("scroll", () => {
      this.callar();
      if (!this.abierta) return;
      const r = this.rango(this.desde, this.desde)?.getBoundingClientRect(), e = editor.getBoundingClientRect();
      if (r && r.bottom > e.top && r.top < e.bottom) this.colocar(this.caja, this.desde); else this.cerrar();
    });
    const elegir = (e: Event) => {
      const i = [...this.lista.children].indexOf((e.target as Element).closest("li")!);
      if (i >= 0) { this.elegida = i; this.poner(); }
    };
    let conDedo = false;
    this.caja.addEventListener("pointerdown", (e) => {
      // Sin quitarle el foco al editor.
      e.preventDefault();
      conDedo = e.pointerType === "touch";
      if (!conDedo) elegir(e);
    });
    // Con el dedo, se espera a que se levante: puede que solo esté desplazando la lista.
    this.caja.addEventListener("click", (e) => { if (conDedo) elegir(e); });
    let encima: { x: number; y: number } | undefined;
    codigo.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      if (encima && Math.hypot(e.clientX - encima.x, e.clientY - encima.y) < 4) return;
      encima = { x: e.clientX, y: e.clientY };
      this.callar();
      this.espera = setTimeout(() => { const i = this.bajo(encima!.x, encima!.y); if (i !== undefined && !this.abierta) this.explicar(i); }, CALMA_MS);
    });
    codigo.addEventListener("pointerleave", () => this.callar());
  }

  cerrar(): void {
    this.callar();
    if (!this.abierta) return;
    this.abierta = false;
    this.caja.hidden = true;
    this.codigo.removeAttribute("aria-activedescendant");
  }
  private callar(): void {
    clearTimeout(this.espera);
    if (this.nota.childNodes.length) this.nota.replaceChildren();
  }

  private lineaYColumna(i: number): [number, number] {
    const antes = this.codigo.value.slice(0, i);
    return [antes.split("\n").length, i - antes.lastIndexOf("\n")];
  }
  /** Dónde empieza lo que se está escribiendo: una palabra o, en «usar», el nombre del módulo. */
  private principio(i: number): number {
    const { value } = this.codigo, linea = value.slice(value.lastIndexOf("\n", i - 1) + 1, i);
    const modulo = /^\s*(?:exportar\s+)?usar\b[^"]*"([^"]*)$/.exec(linea);
    if (modulo) return i - modulo[1].length;
    while (i > 0 && LETRA.test(value[i - 1])) i--;
    return i;
  }

  private escrito(e: InputEvent): void {
    if (this.poniendo) return;
    const i = this.codigo.selectionStart, puesto = /^insert(Composition)?Text$/.test(e.inputType) ? e.data ?? "" : "", borra = e.inputType === "deleteContentBackward";
    if (borra && this.abierta && i >= this.desde) { this.refrescar(); return; }
    // Los teclados de los móviles pueden poner una palabra entera de una vez.
    const tecla = puesto.at(-1) ?? "";
    if (/\s/.test(puesto) || !(LETRA.test(tecla) || /[."/]/.test(tecla))) { this.cerrar(); return; }
    this.callar();
    if (this.abierta && LETRA.test(tecla) && this.principio(i) === this.desde) { this.refrescar(); return; }
    // Con una sola letra casi todo encaja: se espera a la segunda.
    const d = this.principio(i);
    if (LETRA.test(tecla) && (i - d < 2 || /\d/.test(this.codigo.value[d]))) { this.cerrar(); return; }
    this.abrir();
  }
  abrir(aMano = false): void {
    const i = this.codigo.selectionStart;
    this.desde = this.principio(i);
    this.todas = this.preguntas.sugerir(this.codigo.value, ...this.lineaYColumna(i));
    this.refrescar(aMano);
  }
  private refrescar(aMano = false): void {
    const escrito = this.codigo.value.slice(this.desde, this.codigo.selectionStart);
    this.vistas = filtrar(this.todas, escrito).slice(0, A_LA_VISTA);
    const [unica] = this.vistas;
    // Si ya está escrita entera, no hay nada que ofrecer.
    if (!unica || (this.vistas.length === 1 && llano(unica.nombre) === llano(escrito) && !unica.recibe && !unica.bloque)) {
      this.cerrar();
      if (aMano && !unica) this.decir("Aquí no hay nada que sugerir");
      return;
    }
    this.elegida = 0;
    this.movida = aMano;
    this.lista.replaceChildren(...this.vistas.map((s, i) => {
      const li = document.createElement("li");
      li.id = `${this.lista.id}-${i}`;
      li.setAttribute("role", "option");
      li.className = s.clase;
      li.textContent = s.nombre;
      return li;
    }));
    this.abierta = true;
    this.caja.hidden = false;
    this.marcar();
    this.colocar(this.caja, this.desde);
  }
  private marcar(): void {
    [...this.lista.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === this.elegida)));
    const li = this.lista.children[this.elegida], s = this.vistas[this.elegida];
    li.scrollIntoView({ block: "nearest" });
    this.codigo.setAttribute("aria-activedescendant", li.id);
    this.detalle.replaceChildren(...contar({ texto: s.detalle, doc: s.doc }));
    this.detalle.hidden = !this.detalle.childNodes.length;
  }

  private tecla(e: KeyboardEvent): void {
    this.callar();
    if (e.key === "F1") { e.preventDefault(); this.explicar(this.codigo.selectionStart, true); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === " ") { e.preventDefault(); this.abrir(true); return; }
    if (!this.abierta || e.isComposing) return;
    if (e.ctrlKey || e.metaKey || e.altKey) { if (!/^(Control|Meta|Alt)$/.test(e.key)) this.cerrar(); return; }
    const toma = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      toma();
      this.movida = true;
      this.elegida = (this.elegida + (e.key === "ArrowDown" ? 1 : this.vistas.length - 1)) % this.vistas.length;
      this.marcar();
    } else if (e.key === "Escape") { toma(); this.cerrar(); }
    else if (e.key === "Tab" && !e.shiftKey) { toma(); this.poner(); }
    else if (e.key === "Enter") {
      // Quien ya ha escrito un nombre entero quiere saltar de línea.
      const escrito = llano(this.codigo.value.slice(this.desde, this.codigo.selectionStart));
      if (this.movida || !this.todas.some((s) => llano(s.nombre) === escrito)) { toma(); this.poner(); } else this.cerrar();
    } else if (/^(Arrow(Left|Right)|Home|End|Page(Up|Down))$/.test(e.key)) this.cerrar();
  }
  private poner(): void {
    const s = this.vistas[this.elegida], { value, selectionStart } = this.codigo;
    let fin = selectionStart;
    while (fin < value.length && LETRA.test(value[fin])) fin++;
    const margen = /^[ \t]*/.exec(value.slice(value.lastIndexOf("\n", this.desde - 1) + 1))![0], salto = value.indexOf("\n", fin);
    const texto = plantilla(s, value.slice(fin, salto < 0 ? undefined : salto), margen), cursor = texto.indexOf("\0");
    this.cerrar();
    this.poniendo = true;
    try {
      this.codigo.focus();
      this.codigo.setSelectionRange(this.desde, fin);
      insertar(this.codigo, texto.replace("\0", ""));
      this.codigo.setSelectionRange(this.desde + cursor, this.desde + cursor);
    } finally { this.poniendo = false; }
  }

  /** Cuenta qué es lo que hay en esa posición del código. */
  private explicar(i: number, siNo = false): void {
    const { value } = this.codigo;
    if (!siNo && !LETRA.test(value[i] ?? "")) return;
    const x = this.preguntas.explicar(value, ...this.lineaYColumna(i));
    if (!x) { if (siNo) this.decir("No hay nada que explicar aquí", i); return; }
    this.nota.replaceChildren(...contar(x));
    this.colocar(this.nota, this.principio(i));
  }
  private decir(texto: string, i = this.codigo.selectionStart): void {
    this.nota.textContent = texto;
    this.colocar(this.nota, i);
  }

  /** Qué letra hay en ese punto de la pantalla. */
  private bajo(x: number, y: number): number | undefined {
    const s = getComputedStyle(this.pintado), caja = this.pintado.getBoundingClientRect(), lineas = this.codigo.value.split("\n");
    const n = Math.floor((y - caja.top - parseFloat(s.paddingTop)) / parseFloat(s.lineHeight)), l = lineas[n];
    if (!l) return undefined;
    const desde = lineas.slice(0, n).reduce((a, t) => a + t.length + 1, 0), r = this.rango(desde, desde + l.length)?.getBoundingClientRect();
    if (!r || x < r.left || x > r.right) return undefined;
    // Todas las letras son igual de anchas.
    return desde + Math.min(l.length - 1, Math.floor(((x - r.left) / r.width) * l.length));
  }
  private rango(a: number, b: number): Range | undefined {
    const w = document.createTreeWalker(this.pintado, NodeFilter.SHOW_TEXT), r = document.createRange();
    let visto = 0, empezado = false;
    for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
      if (!empezado && a <= visto + n.length) { r.setStart(n, a - visto); empezado = true; }
      if (empezado && b <= visto + n.length) { r.setEnd(n, b - visto); return r; }
      visto += n.length;
    }
    return undefined;
  }
  /** Debajo de esa letra o, si no cabe, encima. */
  private colocar(dom: HTMLElement, i: number): void {
    const r = this.rango(i, i)?.getBoundingClientRect();
    if (!r) return;
    const { width, height } = dom.getBoundingClientRect(), alto = r.height || 20;
    dom.style.left = `${Math.max(8, Math.min(r.left, innerWidth - width - 8))}px`;
    dom.style.top = `${r.top + alto + height + 8 > innerHeight && r.top > height + 8 ? r.top - height - 4 : r.top + alto + 2}px`;
  }
}

function contar({ texto, doc }: Explicacion): Node[] {
  const r: Node[] = [];
  if (doc) { const p = document.createElement("p"); p.textContent = /[.:!?)\]}]$/.test(doc) ? doc : `${doc}.`; r.push(p); }
  if (texto) { const c = document.createElement("code"); c.innerHTML = colorear(texto); r.push(c); }
  return r;
}
