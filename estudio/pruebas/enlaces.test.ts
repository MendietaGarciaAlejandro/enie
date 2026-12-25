import assert from "node:assert/strict";
import { test } from "node:test";
import { EJEMPLOS } from "../editor/ejemplos.ts";
import { desempaquetar, empaquetar } from "../editor/enlaces.ts";

test("un programa va y vuelve en un enlace", async () => {
  for (const x of ["", "ñ", `mostrar("¡Olé! 🎵 {1 + 1}")\r\n\tfin`, ...Object.values(EJEMPLOS)]) {
    const e = await empaquetar(x);
    assert.match(e, /^programa=[\w-]*$/);
    assert.equal(await desempaquetar(e), x);
  }
});

test("los ejemplos caben en un enlace que se puede mandar", async () => {
  for (const [n, x] of Object.entries(EJEMPLOS)) assert.ok((await empaquetar(x)).length < 4000, n);
});

test("un enlace que no vale no rompe nada", async () => {
  const bueno = await empaquetar(EJEMPLOS["Primer ritmo"]);
  for (const x of ["", "aprender", "programa=", "programa=%%%", "programa=hola", bueno.slice(0, -10), bueno.replace("programa", "otra")]) assert.equal(await desempaquetar(x), undefined, x);
});

test("un enlace pequeño no puede llenar la memoria", async () => {
  const bomba = await empaquetar("a".repeat(20_000_000));
  assert.ok(bomba.length < 50_000);
  assert.equal(await desempaquetar(bomba), undefined);
});
