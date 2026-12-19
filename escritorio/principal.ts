import { resolve } from "node:path";
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type MenuItemConstructorOptions } from "electron";

/** Proceso principal: la ventana, los menús y los diálogos. Los programas de Ñ corren en pantalla.ts. */

let ventana: BrowserWindow | undefined;
/** Hay cambios sin guardar en un archivo. */
let sucio = false;
const FILTROS = [{ name: "Programas de Ñ", extensions: ["enie"] }];
const programaEn = (args: string[], carpeta: string) => {
  const a = args.slice(1).find((x) => x.toLowerCase().endsWith(".enie"));
  return a && resolve(carpeta, a);
};
let pendiente = programaEn(process.argv, process.cwd());

const ordenar = (orden: string, dato?: string) => ventana?.webContents.send("orden", orden, dato);

function crearVentana() {
  sucio = false;
  const v = ventana = new BrowserWindow({
    width: 1200, height: 800, minWidth: 420, minHeight: 420, backgroundColor: "#14252b", title: "Ñ en vivo",
    icon: resolve(__dirname, "icono.png"),
    webPreferences: {
      // Como cualquier entorno de programación, ejecuta los programas del usuario con sus permisos.
      // Por eso la ventana solo carga archivos de la propia app y nunca navega a otra página.
      nodeIntegration: true, contextIsolation: false, sandbox: false,
      backgroundThrottling: false, autoplayPolicy: "no-user-gesture-required", spellcheck: false,
    },
  });
  v.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  v.webContents.on("will-navigate", (e) => e.preventDefault());
  v.webContents.session.setPermissionRequestHandler((_, __, responder) => responder(false));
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
ipcMain.on("estado", (_, nombre: string, cambios: boolean, enArchivo: boolean) => {
  sucio = cambios && enArchivo;
  ventana?.setTitle(`${cambios ? "● " : ""}${nombre} · Ñ en vivo`);
  ventana?.setDocumentEdited(cambios);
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
ipcMain.handle("preguntar-guardar", async (_, nombre: string) => {
  const { response } = await dialog.showMessageBox(ventana!, {
    type: "question", message: `¿Guardar los cambios de «${nombre}»?`, detail: "Si no los guardas, se perderán.",
    buttons: ["Guardar", "No guardar", "Cancelar"], defaultId: 0, cancelId: 2, noLink: true,
  });
  return ["guardar", "descartar", "cancelar"][response];
});

const orden = (label: string, accelerator: string, que: string, registerAccelerator = true): MenuItemConstructorOptions =>
  ({ label, accelerator, registerAccelerator, click: () => ordenar(que) });
const mac = process.platform === "darwin";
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
      { role: "undo", label: "Deshacer" }, { role: "redo", label: "Rehacer" }, separador,
      { role: "cut", label: "Cortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Pegar" }, { role: "selectAll", label: "Seleccionar todo" },
    ],
  },
  // La página ya atiende estas dos teclas: aquí solo se muestran.
  { label: "&Programa", submenu: [orden("Ejecutar", "CmdOrCtrl+Enter", "ejecutar", false), orden("Parar", "CmdOrCtrl+.", "parar", false)] },
  {
    label: "&Ver", submenu: [
      { role: "zoomIn", label: "Acercar", accelerator: "CmdOrCtrl+Plus" }, { role: "zoomOut", label: "Alejar" }, { role: "resetZoom", label: "Tamaño normal" }, separador,
      { role: "togglefullscreen", label: "Pantalla completa" }, { role: "toggleDevTools", label: "Herramientas de desarrollo" },
    ],
  },
];

if (!app.requestSingleInstanceLock()) app.quit();
else {
  const abrir = (ruta: string) => { if (ventana) ordenar("abrir-ruta", ruta); else { pendiente = ruta; if (app.isReady()) crearVentana(); } };
  app.on("second-instance", (_, args, carpeta) => {
    const r = programaEn(args, carpeta);
    if (r) abrir(r);
    if (ventana?.isMinimized()) ventana.restore();
    ventana?.focus();
  });
  app.on("open-file", (e, ruta) => { e.preventDefault(); abrir(ruta); });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => { Menu.setApplicationMenu(Menu.buildFromTemplate(menu)); crearVentana(); });
}
