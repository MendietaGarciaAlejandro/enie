import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { app, BrowserWindow, dialog, Menu, shell, utilityProcess, type MenuItemConstructorOptions } from "electron";

/** El proceso principal de las apps que crea «enie app». Lo que cambia de una a otra lo pone app.ts en `APP`. */
declare const APP: {
  titulo: string;
  /** La página usa archivos, bases de datos o librerías, así que necesita acceso al equipo. */
  node: boolean;
  /** Es un servidor, y la ventana enseña su página. */
  servidor: boolean;
  /** Siempre el mismo si está libre: lo que guarda una página va con su dirección. */
  puerto: number;
};

const mac = process.platform === "darwin";
let ventana: BrowserWindow | undefined;
// Para las pruebas: la ventana se ve, pero no le quita el teclado a quien esté usando el equipo.
const sinFoco = app.commandLine.hasSwitch("sin-foco");

const PERMISOS = ["midi", "midiSysex", "fullscreen", "clipboard-sanitized-write"];
/** Cambia cada vez, y solo la saben la ventana y el servidor: los demás programas del equipo no pueden usarlo. */
const clave = randomBytes(32).toString("base64url");
function crearVentana(cargar: (v: BrowserWindow) => Promise<void>) {
  const v = ventana = new BrowserWindow({
    show: !sinFoco, width: 1100, height: 760, minWidth: 360, minHeight: 360, title: APP.titulo, autoHideMenuBar: true, icon: join(__dirname, "icono.png"),
    webPreferences: {
      // Con acceso al equipo, la ventana solo carga archivos de la propia app y nunca va a otra página.
      nodeIntegration: APP.node, contextIsolation: !APP.node, sandbox: !APP.node, spellcheck: false, autoplayPolicy: "no-user-gesture-required", backgroundThrottling: false,
      additionalArguments: APP.node ? [`--enie-datos=${app.getPath("userData")}`] : [],
    },
  });
  if (sinFoco) v.showInactive();
  const fuera = (url: string) => { if (/^(https?|mailto):/.test(url)) void shell.openExternal(url); };
  v.webContents.setWindowOpenHandler(({ url }) => { fuera(url); return { action: "deny" }; });
  // Un enlace a otro sitio se abre en el navegador de siempre.
  v.webContents.on("will-navigate", (e) => { if (new URL(e.url).origin !== new URL(v.webContents.getURL()).origin || APP.node) { e.preventDefault(); fuera(e.url); } });
  v.webContents.session.setPermissionRequestHandler((_, permiso, responder) => responder(PERMISOS.includes(permiso)));
  v.webContents.session.setPermissionCheckHandler((_, permiso) => PERMISOS.includes(permiso));
  v.on("closed", () => { if (ventana === v) ventana = undefined; });
  void cargar(v);
}

const separador: MenuItemConstructorOptions = { type: "separator" };
const menu: MenuItemConstructorOptions[] = [
  ...(mac ? [{ role: "appMenu" } as MenuItemConstructorOptions] : []),
  { label: "&Editar", submenu: [
    { role: "undo", label: "Deshacer" }, { role: "redo", label: "Rehacer" }, separador,
    { role: "cut", label: "Cortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Pegar" }, { role: "selectAll", label: "Seleccionar todo" },
  ] },
  { label: "&Ver", submenu: [
    { role: "zoomIn", label: "Acercar", accelerator: "CmdOrCtrl+Plus" }, { role: "zoomOut", label: "Alejar" }, { role: "resetZoom", label: "Tamaño normal" }, separador,
    { role: "togglefullscreen", label: "Pantalla completa" },
  ] },
  ...(mac ? [{ role: "windowMenu" } as MenuItemConstructorOptions] : []),
];

/** Pone en marcha el servidor, y avisa de dónde atiende. Si no llega a hacerlo, se dice por qué. */
function ponerEnMarcha(): Promise<number> {
  return new Promise((bien) => {
    const p = utilityProcess.fork(join(__dirname, "programa.mjs"), [], { cwd: app.getPath("userData"), serviceName: APP.titulo, stdio: "pipe", env: { ...process.env, ENIE_APP_PUERTO: String(APP.puerto), ENIE_APP_CLAVE: clave } });
    let dicho = "";
    for (const s of [p.stdout, p.stderr]) s?.on("data", (d: Buffer) => { dicho = (dicho + d).slice(-2000); });
    p.on("message", ({ puerto }: { puerto: number }) => bien(puerto));
    p.on("exit", () => { if (!app.isReady() || cerrando) return; dialog.showErrorBox(`${APP.titulo} se ha parado`, dicho.trim() || "El programa ha terminado sin decir por qué."); app.quit(); });
    app.on("before-quit", () => { cerrando = true; p.kill(); });
  });
}
let cerrando = false;

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (ventana?.isMinimized()) ventana.restore(); ventana?.focus(); });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(async () => {
    Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
    const puerto = APP.servidor ? await ponerEnMarcha() : 0;
    crearVentana((v) => {
      if (APP.servidor) v.webContents.session.webRequest.onBeforeSendHeaders({ urls: [`http://localhost:${puerto}/*`] }, ({ requestHeaders }, seguir) => seguir({ requestHeaders: { ...requestHeaders, "x-enie-app": clave } }));
      return APP.servidor ? v.loadURL(`http://localhost:${puerto}/`) : v.loadFile(join(__dirname, "pagina", "index.html"));
    });
  });
}
