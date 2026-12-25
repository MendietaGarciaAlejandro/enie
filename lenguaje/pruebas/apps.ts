import assert from "node:assert/strict";
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";

/** Las apps que crea «enie app», abiertas y usadas de verdad. */

const raiz = resolve(import.meta.dirname, "../.."), dir = mkdtempSync(join(tmpdir(), "enie apps ñ-")), procesos: ChildProcess[] = [];
after(() => { for (const p of procesos) p.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); });

const enie = (...args: string[]) => new Promise<[number, string]>((r) => execFile(process.execPath, [join(raiz, "lenguaje/enie.ts"), ...args], { cwd: dir }, (e, a, b) => r([e ? Number(e.code) || 1 : 0, `${a}${b}`.trim()])));
const puertoLibre = () => new Promise<number>((r) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address() as AddressInfo; s.close(() => r(port)); }); });
async function hasta<T>(f: () => T | Promise<T>, que: string, max = 30_000): Promise<NonNullable<T>> {
  let ultimo: unknown;
  for (const t = Date.now(); Date.now() - t < max;) { try { const v = await f(); if (v) return v; } catch (e) { ultimo = e; } await new Promise((r) => setTimeout(r, 30)); }
  throw new Error(`No ha llegado a pasar: ${que}`, { cause: ultimo });
}

