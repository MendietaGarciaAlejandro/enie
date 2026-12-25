import assert from "node:assert/strict";
import { test } from "node:test";
import { estirar } from "../sonido/estirar.ts";

const HZ = 44100, seno = (hz: number, s: number) => Float32Array.from({ length: HZ * s }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / HZ));
/** Cuántas veces por segundo cruza el cero hacia arriba, sin contar los bordes. */
function tono(x: Float32Array): number {
  const cruces: number[] = [];
  for (let i = 2000; i < x.length - 4000; i++) if (x[i - 1] < 0 && x[i] >= 0) cruces.push(i - x[i] / (x[i] - x[i - 1]));
  return ((cruces.length - 1) * HZ) / (cruces.at(-1)! - cruces[0]);
}
const fuerza = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

test("estirar cambia la duración y no el tono ni el volumen", () => {
  for (const hz of [110, 440, 1234]) {
    for (const factor of [0.5, 0.8, 1.3, 2, 3.7]) {
      const x = seno(hz, 1), [y] = estirar([x], factor);
      assert.equal(y.length, Math.round(HZ * factor));
      assert.ok(Math.abs(tono(y) - hz) < hz * 0.005, `${hz} Hz ×${factor}: ${tono(y)}`);
      assert.ok(Math.abs(fuerza(y.subarray(0, -4000)) / fuerza(x) - 1) < 0.05, `${hz} Hz ×${factor}: ${fuerza(y) / fuerza(x)}`);
      let salto = 0;
      for (let i = 1; i < y.length - 4000; i++) salto = Math.max(salto, Math.abs(y[i] - y[i - 1]));
      assert.ok(salto < (Math.PI * hz * 1.3) / HZ, `${hz} Hz ×${factor} tiene un corte`);
    }
  }
});
test("los golpes siguen donde les toca", () => {
  const x = new Float32Array(HZ * 2);
  for (const t of [0, 0.5, 1, 1.5]) for (let i = 0; i < 2000; i++) x[HZ * t + i] = Math.sin(i * 0.3) * Math.exp(-i / 400);
  for (const factor of [0.75, 1.5]) {
    const [y] = estirar([x], factor);
    for (const t of [0, 0.5, 1, 1.5]) {
      const c = Math.round(HZ * t * factor), a = Math.max(0, c - 900);
      assert.ok(fuerza(y.subarray(a, c + 1500)) > 0.1, `falta el golpe del ${t} con ×${factor}`);
      assert.ok(fuerza(y.subarray(c + HZ * 0.2 * factor, c + HZ * 0.3 * factor)) < 0.01);
    }
  }
});
test("aguanta sonidos muy cortos, vacíos y en estéreo", () => {
  assert.equal(estirar([new Float32Array(10).fill(0.1)], 2)[0].length, 20);
  assert.equal(estirar([new Float32Array(1)], 0.1)[0].length, 1);
  const [a, b] = estirar([seno(300, 0.5), seno(300, 0.5).map((v) => -v / 2)], 1.4);
  assert.ok(a.every((v, i) => Math.abs(v + 2 * b[i]) < 1e-5));
});
