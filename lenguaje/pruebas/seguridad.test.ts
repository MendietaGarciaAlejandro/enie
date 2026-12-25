import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { red } from "../src/biblioteca/red.ts";
import { sitioDe, usuarios } from "../src/biblioteca/usuarios.ts";
import type { Runtime } from "../src/ejecucion/runtime.ts";
import { leerFuente, rutaDeFuente } from "../src/fuentes.ts";
import { correr, errores } from "./ayuda.ts";

/** Cada ataque, intentado de verdad contra un servidor de prueba. Si alguno vuelve a funcionar, aquí se ve. */

const dir = mkdtempSync(join(tmpdir(), "enie seguridad-")), publico = join(dir, "publico");
let p: ChildProcess, puerto = 0, dicho = "";
before(async () => {
  mkdirSync(publico);
  for (const [r, t] of [["publico/a.txt", "normal"], ["publico/.secreto", "OCULTO"], ["fuera.txt", "DE FUERA"], ["p.enie", `usar "ñ/web"\npágina("x") { título("x") }\n`]]) writeFileSync(join(dir, r), t);
  // En Windows, un enlace a una carpeta que no necesita permisos especiales.
  symlinkSync(dir, join(publico, "enlace"), "junction");
  writeFileSync(join(dir, "v.enie"), `usar "ñ/servidor"
usar "ñ/usuarios"
usar "ñ/datos"
constante cuentas = abrir_cuentas(abrir(":memoria:"))
constante ana = cuentas.crear("Ana", "pan con tomate", verdadero)
antes_de_atender { p => devolver si p.ruta.empieza_con("/privado") y cuentas.quién(p) == nulo entonces rechazar(401, "Hay que entrar") sino nulo }
atender("GET /privado/datos") { _ => devolver "PRIVADO" }
atender("GET /privado/:que") { p => devolver "PRIVADO {p.parte("que")}" }
atender("GET /ruta/:x") { p => devolver [p.ruta, p.parte("x")] }
atender("POST /entrar") { p => devolver cuentas.entrar(p) }
atender("POST /actual") { p =>
    constante m: Mapa<Texto> = p.datos()
    intentar { devolver cuentas.es_su_contraseña(ana.id, m["clave"]) } capturar e { devolver rechazar(429, e.mensaje) }
}
estructura Cosa { precio: Decimal }
atender("POST /precio") { p =>
    constante c: Cosa = p.datos()
    devolver (c.precio * 1.21).redondear(2)
}
atender("GET /html") { _ => devolver responder("<b>hola</b>", tipo: "text/html") }
atender("GET /guardable") { _ => devolver responder("x", cabeceras: { "Cache-Control": "max-age=60" }) }
servir_carpeta("/f", "publico")
servir_página("/pagina", "p.enie")
escuchar(0)
`);
  p = spawn(process.execPath, [resolve(import.meta.dirname, "../src/cli.ts"), join(dir, "v.enie")], { stdio: ["ignore", "pipe", "pipe"] });
  for (const s of [p.stdout!, p.stderr!]) s.on("data", (d) => { dicho += d; });
  await new Promise<void>((bien, mal) => { p.stdout!.on("data", () => { const m = /localhost:(\d+)/.exec(dicho); if (m) { puerto = Number(m[1]); bien(); } }); p.on("exit", () => mal(new Error(dicho))); });
});
after(() => { p?.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); });

/** Una petición tal cual, sin que nadie arregle la dirección por el camino. */
const cruda = (path: string, method = "GET", cuerpo?: string) => new Promise<{ estado: number; cuerpo: string; cab: IncomingHttpHeaders }>((bien, mal) => {
  request({ host: "127.0.0.1", port: puerto, path, method, headers: { host: `localhost:${puerto}` } }, async (r) => { let s = ""; for await (const t of r) s += t; bien({ estado: r.statusCode!, cuerpo: s, cab: r.headers }); }).on("error", mal).end(cuerpo);
});
const entrar = (nombre: string, contraseña: string) => cruda("/entrar", "POST", JSON.stringify({ nombre, contraseña }));

test("no se esquiva a quien vigila las rutas escribiéndolas de otra forma", async () => {
  for (const r of ["/privado/datos", "/.//privado/datos", "/x/..//privado/datos", "//a//privado/datos", "/privado//datos", "/privado/datos/", "/%70rivado/datos", "/privado%2Fdatos", "/%2Fprivado/datos", "/./privado/./datos", "/privado/%2e%2e/privado/datos", "/privado\\datos"]) {
    const { estado, cuerpo } = await cruda(r);
    assert.ok(estado === 401 || estado === 404, `${r}: ${estado}`);
    assert.ok(!cuerpo.includes("PRIVADO"), r);
  }
  // Una barra que es parte de un dato no se confunde con las de la ruta.
  assert.deepEqual(JSON.parse((await cruda("/ruta/a%2Fb")).cuerpo), ["/ruta/a%2Fb", "a/b"]);
});

