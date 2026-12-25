import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { ESTUDIO } from "@enie/estudio/biblioteca/estudio-enie.ts";
import { PAQUETES } from "@enie/estudio/paquete.ts";
import { FECHAS } from "@enie/lenguaje/biblioteca/fechas.ts";
import { MUSICA } from "@enie/musica/biblioteca/musica-enie.ts";
import { MIDI } from "@enie/musica/biblioteca/midi-enie.ts";
import { OSC } from "@enie/musica/biblioteca/osc-enie.ts";
import { USUARIOS } from "@enie/lenguaje/biblioteca/usuarios-enie.ts";
import { EFECTOS_DISPONIBLES, MUESTRAS, SINTES } from "@enie/musica/biblioteca/musica.ts";
import { PATRONES } from "@enie/musica/biblioteca/patrones.ts";
import { FIRMAS_GLOBALES, FIRMAS_METODOS } from "@enie/lenguaje/nucleo/firmas.ts";
import { formatear } from "@enie/lenguaje/nucleo/formateador.ts";
import { CLAVES, sinTildes } from "@enie/lenguaje/nucleo/lexico.ts";
import { conocer } from "@enie/lenguaje/terminal.ts";
import { correr, errores, probar } from "@enie/estudio/pruebas/ayuda.ts";

/** Lo que dice la documentación tiene que ser verdad, y no puede faltar nada. */

const leer = (f: string) => readFileSync(join(import.meta.dirname, "..", f), "utf8").replaceAll("\r\n", "\n");
const doc = leer("REFERENCIA.md"), guia = leer("GUIA.md");

// ── Los ejemplos ───────────────────────────────────────────────

const bloques = [...doc.matchAll(/^```enie\n([\s\S]*?)^```$/gm)].map((m) => ({ codigo: m[1], linea: doc.slice(0, m.index).split("\n").length + 1 }));
for (const { codigo, linea } of bloques) {
  test(`referencia, línea ${linea}`, async () => {
    assert.equal(formatear(codigo), codigo, "no está en orden");
    const mal = codigo.split("\n").findIndex((l) => l.includes("// ✗ "));
    if (mal >= 0) {
      const es = errores(codigo);
      assert.equal(es.length, 1, es.join("\n"));
      assert.ok(es[0].startsWith(`${mal + 1}: ${codigo.split("\n")[mal].split("// ✗ ")[1]}`), es[0]);
      return;
    }
    const espera = [...codigo.matchAll(/\/\/ → (.*)$/gm)].map((m) => m[1]);
    if (codigo.includes('"ñ/pruebas"')) { assert.deepEqual((await probar(codigo)).map((s) => s[0]), ["✓"]); return; }
    assert.deepEqual((await correr(codigo)).join("\n").split("\n"), espera);
  });
}
test("la referencia tiene ejemplos", () => assert.ok(bloques.length > 30, String(bloques.length)));

// ── Lo que se documenta ────────────────────────────────────────

