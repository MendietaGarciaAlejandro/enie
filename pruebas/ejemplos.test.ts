import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { EJEMPLOS } from "@enie/estudio/editor/ejemplos.ts";
import { PAQUETES } from "@enie/estudio/paquete.ts";
import { FECHAS } from "@enie/lenguaje/biblioteca/fechas.ts";
import { USUARIOS } from "@enie/lenguaje/biblioteca/usuarios-enie.ts";
import { formatear } from "@enie/lenguaje/nucleo/formateador.ts";
import { conocer } from "@enie/lenguaje/terminal.ts";

const raiz = resolve(import.meta.dirname, "..");

test("todo lo que hay escrito en Ñ está en orden", () => {
  const bibliotecas = { "ñ/fechas": FECHAS, "ñ/usuarios": USUARIOS, ...conocer(PAQUETES).escritas };
  const deCarpeta = (c: string) => readdirSync(join(raiz, c), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".enie")).map((f): [string, string] => [`${c}/${f}`, readFileSync(join(raiz, c, f), "utf8").replaceAll("\r\n", "\n")]);
  const todos = [...Object.entries(bibliotecas).map(([n, c]): [string, string] => [n, c.trimStart()]), ...Object.entries(EJEMPLOS), ...deCarpeta("ejemplos"), ...deCarpeta("estudio/paginas")];
  for (const [nombre, codigo] of todos) assert.equal(formatear(codigo), codigo, nombre);
});

test("el programa de gestión pasa sus propias pruebas, escritas en Ñ", () => {
  const r = spawnSync(process.execPath, [join(raiz, "enie.ts"), "probar", join(raiz, "ejemplos/gestion/pruebas.enie")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /10 bien/);
});
