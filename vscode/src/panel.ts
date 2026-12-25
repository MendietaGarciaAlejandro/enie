import { Audio } from "@enie/musica/sonido/audio.ts";
import { tramosDe, type ConTramos } from "@enie/musica/sonido/luces.ts";
import { PuertoWeb } from "@enie/musica/sonido/midi.ts";
import { arrancarReloj } from "@enie/musica/sonido/reloj.ts";
import { matematicas, tiempo } from "@enie/lenguaje/biblioteca/comun.ts";
import { crearMidi } from "@enie/musica/biblioteca/midi.ts";
import { crearMusica, MotorMusical } from "@enie/musica/biblioteca/musica.ts";
import { correrPruebas, crearPruebas, type Prueba } from "@enie/lenguaje/biblioteca/pruebas.ts";
import { red } from "@enie/lenguaje/biblioteca/red.ts";
import { cargar, ejecutarModulos, localizar, type Biblioteca } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { Hilo } from "@enie/lenguaje/ejecucion/hilos.ts";
import { crearRuntime } from "@enie/lenguaje/ejecucion/runtime.ts";
import type { Programa } from "@enie/lenguaje/nucleo/compilador.ts";
import type { AlPanel, DelPanel, Estado } from "./mensajes.ts";

/** El panel «Ñ en vivo» de VS Code: el mismo motor y los mismos sonidos que la app, dentro de una vista web. */

declare function acquireVsCodeApi(): { postMessage(m: DelPanel): void };
const { postMessage: decir } = acquireVsCodeApi();

/** Lo que se ilumina un golpe, como poco, en segundos. */
const DESTELLO = 0.12;
const MAX_LINEAS = 200;

const uno = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const parar = uno<HTMLButtonElement>("parar"), despertar = uno<HTMLButtonElement>("despertar"), compas = uno("compas"), bucles = uno("bucles"), salida = uno("salida"), onda = uno<HTMLCanvasElement>("onda");

const audio = new Audio(new AudioContext({ latencyHint: "interactive" })), puerto = new PuertoWeb(audio.ctx), { ctx } = audio;
const versiones = new Map<string, number>();
let sonados: ConTramos[] = [], programa: Programa | undefined, suelto: Hilo | undefined, pruebas: Prueba[] = [], dormido = false;

function escribir(texto: string, clase = "") {
  const abajo = salida.scrollHeight - salida.scrollTop - salida.clientHeight < 8;
  const p = document.createElement("p");
  p.textContent = texto;
  p.className = clase;
  salida.append(p);
  while (salida.childElementCount > MAX_LINEAS) salida.firstElementChild!.remove();
  if (abajo) salida.scrollTop = salida.scrollHeight;
}
function contar(e: unknown, antes = "", pista = "") {
  const { mensaje, modulo, linea } = localizar(e, programa!);
  const texto = `${antes}${mensaje}${pista ? `\n${pista}` : ""}`;
  escribir(`${linea ? `${modulo!.split(/[\\/]/).at(-1)}, línea ${linea}: ` : ""}${texto}`, "fallo");
  decir({ que: "fallo", mensaje: texto, modulo, linea });
}

const motor = new MotorMusical(audio, {
  puerto,
  alSonar: (s) => { if (sonados.length > 2000) sonados.splice(0, 1000); sonados.push({ ...s, tramos: tramosDe(s) }); },
  alFallar: (bucle, e, sigue) => contar(e, bucle && `En «${bucle}»: `, sigue ? "Sigue sonando la versión anterior" : bucle ? "Este bucle se ha parado" : "Se ha parado la música"),
});
const bibliotecas: Record<string, Biblioteca> = {
  "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/red": red, "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": crearMidi(() => motor, puerto), "ñ/pruebas": crearPruebas((x) => pruebas.push(x)),
};

function callar() {
  suelto?.cancelar();
  motor.parar();
  audio.callar();
  puerto.callar();
  sonados = [];
}

/** VS Code puede no dejar sonar hasta que alguien pulsa en el panel. Si pasa, se pide. */
async function conSonido(): Promise<void> {
  if (ctx.state === "running") return;
  const ya = ctx.resume();
  const reloj = setTimeout(() => { dormido = true; despertar.hidden = false; mirar(); }, 400);
  await ya;
  clearTimeout(reloj);
  dormido = false;
  despertar.hidden = true;
}