const nombres = (firmas: string) => [...firmas.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:función|constante|estructura) ([\p{L}_][\p{L}\p{N}_]*)/gu)].map((m) => m[1]);
/** Los nombres que aparecen como código en una sección, sin tildes. */
function enSeccion(titulo: string): Set<string> {
  const desde = doc.search(new RegExp(`^#{2,3} ${titulo}$`, "m"));
  assert.ok(desde >= 0, `no hay sección ${titulo}`);
  const nivel = /^#+/.exec(doc.slice(desde))![0].length;
  const hasta = doc.slice(desde + 5).search(new RegExp(`^#{2,${nivel}} `, "m"));
  const texto = hasta < 0 ? doc.slice(desde) : doc.slice(desde, desde + 5 + hasta);
  return new Set([...texto.matchAll(/`[^`\n]+`/g)].flatMap((m) => m[0].match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? []).map(sinTildes));
}
const completa = (titulo: string, hacenFalta: string[]) => test(`la sección ${titulo} está completa`, () => {
  const hay = enSeccion(titulo);
  assert.deepEqual(hacenFalta.map(sinTildes).filter((n) => !hay.has(n)), []);
});

const TITULOS: Record<string, string> = { texto: "Texto", numero: "Número", decimal: "Decimal", lista: "Lista", mapa: "Mapa", secuencia: "Secuencia" };
for (const [tipo, firmas] of Object.entries(FIRMAS_METODOS)) completa(TITULOS[tipo], nombres(firmas));
completa("Bibliotecas", nombres(FIRMAS_GLOBALES).filter((n) => n !== "Error"));
for (const [modulo, firmas] of Object.entries(conocer(PAQUETES).firmas)) {
  // Lo que cifra por dentro no se explica: se usa a través de ñ/usuarios, que va abajo.
  if (modulo === "ñ/motor_usuarios") continue;
  const titulo = modulo.replace("matematicas", "matemáticas").replace("motor_midi", "midi").replace("motor_osc", "osc").replace("motor", "música");
  completa(titulo, nombres(firmas).filter((n) => !/^(Do|Re|Mi|Fa|Sol|La|Si)\d/.test(n) && !MUESTRAS.includes(n) && n !== "Conexión" && n !== "marcar_origen"));
}
// De ñ/fechas, lo exportado y los métodos de sus estructuras, que van con una sangría.
completa("ñ/fechas", [...FECHAS.matchAll(/^(?:exportar (?:función|estructura)| {4}función) ([\p{L}_]+)/gmu)].map((m) => m[1]).filter((n) => n !== "a_texto"));

completa("ñ/música", [...MUSICA.matchAll(/^(?:exportar función| {4}función) ([\p{L}_]+)/gmu)].map((m) => m[1]));

const INTERNAS = new Set(["empieza", "con_valor", "mover", "copia", "con_tiempo", "sorteado", "queda", "mira", "toma", "blancos", "mal", "exige", "palabra", "número", "capas", "pasos", "empezados", "marcado"]);
completa("ñ/estudio", [...ESTUDIO.matchAll(/^exportar (?:función|estructura) ([\p{L}_]+)/gmu)].map((m) => m[1]));

completa("ñ/patrones", [...PATRONES.matchAll(/^(?:exportar (?:función|constante|estructura)| {4}función) ([\p{L}_]+)/gmu)].map((m) => m[1]).filter((n) => !INTERNAS.has(n)));

completa("ñ/midi", [...MIDI.matchAll(/^(?:exportar función| {4}función) ([\p{L}_]+)/gmu)].map((m) => m[1]));

completa("ñ/osc", [...OSC.matchAll(/^(?:exportar función| {4}función) ([\p{L}_]+)/gmu)].map((m) => m[1]));

completa("ñ/usuarios", [...USUARIOS.matchAll(/^(?:exportar (?:función|estructura)| {4}función) ([\p{L}_]+)/gmu)].map((m) => m[1]).filter((n) => n !== "añadir"));

test("están todas las palabras del lenguaje", () => {
  const lista = doc.slice(doc.indexOf("No pueden ser nombres de variables ni de funciones:")).split("\n")[2];
  assert.deepEqual([...lista.matchAll(/`([^`]+)`/g)].map((m) => sinTildes(m[1])).sort(), [...CLAVES].sort());
});
test("la guía nombra todos los sintetizadores, percusiones y efectos", () => {
  const todo = sinTildes(guia);
  for (const n of [...SINTES, ...MUESTRAS, ...Object.keys(EFECTOS_DISPONIBLES)]) assert.ok(todo.includes(`\`${n}\``), n);
});
test("los enlaces de los textos llegan a algún sitio", () => {
  const anclas = (s: string) => new Set([...s.matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replaceAll(" ", "-")));
  for (const f of ["README.md", "GUIA.md", "REFERENCIA.md", "HOJA_DE_RUTA.md", "SECURITY.md", ...["lenguaje", "musica", "estudio", "escritorio"].map((c) => `${c}/README.md`)]) {
    const texto = leer(f).replace(/^```[\s\S]*?^```$/gm, "");
    for (const [, a, b] of texto.matchAll(/\]\(([^)\s]+)\)|<img src="([^"]+)"/g)) {
      const enlace = a ?? b;
      if (/^https?:/.test(enlace)) continue;
      const [archivo, ancla] = enlace.split("#");
      const suyo = archivo ? join(dirname(f), archivo) : f;
      assert.ok(existsSync(join(import.meta.dirname, "..", suyo)), `${f}: ${enlace}`);
      if (ancla) assert.ok(anclas(leer(suyo)).has(ancla), `${f}: ${enlace}`);
    }
  }
});

test("los programas del README valen y están en orden", async () => {
  const suyos = [...leer("README.md").matchAll(/^```enie\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  assert.equal(suyos.length, 2);
  for (const codigo of suyos) { assert.equal(formatear(codigo), codigo); assert.deepEqual(errores(codigo), []); }
  assert.equal((await correr(suyos[0]))[0], "Luis debe 80 €");
});
