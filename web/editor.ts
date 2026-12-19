import { matematicas, tiempo } from "../src/biblioteca/comun.ts";
import { crearMidi } from "../src/biblioteca/midi.ts";
import { crearMusica, MotorMusical } from "../src/biblioteca/musica.ts";
import { correrPruebas, crearPruebas, type Prueba } from "../src/biblioteca/pruebas.ts";
import { cargar, ejecutarModulos, localizar, type Biblioteca } from "../src/ejecucion/ejecutor.ts";
import { Hilo } from "../src/ejecucion/hilos.ts";
import { red } from "../src/biblioteca/red.ts";
import { crearRuntime } from "../src/ejecucion/runtime.ts";
import { compilar, type Programa } from "../src/nucleo/compilador.ts";
import { ErroresCompilacion, ErrorEnie } from "../src/nucleo/errores.ts";
import { formatear } from "../src/nucleo/formateador.ts";
import { CLAVES, sinTildes } from "../src/nucleo/lexico.ts";
import { Audio } from "./audio.ts";
import { EJEMPLOS } from "./ejemplos.ts";
import { Grabadora } from "./grabar.ts";
import { PuertoWeb } from "./midi.ts";
import { Vista } from "./vista.ts";
import { notaEnNombre } from "./instrumentos.ts";
import { esSf2 } from "./sf2.ts";
import { borrar, guardados, guardar, nombreDe, problema } from "./sonidos.ts";

