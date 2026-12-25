import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { after, test } from "node:test";
import { preguntador } from "../src/contrasena.ts";

const dir = mkdtempSync(join(tmpdir(), "enie servidor-")), procesos: ChildProcess[] = [];
after(() => { for (const p of procesos) p.kill("SIGKILL"); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); });

/** Pone en marcha un servidor escrito en Ñ, en un puerto libre. */
async function arrancar(nombre: string, codigo: string) {
  writeFileSync(join(dir, nombre), `usar "ñ/servidor"\n${codigo}\nescuchar(0)\n`);
  // Desde otra carpeta: las rutas se cuentan desde la del programa.
  const p = spawn(process.execPath, [resolve(import.meta.dirname, "../src/cli.ts"), join(dir, nombre)], { cwd: tmpdir(), stdio: ["ignore", "pipe", "pipe"] });
  procesos.push(p);
  let salida = "";
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { salida += d; });
  const url = await new Promise<string>((bien, mal) => {
    p.stdout.on("data", () => { const m = /http:\/\/localhost:\d+/.exec(salida); if (m) bien(m[0]); });
    p.on("exit", () => mal(new Error(salida)));
  });
  return { url, salida: () => salida, parar: () => p.kill("SIGKILL") };
}
const pedir = async (url: string, metodo = "GET", cuerpo?: string, headers: Record<string, string> = {}) => {
  const r = await fetch(url, { method: metodo, body: cuerpo, headers, redirect: "manual" });
  return [r.status, r.headers.get("content-type")?.split(";")[0] ?? null, await r.text()];
};
/** Como fetch, pero dejando poner cualquier cabecera y cualquier ruta, como haría quien quiere hacer daño. */
const cruda = (url: string, path: string, headers: Record<string, string> = {}, method = "GET") => new Promise<[number, string]>((bien, mal) => {
  const u = new URL(url);
  request({ host: "127.0.0.1", port: u.port, path, headers, method }, async (r) => { let s = ""; for await (const t of r) s += t; bien([r.statusCode!, s]); }).on("error", mal).end();
});

test("atiende rutas, con datos de ida y vuelta", async () => {
  const s = await arrancar("rutas.enie", `
enumeración Estado { Nueva, Vieja }
estructura Cosa { nombre: Texto, precio: Decimal, estado: Estado = Estado.Nueva }
variable visitas = 0
atender("GET /") { _ => devolver "Hola, ñ" }
atender("GET /cosa") { _ => devolver [Cosa("Piña", 2.50)] }
atender("GET /sumar/:a/:b") { p => devolver Número(p.parte("a")) + Número(p.parte("b")) }
atender("GET /sumar/1/1") { _ => devolver "a mano" }
atender("GET /buscar") { p => devolver p.consulta.obtener("q") ?? "nada" }
atender("POST /cosa") { p =>
    constante c: Cosa = p.datos()
    devolver responder({ doble: c.precio * 2, método: p.método, estado: c.estado }, 201, cabeceras: { "x-prueba": "sí" })
}
atender("POST /visita") { _ => visitas += 1 }
atender("GET /visitas") { _ => devolver visitas }
atender("GET /viejo") { _ => devolver redirigir("/") }
atender("GET /html") { _ => devolver responder("<b>x</b>", tipo: "text/html") }
atender("GET /no") { _ => devolver rechazar(404, "No está") }`);
  const { url } = s;
  assert.deepEqual(await pedir(url), [200, "text/plain", "Hola, ñ"]);
  assert.deepEqual(await pedir(`${url}/cosa`), [200, "application/json", '[{"nombre":"Piña","precio":"2.50","estado":"Nueva"}]']);
  assert.deepEqual(await pedir(`${url}/sumar/2/3`), [200, "application/json", "5"]);
  // La ruta más concreta gana, se escriba donde se escriba.
  assert.deepEqual(await pedir(`${url}/sumar/1/1`), [200, "text/plain", "a mano"]);
  assert.deepEqual(await pedir(`${url}/buscar?q=pi%C3%B1a%20y%20m%C3%A1s`), [200, "text/plain", "piña y más"]);
  assert.deepEqual(await pedir(`${url}/cosa`, "POST", '{"nombre":"x","precio":"0.10","estado":"Vieja"}'), [201, "application/json", '{"doble":"0.20","método":"POST","estado":"Vieja"}']);
  assert.deepEqual(await pedir(`${url}/visita`, "POST"), [204, null, ""]);
  assert.deepEqual((await pedir(`${url}/visitas`))[2], "1");
  assert.equal((await pedir(`${url}/viejo`))[0], 303);
  assert.deepEqual(await pedir(`${url}/html`), [200, "text/html", "<b>x</b>"]);
  assert.deepEqual(await pedir(`${url}/no`), [404, "application/json", '{"error":"No está"}']);
  assert.deepEqual((await pedir(`${url}/otra`))[0], 404);
  assert.deepEqual((await pedir(`${url}/cosa`, "DELETE"))[0], 405);
  s.parar();
});

