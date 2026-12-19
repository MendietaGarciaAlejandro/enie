import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";

/** Abre páginas hechas con ñ/web en una ventana oculta y las usa como una persona. */

const raiz = resolve(import.meta.dirname, ".."), dir = mkdtempSync(join(tmpdir(), "enie web ñ-")), procesos: ChildProcess[] = [];
after(() => { for (const p of procesos) p.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); });

function lanzar(orden: string, args: string[], env = {}) {
  const p = spawn(orden, args, { cwd: dir, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe", "ipc"] });
  procesos.push(p);
  let todo = "";
  for (const s of [p.stdout!, p.stderr!]) s.on("data", (d) => { todo += d; });
  return { p, salida: () => todo, fin: new Promise<number | null>((r) => p.on("exit", r)) };
}
const enie = (...args: string[]) => lanzar(process.execPath, [join(raiz, "src/cli.ts"), ...args], { PORT: "4390" });

// Una ventana que recibe órdenes : ir a una dirección o ejecutar algo en la página.
writeFileSync(join(dir, "ventana.cjs"), `
const { app, BrowserWindow } = require("electron");
app.whenReady().then(() => {
  const v = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  const decir = (x) => process.send(x);
  process.on("message", async ({ ir, ev }) => {
    try { if (ir) await v.loadURL(ir); decir({ v: ev ? await v.webContents.executeJavaScript(ev, true) : null }); } catch (e) { decir({ e: String(e && e.message || e) }); }
  });
  decir({ v: "lista" });
});`);
const ventana = lanzar(createRequire(import.meta.url)("electron") as string, [join(dir, "ventana.cjs"), `--user-data-dir=${join(dir, "perfil")}`, "--disable-audio-output", ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : [])]);
const respuestas: ((x: { v?: any; e?: string }) => void)[] = [];
ventana.p.on("message", (x) => respuestas.shift()?.(x as { v?: any; e?: string }));
const lista = new Promise((r) => respuestas.push(r));
async function pedir(orden: object): Promise<any> {
  await lista;
  const r = await new Promise<{ v?: any; e?: string }>((bien) => { respuestas.push(bien); ventana.p.send(orden); });
  if (r.e) throw new Error(r.e);
  return r.v;
}
/** Lo que se usa en todas: buscar por el texto, escribir como una persona y esperar a que se vea algo. */
const AYUDAS = `
const $$ = (s) => [...document.querySelectorAll(s)], boton = (t) => $$("button").find((b) => b.textContent === t || b.title === t);
const campo = (t) => $$("label").find((l) => l.querySelector("span").textContent === t).querySelector("input, textarea, select");
const escribir = (t, v) => { const c = campo(t); c.focus(); c.value = v; c.dispatchEvent(new Event("input", { bubbles: true })); };
const elegir = (t, v) => { const c = campo(t); c.value = [...c.options].find((o) => o.textContent === v).value; c.dispatchEvent(new Event("change", { bubbles: true })); };
const intro = (t) => campo(t).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
const ya = () => new Promise((r) => setTimeout(r, 0));
const hasta = async (f, que) => { for (const t = Date.now(); !f();) { if (Date.now() - t > 8000) throw new Error("no ha llegado a pasar: " + que + " | " + document.body.innerText); await new Promise((r) => setTimeout(r, 10)); } };`;
async function ev(codigo: string): Promise<any> {
  for (let intentos = 0; ; intentos++) {
    try { return await pedir({ ev: `(async () => { ${AYUDAS}\n${codigo} })()` }); } catch (e) {
      // Si la página se estaba recargando justo entonces, se repite en la nueva.
      if (intentos > 5 || !/WebFrame|destroyed|context/i.test((e as Error).message)) throw e;
    }
  }
}
const ir = (url: string) => pedir({ ir: url });

async function servir(archivo: string) {
  const s = enie("web", archivo);
  for (const t = Date.now(); !/http:\/\/localhost:\d+/.test(s.salida());) { if (Date.now() - t > 20_000) throw new Error(`no arranca: ${s.salida()}`); await new Promise((r) => setTimeout(r, 10)); }
  return { url: /http:\/\/localhost:\d+/.exec(s.salida())![0], parar: () => { s.p.kill("SIGKILL"); return s.fin; } };
}

test("la lista de tareas funciona, y recuerda lo que había", { timeout: 60_000 }, async () => {
  cpSync(join(raiz, "ejemplos/tareas.enie"), join(dir, "tareas.enie"));
  const s = await servir("tareas.enie");
  await ir(s.url);
  const r = await ev(`
    await hasta(() => boton("Añadir"), "que se vea");
    const r = { titulo: document.title, vacia: boton("Añadir").disabled, idioma: document.documentElement.lang };
    for (const t of ["Comprar piñas", "<b>Ensayar</b>", "Llamar"]) { escribir("¿Qué hay que hacer?", t); await ya(); intro("¿Qué hay que hacer?"); await ya(); }
    r.campo = campo("¿Qué hay que hacer?").value;
    r.tareas = $$(".tarea .casilla").map((x) => x.innerText.trim());
    campo("Llamar").click(); await ya();
    r.hecha = $$(".hecha").map((x) => x.innerText.trim());
    r.estilo = getComputedStyle($$(".hecha")[0]).textDecorationLine;
    elegir("Ver", "Pendientes"); await ya();
    r.pendientes = $$(".tarea").length;
    boton("Quitar «Comprar piñas»").click(); await ya();
    r.quedan = $$("p").at(-1).textContent;
    return r;`);
  assert.deepEqual(r, {
    titulo: "Tareas", vacia: true, idioma: "es", campo: "", tareas: ["Comprar piñas", "<b>Ensayar</b>", "Llamar"], hecha: ["Llamar"], estilo: "line-through", pendientes: 2, quedan: "Queda 1",
  });
  await ir(s.url);
  assert.deepEqual(await ev(`await hasta(() => $$(".tarea").length === 2, "que las recuerde"); return $$(".tarea .casilla").map((x) => [x.innerText.trim(), x.querySelector("input").checked]);`), [["<b>Ensayar</b>", false], ["Llamar", true]]);
  await s.parar();
});

test("solo cambia lo que es distinto: ni se pierde el cursor ni se rehace lo que sigue igual", { timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "cambios.enie"), `usar "ñ/web"
usar "ñ/tiempo"
variable aviso = falso
variable nombre = ""
variable edad: Número? = 3
variable orden = ["a", "b", "c"]
variable color = "rojo"
variable cuánto = 5
variable estado = "quieto"
variable golpes = 0
página("Prueba") {
    si aviso { párrafo("¡Ojo!").clase("aviso") }
    campo("Nombre", nombre) { x =>
        nombre = x.mayúsculas()
        aviso = nombre.longitud() > 2
    }
    campo_de_número("Edad", edad) { x => edad = x }
    texto("{edad}").atributo("id", "edad")
    elemento("ol") { para x en orden { elemento("li", x).clave(x) } }
    botón("Girar") { orden = orden.girar() }
    opciones("Color", ["rojo", "azul"], color) { x => color = x }
    deslizador("Cuánto", cuánto, 0, 10) { x => cuánto = x }
    texto("{color} {cuánto}").atributo("id", "otros").estilo("color", "rgb(1, 2, 3)")
    botón("Esperar") {
        estado = "esperando"
        dormir(0.05)
        estado = "listo"
    }
    texto(estado).atributo("id", "estado")
    grupo { texto("aquí") }.al("click") { s => golpes += s.x + s.y }.atributo("id", "caja")
    texto("{golpes} {ruta()}").atributo("id", "golpes")
    campo("Fijo", "no cambia") { _ => }
}
ampliar Lista<Texto> { función girar(): Lista<Texto> { devolver [este[2], este[0], este[1]] } }
`);
  const s = await servir("cambios.enie");
  await ir(s.url);
  assert.deepEqual(await ev(`
    await hasta(() => campo("Nombre"), "que se vea");
    const r = {}, t = (id) => document.getElementById(id).textContent, c = campo("Nombre"), lis = $$("li");
    escribir("Nombre", "ana"); await ya();
    // Ha aparecido un aviso delante, y el campo es el mismo y sigue con el foco.
    r.nombre = [c.value, $$(".aviso").length, campo("Nombre") === c, document.activeElement === c];
    escribir("Nombre", "a"); await ya();
    r.sinAviso = [$$(".aviso").length, campo("Nombre") === c];
    escribir("Edad", "1.50"); await ya(); r.edad = [t("edad"), campo("Edad").value];
    escribir("Edad", ""); await ya(); r.sinEdad = t("edad");
    boton("Girar").click(); await ya();
    r.orden = [$$("li").map((x) => x.textContent).join(""), $$("li")[1] === lis[0] && $$("li")[0] === lis[2]];
    elegir("Color", "azul"); escribir("Cuánto", "8"); await ya(); r.otros = [t("otros"), document.getElementById("otros").style.color];
    boton("Esperar").click(); await ya(); r.espera = [t("estado")]; await hasta(() => t("estado") === "listo", "que acabe"); r.espera.push(t("estado"));
    const d = document.getElementById("caja").getBoundingClientRect(); document.getElementById("caja").firstChild.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: d.left + 2, clientY: d.top + 3 })); await ya();
    r.golpes = Math.abs(parseFloat(t("golpes")) - 5) < 2; location.hash = "#aquí"; await hasta(() => t("golpes").endsWith("aquí"), "que cambie la ruta");
    escribir("Fijo", "otra cosa"); await ya(); r.fijo = campo("Fijo").value;
    return r;`), {
    nombre: ["ANA", 1, true, true], sinAviso: [0, true], edad: ["1.5", "1.50"], sinEdad: "nulo", orden: ["cab", true], otros: ["azul 8", "rgb(1, 2, 3)"], espera: ["esperando", "listo"], golpes: true, fijo: "no cambia",
  });
  await s.parar();
});

