import assert from "node:assert/strict";
import { test } from "node:test";
import { escenario } from "./ayuda.ts";

/** Cosas del lenguaje que tienen que llevar el ritmo. */

test("encadenar transformaciones de una melodía", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { [Do4, Mi4].subir(1).sonar() }
ampliar Lista<Número> { función subir(n: Número) { devolver este.mapear(x => x + n) }
 función sonar() { para n en este { nota(n)\n esperar(1) } } }`);
  assert.deepEqual(await e.hasta(1.05), ["0 61", "0.5 65", "1 61"]);
  assert.deepEqual(e.fallos, []);
});

test("una melodía infinita en un en_vivo", async () => {
  const e = escenario();
  e.evaluar(`constante sig = [Do4, Re4, Mi4].secuencia().repetida().lector()\nen_vivo "a" { nota(sig())\n esperar(0.5) }`);
  assert.deepEqual(await e.hasta(0.8), ["0 60", "0.25 62", "0.5 64", "0.75 60"]);
  assert.deepEqual(e.fallos, []);
});

test("según con pausas lleva el ritmo en un en_vivo", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { según vuelta() % 2 { 0 => { nota(Do4)\n esperar(1) }\n sino => { nota(Re4)\n esperar(0.5) } } }`);
  assert.deepEqual(await e.hasta(0.8), ["0 60", "0.5 62", "0.75 60"]);
  assert.deepEqual(e.fallos, []);
});
