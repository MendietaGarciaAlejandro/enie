import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { fabricarBanco } from "@enie/musica/pruebas/banco.ts";
import { cancionDePrueba, enWav } from "@enie/estudio/pruebas/cancion-de-prueba.ts";
import { desempaquetar, empaquetar } from "@enie/estudio/editor/enlaces.ts";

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
const enie = (...args: string[]) => lanzar(process.execPath, [join(raiz, "enie.ts"), ...args], { PORT: "4390" });

// Una ventana que recibe órdenes : ir a una dirección o ejecutar algo en la página.
writeFileSync(join(dir, "ventana.cjs"), `
const { app, BrowserWindow } = require("electron");
app.whenReady().then(async () => {
  const v = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  const decir = (x) => process.send(x), movimiento = (value) => v.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] });
  // Sin ninguna página abierta, la orden de abajo no tendría quien la contestase.
  await v.loadURL("about:blank");
  v.webContents.debugger.attach();
  process.on("message", async ({ ir, ev, reducir, papel, movil, dedo, raton, teclado }) => {
    try {
      const cdp = (orden, datos) => v.webContents.debugger.sendCommand(orden, datos);
      // Un móvil de ese tamaño, o nada para dejarlo como estaba. Con el teclado en la pantalla, queda menos alto.
      if (movil !== undefined) {
        await cdp("Emulation.setTouchEmulationEnabled", { enabled: !!movil && movil[2] !== false });
        await (movil ? cdp("Emulation.setDeviceMetricsOverride", { width: movil[0], height: movil[1], deviceScaleFactor: 2, mobile: movil[2] !== false }) : cdp("Emulation.clearDeviceMetricsOverride"));
      }
      // Un toque de verdad, que es lo que quita el foco; y lo que escribe el teclado de un móvil, que no dice qué tecla es.
      if (dedo) await Promise.all([["touchStart", [{ x: dedo[0], y: dedo[1] }]], ["touchEnd", []]].map(([type, touchPoints]) => cdp("Input.dispatchTouchEvent", { type, touchPoints })));
      if (raton) for (const [type, x, y] of raton) await cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: type === "mouseMoved" ? 0 : 1 });
      if (teclado) await cdp("Input.insertText", { text: teclado });
      // Lo que se vería al imprimir, y el PDF que saldría.
      if (papel) {
        const medio = (media) => v.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", { media });
        await medio("print");
        const visto = await v.webContents.executeJavaScript(papel, true);
        await medio("");
        return decir({ v: { visto, pdf: (await v.webContents.printToPDF({})).toString("latin1") } });
      }
      if (reducir !== undefined) await movimiento(reducir ? "reduce" : "no-preference"); if (ir) await v.loadURL(ir); decir({ v: ev ? await v.webContents.executeJavaScript(ev, true) : null }); } catch (e) { decir({ e: String(e && e.message || e) }); }
  });
  decir({ v: "lista" });
});`);
const ventana = lanzar(createRequire(import.meta.url)("electron") as string, [join(dir, "ventana.cjs"), `--user-data-dir=${join(dir, "perfil")}`, "--disable-audio-output",
  // Como los equipos de GitHub con Windows y Mac, que piden reducir el movimiento. Cada prueba dice lo que quiere: así da igual cómo esté configurado el equipo.
  "--force-prefers-reduced-motion", ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : [])]);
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
/**
 * Con la recarga al guardar, la página puede desaparecer en mitad de una orden: entonces se repite en la nueva.
 * Se sabe porque falla la orden, y no lo que hay dentro, que cuenta sus propios fallos. El texto del aviso cambia según el sistema.
 */
async function siSigueAhi(orden: object): Promise<any> {
  for (let intentos = 0; ; intentos++) {
    try { return await pedir(orden); } catch (e) { if (intentos >= 5) throw e; await new Promise((r) => setTimeout(r, 50)); }
  }
}
/** Solo se repite donde se espera una recarga: en las demás, repetir a medias taparía un fallo. */
async function ev(codigo: string, recarga = false): Promise<any> {
  const r = await (recarga ? siSigueAhi : pedir)({ ev: `(async () => { try { return { v: await (async () => { ${AYUDAS}\n${codigo} })() }; } catch (e) { return { fallo: String(e && e.message || e) }; } })()` });
  if (r.fallo !== undefined) throw new Error(r.fallo);
  return r.v;
}
const ir = (url: string, reducir = false) => siSigueAhi({ ir: url, reducir });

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
  const enRecarga = (codigo: string) => ev(codigo, true);
  const pon = (dentro: string) => writeFileSync(join(dir, "errores.enie"), `usar "ñ/web"\nvariable n = 0\nconstante l = [1, 2]\npágina("E") {\n    ${dentro}\n}\n`);
  const error = `await hasta(() => document.getElementById("enie-error"), "que se vea el error"); return document.getElementById("enie-error").textContent;`;
  pon('botón("Más") { n += 1 }\n    párrafo("{l[n]}")');
  // En segundos enteros, para poder repetirla luego exacta.
  const ruta = join(dir, "errores.enie"), guardado = Math.floor(Date.now() / 1000) - 10;
  utimesSync(ruta, guardado, guardado);
  const s = await servir("errores.enie");
  await ir(s.url);
  assert.match(await enRecarga(`await hasta(() => boton("Más"), "que se vea"); boton("Más").click(); await ya(); if (document.getElementById("enie-error")) throw new Error("antes de tiempo"); boton("Más").click(); ${error}`), /^errores\.enie, línea 6: .*2/);
  // Lo último que estaba bien se queda a la vista.
  assert.equal(await enRecarga(`return $$("p")[0].textContent`), "2");
  // Que cambie la fecha de acceso no es guardar: la página sigue como estaba.
  for (const acceso of [guardado + 1, guardado + 2]) {
    utimesSync(ruta, acceso, guardado);
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.equal(await enRecarga(`await new Promise((r) => setTimeout(r, 500)); return $$("p")[0].textContent;`), "2");
  pon('párrafo("{l.volar()}")');
  assert.match(await enRecarga(`await hasta(() => document.body.innerText.includes("volar"), "que se recargue"); ${error}`), /errores\.enie, línea 5: .*volar[\s\S]*\^/);
  pon('botón("Sin fin") { mientras verdadero { n += 1 } }');
  assert.match(await enRecarga(`await hasta(() => boton("Sin fin"), "que se arregle"); boton("Sin fin").click(); ${error}`), /línea 5: Este bucle lleva demasiado tiempo/);
  pon('enlace("x", "javascript:alert(1)")');
  assert.match(await enRecarga(`await hasta(() => !boton("Sin fin"), "que se recargue"); ${error}`), /línea 5: Un enlace no puede ejecutar código/);
  // Si el programa desaparece, no se cae: lo dice, y cuando vuelve se recarga.
  renameSync(ruta, join(dir, "otro.txt"));
  await ir(s.url);
  assert.match(await enRecarga(error), /No encuentro el archivo/);
  renameSync(join(dir, "otro.txt"), ruta);
  assert.match(await enRecarga(`await hasta(() => document.body.innerText.includes("enlace"), "que vuelva el mismo"); ${error}`), /línea 5: Un enlace no puede ejecutar código/);
  pon('párrafo("de vuelta")');
  assert.equal(await enRecarga(`await hasta(() => $$("p").length, "que vuelva"); return $$("p")[0].textContent;`), "de vuelta");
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

test("el programa de gestión: clientes, borradores, emitir y cobrar", { timeout: 60_000 }, async () => {
  cpSync(join(raiz, "ejemplos/gestion"), join(dir, "gestion"), { recursive: true });
  const programa = join(dir, "gestion/servidor.enie");
  writeFileSync(programa, readFileSync(programa, "utf8").replace("escuchar(8080)", "escuchar(0)"));
  const s = enie("gestion/servidor.enie");
  for (const t = Date.now(); !/http:\/\/localhost:\d+/.test(s.salida());) { if (Date.now() - t > 20_000) throw new Error(s.salida()); await new Promise((r) => setTimeout(r, 10)); }
  const url = /http:\/\/localhost:\d+/.exec(s.salida())![0], este = new Date().getFullYear();
  await ir(url);
  const r = await ev(`
    const r = {}, ve = (t) => hasta(() => document.body.innerText.includes(t), "que se vea «" + t + "»"), filas = () => $$("tbody tr").map((f) => [...f.cells].map((c) => c.innerText.trim()).join("|"));
    const abre = async (t) => { const e = $$("a").find((a) => a.textContent === t); e.click(); await new Promise((r) => setTimeout(r, 50)); }, aviso = () => document.querySelector("[role=alert]")?.textContent;
    const enLinea = (i, t, v) => { const c = [...$$(".línea")[i].querySelectorAll("label")].find((l) => l.querySelector("span").textContent === t).querySelector("input, select"); if (c.options) { c.value = [...c.options].find((o) => o.textContent === v).value; c.dispatchEvent(new Event("change", { bubbles: true })); } else { c.value = v; c.dispatchEvent(new Event("input", { bubbles: true })); } };
    window.preguntas = []; window.confirm = (t) => { preguntas.push(t); return acepta; }; let acepta = false;
    await ve("Crea tu cuenta"); escribir("Nombre", "Begoña"); escribir("Contraseña", "corta"); await ya(); boton("Crear la cuenta").click(); await hasta(aviso, "que avise"); r.corta = [aviso(), campo("Contraseña").type];
    escribir("Contraseña", "pan con tomate"); await ya(); boton("Crear la cuenta").click();
    await ve("Empieza por añadir un cliente");
    await abre("Nueva factura"); await ve("hace falta un cliente"); await abre("Añadir un cliente"); await ve("Nuevo cliente");
    boton("Guardar").click(); await hasta(aviso, "que avise"); r.sinNombre = aviso();
    escribir("Nombre", "Ana <b>Peña</b>"); escribir("NIF", "12345678-a"); await ya(); boton("Guardar").click(); await hasta(() => aviso()?.includes("NIF"), "que mire el NIF"); r.nif = aviso();
    escribir("NIF", "12345678-z"); await ya(); boton("Guardar").click(); await hasta(() => filas().length === 1, "que lo guarde"); r.clientes = filas();
    // Una factura con dos tipos de IVA. El total se ve mientras se escribe.
    await abre("Facturas"); await abre("Nueva factura"); await hasta(() => $$(".línea").length === 1, "la primera línea");
    enLinea(0, "Concepto", "Horas"); enLinea(0, "Cantidad", "2,5"); enLinea(0, "Precio", "40"); await ya(); r.mientras = [campo("Cliente").selectedOptions[0].textContent, document.getElementById("total").textContent];
    boton("Añadir línea").click(); await hasta(() => $$(".línea").length === 2, "otra línea");
    enLinea(1, "Concepto", "Libro"); enLinea(1, "Precio", "1.234"); await ya(); boton("Guardar").click(); await hasta(aviso, "que no lo entienda"); r.precio = aviso();
    enLinea(1, "Precio", "12,35"); enLinea(1, "IVA (%)", "4"); await ya(); r.total = document.getElementById("total").textContent;
    // Sin dirección no se emite, y lo escrito sigue ahí.
    boton("Emitir").click(); await hasta(() => aviso()?.includes("dirección"), "que falte la dirección"); r.direccion = aviso(); r.sigue = $$(".línea").length;
    boton("Guardar").click(); await hasta(() => filas().length === 1 && location.hash === "#facturas", "que vuelva a la lista"); r.borrador = filas();
    await abre("Clientes"); await abre("Ana <b>Peña</b>"); await hasta(() => $$("label").length, "el cliente"); escribir("Dirección", "Calle Mayor, 1"); await ya(); boton("Guardar").click(); await hasta(() => location.hash === "#clientes", "que lo guarde");
    await abre("Mis datos"); await hasta(() => $$("label").length, "mis datos"); escribir("Nombre", "Taller Begoña"); escribir("NIF", "B12345674"); escribir("Dirección", "Río, 5"); await ya(); boton("Guardar").click(); await hasta(() => location.hash === "#facturas", "que los guarde");
    await abre("Borrador"); await hasta(() => $$(".línea").length === 2, "que abra el borrador");
    boton("Emitir").click(); await new Promise((r) => setTimeout(r, 100)); r.cancelada = [preguntas[0], $$(".línea").length];
    acepta = true; boton("Emitir").click(); await ve("Factura ${este}-0001"); await ve("Pendiente"); r.lineas = filas(); r.botones = $$("button").map((b) => b.textContent);
    boton("Marcar como cobrada").click(); await ve("Cobrada"); await hasta(() => !boton("Marcar como cobrada"), "que no se pueda cobrar dos veces");
    r.datos = $$("address").map((a) => [...a.children].map((x) => x.textContent).join("|")); let impresas = 0; window.print = () => { impresas++; }; boton("Imprimir o guardar en PDF").click(); await hasta(() => impresas === 1, "que imprima"); r.archivo = document.title;
    history.back(); await hasta(() => location.hash === "#facturas", "que el botón de volver funcione"); await ya(); r.lista = filas()[0].split("|").filter((x) => !/^\\d\\d\\//.test(x));
    return r;`);
  assert.deepEqual(r, {
    corta: ["La contraseña tiene que tener al menos 10 letras", "password"], sinNombre: "Falta el nombre", nif: "El NIF «12345678A» no es correcto", clientes: ["Ana <b>Peña</b>|12345678Z||0,00 €"],
    mientras: ["Ana <b>Peña</b>", "121,00 €"], precio: "No se entiende el precio «1.234»", total: "133,84 €", direccion: "Falta la dirección de Ana <b>Peña</b>", sigue: 2,
    borrador: ["Borrador|Ana <b>Peña</b>|||133,84 €|Borrador"], cancelada: ["¿Emitir la factura de Ana <b>Peña</b> por 133,84 €? Después no se puede cambiar.", 2],
    lineas: ["Horas|2,50|40,00 €|21 %|100,00 €", "Libro|1|12,35 €|4 %|12,35 €"], botones: ["Marcar como cobrada", "Imprimir o guardar en PDF"], datos: ["De|Taller Begoña|B12345674|Río, 5", "Para|Ana <b>Peña</b>|12345678Z|Calle Mayor, 1"], archivo: `Factura ${este}-0001 - Ana <b>Peña</b>`, lista: [`${este}-0001`, "Ana <b>Peña</b>", "133,84 €", "Cobrada"],
  });
  // Al volver a abrirla, en su dirección, está todo. Y el servidor no deja lo que la página no ofrece.
  await ir(`${url}/?otra#factura/1`);
  assert.match(await ev(`await hasta(() => document.body.innerText.includes("Cobrada"), "que se abra en la factura"); return document.querySelector("h1").textContent;`), /-0001$/);
  const { visto, pdf } = await pedir({ papel: `["nav", "button", "h1", "table", "#total"].map((s) => getComputedStyle(document.querySelector(s)).display !== "none")` });
  assert.deepEqual(visto, [false, false, true, true, true]);
  assert.match(pdf, /^%PDF-/);
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g)?.length, 1);
  assert.equal((await fetch(`${url}/facturas/1`, { method: "DELETE" })).status, 401);
  const entra = async (nombre: string, contraseña: string) => (await fetch(`${url}/entrar`, { method: "POST", body: JSON.stringify({ nombre, contraseña }) })).headers.get("set-cookie")!.split(";")[0];
  const borrar = await fetch(`${url}/facturas/1`, { method: "DELETE", headers: { cookie: await entra("begoña", "pan con tomate") } });
  assert.deepEqual([borrar.status, await borrar.json()], [400, { error: `La factura ${este}-0001 ya está emitida, y no se puede cambiar` }]);
  // Quien administra da paso a otra persona, que no puede hacer lo mismo; y al salir no queda nada a la vista.
  assert.deepEqual(await ev(`
    const r = {}, ve = (t) => hasta(() => document.body.innerText.includes(t), "que se vea «" + t + "»"); window.confirm = () => true;
    location.hash = "cuenta"; await ve("Begoña (administra)");
    escribir("Nombre", "Luis"); escribir("Su contraseña", "pan con aceite"); await ya(); boton("Añadir").click(); await hasta(() => boton("Quitar a Luis"), "que lo añada");
    // Si a Luis se le olvida, quien administra le pone otra.
    boton("Poner otra contraseña a Luis").click(); await hasta(() => boton("Guardar"), "que la pida"); escribir("Contraseña nueva para Luis", "corta"); await ya(); boton("Guardar").click(); await ve("al menos 10 letras"); escribir("Contraseña nueva para Luis", "pan con queso"); await ya(); boton("Guardar").click(); await ve("Luis ya puede entrar"); r.cerrado = !boton("Guardar");
    escribir("La de ahora", "no es esta"); escribir("La nueva", "pan con jamón"); await ya(); boton("Cambiar").click(); await ve("La contraseña de ahora no es esa");
    escribir("La de ahora", "pan con tomate"); await ya(); boton("Cambiar").click(); await ve("Contraseña cambiada");
    boton("Salir").click(); await ve("Entrar"); r.fuera = [!!document.querySelector("nav"), document.body.innerText.includes("Luis"), campo("Contraseña").value];
    escribir("Nombre", "Luis"); escribir("Contraseña", "otra cosa"); await ya(); boton("Entrar").click(); await ve("no son correctos");
    escribir("Contraseña", "pan con queso"); await ya(); boton("Entrar").click(); await hasta(() => document.querySelector("h1").textContent === "Luis", "que entre Luis"); r.luis = [!!boton("Añadir"), $$("nav a").at(-1).textContent];
    return r;`), { cerrado: true, fuera: [false, false, ""], luis: [false, "Luis"] });
  const luis = await entra("Luis", "pan con queso");
  for (const [ruta, method] of [["/usuarios", "GET"], ["/usuarios", "POST"], ["/usuarios/1", "DELETE"], ["/usuarios/1/clave", "POST"]]) assert.equal((await fetch(url + ruta, { method, headers: { cookie: luis } })).status, 403, ruta);
  // Si le quitan el paso mientras lo tiene abierto, la página vuelve a pedir que entre.
  const bego = await entra("Begoña", "pan con jamón");
  const suya = await fetch(`${url}/usuarios/1/clave`, { method: "POST", body: '{"nueva":"sin la de ahora"}', headers: { cookie: bego } });
  assert.deepEqual([suya.status, (await suya.json()).error], [400, "Para cambiar la tuya hace falta la de ahora"]);
  assert.equal((await fetch(`${url}/usuarios/2`, { method: "DELETE", headers: { cookie: bego } })).status, 200);
  assert.match(await ev(`location.hash = "empresa"; await hasta(() => document.querySelector("h1").textContent === "Mis datos", "sus datos"); boton("Guardar").click(); await hasta(() => boton("Entrar"), "que haya que entrar"); return document.querySelector("[role=alert]").textContent;`), /Hay que entrar/);
  s.p.kill("SIGKILL");
  await s.fin;
});

