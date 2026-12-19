import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";

/**
 * Maneja la app de verdad, como lo haría una persona.
 * Con ENIE_APP se prueba una app ya empaquetada en vez de la de desarrollo.
 */

const raiz = resolve(import.meta.dirname, "..");
const empaquetada = process.env.ENIE_APP;
const [ejecutable, base] = empaquetada
  ? [resolve(empaquetada), [] as string[]]
  : [createRequire(import.meta.url)("electron") as string, [raiz]];
const carpeta = mkdtempSync(join(tmpdir(), "enie ñ-"));
const perfil = join(carpeta, "perfil");
const marcoPropio = process.platform !== "darwin";

const opciones = [
  `--user-data-dir=${perfil}`,
  // Sin tarjeta de sonido (ni ruido): el reloj del audio avanza igual.
  "--disable-audio-output",
  // Las máquinas de GitHub con Linux no permiten el aislamiento de Chromium.
  ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : []),
];

/** Todo lo que se abre, para no dejar nada en marcha si algo falla. */
const procesos: ChildProcess[] = [];
function lanzar(...args: string[]) {
  const p = spawn(ejecutable, args, { stdio: "ignore" });
  procesos.push(p);
  return { proceso: p, fin: new Promise<true>((r) => { p.on("exit", () => r(true)); p.on("error", () => r(true)); }) };
}

async function hasta<T>(f: () => T | Promise<T>, que: string, max = 20_000): Promise<NonNullable<T>> {
  let ultimo: unknown;
  for (const t = Date.now(); Date.now() - t < max;) {
    try { const v = await f(); if (v) return v; } catch (e) { ultimo = e; }
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`No ha llegado a pasar: ${que}`, { cause: ultimo });
}
async function puertosLibres(n: number): Promise<number[]> {
  const ss = await Promise.all(Array.from({ length: n }, () => new Promise<ReturnType<typeof createServer>>((r) => { const s = createServer().listen(0, "127.0.0.1", () => r(s)); })));
  const ps = ss.map((s) => (s.address() as AddressInfo).port);
  await Promise.all(ss.map((s) => new Promise((r) => s.close(r))));
  return ps;
}