test("los errores se ven en la página con su línea, y al guardar se recarga", { timeout: 60_000 }, async () => {
  const pon = (dentro: string) => writeFileSync(join(dir, "errores.enie"), `usar "ñ/web"\nvariable n = 0\nconstante l = [1, 2]\npágina("E") {\n    ${dentro}\n}\n`);
  const error = `await hasta(() => document.getElementById("enie-error"), "que se vea el error"); return document.getElementById("enie-error").textContent;`;
  pon('botón("Más") { n += 1 }\n    párrafo("{l[n]}")');
  const s = await servir("errores.enie");
  await ir(s.url);
  assert.match(await ev(`await hasta(() => boton("Más"), "que se vea"); boton("Más").click(); await ya(); if (document.getElementById("enie-error")) throw new Error("antes de tiempo"); boton("Más").click(); ${error}`), /^errores\.enie, línea 6: .*2/);
  // Lo último que estaba bien se queda a la vista.
  assert.equal(await ev(`return $$("p")[0].textContent`), "2");
  pon('párrafo("{l.volar()}")');
  assert.match(await ev(`await hasta(() => document.body.innerText.includes("volar"), "que se recargue"); ${error}`), /errores\.enie, línea 5: .*volar[\s\S]*\^/);
  pon('botón("Sin fin") { mientras verdadero { n += 1 } }');
  assert.match(await ev(`await hasta(() => boton("Sin fin"), "que se arregle"); boton("Sin fin").click(); ${error}`), /línea 5: Este bucle lleva demasiado tiempo/);
  pon('enlace("x", "javascript:alert(1)")');
  assert.match(await ev(`await hasta(() => !boton("Sin fin"), "que se recargue"); ${error}`), /línea 5: Un enlace no puede ejecutar código/);
  await s.parar();
});