test("una página suena: los bucles a su tiempo, los botones al momento y los pasos con lo que se oye", { timeout: 60_000 }, async () => {
  cpSync(join(raiz, "ejemplos/caja_de_ritmos.enie"), join(dir, "caja_de_ritmos.enie"));
  const s = await servir("caja_de_ritmos.enie");
  await ir(s.url);
  const r = await ev(`
    await hasta(() => boton("Tocar"), "que se vea");
    const pulsar = (b) => { b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click(); }, paso = (p, i) => $$("button").find((b) => b.title === p + ", paso " + i);
    // Un equipo cargado se para a ratos, y en los Mac de GitHub, que son virtuales, el reloj del audio va a tirones. Por eso no se mide con otro
    // reloj, sino con lo que ve el motor cada vez que mira la hora: qué segundo es, cuál se está oyendo y qué paso dejó encendido la vez anterior.
    // Lo que suena se oye una décima más tarde, como con unos auriculares sin cable.
    const miradas = [], suenan = [], hora = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "currentTime").get, empezar = AudioBufferSourceNode.prototype.start;
    let es;
    Object.defineProperty(BaseAudioContext.prototype, "currentTime", { get() { return es = hora.call(this); } });
    Object.defineProperty(AudioContext.prototype, "outputLatency", { get() {
      miradas.push({ es, oye: es - 0.1, luce: [...$$(".pista")[0].querySelectorAll("button")].findIndex((b) => b.classList.contains("ahora")) });
      return 0.1;
    } });
    AudioBufferSourceNode.prototype.start = function (t, ...a) {
      const ahora = this.context.currentTime;
      suenan.push({ t, falta: t - ahora, sinMirar: ahora - (miradas.at(-2)?.es ?? -Infinity) });
      return empezar.call(this, t, ...a);
    };
    const r = { puestos: $$(".puesto").length };
    // Con la caja parada, al poner un golpe se oye ya.
    pulsar(paso("Palmas", 1)); await ya(); r.alMomento = [suenan.length, suenan[0].falta < 0.06, paso("Palmas", 1).getAttribute("aria-pressed")];
    // Si se para más de medio segundo, Ñ sigue desde ahí y ya no hay ritmo que medir: entonces, y solo entonces, se mide otra vez.
    let huecos;
    for (let vez = 1; ; vez++) {
      suenan.length = miradas.length = 0;
      pulsar(boton("Tocar")); await hasta(() => miradas.at(-1)?.luce >= 8, "que avance");
      huecos = miradas.slice(1).map((m, i) => m.es - miradas[i].es).sort((x, y) => x - y);
      if (huecos.at(-1) < 0.5 && suenan[0].falta > 0) break;
      if (vez === 4) throw new Error("el equipo se para demasiado para medir el ritmo: " + huecos.at(-1).toFixed(2) + " s");
      pulsar(boton("Parar")); await ya();
    }
    r.aMenudo = huecos[huecos.length >> 1] < 0.1;
    const uno = 60 / 110 / 4, en = (t) => (t - suenan[0].t) / uno, toca = (t) => Math.max(-1, Math.floor(en(t) + 1e-9));
    // Lo que suena va a compás. Tarde solo puede llegar algo si el equipo se ha parado.
    r.aDestiempo = suenan.filter((x) => (x.falta > 0 ? Math.abs(en(x.t) - Math.round(en(x.t))) > 0.01 : x.sinMirar < 0.1));
    // Cada vez que mira, enciende el paso que se está oyendo. Si entre una y otra han pasado dos, el primero no llega a verse; y si estaba parado y aún no lo había programado, lo enciende a la siguiente.
    r.malEncendidos = miradas.slice(2).map(({ luce }, i) => ({ luce, desde: toca(Math.min(miradas[i].es, miradas[i + 1].oye)), hasta: toca(miradas[i + 1].oye) })).filter((x) => x.luce < x.desde || x.luce > x.hasta);
    pulsar(boton("Parar")); await ya(); const n = suenan.length;
    await new Promise((x) => setTimeout(x, 400)); r.parado = [suenan.length === n, $$(".ahora").length, !!boton("Tocar")];
    return r;`);
  assert.deepEqual(r, { puestos: 16, alMomento: [1, true, "true"], aMenudo: true, aDestiempo: [], malEncendidos: [], parado: [true, 0, true] });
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
  writeFileSync(join(dir, "con/publico/cabecera.html"), '<title>Mía</title>\n<meta name="description" content="Una página">\n');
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
  assert.match(readFileSync(join(dir, "con sitio/index.html"), "utf8"), /<title>Mía<\/title>\n<meta name="description" content="Una página">\n<\/head>/);
  assert.ok(!existsSync(join(dir, "con sitio/cabecera.html")));
});