test("un fallo no tira el servidor, ni cuenta a quien pide qué ha pasado", async () => {
  const s = await arrancar("fallos.enie", `
usar "ñ/tiempo"
atender("GET /mal") { _ => devolver [1][5] }
atender("POST /datos") { p => devolver p.datos() }
atender("GET /lento") { _ => dormir(0.2)\n devolver "lento" }
atender("GET /rápido") { _ => devolver "rápido" }`);
  const { url } = s;
  assert.deepEqual(await pedir(`${url}/mal`), [500, "application/json", '{"error":"Algo ha fallado en el servidor"}']);
  assert.match(s.salida(), /fallos\.enie, línea 4: .*5/);
  assert.deepEqual((await pedir(`${url}/datos`, "POST", "{mal"))[0], 400);
  assert.deepEqual(await pedir(`${url}/datos`, "POST", '{"__proto__":{"x":1},"a":[null,true]}'), [200, "application/json", '{"__proto__":{"x":1},"a":[null,true]}']);
  assert.equal((await pedir(`${url}/datos`, "POST", "x".repeat(6 * 1024 * 1024)).catch(() => [413]))[0], 413);
  // Mientras uno espera, se atiende a los demás.
  const orden: string[] = [];
  await Promise.all(["lento", "r%C3%A1pido"].map(async (r) => orden.push((await pedir(`${url}/${r}`))[2] as string)));
  assert.deepEqual(orden, ["rápido", "lento"]);
  s.parar();
});

test("una carpeta enseña sus archivos, y nada más", async () => {
  mkdirSync(join(dir, "publico/dentro"), { recursive: true });
  for (const [r, t] of [["publico/index.html", "<p>inicio"], ["publico/dentro/a ñ.txt", "texto"], ["publico/.secreto", "no"], ["fuera.txt", "no"], ["publico/api", "tapado"]]) writeFileSync(join(dir, r), t);
  const s = await arrancar("carpeta.enie", 'servir_carpeta("/", "publico")\natender("GET /api") { _ => devolver "atendido" }');
  assert.deepEqual(await pedir(s.url), [200, "text/html", "<p>inicio"]);
  assert.deepEqual(await pedir(`${s.url}/dentro/a%20%C3%B1.txt`), [200, "text/plain", "texto"]);
  assert.deepEqual((await pedir(`${s.url}/api`))[2], "atendido");
  for (const r of ["/.secreto", "/../fuera.txt", "/..%2ffuera.txt", "/..%5cfuera.txt", "/%2e%2e/fuera.txt", "/dentro/%00", "/dentro", "/c:/windows", "/publico%ff"]) {
    const [estado, cuerpo] = await cruda(s.url, r);
    assert.ok(estado === 404 || estado === 400, `${r}: ${estado}`);
    assert.ok(!cuerpo.startsWith("no"), r);
  }
  s.parar();
});