test("una página y su servidor, en Ñ los dos", { timeout: 60_000 }, async () => {
  cpSync(join(raiz, "ejemplos/pizarra"), join(dir, "pizarra"), { recursive: true });
  const programa = join(dir, "pizarra/servidor.enie");
  writeFileSync(programa, readFileSync(programa, "utf8").replace("escuchar(8080)", "escuchar(0)"));
  const s = enie("pizarra/servidor.enie");
  for (const t = Date.now(); !/http:\/\/localhost:\d+/.test(s.salida());) { if (Date.now() - t > 20_000) throw new Error(s.salida()); await new Promise((r) => setTimeout(r, 10)); }
  const url = /http:\/\/localhost:\d+/.exec(s.salida())![0];
  await ir(url);
  assert.deepEqual(await ev(`
    await hasta(() => boton("Publicar"), "que se vea");
    const r = {};
    escribir("Tu nombre", "Ana"); escribir("Nota", "Ensayo el martes"); campo("Es importante").click(); await ya();
    boton("Publicar").click(); await hasta(() => $$(".nota").length === 1, "que se publique");
    r.nota = [$$(".nota p")[0].textContent, $$(".nota small")[0].textContent, $$(".importante").length, campo("Nota").value, campo("Es importante").checked];
    escribir("Nota", "x".repeat(501)); await ya(); boton("Publicar").click(); await hasta(() => $$(".aviso").length, "que avise"); r.aviso = $$(".aviso")[0].textContent;
    // Lo que escribe otra persona aparece solo.
    await fetch("/notas", { method: "POST", body: JSON.stringify({ autor: "Luis", contenido: "Yo no puedo" }) });
    await hasta(() => $$(".nota").length === 2, "que llegue la otra nota"); r.otra = $$(".nota small")[0].textContent;
    boton("Borrar la nota de Luis").click(); await hasta(() => $$(".nota").length === 1, "que se borre");
    return r;`), { nota: ["Ensayo el martes", "Ana", 1, "", false], aviso: "La nota es demasiado larga", otra: "Luis" });
  s.p.kill("SIGKILL");
  await s.fin;
});

