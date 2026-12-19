import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import { Hilo, vigilado } from "../ejecucion/hilos.ts";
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
  const igual = (a: Nodo, b: Nodo) => a.etiqueta === b.etiqueta && a.atributos.type === b.atributos.type && Object.keys(a.sucesos).join() === Object.keys(b.sucesos).join();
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
  if ((antes?.clases.join(" ") ?? "") !== clases) { if (clases) dom.className = clases; else dom.removeAttribute("class"); }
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

const nodos = new WeakMap<EventTarget, Nodo>();
function crear(n: Nodo, antes?: Nodo): HTMLElement {
  const dom = n.dom = antes?.dom ?? document.createElement(n.etiqueta);
  nodos.set(dom, n);
  ponerAtributos(dom, antes, n);
  for (const s of Object.keys(n.sucesos)) {
    // Se escucha una vez; qué hacer lo dice lo último que se haya dibujado.
    if (!antes?.sucesos[s]) dom.addEventListener(s, (e) => nodos.get(dom)?.sucesos[s]?.(e));
  }
  if (n.texto !== undefined) { if (antes?.texto !== n.texto || antes.hijos.length) dom.textContent = n.texto; } else {
    if (antes?.texto !== undefined) dom.textContent = "";
    actualizar(dom, antes?.hijos ?? [], n.hijos);
  }
  ponerValor(dom, n);
  return dom;
}
function actualizar(padre: HTMLElement, antes: Nodo[], ahora: Nodo[]) {
  const parejas = emparejar(antes, ahora), siguen = new Set(parejas);
  for (const a of antes) if (!siguen.has(a)) a.dom!.remove();
  let sitio = padre.firstChild;
  ahora.forEach((n, i) => {
    const dom = crear(n, parejas[i]);
    if (dom === sitio) sitio = sitio.nextSibling; else padre.insertBefore(dom, sitio);
  });
}

/** Quien enseña los errores: en desarrollo, la propia página. */
export interface OpcionesWeb { fallar(e: unknown): void; bien?(): void }

