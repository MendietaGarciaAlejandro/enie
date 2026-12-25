import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { escenario } from "./ayuda.ts";

/** Toca una pieza entera, y un poco más, y cuenta lo que suena en cada compás: `{ bombo: 4, nota: 3 }`. */
async function compases(nombre: string, pulsosPorMinuto: number, cuantos: number): Promise<Record<string, number>[]> {
  const e = escenario();
  e.evaluar(readFileSync(new URL(`../../ejemplos/${nombre}.enie`, import.meta.url), "utf8"));
  const compas = 240 / pulsosPorMinuto;
  await e.hasta(cuantos * compas + 0.05);
  assert.deepEqual(e.fallos, []);
  const r = Array.from({ length: cuantos }, (): Record<string, number> => ({}));
  for (const s of e.sonados) {
    const c = r[Math.floor((s.cuando - 0.1) / compas + 1e-6)], que = s.muestra ?? `notas ${s.bucle}`;
    if (c) c[que] = (c[que] ?? 0) + 1;
  }
  return r;
}

test("Marea, con bucles, suena entera y vuelve a empezar", async () => {
  const c = await compases("marea", 104, 40);
  const hay = (que: string) => c.map((x) => (x[que] ? "x" : ".")).join("");
  // Ocho compases de calma, ocho subiendo, dieciséis arriba y cuatro bajando.
  assert.equal(hay("bombo_grave"), ".".repeat(16) + "x".repeat(16) + "........");
  assert.equal(hay("palmas"), ".".repeat(8) + "x".repeat(24) + "........");
  assert.equal(hay("notas bajo"), ".".repeat(8) + "x".repeat(28) + "....");
  assert.equal(hay("notas acordes"), "x".repeat(40));
  assert.match(hay("notas melodía"), /^(?=.*x)[x.]{32}\.{4}/);
  assert.ok(c.every((x) => !x.bombo_grave || x.bombo_grave === 4));
});
test("Tranvía, con patrones, sigue su arreglo", async () => {
  const c = await compases("tranvia", 126, 32);
  const hay = (que: string) => c.map((x) => (x[que] ? "x" : ".")).join("");
  assert.equal(hay("bombo_grave"), "........" + "x".repeat(8) + "...." + "x".repeat(8) + "....");
  assert.equal(hay("palmas"), "...." + "x".repeat(12) + ".".repeat(16));
  assert.equal(hay("bateria_120"), ".".repeat(16) + "x".repeat(12) + "....");
  // Con una parte de cada cuatro redoblada, ocho trozos son diez.
  assert.equal(c[16].bateria_120, 10);
  assert.ok(c.every((x) => x["notas tranvía"] >= 3));
});
