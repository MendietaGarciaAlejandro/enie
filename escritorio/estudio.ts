import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BrowserWindow, ipcMain, protocol, shell, WebContentsView } from "electron";
import { Estanteria, type Estante } from "@enie/estudio/estanteria.ts";
import type { Separador } from "./separador.ts";

/**
 * La ventana de Ñ Studio. Es la misma página que en la web, y como allí, una canción no puede llegar al equipo:
 * así se puede abrir la de otra persona sin más. Solo guarda en su carpeta.
 *
 * Por eso tiene su propia dirección. A una página abierta desde el disco, con file://, Electron le deja leer
 * cualquier archivo del equipo y saltarse los permisos de otros sitios, y con ella a la canción que se toca.
 */
const ESQUEMA = "enie", PAGINA = `${ESQUEMA}://estudio/index.html`;
/** Todo lo que hay en esa dirección. */
const ARCHIVOS = new Map([["index.html", "text/html"], ["app.js", "text/javascript"], ["estilo.css", "text/css"]]);
/** Hay que decirlo antes de que la app esté lista. */
export function registrarEstudio(): void { protocol.registerSchemesAsPrivileged([{ scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true } }]); }
function servir({ url }: { url: string }): Response {
  const { host, pathname } = new URL(url), archivo = pathname.slice(1), tipo = host === "estudio" ? ARCHIVOS.get(archivo) : undefined;
  return tipo ? new Response(readFileSync(resolve(__dirname, "estudio", archivo)), { headers: { "content-type": `${tipo}; charset=utf-8` } }) : new Response(null, { status: 404 });
}
/** Los sonidos que se han añadido en el editor. Cada dirección guarda lo suyo, así que los lee una página que está en la del editor. */
async function sonidosDelEditor(): Promise<[string, ArrayBuffer][]> {
  const { webContents: w } = new WebContentsView({ webPreferences: { sandbox: true } });
  try {
    await w.loadFile(resolve(__dirname, "sonidos.html"));
    return await w.executeJavaScript("guardados()") as [string, ArrayBuffer][];
  } finally { w.close(); }
}

let ventana: BrowserWindow | undefined, estantes: Estanteria | undefined, separador: Separador | undefined;

/** Lo que pide la página. Se comprueba que sea ella, y un fallo se le cuenta. */
function atender() {
  const suya = (e: { sender: Electron.WebContents }) => !!ventana && e.sender === ventana.webContents;
  const hacer = (canal: string, f: (s: Estanteria, ...datos: string[]) => void) => ipcMain.on(canal, (e, ...datos: string[]) => {
    if (!suya(e) || !estantes) return;
    try { f(estantes, ...datos); } catch (x) { e.sender.send("estudio-fallo", (x as Error).message); }
  });
  ipcMain.on("estudio-carpeta", (e) => { e.returnValue = suya(e) ? estantes!.carpeta : null; });
  protocol.handle(ESQUEMA, servir);
  ipcMain.handle("estudio-sonidos", (e) => (suya(e) ? sonidosDelEditor() : []));
  ipcMain.handle("estudio-leer", (e, estante: Estante) => (suya(e) ? estantes!.leer(estante) : []));
  hacer("estudio-guardar", (s, estante, nombre, codigo) => s.guardar(estante as Estante, nombre, String(codigo)));
  hacer("estudio-renombrar", (s, estante, nombre, nuevo) => s.renombrar(estante as Estante, nombre, nuevo));
  hacer("estudio-borrar", (s, estante, nombre) => s.borrar(estante as Estante, nombre));
  // Separar los instrumentos de un audio. Los avances van por su lado, con la misma ventana.
  ipcMain.handle("estudio-separador", (e) => suya(e) && !!separador?.listo);
  ipcMain.handle("estudio-descargar-separador", async (e) => { if (suya(e)) await separador!.descargar((x) => { if (!e.sender.isDestroyed()) e.sender.send("estudio-avance", x); }); });
  ipcMain.handle("estudio-separar", (e, izquierda: unknown, derecha: unknown) => {
    if (!suya(e) || !(izquierda instanceof Float32Array) || !(derecha instanceof Float32Array) || izquierda.length !== derecha.length || izquierda.length > 44_100 * 360) throw new Error("Esa grabación no se puede separar");
    return separador!.separar(izquierda, derecha, (x) => { if (!e.sender.isDestroyed()) e.sender.send("estudio-avance", x); });
  });
  hacer("estudio-abrir", (s) => { mkdirSync(s.carpeta, { recursive: true }); void shell.openPath(s.carpeta); });
}

/** Si es la ventana de Ñ Studio, que es la única que puede usar el micrófono. */
export const esEstudio = (w: Electron.WebContents | null): boolean => !!w && !!ventana && w === ventana.webContents;

export function abrirEstudio(carpeta: string, sinFoco: boolean, suSeparador: Separador): void {
  separador = suSeparador;
  if (ventana) {
    if (ventana.isMinimized()) ventana.restore();
    if (!sinFoco) ventana.focus();
    return;
  }
  if (!estantes) atender();
  const decir = (canal: string, ...datos: unknown[]) => { if (ventana && !ventana.isDestroyed()) ventana.webContents.send(canal, ...datos); };
  const suyos = estantes = new Estanteria(carpeta, (mensaje) => decir("estudio-fallo", mensaje));
  const v = ventana = new BrowserWindow({
    show: !sinFoco, width: 1280, height: 860, minWidth: 420, minHeight: 420, backgroundColor: "#14191f", title: "Ñ Studio", icon: resolve(__dirname, "icono.png"),
    webPreferences: { preload: resolve(__dirname, "puente.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required", spellcheck: false },
  });
  if (sinFoco) v.showInactive();
  // Los menús son los del editor, y aquí no harían lo que dicen. En Mac están arriba, en la barra del sistema.
  if (process.platform !== "darwin") v.removeMenu();
  v.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  v.webContents.on("will-navigate", (e) => e.preventDefault());
  v.on("closed", () => { suyos.cerrar(); separador?.parar(); if (ventana === v) ventana = undefined; });
  try { suyos.vigilar(() => decir("estudio-cambio")); } catch (e) { v.webContents.once("did-finish-load", () => decir("estudio-fallo", `No se puede usar la carpeta ${carpeta}: ${(e as Error).message}`)); }
  void v.loadURL(PAGINA);
}