test("otra página del navegador no puede usar el servidor", async () => {
  const s = await arrancar("ajena.enie", 'atender("GET /") { _ => devolver "x" }\natender("POST /") { _ => devolver "x" }'), { host } = new URL(s.url);
  assert.equal((await cruda(s.url, "/", { host: "mala.example" }))[0], 403);
  assert.equal((await cruda(s.url, "/", { host, origin: "https://mala.example" }, "POST"))[0], 403);
  assert.equal((await cruda(s.url, "/", { host, origin: "null" }, "POST"))[0], 403);
  assert.equal((await cruda(s.url, "/", { host, origin: `http://${host}` }, "POST"))[0], 200);
  s.parar();
});

test("pedir: datos a su tipo, y errores que se entienden", async () => {
  const s = await arrancar("pedidos.enie", `
usar "ñ/red"
estructura Punto { x: Número, y: Decimal? }
atender("POST /punto") { p => devolver p.datos() }
atender("GET /cabecera") { p => devolver p.cabeceras["x-clave"] }
atender("GET /no") { _ => devolver rechazar(418, "Soy una tetera") }
atender("GET /nada") { _ => }
atender("GET /probar") { p =>
    constante yo = "http://{p.cabeceras["host"]}"
    constante r: Lista<Cualquiera> = []
    constante v: Punto = pedir("{yo}/punto", "POST", Punto(1, 0.30))
    r.agregar("{v.x} {v.y}")
    r.agregar(pedir("{yo}/cabecera", cabeceras: { "x-clave": "abc" }))
    r.agregar(pedir("{yo}/nada"))
    para d en ["{yo}/no", "{yo}/nunca", "/sin", "http://localhost:1/"] { intentar { pedir(d) } capturar e { r.agregar(e.mensaje) } }
    devolver r
}`);
  assert.deepEqual(JSON.parse((await pedir(`${s.url}/probar`))[2] as string), [
    "1 0.30", "abc", null, "Soy una tetera", "No existe", "«/sin» no es una dirección completa, como https://ejemplo.es/datos", "No se puede conectar con http://localhost:1/",
  ]);
  s.parar();
});

test("lo que está mal escrito se dice al arrancar", async () => {
  for (const [codigo, mensaje] of [
    ['atender("/tareas") { _ => }', /«\/tareas» no se entiende: escribe el método y la ruta/], ['servir_carpeta("a", "b")', /Una ruta empieza por «\/»/], ["escuchar(99999)", /El puerto tiene que ser/],
  ] as const) await assert.rejects(arrancar("mal.enie", codigo), mensaje);
  const s = await arrancar("uno.enie", "");
  await assert.rejects(arrancar("dos.enie", `escuchar(${new URL(s.url).port})`), /ya está en uso/);
  s.parar();
});

// ── Usuarios y contraseñas ──

const CUENTAS = `usar "ñ/datos"
usar "ñ/usuarios"
constante cuentas = abrir_cuentas(abrir("BD"), DÍAS)
antes_de_atender { p =>
    si ["/entrar", "/salir"].contiene(p.ruta) o cuentas.quién(p) != nulo { devolver nulo }
    devolver rechazar(401, "Hay que entrar")
}
atender("POST /entrar") { p => devolver cuentas.entrar(p) }
atender("POST /salir") { p => devolver cuentas.salir(p) }
atender("GET /yo") { p => devolver cuentas.quién(p) }
atender("POST /yo/clave") { p =>
    cuentas.cambiar_contraseña(1, p.cuerpo)
    devolver "hecho"
}
cuentas.crear_primera("Íñigo", "cañas y barro")
cuentas.crear("Ana", "otra clave larga")`;
const conCuentas = async (nombre: string, dias = 30) => {
  const bd = join(dir, `${nombre}.db`), s = await arrancar(`${nombre}.enie`, CUENTAS.replace("BD", bd.replaceAll("\\", "/")).replace("DÍAS", String(dias)));
  const entrar = async (n: string, c: string, cabeceras = {}) => {
    const r = await fetch(`${s.url}/entrar`, { method: "POST", body: JSON.stringify({ nombre: n, contraseña: c }), headers: cabeceras });
    return { estado: r.status, texto: await r.text(), galleta: r.headers.get("set-cookie") ?? "" };
  };
  const yo = (galleta: string) => pedir(`${s.url}/yo`, "GET", undefined, { cookie: galleta.split(";")[0] });
  return { ...s, bd, entrar, yo };
};