test("lienzos, dibujos, atajos y estilos propios", { timeout: 60_000 }, async () => {
  mkdirSync(join(dir, "dibujos/publico"), { recursive: true });
  writeFileSync(join(dir, "dibujos/publico/mio.css"), "main { color: rgb(1, 2, 3); } canvas { width: 50px; height: 20px; }");
  writeFileSync(join(dir, "dibujos/d.enie"), `usar "ñ/web"
variable pulsado = ""
variable ancho = 10
variable líneas: Lista<Texto> = []
hoja_de_estilo("mio.css")
atajo("ctrl+intro") { pulsado += "a" }
atajo("alt+mayús+f") { pulsado += "b" }
página("D") {
    elemento("main") {
        texto(pulsado).atributo("id", "pulsado")
        lienzo { p =>
            p.color("#ff0000")
            p.rectángulo(0, 0, ancho, p.alto)
            p.color("#0000ff")
            p.línea([(30, 0), (30, 20)], 4)
        }
        elemento("svg") { elemento("path").atributo("d", "M0 0h9").clase("raya") }.atributo("viewBox", "0 0 9 9")
        botón("Más") {
            ancho = 25
            para i in 1..40 { líneas.agregar("línea {i}") }
        }
        grupo { para l en líneas { párrafo(l) } }.atributo("id", "lista").estilo("height", "50px").estilo("overflow", "auto").al_final()
    }
}
`.replace("para i in", "para i en"));
  const s = await servir("dibujos/d.enie");
  await ir(s.url);
  assert.deepEqual(await ev(`
    await hasta(() => $$("canvas")[0], "que se vea");
    const c = $$("canvas")[0], color = (x) => [...c.getContext("2d").getImageData(x * devicePixelRatio, 10 * devicePixelRatio, 1, 1).data].join(), r = {};
    await hasta(() => color(5) === "255,0,0,255", "que se dibuje"); r.antes = [color(20), color(30)];
    const tecla = (key, mas) => document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...mas }));
    tecla("Enter", { ctrlKey: true }); tecla("Enter", {}); tecla("F", { altKey: true, shiftKey: true }); tecla("Enter", { ctrlKey: true, shiftKey: true }); await ya(); r.atajos = document.getElementById("pulsado").textContent;
    r.svg = [$$("svg")[0].namespaceURI, $$(".raya")[0] instanceof SVGPathElement];
    r.estilo = [getComputedStyle($$("main")[0]).color, getComputedStyle(document.body).maxWidth, $$("main").length];
    boton("Más").click(); await hasta(() => color(20) === "255,0,0,255", "que el dibujo cambie solo");
    const l = document.getElementById("lista"); r.alFinal = l.scrollTop > 0 && l.scrollTop + l.clientHeight >= l.scrollHeight - 2;
    return r;`), { antes: ["0,0,0,0", "0,0,255,255"], atajos: "ab", svg: ["http://www.w3.org/2000/svg", true], estilo: ["rgb(1, 2, 3)", "none", 1], alFinal: true });
  await s.parar();
});

test("la interfaz de Ñ en vivo, escrita en Ñ", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/editor/principal.enie"));
  await ir(s.url);
  const r = await ev(`
    localStorage.clear(); const c = () => document.getElementById("codigo"), salida = () => document.getElementById("salida").innerText, r = {};
    await hasta(() => c()?.value.includes("en_vivo"), "que se abra con un ejemplo");
    const pon = async (t) => { c().focus(); c().value = t; c().dispatchEvent(new Event("input", { bubbles: true })); await ya(); };
    const ejecutar = () => { const b = document.getElementById("tocar"); b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click(); }, suenan = () => $$("#bucles li:not(.nada)").map((x) => x.textContent);
    const luces = () => [...CSS.highlights.get("suena")].join("|");
    // Un error, con su línea marcada; al pulsarlo, el cursor va allí, y al corregir se quita.
    await pon('mostrar(1)\\nmostra(2)'); ejecutar(); await hasta(() => salida().includes("Línea 2"), "que dé el error");
    r.error = [salida().split("\\n")[0], $$("#numeros .mal").map((x) => x.textContent).join()];
    boton("Línea 2").click(); await ya(); r.cursor = [c().selectionStart, document.activeElement === c()];
    await pon('mostrar("hola")\\nmostrar(2)'); r.corregido = [salida(), $$("#numeros .mal").length];
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true })); await hasta(() => salida() === "hola\\n2", "que se ejecute con el atajo");
    r.colores = $$("#pintado .funcion").map((x) => x.textContent).join();
    // Música: el bucle aparece, el código se ilumina, las notas se dibujan y los pulsos corren.
    await pon('usar "ñ/música"\\nen_vivo "a" {\\n  nota(Do4, 0.5)\\n  esperar(0.5)\\n}'); ejecutar();
    await hasta(() => suenan().join() === "a" && luces() === "nota(Do4, 0.5)" && $$("#pulsos .ya").length === 1, "que suene y se vea");
    const n = document.getElementById("notas"); await hasta(() => { const d = n.getContext("2d").getImageData(0, 0, n.width, n.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 250 && d[i + 1] > 250 && d[i + 3] > 200) return true; return false; }, "que se dibuje la nota");
    // Una versión que falla al sonar avisa, y sigue la anterior.
    await pon(c().value.replace("nota(Do4", "nota([1][n]").replace('en_vivo "a"', 'constante n = 5\\nen_vivo "a"')); ejecutar(); await hasta(() => salida().includes("En «a»"), "que falle el bucle"); r.fallo = salida().replace(/\\s+/g, " ").trim(); r.sigue = suenan();
    document.getElementById("parar").click(); await hasta(() => !suenan().length && luces() === "" && !$$("#pulsos .ya").length, "que pare");
    // Dar formato, deshacer y elegir un ejemplo.
    await pon("si verdadero{\\nmostrar( 1 )\\n}"); boton("Dar formato").click(); await ya(); r.formato = c().value; document.execCommand("undo"); await ya(); r.deshecho = c().value;
    elegir("Ejemplo", "Solo lenguaje"); await ya(); r.ejemplo = [c().value.includes("Producto"), campo("Ejemplo").selectedOptions[0].textContent];
    $$("#ver-notas")[0].click(); await ya(); r.notas = $$("#notas").length;
    return r;`);
  assert.deepEqual(r, {
    error: ["Línea 2 No existe la función «mostra»", "2"], cursor: [11, true], corregido: ["", 0], colores: "mostrar,mostrar",
    fallo: r.fallo, sigue: ["a"], formato: "si verdadero {\n    mostrar(1)\n}\n", deshecho: "si verdadero{\nmostrar( 1 )\n}", ejemplo: [true, "Elige uno"], notas: 0,
  });
  assert.match(r.fallo, /^Línea 4 En «a»: .*5.*Sigue sonando la versión anterior$/);
  // Recuerda el código y si se ven las notas.
  await ir(s.url);
  assert.deepEqual(await ev(`await hasta(() => document.getElementById("codigo"), "que se vea"); const r = [document.getElementById("codigo").value.includes("Producto"), $$("#notas").length]; localStorage.clear(); return r;`), [true, 0]);
  // Lo que se escribió en la versión anterior, que no guardaba en JSON, también se recupera.
  await ev(`localStorage.setItem("enie:codigo", 'mostrar("de antes")'); localStorage.setItem("enie:ver-notas", "no");`);
  await ir(s.url);
  assert.deepEqual(await ev(`await hasta(() => document.getElementById("codigo"), "que se vea"); const r = [document.getElementById("codigo").value, !!document.getElementById("enie-error")]; localStorage.clear(); return r;`), ['mostrar("de antes")', false]);
  // A quien pide menos movimiento no se le enseñan las notas pasando, ni el botón para verlas.
  await ir(s.url, true);
  assert.deepEqual(await ev(`await hasta(() => document.getElementById("notas"), "que se vea"); return ["notas", "ver-notas", "codigo"].map((i) => document.getElementById(i).offsetHeight > 0);`), [false, false, true]);
  await s.parar();
});

test("el tutorial: se sigue paso a paso, y el programa de quien lo usa no se toca", { timeout: 60_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/editor/principal.enie"));
  await ir(s.url);
  assert.deepEqual(await ev(`
    localStorage.clear(); const r = {}, c = () => document.getElementById("codigo"), salida = () => document.getElementById("salida").innerText, id = (i) => document.getElementById(i);
    await hasta(() => c()?.value.includes("Aprender"), "que se abra, y hable del tutorial");
    const pon = async (t) => { c().focus(); c().value = t; c().dispatchEvent(new Event("input", { bubbles: true })); await ya(); }, pulsa = async (t) => { boton(t).click(); await ya(); await ya(); };
    const cual = () => document.querySelector("#leccion h2").textContent + "|" + campo("Lección").selectedOptions[0].textContent;
    await pon('mostrar("lo mío")');
    id("aprender").click(); await hasta(() => id("leccion"), "que se abra"); r.primera = [cual(), c().value, boton("Anterior").disabled, $$("#leccion code").length > 0, $$("#bucles").length];
    await pulsa("Siguiente"); r.segunda = cual();
    // Lo que se escribe en una lección sigue ahí al volver, y se puede dejar como estaba o ver cómo era.
    await pon("nota(La3)"); await pulsa("Anterior"); await pulsa("Siguiente"); r.sigue = c().value;
    await pulsa("Ver una solución"); r.solucion = [c().value.includes("Do5"), boton("Ver una solución").disabled];
    await pulsa("Empezar de nuevo"); r.nuevo = [c().value.includes("Do5"), c().value.includes("Sol4"), boton("Empezar de nuevo").disabled];
    // La de los errores: se ve el fallo, y al pasar a otra ya no está.
    await pulsa("Siguiente"); id("tocar").click(); await hasta(() => salida().includes("Línea 4"), "que falle"); await pulsa("Siguiente"); r.limpia = salida();
    r.guardado = JSON.parse(localStorage.getItem("enie:código"));
    await pulsa("Salir"); r.vuelta = [c().value, !!id("leccion"), !!id("bucles")];
    // Lo que sonaba en una lección calla al salir.
    id("aprender").click(); await hasta(() => id("leccion"), "que se abra otra vez"); r.donde = cual();
    elegir("Lección", "En vivo"); await ya(); id("tocar").click(); await hasta(() => $$("#pulsos .ya").length === 1, "que suene"); await pulsa("Salir"); await hasta(() => !$$("#pulsos .ya").length, "que calle");
    // Elegir un ejemplo también sale del tutorial.
    id("aprender").click(); await hasta(() => id("leccion"), "que se abra"); elegir("Lección", "Tu canción"); await ya(); r.ultima = [!!boton("Siguiente"), cual()];
    elegir("Ejemplo", "Solo lenguaje"); await ya(); await ya(); r.ejemplo = [!!id("leccion"), c().value.includes("Producto")];
    return r;`), {
    primera: ["Lección 1 de 17|Tu primer sonido", 'usar "ñ/música"\n\nnota(Do4)\n', true, true, 0], segunda: "Lección 2 de 17|Una detrás de otra", sigue: "nota(La3)", solucion: [true, true], nuevo: [false, true, true],
    limpia: "", guardado: 'mostrar("lo mío")', vuelta: ['mostrar("lo mío")', false, true], donde: "Lección 4 de 17|Más sobre cada nota", ultima: [false, "Lección 17 de 17|Tu canción"], ejemplo: [false, true],
  });
  await s.parar();
});