export function crearWeb({ fallar, bien }: OpcionesWeb): Biblioteca {
  return {
    firmas: `
/* Lo que hay en la pantalla. Cada método lo cambia y lo devuelve, para encadenar. */
estructura Elemento {
  función clase(nombre: Texto, cuando: Lógico = verdadero): Elemento
  función estilo(propiedad: Texto, valor: Cualquiera): Elemento
  función atributo(nombre: Texto, valor: Cualquiera = verdadero): Elemento
  función ayuda(texto: Texto): Elemento
  función desactivado(cuando: Lógico = verdadero): Elemento
  función clave(valor: Cualquiera): Elemento
  función al(suceso: Texto, bloque: (Suceso) => Nada): Elemento
  función al_intro(bloque: () => Nada): Elemento
}
/* Lo que ha pasado: la tecla, dónde está el ratón dentro del elemento y el valor del campo. */
estructura Suceso {
  tecla: Texto
  x: Número
  y: Número
  valor: Texto
}
/* El bloque dice qué se ve. Se repite cada vez que algo cambia. */
función pagina(titulo: Texto, bloque: () => Nada)
función titulo(contenido: Cualquiera, nivel: Número = 1): Elemento
función parrafo(contenido: Cualquiera): Elemento
función texto(contenido: Cualquiera): Elemento
función boton(contenido: Cualquiera, bloque: () => Nada): Elemento
función enlace(contenido: Cualquiera, direccion: Texto): Elemento
función imagen(direccion: Texto, descripcion: Texto): Elemento
función caja(bloque: () => Nada): Elemento
función fila(bloque: () => Nada): Elemento
función columna(bloque: () => Nada): Elemento
/* En los campos, el bloque recibe lo que se ha escrito o elegido. */
función campo(nombre: Texto, valor: Texto, bloque: (Texto) => Nada): Elemento
función campo_de_numero(nombre: Texto, valor: Número?, bloque: (Número?) => Nada): Elemento
función campo_largo(nombre: Texto, valor: Texto, bloque: (Texto) => Nada): Elemento
función casilla(nombre: Texto, marcada: Lógico, bloque: (Lógico) => Nada): Elemento
función opciones<T>(nombre: Texto, lista: Lista<T>, elegida: T, bloque: (T) => Nada): Elemento
función deslizador(nombre: Texto, valor: Número, desde: Número = 0, hasta: Número = 100, paso: Número = 1, bloque: (Número) => Nada): Elemento
/* Cualquier etiqueta de HTML, con un texto o con un bloque. */
función elemento(etiqueta: Texto, contenido: Cualquiera = nulo, bloque: () => Nada = nulo): Elemento
/* Estilos de CSS: estilos(".aviso", { color: "red", font_weight: 600 }). Con «pantalla», solo si se cumple: "(max-width: 600px)". */
función estilos(selector: Texto, propiedades: Mapa<Cualquiera>, pantalla: Texto = "")
/* Lo que va tras «#» en la dirección: enlace("Ayuda", "#ayuda"). */
función ruta(): Texto
/* Guarda algo en este navegador. Con nulo, lo borra. */
función guardar(nombre: Texto, valor: Cualquiera)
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
        bien?.();
      };
      const pedir = () => { if (!pendiente && raiz) { pendiente = true; queueMicrotask(dibujar); } };
      // Cada vez que un hilo hace algo, puede haber cambiado lo que se ve.
      Hilo.alAvanzar = pedir;
      addEventListener("hashchange", pedir);

      /** Lo que hace el programa cuando pasa algo. Puede esperar, y mientras tanto la página sigue viva. */
      const reaccionar = (b: unknown, ...valores: unknown[]) => { new Hilo($.llamar(b, ...valores)).iniciar().fin.catch(fallar); };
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
          atributo(nombre: string, valor: unknown = true) { if (valor === false || valor == null) delete dentro.atributos[nombre]; else dentro.atributos[nombre] = valor === true ? "" : $.aTexto(valor); return e; },
          ayuda(texto: string) { dentro.atributos.title = texto; return e; },
          desactivado(cuando = true) { if (cuando) dentro.atributos.disabled = ""; return e; },
          clave(valor: unknown) { fuera.clave = $.aTexto(valor); return e; },
          al(suceso: string, b: unknown) {
            dentro.sucesos[suceso] = (x) => {
              const { left = 0, top = 0 } = dentro.dom?.getBoundingClientRect() ?? {}, { key = "", clientX = left, clientY = top } = x as KeyboardEvent & MouseEvent;
              reaccionar(b, { tecla: key, x: clientX - left, y: clientY - top, valor: (x.target as HTMLInputElement).value ?? "" });
            };
            return e;
          },
          al_intro(b: unknown) { dentro.sucesos.keydown = (x) => { if ((x as KeyboardEvent).key === "Enter" && !(x as KeyboardEvent).isComposing) { x.preventDefault(); reaccionar(b); } }; return e; },
        };
        return e;
      };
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

      /** De JSON a valores de Ñ: los objetos son mapas, que luego se adaptan al tipo que se pida. */
      const deJson = (v: unknown): unknown => (Array.isArray(v) ? v.map(deJson) : v && typeof v === "object" ? $.mapa(Object.entries(v).map(([k, x]) => [k, deJson(x)] as const)) : v);

      return {
        pagina(titulo: string, b: unknown) {
          document.title = titulo;
          bloque = b;
          if (!raiz) {
            const estilo = document.createElement("style");
            estilo.textContent = ESTILO;
            document.head.prepend(estilo);
            raiz = document.body.appendChild(document.createElement("main"));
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
          if (/^\s*(javascript|data|vbscript):/i.test(direccion)) throw new ErrorEjecucion("Un enlace no puede ejecutar código: usa un botón");
          const n = poner(conTexto("a", c));
          n.atributos.href = direccion;
          return elemento(n);
        },
        imagen(direccion: string, descripcion: string) { const n = poner(nuevo("img")); Object.assign(n.atributos, { src: direccion, alt: descripcion }); return elemento(n); },
        caja: (b: unknown) => conBloque("div", b),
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
        ruta: () => decodeURIComponent(location.hash.slice(1)),
        guardar(nombre: string, valor: unknown) {
          try {
            if (valor == null) localStorage.removeItem(`enie:${nombre}`);
            else localStorage.setItem(`enie:${nombre}`, JSON.stringify(valor, (_, x) => (x instanceof $.Decimal ? x.toString() : x)));
          } catch { throw new ErrorEjecucion("Este navegador no deja guardar, o no queda sitio"); }
          return null;
        },
        guardado(nombre: string) { try { return deJson(JSON.parse(localStorage.getItem(`enie:${nombre}`) ?? "null")); } catch { return null; } },
      };
    },
  };
}
