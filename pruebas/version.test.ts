import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const leer = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("la versión es la misma en todas partes, y las notas hablan de ella", () => {
  const { version, workspaces } = JSON.parse(leer("package.json"));
  for (const f of [...workspaces.map((c: string) => `${c}/package.json`), "vscode/package.json", "package-lock.json"]) assert.equal(JSON.parse(leer(f)).version, version, f);
  // Las notas de GitHub salen de esta sección. Sus enlaces tienen que ir enteros: desde allí, los relativos no llegan.
  const notas = leer("CAMBIOS.md").replaceAll("\r\n", "\n").split(/^## /m).find((x) => x.startsWith(`${version}\n`));
  assert.ok(notas, `CAMBIOS.md no dice nada de ${version}`);
  for (const [, a] of notas.matchAll(/\]\(([^)]+)\)/g)) assert.match(a, /^https:/);
  for (const [, v] of notas.matchAll(/enie-(\d+\.\d+\.\d+)/g)) assert.equal(v, version);
});

test("el nombre de la app de Mac está escrito como sus archivos", () => {
  // Mac guarda la «Ñ» como «N» más tilde. Si aquí va en una sola letra, la app no encuentra sus programas auxiliares y se cierra.
  const { mac, productName } = JSON.parse(leer("escritorio/instalador.json")), nombre = mac.extendInfo.CFBundleName;
  assert.equal(nombre, productName.normalize("NFD"));
  assert.notEqual(nombre, productName);
});