test("la ayuda al escribir: sugiere, completa y explica, y no estorba", { timeout: 60_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/editor/principal.enie"));
  await ir(s.url);
  assert.deepEqual(await ev(`
    localStorage.clear(); const r = {}, c = () => document.getElementById("codigo"), caja = () => document.querySelector(".sugerencias"), nota = () => document.querySelector(".nota-ayuda"), ve = () => !caja().hidden;
    await hasta(() => c(), "que se abra");
    const pon = async (t) => { c().focus(); c().value = t; c().setSelectionRange(t.length, t.length); c().dispatchEvent(new Event("input", { bubbles: true })); await ya(); };
    const teclea = (t) => { for (const x of t) document.execCommand("insertText", false, x); };
    const tecla = (key, mas = {}) => { const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mas }); c().dispatchEvent(e); return e.defaultPrevented; };
    const nombres = () => [...caja().querySelectorAll("li")].map((x) => x.textContent), marcada = () => caja().querySelector('[aria-selected="true"]').textContent, I = 'usar "ñ/música"\\n';
    const fin = () => c().value.slice(c().value.indexOf("\\n") + 1).slice(0), donde = () => c().value.slice(0, c().selectionStart).split("\\n").at(-1);
    // Con una letra no sale nada; con dos, sí. Intro elige, y el cursor queda entre los paréntesis.
    await pon(I); teclea("e"); r.una = ve(); teclea("s"); r.dos = [ve(), nombres().slice(0, 2), caja().querySelector(".detalle").textContent.includes("Deja pasar"), c().getAttribute("aria-activedescendant") === caja().querySelector("li").id];
    const cajaEn = caja().getBoundingClientRect(), campoEn = c().getBoundingClientRect(); r.cerca = cajaEn.top > campoEn.top && cajaEn.left >= campoEn.left && cajaEn.right <= innerWidth && cajaEn.bottom <= innerHeight;
    tecla("Enter"); r.intro = [ve(), fin(), donde()];
    // Deshacer quita lo que se ha completado de una vez.
    document.execCommand("undo"); r.deshace = fin();
    // Con las flechas se recorre, Escape cierra, y el tabulador elige.
    await pon(I); teclea("to"); const antes = marcada(); tecla("ArrowDown"); r.baja = marcada() !== antes; tecla("ArrowUp"); r.sube = marcada() === antes; r.esc = [tecla("Escape"), ve()];
    tecla(" ", { ctrlKey: true }); r.aMano = ve(); tecla("Tab"); r.tab = fin();
    // Un en_vivo llega con su bloque.
    await pon(I + "si verdadero {\\n    "); teclea("en_v"); tecla("Tab"); r.bloque = [fin(), donde()];
    // En un texto, lo que vale ahí.
    await pon(I + "nota(Do4, sinte: "); teclea('"'); r.comillas = [ve(), nombres().includes("piano"), nombres().includes("nota")]; teclea("camp"); tecla("Tab"); r.texto = fin();
    // Quien ya ha escrito el nombre entero y pulsa Intro quiere otra línea.
    await pon(I + "constante nube = 1\\nconstante nubes = 2\\nvariable x = "); teclea("nube"); r.entero = [ve(), tecla("Enter"), ve(), c().value.endsWith("= nube\\n")];
    // No sale al inventar un nombre, ni en un comentario, ni al seguir una lección o cambiar de programa.
    await pon(I + "constante "); teclea("not"); r.nuevo = ve(); await pon(I + "// "); teclea("nota"); r.comentario = ve();
    await pon(I); teclea("no"); const salia = ve(); document.getElementById("aprender").click(); await ya(); await ya(); r.leccion = [salia, ve()]; document.getElementById("aprender").click(); await ya();
    // Los métodos, tras el punto; y al borrar se vuelve a filtrar.
    await pon('constante l = [1]\\nmostrar(l'); teclea("."); r.punto = [ve(), nombres().includes("longitud")]; teclea("inv"); const pocos = nombres().length; document.execCommand("delete"); document.execCommand("delete"); r.borra = [pocos, nombres().length > pocos, ve()]; tecla("Escape");
    // Una ventana oculta no avisa de que se ha desplazado: se le dice.
    // Abajo del todo, el editor se desplaza al escribir, y la lista va con él. Y un móvil puede poner la palabra de golpe.
    await pon(I + "mostrar(1)\\n".repeat(60)); const marco = c().closest(".editor"), desplaza = (y) => { marco.scrollTop = y; marco.dispatchEvent(new Event("scroll")); }; document.execCommand("insertText", false, "toc"); desplaza(marco.scrollHeight);
    const linea = [...document.querySelectorAll("#pintado *")].at(-1).getBoundingClientRect(), lista = caja().getBoundingClientRect(); r.abajo = [ve(), nombres()[0], Math.min(Math.abs(lista.top - linea.bottom), Math.abs(lista.bottom - linea.top)) < 60]; desplaza(0); r.lejos = ve();
    // F1 explica lo que hay en el cursor. Y con el ratón encima, también.
    await pon(I + "esperar(1)"); c().setSelectionRange(I.length + 2, I.length + 2); tecla("F1"); r.f1 = nota().textContent.includes("Deja pasar esos pulsos"); tecla("Shift"); r.calla = nota().textContent;
    const p = document.getElementById("pintado").getBoundingClientRect(), alto = parseFloat(getComputedStyle(document.getElementById("pintado")).lineHeight);
    // Un desplazamiento de antes puede avisar tarde, y entonces la ayuda se calla: como haría una persona, se vuelve a mover el ratón.
    const explica = () => nota().textContent.includes("Deja pasar"); let movido = 0, veces = 0;
    await hasta(() => { if (!explica() && Date.now() - movido > 1000) { movido = Date.now(); c().dispatchEvent(new PointerEvent("pointermove", { clientX: p.left + 30 + (veces++ % 2) * 6, clientY: p.top + 10 + alto * 1.5, pointerType: "mouse", bubbles: true })); } return explica(); }, "que lo explique con el ratón"); c().dispatchEvent(new PointerEvent("pointerleave")); r.sale = nota().textContent;
    return r;`), {
    una: false, dos: [true, ["esperar", "esperar_a"], true, true], cerca: true, intro: [false, "esperar()", "esperar("], deshace: "es", baja: true, sube: true, esc: [true, false], aMano: true, tab: "tocar()",
    bloque: ['si verdadero {\n    en_vivo "" {\n        \n    }', '    en_vivo "'], comillas: [true, true, false], texto: 'nota(Do4, sinte: "campana', entero: [true, true, false, true], nuevo: false, comentario: false, leccion: [true, false],
    punto: [true, true], borra: [1, true, true], abajo: [true, "tocar", true], lejos: false, f1: true, calla: "", sale: "",
  });
  await s.parar();
});

test("en un móvil: cabe todo, y al escribir quedan el código, las teclas que faltan y los errores", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/editor/principal.enie"));
  const pon = `const c = document.getElementById("codigo"); const pon = async (t, en = t.length) => { c.value = t; c.dispatchEvent(new Event("input", { bubbles: true })); c.setSelectionRange(en, en); await ya(); };`;
  const tocar = async (que: string) => { await pedir({ dedo: await ev(`const r = (${que}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];`) }); await ev("await ya();"); };
  const tecla = async (n: string) => { const q = `document.querySelector('.teclas [aria-label="${n}"]')`; await ev(`${q}.scrollIntoView({ inline: "nearest", block: "nearest" }); await ya();`); await tocar(q); };
  try {
    await pedir({ movil: [360, 740] });
    await ir(s.url);
    assert.deepEqual(await ev(`localStorage.clear(); await hasta(() => document.getElementById("codigo"), "que se abra");
      const fuera = $$("button, select").filter((b) => b.offsetParent).filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 0.5; }).map((b) => b.id || b.textContent);
      return { dedos: matchMedia("(pointer: coarse)").matches, fuera, ancho: document.documentElement.scrollWidth, foco: document.activeElement.id, teclas: $$(".teclas").length };`),
    { dedos: true, fuera: [], ancho: 360, foco: "", teclas: 0 });

    // Sale el teclado: queda menos alto, y se sigue viendo la línea en la que se estaba.
    await ev(`${pon} await pon(Array.from({ length: 40 }, (_, i) => "mostrar(" + i + ")").join("\\n")); c.focus();`);
    await pedir({ movil: [360, 420] });
    const r = await ev(`await hasta(() => $$(".teclas button").length, "que salgan las teclas"); await new Promise((x) => setTimeout(x, 100));
      const ve = (q) => !!document.querySelector(q)?.offsetParent, e = document.querySelector(".editor");
      return { barra: ve(".barra"), salida: ve("#salida"), tocar: ve("#tocar"), editor: e.clientHeight > 250, cursor: e.scrollTop > 0 && e.scrollTop + e.clientHeight >= 39 * 24, dentro: document.querySelector("footer").getBoundingClientRect().bottom <= innerHeight };`);
    assert.deepEqual(r, { barra: false, salida: false, tocar: true, editor: true, cursor: true, dentro: true });

    // Cada tecla, con el dedo: escribe y no se pierde el foco.
    const queda = () => ev(`const c = document.getElementById("codigo"); return c.value.slice(0, c.selectionStart) + "|" + c.value.slice(c.selectionEnd) + (document.activeElement === c ? "" : " SIN FOCO");`);
    const todo = () => ev(`return document.getElementById("codigo").value;`);
    await ev(`${pon} await pon('en_vivo "a"');`);
    await tecla("Llaves"); assert.equal(await queda(), 'en_vivo "a" {\n    |\n}');
    await pedir({ teclado: "nota" }); await tecla("Paréntesis"); assert.equal(await queda(), 'en_vivo "a" {\n    nota(|)\n}');
    await tecla("Cursor a la derecha"); assert.equal(await queda(), 'en_vivo "a" {\n    nota()|\n}');
    await tecla("Cursor a la izquierda"); assert.equal(await queda(), 'en_vivo "a" {\n    nota(|)\n}');
    await ev(`${pon} await pon('mostrar("hola ")', 14);`); await tecla("Llaves"); assert.equal(await queda(), 'mostrar("hola {|}")');
    await ev(`${pon} await pon("mostrar(x)"); c.setSelectionRange(8, 9);`); await tecla("Comillas"); assert.equal(await todo(), 'mostrar("x")');
    await tecla("Deshacer"); assert.equal(await todo(), "mostrar(x)");

    // Un salto de línea que no dice qué tecla es también sangra.
    assert.equal(await ev(`${pon} await pon("si verdadero {"); const e = new InputEvent("beforeinput", { inputType: "insertLineBreak", bubbles: true, cancelable: true }); c.dispatchEvent(e); return [e.defaultPrevented, c.value].join();`), "true,si verdadero {\n    ");

    // Las comillas de «usar» abren las sugerencias, y se elige una con el dedo.
    await ev(`${pon} await pon("usar ");`); await tecla("Comillas");
    await ev(`await hasta(() => $$(".sugerencias li").length && !document.querySelector(".sugerencias").hidden, "que sugiera");`);
    const primera = await ev(`return $$(".sugerencias li")[0].textContent;`);
    await tocar(`$$(".sugerencias li")[0]`); assert.equal(await queda(), `usar "${primera}|"`);

    // Ejecutar no quita el teclado, y si hay un error se ve.
    await ev(`${pon} await pon("mostra(1)");`); await tocar(`document.getElementById("tocar")`);
    assert.deepEqual(await ev(`await hasta(() => document.querySelector("#salida .error")?.offsetParent, "que se vea el error"); return [document.activeElement.id, $$(".teclas").length];`), ["codigo", 1]);

    // Al guardar el teclado, todo vuelve a su sitio.
    await pedir({ movil: [360, 740] });
    assert.deepEqual(await ev(`await hasta(() => !$$(".teclas").length, "que se vayan las teclas"); return [!!document.querySelector(".barra").offsetParent, !!document.querySelector("#salida").offsetParent];`), [true, true]);
  } finally { await pedir({ movil: null }); }
  await s.parar();
});