test("una carpeta no enseña lo oculto ni lo de fuera, se llame como se llame", async () => {
  assert.equal((await cruda("/f/a.txt")).cuerpo, "normal");
  const nombres = [".secreto", "%2esecreto", "enlace/fuera.txt", "enlace/publico/.secreto", "..%2ffuera.txt", "..%5cfuera.txt", "a.txt::$DATA", ".secreto."];
  // Windows puede darle a un archivo un segundo nombre, corto, que ya no empieza por un punto.
  if (process.platform === "win32") { const corto = /(\S+~\d\S*)\s+\.secreto/i.exec(execFileSync("cmd", ["/c", "dir", "/x", "/a", publico], { encoding: "latin1" }))?.[1]; if (corto) nombres.push(corto); }
  for (const n of nombres) {
    const { estado, cuerpo } = await cruda(`/f/${n}`);
    assert.equal(estado, 404, n);
    assert.ok(!/OCULTO|FUERA/.test(cuerpo), n);
  }
});

test("un número con millones de cifras no para el servidor", async () => {
  const t = performance.now(), { estado } = await cruda("/precio", "POST", `{"precio":"${"9".repeat(4_000_000)}"}`);
  assert.notEqual(estado, 200);
  assert.ok(performance.now() - t < 1000);
  assert.equal((await cruda("/precio", "POST", '{"precio":"10"}')).cuerpo, '"12.10"');
});

test("lo que se contesta llega protegido", async () => {
  for (const r of ["/html", "/pagina", "/f/a.txt", "/no-existe"]) {
    const { cab } = await cruda(r);
    assert.deepEqual([cab["x-content-type-options"], cab["x-frame-options"], cab["referrer-policy"], cab["cross-origin-resource-policy"]], ["nosniff", "SAMEORIGIN", "same-origin", "same-origin"], r);
  }
  assert.match((await cruda("/pagina")).cab["content-security-policy"] as string, /script-src 'self' .*object-src 'none'.*frame-ancestors 'self'/);
  assert.equal((await cruda("/html")).cab["cache-control"], "no-store");
  // Quien sabe que se puede guardar, lo dice.
  assert.equal((await cruda("/guardable")).cab["cache-control"], "max-age=60");
});

test("mandar nombres enormes o muchos a la vez no deja fuera a los demás", async () => {
  assert.equal((await entrar("a".repeat(4_000_000), "x")).estado, 401);
  const muchos = Array.from({ length: 40 }, (_, i) => entrar(`ocupa ${i}`, "x"));
  assert.equal((await entrar("Ana", "pan con tomate")).estado, 200);
  assert.deepEqual([...new Set((await Promise.all(muchos)).map((r) => r.estado))], [401]);
});

test("con una sesión abierta tampoco se puede probar la contraseña sin parar", async () => {
  const probar = async (clave: string) => (await cruda("/actual", "POST", JSON.stringify({ clave }))).cuerpo;
  assert.deepEqual([await probar("no"), await probar("pan con tomate")], ["false", "true"]);
  for (let i = 0; i < 5; i++) assert.equal(await probar(`mala ${i}`), "false");
  assert.match(await probar("pan con tomate"), /Demasiados intentos/);
});

test("los intentos se cuentan por la red de la que vienen", () => {
  assert.equal(sitioDe("::ffff:10.0.0.5"), "10.0.0.5");
  assert.equal(sitioDe("2001:db8:1:2:aaaa::1"), sitioDe("2001:0db8:0001:0002:bbbb:cccc:dddd:eeee"));
  assert.notEqual(sitioDe("2001:db8:1:2::1"), sitioDe("2001:db8:1:3::1"));
  assert.equal(sitioDe("fe80::1%eth0"), "fe80:0:0:0");
  const { intento, acierto } = usuarios.crear({} as never) as { intento(q: string, e: string): boolean; acierto(q: string, e: string): void };
  // Cambiar de dirección dentro de la misma red no da más intentos.
  assert.deepEqual(Array.from({ length: 7 }, (_, i) => intento("ana", `2001:db8:9:9::${i + 1}`)), [true, true, true, true, true, false, false]);
  acierto("ana", "2001:db8:9:9::1");
  assert.equal(intento("ana", "2001:db8:9:9::1"), true);
  // Ni probar muchos nombres desde el mismo sitio.
  assert.equal(Array.from({ length: 150 }, (_, i) => intento(`nombre ${i}`, "203.0.113.7")).filter(Boolean).length, 100);
  // Desde el propio equipo, que es por donde llega todo si hay otro servidor delante, solo cuenta el nombre.
  assert.equal(Array.from({ length: 150 }, (_, i) => intento(`otro ${i}`, "127.0.0.1")).filter(Boolean).length, 150);
  // Y recordarlos no llena la memoria: los más antiguos se olvidan.
  for (let i = 0; i < 30_000; i++) intento(`x${i}`, "127.0.0.1");
  assert.equal(intento("ana", "2001:db8:9:9::1"), true);
});