let turno = 0;
async function tocar({ version, programa: p, codigo }: Extract<AlPanel, { que: "tocar" }>) {
  const mio = ++turno;
  salida.replaceChildren();
  try {
    await conSonido();
    await audio.listo;
    if (p.bibliotecas.includes("ñ/motor_midi")) await puerto.preparar().catch((e: Error) => { throw new Error(`No se puede usar MIDI: ${e.message}`); });
  } catch (e) { escribir((e as Error).message, "fallo"); decir({ que: "fallo", mensaje: (e as Error).message }); return; }
  // Mientras se esperaba, se ha pedido otra cosa.
  if (mio !== turno) return;
  programa = p;
  versiones.set(codigo, version);
  const suyas: Prueba[] = pruebas = [];
  const $ = crearRuntime({ escribir: (s) => escribir(s || " "), fallar: (e) => contar(e) });
  suelto?.cancelar();
  try {
    const gen = ejecutarModulos($, cargar(p), bibliotecas, { js: globalThis });
    if (p.bibliotecas.includes("ñ/motor")) await motor.evaluar(gen, codigo);
    else { callar(); await (suelto = new Hilo(gen, {})).iniciar().fin; }
    await correrPruebas(suyas, p.entrada, (n, e) => (e === undefined ? escribir(`✓ ${n}`) : contar(e, `✗ ${n}: `)));
  } catch (e) { contar(e); }
}

/** El segundo que se está oyendo, que va un poco por detrás del que se programa. */
const oido = () => audio.ahora() - audio.retraso();
let estabaAsi = "", iluminado = "";
function mirar() {
  const pulso = motor.sonando ? Math.max(0, Math.floor(motor.pulsoEn(oido()))) : null;
  const estado: Estado = { sonando: motor.sonando, pulso, compas: motor.compas, bucles: [...motor.bucles.keys()], dormido };
  const asi = JSON.stringify(estado);
  if (asi !== estabaAsi) {
    estabaAsi = asi;
    parar.disabled = !estado.sonando;
    compas.textContent = pulso === null ? "En silencio" : `Compás ${Math.floor(pulso / motor.compas) + 1}, pulso ${(pulso % motor.compas) + 1}`;
    bucles.textContent = estado.bucles.join(" · ");
    decir({ que: "estado", estado });
  }
  const t = oido(), luces = new Map<string, [number, number, number]>();
  sonados = sonados.filter((s) => s.cuando + Math.max(DESTELLO, s.duracion) > t);
  for (const s of sonados) {
    const v = s.fuente === undefined ? undefined : versiones.get(s.fuente);
    if (v === undefined || t < s.cuando) continue;
    for (const [a, b] of s.tramos) luces.set(`${v} ${a} ${b}`, [v, a, b]);
  }
  const clave = [...luces.keys()].sort().join();
  if (clave !== iluminado) { iluminado = clave; decir({ que: "luces", luces: [...luces.values()] }); }
}
arrancarReloj(() => { motor.tic(); mirar(); });

const pincel = onda.getContext("2d")!, muestras = new Float32Array(audio.analizador.fftSize);
function dibujar() {
  requestAnimationFrame(dibujar);
  const w = onda.clientWidth, h = onda.clientHeight;
  if (onda.width !== w || onda.height !== h) { onda.width = w; onda.height = h; }
  pincel.clearRect(0, 0, w, h);
  audio.analizador.getFloatTimeDomainData(muestras);
  pincel.strokeStyle = getComputedStyle(onda).color;
  pincel.beginPath();
  for (let x = 0; x < w; x += 2) pincel.lineTo(x, h / 2 - muestras[Math.floor((x * (muestras.length - 1)) / w)] * h * 0.48);
  pincel.stroke();
}
dibujar();

const detener = () => { turno++; callar(); mirar(); };
parar.addEventListener("click", detener);
despertar.addEventListener("click", () => void ctx.resume());
addEventListener("message", ({ data }: MessageEvent<AlPanel>) => {
  if (data.que === "tocar") void tocar(data);
  else if (data.que === "parar") detener();
  else if (data.que === "decir") { salida.replaceChildren(); escribir(data.texto, "fallo"); }
});
decir({ que: "listo" });