test("sin entrar no se llega a nada, se escriba como se escriba", async () => {
  const s = await conCuentas("cerrado");
  for (const r of ["/yo", "//yo", "/yo/", "/./yo", "/entrar/../yo", "/%79o", "/entrar%2f..%2fyo", "/yo?x=/entrar", "/no-existe", "/"]) assert.equal((await cruda(s.url, r))[0], 401, r);
  assert.equal((await cruda(s.url, "/yo", {}, "HEAD"))[0], 401);
  for (const c of ["enie_sesion=", "enie_sesion=x", "enie_sesion=' OR 1=1 --", "otra=1; enie_sesion=x; enie_sesion=y"]) assert.equal((await cruda(s.url, "/yo", { cookie: c }))[0], 401, c);
  s.parar();
});

test("entrar, salir y cambiar la contraseña", async () => {
  const s = await conCuentas("entrar");
  const a = await s.entrar(" ÍÑIGO ", "cañas y barro");
  assert.deepEqual([a.estado, JSON.parse(a.texto)], [200, { id: 1, nombre: "Íñigo", administrador: true }]);
  assert.match(a.galleta, /^enie_sesion=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000$/);
  assert.match((await s.entrar("Íñigo", "cañas y barro", { "x-forwarded-proto": "https" })).galleta, /; Secure$/);
  assert.equal((await s.yo(a.galleta))[0], 200);
  // En un Mac, la «ñ» puede llegar escrita como dos letras.
  const b = await s.entrar("Íñigo".normalize("NFD"), "cañas y barro".normalize("NFD"));
  assert.equal(b.estado, 200);

  // Al salir, esa clave deja de valer, pero la del otro equipo sigue.
  const sale = await fetch(`${s.url}/salir`, { method: "POST", headers: { cookie: a.galleta.split(";")[0] } });
  assert.match(sale.headers.get("set-cookie")!, /^enie_sesion=; .*Max-Age=0/);
  assert.deepEqual([(await s.yo(a.galleta))[0], (await s.yo(b.galleta))[0]], [401, 200]);
  // Al cambiar la contraseña se cierran todas.
  assert.equal((await pedir(`${s.url}/yo/clave`, "POST", "una nueva larga", { cookie: b.galleta.split(";")[0] }))[0], 200);
  assert.equal((await s.yo(b.galleta))[0], 401);
  assert.deepEqual([(await s.entrar("Íñigo", "cañas y barro")).estado, (await s.entrar("Íñigo", "una nueva larga")).estado], [401, 200]);
  s.parar();
});

test("quien se lleve la base de datos no puede entrar con ella", async () => {
  const s = await conCuentas("robada"), a = await s.entrar("Ana", "otra clave larga"), clave = /=([\w-]+)/.exec(a.galleta)![1];
  s.parar();
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite"), bd = new DatabaseSync(s.bd);
  const todo = JSON.stringify([bd.prepare("SELECT * FROM enie_usuarios").all(), bd.prepare("SELECT * FROM enie_sesiones").all()]);
  bd.close();
  assert.ok(!todo.includes(clave) && !todo.includes("otra clave larga"));
  // Dos veces la misma contraseña no daría lo mismo: cada una lleva su sal.
  assert.match(todo, /scrypt\$32768\$8\$3\$[\w-]{22}\$[\w-]{43}/);
});

