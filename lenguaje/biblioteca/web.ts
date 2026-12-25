import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import { Hilo, vigilado } from "../ejecucion/hilos.ts";
import { sinTildes } from "../nucleo/lexico.ts";
import { aJson, deJson } from "./red.ts";
import type { Runtime } from "../ejecucion/runtime.ts";

/**
 * La biblioteca ñ/web: páginas escritas en Ñ. El bloque de `página` dice qué se ve, y se ejecuta
 * entero cada vez que algo cambia; después solo se toca en la pantalla lo que es distinto.
 */

/** Lo que el programa quiere que se vea. */
interface Nodo {
  etiqueta: string;
  clave?: string;
  texto?: string;
  atributos: Record<string, string>;
  clases: string[];
  estilos: Record<string, string>;
  sucesos: Record<string, (e: Event) => void>;
  /** El valor de un campo. Es aparte porque lo cambia quien escribe. */
  valor?: string | boolean | null;
  hijos: Nodo[];
  dom?: HTMLElement;
  /** Al añadir algo, se ve lo último. */
  alFinal?: boolean;
  /** Al pasar a serlo, recibe el foco. */
  enfocar?: boolean;
  fuera?: () => void;
  /** En un lienzo, el bloque que lo dibuja. */
  pintar?: unknown;
  /** Una pieza hecha en JavaScript, que se ocupa ella misma de lo que tiene dentro. */
  montar?: Montar;
  poner?: (datos: any) => void;
  datos?: unknown;
}
/** Prepara la pieza y devuelve cómo darle los datos cada vez que se dibuja la página. */
type Montar = (dom: HTMLElement) => (datos: any) => void;
/** Para otras bibliotecas que ponen cosas en la página. */
const deArchivo = new WeakMap<object, File>();
async function copiar(texto: string): Promise<void> {
  try { await navigator.clipboard.writeText(texto); return; } catch { /* sin permiso: a la antigua */ }
  const t = document.createElement("textarea"), antes = document.activeElement as HTMLElement | null;
  t.value = texto;
  t.style.cssText = "position:fixed;opacity:0";
  document.body.append(t);
  t.select();
  const bien = document.execCommand("copy");
  t.remove();
  antes?.focus();
  if (!bien) throw new ErrorEjecucion("Este navegador no deja copiar");
}
/** En una app de Android no hay un navegador que descargue: lo guarda la app (lenguaje/app/android/Principal.java). */
interface GuardadorAndroid { abrir(nombre: string, tipo: string): number; escribir(cual: number, base64: string): boolean; cerrar(cual: number, bien: boolean): void }
async function guardarEnAndroid(app: GuardadorAndroid, nombre: string, contenido: Blob): Promise<void> {
  const cual = app.abrir(nombre, contenido.type.split(";")[0]);
  if (!cual) return;
  let bien = true;
  try {
    // Múltiplo de 3, para que cada trozo sea base64 entero.
    for (let i = 0; bien && i < contenido.size; i += 786_432) {
      const b = new Uint8Array(await contenido.slice(i, i + 786_432).arrayBuffer());
      let s = "";
      for (let j = 0; j < b.length; j += 8192) s += String.fromCharCode(...b.subarray(j, j + 8192));
      bien = app.escribir(cual, btoa(s));
    }
  } catch { bien = false; }
  app.cerrar(cual, bien);
}
/** El archivo de verdad que hay detrás de un `Archivo` de Ñ. */
export const archivoReal = (a: unknown): File | undefined => (a && typeof a === "object" ? deArchivo.get(a) : undefined);
export function descargar(nombre: string, contenido: Blob): void {
  const { EnieAndroid } = globalThis as { EnieAndroid?: GuardadorAndroid };
  if (EnieAndroid) { void guardarEnAndroid(EnieAndroid, nombre, contenido); return; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(contenido);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
export const piezas: { poner?(etiqueta: string, montar: Montar, datos: unknown): void; reaccionar?(bloque: unknown, ...valores: unknown[]): void } = {};
/** Donde va una dirección, que podría llevar código dentro. */
const DIRECCIONES = new Set(["href", "xlink:href", "src", "action", "formaction", "data", "poster", "ping"]);
/** Si al abrirla se ejecutaría código. Lo dice el propio navegador, porque él entiende también «java\nscript:». */
function llevaCodigo(direccion: string, imagen = false): boolean {
  let protocol = "";
  try { ({ protocol } = new URL(direccion, "http://a/")); } catch { /* no lleva a ningún sitio */ }
  return protocol === "javascript:" || protocol === "vbscript:" || (protocol === "data:" && !imagen);
}
const nuevo = (etiqueta: string, texto?: string): Nodo => ({ etiqueta, texto, atributos: {}, clases: [], estilos: {}, sucesos: {}, hijos: [] });

const ESTILO = `
:root { color-scheme: light dark; font: 1rem/1.5 system-ui, sans-serif; }
body { max-width: 44rem; margin: 0 auto; padding: 1.5rem 1rem; }
#pagina, .columna, .formulario { display: flex; flex-direction: column; gap: .75rem; align-items: stretch; }
.columna > *, #pagina > * { margin: 0; }
#pagina > button, .columna > button { align-self: flex-start; }
.fila { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; }
.campo { display: flex; flex-direction: column; gap: .25rem; }
.casilla { display: flex; gap: .5rem; align-items: center; }
button, input, textarea, select { font: inherit; }
button, input:not([type="checkbox"], [type="range"]), textarea, select { padding: .4rem .7rem; }
ul { padding-left: 1.2rem; }
img { max-width: 100%; }
`;

/** Busca en lo que había algo que sirva para cada cosa nueva: por su clave o, si no tiene, la siguiente que sea igual. */
function emparejar(antes: Nodo[], ahora: Nodo[]): (Nodo | undefined)[] {
  const porClave = new Map(antes.filter((n) => n.clave !== undefined).map((n) => [n.clave, n])), sueltos = antes.filter((n) => n.clave === undefined);
  const igual = (a: Nodo, b: Nodo) => a.etiqueta === b.etiqueta && a.atributos.type === b.atributos.type && a.montar === b.montar && Object.keys(a.sucesos).join() === Object.keys(b.sucesos).join();
  let i = 0;
  const quedan = ahora.filter((n) => n.clave === undefined).length;
  let vistos = 0;
  return ahora.map((n) => {
    if (n.clave !== undefined) { const a = porClave.get(n.clave); porClave.delete(n.clave); return a && a.etiqueta === n.etiqueta ? a : undefined; }
    vistos++;
    // Si lo siguiente es igual, es eso. Si no, quizá se haya quitado algo de en medio; pero solo si antes había más cosas.
    const sobran = sueltos.length - i - (quedan - vistos + 1);
    for (let j = i; j < sueltos.length && j <= i + Math.max(0, sobran); j++) if (igual(sueltos[j], n)) { i = j + 1; return sueltos[j]; }
    return undefined;
  });
}

function ponerAtributos(dom: HTMLElement, antes: Nodo | undefined, n: Nodo) {
  const a = antes?.atributos ?? {};
  for (const k of Object.keys(a)) if (!(k in n.atributos)) dom.removeAttribute(k);
  for (const [k, v] of Object.entries(n.atributos)) if (a[k] !== v) dom.setAttribute(k, v);
  const clases = n.clases.join(" ");
  if ((antes?.clases.join(" ") ?? "") !== clases) { if (clases) dom.setAttribute("class", clases); else dom.removeAttribute("class"); }
  const e = antes?.estilos ?? {};
  for (const k of Object.keys(e)) if (!(k in n.estilos)) dom.style.removeProperty(k);
  for (const [k, v] of Object.entries(n.estilos)) if (e[k] !== v) dom.style.setProperty(k, v);
}
/** Lo que se ve en un campo es siempre lo que dice el programa. */
function ponerValor(dom: HTMLElement, n: Nodo) {
  if (n.valor === undefined) return;
  if (dom instanceof HTMLInputElement && dom.type === "checkbox") { dom.checked = !!n.valor; return; }
  const d = dom as HTMLInputElement, v = n.valor === null ? "" : String(n.valor);
  // «1.» y «1» son el mismo número: no hay que quitarle el punto a quien está escribiendo.
  if (d.type === "number" && (d.value === "" ? v === "" : v !== "" && Number(d.value) === Number(v))) return;
  if (d.value !== v) d.value = v;
}

const nodos = new WeakMap<EventTarget, Nodo>(), SVG = "http://www.w3.org/2000/svg";
/** Los lienzos que hay en la página, para dibujarlos en cada imagen. */
const lienzos = new Set<HTMLCanvasElement>();
/** Los que esperan a que se pulse fuera de ellos, y los que recibirán el foco cuando la página esté lista. */
const conFuera = new Set<HTMLElement>(), porEnfocar: HTMLElement[] = [];
function crear(n: Nodo, antes: Nodo | undefined, padre: HTMLElement): HTMLElement {
  const dom = n.dom = antes?.dom ?? (n.etiqueta === "svg" || padre.namespaceURI === SVG ? document.createElementNS(SVG, n.etiqueta) as unknown as HTMLElement : document.createElement(n.etiqueta));
  nodos.set(dom, n);
  if (n.fuera) conFuera.add(dom);
  if (n.enfocar && !antes?.enfocar) porEnfocar.push(dom);
  ponerAtributos(dom, antes, n);
  for (const s of Object.keys(n.sucesos)) {
    // Se escucha una vez; qué hacer lo dice lo último que se haya dibujado.
    if (!antes?.sucesos[s]) dom.addEventListener(s, (e) => nodos.get(dom)?.sucesos[s]?.(e));
  }
  if (n.montar) { n.poner = antes?.poner ?? n.montar(dom); n.poner(n.datos); return dom; }
  if (n.pintar) lienzos.add(dom as HTMLCanvasElement);
  if (n.texto !== undefined) { if (antes?.texto !== n.texto || antes.hijos.length) dom.textContent = n.texto; } else {
    if (antes?.texto !== undefined) dom.textContent = "";
    actualizar(dom, antes?.hijos ?? [], n.hijos);
  }
  ponerValor(dom, n);
  if (n.alFinal && n.hijos.length !== antes?.hijos.length) dom.scrollTop = dom.scrollHeight;
  return dom;
}
function actualizar(padre: HTMLElement, antes: Nodo[], ahora: Nodo[]) {
  const parejas = emparejar(antes, ahora), siguen = new Set(parejas);
  for (const a of antes) if (!siguen.has(a)) a.dom!.remove();
  let sitio = padre.firstChild;
  ahora.forEach((n, i) => {
    const dom = crear(n, parejas[i], padre);
    if (dom === sitio) sitio = sitio.nextSibling; else padre.insertBefore(dom, sitio);
  });
}

/** Quien enseña los errores: en desarrollo, la propia página. */
export interface OpcionesWeb { fallar(e: unknown): void; bien?(): void; /** Datos para el hilo que responde a lo que hace alguien. */ datos?(): Record<symbol, unknown> }

/** Lo que se puede hacer en un lienzo. */
function pincel(d: CanvasRenderingContext2D, ancho: number, alto: number, escribir: (x: unknown) => string) {
  let color = "#000";
  const lleno = () => { d.fillStyle = d.strokeStyle = d.shadowColor = color; };
  return {
    ancho, alto,
    color(c: string) { color = c; lleno(); return null; },
    opacidad(x: number) { d.globalAlpha = Math.max(0, Math.min(1, x)); return null; },
    brillo(x: number) { d.shadowBlur = Math.max(0, x); return null; },
    rectangulo(x: number, y: number, w: number, h: number, redondeo = 0) { d.beginPath(); d.roundRect(x, y, w, h, Math.max(0, redondeo)); d.fill(); return null; },
    circulo(x: number, y: number, radio: number) { d.beginPath(); d.arc(x, y, Math.max(0, radio), 0, 2 * Math.PI); d.fill(); return null; },
    linea(puntos: [number, number][], grosor = 1) { d.beginPath(); for (const [x, y] of puntos) d.lineTo(x, y); d.lineWidth = grosor; d.lineCap = d.lineJoin = "round"; d.stroke(); return null; },
    escribir(contenido: unknown, x: number, y: number, tamaño = 14) { d.font = `${tamaño}px ${getComputedStyle(d.canvas).fontFamily}`; d.fillText(escribir(contenido), x, y); return null; },
  };
}

export function crearWeb({ fallar, bien, datos }: OpcionesWeb): Biblioteca {
  return {
    firmas: `
/* Lo que hay en la pantalla. Cada método lo cambia y lo devuelve, para encadenar. */
estructura Elemento {
  /* Su aspecto */
  función clase(nombre: Texto, cuando: Lógico = verdadero): Elemento
  /* Su aspecto */
  función estilo(propiedad: Texto, valor: Cualquiera): Elemento
  /* Un atributo de HTML */
  función atributo(nombre: Texto, valor: Cualquiera = verdadero): Elemento
  /* Lo que se lee al poner el ratón encima */
  función ayuda(texto: Texto): Elemento
  /* Si no se puede pulsar ni escribir en él */
  función desactivado(cuando: Lógico = verdadero): Elemento
  /* En una lista que cambia de orden, dice cuál es cuál */
  función clave(valor: Cualquiera): Elemento
  /* Cualquier suceso del navegador. El Suceso tiene tecla, x, y, valor y evitar(), para que el navegador no haga lo suyo */
  función al(suceso: Texto, bloque: (Suceso) => Nada): Elemento
  /* Al pulsar Intro en un campo */
  función al_intro(bloque: () => Nada): Elemento
  /* Si tiene barra de desplazamiento, al añadir algo se ve lo último */
  función al_final(): Elemento
  /* Cuando pasa a ser cierto, recibe el foco */
  función enfocado(cuando: Lógico = verdadero): Elemento
  /* Al pulsar en cualquier otro sitio, para cerrar un menú */
  función al_pulsar_fuera(bloque: () => Nada): Elemento
}
/* Con qué se dibuja en un lienzo. Las medidas son las de la página, y el origen, arriba a la izquierda. */
estructura Pincel {
  ancho: Número
  alto: Número
  /* Cómo será lo que se dibuje después */
  función color(valor: Texto)
  /* Cómo será lo que se dibuje después */
  función opacidad(valor: Número)
  /* Cómo será lo que se dibuje después */
  función brillo(cuánto: Número)
  /* Un rectángulo relleno */
  función rectángulo(x: Número, y: Número, ancho: Número, alto: Número, redondeo: Número = 0)
  /* Un círculo relleno */
  función círculo(x: Número, y: Número, radio: Número)
  /* Une los puntos: p.línea([(0, 0), (10, 5)]) */
  función línea(puntos: Lista<(Número, Número)>, grosor: Número = 1)
  /* Un texto */
  función escribir(contenido: Cualquiera, x: Número, y: Número, tamaño: Número = 14)
}
/* Lo que ha pasado: la tecla, dónde está el ratón dentro del elemento y el valor del campo. */
estructura Suceso {
  tecla: Texto
  x: Número
  y: Número
  valor: Texto
  /* Que el navegador no haga lo que haría por su cuenta. */
  función evitar()
}
/* Un archivo que ha elegido quien usa la página. */
estructura Archivo {
  nombre: Texto
  tamaño: Número
  /* Textos; texto va dentro de una línea */
  suspende función texto(): Texto
}
/* El bloque dice qué se ve. Se repite cada vez que algo cambia. */
función página(título: Texto, bloque: () => Nada)
/* Textos; texto va dentro de una línea */
función título(contenido: Cualquiera, nivel: Número = 1): Elemento
/* Textos; texto va dentro de una línea */
función párrafo(contenido: Cualquiera): Elemento
/* Textos; texto va dentro de una línea */
función texto(contenido: Cualquiera): Elemento
/* Al pulsarlo se ejecuta el bloque, que sí puede esperar */
función botón(contenido: Cualquiera, bloque: () => Nada): Elemento
/* Un enlace a otra página, o a otra pantalla con «#» */
función enlace(contenido: Cualquiera, dirección: Texto): Elemento
/* Una imagen, con su descripción para quien no la vea */
función imagen(dirección: Texto, descripción: Texto): Elemento
/* Agrupan lo que tienen dentro */
función grupo(bloque: () => Nada): Elemento
/* Agrupan lo que tienen dentro */
función fila(bloque: () => Nada): Elemento
/* Agrupan lo que tienen dentro */
función columna(bloque: () => Nada): Elemento
/* En los campos, el bloque recibe lo que se ha escrito o elegido. */
función campo(nombre: Texto, valor: Texto, bloque: (Texto) => Nada): Elemento
/* Con números, nulo si está vacío; con varias líneas */
función campo_de_número(nombre: Texto, valor: Número?, bloque: (Número?) => Nada): Elemento
/* Con números, nulo si está vacío; con varias líneas */
función campo_largo(nombre: Texto, valor: Texto, bloque: (Texto) => Nada): Elemento
/* Sí o no */
función casilla(nombre: Texto, marcada: Lógico, bloque: (Lógico) => Nada): Elemento
/* Elegir uno de una lista de cualquier tipo */
función opciones<T>(nombre: Texto, lista: Lista<T>, elegida: T, bloque: (T) => Nada): Elemento
/* Un número entre dos */
función deslizador(nombre: Texto, valor: Número, desde: Número = 0, hasta: Número = 100, paso: Número = 1, bloque: (Número) => Nada): Elemento
/* Un dibujo que se mueve: el bloque se repite en cada imagen, unas 60 veces por segundo. */
función lienzo(bloque: (Pincel) => Nada): Elemento
/* Cualquier etiqueta de HTML, con un texto o con un bloque. */
función elemento(etiqueta: Texto, contenido: Cualquiera = nulo, bloque: () => Nada = nulo): Elemento
/* Estilos de CSS: estilos(".aviso", { color: "red", font_weight: 600 }). Con «pantalla», solo si se cumple: "(max-width: 600px)". */
función estilos(selector: Texto, propiedades: Mapa<Cualquiera>, pantalla: Texto = "")
/* Lo que se lee en la pestaña, si cambia. */
función cambiar_título(título: Texto)
/* Devuelve el cursor al último campo en que se escribió. */
función volver_al_campo()
/* Un archivo de estilos. Si se usa, la página no lleva los de fábrica. */
función hoja_de_estilo(dirección: Texto)
/* Qué hacer al pulsar unas teclas a la vez: atajo("ctrl+intro") { … }. En Mac, «ctrl» es también la tecla Comando. */
función atajo(teclas: Texto, bloque: () => Nada)
/* Deja elegir archivos, y espera a que se elijan. «tipos» son extensiones o tipos: ".txt,image/*". Si se cancela, no hay ninguno. */
suspende función pedir_archivos(tipos: Texto = ""): Lista<Archivo>
/* Qué hacer con los archivos que se sueltan en la página. */
función al_soltar(bloque: (Lista<Archivo>) => Nada)
/* Si hay archivos encima de la página, a punto de soltarse. */
función soltando(): Lógico
/* Guarda un archivo de texto en el equipo de quien usa la página. */
función descargar(nombre: Texto, contenido: Texto)
/* Lo que va tras «#» en la dirección: enlace("Ayuda", "#ayuda"). */
función ruta(): Texto
/* Va a otra ruta, como si se pulsara un enlace: el botón de volver regresa a la de antes. */
función cambiar_ruta(nueva: Texto)
/* Se ejecuta ahora y cada vez que cambia la ruta: aquí se prepara lo que enseña cada pantalla. */
función al_cambiar_ruta(bloque: (Texto) => Nada)
/* Pregunta algo y espera la respuesta: verdadero si se acepta. */
función confirmar(pregunta: Texto): Lógico
/* Abre la ventana de imprimir, donde también se puede guardar en PDF. Los estilos con «print» como pantalla son solo para el papel. */
función imprimir()
/* Copia un texto, para pegarlo en otro sitio. */
suspende función copiar(contenido: Texto)
/* Manda una dirección con el menú de compartir del móvil o, donde no lo hay, la copia. Da verdadero si la ha copiado. */
suspende función compartir(título: Texto, dirección: Texto): Lógico
/* Guarda algo en este navegador. Con nulo, lo borra. */
función guardar(nombre: Texto, valor: Cualquiera)
/* Recuerda algo en ese navegador; si no está, nulo */
función guardado(nombre: Texto): Cualquiera
`,
    crear: ($: Runtime) => {
      if (typeof document === "undefined") throw new ErrorEjecucion("Este programa es una página: se abre con «enie web»");
      let bloque: unknown, dibujado: Nodo[] = [], actual: Nodo | undefined, pendiente = false, raiz: HTMLElement | undefined;

      /** Ejecuta un bloque que describe la página: tiene que acabar en el momento. */
      const describir = (b: unknown, dentro: Nodo) => {
        const previo = actual;
        actual = dentro;
        try {
          if (!$.llamar(b).next().done) throw new ErrorEjecucion("Al describir la página no se puede esperar: hazlo al pulsar un botón, o antes de la página");
        } finally { actual = previo; }
      };
      const dibujar = () => {
        pendiente = false;
        if (!raiz || !bloque) return;
        const n = nuevo("div");
        try { vigilado(() => describir(bloque, n)); } catch (e) { fallar(e); return; }
        actualizar(raiz, dibujado, n.hijos);
        dibujado = n.hijos;
        for (const x of porEnfocar.splice(0)) x.focus();
        if (lienzos.size && !animando) { animando = true; requestAnimationFrame(animar); }
        bien?.();
      };
      const pedir = () => { if (!pendiente && raiz) { pendiente = true; queueMicrotask(dibujar); } };
      // Cada vez que un hilo hace algo, puede haber cambiado lo que se ve.
      Hilo.alAvanzar = pedir;
      addEventListener("hashchange", pedir);
      let campoUsado: HTMLElement | undefined;
      addEventListener("focusin", (e) => { if (e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && !/checkbox|radio|range|button/.test(e.target.type))) campoUsado = e.target; });
      addEventListener("pointerdown", (e) => {
        for (const x of conFuera) if (!x.isConnected) conFuera.delete(x); else if (!x.contains(e.target as Node)) nodos.get(x)!.fuera?.();
      }, true);

      /** Lo que hace el programa cuando pasa algo. Puede esperar, y mientras tanto la página sigue viva. */
      const reaccionar = (b: unknown, ...valores: unknown[]) => { new Hilo($.llamar(b, ...valores), datos?.() ?? {}).iniciar().fin.catch(fallar); };
      let propia = false;
      // Una dirección escrita a mano puede no estar bien: se da tal cual.
      const ruta = () => { const r = location.hash.slice(1); try { return decodeURIComponent(r); } catch { return r; } };
      /** Dibuja los lienzos en cada imagen. Si uno falla, se deja hasta que la página cambie. */
      const fallidos = new WeakMap<HTMLCanvasElement, unknown>();
      const animar = () => {
        for (const dom of lienzos) {
          if (!dom.isConnected) { lienzos.delete(dom); continue; }
          const b = nodos.get(dom)!.pintar, w = dom.clientWidth, h = dom.clientHeight, dpr = devicePixelRatio || 1, d = dom.getContext("2d")!;
          if (!w || !h || fallidos.get(dom) === b) continue;
          if (dom.width !== Math.round(w * dpr) || dom.height !== Math.round(h * dpr)) { dom.width = Math.round(w * dpr); dom.height = Math.round(h * dpr); }
          d.reset();
          d.scale(dpr, dpr);
          try {
            vigilado(() => { if (!$.llamar(b, pincel(d, w, h, $.aTexto)).next().done) throw new ErrorEjecucion("Al dibujar un lienzo no se puede esperar"); });
          } catch (e) { fallidos.set(dom, b); fallar(e); }
        }
        if (lienzos.size) requestAnimationFrame(animar); else animando = false;
      };
      let animando = false;
      const poner = (n: Nodo): Nodo => {
        if (!actual) throw new ErrorEjecucion("Los elementos se ponen dentro de página(…) { … }");
        actual.hijos.push(n);
        return n;
      };
      /** `fuera` es lo que se coloca y se pinta; `dentro`, en un campo, donde se escribe. */
      const elemento = (fuera: Nodo, dentro = fuera) => {
        const e = {
          clase(nombre: string, cuando = true) { if (cuando) fuera.clases.push(nombre); return e; },
          estilo(propiedad: string, valor: unknown) { fuera.estilos[propiedad] = $.aTexto(valor); return e; },
          atributo(nombre: string, valor: unknown = true) {
            const n = nombre.toLowerCase();
            if (/^on/.test(n)) throw new ErrorEjecucion(`«${nombre}» no se puede poner así: usa .al("${n.slice(2)}") { … }`);
            if (n === "srcdoc") throw new ErrorEjecucion("«srcdoc» no se puede usar: metería una página entera dentro de un texto");
            if (DIRECCIONES.has(n) && valor != null && llevaCodigo($.aTexto(valor), ["img", "audio", "video", "source", "track"].includes(dentro.etiqueta))) throw new ErrorEjecucion(`«${nombre}» no puede llevar una dirección que ejecute código`);
            if (valor === false || valor == null) delete dentro.atributos[nombre]; else dentro.atributos[nombre] = valor === true ? "" : $.aTexto(valor);
            return e;
          },
          ayuda(texto: string) { dentro.atributos.title = texto; return e; },
          desactivado(cuando = true) { if (cuando) dentro.atributos.disabled = ""; return e; },
          clave(valor: unknown) { fuera.clave = $.aTexto(valor); return e; },
          al(suceso: string, b: unknown) {
            dentro.sucesos[suceso] = (x) => {
              const { left = 0, top = 0 } = dentro.dom?.getBoundingClientRect() ?? {}, { key = "", clientX = left, clientY = top } = x as KeyboardEvent & MouseEvent;
              reaccionar(b, { tecla: key, x: clientX - left, y: clientY - top, valor: (x.target as HTMLInputElement).value ?? "", evitar: () => { x.preventDefault(); return null; } });
            };
            return e;
          },
          enfocado(cuando = true) { dentro.enfocar = cuando; return e; },
          al_pulsar_fuera(b: unknown) { fuera.fuera = () => reaccionar(b); return e; },
          al_final() { fuera.alFinal = true; return e; },
          al_intro(b: unknown) { dentro.sucesos.keydown = (x) => { if ((x as KeyboardEvent).key === "Enter" && !(x as KeyboardEvent).isComposing) { x.preventDefault(); reaccionar(b); } }; return e; },
        };
        return e;
      };
      const archivo = (f: File) => { const a = { nombre: f.name, tamaño: f.size, texto: () => f.text() }; deArchivo.set(a, f); return a; };
      let encima = false;
      const traeArchivos = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files"), estaEncima = (si: boolean) => { if (encima !== si) { encima = si; pedir(); } };
      piezas.poner = (etiqueta, montar, datos) => { Object.assign(poner(nuevo(etiqueta)), { montar, datos }); };
      piezas.reaccionar = reaccionar;
      const conTexto = (etiqueta: string, contenido: unknown) => nuevo(etiqueta, $.aTexto(contenido));
      const conBloque = (etiqueta: string, b: unknown, clase?: string) => {
        const n = poner(nuevo(etiqueta));
        if (clase) n.clases.push(clase);
        describir(b, n);
        return elemento(n);
      };
      const campo = (nombre: string, dentro: Nodo, valor: Nodo["valor"], suceso: string, leer: (d: HTMLInputElement) => unknown, b: unknown, clase = "campo") => {
        const fuera = poner(nuevo("label")), rotulo = nuevo("span", nombre);
        fuera.clases.push(clase);
        fuera.hijos.push(...(clase === "casilla" ? [dentro, rotulo] : [rotulo, dentro]));
        dentro.valor = valor;
        dentro.sucesos[suceso] = (e) => { reaccionar(b, leer(e.target as HTMLInputElement)); pedir(); };
        return elemento(fuera, dentro);
      };
      const entrada = (type: string, mas: Record<string, string> = {}) => { const n = nuevo("input"); Object.assign(n.atributos, { type }, mas); return n; };

      return {
        pagina(titulo: string, b: unknown) {
          document.title = titulo;
          bloque = b;
          if (!raiz) {
            const estilo = document.createElement("style");
            estilo.textContent = ESTILO;
            if (!propia) document.head.prepend(estilo);
            // Quien trae sus estilos pone también sus partes, entre ellas la principal.
            raiz = document.body.appendChild(document.createElement(propia ? "div" : "main"));
            raiz.id = "pagina";
          }
          pedir();
          return null;
        },
        titulo(c: unknown, nivel = 1) { if (!(nivel >= 1 && nivel <= 6)) throw new ErrorEjecucion("El nivel de un título va de 1 a 6"); return elemento(poner(conTexto(`h${nivel}`, c))); },
        parrafo: (c: unknown) => elemento(poner(conTexto("p", c))),
        texto: (c: unknown) => elemento(poner(conTexto("span", c))),
        boton(c: unknown, b: unknown) {
          const n = poner(conTexto("button", c));
          n.atributos.type = "button";
          n.sucesos.click = () => reaccionar(b);
          return elemento(n);
        },
        enlace(c: unknown, direccion: string) {
          if (llevaCodigo(direccion)) throw new ErrorEjecucion("Un enlace no puede ejecutar código: usa un botón");
          const n = poner(conTexto("a", c));
          n.atributos.href = direccion;
          return elemento(n);
        },
        imagen(direccion: string, descripcion: string) { const n = poner(nuevo("img")); Object.assign(n.atributos, { src: direccion, alt: descripcion }); return elemento(n); },
        grupo: (b: unknown) => conBloque("div", b),
        fila: (b: unknown) => conBloque("div", b, "fila"),
        columna: (b: unknown) => conBloque("div", b, "columna"),
        campo: (nombre: string, valor: string, b: unknown) => campo(nombre, entrada("text"), valor, "input", (d) => d.value, b),
        campo_de_numero: (nombre: string, valor: number | null, b: unknown) => campo(nombre, entrada("number", { step: "any" }), valor === null ? null : String(valor), "input", (d) => (d.value === "" ? null : Number(d.value)), b),
        campo_largo: (nombre: string, valor: string, b: unknown) => campo(nombre, nuevo("textarea"), valor, "input", (d) => d.value, b),
        casilla: (nombre: string, marcada: boolean, b: unknown) => campo(nombre, entrada("checkbox"), marcada, "change", (d) => d.checked, b, "casilla"),
        deslizador: (nombre: string, valor: number, desde = 0, hasta = 100, paso = 1, b: unknown) => campo(nombre, entrada("range", { min: String(desde), max: String(hasta), step: String(paso) }), String(valor), "input", (d) => Number(d.value), b),
        opciones(nombre: string, lista: unknown[], elegida: unknown, b: unknown) {
          const n = nuevo("select");
          n.hijos = lista.map((x, i) => { const o = conTexto("option", x); o.atributos.value = String(i); return o; });
          return campo(nombre, n, String(lista.findIndex((x) => $.igual(x, elegida))), "change", (d) => lista[Number(d.value)], b);
        },
        lienzo(b: unknown) { const n = poner(nuevo("canvas")); n.pintar = b; n.atributos["aria-hidden"] = "true"; return elemento(n); },
        elemento(etiqueta: string, contenido: unknown = null, b: unknown = null) {
          if (!/^[a-z][a-z0-9-]*$/.test(etiqueta) || etiqueta === "script") throw new ErrorEjecucion(`«${etiqueta}» no es una etiqueta que se pueda usar`);
          if (b !== null) return conBloque(etiqueta, b);
          return elemento(poner(contenido === null ? nuevo(etiqueta) : conTexto(etiqueta, contenido)));
        },
        estilos(selector: string, propiedades: Record<string, unknown>, pantalla = "") {
          const s = document.createElement("style"), dentro = Object.entries(propiedades).map(([k, v]) => `${k.replaceAll("_", "-")}: ${$.aTexto(v)};`).join(" ");
          s.textContent = pantalla ? `@media ${pantalla} { ${selector} { ${dentro} } }` : `${selector} { ${dentro} }`;
          document.head.append(s);
          return null;
        },
        cambiar_titulo: (t: string) => { document.title = t; return null; },
        volver_al_campo: () => { if (campoUsado?.isConnected) campoUsado.focus(); return null; },
        hoja_de_estilo(direccion: string) {
          const l = document.createElement("link");
          l.rel = "stylesheet";
          l.href = direccion;
          document.head.append(l);
          propia = true;
          return null;
        },
        atajo(teclas: string, b: unknown) {
          const partes = sinTildes(teclas).toLowerCase().split("+").map((x) => x.trim()), tecla = partes.pop()!, NOMBRES: Record<string, string> = { intro: "enter", punto: ".", espacio: " ", escape: "escape", esc: "escape" };
          const raro = partes.find((x) => !["ctrl", "alt", "mayus"].includes(x));
          if (raro !== undefined || !tecla) throw new ErrorEjecucion(`«${teclas}» no es un atajo: escribe algo como "ctrl+intro" o "alt+mayús+f"`);
          const busca = NOMBRES[tecla] ?? tecla;
          addEventListener("keydown", (e) => {
            if ((e.ctrlKey || e.metaKey) !== partes.includes("ctrl") || e.altKey !== partes.includes("alt") || e.shiftKey !== partes.includes("mayus")) return;
            // Con Alt, la tecla puede dar otro signo: se mira también cuál es en el teclado.
            if (e.key.toLowerCase() !== busca && e.code !== `Key${busca.toUpperCase()}`) return;
            e.preventDefault();
            reaccionar(b);
          });
          return null;
        },
        pedir_archivos: (tipos = "") => new Promise((bien) => {
          const i = document.createElement("input");
          Object.assign(i, { type: "file", accept: tipos, multiple: true });
          i.onchange = () => bien([...i.files!].map(archivo));
          i.oncancel = () => bien([]);
          i.click();
        }),
        al_soltar(b: unknown) {
          addEventListener("dragover", (e) => { if (traeArchivos(e)) { e.preventDefault(); estaEncima(true); } });
          addEventListener("dragleave", (e) => { if (!e.relatedTarget) estaEncima(false); });
          addEventListener("drop", (e) => {
            if (!traeArchivos(e)) return;
            e.preventDefault();
            estaEncima(false);
            reaccionar(b, [...e.dataTransfer!.files].map(archivo));
          });
          return null;
        },
        soltando: () => encima,
        descargar: (nombre: string, contenido: string) => { descargar(nombre, new Blob([contenido], { type: "text/plain;charset=utf-8" })); return null; },
        ruta,
        cambiar_ruta: (r: string) => { location.hash = encodeURI(r); return null; },
        al_cambiar_ruta(b: unknown) { addEventListener("hashchange", () => reaccionar(b, ruta())); reaccionar(b, ruta()); return null; },
        confirmar: (pregunta: string) => confirm(pregunta),
        // La ventana detiene la página: antes se enseña lo que haya cambiado.
        imprimir: () => { setTimeout(() => print()); return null; },
        async copiar(contenido: string) { await copiar(contenido); return null; },
        async compartir(titulo: string, direccion: string) {
          // En un ordenador, el menú del sistema estorba más que ayuda.
          if (matchMedia("(pointer: coarse)").matches && navigator.share) {
            try { await navigator.share({ title: titulo, url: direccion }); return false; } catch (e) { if ((e as Error).name === "AbortError") return false; /* y si no se puede, se copia */ }
          }
          await copiar(direccion);
          return true;
        },
        guardar(nombre: string, valor: unknown) {
          try {
            if (valor == null) localStorage.removeItem(`enie:${nombre}`);
            else localStorage.setItem(`enie:${nombre}`, aJson($, valor));
          } catch { throw new ErrorEjecucion("Este navegador no deja guardar, o no queda sitio"); }
          return null;
        },
        guardado(nombre: string) {
          let t: string | null = null;
          try { t = localStorage.getItem(`enie:${nombre}`); return deJson($, t ?? "null"); } catch { return t; /* no lo guardó «guardar»: se da tal cual */ }
        },
      };
    },
  };
}
