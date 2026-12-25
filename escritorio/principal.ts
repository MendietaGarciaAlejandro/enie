import { mkdirSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, systemPreferences, utilityProcess, type MenuItemConstructorOptions } from "electron";
import type { MenuPropio } from "./biblioteca.ts";
import { CARPETA } from "@enie/estudio/estanteria.ts";
import { abrirEstudio, esEstudio, registrarEstudio } from "./estudio.ts";
import { DEMUCS, Separador } from "./separador.ts";

/** Proceso principal: la ventana, los menús y los diálogos. Los programas de Ñ corren en pantalla.ts. */

const mac = process.platform === "darwin";
let ventana: BrowserWindow | undefined;
// Para las pruebas: la ventana se ve, pero no le quita el teclado a quien esté usando el equipo.
const sinFoco = app.commandLine.hasSwitch("sin-foco");
/** Hay cambios sin guardar en un archivo. */
let sucio = false;
const FILTROS = [{ name: "Programas de Ñ", extensions: ["enie"] }];
const programaEn = (args: string[], carpeta: string) => {
  const a = args.slice(1).find((x) => x.toLowerCase().endsWith(".enie"));
  return a && resolve(carpeta, a);
};
/**
 * La versión portable guarda sus datos al lado, en «datos», para poder llevarla en un USB.
 * Se reconoce porque no tiene desinstalador; la de un solo .exe usa la carpeta del usuario, como la instalada.
 */
let datosPortables = "";
function usarDatosPortables() {
  const carpeta = dirname(app.getPath("exe"));
  if (process.platform !== "win32" || !app.isPackaged || process.env.PORTABLE_EXECUTABLE_FILE || app.commandLine.hasSwitch("user-data-dir")) return;
  if (readdirSync(carpeta).some((f) => /^uninstall .*\.exe$/i.test(f))) return;
  const datos = resolve(carpeta, "datos");
  try { mkdirSync(datos, { recursive: true }); app.setPath("userData", datos); datosPortables = datos; } catch { /* carpeta de solo lectura: se usa la del usuario */ }
}
usarDatosPortables();
registrarEstudio();

/** En un USB, la carpeta de Ñ Studio va con el resto de los datos. Las pruebas usan otra. */
const carpetaDeEstudio = () => app.commandLine.getSwitchValue("carpeta-estudio") || (datosPortables ? resolve(datosPortables, "Ñ Studio") : CARPETA);

/** Para las pruebas: otro modelo, dado como «dirección,bytes,huella». */
let suSeparador: Separador | undefined;
const elSeparador = () => {
  const [direccion, bytes, sha256] = app.commandLine.getSwitchValue("separador").split(",");
  return (suSeparador ??= new Separador(resolve(app.getPath("userData"), "modelos"), direccion ? { direccion, bytes: Number(bytes), sha256 } : DEMUCS));
};

let pendiente = programaEn(process.argv, process.cwd());

const ordenar = (orden: string, dato?: string) => ventana?.webContents.send("orden", orden, dato);

function crearVentana() {
  sucio = false;
  const v = ventana = new BrowserWindow({
    show: !sinFoco, width: 1200, height: 800, minWidth: 420, minHeight: 420, backgroundColor: "#157fa8", title: "Ñ en vivo",
    icon: resolve(__dirname, "icono.png"),
    ...(mac ? { titleBarStyle: "hiddenInset" } : { frame: false }),
    webPreferences: {
      // Como cualquier entorno de programación, ejecuta los programas del usuario con sus permisos.
      // Por eso la ventana solo carga archivos de la propia app y nunca navega a otra página.
      nodeIntegration: true, contextIsolation: false, sandbox: false,
      backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required", spellcheck: false,
    },
  });
  if (sinFoco) v.showInactive();
  v.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  for (const e of ["maximize", "unmaximize"] as const) v.on(e as "maximize", () => v.webContents.send("maximizada", v.isMaximized()));
  v.webContents.on("will-navigate", (e) => e.preventDefault());
  // Electron pide «midiSysex» para cualquier uso de MIDI, aunque la página solo mande notas.
  v.webContents.session.setPermissionRequestHandler((quien, permiso, responder, detalles) => {
    if (permiso !== "media") { responder(permiso === "midi" || permiso === "midiSysex"); return; }
    const { mediaTypes = [] } = detalles as Electron.MediaAccessPermissionRequest;
    if (!esEstudio(quien) || mediaTypes.some((t) => t !== "audio")) { responder(false); return; }
    // Mac tiene además su propio permiso, y lo pregunta la primera vez.
    if (mac) void systemPreferences.askForMediaAccess("microphone").then(responder, () => responder(false)); else responder(true);
  });
  v.on("close", (e) => { if (sucio) { e.preventDefault(); ordenar("cerrar"); } });
  v.on("closed", () => { if (ventana === v) ventana = undefined; });
  v.on("unresponsive", async () => {
    const { response } = await dialog.showMessageBox(v, {
      type: "warning", message: "El programa no responde", detail: "Si reinicias el editor, recuperarás tu código.",
      buttons: ["Reiniciar el editor", "Esperar"], defaultId: 0, cancelId: 1,
    });
    if (response === 0 && !v.isDestroyed()) v.webContents.forcefullyCrashRenderer();
  });
  v.webContents.on("render-process-gone", (_, { reason }) => { if (reason !== "clean-exit" && !v.isDestroyed()) { sucio = false; v.webContents.reload(); } });
  v.loadFile(resolve(__dirname, "index.html"));
}