/** Conexión con el protocolo de depuración de Chromium o de Node. */
async function conectar(puerto: number, tipo?: string) {
  const url = await hasta(async () => {
    const l = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json() as { type: string; url: string; webSocketDebuggerUrl: string }[];
    return l.find((x) => !tipo || (x.type === tipo && x.url.endsWith("index.html")))?.webSocketDebuggerUrl;
  }, `conectar con ${tipo ?? "el proceso principal"}`, 60_000);
  const ws = new WebSocket(url), esperas = new Map<number, { bien(d: any): void; mal(e: Error): void }>();
  let n = 0;
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); esperas.get(d.id)?.bien(d); esperas.delete(d.id); };
  ws.onclose = () => { for (const e of esperas.values()) e.mal(new Error("La app se ha cerrado")); esperas.clear(); };
  const enviar = (method: string, params: object = {}) => new Promise<any>((bien, mal) => {
    if (ws.readyState !== WebSocket.OPEN) return mal(new Error("La app se ha cerrado"));
    esperas.set(++n, { bien, mal });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return {
    enviar, cerrar: () => ws.close(),
    async ev(expression: string): Promise<any> {
      const { result: r } = await enviar("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
  };
}

const VENTANAS = `process.mainModule.require("electron").BrowserWindow.getAllWindows()`;
const $ = (id: string) => `document.getElementById("${id}")`;

async function abrir(...args: string[]) {
  const [p1, p2] = await puertosLibres(2);
  const { proceso, fin } = lanzar(`--remote-debugging-port=${p1}`, `--inspect=${p2}`, ...opciones, ...base, ...args);
  const [pagina, principal] = await Promise.all([conectar(p1, "page"), conectar(p2)]);
  // La página se comporta como si tuviera el foco, aunque haya otra ventana delante.
  await pagina.enviar("Emulation.setFocusEmulationEnabled", { enabled: true });
  const app = {
    fin, pagina, principal,
    // Con la señal normal, en Mac y Linux la app preguntaría si guardar en vez de cerrarse.
    matar: () => { proceso.kill("SIGKILL"); return fin; },
    texto: (): Promise<string> => pagina.ev(`${$("codigo")}.value`),
    salida: (): Promise<string> => pagina.ev(`${$("salida")}.innerText`),
    titulo: (): Promise<string> => pagina.ev(`${$("titulo")}.textContent`),
    bucles: (): Promise<number> => pagina.ev(`document.querySelectorAll("#bucles li:not(.nada)").length`),
    poner: (t: string) => pagina.ev(`{ const c = ${$("codigo")}; c.value = ${JSON.stringify(t)}; c.dispatchEvent(new Event("input")); }`),
    ejecutar: () => pagina.ev(`${$("salida")}.textContent = ""; ${$("tocar")}.click()`),
    parar: () => pagina.ev(`${$("parar")}.click()`),
    /** Elige una opción de los menús de la app. */
    menu: async (opcion: string) => assert.ok(await principal.ev(`(() => {
      const { Menu } = process.mainModule.require("electron");
      const i = Menu.getApplicationMenu().items.flatMap((m) => m.submenu?.items ?? []).find((i) => i.label === ${JSON.stringify(opcion)});
      i?.click(undefined, ${VENTANAS}[0], ${VENTANAS}[0].webContents);
      return !!i;
    })()`), `no hay menú ${opcion}`),
    /** Responde a los diálogos del sistema sin mostrarlos. */
    responder: (dialogo: string, respuesta: object) => principal.ev(`process.preguntas = 0; process.mainModule.require("electron").dialog.${dialogo} = async () => { process.preguntas++; return ${JSON.stringify(respuesta)}; }; 1`),
    preguntado: () => hasta(() => principal.ev("process.preguntas > 0"), "que la app pregunte"),
    cerrar: () => principal.ev(`setTimeout(() => ${VENTANAS}[0].close(), 0); 1`),
  };
  await hasta(() => pagina.ev(`document.readyState === "complete" && ${$("titulo")}.textContent.includes(".enie")`), "que cargue el editor");
  return app;
}
const archivo = (n: string, contenido: string | Uint8Array) => { const r = join(carpeta, n); writeFileSync(r, contenido); return r; };

let app: Awaited<ReturnType<typeof abrir>>;
after(() => {
  for (const p of procesos) p.kill("SIGKILL");
  rmSync(carpeta, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});
/** Cada paso continúa donde quedó el anterior; si uno falla, los demás no tendrían sentido. */
let roto = false;
const paso = (nombre: string, f: () => Promise<void>) => test(nombre, { timeout: 120_000 }, async (t) => {
  if (roto) return t.skip("ha fallado un paso anterior");
  roto = true;
  await f();
  roto = false;
});

const cancion = join(carpeta, "canción.enie"), copia = join(carpeta, "copia.enie");

paso("abre un programa que usa base de datos, archivos, módulos y Node", async () => {
  archivo("util.enie", `exportar función doble(x: Número) { devolver x * 2 }\nexportar función mala() { lanzar "ay" }\n`);
  archivo("canción.enie", [
    `usar "ñ/datos"`, `usar "ñ/archivos"`, `usar "./util"`, `usar "js:node:os" como os`,
    `constante bd = abrir("t.db")`, `bd.ejecutar("CREATE TABLE t (a TEXT)")`, `bd.ejecutar("INSERT INTO t VALUES ({"hola"})")`,
    `mostrar(bd.consultar("SELECT a FROM t")[0].a, doble(4), os.platform())`, `bd.cerrar()`, `escribir("sale.txt", "x")`, `mala()`, ``,
  ].join("\r\n"));
  app = await abrir(cancion);
  await hasta(async () => (await app.texto()).includes("ñ/datos"), "que abra el archivo");
  await app.ejecutar();
  const s = await hasta(async () => { const s = await app.salida(); return s.includes("línea") ? s : undefined; }, "que el programa termine");
  assert.match(s, new RegExp(`hola 8 ${process.platform}`));
  assert.match(s, /En util\.enie, línea 2: ay/);
  // Las rutas del programa se cuentan desde su carpeta.
  assert.ok(existsSync(join(carpeta, "sale.txt")) && existsSync(join(carpeta, "t.db")));
});

paso("toca música y la para", async () => {
  await app.poner(`usar "ñ/música"\nen_vivo "a" { nota(Do4)\n esperar(0.5)\n mostrar(pulso()) }`);
  await app.ejecutar();
  await hasta(async () => (await app.salida()).split("\n").length > 3, "que avance el compás");
  await hasta(async () => (await app.bucles()) === 1, "que aparezca en la lista");
  const luces = () => app.pagina.ev(`[...CSS.highlights.get("suena")].join("|")`);
  await hasta(async () => (await luces()) === "nota(Do4)", "que se ilumine lo que suena");
  await app.parar();
  await hasta(async () => (await app.bucles()) === 0, "que pare");
  await hasta(async () => (await luces()) === "", "que se apague la luz");
});

paso("guarda conservando los saltos de línea del archivo", async () => {
  await hasta(async () => (await app.titulo()).startsWith("● canción.enie"), "que marque los cambios");
  await app.menu("Guardar");
  await hasta(async () => (await app.titulo()).startsWith("canción.enie"), "que quite la marca");
  assert.ok(readFileSync(cancion, "utf8").includes(`música"\r\nen_vivo`));
});

if (marcoPropio) paso("los menús de cristal funcionan con ratón y teclado", async () => {
  const antes = await app.texto();
  const boton = (n: number) => `document.querySelectorAll(".menu > button")[${n}]`;
  const elegir = (n: number, opcion: string) => app.pagina.ev(`${$("codigo")}.focus(); ${boton(n)}.focus(); ${boton(n)}.click();
    [...document.querySelectorAll(".menu:nth-child(${n + 1}) [role=menuitem]")].find((b) => b.firstChild.data === ${JSON.stringify(opcion)}).click()`);
  await hasta(() => app.pagina.ev(`!!${boton(3)}`), "que aparezcan los menús");
  assert.deepEqual(await app.pagina.ev(`(() => {
    const tecla = (key) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    ${$("codigo")}.focus(); ${boton(0)}.focus(); ${boton(0)}.click();
    tecla("ArrowRight"); tecla("ArrowDown");
    const opcion = document.activeElement.firstChild.data;
    tecla("Escape");
    return [opcion, document.activeElement.id];
  })()`), ["Deshacer", "codigo"]);
  await elegir(1, "Seleccionar todo");
  await hasta(() => app.pagina.ev(`${$("codigo")}.selectionEnd - ${$("codigo")}.selectionStart === ${antes.length}`), "que seleccione todo");
  await app.pagina.enviar("Input.insertText", { text: "otra cosa" });
  await hasta(async () => (await app.texto()) === "otra cosa", "que escriba");
  await elegir(1, "Deshacer");
  await hasta(async () => (await app.texto()) === antes, "que deshaga");
});

if (process.platform === "win32") paso("los botones de la ventana funcionan", async () => {
  const pulsar = (b: string) => app.pagina.ev(`document.querySelector(".botones .${b}").click()`);
  await pulsar("maximizar");
  await hasta(() => app.principal.ev(`${VENTANAS}[0].isMaximized()`), "que maximice");
  await hasta(() => app.pagina.ev(`document.querySelector(".maximizar").title === "Restaurar"`), "que el botón cambie");
  await pulsar("maximizar");
  await hasta(() => app.principal.ev(`!${VENTANAS}[0].isMaximized()`), "que restaure");
  await pulsar("minimizar");
  await hasta(() => app.principal.ev(`${VENTANAS}[0].isMinimized()`), "que minimice");
  await app.principal.ev(`${VENTANAS}[0].restore()`);
});

paso("da formato al código y se puede deshacer", async () => {
  await app.poner("si verdadero{\nmostrar( 1 )\n}");
  await app.menu("Dar formato");
  await hasta(async () => (await app.texto()) === "si verdadero {\n    mostrar(1)\n}\n", "que ordene el código");
  // En Mac, ese menú lo atiende el sistema y necesita la ventana delante.
  await app.principal.ev(`${VENTANAS}[0].webContents.undo()`);
  await hasta(async () => (await app.texto()) === "si verdadero{\nmostrar( 1 )\n}", "que lo deshaga");
});

paso("pregunta antes de cerrar con cambios, y cancelar no cierra", async () => {
  await app.poner("mostrar(1) // sin guardar");
  await app.responder("showMessageBox", { response: 2 });
  await app.cerrar();
  await app.preguntado();
  // La respuesta ya ha vuelto a la página cuando contesta a esto.
  await app.pagina.ev("new Promise((r) => setTimeout(r, 0))");
  assert.equal(await app.principal.ev(`${VENTANAS}.length`), 1);
});

paso("recupera lo no guardado tras un cierre brusco", async () => {
  const sesion = join(perfil, "sesion.json");
  await hasta(() => existsSync(sesion) && JSON.parse(readFileSync(sesion, "utf8")).texto?.includes("sin guardar"), "que grabe la sesión");
  await app.matar();
  app = await abrir();
  await hasta(async () => (await app.texto()).includes("sin guardar"), "que recupere el texto");
  assert.match(await app.titulo(), /^● canción\.enie/);
});

paso("guardar como, nuevo y abrir", async () => {
  await app.responder("showSaveDialog", { canceled: false, filePath: copia });
  await app.menu("Guardar como…");
  await hasta(async () => (await app.titulo()).startsWith("copia.enie"), "que guarde la copia");
  assert.equal(readFileSync(copia, "utf8"), "mostrar(1) // sin guardar");

  await app.poner("descartado");
  await app.responder("showMessageBox", { response: 1 });
  await app.menu("Nuevo");
  await hasta(async () => (await app.texto()) === "", "que empiece de cero");
  assert.ok(!readFileSync(copia, "utf8").includes("descartado"));

  await app.responder("showOpenDialog", { filePaths: [archivo("latin.enie", new Uint8Array([0x22, 0xf1, 0x22]))] });
  await app.menu("Abrir…");
  await hasta(async () => (await app.salida()).includes("UTF-8"), "que avise de un archivo que estropearía");
  await app.responder("showOpenDialog", { filePaths: [cancion] });
  await app.menu("Abrir…");
  await hasta(async () => (await app.texto()).includes("en_vivo"), "que abra la canción");
});

paso("abrir otro .enie usa la ventana que ya hay", async () => {
  const { fin } = lanzar(...opciones, ...base, copia);
  await hasta(async () => (await app.titulo()).startsWith("copia.enie"), "que se abra en la primera ventana");
  await fin;
  assert.equal(await app.principal.ev(`${VENTANAS}.length`), 1);
});

paso("al cerrar, guarda si se le pide", async () => {
  await app.poner("mostrar(2)");
  await app.responder("showMessageBox", { response: 0 });
  await app.cerrar();
  await hasta(() => readFileSync(copia, "utf8") === "mostrar(2)", "que guarde");
  // Node no termina mientras haya un depurador conectado.
  app.principal.cerrar();
  app.pagina.cerrar();
  assert.ok(await Promise.race([app.fin, new Promise((r) => setTimeout(r, 15_000, false).unref())]), "la app no se ha cerrado");
});
mkdirSync(perfil, { recursive: true });