test("no se puede probar contraseñas sin parar, ni averiguar quién tiene cuenta", async () => {
  const s = await conCuentas("freno");
  const tarda = async (n: string) => { const t = performance.now(), r = await s.entrar(n, "no es esta clave"); return { r, ms: performance.now() - t }; };
  await tarda("Nadie");
  const existe = await tarda("Ana"), no = await tarda("Nadie");
  assert.deepEqual([existe.r.estado, existe.r.texto], [no.r.estado, no.r.texto]);
  assert.ok(no.ms > existe.ms / 3, `se nota por el tiempo: ${existe.ms} y ${no.ms}`);
  // Todas a la vez: solo se comprueban las que quedaban. Después, ni con la buena.
  const muchas = await Promise.all(Array.from({ length: 20 }, () => s.entrar("Ana", "no es esta clave")));
  assert.equal(muchas.filter((r) => r.estado === 401).length, 4);
  assert.equal(muchas.filter((r) => r.estado === 429).length, 16);
  assert.equal((await s.entrar("Ana", "otra clave larga")).estado, 429);
  // A los demás no les afecta.
  assert.equal((await s.entrar("Íñigo", "cañas y barro")).estado, 200);
  for (const cuerpo of ["", "{}", "[]", '{"nombre":1,"contraseña":[]}', '{"nombre":"Ana","contraseña":null}']) assert.equal((await pedir(`${s.url}/entrar`, "POST", cuerpo))[0], 400, cuerpo);
  assert.equal((await s.entrar("Íñigo", "x".repeat(100_000))).estado, 401);
  s.parar();
});

test("las sesiones caducan", async () => {
  const s = await conCuentas("caduca", 0), a = await s.entrar("Ana", "otra clave larga");
  assert.equal(a.estado, 200);
  assert.equal((await s.yo(a.galleta))[0], 401);
  s.parar();
});

test("no se crean cuentas que no valen, y siempre queda quien administre", async () => {
  const s = await arrancar("cuentas.enie", `
usar "ñ/datos"
usar "ñ/usuarios"
constante c = abrir_cuentas(abrir(":memoria:"))
función di(bloque: () => Nada) { intentar { bloque() } capturar e { mostrar("»", e.mensaje) } }
di { c.crear_primera("Ana", "corta") }
di { c.crear_primera("  ", "una clave larga") }
di { c.crear_primera("Ana", "soy ana y punto") }
c.crear_primera("Ana", "una clave larga")
di { c.crear_primera("Eva", "una clave larga") }
di { c.crear("ANA", "una clave larga") }
constante luis = c.crear("Luis", "una clave larga")
di { c.borrar(1) }
di { c.borrar(99) }
c.borrar(luis.id)
mostrar("»", c.todas().mapear(u => u.nombre).unir())`);
  assert.deepEqual(s.salida().split("\n").filter((l) => l.startsWith("»")).map((l) => l.trim()), [
    "» La contraseña tiene que tener al menos 10 letras", "» Falta el nombre", "» La contraseña no puede llevar el nombre", "» Ya hay una cuenta: entra con ella",
    "» Ya hay alguien que se llama ANA", "» Tiene que quedar alguien que administre", "» Esa cuenta ya no existe", "» Ana",
  ]);
  s.parar();
});

// ── enie contraseña ──