test("sin usar «js» no se llega a JavaScript por ningún camino", async () => {
  const fuga = `("return 'FUGA'")()`;
  for (const c of [
    `constante x: Cualquiera = [1]\nmostrar(x.constructor.constructor${fuga})`, `constante x: Cualquiera = "a"\nmostrar(x.constructor.constructor${fuga})`,
    `constante x: Cualquiera = [1]\nmostrar(x.__proto__.constructor.constructor${fuga})`, `constante x: Cualquiera = 1\nconstante n: Cualquiera = "constructor"\nmostrar(x[n][n]${fuga})`,
    `constante x: Cualquiera = [1]\nconstante { constructor } = x\nmostrar(constructor.constructor${fuga})`, `constante x: Cualquiera = \{ a: 1 \}\nmostrar(x.constrúctor.constructor${fuga})`.replaceAll("\\", ""),
    `estructura P { n: Número }\nconstante x: Cualquiera = P(1)\nmostrar(x.constructor("otro"))`, `constante x: Cualquiera = Decimal("1")\nmostrar(x.constructor)`, `constante x: Cualquiera = [1]\nx.__defineGetter__("a", () => 1)`,
    `constante x: Cualquiera = [1]\nx.__proto__ = [2]`, `constante x: Cualquiera = [1]\nx.__proto__.colado = 1`,
  ]) {
    const es = errores(c);
    if (es.length) continue;
    const r = (await correr(c)).join();
    assert.match(r, /^! \d+: .*(no se puede (leer|cambiar) así|No existe la posición)/, c);
    assert.equal(([] as { colado?: unknown }).colado, undefined);
  }
  // Un dato que se llama así es un dato como otro cualquiera.
  assert.deepEqual(await correr('constante x: Cualquiera = { constructor: "Obras Peña" }\nmostrar(x.constructor)\nx.prototype = 2\nmostrar(x["prototype"])'), ["Obras Peña", "2"]);
});

test("una consulta solo se puede escribir en el programa, nunca traer de fuera", () => {
  for (const [que, linea] of [['constante q: Cualquiera = "x"', "q"], ['constante q = "x"', "q"], ['constante q = "x"', '"SELECT " + q']]) {
    assert.match(errores(`usar "ñ/datos"\nconstante bd = abrir(":memoria:")\n${que}\nbd.consultar(${linea})`).join(), /SQL/);
  }
});

test("en una app, «pedir» solo llega a los archivos que van dentro de ella", async () => {
  const { pedir } = red.crear({} as Runtime) as { pedir(r: string): Promise<unknown> }, pide = (r: string) => pedir(r).then(() => "", (e: Error) => e.message);
  Object.defineProperty(globalThis, "location", { value: new URL("file:///C:/app/pagina/index.html"), configurable: true });
  try {
    for (const r of ["file:///C:/Users/ana/clave.txt", "FILE:///C:/x", " file:///C:/x", "file:/C:/x", "file://otro-equipo/x", "../fuera.txt", "a/../../fuera.txt", "%2e%2e/fuera.txt", "a/..%2f..%2f..%2ffuera.txt", "..%5Cfuera.txt", "..\\fuera.txt", "/x", "//otro-equipo/x"]) assert.match(await pide(r), /es un archivo del equipo/, r);
    // Estos sí son suyos, aunque Node no sepa pedirlos.
    for (const r of ["datos.json", "a/../datos.json?x=1", "https://127.0.0.1:9/x"]) assert.doesNotMatch(await pide(r), /es un archivo del equipo/, r);
  } finally { delete (globalThis as { location?: unknown }).location; }
});

test("un programa solo puede usar archivos de verdad", () => {
  const d = mkdtempSync(join(tmpdir(), "enie fuentes-"));
  try {
    mkdirSync(join(d, "golpes"));
    mkdirSync(join(d, "carpeta.enie"));
    for (const n of ["golpes.enie", "otra"]) writeFileSync(join(d, n), "mostrar(1)");
    // Con el mismo nombre que una carpeta, es el archivo.
    assert.equal(rutaDeFuente(d, "./golpes"), join(d, "golpes.enie"));
    assert.equal(rutaDeFuente(d, "./otra"), join(d, "otra"));
    assert.equal(leerFuente(join(d, "golpes.enie")), "mostrar(1)");
    for (const n of ["golpes", "carpeta.enie", "no_está.enie"]) assert.equal(leerFuente(join(d, n)), undefined, n);
    // Leerlo entero no acabaría nunca.
    if (process.platform !== "win32") assert.equal(leerFuente("/dev/zero"), undefined);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
