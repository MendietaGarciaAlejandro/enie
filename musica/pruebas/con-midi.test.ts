import assert from "node:assert/strict";
import { test } from "node:test";
import { escenario } from "./ayuda.ts";

/** Lo que va dentro de con_midi suena en otro sitio, y no aquí. */

test("con_midi manda las notas y los golpes de su bloque, y nada más", async () => {
  const e = escenario();
  e.evaluar(`con_midi(canal: 3, salida: "sinte") {
    nota([Do4, Mi4], 1, 0.5)
    tocar(caja)
}
nota(Sol4)`);
  assert.deepEqual(await e.hasta(0.3), ["0 67"]);
  assert.deepEqual(e.enviados.map((x) => x.replace(/^\S+ /, "")), ["146 60 64 sinte", "130 60 0 sinte", "146 64 64 sinte", "130 64 0 sinte", "146 38 127 sinte", "130 38 0 sinte"]);
  assert.deepEqual(e.fallos, []);
});

test("mezclar también cuenta en lo que va por MIDI", async () => {
  const e = escenario();
  e.evaluar(`mezclar("a", 0.5)
en_vivo "a" { con_midi() { nota(Do4, volumen: 1) }
esperar(1) }`);
  await e.hasta(0.3);
  assert.match(e.enviados[0], /144 60 64$/);
});

test("con_midi avisa de lo que no puede mandar", async () => {
  for (const [codigo, mensaje] of [["con_midi(canal: 0) { nota(Do4) }", /El canal tiene que estar entre 1 y 16/], ['con_midi() { tocar("loop") }', /«loop» no tiene una nota MIDI/]] as const) {
    const e = escenario();
    e.evaluar(codigo);
    await e.hasta(0.2);
    assert.match(e.fallos[0] ?? "nada", mensaje);
  }
});
