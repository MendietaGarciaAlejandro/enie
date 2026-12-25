import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { correr } from "./ayuda.ts";

/**
 * ñ/datos contra servidores. PostgreSQL se prueba siempre, con uno pequeño que va dentro de las pruebas. En GitHub
 * hay además servidores de verdad: ENIE_POSTGRES, ENIE_MYSQL y ENIE_MARIADB dicen dónde están. Se borra lo que haya en ellos.
 */

const puertoLibre = () => new Promise<number>((r) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address() as AddressInfo; s.close(() => r(port)); }); });
/** La orden, sin bloquear: el servidor de bolsillo está en este mismo proceso. */
const enie = (args: string[], escribe = "") => new Promise<[number | null, string]>((r) => {
  const p = spawn(process.execPath, [resolve(import.meta.dirname, "../src/cli.ts"), ...args], { stdio: ["pipe", "pipe", "pipe"] });
  let s = "";
  for (const x of [p.stdout, p.stderr]) x.on("data", (d) => { s += d; });
  p.on("close", (c) => r([c, s.trim()]));
  p.stdin.end(escribe);
});
const servidores: [nombre: string, motor: "postgresql" | "mysql", url: () => string | undefined][] = [
  ["PostgreSQL de bolsillo", "postgresql", () => bolsillo], ["PostgreSQL", "postgresql", () => process.env.ENIE_POSTGRES],
  ["MySQL", "mysql", () => process.env.ENIE_MYSQL], ["MariaDB", "mysql", () => process.env.ENIE_MARIADB],
];

let bolsillo: string | undefined, parar = async () => {};
before(async () => {
  const { PGlite } = await import("@electric-sql/pglite"), { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  const db = await PGlite.create(), port = await puertoLibre(), s = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 20 });
  await s.start();
  bolsillo = `postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`;
  parar = async () => { await s.stop(); await db.close(); };
});
after(() => parar());