test("una página suena: los bucles a su tiempo, los botones al momento y los pasos con lo que se oye", { timeout: 60_000 }, async () => {
  cpSync(join(raiz, "ejemplos/caja_de_ritmos.enie"), join(dir, "caja_de_ritmos.enie"));
  const s = await servir("caja_de_ritmos.enie");
  await ir(s.url);
  const r = await ev(`
    await hasta(() => boton("Tocar"), "que se vea");
    const suenan = []; let ctx;
    const antes = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (t, ...a) { ctx = this.context; suenan.push([t, t - ctx.currentTime]); return antes.call(this, t, ...a); };
    const pulsar = (b) => { b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click(); }, paso = (p, i) => $$("button").find((b) => b.title === p + ", paso " + i);
    const r = { puestos: $$(".puesto").length };
    // Con la caja parada, al poner un golpe se oye ya.
    pulsar(paso("Palmas", 1)); await ya(); r.alMomento = [suenan.length, suenan[0][1] < 0.06, paso("Palmas", 1).getAttribute("aria-pressed")];
    suenan.length = 0;
    pulsar(boton("Tocar"));
    const vistos = [];
    const mirar = setInterval(() => { const i = $$(".pista")[0].querySelectorAll("button"), n = [...i].findIndex((b) => b.classList.contains("ahora")); if (n >= 0 && vistos.at(-1)?.[0] !== n) vistos.push([n, ctx.currentTime]); }, 5);
    await hasta(() => vistos.length >= 8, "que avance"); clearInterval(mirar);
    const t0 = suenan[0][0], uno = 60 / 110 / 4;
    r.orden = vistos.slice(0, 8).map((v) => v[0]).join();
    r.aCompas = suenan.every(([t]) => { const x = (t - t0) / uno; return Math.abs(x - Math.round(x)) < 0.01; });
    // Cada paso se enciende cuando se oye, y no cuando se programa.
    r.conLoQueSeOye = vistos.slice(0, 8).every(([n, t]) => t - (t0 + n * uno) > -0.01 && t - (t0 + n * uno) < 0.12);
    r.tarde = suenan.filter((x) => x[1] < 0).length;
    pulsar(boton("Parar")); await ya(); const n = suenan.length;
    await new Promise((x) => setTimeout(x, 400)); r.parado = [suenan.length === n, $$(".ahora").length, !!boton("Tocar")];
    return r;`);
  assert.deepEqual(r, { puestos: 16, alMomento: [1, true, "true"], orden: "0,1,2,3,4,5,6,7", aCompas: true, conLoQueSeOye: true, tarde: 0, parado: [true, 0, true] });
  await s.parar();
});