/** Lo que cambia entre la web y el escritorio. */
export interface Plataforma {
  bibliotecas: Record<string, Biblioteca>;
  ausentes?: Record<string, string>;
  /** Otros archivos de Ñ. */
  leer(id: string): string | undefined;
  resolver(desde: string, ruta: string): string;
  /** Módulos de JavaScript, como "node:os". */
  cargarJs(nombre: string): Promise<unknown>;
  antesDeEjecutar?(): void;
  /** Guarda una grabación donde diga el usuario; devuelve si lo ha hecho. */
  guardarAudio(audio: Blob, nombre: string): Promise<boolean>;
  /** Un archivo soltado en la ventana; devuelve si se ha hecho cargo de él. */
  soltar?(archivo: File): boolean;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const codigo = $<HTMLTextAreaElement>("codigo"), pintado = $("pintado"), numeros = $("numeros"), salida = $("salida");
let plataforma: Plataforma, alCambiar: () => void = () => {};
/** Cómo se identifica el programa que hay en el editor: su ruta, si la tiene. */
let entrada = "tu programa";

// ── Editor ─────────────────────────────────────────────────────

const PALABRAS = new Set([...CLAVES, "y", "o", "veces", "entonces", "como", "de"]);
const PIEZAS = /(\/\/.*|\/\*[\s\S]*?(?:\*\/|$))|("""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?)|(\d[\d_]*(?:\.\d+)?)|([\p{L}_][\p{L}\p{N}_]*)/gu;
const escapar = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

function colorear(s: string): string {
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
const vista = new Vista(codigo, pintado, $<HTMLCanvasElement>("notas"));
let lineasMal = new Set<number>();
function pintar() {
  pintado.innerHTML = `${colorear(codigo.value)}\n`;
  numeros.innerHTML = codigo.value.split("\n").map((_, i) => (lineasMal.has(i + 1) ? `<span class="mal">${i + 1}</span>` : i + 1)).join("\n");
  vista.repintado();
}
/** Cambia texto conservando el historial de deshacer. */
function insertar(texto: string) {
  if (!document.execCommand("insertText", false, texto)) codigo.setRangeText(texto, codigo.selectionStart, codigo.selectionEnd, "end");
}
codigo.addEventListener("input", () => {
  lineasMal.clear();
  pintar();
  alCambiar();
});
codigo.addEventListener("keydown", (e) => {
  const { value, selectionStart: a, selectionEnd: b } = codigo;
  const inicio = value.lastIndexOf("\n", a - 1) + 1;
  if (e.key === "Tab" && !e.shiftKey && a === b) { e.preventDefault(); insertar("    "); }
  else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const margen = /^[ \t]*/.exec(value.slice(inicio, a))![0];
    insertar(`\n${margen}${value[a - 1] === "{" ? "    " : ""}`);
  } else if (e.key === "}" && a === b && /^ {4,}$/.test(value.slice(inicio, a))) {
    e.preventDefault();
    codigo.setSelectionRange(a - 4, a);
    insertar("}");
  }
});
function irA(linea: number, columna = 1) {
  const p = codigo.value.split("\n").slice(0, linea - 1).reduce((n, l) => n + l.length + 1, 0) + columna - 1;
  codigo.focus();
  codigo.setSelectionRange(p, p);
}

// ── Salida ─────────────────────────────────────────────────────

const MAX_LINEAS = 300;
function agregar(nodo: HTMLElement) {
  salida.append(nodo);
  while (salida.childElementCount > MAX_LINEAS) salida.firstElementChild!.remove();
  salida.scrollTop = salida.scrollHeight;
}
function escribir(s: string) { const d = document.createElement("div"); d.textContent = s || " "; agregar(d); }
function mostrarError(mensaje: string, linea?: number, columna?: number, pista?: string, modulo = entrada) {
  const d = document.createElement("div");
  d.className = "error";
  if (linea && modulo !== entrada) mensaje = `En ${modulo.split(/[\\/]/).at(-1)}, línea ${linea}: ${mensaje}`;
  else if (linea) {
    const b = document.createElement("button");
    b.textContent = `Línea ${linea}`;
    b.onclick = () => irA(linea, columna);
    d.append(b, " ");
    lineasMal.add(linea);
    pintar();
  }
  d.append(mensaje);
  if (pista) { const p = document.createElement("div"); p.className = "pista"; p.textContent = pista; d.append(p); }
  agregar(d);
}
function mostrarFallo(e: unknown, p: Programa, antes = "", pista?: string) {
  const l = localizar(e, p);
  mostrarError(antes + l.mensaje, l.linea, undefined, pista, l.modulo);
}

// ── Ejecución ──────────────────────────────────────────────────

const audio = new Audio(new AudioContext({ latencyHint: "interactive" }));
export const motor = new MotorMusical(audio, {
  alSonar: (s) => vista.sono(s),
  alFallar: (bucle, e, sigue) => mostrarFallo(e, programa!, bucle && `En «${bucle}»: `, sigue ? "Sigue sonando la versión anterior" : bucle ? "Este bucle se ha parado" : "Se ha parado la música"),
});
const puerto = new PuertoWeb(audio.ctx);
let programa: Programa | undefined, suelto: Hilo | undefined;
let pruebas: Prueba[] = [];
const comunes: Record<string, Biblioteca> = {
  "ñ/pruebas": crearPruebas((x) => pruebas.push(x)),
  "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/red": red, "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": crearMidi(() => motor, puerto) };

/** Un reloj aparte, porque el navegador frena los temporizadores de las pestañas ocultas. */
function arrancarReloj(tic: () => void) {
  const w = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 25)"], { type: "text/javascript" })));
  w.onmessage = tic;
}

async function ejecutar() {
  lineasMal.clear();
  salida.replaceChildren();
  pintar();
  const bibliotecas = { ...comunes, ...plataforma.bibliotecas };
  let p: Programa;
  const fuente = codigo.value;
  try {
    p = compilar(entrada, {
      leer: (id) => (id === entrada ? fuente : plataforma.leer(id)),
      resolver: plataforma.resolver,
      firmas: Object.fromEntries(Object.entries(bibliotecas).map(([n, b]) => [n, b.firmas])),
      ausentes: plataforma.ausentes,
    }, { vigilar: true, origen: true });
  } catch (e) {
    if (!(e instanceof ErroresCompilacion)) throw e;
    for (const x of e.errores) mostrarError(x.message, x.posicion.linea, x.posicion.columna, x.pista, x.modulo);
    return;
  }
  const externos: Record<string, unknown> = { js: globalThis };
  for (const x of p.externos) {
    if (x === "js") continue;
    try { externos[x] = await plataforma.cargarJs(x.slice(3)); } catch (e) { mostrarError(`No se pudo cargar "${x}": ${(e as Error).message}`); return; }
  }
  if (p.bibliotecas.includes("ñ/motor_midi")) {
    try { await puerto.preparar(); } catch (e) { mostrarError(`No se puede usar MIDI: ${(e as Error).message}`); return; }
  }
  plataforma.antesDeEjecutar?.();

  programa = p;
  const suyas: Prueba[] = pruebas = [];
  const probar = () => correrPruebas(suyas, entrada, (n, e) => (e === undefined ? escribir(`✓ ${n}`) : mostrarFallo(e, p, `✗ ${n}: `)));
  const runtime = crearRuntime({ escribir, fallar: (e) => mostrarFallo(e, p) });
  const gen = ejecutarModulos(runtime, cargar(p), bibliotecas, externos);
  suelto?.cancelar();
  try {
    if (!p.bibliotecas.includes("ñ/motor")) {
      motor.parar();
      audio.callar();
      vista.callar();
      await (suelto = new Hilo(gen)).iniciar().fin;
      await probar();
      return;
    }
    await audio.ctx.resume();
    await Promise.all([audio.listo, sonidosListos]);
    await motor.evaluar(gen, fuente);
    await probar();
  } catch (e) { mostrarFallo(e, p); }
}
function parar() { suelto?.cancelar(); motor.parar(); audio.callar(); puerto.callar(); vista.callar(); }

// ── Grabar ─────────────────────────────────────────────────────

const grabadora = new Grabadora(audio.ctx, audio.analizador), marcador = $("tiempo"), botonGrabar = $("grabar");
function pintarGrabacion() {
  const si = grabadora.grabando, s = Math.floor(grabadora.segundos);
  botonGrabar.setAttribute("aria-pressed", String(si));
  botonGrabar.title = si ? "Terminar la grabación y guardarla" : "Grabar lo que suena";
  marcador.textContent = si ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "";
}
botonGrabar.onclick = async () => {
  if (grabadora.grabando) { grabadora.terminar(); pintarGrabacion(); return; }
  try {
    await audio.ctx.resume();
    const { archivo } = await grabadora.empezar(), reloj = setInterval(pintarGrabacion, 250);
    pintarGrabacion();
    const b = await archivo;
    clearInterval(reloj);
    pintarGrabacion();
    if (!b) { escribir("No se ha grabado nada, porque no ha sonado nada"); return; }
    const d = new Date(), dos = (n: number) => String(n).padStart(2, "0");
    const nombre = `Ñ ${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}.${dos(d.getMinutes())}.${dos(d.getSeconds())}.wav`;
    if (await plataforma.guardarAudio(b, nombre)) escribir(`Grabación guardada: ${nombre}`);
  } catch (e) { pintarGrabacion(); mostrarError(`No se ha podido grabar: ${(e as Error).message}`); }
};

$("tocar").onclick = ejecutar;
$("parar").onclick = parar;
function darFormato() {
  const antes = codigo.value, hasta = antes.slice(0, codigo.selectionStart).split("\n");
  let despues: string;
  lineasMal.clear();
  try { despues = formatear(antes); } catch (e) {
    salida.replaceChildren();
    if (e instanceof ErrorEnie) mostrarError(e.message, e.posicion.linea, e.posicion.columna, e.pista);
    else mostrarError((e as Error).message);
    return;
  }
  if (antes === despues) { pintar(); codigo.focus(); return; }
  codigo.focus();
  codigo.select();
  insertar(despues);
  // El cursor vuelve a la misma línea, al final de lo que tenía delante.
  const linea = despues.split("\n")[hasta.length - 1] ?? "";
  irA(hasta.length, Math.min(linea.length, /^\s*/.exec(linea)![0].length + hasta.at(-1)!.trimStart().length) + 1);
}
$("formato").onclick = darFormato;
addEventListener("keydown", (e) => {
  if (e.altKey && e.shiftKey && e.code === "KeyF") { e.preventDefault(); darFormato(); return; }
  if (!e.ctrlKey && !e.metaKey) return;
  if (e.key === "Enter") { e.preventDefault(); ejecutar(); }
  if (e.key === ".") { e.preventDefault(); parar(); }
});

// ── Sonidos propios ────────────────────────────────────────────

const propios = new Set<string>();
/** Los SoundFont, con los nombres de sus instrumentos. Se guardan con los demás sonidos, con esta marca delante. */
const bancos = new Map<string, string[]>(), BANCO = "banco:";
function cargarBanco(n: string, datos: ArrayBuffer) { bancos.set(n, audio.agregarBanco(n, datos)); }
function botonOir(texto: string, tocar: () => void) {
  const b = document.createElement("button");
  b.className = "oir";
  b.textContent = `"${texto}"`;
  b.title = `Escuchar ${texto}`;
  b.onclick = async () => { await audio.ctx.resume(); tocar(); };
  return b;
}
function botonQuitar(n: string, quitar: () => void, clave: string) {
  const b = document.createElement("button");
  b.className = "quitar";
  b.textContent = "Quitar";
  b.setAttribute("aria-label", `Quitar ${n}`);
  b.onclick = async () => { quitar(); pintarSonidos(); await borrar(clave).catch(() => {}); };
  return b;
}
const oirInstrumento = (sinte: string) => audio.nota(audio.ahora(), 60, 1, { sinte, volumen: 0.8, efectos: [], ataque: null, caida: null, sosten: null, relajacion: null, corte: null, resonancia: 0, lado: 0, vibrato: 0, barrido: 0 });
function pintarSonidos() {
  const lista = $("sonidos");
  if (!propios.size && !bancos.size) {
    const li = document.createElement("li");
    li.className = "nada";
    li.textContent = "Arrastra aquí un archivo de audio";
    lista.replaceChildren(li);
    return;
  }
  lista.replaceChildren(...[...bancos].sort().map(([n, instrumentos]) => {
    const li = document.createElement("li"), d = document.createElement("details"), titulo = document.createElement("summary"), ul = document.createElement("ul");
    titulo.textContent = `${n}: ${instrumentos.length === 1 ? "1 instrumento" : `${instrumentos.length} instrumentos`}`;
    ul.append(...instrumentos.map((i) => { const x = document.createElement("li"); x.append(botonOir(i, () => oirInstrumento(`${n}:${i}`))); return x; }));
    d.append(titulo, ul);
    li.append(d, botonQuitar(n, () => { audio.quitarBanco(n); bancos.delete(n); }, BANCO + n));
    return li;
  }), ...[...propios].sort().map((n) => {
    const li = document.createElement("li");
    li.append(
      botonOir(n, () => audio.golpe(audio.ahora(), n, { volumen: 1, velocidad: 1, estirar: 1, desde: 0, hasta: 1, lado: 0, corte: null, resonancia: 0, efectos: [] })),
      botonQuitar(n, () => { audio.quitar(n); propios.delete(n); }, n),
    );
    return li;
  }));
}
async function agregarSonidos(archivos: Iterable<File>) {
  const formados = new Set<string>();
  for (const f of archivos) {
    const mal = problema(f);
    if (mal) { mostrarError(`${f.name} ${mal}`); continue; }
    const n = nombreDe(f.name), datos = await f.arrayBuffer();
    if (esSf2(datos)) {
      try { cargarBanco(n, datos); } catch (e) { mostrarError(`No se puede usar ${f.name}: ${(e as Error).message}`); continue; }
      pintarSonidos();
      escribir(`Banco nuevo, con ${bancos.get(n)!.length} instrumentos. Por ejemplo: nota(Do4, sinte: "${bancos.get(n)![0]}")`);
      try { await guardar(BANCO + n, datos); } catch { mostrarError(`«${n}» funciona, pero no se ha podido guardar para la próxima vez`); }
      continue;
    }
    // decodeAudioData se queda con los datos que recibe, así que se le da una copia.
    try { await audio.agregar(n, datos.slice(0)); } catch { mostrarError(`No se puede leer ${f.name}`, undefined, undefined, "Usa un archivo de audio, como WAV, MP3 u OGG, o un SoundFont .sf2"); continue; }
    propios.add(n);
    pintarSonidos();
    const forma = notaEnNombre(n)?.[0];
    if (!forma) escribir(`Sonido nuevo: tocar("${n}")`);
    else if (!formados.has(forma)) { formados.add(forma); escribir(`Instrumento nuevo: nota(Do4, sinte: "${forma}")`); }
    try { await guardar(n, datos); } catch { mostrarError(`«${n}» funciona, pero no se ha podido guardar para la próxima vez`); }
  }
}
const sonidosListos = guardados().then((l) => Promise.all(l.map(async ([n, d]) => { if (n.startsWith(BANCO)) cargarBanco(n.slice(BANCO.length), d); else { await audio.agregar(n, d); propios.add(n); } })))
  .catch(() => mostrarError("No se han podido recuperar tus sonidos")).then(pintarSonidos);

const archivo = $<HTMLInputElement>("archivo");
$("anadir").onclick = () => archivo.click();
archivo.onchange = async () => { const fs = [...archivo.files!]; archivo.value = ""; await agregarSonidos(fs); };
const traeArchivos = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
addEventListener("dragover", (e) => { if (traeArchivos(e)) { e.preventDefault(); document.body.classList.add("soltar"); } });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("soltar"); });
addEventListener("drop", (e) => {
  if (!traeArchivos(e)) return;
  e.preventDefault();
  document.body.classList.remove("soltar");
  agregarSonidos([...e.dataTransfer!.files].filter((f) => !plataforma.soltar?.(f)));
});

// ── La tilde de la Ñ es un osciloscopio ────────────────────────

const lienzo = $<HTMLCanvasElement>("tilde"), dibujo = lienzo.getContext("2d")!;
const puntos = [...$("pulsos").children], onda = new Float32Array(1024);
let pulsoVisto = -1;
function dibujar() {
  const { width: w, height: h } = lienzo;
  audio.analizador.getFloatTimeDomainData(onda);
  dibujo.clearRect(0, 0, w, h);
  dibujo.beginPath();
  for (let i = 0; i <= 60; i++) {
    const x = i / 60, borde = Math.sin(Math.PI * x);
    const y = h / 2 - Math.sin(x * 2 * Math.PI) * 8 - onda[Math.floor(x * 1023)] * borde * 34;
    dibujo.lineTo(30 + x * (w - 60), Math.max(5, Math.min(h - 5, y)));
  }
  dibujo.lineCap = dibujo.lineJoin = "round";
  // Un tubo de neón: halo azul y centro casi blanco.
  for (const [color, ancho] of [["#2fa8ff59", 15], ["#58c8ff", 8], ["#eaffff", 3]] as const) {
    dibujo.strokeStyle = color;
    dibujo.lineWidth = ancho;
    dibujo.stroke();
  }

  // Lo que se está oyendo salió del programa un poco antes.
  vista.dibujar(audio.ahora() - (audio.ctx.outputLatency || 0), motor, onda);

  const p = motor.sonando ? Math.floor(motor.pulsoEn(audio.ahora())) : -1;
  if (p !== pulsoVisto) { pulsoVisto = p; puntos.forEach((li, i) => li.classList.toggle("ya", p >= 0 && i === p % 4)); }
  requestAnimationFrame(dibujar);
}

let buclesVistos = "-";
/** Va con el reloj y no con el dibujo, que se detiene cuando la ventana está tapada. */
function listarBucles() {
  const nombres = [...motor.bucles.keys()], firma = nombres.join("\n");
  if (firma === buclesVistos) return;
  buclesVistos = firma;
  $("bucles").replaceChildren(...(nombres.length ? nombres : ["Nada todavía"]).map((n) => {
    const li = document.createElement("li");
    li.textContent = n;
    if (nombres.length) li.style.setProperty("--color", vista.color(n));
    li.classList.toggle("nada", !nombres.length);
    return li;
  }));
}

const VER = "enie:ver-notas", verNotas = $("ver-notas");
function mostrarNotas(si: boolean) {
  $("notas").hidden = !si;
  verNotas.setAttribute("aria-pressed", String(si));
}
verNotas.onclick = () => {
  const si = !!$("notas").hidden;
  mostrarNotas(si);
  try { localStorage.setItem(VER, si ? "si" : "no"); } catch { /* sin almacenamiento */ }
};
try { mostrarNotas(localStorage.getItem(VER) !== "no"); } catch { mostrarNotas(true); }

const ejemplos = $<HTMLSelectElement>("ejemplos");
ejemplos.append(new Option("Elige uno", ""), ...Object.keys(EJEMPLOS).map((n) => new Option(n, n)));
ejemplos.onchange = () => {
  if (!ejemplos.value) return;
  codigo.focus();
  codigo.select();
  insertar(EJEMPLOS[ejemplos.value]);
  codigo.setSelectionRange(0, 0);
  ejemplos.value = "";
};

export const editor = {
  get texto(): string { return codigo.value; },
  /** Cambia el programa entero, por ejemplo al abrir un archivo. */
  abrir(texto: string, id: string) {
    entrada = id;
    codigo.value = texto;
    codigo.setSelectionRange(0, 0);
    codigo.focus();
    lineasMal.clear();
    pintar();
  },
  renombrar(id: string) { entrada = id; },
  ejecutar, parar, darFormato, mostrarError,
};
export function iniciar(p: Plataforma, cambiar: () => void): void {
  plataforma = p;
  alCambiar = cambiar;
  pintar();
  dibujar();
  listarBucles();
  arrancarReloj(() => { motor.tic(); listarBucles(); });
}
