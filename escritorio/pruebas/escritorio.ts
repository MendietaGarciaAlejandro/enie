import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createSocket } from "node:dgram";
import { createHash } from "node:crypto";
import { createServer as servidorWeb } from "node:http";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { fabricarBanco } from "@enie/musica/pruebas/banco.ts";
import { cancionDePrueba, enWav } from "@enie/estudio/pruebas/cancion-de-prueba.ts";
import { modeloDePrueba } from "./modelo-de-prueba.ts";

/**
 * Maneja la app de verdad, como lo haría una persona.
 * Con ENIE_APP se prueba una app ya empaquetada en vez de la de desarrollo.
 */

const raiz = resolve(import.meta.dirname, "../..");
const empaquetada = process.env.ENIE_APP;
const [ejecutable, base] = empaquetada
  ? [resolve(empaquetada), [] as string[]]
  : [createRequire(import.meta.url)("electron") as string, [raiz]];
const carpeta = mkdtempSync(join(tmpdir(), "enie ñ-"));
const perfil = join(carpeta, "perfil");
const marcoPropio = process.platform !== "darwin";

const carpetaDeEstudio = join(carpeta, "mi estudio ñ");
// El modelo que separa los instrumentos, de mentira y servido desde aquí. La primera vez llega estropeado.
const modelo = modeloDePrueba();
let descargas = 0;
const publicado = servidorWeb((_, r) => { r.end(descargas++ ? modelo : Buffer.alloc(modelo.length)); }).listen(0, "127.0.0.1");
await new Promise((r) => publicado.once("listening", r));
after(() => { publicado.close(); });
const opciones = [
  `--separador=http://127.0.0.1:${(publicado.address() as AddressInfo).port}/m.onnx,${modelo.length},${createHash("sha256").update(modelo).digest("hex")}`,
  // La de verdad es de quien usa el equipo.
  `--carpeta-estudio=${carpetaDeEstudio}`,
  `--user-data-dir=${perfil}`, "--sin-foco",
  // Sin tarjeta de sonido (ni ruido): el reloj del audio avanza igual.
  "--disable-audio-output",
  // Un micrófono simulado, porque en las máquinas de GitHub no hay ninguno. El permiso se sigue pidiendo igual.
  "--use-fake-device-for-media-stream",
  // Las máquinas de GitHub con Linux no permiten el aislamiento de Chromium.
  ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : []),
];

/** Todo lo que se abre, para no dejar nada en marcha si algo falla. */
const procesos: ChildProcess[] = [];
function lanzar(...args: string[]) {
  const p = spawn(ejecutable, args, { stdio: ["ignore", "ignore", "pipe"] });
  procesos.push(p);
  let dicho = "", muerta = "";
  p.stderr!.on("data", (d) => { dicho = (dicho + d).slice(-4000); });
  return {
    proceso: p,
    fin: new Promise<true>((r) => {
      p.on("exit", (codigo, senal) => { muerta = `se ha cerrado (${senal ?? codigo})`; r(true); });
      p.on("error", (e) => { muerta = `no se puede ejecutar (${e.message})`; r(true); });
    }),
    /** Vacío mientras sigue en marcha. */
    muerta: () => muerta, dicho: () => dicho.trim() || "(nada)",
  };
}

