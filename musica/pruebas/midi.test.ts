import assert from "node:assert/strict";
import { test } from "node:test";
import { wav } from "../sonido/grabar.ts";
import { escenario } from "./ayuda.ts";

const USAR = 'usar "ñ/midi"\n';

test("manda notas y mandos a su tiempo, y apaga cada nota", async () => {
  const e = escenario();
  e.evaluar(USAR + `midi(Do4, 2, 1)
midi([Do4, Mi4], canal: 10, salida: "sinte")
esperar(1)
mandar_control(74, 0.5, canal: 2)
mostrar(salidas_midi(), entradas_midi())`);
  await e.hasta(0.6);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.enviados, ["0 144 60 127", "0.98 128 60 0", "0 153 60 89 sinte", "0.48 137 60 0 sinte", "0 153 64 89 sinte", "0.48 137 64 0 sinte", "0.5 177 74 64"]);
  assert.deepEqual(e.sonados.map((s) => s.fuente!.slice(...s.tramo!)), ["midi(Do4, 2, 1)", ...Array(2).fill('midi([Do4, Mi4], canal: 10, salida: "sinte")')]);
});
test("un patrón se puede tocar en otro aparato, también la percusión", async () => {
  const e = escenario();
  e.evaluar(USAR + `sonar("a", notas("do4 ~").volumen(1).efecto("eco").por_midi(2))\nsonar("b", golpes("bombo caja").por_midi(10, "x"))`);
  assert.deepEqual(await e.hasta(1.1), []);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.enviados.filter((x) => / (145|153) /.test(x)), ["0 145 60 127", "0 153 36 89 x", "1 153 38 89 x"]);
});
test("un teclado toca al momento, y al soltar la tecla se apaga", async () => {
  const e = escenario();
  e.evaluar(USAR + `con_efecto("eco") { teclado { tono, fuerza => nota([tono, tono + 7], volumen: fuerza) } }\nteclado(canal: 2) { tono, _ => midi(tono) }`);
  await e.hasta(1);
  e.recibir(0x90, 60, 127);
  assert.deepEqual(await e.hasta(1), ["0.905 60 +eco", "0.905 67 +eco"]);
  await e.hasta(1.5);
  e.recibir(0x80, 60, 0);
  assert.deepEqual(e.cambios, ["1.4 suelta 60", "1.4 suelta 67"]);
  // Por el canal 2 responden los dos; el segundo manda la nota y, al soltar, la apaga.
  e.recibir(0x91, 62, 64);
  assert.deepEqual(e.enviados.map((x) => x.split(" ").slice(1).join(" ")), ["144 62 89"]);
  e.recibir(0x91, 62, 0);
  assert.equal(e.enviados.at(-1)!.split(" ").slice(1).join(" "), "128 62 0");
  assert.deepEqual(e.fallos, []);
});
test("con el pedal pisado las notas siguen, y los mandos se leen", async () => {
  const e = escenario();
  e.evaluar(USAR + `teclado { tono, _ => nota(tono, corte: 100 + control(74, 1) * 1000) }`);
  await e.hasta(0.2);
  e.recibir(0x90, 60, 100);
  e.recibir(0xb0, 74, 0);
  e.recibir(0xb0, 64, 127);
  e.recibir(0x90, 62, 100);
  e.recibir(0x80, 60, 0);
  assert.deepEqual(e.cambios, []);
  e.recibir(0xb0, 64, 0);
  assert.deepEqual(e.cambios, ["0.1 suelta 60"]);
  assert.deepEqual(e.timbres.map((t) => t.corte), [1100, 100]);
});
test("al cambiar el programa, el teclado cambia con él, y sin él se calla", async () => {
  const e = escenario();
  const pulsar = async () => { e.recibir(0x90, 60, 100); e.recibir(0x80, 60, 0); await Promise.resolve(); return e.sonidos.splice(0).map((s) => s.split(" ")[1]); };
  e.evaluar(USAR + "teclado { tono, _ => nota(tono) }\nen_vivo \"a\" { teclado(canal: 1) { _, _2 => nota(1) }\n esperar(4) }");
  await e.hasta(0.2);
  assert.deepEqual(await pulsar(), ["60", "1"]);
  e.evaluar(USAR + "teclado { tono, _ => nota(tono + 12) }");
  await e.hasta(4.5);
  assert.deepEqual(await pulsar(), ["72"]);
  e.evaluar("nota(nulo)");
  await e.hasta(5);
  assert.deepEqual(await pulsar(), []);
  assert.deepEqual(e.fallos, []);
});
test("los errores de MIDI se entienden", async () => {
  for (const [codigo, mensaje] of [
    ["midi(Do4, canal: 17)", /El canal tiene que estar entre 1 y 16/], ["mandar_control(74, 2)", /El valor tiene que estar entre 0 y 1/],
    ['sonar("a", golpes("loop").por_midi())', /«loop» no tiene una nota MIDI/],
  ] as const) {
    const e = escenario();
    e.evaluar(USAR + codigo);
    await e.hasta(0.2);
    assert.match(e.fallos[0] ?? "nada", mensaje);
  }
  const e = escenario();
  e.evaluar(USAR + 'teclado { tono, _ => lanzar "uy" }');
  await e.hasta(0.2);
  e.recibir(0x90, 60, 100);
  await e.hasta(0.3);
  assert.deepEqual(e.fallos, ["teclado: uy"]);
});
test("un WAV dice bien lo que lleva dentro", async () => {
  const b = new DataView(await wav([Int16Array.of(1, -2), Int16Array.of(3, 4)], 48000).arrayBuffer());
  assert.equal(b.byteLength, 52);
  assert.deepEqual([b.getUint32(4, true), b.getUint16(22, true), b.getUint32(24, true), b.getUint32(40, true), b.getInt16(46, true)], [44, 2, 48000, 8, -2]);
});