ipcMain.handle("inicio", () => { const p = pendiente; pendiente = undefined; return { pedida: p, sesion: resolve(app.getPath("userData"), "sesion.json") }; });
ipcMain.on("estado", (_, cambios: boolean, enArchivo: boolean) => {
  sucio = cambios && enArchivo;
  ventana?.setDocumentEdited(cambios);
});
let red: Electron.UtilityProcess | undefined;
ipcMain.on("red", (e) => {
  if (!red) {
    const p = red = utilityProcess.fork(resolve(__dirname, "red.cjs"), [], { serviceName: "Red de Ñ en vivo" });
    p.on("exit", () => { if (red === p) red = undefined; });
  }
  red.postMessage(null, [e.ports[0]]);
});
ipcMain.on("cerrar-ya", () => { sucio = false; ventana?.close(); });
ipcMain.handle("elegir-abrir", async () => {
  const r = await dialog.showOpenDialog(ventana!, { title: "Abrir un programa", filters: FILTROS, properties: ["openFile"] });
  return r.filePaths[0];
});
ipcMain.handle("elegir-guardar", async (_, sugerida: string) => {
  const r = await dialog.showSaveDialog(ventana!, { title: "Guardar el programa", defaultPath: sugerida, filters: FILTROS });
  return r.canceled ? undefined : r.filePath;
});
ipcMain.handle("elegir-guardar-audio", async (_, sugerida: string) => {
  const r = await dialog.showSaveDialog(ventana!, { title: "Guardar la grabación", defaultPath: sugerida, filters: [{ name: "Audio WAV", extensions: ["wav"] }] });
  return r.canceled ? undefined : r.filePath;
});
ipcMain.handle("preguntar-guardar", async (_, nombre: string) => {
  const { response } = await dialog.showMessageBox(ventana!, {
    type: "question", message: `¿Guardar los cambios de «${nombre}»?`, detail: "Si no los guardas, se perderán.",
    buttons: ["Guardar", "No guardar", "Cancelar"], defaultId: 0, cancelId: 2, noLink: true,
  });
  return ["guardar", "descartar", "cancelar"][response];
});

ipcMain.handle("preguntar-confiar", async (_, nombre: string) => {
  const { response } = await dialog.showMessageBox(ventana!, {
    type: "warning", message: `«${nombre}» ha llegado de internet`, detail: "Un programa de Ñ puede leer, cambiar y borrar tus archivos. Ejecútalo solo si te fías de quien lo ha hecho.",
    buttons: ["No ejecutarlo", "Ejecutarlo"], defaultId: 0, cancelId: 0, noLink: true,
  });
  return response === 1;
});

const orden = (label: string, accelerator: string, que: string, registerAccelerator = true): MenuItemConstructorOptions =>
  ({ label, accelerator, registerAccelerator, click: () => ordenar(que) });
