import assert from "node:assert/strict";
import { test } from "node:test";
import { EJEMPLOS } from "../editor/ejemplos.ts";
import { escenario } from "./ayuda.ts";

for (const [nombre, codigo] of Object.entries(EJEMPLOS).filter(([, c]) => /ñ\/(música|patrones)/.test(c))) {
  test(`ejemplo del editor: ${nombre}`, async () => {
    const e = escenario();
    e.evaluar(codigo.replace('usar "ñ/música"', ""));
    assert.ok((await e.hasta(20)).length > 20);
    assert.deepEqual(e.fallos, []);
  });
}