test("una página no ejecuta código que llegue en un dato, ni el de otros sitios", { timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "segura.enie"), `usar "ñ/web"
usar "ñ/música"
usar "js" como js
variable malo = "<img src=x onerror=robado()>"
variable dice: Lista<Texto> = []
función intento(bloque: () => Elemento) { intentar { bloque() } capturar e { dice.agregar(e.mensaje) } }
página("Segura") {
    dice = []
    párrafo(malo).ayuda(malo)
    para d en ["javascript:robado()", "java\\nscript:robado()", " \\tJaVaScRiPt:robado()", "{js.String.fromCharCode(1)}javascript:robado()", "data:text/html,<script>robado()</script>"] {
        intento(() => enlace("x", d))
        intento(() => elemento("a", "y").atributo("href", d))
        intento(() => elemento("iframe").atributo("src", d))
        intento(() => elemento("button", "z").atributo("formaction", d))
    }
    intento(() => texto("x").atributo("onclick", "robado()"))
    intento(() => elemento("iframe").atributo("srcdoc", malo))
    para d en ["https://ejemplo.es/a?b=c", "#otra", "carpeta/pagina.html", "mailto:ana@ejemplo.es", "whatsapp://send"] { enlace("bueno", d).clase("bueno") }
    imagen("data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=", "punto")
    botón("Suena") { en_vivo "a" { nota(Do4)\n esperar(1) } }
    elemento("output", dice.longitud())
}
`);
  writeFileSync(join(dir, "segura_servidor.enie"), `usar "ñ/servidor"\nservir_página("/", "segura.enie")\nescuchar(0)\n`);
  const s = enie("segura_servidor.enie");
  await new Promise<void>((bien, mal) => { const t = Date.now(), mirar = () => (/localhost:\d+/.test(s.salida()) ? bien() : Date.now() - t > 20_000 ? mal(new Error(s.salida())) : setTimeout(mirar, 20)); mirar(); });
  await ir(/http:\/\/localhost:\d+/.exec(s.salida())![0]);
  assert.deepEqual(await ev(`await hasta(() => document.querySelector("output"), "que se vea"); const r = {}; window.robos = 0; window.robado = () => { window.robos++; };
    r.rechazadas = document.querySelector("output").textContent; r.buenos = $$(".bueno").length; r.texto = $$("p")[0].textContent; r.imagenes = $$("img").length;
    // Aunque alguien lograse meter HTML, el navegador no lo ejecuta, ni carga programas de fuera.
    const d = document.createElement("div"); document.body.append(d); d.innerHTML = '<img src="no-existe" onerror="robado()"><a href="javascript:robado()">pulsa</a>'; d.querySelector("a").click();
    const g = document.createElement("script"); g.textContent = "robado()"; document.body.append(g);
    r.fuera = await new Promise((bien) => { document.addEventListener("securitypolicyviolation", (e) => { if (e.blockedURI.startsWith("https://ejemplo.invalid")) bien(e.effectiveDirective); }); const f = document.createElement("script"); f.src = "https://ejemplo.invalid/x.js"; document.body.append(f); });
    await new Promise((x) => setTimeout(x, 200)); r.robos = window.robos;
    // Y la música, que usa un reloj aparte, sigue funcionando.
    let sonadas = 0; const antes = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { sonadas++; return antes.apply(this, a); };
    boton("Suena").click(); await hasta(() => sonadas > 1, "que el bucle siga"); return r;`),
  { rechazadas: "22", buenos: 5, texto: "<img src=x onerror=robado()>", imagenes: 1, fuera: "script-src-elem", robos: 0 });
  s.p.kill("SIGKILL");
  await s.fin;
});

test("compartir un programa: va en el enlace, no pisa el de quien lo abre y avisa si puede ser peligroso", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/editor/principal.enie"));
  await ir(s.url);
  const pon = `const c = () => document.getElementById("codigo"); const pon = async (t) => { c().value = t; c().dispatchEvent(new Event("input", { bubbles: true })); await ya(); }; const salida = () => document.getElementById("salida").innerText, mio = () => JSON.parse(localStorage.getItem("enie:código")); const tocar = () => document.getElementById("tocar").click();`;
  const r = await ev(`${pon} await hasta(() => c()?.value, "que se abra"); localStorage.clear();
    let copiado; navigator.clipboard.writeText = async (t) => { copiado = t; };
    await pon('mostrar("¡Olé!")'); boton("Compartir").click(); await hasta(() => copiado && salida().includes("Enlace copiado"), "que lo copie");
    const r = { enlace: copiado };
    await pon('mostrar("lo mío")'); r.mio = mio();
    // Como si se pulsara el enlace con el editor ya abierto.
    location.href = copiado; await hasta(() => c().value === 'mostrar("¡Olé!")', "que se vea el compartido");
    r.aviso = document.querySelector(".de-fuera").innerText.includes("El tuyo sigue guardado");
    await pon('mostrar("tocado")'); r.sigue = mio();
    return r;`);
  assert.ok(r.enlace.startsWith(`${s.url}/#programa=`), r.enlace);
  assert.deepEqual([r.mio, r.aviso, r.sigue], ['mostrar("lo mío")', true, 'mostrar("lo mío")']);
  // Al recargar sigue lo que se había cambiado, y se puede volver a lo propio.
  await ir("about:blank");
  await ir(r.enlace);
  assert.deepEqual(await ev(`${pon} await hasta(() => c()?.value === 'mostrar("tocado")', "que siga lo cambiado"); boton("Volver al mío").click(); await hasta(() => c().value === 'mostrar("lo mío")', "lo propio"); return [$$(".de-fuera").length, location.hash];`), [0, ""]);

  // Con JavaScript, pregunta antes: si no, no se ejecuta ni se guarda.
  const peligro = `${s.url}/#${await empaquetar('usar "js" como js\njs.document.title = "robado"\nmostrar("hecho")')}`;
  assert.deepEqual(await ev(`${pon} const r = []; let preguntas = 0, si = false; window.confirm = () => { preguntas++; return si; };
    location.href = ${JSON.stringify(peligro)}; await hasta(() => c().value.includes("robado"), "el peligroso");
    tocar(); await hasta(() => preguntas === 1, "que pregunte"); await new Promise((x) => setTimeout(x, 300)); r.push(document.title, salida());
    boton("Quedarme este").click(); await hasta(() => preguntas === 2, "que pregunte otra vez"); await ya(); r.push(mio(), $$(".de-fuera").length);
    si = true; tocar(); await hasta(() => salida() === "hecho", "que se ejecute"); r.push(document.title, preguntas);
    boton("Quedarme este").click(); await hasta(() => !$$(".de-fuera").length, "quedárselo"); r.push(mio().includes("robado"), preguntas);
    return r;`), ["Ñ en vivo", "", 'mostrar("lo mío")', 1, "robado", 3, true, 3]);

  // Un enlace cortado lo dice y deja lo que había.
  assert.deepEqual(await ev(`${pon} const antes = c().value; location.hash = "programa=abc"; await hasta(() => salida().includes("no está entero"), "que lo diga"); return [c().value === antes, $$(".de-fuera").length];`), [true, 0]);
  assert.equal(await ev(`location.hash = "aprender"; await hasta(() => document.getElementById("leccion"), "el tutorial"); localStorage.clear(); return boton("Aprender").getAttribute("aria-pressed");`), "true");
  await s.parar();
});

test("la portada: suena, lleva al editor con lo escrito y sus ejemplos valen", { timeout: 60_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/portada/portada.enie"));
  await ir(s.url);
  const r = await ev(`await hasta(() => boton("Tocar"), "que se vea"); const c = document.getElementById("codigo"), r = { foco: document.activeElement.id, vacia: c.value[0] }, seguir = () => $$("a").find((a) => a.textContent === "Seguir en el editor").getAttribute("href");
    r.antes = seguir();
    boton("Tocar").click(); await hasta(() => boton("Tocar los cambios"), "que suene"); boton("Parar").click(); await hasta(() => boton("Tocar"), "que pare");
    c.value = "mostra(1)"; c.dispatchEvent(new Event("input", { bubbles: true })); await hasta(() => seguir().includes("#programa="), "el enlace"); r.enlace = seguir();
    boton("Tocar").click(); await hasta(() => document.querySelector(".fallo"), "el error"); r.fallo = document.querySelector(".fallo").textContent; r.mal = $$("#numeros .mal").length;
    r.imagenes = $$("img").every((i) => i.alt && i.complete && i.naturalWidth); r.ejemplo = document.querySelector("main > pre").textContent; return r;`);
  assert.deepEqual({ ...r, enlace: "", ejemplo: "" }, { foco: "", vacia: "u", antes: "editor/", enlace: "", fallo: "Línea 1: No existe la función «mostra»", mal: 1, imagenes: true, ejemplo: "" });
  assert.equal(new URL(r.enlace).pathname, "/editor/");
  assert.equal(await desempaquetar(new URL(r.enlace).hash.slice(1)), "mostra(1)");
  writeFileSync(join(dir, "de_la_portada.enie"), r.ejemplo);
  const e = enie("revisar", "de_la_portada.enie");
  assert.equal(await e.fin, 0, e.salida());
  await s.parar();
});

