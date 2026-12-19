import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";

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