const cambiar = (args: string[], escribe: string[] = []) => {
  const r = spawnSync(process.execPath, [resolve(import.meta.dirname, "../src/cli.ts"), "contraseña", ...args], { cwd: dir, encoding: "utf8", input: escribe.map((l) => `${l}\n`).join("") });
  return [r.status, (r.stdout + r.stderr).trim()] as [number, string];
};
test("enie contraseña: quien la ha olvidado vuelve a entrar, con el servidor en marcha", async () => {
  const s = await conCuentas("olvido"), a = await s.entrar("Íñigo", "cañas y barro");
  // Sin nombre, enseña quién hay y pregunta.
  const [bien, dicho] = cambiar(["olvido.db"], ["íñigo", "recién estrenada", "recién estrenada"]);
  assert.equal(bien, 0, dicho);
  assert.match(dicho, /Ana\n {2}Íñigo \(administra\)\nHecho: Íñigo ya puede entrar/);
  assert.ok(!dicho.includes("estrenada"));
  assert.equal((await s.yo(a.galleta))[0], 401);
  assert.deepEqual([(await s.entrar("Íñigo", "cañas y barro")).estado, (await s.entrar("Íñigo", "recién estrenada")).estado, (await s.entrar("Ana", "otra clave larga")).estado], [401, 200, 200]);
  // Lo que no vale no cambia nada.
  for (const [args, escribe, error] of [
    [["olvido.db", "Ana"], ["corta", "corta"], /la contraseña tiene que tener al menos 10 letras\. No se ha cambiado nada/], [["olvido.db", "Ana"], ["una muy larga", "otra muy larga"], /no son iguales/],
    [["olvido.db", "Ana"], [], /al menos 10/], [["olvido.db", "Eva"], [], /no hay nadie que se llame «Eva»/], [["no-existe.db"], [], /no encuentro la base de datos no-existe\.db/],
  ] as [string[], string[], RegExp][]) {
    const [mal, porque] = cambiar(args, escribe);
    assert.equal(mal, 1, porque);
    assert.match(porque, error);
  }
  assert.ok(!existsSync(join(dir, "no-existe.db")));
  assert.equal((await s.entrar("Ana", "otra clave larga")).estado, 200);
  s.parar();
});
test("enie contraseña: lo que no es una base de datos con cuentas", () => {
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite"), bd = new DatabaseSync(join(dir, "vacía.db"));
  bd.exec("CREATE TABLE x (a)");
  bd.close();
  writeFileSync(join(dir, "texto.db"), "esto no es una base de datos, aunque se llame así");
  assert.match(cambiar(["vacía.db"])[1], /en vacía\.db no hay cuentas de ñ\/usuarios/);
  assert.match(cambiar(["texto.db"])[1], /texto\.db no es una base de datos que se pueda leer/);
});
test("en una terminal, la contraseña no se ve al escribirla", async () => {
  const entrada = Object.assign(new PassThrough(), { isTTY: true }), salida = new PassThrough();
  let visto = "";
  salida.on("data", (d) => { visto += d; });
  const p = preguntador({ entrada, salida });
  const secreta = p.preguntar("Clave: ", true);
  entrada.write("pan con tomate\r");
  assert.equal(await secreta, "pan con tomate");
  const nombre = p.preguntar("Nombre: ");
  entrada.write("Ana\r");
  assert.equal(await nombre, "Ana");
  p.cerrar();
  assert.ok(visto.includes("Clave: ") && visto.includes("Ana") && !/pan|tomate/.test(visto), JSON.stringify(visto));
});

test("un servidor compilado lleva dentro sus páginas", async () => {
  writeFileSync(join(dir, "pag.enie"), 'usar "ñ/web"\npágina("Hola") { título("Desde dentro") }\n');
  writeFileSync(join(dir, "con_pag.enie"), 'usar "ñ/servidor"\nservir_página("/", "pag.enie")\nservir_página("/otra", "pag.enie")\nescuchar(0)\n');
  const cli = resolve(import.meta.dirname, "../src/cli.ts"), salida = join(dir, "con_pag.mjs"), r = spawnSync(process.execPath, [cli, "compilar", "con_pag.enie", salida], { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  rmSync(join(dir, "pag.enie"));
  const p = spawn(process.execPath, [salida], { stdio: ["ignore", "pipe", "inherit"] });
  procesos.push(p);
  const url = await new Promise<string>((bien) => p.stdout.on("data", (d) => { const m = /http:\/\/localhost:\d+/.exec(String(d)); if (m) bien(m[0]); }));
  assert.match((await pedir(url))[2] as string, /src="\/app\.js"/);
  assert.match((await pedir(`${url}/app.js`))[2] as string, /Desde dentro/);
  assert.match((await pedir(`${url}/otra`))[2] as string, /src="\/otra\/app\.js"/);
  assert.ok(!readFileSync(salida, "utf8").includes(dir.replaceAll("\\", "\\\\")));
  p.kill();
});