test("Ñ Studio: mover un bloque cambia el código, y cambiar el código mueve el bloque", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/estudio/estudio.enie"));
  const AQUI = `const c = () => document.getElementById("codigo"), bloques = () => $$(".bloque").map((b) => b.getAttribute("aria-label")), dice = () => document.querySelector(".dice").textContent, cual = (t) => $$(".bloque").find((b) => b.getAttribute("aria-label").startsWith(t));
    const canta = (t) => c().value.includes(t);`;
  const donde = (que: string) => ev(`${AQUI} const r = (${que}).getBoundingClientRect(); return [r.x, r.y, r.width, r.height];`) as Promise<[number, number, number, number]>;
  /** Con un ratón de verdad: coge por un punto del bloque y lo lleva tantos píxeles más allá. */
  const arrastrar = async (que: string, dx: number, dy = 0, borde = false) => {
    const [x, y, w, h] = await donde(que), a = x + (borde ? w - 4 : 20), b = y + h / 2;
    await pedir({ raton: [["mousePressed", a, b], ...[0.3, 0.6, 1].map((n) => ["mouseMoved", a + dx * n, b + dy * n]), ["mouseReleased", a + dx, b + dy]] });
    await ev("await ya(); await ya();");
  };
  try {
    await pedir({ movil: [1280, 800, false] });
    await ir(s.url);
    const antes = await ev(`localStorage.clear(); ${AQUI} await hasta(() => $$(".bloque").length === 5, "que se vea la canción"); return c().value;`) as string;
    assert.deepEqual(await ev(`${AQUI} return [bloques(), $$(".rótulo .nombre").map((x) => x.textContent)];`), [
      ["ritmo, del compás 3 al 12", "bajo, del compás 5 al 12", "melodía, del compás 7 al 8", "melodía, del compás 11 al 12", "colchón, del compás 1 al 12"], ["Batería", "Bajo", "Melodía", "Fondo"],
    ]);

    // Mover y alargar: en el código cambian esos números, y nada más.
    await arrastrar(`cual("ritmo")`, -88);
    let codigo = antes.replace("bloque(ritmo, compás: 3, dura: 10)", "bloque(ritmo, compás: 1, dura: 10)");
    assert.equal(await ev(`return document.getElementById("codigo").value;`), codigo);
    await arrastrar(`cual("ritmo")`, 88, 0, true);
    codigo = codigo.replace("bloque(ritmo, compás: 1, dura: 10)", "bloque(ritmo, compás: 1, dura: 12)");
    assert.equal(await ev(`return document.getElementById("codigo").value;`), codigo);
    // Encima de otro no se puede; en un hueco de otra pista, sí.
    await arrastrar(`cual("melodía, del compás 7")`, 0, -64);
    assert.deepEqual(await ev(`${AQUI} return [c().value === ${JSON.stringify(codigo)}, dice()];`), [true, "Ahí ya hay otro bloque"]);
    await arrastrar(`cual("melodía, del compás 7")`, 44 * 6, -128);
    assert.deepEqual(await ev(`${AQUI} return [bloques()[0], bloques()[1], $$(".elegido").map((b) => b.getAttribute("aria-label")), /pista\\("Batería", \\[\\n        bloque\\(ritmo, compás: 1, dura: 12\\),\\n        bloque\\(melodía, compás: 13, dura: 2\\),\\n    \\]\\)/.test(c().value)];`), ["ritmo, del compás 1 al 12", "melodía, del compás 13 al 14", ["melodía, del compás 13 al 14"], true]);

    // Con el teclado: mover, alargar y quitar.
    assert.deepEqual(await ev(`${AQUI} cual("melodía, del compás 13").focus(); await ya(); const t = async (key) => { document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); await ya(); };
      const r = []; await t("ArrowRight"); r.push(bloques()[1]); await t("+"); r.push(bloques()[1]); await t("Delete"); r.push(bloques().length); return r;`), ["melodía, del compás 14 al 15", "melodía, del compás 14 al 16", 4]);

    // Y al revés: lo que se escribe se ve. Si no se puede mover, se dice, y vuelve al arreglarlo.
    assert.deepEqual(await ev(`${AQUI} const pon = async (t) => { c().value = t; c().dispatchEvent(new Event("input", { bubbles: true })); await ya(); }, era = c().value, r = [];
      await pon(era.replace("bloque(bajo, compás: 5, dura: 8)", "bloque(bajo, compás: 2, dura: 3)")); r.push(cual("bajo").getAttribute("aria-label"), cual("bajo").style.left, cual("bajo").style.width);
      await pon(era.replace("compás: 5,", "compás: 4 + 1,")); r.push($$(".bloque").length, !!document.querySelector(".aviso")); await pon(era); r.push($$(".bloque").length); return r;`), ["bajo, del compás 2 al 4", "44px", "132px", 0, true, 4]);

    // Sonando, los cambios entran sin parar la música, y un error se dice con su línea.
    assert.deepEqual(await ev(`${AQUI} boton("Tocar").click(); await hasta(() => boton("Volver a tocar"), "que suene"); return boton("Parar").disabled;`), false);
    await arrastrar(`cual("bajo")`, 44);
    assert.deepEqual(await ev(`${AQUI} await new Promise((x) => setTimeout(x, 200)); const r = [!!boton("Volver a tocar"), canta("bloque(bajo, compás: 6, dura: 8)")]; boton("Parar").click(); await hasta(() => boton("Tocar"), "que pare");
      const era = c().value; c().value = era.replace("esperar(8)", "esperr(8)"); c().dispatchEvent(new Event("input", { bubbles: true })); boton("Tocar").click(); await hasta(() => dice().includes("esperr"), "el error"); r.push(/^Línea \\d+/.test(dice()), $$("#numeros .mal").length); c().value = era; c().dispatchEvent(new Event("input", { bubbles: true })); return r;`), [true, true, true, 1]);

    // Los mandos de la pista elegida: se oyen al moverlos, y el código cambia al soltarlos. Todo se puede deshacer.
    assert.deepEqual(await ev(`${AQUI} const r = [], era = c().value, mueve = async (que, x, suelta) => { const d = $$("input[type=range]").find((i) => i.closest("label").textContent.startsWith(que)); d.value = x; d.dispatchEvent(new Event("input", { bubbles: true })); await ya(); if (suelta) { d.dispatchEvent(new Event("change", { bubbles: true })); await ya(); } };
      boton("Batería").click(); await ya(); const linea = () => c().value.split("canción([")[1].split("\\n").filter((l) => /^    (pista|\\])/.test(l))[1];
      await mueve("Volumen", "0.5"); r.push($$("label").some((l) => l.textContent === "Volumen: 50 %"), c().value === era); await mueve("Volumen", "0.5", true); r.push(linea());
      await mueve("Lado", "-0.3", true); await mueve("Eco", "0.2", true); r.push(linea(), $$("label").some((l) => l.textContent === "Lado: 30 % izquierda"));
      boton("Callar").click(); await ya(); r.push(linea(), $$(".apagado").length);
      const n = document.querySelector("fieldset input:not([type=range])"); n.value = "Ritmos"; n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); await ya(); r.push(canta('pista("Ritmos", ['));
      n.value = "Bajo"; n.dispatchEvent(new Event("change", { bubbles: true })); await ya(); r.push(dice(), c().value.split('pista("Bajo"').length);
      for (let i = 0; i < 5; i++) { boton("Deshacer").click(); await ya(); } r.push(c().value === era); boton("Rehacer").click(); await ya(); r.push(linea()); boton("Deshacer").click(); await ya();
      // Escuchar una sola no cambia la canción.
      $$(".teclas button")[3].click(); await ya(); r.push(c().value === era, $$(".apagado").length); $$(".teclas button")[3].click(); await ya(); r.push($$(".apagado").length); return r;`), [
      true, true, "    ], volumen: 0.5),", "    ], volumen: 0.5, lado: -0.3, eco: 0.2),", true, "    ], volumen: 0.5, lado: -0.3, eco: 0.2, callada: verdadero),", 1, true, "Ya hay una pista que se llama «Bajo»", 2, true, "    ], volumen: 0.5),", true, 3, 0,
    ]);

    // Varias canciones: cada una con su nombre, y todas siguen ahí al volver.
    const despues = await ev(`${AQUI} const r = [], abre = async () => { if (!$$(".desplegado").length) { document.querySelector(".cuál").click(); await ya(); } }, nombre = () => document.querySelector(".cuál").textContent, era = c().value, manda = async (t) => { await abre(); boton(t).click(); await ya(); await ya(); };
      r.push(nombre()); await manda("Nueva"); r.push(nombre(), bloques().join(), boton("Deshacer").disabled);
      await abre(); const n = document.querySelector(".desplegado input"); n.value = "Mi primera canción"; n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); await ya(); r.push(nombre());
      await manda("Duplicar"); r.push(nombre()); c().value = c().value.replace("tempo(120)", "tempo(90)"); c().dispatchEvent(new Event("input", { bubbles: true })); await ya();
      await abre(); r.push($$(".desplegado li").map((x) => x.textContent).join("|")); $$(".desplegado li button")[0].click(); await ya(); r.push(nombre(), c().value === era, $$(".desplegado").length);
      let pregunta; window.confirm = (t) => { pregunta = t; return true; }; await abre(); $$(".desplegado li button")[1].click(); await ya(); await manda("Borrar"); r.push(pregunta, nombre(), canta("tempo(90)")); return r;`);
    assert.deepEqual(despues, ["Mi primera canción ▾", "Canción nueva ▾", "ritmo, del compás 1 al 4", true, "Mi primera canción 2 ▾", "Mi primera canción 2 2 ▾", "Mi primera canción|Mi primera canción 2|Mi primera canción 2 2", "Mi primera canción ▾", true, 0, "¿Borrar «Mi primera canción 2»? No se puede recuperar.", "Mi primera canción 2 2 ▾", true]);
    await ir("about:blank");
    await ir(s.url);
    assert.deepEqual(await ev(`${AQUI} await hasta(() => $$(".bloque").length, "que vuelva"); const r = [document.querySelector(".cuál").textContent, canta("tempo(90)")]; document.querySelector(".cuál").click(); await ya(); r.push($$(".desplegado li").length); $$(".desplegado li button")[0].click(); await ya(); r.push($$(".bloque").length); return r;`), ["Mi primera canción 2 2 ▾", true, 2, 4]);

    // Un bloque guardado sirve en otra canción.
    assert.deepEqual(await ev(`${AQUI} boton("Guardar").click(); await hasta(() => dice().includes("guardado"), "que lo guarde"); c().value = 'usar "ñ/estudio"\\n'; c().dispatchEvent(new Event("input", { bubbles: true })); await ya();
      const r = [$$(".bloque").length]; [...$$("aside ul")[1].querySelectorAll("button")].find((b) => b.textContent === "Poner").click(); await hasta(() => $$(".bloque").length === 1, "que lo ponga"); r.push(bloques()[0], canta("función ritmo()"), canta("// Un ritmo sencillo"), c().value.split("función ritmo").length);
      [...$$("aside ul")[1].querySelectorAll("button")].find((b) => b.textContent === "Poner").click(); await hasta(() => $$(".bloque").length === 2, "el segundo"); r.push(bloques()[1], c().value.split("función ritmo").length); localStorage.clear(); return r;`), [0, "ritmo, del compás 1 al 4", true, true, 2, "ritmo, del compás 5 al 8", 2]);

    // La canción puede ser de otra persona, así que no se le deja usar JavaScript.
    assert.deepEqual(await ev(`${AQUI} const era = document.title; c().value = 'usar "ñ/estudio"\\nusar "js" como js\\njs.document.title = "ha entrado"\\nfunción a() { esperar(1) }\\ncanción([pista("A", [bloque(a, compás: 1, dura: 1)])])\\n'; c().dispatchEvent(new Event("input", { bubbles: true })); await ya();
      (boton("Tocar") ?? boton("Volver a tocar")).click(); await hasta(() => document.querySelector(".dice .fallo"), "que lo diga"); localStorage.clear(); return [document.querySelector(".dice .fallo").textContent, document.title === era];`), ["Línea 2: Este programa usa JavaScript, y aquí no se puede", true]);
  } finally { await pedir({ movil: null }); }
  await s.parar();
});

