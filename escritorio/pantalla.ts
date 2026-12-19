import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { ipcRenderer, webUtils } from "electron";
import { archivos, datos } from "../src/biblioteca/servidor.ts";
import { crearOsc } from "../src/biblioteca/osc.ts";
import { editor, iniciar, motor } from "../web/editor.ts";
import { EJEMPLOS } from "../web/ejemplos.ts";
import { ponerMarco } from "./marco.ts";

/** El editor dentro de la app de escritorio: abre y guarda archivos, y los programas pueden usar Node. */

const SIN_NOMBRE = "sin título.enie";
/** Con `texto`, hay cambios sin guardar: así se recuperan tras un cierre inesperado. */
interface Sesion { ruta?: string; texto?: string }

let archivoSesion = "", espera: ReturnType<typeof setTimeout> | undefined;
let ruta: string | undefined, enDisco = "", finLinea = "\n";
const nombre = () => basename(ruta ?? SIN_NOMBRE);
const carpeta = () => (ruta ? dirname(ruta) : homedir());
const sucio = () => editor.texto !== enDisco;

function anotar() {
  document.getElementById("titulo")!.textContent = document.title = `${sucio() ? "● " : ""}${nombre()} · Ñ en vivo`;
  ipcRenderer.send("estado", sucio(), !!ruta);
  clearTimeout(espera);
  espera = setTimeout(grabarSesion, 200);
}
/** Va a un archivo porque localStorage tarda segundos en llegar al disco, y un cierre brusco lo perdería. */
function grabarSesion(s: Sesion = { ruta, texto: sucio() ? editor.texto : undefined }) {
  clearTimeout(espera);
  try {
    writeFileSync(`${archivoSesion}.tmp`, JSON.stringify(s));
    renameSync(`${archivoSesion}.tmp`, archivoSesion);
  } catch (e) { console.error("No se pudo grabar la sesión", e); }
}
addEventListener("beforeunload", () => { if (espera) grabarSesion(); });

/** El texto de un archivo. Falla si no es UTF-8, porque al guardarlo se estropearía. */
function leer(r: string): string { return new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(r)); }

function mostrar(texto: string, r?: string) {
  ruta = r;
  finLinea = texto.includes("\r\n") ? "\r\n" : "\n";
  enDisco = texto.replaceAll("\r\n", "\n");
  editor.abrir(enDisco, r ?? SIN_NOMBRE);
  anotar();
}
function abrirRuta(r: string): boolean {
  try { mostrar(leer(r), r); return true; } catch (e) {
    editor.mostrarError(`No se puede abrir ${basename(r)}`, undefined, undefined, e instanceof TypeError ? "El archivo no está en UTF-8" : (e as Error).message);
    return false;
  }
}
async function guardar(otra = false): Promise<boolean> {
  let r = ruta;
  if (!r || otra) {
    r = await ipcRenderer.invoke("elegir-guardar", ruta ?? join(homedir(), SIN_NOMBRE));
    if (!r) return false;
  }
  const texto = editor.texto;
  try { writeFileSync(r!, texto.replaceAll("\n", finLinea)); } catch (e) {
    editor.mostrarError(`No se ha podido guardar ${basename(r!)}`, undefined, undefined, (e as Error).message);
    return false;
  }
  ruta = r;
  enDisco = texto;
  editor.renombrar(r!);
  anotar();
  return true;
}
/** Antes de perder el texto actual, ofrece guardarlo. */
async function seguro(): Promise<boolean> {
  if (!sucio() || !editor.texto.trim()) return true;
  const r = await ipcRenderer.invoke("preguntar-guardar", nombre());
  return r === "guardar" ? guardar() : r === "descartar";
}

const ORDENES: Record<string, (dato?: string) => unknown> = {
  async nuevo() { if (await seguro()) mostrar(""); },
  async abrir() {
    const r = await ipcRenderer.invoke("elegir-abrir");
    if (r && await seguro()) abrirRuta(r);
  },
  async "abrir-ruta"(r) { if (await seguro()) abrirRuta(r!); },
  guardar: () => guardar(),
  "guardar-como": () => guardar(true),
  ejecutar: () => editor.ejecutar(),
  parar: () => editor.parar(),
  formato: () => editor.darFormato(),
  async cerrar() {
    if (!await seguro()) return;
    grabarSesion(sucio() ? { ruta } : undefined);
    espera = undefined;
    ipcRenderer.send("cerrar-ya");
  },
};
ipcRenderer.on("orden", (_, orden: string, dato?: string) => ORDENES[orden](dato));

iniciar({
  bibliotecas: { "ñ/archivos": archivos, "ñ/datos": datos, "ñ/motor_osc": crearOsc(() => motor) },
  ausentes: { "ñ/servidor": "Los servidores se ejecutan con la orden «enie»", "ñ/web": "Es para páginas: se abren con la orden «enie web»" },
  leer: (id) => (existsSync(id) ? leer(id) : undefined),
  resolver(_, r) {
    const completa = resolve(_ === SIN_NOMBRE ? homedir() : dirname(_), r);
    return completa.endsWith(".enie") || existsSync(completa) ? completa : `${completa}.enie`;
  },
  cargarJs: async (n) => createRequire(join(carpeta(), "x.js"))(n),
  async guardarAudio(audio, nombre) {
    const r: string | undefined = await ipcRenderer.invoke("elegir-guardar-audio", join(carpeta(), nombre));
    if (!r) return false;
    writeFileSync(r, new Uint8Array(await audio.arrayBuffer()));
    return true;
  },
  // Las rutas de un programa se cuentan desde su carpeta.
  antesDeEjecutar() { grabarSesion(); process.chdir(carpeta()); },
  soltar(f) {
    if (!f.name.toLowerCase().endsWith(".enie")) return false;
    ORDENES["abrir-ruta"](webUtils.getPathForFile(f));
    return true;
  },
}, anotar);

async function empezar() {
  const inicio: { pedida?: string; sesion: string } = await ipcRenderer.invoke("inicio");
  const { pedida } = inicio;
  archivoSesion = inicio.sesion;
  let s: Sesion = {};
  try { s = JSON.parse(readFileSync(archivoSesion, "utf8")); } catch { /* primera vez, o sesión dañada: se empieza de cero */ }
  const seguir = !pedida || pedida === s.ruta;
  if (seguir && s.ruta && existsSync(s.ruta) && abrirRuta(s.ruta)) {
    if (s.texto !== undefined) recuperar(s.texto, s.ruta);
    return;
  }
  // Lo que quedó sin guardar nunca se descarta sin preguntar.
  if (s.texto?.trim()) { mostrar("", undefined); recuperar(s.texto); } else mostrar(EJEMPLOS["Primer ritmo"]);
  if (pedida && pedida !== s.ruta) await ORDENES["abrir-ruta"](pedida);
}
function recuperar(texto: string, r?: string) { editor.abrir(texto, r ?? SIN_NOMBRE); anotar(); }
ponerMarco();
empezar();