/** Abre una app, ya empaquetada o solo preparada, y deja usar su página. */
async function abrir(ejecutable: string, datos: string, ...antes: string[]) {
  const puerto = await puertoLibre();
  const p = spawn(ejecutable, [...antes, `--remote-debugging-port=${puerto}`, `--user-data-dir=${join(dir, datos)}`, "--disable-audio-output", "--sin-foco", ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : [])], { stdio: ["ignore", "ignore", "pipe"] });
  procesos.push(p);
  let dicho = "";
  p.stderr!.on("data", (d) => { dicho = (dicho + d).slice(-3000); });
  const fin = new Promise<void>((r) => p.on("exit", () => r()));
  const url = await hasta(async () => {
    if (p.exitCode !== null) throw new Error(`se ha cerrado (${p.exitCode}): ${dicho}`);
    const l = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json() as { type: string; url: string; webSocketDebuggerUrl: string }[];
    return l.find((x) => x.type === "page" && /^(file|http):/.test(x.url))?.webSocketDebuggerUrl;
  }, "que se abra la ventana");
  const ws = new WebSocket(url), esperas = new Map<number, (d: any) => void>();
  let n = 0;
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); esperas.get(d.id)?.(d); esperas.delete(d.id); };
  const evaluar = (expression: string) => new Promise<any>((bien) => { esperas.set(++n, bien); ws.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
  const ev = async (codigo: string): Promise<any> => {
    const { result: r, error } = await evaluar(`(async () => { ${AYUDAS}\n${codigo} })()`);
    if (error ?? r.exceptionDetails) throw new Error(error?.message ?? r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  // La ventana existe un poco antes que su página.
  await hasta(async () => (await evaluar(`location.protocol !== "about:" && document.readyState === "complete"`)).result?.result.value, "que cargue la página");
  // Como una persona, con el botón de cerrar: así la app guarda lo que tenga pendiente.
  return { ev, cerrar: async () => { void evaluar("window.close()"); await fin; } };
}
const AYUDAS = `
const $$ = (s) => [...document.querySelectorAll(s)], boton = (t) => $$("button").find((b) => b.textContent === t || b.title === t), ya = () => new Promise((r) => setTimeout(r, 0));
const escribir = (t, v) => { const c = $$("label").find((l) => l.querySelector("span").textContent === t).querySelector("input, textarea"); c.focus(); c.value = v; c.dispatchEvent(new Event("input", { bubbles: true })); };
const hasta = async (f, que) => { for (const t = Date.now(); !f();) { if (Date.now() - t > 8000) throw new Error("no ha llegado a pasar: " + que + " | " + document.body.innerText); await new Promise((r) => setTimeout(r, 10)); } };`;

/** Dónde queda el programa que se abre, según el sistema. */
const ejecutableDe = (carpeta: string, titulo: string, id: string) => process.platform === "win32" ? join(carpeta, titulo, `${id}.exe`) : process.platform === "darwin" ? join(carpeta, `${titulo}.app`, "Contents", "MacOS", titulo) : join(carpeta, titulo, id);

test("una página con archivos y base de datos, empaquetada, con «ñ» en el nombre", { timeout: 240_000 }, async () => {
  writeFileSync(join(dir, "notas.enie"), `usar "ñ/web"
usar "ñ/datos"
usar "ñ/archivos"

constante bd = abrir("notas.db")
bd.ejecutar("CREATE TABLE IF NOT EXISTS notas (texto TEXT)")
variable nueva = ""
variable todas: Lista<Texto> = []
función leer_todas() { todas = bd.consultar("SELECT texto FROM notas").mapear(f => f.texto) }

página("Notas") {
    título("Notas")
    campo("Nota", nueva) { x => nueva = x }
    botón("Guardar") {
        bd.ejecutar("INSERT INTO notas VALUES ({nueva})")
        escribir("última.txt", nueva)
        leer_todas()
    }
    para t en todas { párrafo(t).clase("nota") }
    enlace("Fuera", "https://example.com/")
}
leer_todas()
`);
  const salida = join(dir, "hechas");
  const [bien, dicho] = await enie("app", "notas.enie", salida, "--nombre=Cuaderno de Peña", "--version=2.1.0");
  assert.equal(bien, 0, dicho);
  const exe = ejecutableDe(salida, "Cuaderno de Peña", "cuaderno-de-pena");
  assert.ok(existsSync(exe), dicho);
  let a = await abrir(exe, "datos-notas");
  assert.deepEqual(await a.ev(`await hasta(() => boton("Guardar"), "que se vea"); escribir("Nota", "Piñas y <b>uvas</b>"); await ya(); boton("Guardar").click(); await hasta(() => $$(".nota").length === 1, "que la guarde"); return [document.title, $$(".nota")[0].textContent];`), ["Notas", "Piñas y <b>uvas</b>"]);
  // Los archivos van a la carpeta de datos de la app, y no a donde se abrió.
  assert.equal(readFileSync(join(dir, "datos-notas", "última.txt"), "utf8"), "Piñas y <b>uvas</b>");
  // La ventana puede usar el equipo, así que no va a ningún otro sitio.
  assert.match(await a.ev(`location.href = "data:text/html,fuera"; await new Promise((r) => setTimeout(r, 300)); return location.href;`), /^file:/);
  await a.cerrar();
  a = await abrir(exe, "datos-notas");
  assert.deepEqual(await a.ev(`await hasta(() => $$(".nota").length, "que siga la nota"); return $$(".nota").map((x) => x.textContent);`), ["Piñas y <b>uvas</b>"]);
  await a.cerrar();

  // Nadie puede usarla como si fuera Node para ejecutar otra cosa en su nombre.
  const otro = join(dir, "otro.js"), marca = join(dir, "colado.txt");
  writeFileSync(otro, `require("fs").writeFileSync(${JSON.stringify(marca)}, "sí"); process.exit(0);`);
  const p = spawn(exe, [otro, `--user-data-dir=${join(dir, "datos-otro")}`, "--sin-foco", ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : [])], { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", NODE_OPTIONS: `--require ${JSON.stringify(otro)}` }, stdio: "ignore" });
  procesos.push(p);
  await Promise.race([new Promise((r) => p.on("exit", r)), new Promise((r) => setTimeout(r, 3000))]);
  p.kill("SIGKILL");
  assert.ok(!existsSync(marca), "la app ha ejecutado un programa ajeno");

  // Se puede volver a crear encima, pero no encima de otra cosa.
  assert.equal((await enie("app", "notas.enie", salida, "--nombre=Cuaderno de Peña"))[0], 0);
  mkdirSync(join(salida, "Ocupada"));
  mkdirSync(join(salida, "Ocupada.app"));
  const [mal, porque] = await enie("app", "notas.enie", salida, "--nombre=Ocupada");
  assert.equal(mal, 1);
  assert.match(porque, /ya hay algo que se llama «Ocupada/);
});

/** Abre una app solo preparada, con el Electron de desarrollo: así se prueban más sin empaquetar cada una. */
async function preparada(programa: string, datos: string) {
  const carpeta = join(dir, `${datos}-app`);
  if (!existsSync(carpeta)) { const [mal, dicho] = await enie("app", programa, carpeta, "--preparada"); assert.equal(mal, 0, dicho); }
  return abrir(createRequire(import.meta.url)("electron") as string, datos, carpeta);
}

test("una página que no usa el equipo no puede llegar a él", { timeout: 60_000 }, async () => {
  const a = await preparada(join(raiz, "ejemplos/tareas.enie"), "tareas");
  assert.deepEqual(await a.ev(`await hasta(() => boton("Añadir"), "que se vea"); escribir("¿Qué hay que hacer?", "Regar"); await ya(); boton("Añadir").click(); await hasta(() => $$(".tarea").length === 1, "la tarea"); window.robos = 0; const d = document.createElement("div"); document.body.append(d); d.innerHTML = '<img src="no-existe" onerror="robos++">'; const g = document.createElement("script"); g.textContent = "robos++"; document.body.append(g); await new Promise((x) => setTimeout(x, 200)); if (robos) return ["ha ejecutado código ajeno"];
    return [typeof require, typeof process, $$(".tarea .casilla")[0].innerText.trim()];`), ["undefined", "undefined", "Regar"]);
  await a.cerrar();
});

test("el programa de gestión, como app: el servidor va dentro y recuerda a quien entró", { timeout: 120_000 }, async () => {
  cpSync(join(raiz, "ejemplos/gestion"), join(dir, "gestion"), { recursive: true });
  let a = await preparada(join(dir, "gestion/servidor.enie"), "gestion-datos");
  const r = await a.ev(`await hasta(() => boton("Crear la cuenta"), "que pida la cuenta"); escribir("Nombre", "Begoña"); escribir("Contraseña", "pan con tomate"); await ya(); boton("Crear la cuenta").click(); await hasta(() => document.body.innerText.includes("Empieza por"), "que entre"); localStorage.setItem("x", "1"); return [typeof require, location.host];`);
  assert.equal(r[0], "undefined");
  // El servidor es solo para su ventana: ni otro programa del equipo ni otra persona que lo use pueden pedirle nada.
  for (const ruta of ["/", "/quien", "/datos", "/app.js"]) assert.equal((await fetch(`http://${r[1]}${ruta}`)).status, 403, ruta);
  assert.equal((await fetch(`http://${r[1]}/quien`, { headers: { "x-enie-app": "me la invento" } })).status, 403);
  assert.match(r[1], /^localhost:2|^localhost:3/);
  assert.ok(existsSync(join(dir, "gestion-datos", "gestion.db")));
  // Al cerrar la ventana se para también el servidor.
  await a.cerrar();
  await hasta(async () => fetch(`http://${r[1]}/quien`).then(() => false, () => true), "que el servidor se pare");
  a = await preparada(join(dir, "gestion/servidor.enie"), "gestion-datos");
  assert.deepEqual(await a.ev(`await hasta(() => document.body.innerText.includes("Empieza por"), "que siga dentro"); return [location.host, localStorage.getItem("x"), $$("nav a").at(-1).textContent];`), [r[1], "1", "Begoña"]);
  await a.cerrar();
});

test("lo que no puede ser una app se explica", { timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "terminal.enie"), `mostrar("hola")\n`);
  writeFileSync(join(dir, "sin_pagina.enie"), `usar "ñ/servidor"\natender("GET /x") { _ => devolver "x" }\nescuchar(8080)\n`);
  writeFileSync(join(dir, "falta.enie"), `usar "ñ/servidor"\nservir_página("/", "no_existe.enie")\nescuchar(8080)\n`);
  writeFileSync(join(dir, "mal.enie"), `usar "ñ/web"\npágina("x") { mostra(1) }\n`);
  for (const [programa, mas, error] of [["terminal.enie", [], /necesita una ventana.*enie compilar/], ["sin_pagina.enie", [], /falta servir_página/], ["falta.enie", [], /no encuentro la página .*no_existe\.enie/], ["mal.enie", [], /No existe la función «mostra»/], ["notas.enie", ["--nombre=a/b"], /el nombre de una app no puede llevar/]] as [string, string[], RegExp][]) {
    const [mal, porque] = await enie("app", programa, join(dir, "nada"), ...mas);
    assert.equal(mal, 1, porque);
    assert.match(porque, error);
  }
});