test("Ñ Studio: dibujar un ritmo y una melodía escribe su código", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/estudio/estudio.enie"));
  const AQUI = `const c = () => document.getElementById("codigo"), cuerpo = (n) => new RegExp("función " + n + "\\\\(\\\\) \\\\{\\\\n([\\\\s\\\\S]*?)\\\\n\\\\}").exec(c().value)?.[1].replace(/\\s+/g, " ").trim(), casillas = (m) => $$(".fila-ritmo").find((f) => f.textContent.startsWith(m))?.querySelectorAll("button:not(.quitar)"), notas = () => $$("button.nota").map((n) => n.getAttribute("aria-label")), elige = (t, v) => { elegir(t, v); };`;
  /** Pulsa en el dibujo de la melodía: la columna son cuartos de pulso, y la fila, alturas desde la de arriba. */
  const raton = async (col: number, fila: number, aCol = col, aFila = fila) => {
    const [x, y] = await ev(`const r = document.querySelector(".notas").getBoundingClientRect(); return [r.x, r.y];`) as [number, number], p = (a: number, b: number) => [x + a * 24, y + b * 15 + 7] as const;
    await pedir({ raton: [["mousePressed", ...p(col, fila)], ["mouseMoved", ...p((col + aCol) / 2, (fila + aFila) / 2)], ["mouseMoved", ...p(aCol, aFila)], ["mouseReleased", ...p(aCol, aFila)]] });
    await ev("await ya(); await ya();");
  };
  try {
    await pedir({ movil: [1280, 1500, false] });
    await ir(s.url);
    // Al elegir un bloque se ve su dibujo. Cada casilla pasa por golpe, suave y nada.
    assert.deepEqual(await ev(`localStorage.clear(); ${AQUI} await hasta(() => $$(".bloque").length, "que se abra"); $$("aside .nombre")[0].click(); await hasta(() => $$(".fila-ritmo").length, "la rejilla"); const r = [$$(".fila-ritmo").length, casillas("bombo").length, cuerpo("ritmo")], da = async (m, i) => { casillas(m)[i].click(); await ya(); r.push(cuerpo("ritmo").match(new RegExp(m + ': "([^"]*)"'))[1] + " " + casillas(m)[i].getAttribute("aria-label").split(": ")[1]); };
      await da("bombo", 2); await da("bombo", 2); await da("bombo", 2); return r;`), [
      3, 16, 'rejilla({ bombo: "x.......x.......", caja: "....x.......x...", charles: "x.o.x.o.x.o.x.o.", })', "x.x.....x....... golpe", "x.o.....x....... suave", "x.......x....... nada",
    ]);
    assert.deepEqual(await ev(`${AQUI} elegir("Añadir un sonido", "palmas"); await ya(); casillas("palmas")[4].click(); await ya(); const r = [cuerpo("ritmo").includes('palmas: "....x..........."')]; elegir("Compases", "2"); await ya(); r.push(casillas("palmas").length, cuerpo("ritmo").includes('palmas: "....x...............x..........."'));
      elegir("Compases", "1"); await ya(); boton("Quitar palmas")?.click(); $$('[aria-label="Quitar palmas"]')[0]?.click(); await ya(); r.push($$(".fila-ritmo").length, casillas("caja").length); return r;`), [true, 32, true, 3, 16]);

    // Otro nombre, en todos los sitios; y uno que no vale, no cambia nada.
    assert.deepEqual(await ev(`${AQUI} const pon = async (t) => { const n = campo("Nombre del bloque"); n.value = t; n.dispatchEvent(new Event("input", { bubbles: true })); n.dispatchEvent(new Event("change", { bubbles: true })); await ya(); await ya(); }; await pon("mi ritmo"); const r = [c().value.includes("función mi_ritmo()"), c().value.includes("bloque(mi_ritmo, compás: 3, dura: 10)"), campo("Nombre del bloque").value, $$(".bloque")[0].textContent]; await pon("bajo"); r.push(document.querySelector(".dice").textContent.includes("no se puede llamar"), campo("Nombre del bloque").value); return r;`), [true, true, "mi ritmo", "mi ritmo", true, "mi ritmo"]);

    // Una melodía nueva queda puesta en la pista y lista para dibujar.
    assert.deepEqual(await ev(`${AQUI} boton("+ Melodía").click(); await hasta(() => document.querySelector(".notas"), "el teclado"); return [campo("Nombre del bloque").value, cuerpo("melodía_2"), notas().length, $$(".teclado span")[0].textContent, /pista\\("Batería", \\[[^\\]]*bloque\\(melodía_2, compás: 13, dura: 4\\)/.test(c().value)];`), ["melodía 2", 'notas([], sinte: "piano")', 0, "Do6", true]);
    // Pulsar pone una nota de un pulso; arrastrar al ponerla la alarga. Moverla, alargarla y quitarla.
    await raton(0.5, 12);
    await raton(4.5, 8, 11.5, 8);
    const escrito = () => ev(`${AQUI} return cuerpo("melodía_2");`);
    assert.equal(await escrito(), 'notas([ (Do5, 0, 1), (Mi5, 1, 2), ], sinte: "piano")');
    await raton(1, 12, 13, 10);
    assert.equal(await escrito(), 'notas([ (Mi5, 1, 2), (Re5, 3, 1), ], sinte: "piano")');
    await raton(11.9, 8, 7.5, 8);
    assert.equal(await escrito(), 'notas([ (Mi5, 1, 1), (Re5, 3, 1), ], sinte: "piano")');
    await raton(13, 10);
    assert.equal(await escrito(), 'notas([ (Mi5, 1, 1), ], sinte: "piano")');
    // Con el teclado, sin perder la nota aunque cambie de lugar en la lista; y deshacer.
    assert.deepEqual(await ev(`${AQUI} boton("Añadir una nota").click(); await ya(); await ya(); const t = async (key) => { document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); await ya(); await ya(); }, r = [notas().join("|"), document.activeElement.getAttribute("aria-label")];
      await t("ArrowUp"); for (let i = 0; i < 6; i++) await t("ArrowLeft"); await t("+"); r.push(cuerpo("melodía_2"), document.activeElement.getAttribute("aria-label")); await t("Delete"); r.push(notas().length); boton("Deshacer").click(); await ya(); r.push(notas().length); elegir("Instrumento", "marimba"); await ya(); r.push(cuerpo("melodía_2").includes('sinte: "marimba"')); return r;`), [
      "Mi5, en el pulso 2, dura 1|Mi5, en el pulso 3, dura 1", "Mi5, en el pulso 3, dura 1", 'notas([ (Fa5, 0.5, 1.25), (Mi5, 1, 1), ], sinte: "piano")', "Fa5, en el pulso 1.5, dura 1.25", 1, 2, true,
    ]);

    // La fuerza: la barra de una nota se arrastra, y las de un acorde cambian a la vez. Con el teclado, Re Pág y Av Pág.
    const barra = async (col: number, y: number, aY = y) => {
      const [x, y0] = await ev(`const r = document.querySelector(".fuerzas").getBoundingClientRect(); return [r.x, r.y + 1];`) as [number, number], px = x + col * 24 + 8;
      await pedir({ raton: [["mousePressed", px, y0 + y], ["mouseMoved", px, y0 + (y + aY) / 2], ["mouseMoved", px, y0 + aY], ["mouseReleased", px, y0 + aY]] });
      await ev("await ya(); await ya();");
    };
    await barra(4, 18, 36);
    assert.equal(await escrito(), 'notas([ (Fa5, 0.5, 1.25), (Mi5, 1, 1, 0.5), ], sinte: "marimba")');
    assert.deepEqual(await ev(`${AQUI} return [notas()[1], document.querySelector(".rótulo-fuerza").textContent];`), ["Mi5, en el pulso 2, dura 1, fuerza 50 %", "Fuerza"]);
    await raton(4.5, 12);
    await barra(4, 0);
    assert.equal(await escrito(), 'notas([ (Fa5, 0.5, 1.25), (Mi5, 1, 1, 1.5), (Do5, 1, 1, 1.5), ], sinte: "marimba")');
    assert.deepEqual(await ev(`${AQUI} $$("button.nota")[0].focus(); for (const key of ["PageDown", "PageDown", "PageUp", "PageDown"]) { document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); await ya(); await ya(); } return [cuerpo("melodía_2").includes("(Fa5, 0.5, 1.25, 0.8)"), document.activeElement.getAttribute("aria-label")];`), [true, "Fa5, en el pulso 1.5, dura 1.25, fuerza 80 %"]);

    // En compases de 3, lo dibujado sigue ocupando los suyos, y lo que sobra de una melodía no se pierde. Es un solo cambio.
    assert.deepEqual(await ev(`${AQUI} const era = c().value, menu = async () => { document.querySelector(".cuál").click(); await ya(); }, r = []; await menu(); elegir("Pulsos por compás", "3"); await ya(); await menu();
      r.push(/\\], pulsos: 3\\)\\n$/.test(c().value), cuerpo("mi_ritmo").match(/bombo: "([^"]*)"/)[1], cuerpo("bajo").includes("(Sol2, 3, 1), ], dura: 3, sinte"), $$(".bloque").length);
      $$("aside .nombre").find((b) => b.textContent === "bajo").click(); await ya(); r.push(notas().length); boton("+ Ritmo").click(); await ya(); await ya(); r.push(casillas("caja").length);
      boton("Deshacer").click(); await ya(); boton("Deshacer").click(); await ya(); r.push(c().value === era); return r;`), [true, "x.......x...", true, 6, 3, 12, true]);

    // Lo que está escrito a mano se deja en el código. Y lo dibujado, suena.
    assert.deepEqual(await ev(`${AQUI} $$("aside .nombre").find((b) => b.textContent === "colchón").click(); await hasta(() => document.querySelector(".dibujo")?.textContent.includes("escrito a mano"), "que lo diga"); boton("Tocar").click(); await hasta(() => boton("Volver a tocar"), "que suene"); await new Promise((x) => setTimeout(x, 300)); const r = [$$(".fallo").length]; boton("Parar").click(); localStorage.clear(); return r;`), [0]);
  } finally { await pedir({ movil: null }); }
  await s.parar();
});

test("Ñ Studio: una canción se descarga para otro programa, y una pista puede sonar en él", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/estudio/estudio.enie"));
  const AQUI = `const c = () => document.getElementById("codigo"), dice = () => document.querySelector(".dice").textContent;`;
  await ir(s.url);
  const [nombres, midi, zip, sigue] = await ev(`localStorage.clear(); ${AQUI} await hasta(() => $$(".bloque").length === 5, "que se vea la canción");
    const nombres = [], archivos = []; window.archivos = archivos;
    const crear = URL.createObjectURL; URL.createObjectURL = (b) => { if (!/javascript/.test(b.type)) archivos.push(b); return crear.call(URL, b); };
    HTMLAnchorElement.prototype.click = function () { nombres.push(this.download); };
    for (const t of ["MIDI", "DAWproject"]) { document.querySelector(".cuál").click(); await ya(); boton(t).click(); await hasta(() => dice() === "Descargado" && archivos.length === nombres.length && nombres.length === (t === "MIDI" ? 1 : 2), "que descargue " + t); }
    const texto = async (b) => String.fromCharCode(...new Uint8Array(await b.arrayBuffer()));
    return [nombres, await texto(archivos[0]), await texto(archivos[1]), $$(".bloque").length];`) as [string[], string, string, number];
  assert.deepEqual(nombres, ["Mi primera canción.mid", "Mi primera canción.dawproject"]);
  assert.ok(midi.startsWith("MThd") && midi.split("MTrk").length === 6);
  assert.ok(zip.startsWith("PK"));
  assert.equal(zip.match(/<Clip /g)?.length, 5);
  assert.equal(zip.match(/<Tempo [^>]*value="112"/g)?.length, 1);
  assert.equal(sigue, 5);
  if (process.env.GUARDAR_CANCION) for (const [i, x] of [midi, zip].entries()) writeFileSync(join(process.env.GUARDAR_CANCION, nombres[i]), Buffer.from(x, "latin1"));

  // Con un aparato conectado, la pista se elige en una lista, y desde entonces solo suena allí.
  assert.deepEqual(await ev(`${AQUI} const mandado = [], salida = (name) => ({ name, send: (d) => { if (d[0] >> 4 === 9) mandado.push([name, d[0], d[1]].join(" ")); } });
    Object.defineProperty(navigator, "requestMIDIAccess", { value: async () => ({ inputs: new Map(), outputs: new Map([["1", salida("Uno")], ["2", salida("Dos")]]) }) });
    $$(".rótulo .nombre").find((b) => b.textContent === "Fondo").click(); await ya();
    boton("Mandar a otro programa…").click(); await hasta(() => $$("label").some((l) => l.innerText.startsWith("Suena en")), "la lista");
    const r = [[...campo("Suena en").options].map((o) => o.textContent)];
    elegir("Suena en", "Dos"); await ya(); elegir("Canal", "5"); await ya();
    r.push(c().value.includes('], midi: 5, salida: "Dos")'));
    boton("Tocar").click(); await hasta(() => mandado.length >= 3, "que lo mande"); r.push(mandado.slice(0, 3)); boton("Parar").click();
    elegir("Suena en", "Ñ"); await ya(); r.push(c().value.includes("midi:"), $$(".fallo").length);
    return r;`), [["Ñ", "Uno", "Dos"], true, ["Dos 148 57", "Dos 148 60", "Dos 148 64"], false, 0]);
  await s.parar();
});