const separador: MenuItemConstructorOptions = { type: "separator" };
const menu: MenuItemConstructorOptions[] = [
  ...(mac ? [{ role: "appMenu" } as MenuItemConstructorOptions] : []),
  {
    label: "&Archivo", submenu: [
      orden("Nuevo", "CmdOrCtrl+N", "nuevo"), orden("Abrir…", "CmdOrCtrl+O", "abrir"), separador,
      orden("Guardar", "CmdOrCtrl+S", "guardar"), orden("Guardar como…", "CmdOrCtrl+Shift+S", "guardar-como"),
      ...(mac ? [] : [separador, { label: "Salir", role: "quit" } as MenuItemConstructorOptions]),
    ],
  },
  {
    label: "&Editar", submenu: [
      { role: "undo", label: "Deshacer", accelerator: "CmdOrCtrl+Z" }, { role: "redo", label: "Rehacer", accelerator: mac ? "Cmd+Shift+Z" : "Ctrl+Y" }, separador,
      { role: "cut", label: "Cortar", accelerator: "CmdOrCtrl+X" }, { role: "copy", label: "Copiar", accelerator: "CmdOrCtrl+C" },
      { role: "paste", label: "Pegar", accelerator: "CmdOrCtrl+V" }, { role: "selectAll", label: "Seleccionar todo", accelerator: "CmdOrCtrl+A" },
    ],
  },
  // La página ya atiende estas teclas: aquí solo se muestran.
  { label: "&Programa", submenu: [orden("Ejecutar", "CmdOrCtrl+Enter", "ejecutar", false), orden("Parar", "CmdOrCtrl+.", "parar", false), separador, orden("Dar formato", "Alt+Shift+F", "formato", false)] },
  {
    label: "&Ver", submenu: [
      { label: "Ñ Studio (en pruebas)", accelerator: "CmdOrCtrl+Shift+E", click: () => abrirEstudio(carpetaDeEstudio(), sinFoco, elSeparador()) }, separador,
      { role: "zoomIn", label: "Acercar", accelerator: "CmdOrCtrl+Plus" }, { role: "zoomOut", label: "Alejar", accelerator: "CmdOrCtrl+-" }, { role: "resetZoom", label: "Tamaño normal", accelerator: "CmdOrCtrl+0" }, separador,
      { role: "togglefullscreen", label: "Pantalla completa", accelerator: mac ? "Ctrl+Cmd+F" : "F11" }, { role: "toggleDevTools", label: "Herramientas de desarrollo", accelerator: mac ? "Alt+Cmd+I" : "Ctrl+Shift+I" },
    ],
  },
];

// Fuera de Mac la ventana no tiene marco del sistema: la página dibuja estos mismos menús (estudio/paginas/editor/marco.enie).
const entradas = () => (Menu.getApplicationMenu()?.items ?? []).map((m) => ({ etiqueta: m.label.replace("&", ""), items: m.submenu!.items }));
const TECLAS: [string, string][] = [["CmdOrCtrl", "Ctrl"], ["Shift", "Mayús"], ["Enter", "Intro"], ["Plus", "más"]];
const atajo = (a: unknown) => (typeof a === "string" ? TECLAS.reduce((s, [de, por]) => s.replace(de, por), a) : "");
ipcMain.handle("menus", (): MenuPropio[] => entradas().map(({ etiqueta, items }) => ({
  etiqueta, entradas: items.map((i) => ({ etiqueta: i.label, atajo: atajo(i.accelerator), separador: i.type === "separator" })),
})));
ipcMain.on("menu", (_, i: number, j: number) => entradas()[i]?.items[j]?.click(undefined, ventana, ventana?.webContents));
ipcMain.on("ventana", (_, accion: string) => {
  if (accion === "minimizar") ventana?.minimize();
  else if (accion === "cerrar") ventana?.close();
  else if (ventana?.isMaximized()) ventana.unmaximize();
  else ventana?.maximize();
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  const abrir = (ruta: string) => { if (ventana) ordenar("abrir-ruta", ruta); else { pendiente = ruta; if (app.isReady()) crearVentana(); } };
  app.on("second-instance", (_, args, carpeta) => {
    const r = programaEn(args, carpeta);
    if (r) abrir(r);
    // Puede quedar abierta solo la ventana de Ñ Studio.
    else if (!ventana) crearVentana();
    if (ventana?.isMinimized()) ventana.restore();
    if (!sinFoco) ventana?.focus();
  });
  app.on("open-file", (e, ruta) => { e.preventDefault(); abrir(ruta); });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => { Menu.setApplicationMenu(Menu.buildFromTemplate(menu)); crearVentana(); });
}