for (const [nombre, motor, url] of servidores) {
  /** Cada prueba empieza sin las tablas que usa, y cierra lo que abre. */
  const da = (que: string, codigo: string, sale: string[]) => test(`${nombre}: ${que}`, async (t) => {
    if (!url()) return t.skip("no hay servidor: se prueba en GitHub");
    const tablas = [...new Set([...codigo.matchAll(/CREATE TABLE (\p{L}+)/gu)].map((m) => m[1]))].reverse();
    assert.deepEqual(await correr(`usar "ñ/datos"\nconstante bd = abrir("${url()}")\n${[...tablas, "enie_sesiones", "enie_usuarios"].map((x) => `bd.ejecutar("DROP TABLE IF EXISTS ${x}")`).join("\n")}\n${codigo}\nbd.cerrar()`), sale);
  });
  const pg = motor === "postgresql";

  da("guarda y lee cada tipo", `usar "ñ/fechas"
enumeración Estado { Pendiente, Pagada }
estructura Factura { cliente: Texto, total: Decimal, pagada: Lógico, emitida: Fecha, a_las: Momento, estado: Estado, veces: Número, nota: Texto? }
bd.ejecutar("CREATE TABLE facturas (cliente VARCHAR(100), total DECIMAL(12, 2), pagada BOOLEAN, emitida DATE, a_las ${pg ? "TIMESTAMP" : "DATETIME"}, estado VARCHAR(20), veces BIGINT, nota TEXT)")
constante f = Factura("O'Hara; DROP TABLE facturas -- ñ€😀", 1234567.80, verdadero, fecha(2026, 2, 28), fecha(2026, 12, 31).a_las(hora(9, 30, 5)), Estado.Pagada, 9007199254740991, nulo)
mostrar(bd.ejecutar("INSERT INTO facturas VALUES ({f.cliente}, {f.total}, {f.pagada}, {f.emitida}, {f.a_las}, {f.estado}, {f.veces}, {f.nota})"))
constante fs: Lista<Factura> = bd.consultar("SELECT * FROM facturas WHERE cliente = {f.cliente} AND pagada = {verdadero}")
mostrar(fs == [f], fs[0].total + 0.20, bd.motor)`, ["1", `verdadero 1234568.00 ${motor}`]);

  da("cuentas y sumas", `bd.ejecutar("CREATE TABLE t (n INTEGER, p DECIMAL(10, 2), r DOUBLE PRECISION)")
para i en 1..4 { bd.ejecutar("INSERT INTO t VALUES ({i}, {Decimal(i) / 4}, {i / 8})") }
estructura Resumen { cuántas: Número, suma: Número, dinero: Decimal, media: Número, tope: Número }
constante r: Lista<Resumen> = bd.consultar("SELECT COUNT(*) AS cuántas, SUM(n) AS suma, SUM(p) AS dinero, AVG(n) AS media, MAX(r) AS tope FROM t")
mostrar(r)`, ["[Resumen(cuántas: 4, suma: 10, dinero: 2.50, media: 2.5, tope: 0.5)]"]);

  da("LIMIT, IN y lo que se cambia", `bd.ejecutar("CREATE TABLE t (n INTEGER)")
para i en 1..5 { bd.ejecutar("INSERT INTO t VALUES ({i})") }
constante cuántas = 2
mostrar(bd.consultar("SELECT n FROM t WHERE n > {1} ORDER BY n LIMIT {cuántas}").mapear(f => f.n), bd.ejecutar("UPDATE t SET n = n WHERE n < {3}"), bd.ejecutar("DELETE FROM t WHERE n IN ({1}, {9})"), bd.ejecutar("DELETE FROM t WHERE n = {99}"))`, ["[2, 3] 2 1 0"]);

  da("una transacción se guarda entera o no se guarda", `bd.ejecutar("CREATE TABLE t (n INTEGER)")
función cuántas(): Número { devolver bd.consultar("SELECT COUNT(*) AS c FROM t")[0].c }
intentar { bd.transacción {
    bd.ejecutar("INSERT INTO t VALUES (1)")
    mostrar("dentro", cuántas())
    lanzar "No"
} } capturar e { mostrar(e.mensaje, cuántas()) }
intentar { bd.transacción { bd.ejecutar("INSERT INTO t VALUES (1)")
    bd.ejecutar("INSERT INTO no_existe VALUES (1)") } } capturar { mostrar("mal escrita", cuántas()) }
intentar { bd.transacción { bd.transacción {} } } capturar e { mostrar(e.mensaje) }
bd.transacción { bd.ejecutar("INSERT INTO t VALUES (1)") }
mostrar(cuántas())`, ["dentro 1", "No 0", "mal escrita 0", "Ya hay una transacción en marcha: no puede empezar otra hasta que acabe", "1"]);

  da("los errores se explican", `intentar { bd.consultar("SELEC 1") } capturar e { mostrar(e.mensaje.parte(0, 39)) }
intentar { bd.ejecutar("INSERT INTO no_existe VALUES ({1})") } capturar e { mostrar(e.mensaje.contiene("no_existe")) }`, ["La base de datos no acepta la consulta:", "verdadero"]);

  da("ñ/usuarios", `usar "ñ/usuarios"
constante c = abrir_cuentas(bd)
abrir_cuentas(bd)
mostrar(c.hay_alguna(), c.crear_primera("Peña", "una clave larga"), c.crear("Pena", "otra clave larga"))
función di(bloque: () => Nada) { intentar { bloque() } capturar e { mostrar(e.mensaje) } }
di { c.crear("PEÑA", "una clave larga") }
di { c.borrar(1) }
mostrar(c.es_su_contraseña(1, "una clave larga"), c.es_su_contraseña(1, "no es esta clave"))
c.cambiar_contraseña(1, "una muy distinta")
mostrar(c.es_su_contraseña(1, "una clave larga"), c.es_su_contraseña(1, "una muy distinta"))
c.borrar(2)
mostrar(c.todas().mapear(u => u.nombre))`, ['falso Usuario(id: 1, nombre: "Peña", administrador: verdadero) Usuario(id: 2, nombre: "Pena", administrador: falso)', "Ya hay alguien que se llama PEÑA", "Tiene que quedar alguien que administre", "verdadero falso", "falso verdadero", '["Peña"]']);

  // El de bolsillo solo atiende a uno cada vez, así que ahí no se puede ver.
  if (!nombre.includes("bolsillo")) da("mientras una transacción espera, los demás no ven lo que lleva ni se mezclan con ella", `usar "ñ/tiempo"
bd.ejecutar("CREATE TABLE t (n INTEGER)")
función cuántas(): Número { devolver bd.consultar("SELECT COUNT(*) AS c FROM t")[0].c }
hilo { bd.transacción {
    bd.ejecutar("INSERT INTO t VALUES (1)")
    dormir(0.3)
    bd.ejecutar("INSERT INTO t VALUES (2)")
} }
hilo { intentar { bd.transacción {
    bd.ejecutar("INSERT INTO t VALUES (3)")
    dormir(0.1)
    lanzar "fuera"
} } capturar {} }
dormir(0.2)
mostrar(cuántas())
dormir(0.4)
mostrar(cuántas())`, ["0", "2"]);

  test(`${nombre}: un programa termina aunque no cierre la base de datos, y enie contraseña llega hasta ella`, { timeout: 60_000 }, async (t) => {
    if (!url()) return t.skip("no hay servidor: se prueba en GitHub");
    const dir = mkdtempSync(join(tmpdir(), "enie bases-"));
    try {
      writeFileSync(join(dir, "a.enie"), `usar "ñ/datos"\nusar "ñ/usuarios"
constante bd = abrir("${url()}")
bd.ejecutar("DROP TABLE IF EXISTS enie_sesiones")\nbd.ejecutar("DROP TABLE IF EXISTS enie_usuarios")
abrir_cuentas(bd).crear_primera("Ana", "una clave larga")\nmostrar("listo")`);
      writeFileSync(join(dir, "b.enie"), `usar "ñ/datos"\nusar "ñ/usuarios"\nmostrar(abrir_cuentas(abrir("${url()}")).es_su_contraseña(1, "una muy distinta"))`);
      assert.deepEqual(await enie([join(dir, "a.enie")]), [0, "listo"]);
      const [bien, dicho] = await enie(["contraseña", url()!], "una muy distinta\nuna muy distinta\n");
      assert.equal(bien, 0, dicho);
      assert.match(dicho, /Hecho: Ana ya puede entrar/);
      assert.ok(!dicho.includes(new URL(url()!).password + "@"));
      assert.deepEqual(await enie([join(dir, "b.enie")]), [0, "verdadero"]);
    } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); }
  });
}

test("lo que no se puede abrir se explica, sin enseñar la contraseña", async () => {
  const libre = await puertoLibre();
  const sale = await correr(`usar "ñ/datos"
función di(bloque: () => Nada) { intentar { bloque() } capturar e { mostrar(e.mensaje) } }
di { abrir("postgres://ana:secreta@127.0.0.1:${libre}/tienda") }
di { abrir("mysql://ana:secreta@127.0.0.1:${libre}/tienda") }
di { abrir("oracle://ana:secreta@x/y") }
di { abrir("postgres://ana:secreta@[mal/tienda") }`);
  assert.deepEqual(sale, [`No se puede conectar con la base de datos de 127.0.0.1:${libre}`, `No se puede conectar con la base de datos de 127.0.0.1:${libre}`, "No sé abrir «oracle»: puede ser postgres://, mysql:// o un archivo", "La dirección no se entiende: escribe algo como postgres://usuario:contraseña@servidor/base"]);
});
