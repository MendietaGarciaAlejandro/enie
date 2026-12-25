import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import { EFECTOS_DISPONIBLES, MUESTRAS, SINTES } from "../src/biblioteca/musica.ts";

/**
 * Calcula cada sonido sin tocarlo y lo mide, porque nadie va a escucharlos todos en cada cambio.
 * Con ENIE_VER=1 enseña las medidas.
 */

export interface Medida {
  nombre: string;
  /** Lo más alto, el volumen medio mientras suena y lo que queda al final. */
  pico: number; volumen: number; cola: number;
  /** Lo que se desvía de su nota, en centésimas de semitono. */
  cents: number;
  /** Cuánto pesa lo agudo, de 0 a 1. */
  brillo: number;
  /** El salto más brusco de la onda: un «clic» lo dispara. */
  aspereza: number;
  izquierda: number; derecha: number; raro: boolean;
}

const dir = mkdtempSync(join(tmpdir(), "enie-sonido-"));
const { outputFiles } = await build({ entryPoints: [join(import.meta.dirname, "sonido-pagina.ts")], bundle: true, write: false, format: "iife", globalName: "enie", logLevel: "error" });
writeFileSync(join(dir, "pagina.js"), outputFiles[0].text);
writeFileSync(join(dir, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), fs = require("fs"), path = require("path");
app.whenReady().then(async () => {
  try {
    const v = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
    await v.loadURL("about:blank");
    const r = await v.webContents.executeJavaScript(fs.readFileSync(path.join(__dirname, "pagina.js"), "utf8") + ";enie.medirTodo()");
    fs.writeFileSync(path.join(__dirname, "medidas.json"), JSON.stringify(r));
    app.exit(0);
  } catch (e) { fs.writeFileSync(path.join(__dirname, "medidas.json"), JSON.stringify({ error: String(e && e.stack || e) })); app.exit(1); }
});`);
const electron = createRequire(import.meta.url)("electron") as string;
const p = spawn(electron, [join(dir, "main.cjs"), `--user-data-dir=${join(dir, "perfil")}`, ...(process.platform === "linux" && process.env.CI ? ["--no-sandbox"] : [])], { stdio: "ignore" });
const limite = setTimeout(() => p.kill("SIGKILL"), 120_000);
const codigo = await new Promise((r) => p.on("exit", r));
clearTimeout(limite);
const leido = createRequire(import.meta.url)(join(dir, "medidas.json")) as Medida[] | { error: string };
rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
if (!Array.isArray(leido)) throw new Error(`No se pudo medir (código ${codigo}): ${leido.error}`);
const medidas = new Map(leido.map((m) => [m.nombre, m]));
if (process.env.ENIE_VER) {
  for (const m of leido) console.log(m.nombre.padEnd(20), ...[m.pico, m.volumen, m.cola, m.brillo, m.izquierda, m.derecha, m.aspereza].map((x) => x.toFixed(4)), m.cents);
}

const de = (n: string) => { const m = medidas.get(n); assert.ok(m, `falta ${n}`); return m; };
const db = (a: number, b: number) => 20 * Math.log10(a / b);

test("todo suena, sin valores raros ni saturar", () => {
  for (const m of leido) {
    assert.ok(!m.raro, `${m.nombre} da valores que no son números`);
    assert.ok((m.nombre === "banco sin esa nota" ? m.pico === 0 : m.pico > 0.02) && m.pico <= 1, `${m.nombre} tiene un pico de ${m.pico}`);
  }
  for (const n of [...SINTES, ...MUESTRAS, ...Object.keys(EFECTOS_DISPONIBLES).map((e) => `con ${e}`)]) de(n);
});
test("las notas se apagan", () => { for (const n of SINTES) assert.ok(de(n).cola < 0.002, `${n} deja ${de(n).cola}`); });
test("los sintetizadores tienen una fuerza parecida", () => {
  const suya = de("triangulo").volumen;
  for (const n of SINTES) {
    for (const donde of ["", " grave", " agudo"]) { const x = db(de(n + donde).volumen, suya); assert.ok(Math.abs(x) <= (donde ? 6 : 4), `${n}${donde} está a ${x.toFixed(1)} dB`); }
  }
});
test("están afinados, en grave y en agudo", () => {
  for (const n of SINTES.filter((s) => s !== "ruido")) {
    // Estos llevan voces desafinadas a propósito, y la que más se oye va cambiando.
    const margen = ["supersierra", "colchon", "cuerdas"].includes(n) ? 45 : 20;
    for (const donde of ["", " grave", " agudo"]) assert.ok(Math.abs(de(n + donde).cents) <= margen, `${n}${donde} se desvía ${de(n + donde).cents} cents`);
  }
});
test("cada ajuste hace lo que dice", () => {
  assert.ok(de("corte bajo").brillo < de("corte alto").brillo / 2, "el corte quita agudos");
  assert.ok(de("barrido").brillo > de("corte bajo").brillo * 1.3, "el barrido empieza más agudo");
  assert.ok(de("banco barrido").volumen > de("banco filtrado").volumen * 1.5, "también en los instrumentos");
  assert.ok(de("izquierda").izquierda > 5 * de("izquierda").derecha, "lado -0.8");
  assert.ok(de("derecha").derecha > 5 * de("derecha").izquierda, "lado 0.8");
  assert.ok(de("ataque lento").volumen < de("sierra").volumen * 0.7, "el ataque lento tarda en llegar");
  assert.ok(de("golpe a la derecha").derecha > 5 * de("golpe a la derecha").izquierda);
  assert.ok(de("golpe apagado").brillo < de("caja").brillo / 2);
});
test("cada efecto cambia el sonido", () => {
  const seco = de("sin efecto");
  for (const e of Object.keys(EFECTOS_DISPONIBLES)) {
    const m = de(`con ${e}`), d = Math.abs(db(m.volumen, seco.volumen)) + Math.abs(m.brillo - seco.brillo) * 20 + Math.abs(db(m.pico, seco.pico)) + Math.abs(db(Math.max(m.cola, 1e-5), Math.max(seco.cola, 1e-5))) / 10;
    assert.ok(d > 0.3, `${e} casi no se nota (${d.toFixed(2)})`);
    assert.ok(Math.abs(db(m.volumen, seco.volumen)) < 8, `${e} cambia demasiado el volumen`);
  }
});

test("cada ajuste propio de un efecto se nota", () => {
  const vistos = leido.filter((m) => m.nombre.endsWith(" menos")).map((m) => m.nombre.slice(0, -6));
  assert.equal(vistos.length, 12);
  for (const n of vistos) {
    const a = de(`${n} menos`), b = de(`${n} más`);
    const d = Math.abs(db(b.volumen, a.volumen)) + Math.abs(db(b.brillo, a.brillo)) + Math.abs(db(b.pico, a.pico));
    assert.ok(d > 0.5, `${n} casi no se nota (${d.toFixed(2)})`);
    assert.ok(a.cola < 0.02 && b.cola < 0.02, `${n} no se apaga`);
  }
  // La puerta abierta el 90 % deja pasar unas nueve veces más energía que al 10 %.
  const razon = (de("puerta ancho más").volumen / de("puerta ancho menos").volumen) ** 2;
  assert.ok(razon > 5 && razon < 14, `la puerta: ${razon.toFixed(1)}`);
});
test("el eco que rebota se oye primero por la izquierda", () => assert.ok(de("ping fijo").izquierda > de("ping fijo").derecha * 5));

test("los instrumentos grabados suenan afinados, se sostienen y se apagan", () => {
  const suya = de("triangulo").volumen;
  // El de fuerza floja suena una octava más grave que el fuerte: 110 Hz no es lo que se busca aquí.
  for (const n of ["banco", "banco grave", "banco agudo", "banco cambia"]) {
    // La grabación está a 441 Hz: 4 cents de más.
    assert.ok(Math.abs(de(n).cents - 4) <= 4, `${n} se desvía ${de(n).cents} cents`);
    assert.ok(de(n).cola < 0.002, `${n} deja ${de(n).cola}`);
    assert.ok(Math.abs(db(de(n).volumen, suya)) < 6, `${n} está a ${db(de(n).volumen, suya).toFixed(1)} dB`);
  }
  // Con fuerza, la grabación más aguda.
  assert.ok(de("banco fuerte").brillo > de("banco flojo").brillo * 1.8);
  assert.ok(de("banco kit").volumen > 0.01);
  assert.ok(de("banco filtrado").volumen < de("banco").volumen / 2 && de("banco filtrado").derecha > 3 * de("banco filtrado").izquierda);
  assert.ok(de("banco se suelta").volumen < de("banco").volumen * 0.85 && de("banco se suelta").cola < 1e-4);
});
test("una nota cambia mientras suena", () => {
  for (const n of ["sierra", "electrico", "guitarra", "acido"]) assert.ok(Math.abs(de(`${n} sube`).cents) < 20, `${n} se queda a ${de(`${n} sube`).cents} cents`);
  const normal = de("seno largo");
  assert.ok(de("se calla").volumen < normal.volumen * 0.65 && de("se calla").volumen > normal.volumen * 0.4);
  assert.ok(de("aparece").volumen > normal.volumen * 0.7 && de("aparece").volumen < normal.volumen * 0.95);
  assert.ok(de("se arrepiente").volumen > normal.volumen * 0.85 && de("se arrepiente").volumen < normal.volumen * 0.99);
  assert.ok(de("se va a la derecha").derecha > de("se va a la derecha").izquierda * 1.8);
  assert.ok(de("se filtra").volumen < normal.volumen * 0.7);
  assert.ok(de("se abre").brillo > de("cerrado").brillo * 1.5);
  assert.ok(de("golpe que se frena").brillo < de("platillo").brillo * 0.9);
});
test("los cambios no hacen «clic»", () => {
  const normal = de("seno largo").aspereza;
  assert.ok(de("se suelta").volumen < de("seno largo").volumen * 0.7);
  for (const n of ["se calla", "se suelta", "aparece", "se arrepiente", "se va a la derecha", "se filtra"]) assert.ok(de(n).aspereza < normal * 2, `${n}: ${(de(n).aspereza / normal).toFixed(1)} veces más brusco`);
});
test("el canal de un bucle no cambia el sonido en el centro, y obedece mientras suena", () => {
  const fijo = de("canal fijo"), seno = de("seno largo"), flojo = de("canal flojo"), derecha = de("canal a la derecha");
  assert.ok(Math.abs(db(fijo.volumen, seno.volumen)) < 0.5, `cambia el volumen ${db(fijo.volumen, seno.volumen).toFixed(2)} dB`);
  assert.ok(Math.abs(db(fijo.izquierda, fijo.derecha)) < 0.2);
  assert.ok(db(flojo.volumen, fijo.volumen) < -3, `baja ${db(flojo.volumen, fijo.volumen).toFixed(1)} dB`);
  assert.ok(db(derecha.derecha, derecha.izquierda) > 3);
  for (const x of [flojo, derecha]) assert.ok(x.aspereza < fijo.aspereza * 2 && !x.raro, "hace clic");
});
test("cada efecto cambia mientras suena", () => {
  for (const n of Object.keys(EFECTOS_DISPONIBLES)) {
    const a = de(`${n} fijo`), b = de(`${n} cambia`);
    const d = Math.abs(db(b.volumen, a.volumen)) + Math.abs(db(b.izquierda / b.derecha, a.izquierda / a.derecha)) + Math.abs(db(b.brillo, a.brillo));
    assert.ok(d > 0.1, `${n} no se entera del cambio (${d.toFixed(3)})`);
    assert.ok(!b.raro && b.pico < 0.35, `${n} da un golpe de volumen al cambiar: ${b.pico}`);
  }
});