test("lo que hay en «publico» acompaña a la página, también al publicarla", { timeout: 60_000 }, async () => {
  mkdirSync(join(dir, "con/publico/sonidos"), { recursive: true });
  // Un segundo de silencio, en WAV.
  const b = Buffer.alloc(44 + 16000);
  b.write("RIFF", 0); b.writeUInt32LE(36 + 16000, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(16000, 40);
  writeFileSync(join(dir, "con/publico/sonidos/mío.wav"), b);
  writeFileSync(join(dir, "con/publico/.oculto"), "no");
  writeFileSync(join(dir, "con/secreto.txt"), "no");
  writeFileSync(join(dir, "con/p.enie"), `usar "ñ/web"\nusar "ñ/música"\nvariable dura = 0\nvariable mal = ""\npágina("C") { párrafo("{dura} {mal}") }
cargar_sonido("mio", "sonidos/mío.wav")\ndura = pulsos_de("mio")\nintentar { cargar_sonido("otro", "sonidos/no.wav") } capturar e { mal = e.mensaje }\n`);
  const s = await servir("con/p.enie");
  await ir(s.url);
  // A 120 por minuto, un segundo son dos pulsos.
  assert.equal(await ev(`await hasta(() => $$("p")[0]?.textContent.includes("traer"), "que cargue"); return $$("p")[0].textContent;`), "2 No se puede traer el sonido sonidos/no.wav");
  assert.deepEqual(await ev(`return Promise.all(["/.oculto", "/..%2fsecreto.txt", "/p.enie", "/nada"].map(async (r) => (await fetch(r)).status))`), [404, 404, 404, 404]);
  await s.parar();
  const c = enie("web", "con/p.enie", "con sitio");
  assert.equal(await c.fin, 0, c.salida());
  assert.ok(existsSync(join(dir, "con sitio/sonidos/mío.wav")) && existsSync(join(dir, "con sitio/index.html")));
});

test("creada para publicar, funciona sin Ñ y no cuenta de dónde sale", { timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "datos.enie"), "exportar función saludo(a: Texto): Texto { devolver \"Hola, {a}\" }\n");
  writeFileSync(join(dir, "publicar.enie"), 'usar "ñ/web"\nusar "./datos"\nusar "ñ/matemáticas" como mate\npágina("Pública") { párrafo("{saludo("Ana")} {mate.raíz(9)}") }\n');
  const c = enie("web", "publicar.enie", "sitio");
  assert.equal(await c.fin, 0, c.salida());
  const js = readFileSync(join(dir, "sitio/app.js"), "utf8");
  assert.ok(!js.includes("enie web ñ-") && !js.includes("publicar.enie"), "lleva las carpetas de quien la hizo");
  assert.ok(js.length < 150_000, `ocupa ${js.length}`);
  await ir(`file://${join(dir, "sitio/index.html").replaceAll("\\", "/").split("/").map(encodeURIComponent).join("/").replace("%3A", ":")}`);
  assert.equal(await ev(`await hasta(() => $$("p").length, "que se vea"); return document.title + ": " + $$("p")[0].textContent;`), "Pública: Hola, Ana 3");
});
test("lo que no existe en una página se dice al compilar, y una página no se ejecuta en la terminal", { timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "mal.enie"), 'usar "ñ/archivos"\n');
  const a = enie("web", "mal.enie", "nada"), b = enie("tareas.enie");
  assert.notEqual(await a.fin, 0);
  assert.match(a.salida(), /"ñ\/archivos" no está disponible aquí/);
  assert.ok(!existsSync(join(dir, "nada")));
  await b.fin;
  assert.match(b.salida(), /Este programa es una página: se abre con «enie web»/);
});