test("Ñ Studio: un audio o el micrófono se convierten en una canción con bloques", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/estudio/estudio.enie")), audio = enWav(cancionDePrueba()).toString("base64");
  const AQUI = `const codigo = () => document.getElementById("codigo").value, dice = () => document.querySelector(".dice").textContent, cual = () => document.querySelector(".cuál").textContent, bytes = () => Uint8Array.from(atob(window.audio), (c) => c.charCodeAt(0));
    const soltar = (...fs) => { const d = new DataTransfer(); for (const f of fs) d.items.add(f); dispatchEvent(new DragEvent("drop", { dataTransfer: d, cancelable: true })); };`;
  await ir(s.url);
  await ev(`window.audio = "${audio}"; localStorage.clear(); return 1;`);
  // Se suelta en la ventana. La página sigue viva mientras lo convierte.
  const [nombre, frase, programa, pistas, tarda, parada] = await ev(`${AQUI} await hasta(() => $$(".bloque").length, "que se abra"); const t0 = performance.now(); let antes = t0, parada = 0; const mirar = () => { const t = performance.now(); parada = Math.max(parada, t - antes); antes = t; }, r = setInterval(mirar, 5); soltar(new File([bytes()], "Mi maqueta.final.wav")); await hasta(() => $$("progress").length, "que se vea por dónde va"); await hasta(() => cual().includes("Mi maqueta"), "que la convierta"); clearInterval(r); mirar(); return [cual(), dice(), codigo(), $$(".rótulo .nombre").map((x) => x.textContent).join(), antes - t0, parada];`) as [string, string, string, string, number, number];
  assert.equal(nombre, "Mi maqueta.final ▾");
  assert.match(frase, /120 pulsos por minuto, compás de 4 y \d+ bloques/);
  assert.equal(pistas, "Batería,Bajo,Melodía,Acordes");
  assert.ok(programa.includes("tempo(120)") && programa.includes('caja: "....x.......x..."'), programa);
  // Cuánto se tarda depende del equipo, pero nunca de una sentada.
  assert.ok(parada < tarda / 2, `de ${tarda} ms, la página ha estado ${parada} sin responder`);
  // Se puede tocar y abrir en el teclado, y lo que había antes sigue en su sitio.
  assert.deepEqual(await ev(`${AQUI} boton("Tocar").click(); await hasta(() => boton("Volver a tocar"), "que suene"); await new Promise((x) => setTimeout(x, 300)); const r = [$$(".fallo").length]; boton("Parar").click(); $$("aside .nombre").find((b) => b.textContent === "melodía").click(); await hasta(() => $$("button.nota").length, "el teclado"); document.querySelector(".cuál").click(); await ya(); r.push($$(".desplegado li").length); document.querySelector(".cuál").click(); await ya(); return r;`), [0, 2]);
  // Lo que no es un audio se dice, y no cambia nada.
  assert.match(await ev(`${AQUI} soltar(new File(["nada"], "roto.mp3")); await hasta(() => dice().includes("roto.mp3"), "que lo diga"); return dice() + cual();`) as string, /No es un archivo de audio que se pueda leer.*maqueta/);

  // Un micrófono de mentira, por el que suena la canción.
  assert.deepEqual(await ev(`${AQUI} window.cerradas = 0; navigator.mediaDevices.getUserMedia = async (que) => { window.pedido = que; const ctx = new AudioContext(), sale = ctx.createMediaStreamDestination(), f = ctx.createBufferSource(); f.buffer = await ctx.decodeAudioData(bytes().buffer); f.connect(sale); f.start(); for (const t of sale.stream.getTracks()) { const para = t.stop.bind(t); t.stop = () => { if (t.readyState === "live") window.cerradas++; para(); }; } return sale.stream; };
    if (!boton("Oír el micrófono")) boton("Desde un audio").click(); await ya(); boton("Oír el micrófono").click(); await hasta(() => boton("Cancelar"), "que oiga"); await new Promise((x) => setTimeout(x, 400)); boton("Cancelar").click(); await hasta(() => boton("Oír el micrófono") && !boton("Oír el micrófono").disabled, "que lo deje");
    return [cual(), window.cerradas, pedido.audio.noiseSuppression];`), ["Mi maqueta.final ▾", 1, false]);
  const [suya, tempo, cerradas] = await ev(`${AQUI} boton("Oír el micrófono").click(); await hasta(() => boton("Convertir"), "que oiga"); await new Promise((x) => setTimeout(x, 9000)); boton("Convertir").click(); await hasta(() => cual().includes("De oído"), "que la convierta"); return [cual(), Number(/tempo\\(([\\d.]+)\\)/.exec(codigo())[1]), window.cerradas];`) as [string, number, number];
  assert.equal(suya, "De oído ▾");
  assert.ok(Math.abs(tempo - 120) < 2, `tempo ${tempo}`);
  assert.equal(cerradas, 2);
  assert.match(await ev(`${AQUI} navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("no", "NotAllowedError"); }; boton("Desde un audio").click(); await ya(); boton("Oír el micrófono").click(); await hasta(() => dice().includes("permiso"), "que lo diga"); localStorage.clear(); return dice();`) as string, /No hay permiso para usar el micrófono/);
  await s.parar();
});

test("elegir, soltar y descargar archivos", { timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "archivos.enie"), `usar "ñ/web"
variable visto = ""
al_soltar { a => visto = "{a[0].nombre} {a[0].tamaño} {a[0].texto()}" }
página("A") {
    párrafo(visto)
    si soltando() { texto("encima").clase("encima") }
    botón("Elegir") {
        constante a = pedir_archivos(".txt")
        visto = si a.está_vacía() entonces "ninguno" sino a.mapear(x => x.nombre).unir("+")
    }
    botón("Guardar") { descargar("notas.txt", "piñas") }
}
`);
  const s = await servir("archivos.enie");
  await ir(s.url);
  // En una app de Android guarda la app, que recibe el archivo a trozos.
  assert.deepEqual(await ev(`await hasta(() => boton("Guardar"), "que se vea"); const r = [];
    globalThis.EnieAndroid = { abrir: (n, t) => { r.push(n, t); return 7; }, escribir: (c, b) => { r.push(c, new TextDecoder().decode(Uint8Array.from(atob(b), (x) => x.charCodeAt(0)))); return true; }, cerrar: (c, bien) => r.push(c, bien) };
    boton("Guardar").click(); await hasta(() => r.length === 6, "que lo guarde la app"); delete globalThis.EnieAndroid; return r;`), ["notas.txt", "text/plain", 7, "piñas", 7, true]);
  assert.deepEqual(await ev(`
    await hasta(() => boton("Elegir"), "que se vea"); const r = {}, p = () => $$("p")[0].textContent;
    const suelta = (tipo, d) => dispatchEvent(new DragEvent(tipo, { dataTransfer: d, cancelable: true }));
    const d = new DataTransfer(); d.items.add(new File(["¡hola!"], "a.txt")); d.items.add(new File(["b"], "b.txt"));
    suelta("dragover", d); await ya(); r.encima = $$(".encima").length; suelta("dragleave", d); await ya(); r.fuera = $$(".encima").length;
    suelta("dragover", d); suelta("drop", d); await hasta(() => p(), "que lea lo soltado"); r.soltado = [p(), $$(".encima").length];
    // El diálogo del sistema no se puede manejar: se contesta en su lugar.
    let tipos; const antes = HTMLInputElement.prototype.click; let contesta = (i) => { tipos = i.accept; i.files = d.files; i.onchange(); };
    HTMLInputElement.prototype.click = function () { contesta(this); };
    boton("Elegir").click(); await hasta(() => p() === "a.txt+b.txt", "que lleguen los elegidos"); r.tipos = tipos;
    contesta = (i) => i.oncancel(); boton("Elegir").click(); await hasta(() => p() === "ninguno", "que se cancele"); HTMLInputElement.prototype.click = antes;
    let bajado; HTMLAnchorElement.prototype.click = function () { bajado = [this.download, fetch(this.href).then((x) => x.text())]; };
    boton("Guardar").click(); await ya(); r.bajado = [bajado[0], await bajado[1]];
    return r;`), { encima: 1, fuera: 0, soltado: ["a.txt 7 ¡hola!", 0], tipos: ".txt", bajado: ["notas.txt", "piñas"] });
  await s.parar();
});

test("la interfaz en Ñ: tus sonidos y la grabación", { timeout: 120_000 }, async () => {
  const s = await servir(join(raiz, "estudio/paginas/editor/principal.enie")), banco = Buffer.from(fabricarBanco()).toString("base64");
  await ir(s.url);
  const r = await ev(`
    localStorage.clear(); const salida = () => document.getElementById("salida").innerText, lista = () => document.getElementById("sonidos").innerText, r = {};
    await hasta(() => lista().includes("Arrastra aquí"), "que se vea");
    const pulsar = (id) => { const b = document.getElementById(id); b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click(); };
    const pon = async (t) => { const c = document.getElementById("codigo"); c.focus(); c.value = t; c.dispatchEvent(new Event("input", { bubbles: true })); await ya(); };
    // Medio segundo de tono, en WAV.
    const n = 4000, w = new DataView(new ArrayBuffer(44 + n * 2)), t = (p, s) => [...s].forEach((c, i) => w.setUint8(p + i, c.charCodeAt(0)));
    t(0, "RIFF"); w.setUint32(4, 36 + n * 2, true); t(8, "WAVEfmt "); w.setUint32(16, 16, true); w.setUint16(20, 1, true); w.setUint16(22, 1, true); w.setUint32(24, 8000, true); w.setUint32(28, 16000, true); w.setUint16(32, 2, true); w.setUint16(34, 16, true); t(36, "data"); w.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) w.setInt16(44 + i * 2, 12000 * Math.sin(i / 3), true);
    const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob("${banco}"), (c) => c.charCodeAt(0))], "Mi Banco.sf2")); d.items.add(new File([w.buffer], "Mi Tono.wav")); d.items.add(new File(["nada"], "roto.wav"));
    dispatchEvent(new DragEvent("dragover", { dataTransfer: d, cancelable: true })); await ya(); r.aviso = $$(".soltar").length;
    dispatchEvent(new DragEvent("drop", { dataTransfer: d, cancelable: true })); await hasta(() => salida().includes("roto.wav"), "que los añada");
    r.dice = salida().split("\\n").map((x) => x.trim()).filter(Boolean); r.lista = lista().split("\\n").map((x) => x.trim()).filter(Boolean);
    const nodos = []; const antes = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { nodos.push(this.buffer.duration); return antes.apply(this, a); };
    boton("Escuchar mi_tono").click(); await hasta(() => nodos.includes(0.5), "que se oiga el tuyo"); $$("details")[0].open = true; nodos.length = 0; boton("Escuchar dos_fuerzas").click(); await hasta(() => nodos.length, "que se oiga el del banco");
    // Grabar, con un programa que usa los dos.
    let bajado; HTMLAnchorElement.prototype.click = function () { bajado = [this.download, fetch(this.href).then((x) => x.arrayBuffer())]; };
    pulsar("grabar"); await hasta(() => document.getElementById("grabar").getAttribute("aria-pressed") === "true", "que empiece a grabar");
    await pon('usar "ñ/música"\\nen_vivo "a" { tocar("mi_tono")\\n nota(Do4, sinte: "cuerda_facil")\\n esperar(1) }'); pulsar("tocar");
    await hasta(() => !["", "0:00"].includes(document.getElementById("tiempo").textContent), "que pase un segundo"); pulsar("grabar"); await hasta(() => bajado && salida().includes("Grabación guardada"), "que la guarde");
    const b = new DataView(await bajado[1]); r.grabado = [/^Ñ \\d{4}-\\d\\d-\\d\\d .*\\.wav$/.test(bajado[0]), salida().includes(bajado[0]), b.byteLength > 44 + 4 * b.getUint32(24, true), document.getElementById("tiempo").textContent];
    let alto = 0; for (let i = 44; i < b.byteLength - 1; i += 2) alto = Math.max(alto, Math.abs(b.getInt16(i, true))); r.suena = alto > 1000;
    document.getElementById("parar").click(); await hasta(() => document.getElementById("bucles").innerText.includes("Nada"), "que pare");
    return r;`);
  assert.deepEqual(r, {
    aviso: 1, dice: ["Banco nuevo, con 4 instrumentos. Por ejemplo: nota(Do4, sinte: \"cuerda_facil\")", "Sonido nuevo: tocar(\"mi_tono\")", "No se puede leer roto.wav", "Usa un archivo de audio, como WAV, MP3 u OGG, o un SoundFont .sf2"],
    lista: ["mi_banco: 4 instrumentos", "Quitar", "\"mi_tono\"", "Quitar"], grabado: [true, true, true, ""], suena: true,
  });
  // Siguen ahí al volver, y se pueden quitar.
  await ir(s.url);
  assert.deepEqual(await ev(`
    const lista = () => document.getElementById("sonidos")?.innerText ?? ""; await hasta(() => lista().includes("mi_banco") && lista().includes("mi_tono"), "que los recuerde");
    for (const n of ["mi_banco", "mi_tono"]) { document.querySelector('[aria-label="Quitar ' + n + '"]').click(); await ya(); }
    const vacia = lista(); await new Promise((r) => setTimeout(r, 100)); localStorage.clear(); return vacia;`), "Arrastra aquí un archivo de audio, o añádelo");
  await ir(s.url);
  assert.equal(await ev(`await hasta(() => document.getElementById("sonidos"), "que se vea"); await new Promise((r) => setTimeout(r, 200)); return document.getElementById("sonidos").innerText;`), "Arrastra aquí un archivo de audio, o añádelo");
  await s.parar();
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
