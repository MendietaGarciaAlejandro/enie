import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { test } from "node:test";

const raiz = resolve(import.meta.dirname, "..");

test("el programa de gestión pasa sus propias pruebas, escritas en Ñ", () => {
  const r = spawnSync(process.execPath, [join(raiz, "src/cli.ts"), "probar", join(raiz, "ejemplos/gestion/pruebas.enie")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /10 bien/);
});