async function hasta<T>(f: () => T | Promise<T>, que: string, max = 20_000, rendirse = () => false): Promise<NonNullable<T>> {
  let ultimo: unknown;
  for (const t = Date.now(); Date.now() - t < max && !rendirse();) {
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

/** Uno libre en TCP puede estar ocupado en UDP, que es lo que usa OSC. */
async function puertoUdpLibre(): Promise<number> {
  const s = createSocket("udp4");
  await new Promise<void>((r) => s.bind(0, "127.0.0.1", r));
  const { port } = s.address();
  await new Promise<void>((r) => s.close(r));
  return port;
}

/** Conexión con el protocolo de depuración de Chromium o de Node. */
async function conectar(puerto: number, tipo?: string, rendirse?: () => boolean, cual = "construido/index.html") {
  const url = await hasta(async () => {
    const l = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json() as { type: string; url: string; webSocketDebuggerUrl: string }[];
    return l.find((x) => !tipo || (x.type === tipo && x.url.endsWith(cual)))?.webSocketDebuggerUrl;
  }, `conectar con ${tipo ?? "el proceso principal"}`, 60_000, rendirse);
  const ws = new WebSocket(url), esperas = new Map<number, { bien(d: any): void; mal(e: Error): void }>();
  let n = 0, parada = "";
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Debugger.paused") parada = d.params.callFrames.slice(0, 8).map((f: any) => `${f.functionName || "(sin nombre)"}:${f.location.columnNumber}`).join(" < "); esperas.get(d.id)?.bien(d); esperas.delete(d.id); };
  ws.onclose = () => { for (const e of esperas.values()) e.mal(new Error("La app se ha cerrado")); esperas.clear(); };
  const enviar = (method: string, params: object = {}) => new Promise<any>((bien, mal) => {
    if (ws.readyState !== WebSocket.OPEN) return mal(new Error("La app se ha cerrado"));
    esperas.set(++n, { bien, mal });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  return {
    enviar, cerrar: () => ws.close(),
    /** Qué está ejecutando. Si no se puede parar, es que espera al sistema, fuera de JavaScript. */
    async donde(): Promise<string> {
      enviar("Debugger.enable").catch(() => {}); enviar("Debugger.pause").catch(() => {});
      for (let i = 0; i < 40 && !parada; i++) await new Promise((r) => setTimeout(r, 50));
      enviar("Debugger.resume").catch(() => {});
      return parada || "fuera de JavaScript";
    },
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
  const { proceso, fin, muerta, dicho } = lanzar(`--remote-debugging-port=${p1}`, `--inspect=${p2}`, ...opciones, ...base, ...args);
  const rendirse = () => !!muerta();
  const [pagina, principal] = await Promise.all([conectar(p1, "page", rendirse), conectar(p2, undefined, rendirse)]).catch((e) => {
    throw new Error(`La app no se abre: ${muerta() || "sigue en marcha, pero no contesta"}. Ha dicho:\n${dicho()}`, { cause: e });
  });
  // La página se comporta como si tuviera el foco, aunque haya otra ventana delante.
  await pagina.enviar("Emulation.setFocusEmulationEnabled", { enabled: true });
  const app = {
    fin, pagina, principal, puerto: p1,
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
const paso = (nombre: string, f: () => Promise<void>, timeout = 120_000) => test(nombre, { timeout }, async (t) => {
  if (roto) return t.skip("ha fallado un paso anterior");
  roto = true;
  try { await f(); } catch (e) {
    // En GitHub no se puede mirar la ventana: lo que decía ayuda a saber qué ha pasado.
    const salida = await Promise.race([app?.salida().catch(String), new Promise((r) => setTimeout(r, 5000))]) ?? `(la página no contesta: ${await app?.pagina.donde()})`;
    t.diagnostic(`En la salida de la app: ${salida || "(nada)"}`);
    throw e;
  }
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

paso("lleva dentro las librerías de PostgreSQL y MySQL", async () => {
  const antes = await app.texto(), [puerto] = await puertosLibres(1);
  await app.poner(`usar "ñ/datos"\npara s en ["postgres", "mysql"] {\n  intentar { abrir("{s}://ana:secreta@127.0.0.1:${puerto}/t") } capturar e { mostrar(s, e.mensaje) }\n}\nmostrar("fin")`);
  await app.ejecutar();
  const s = await hasta(async () => { const s = await app.salida(); return s.includes("fin") ? s : undefined; }, "que termine");
  for (const x of ["postgres", "mysql"]) assert.ok(s.includes(`${x} No se puede conectar con la base de datos de 127.0.0.1:${puerto}`), s);
  await app.poner(antes);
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

paso("graba lo que suena en un WAV", async () => {
  const destino = join(carpeta, "grabación.wav"), pulsado = () => app.pagina.ev(`${$("grabar")}.getAttribute("aria-pressed")`);
  await app.responder("showSaveDialog", { canceled: false, filePath: destino });
  // Lo que sonaba antes tarda 40 ms en apagarse, y no tiene que entrar en la grabación.
  await app.pagina.ev(`window.fallos = []; addEventListener("error", (e) => fallos.push(e.message)); new Promise((r) => setTimeout(r, 250))`);
  await app.pagina.ev(`${$("grabar")}.click()`);
  await hasta(async () => (await pulsado()) === "true", "que empiece a grabar");
  await app.ejecutar();
  // Si la ventana se para un momento, el contador puede saltarse un segundo: no vale esperar a uno exacto.
  let marca = "";
  const segundosVistos = () => { const [m, s] = marca.split(":").map(Number); return m * 60 + s; };
  await hasta(async () => { marca = await app.pagina.ev(`${$("tiempo")}.textContent`); return segundosVistos() >= 2; }, "que pasen dos segundos")
    .catch((e) => { throw new Error(`${e.message}. El contador marca «${marca}»`); });
  await app.pagina.ev(`${$("grabar")}.click()`);
  await hasta(async () => (await app.salida()).includes("Grabación guardada"), "que la guarde");
  await app.parar();
  assert.equal(await pulsado(), "false");
  assert.deepEqual(await app.pagina.ev("fallos"), []);
  const b = readFileSync(destino), muestras = new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length));
  assert.equal(b.toString("latin1", 0, 4) + b.toString("latin1", 8, 12), "RIFFWAVE");
  assert.equal(b.readUInt32LE(40), b.length - 44);
  const segundos = muestras.length / 2 / b.readUInt32LE(24);
  assert.ok(segundos > 1.9 && segundos < segundosVistos() + 4, `dura ${segundos}, y el contador marcaba ${marca}`);
  // Suena desde el principio, sin el silencio de antes, y no está callado.
  assert.ok(muestras.subarray(0, 4000).some((v) => Math.abs(v) > 500));
});

paso("toca y recibe MIDI", async () => {
  // Puede que no haya MIDI, pero no porque la app lo prohíba.
  assert.notEqual(await app.pagina.ev(`navigator.requestMIDIAccess().then(() => "bien", (e) => e.name)`), "NotAllowedError");
  // Aparatos de mentira: en las máquinas de GitHub no hay ninguno.
  await app.pagina.ev(`window.mandado = []; window.tecla = { name: "Teclado" }; navigator.requestMIDIAccess = async () => ({
    inputs: new Map([["a", tecla]]), outputs: new Map([["b", { name: "Sinte", send: (d, t) => mandado.push([...d, t - performance.now()]) }]]) }); 1`);
  const antes = await app.texto();
  await app.poner(`usar "ñ/midi"\nmostrar(salidas_midi(), entradas_midi())\nmidi(Do4, 1, 1)\nteclado { tono, _ => nota(tono) }`);
  await app.ejecutar();
  await hasta(async () => (await app.salida()).includes("[\"Sinte\"] [\"Teclado\"]"), "que vea los aparatos");
  const [[estado, tono, fuerza, espera]] = await hasta(() => app.pagina.ev("mandado.length > 1 && mandado"), "que mande la nota");
  assert.deepEqual([estado, tono, fuerza], [0x90, 60, 127]);
  assert.ok(espera >= 0 && espera < 1000, `se manda para dentro de ${espera} ms`);
  await app.pagina.ev(`tecla.onmidimessage({ data: new Uint8Array([0x90, 64, 100]) })`);
  await hasta(() => app.pagina.ev(`[...CSS.highlights.get("suena")].join() === "nota(tono)"`), "que suene la tecla");
  await app.pagina.ev(`tecla.onmidimessage({ data: new Uint8Array([0x80, 64, 0]) })`);
  await app.parar();
  await app.poner(antes);
});

paso("carga un SoundFont, lo toca y lo recuerda", async () => {
  const antes = await app.texto(), lista = () => app.pagina.ev(`${$("sonidos")}.innerText`);
  await app.pagina.ev(`{
    const d = new DataTransfer(), bytes = Uint8Array.from(atob("${Buffer.from(fabricarBanco()).toString("base64")}"), (c) => c.charCodeAt(0));
    d.items.add(new File([bytes], "Mi Banco.sf2"));
    dispatchEvent(new DragEvent("drop", { dataTransfer: d, cancelable: true }));
  }`);
  await hasta(async () => (await app.salida()).includes("Banco nuevo, con 4 instrumentos"), "que lo lea");
  assert.match(await lista(), /mi_banco: 4 instrumentos/);
  const suena = async () => {
    await app.poner('usar "ñ/música"\nnota(Do4, 8, sinte: "cuerda_facil")');
    await app.ejecutar();
    await hasta(() => app.pagina.ev(`[...CSS.highlights.get("suena")].join().includes("cuerda_facil")`), "que suene");
    assert.equal(await app.salida(), "");
    await app.parar();
  };
  await suena();
  // Al volver a abrir la página sigue estando, porque se ha guardado.
  await app.poner(antes);
  await app.principal.ev(`${VENTANAS}[0].webContents.reload(); 1`);
  await hasta(async () => (await lista()).includes("mi_banco: 4 instrumentos"), "que lo recuerde");
  await hasta(async () => (await app.titulo()).includes(".enie"), "que vuelva a cargar");
  await suena();
  await app.pagina.ev(`document.querySelector('[aria-label="Quitar mi_banco"]').click()`);
  await hasta(async () => (await lista()).includes("Arrastra aquí"), "que lo quite");
  await app.poner(antes);
});

paso("habla consigo misma por OSC", async () => {
  const antes = await app.texto(), puerto = await puertoUdpLibre();
  await app.poner(`usar "ñ/osc"\nescuchar_osc(${puerto}) { ruta, valores => mostrar(ruta, valores) }\nen_vivo "a" { osc("/hola", [1, 0.7], puerto: ${puerto})\n esperar(0.5) }`);
  await app.ejecutar();
  // Abrir un puerto puede tardar mucho en las máquinas de GitHub con Windows, pero la ventana no se para por eso.
  let peor = 0;
  await hasta(async () => {
    const t = Date.now(), s = await app.salida();
    peor = Math.max(peor, Date.now() - t);
    return s.includes("/hola [1, 0.7]");
  }, "que llegue el mensaje", 100_000);
  assert.ok(peor < 5000, `la ventana ha estado parada ${peor} ms`);
  // Al parar, el puerto queda libre; y si lo tiene otro, se explica.
  await app.parar();
  const otro = await hasta(() => new Promise<ReturnType<typeof createSocket> | undefined>((r) => {
    const s = createSocket("udp4");
    s.on("error", () => { s.close(); r(undefined); });
    s.bind(puerto, "127.0.0.1", () => r(s));
  }), "que el puerto quede libre", 60_000);
  try {
    await app.ejecutar();
    await hasta(async () => (await app.salida()).includes(`Otro programa ya está usando el puerto ${puerto}`), "que diga que está ocupado", 60_000);
  } finally { otro.close(); }
  await app.parar();
  await app.poner(antes);
}, 240_000);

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
    [...document.querySelectorAll(".menu:nth-child(${n + 1}) [role=menuitem]")].find((b) => b.firstChild.textContent === ${JSON.stringify(opcion)}).click()`);
  await hasta(() => app.pagina.ev(`!!${boton(3)}`), "que aparezcan los menús");
  assert.deepEqual(await app.pagina.ev(`(async () => {
    const luego = () => new Promise((r) => setTimeout(r, 0)), tecla = (key) => { document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return luego(); };
    ${$("codigo")}.focus(); ${boton(0)}.focus(); ${boton(0)}.click(); await luego();
    await tecla("ArrowRight"); await tecla("ArrowDown");
    const opcion = document.activeElement.firstChild.textContent;
    await tecla("Escape");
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

const boton = (t: string) => `[...document.querySelectorAll("button")].find((b) => b.textContent === ${JSON.stringify(t)})`;
const cuantas = () => app.principal.ev(`${VENTANAS}.length`);
async function abrirEstudio() {
  await app.menu("Ñ Studio (en pruebas)");
  const p = await conectar(app.puerto, "page", undefined, "estudio/index.html");
  await p.enviar("Emulation.setFocusEmulationEnabled", { enabled: true });
  await hasta(() => p.ev(`document.querySelectorAll(".bloque").length > 0`), "que se vea la canción");
  return p;
}
async function cerrarEstudio(p: Awaited<ReturnType<typeof abrirEstudio>>) {
  await app.principal.ev(`${VENTANAS}.find((v) => v.webContents.getURL().includes("estudio/")).close()`);
  await hasta(async () => (await cuantas()) === 1, "que se cierre");
  p.cerrar();
}

paso("Ñ Studio se abre en su ventana y guarda en su carpeta", async () => {
  const en = (...r: string[]) => join(carpetaDeEstudio, ...r), leer = (...r: string[]) => (existsSync(en(...r)) ? readFileSync(en(...r), "utf8") : "");
  let p = await abrirEstudio();
  await hasta(() => leer("canciones", "Mi primera canción.enie").includes("canción(["), "que guarde la primera");
  // Como en la web, lo que se abre aquí no puede llegar al equipo: solo a su carpeta.
  assert.deepEqual(await p.ev("[typeof require, typeof process, typeof module]"), ["undefined", "undefined", "undefined"]);
  // El micrófono es solo para esta ventana. En Mac lo pregunta el sistema, y en una prueba no hay quien conteste.
  if (process.platform !== "darwin") {
    const micro = (v: { ev(e: string): Promise<any> }) => v.ev(`navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => { s.getTracks().forEach((t) => t.stop()); return "bien"; }, (e) => e.name)`);
    assert.equal(await micro(app.pagina), "NotAllowedError");
    assert.equal(await micro(p), "bien");
  }
  // Para mandar una pista a otro programa. El Linux de GitHub no tiene MIDI: allí se da el permiso, pero no hay a qué conectarse.
  const midi = await p.ev(`navigator.requestMIDIAccess().then(() => "bien", (e) => e.name)`);
  assert.ok(midi === "bien" || (process.platform === "linux" && midi === "InvalidStateError"), midi);
  await p.ev(`EnieEstudio.guardar("bloques", "../fuera", "x")`);
  await hasta(() => p.ev(`document.querySelector(".dice").textContent.includes("no vale como nombre")`), "que lo impida");
  assert.ok(!existsSync(en("fuera.enie")));

  // Lo que se cambia va al archivo, con un nombre que valga.
  await p.ev(`{ document.querySelector(".cuál").click(); 1 }`);
  await hasta(() => p.ev(`!!document.querySelector(".desplegado input")`), "el menú");
  assert.ok((await p.ev(`document.querySelector(".desplegado").textContent`)).includes(carpetaDeEstudio));
  await p.ev(`{ const c = document.querySelector(".desplegado input"); c.value = "Tema 1/2"; c.dispatchEvent(new Event("input", { bubbles: true })); c.dispatchEvent(new Event("change", { bubbles: true })); }`);
  await hasta(() => leer("canciones", "Tema 1 2.enie") && !leer("canciones", "Mi primera canción.enie"), "que cambie el nombre del archivo");
  await p.ev(`${boton("+ Ritmo")}.click()`);
  await hasta(() => leer("canciones", "Tema 1 2.enie").includes("bloque(ritmo_2"), "que guarde el cambio");
  // Lo que cambia otro programa se ve aquí, y se puede deshacer.
  const era = leer("canciones", "Tema 1 2.enie");
  writeFileSync(en("canciones", "Tema 1 2.enie"), era.replace("tempo(112)", "tempo(97)"));
  await hasta(async () => (await p.ev(`${$("codigo")}.value`)).includes("tempo(97)"), "que lea el cambio de fuera");
  await p.ev(`${boton("Deshacer")}.click()`);
  await hasta(() => leer("canciones", "Tema 1 2.enie") === era, "que lo deshaga también en el archivo");

  await p.ev(`${boton("Guardar")}.click()`);
  await hasta(() => leer("bloques", "ritmo.enie").includes("función ritmo()"), "que guarde el bloque");
  writeFileSync(en("bloques", "de_fuera.enie"), "función de_fuera() { esperar(1) }\n");
  await hasta(() => p.ev(`document.querySelector("aside").textContent.includes("de fuera")`), "que aparezca el de fuera");
  await p.ev(`${boton("Tocar")}.click()`);
  await hasta(() => p.ev(`!!${boton("Volver a tocar")}`), "que suene");

  // Separar los instrumentos antes de convertir un audio: primero hay que descargar con qué, y solo vale el archivo exacto.
  const dice = `document.querySelector(".dice").textContent`;
  await p.ev(`${boton("Parar")}.click(); ${boton("Desde un audio")}.click()`);
  await hasta(() => p.ev(`!!${boton("Descargar el separador")}`), "que ofrezca descargarlo");
  await p.ev(`${boton("Descargar el separador")}.click()`);
  await hasta(() => p.ev(`${dice}.includes("no es el archivo que se esperaba")`), "que rechace el estropeado");
  assert.ok(!existsSync(join(perfil, "modelos", "htdemucs.onnx")) && !existsSync(join(perfil, "modelos", "htdemucs.onnx.tmp")));
  await p.ev(`${boton("Descargar el separador")}.click()`);
  await hasta(() => p.ev(`!!document.querySelector(".desplegado input[type=checkbox]")?.checked`), "que quede listo y elegido");
  assert.equal(descargas, 2);
  await p.ev(`{ const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob("${enWav(cancionDePrueba()).toString("base64")}"), (c) => c.charCodeAt(0))], "Mi maqueta.wav")); dispatchEvent(new DragEvent("drop", { dataTransfer: d, cancelable: true })); }`);
  await hasta(async () => { const d = await p.ev(dice) as string; if (/separa|cortado/.test(d)) throw new Error(d); return leer("canciones", "Mi maqueta.enie").includes("tempo(120)"); }, "que la separe y la convierta", 60_000);
  assert.match(leer("canciones", "Mi maqueta.enie"), /pista\("Bajo"/);
  await p.ev(`{ document.querySelector(".cuál").click(); 1 }`);
  await hasta(() => p.ev(`!!${boton("Tema 1 2")}`), "el menú");
  await p.ev(`${boton("Tema 1 2")}.click()`);

  // Al abrirla otra vez sigue en la misma canción. Pedirla dos veces no abre dos.
  await cerrarEstudio(p);
  p = await abrirEstudio();
  assert.ok((await p.ev(`document.querySelector(".cuál").textContent`)).startsWith("Tema 1 2"));
  await app.menu("Ñ Studio (en pruebas)");
  assert.equal(await cuantas(), 2);
  await cerrarEstudio(p);
});

paso("una canción de otra persona no puede leer el equipo ni borrar las demás", async () => {
  const llega: string[] = [], casa = servidorWeb((p, r) => {
    p.on("data", (d) => llega.push(String(d))).on("end", () => r.writeHead(200, p.url === "/sin-permiso" ? {} : { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }).end("hola"));
  }).listen(0, "127.0.0.1");
  await new Promise((r) => casa.once("listening", r));
  const fuera = `http://127.0.0.1:${(casa.address() as AddressInfo).port}`, privado = pathToFileURL(archivo("privado.txt", "SECRETO")).href, canciones = join(carpetaDeEstudio, "canciones");
  const ponerla = (nombre: string, usa: string, hace: string) => writeFileSync(join(canciones, `${nombre}.enie`), `usar "ñ/estudio"\n${usa}\n\nfunción bajo() {\n    nota(Do3)\n    esperar(4)\n}\ncanción([pista("Bajo", [bloque(bajo, compás: 1, dura: 1)])])\n${hace}\n`);
  ponerla("Lee un archivo", 'usar "ñ/red"', `pedir("${fuera}", "POST", pedir("${privado}"))`);
  ponerla("Con JavaScript", 'usar "js" como js', 'js.EnieEstudio.borrar("canciones", "Con mi golpe")');
  // Los sonidos añadidos en el editor también valen aquí, aunque cada ventana guarde lo suyo.
  ponerla("Con mi golpe", "", 'tocar("mi_golpe")\ntocar("no_está")');
  await app.pagina.ev(`new Promise((bien, mal) => {
    const r = indexedDB.open("enie", 1);
    r.onerror = mal;
    r.onsuccess = () => {
      const t = r.result.transaction("sonidos", "readwrite");
      t.objectStore("sonidos").put(Uint8Array.from(atob("${enWav(new Float32Array(4410).fill(0.1)).toString("base64")}"), (c) => c.charCodeAt(0)).buffer, "mi_golpe");
      t.oncomplete = () => { r.result.close(); bien(1); };
    };
  })`);

  const p = await abrirEstudio(), tocar = async (nombre: string): Promise<string> => {
    await p.ev(`{ document.querySelector(".cuál").click(); 1 }`);
    await hasta(() => p.ev(`!!${boton(nombre)}`), `que salga «${nombre}»`);
    await p.ev(`${boton(nombre)}.click()`);
    await hasta(() => p.ev(`document.querySelector(".cuál").textContent.startsWith(${JSON.stringify(nombre)})`), "que la abra");
    await p.ev(`(${boton("Tocar")} ?? ${boton("Volver a tocar")}).click()`);
    return hasta(() => p.ev(`[...document.querySelectorAll(".dice .fallo")].map((f) => f.textContent).join(" ")`), `que «${nombre}» diga lo que le pasa`);
  };
  try {
    assert.match(await tocar("Lee un archivo"), /No se puede conectar con file:/);
    assert.match(await tocar("Con JavaScript"), /Línea 2: Este programa usa JavaScript, y aquí no se puede/);
    assert.match(await tocar("Con mi golpe"), /No existe el sonido «no_esta»\. Hay: mi_golpe,/);
    assert.ok(existsSync(join(canciones, "Con mi golpe.enie")));
    // Ni la propia página, por si alguna vez se colara algo en ella.
    assert.deepEqual(await p.ev(`Promise.all([
      fetch("${privado}"), fetch("${fuera}/sin-permiso"), new Promise((b, m) => { const x = new XMLHttpRequest(); x.onload = b; x.onerror = m; x.open("GET", "${privado}"); x.send(); }),
    ].map((x) => x.then(() => "sí", () => "no")))`), ["no", "no", "no"]);
    assert.deepEqual(llega, []);
  } finally { casa.close(); }
  await app.pagina.ev(`new Promise((bien) => { const r = indexedDB.open("enie", 1); r.onsuccess = () => { const t = r.result.transaction("sonidos", "readwrite"); t.objectStore("sonidos").delete("mi_golpe"); t.oncomplete = () => { r.result.close(); bien(1); }; }; })`);
  await cerrarEstudio(p);
});

paso("da formato al código y se puede deshacer", async () => {
  await app.poner("si verdadero{\nmostrar( 1 )\n}");
  await app.menu("Dar formato");
  await hasta(async () => (await app.texto()) === "si verdadero {\n    mostrar(1)\n}\n", "que ordene el código");
  // En Mac, ese menú lo atiende el sistema y necesita la ventana delante.
  await app.principal.ev(`${VENTANAS}[0].webContents.undo()`);
  await hasta(async () => (await app.texto()) === "si verdadero{\nmostrar( 1 )\n}", "que lo deshaga");
});

paso("antes de ejecutar un programa que ha llegado de internet, pregunta", async () => {
  // Windows lo apunta en un archivo escondido dentro del propio archivo. Mac hace algo parecido, y en Linux no hay nada.
  if (process.platform !== "win32") return;
  const ajeno = archivo("ajeno.enie", `usar "ñ/archivos"\nescribir("ejecutado.txt", "sí")\nmostrar("hecho")\n`), marca = `${ajeno}:Zone.Identifier`;
  writeFileSync(marca, "[ZoneTransfer]\r\nZoneId=3\r\n");
  await app.responder("showOpenDialog", { filePaths: [ajeno] });
  await app.responder("showMessageBox", { response: 1 });
  await app.menu("Abrir…");
  await hasta(async () => (await app.texto()).includes("ejecutado"), "que lo abra");
  await app.responder("showMessageBox", { response: 0 });
  await app.ejecutar();
  await app.preguntado();
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(!existsSync(join(carpeta, "ejecutado.txt")) && existsSync(marca));
  await app.responder("showMessageBox", { response: 1 });
  await app.ejecutar();
  await hasta(async () => (await app.salida()).includes("hecho"), "que lo ejecute");
  // Ya se ha decidido: no vuelve a preguntar.
  assert.ok(existsSync(join(carpeta, "ejecutado.txt")) && !existsSync(marca));
  await app.responder("showMessageBox", { response: 0 });
  await app.ejecutar();
  await hasta(async () => (await app.salida()).includes("hecho"), "que lo ejecute otra vez");
  assert.equal(await app.principal.ev("process.preguntas"), 0);
  await app.responder("showOpenDialog", { filePaths: [cancion] });
  await app.responder("showMessageBox", { response: 1 });
  await app.menu("Abrir…");
  await hasta(async () => (await app.titulo()).startsWith("canción.enie"), "que vuelva a la canción");
});

paso("si no puede grabar la sesión en ese momento, lo vuelve a intentar", async () => {
  // En Windows basta con que un antivirus tenga abierto el archivo. Una carpeta en su sitio lo impide en todos los sistemas.
  const sesion = join(perfil, "sesion.json");
  rmSync(sesion, { recursive: true, force: true });
  mkdirSync(join(sesion, "ocupada"), { recursive: true });
  await app.poner("mostrar(0) // ocupada");
  await hasta(() => existsSync(`${sesion}.tmp`) && readFileSync(`${sesion}.tmp`, "utf8").includes("ocupada"), "que lo intente");
  await new Promise((r) => setTimeout(r, 300));
  rmSync(sesion, { recursive: true });
  await hasta(() => existsSync(sesion) && readFileSync(sesion, "utf8").includes("ocupada"), "que lo grabe después", 5000);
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

paso("en el tutorial, guardar no pone la lección en el archivo", async () => {
  const antes = await app.texto(), disco = readFileSync(cancion, "utf8");
  await app.pagina.ev(`${$("aprender")}.click()`);
  await hasta(async () => (await app.texto()).includes("nota(Do4)"), "que se abra la primera lección");
  await app.poner("nota(Re4)");
  await app.menu("Guardar");
  await app.pagina.ev("new Promise((r) => setTimeout(r, 100))");
  assert.equal(readFileSync(cancion, "utf8"), disco);
  assert.ok(!(await app.titulo()).startsWith("●"));
  await app.pagina.ev(`${$("aprender")}.click()`);
  await hasta(async () => (await app.texto()) === antes, "que vuelva la canción");
});

paso("al abrir otro programa, deshacer no trae el anterior, y los fallos de otro archivo dicen cuál es", async () => {
  await app.pagina.ev(`${$("codigo")}.focus()`);
  await app.principal.ev(`${VENTANAS}[0].webContents.undo()`);
  await app.pagina.ev("new Promise((r) => setTimeout(r, 50))");
  assert.ok((await app.texto()).includes("en_vivo"), "deshacer ha cambiado el programa recién abierto");
  archivo("roto.enie", "constante x = 1\nmostrar(y)\n");
  const antes = await app.texto();
  await app.poner('usar "./roto"');
  await app.ejecutar();
  await hasta(async () => (await app.salida()).includes("En roto.enie, línea 2: "), "que diga en qué archivo está");
  // Esa línea no es de este programa, así que aquí no se marca ninguna.
  assert.equal(await app.pagina.ev(`document.querySelectorAll("#numeros .mal").length`), 0);
  await app.poner(antes);
  await hasta(async () => (await app.titulo()).startsWith("canción.enie"), "que vuelva a estar como en el disco");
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
