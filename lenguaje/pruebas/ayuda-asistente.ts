import assert from "node:assert/strict";
import { test } from "node:test";
import { analizar, buscar, completar, explicar } from "../nucleo/asistente.ts";
import type { Entorno } from "../nucleo/compilador.ts";
import type { Paquete } from "../paquete.ts";
import { conocer } from "../terminal.ts";

/** Quita la marca | de la fuente y dice en qué línea y columna estaba. */
export function donde(conMarca: string): { fuente: string; linea: number; columna: number } {
  const antes = conMarca.slice(0, conMarca.indexOf("|")).split("\n");
  return { fuente: conMarca.replace("|", ""), linea: antes.length, columna: antes.at(-1)!.length + 1 };
}

/** Para probar lo que ve quien escribe un programa. En ellos, | es el cursor. */
export function crearAyuda(paquetes: readonly Paquete[] = [], otros: Record<string, string> = {}) {
  const conocidas = conocer(paquetes), entorno = (fuente: string): Entorno => ({ leer: (id) => ({ p: fuente, ...otros })[id], resolver: (_, r) => r, ...conocidas });
  return {
    entorno,
    sugiere: (nombre: string, conMarca: string, hay: string[], falta: string[] = []) => test(`sugiere ${nombre}`, () => {
      const { fuente, linea, columna } = donde(conMarca), r = completar("p", entorno(fuente), linea, columna).map((s) => s.nombre);
      for (const n of hay) assert.ok(r.includes(n), `falta ${n} en ${r.slice(0, 40).join(", ")}`);
      for (const n of falta) assert.ok(!r.includes(n), `sobra ${n}`);
      assert.equal(new Set(r).size, r.length, "hay repetidos");
    }),
    explica: (nombre: string, conMarca: string, texto: string | undefined, lugar?: string) => test(`explica ${nombre}`, () => {
      const { fuente, linea, columna } = donde(conMarca), a = buscar(analizar("p", entorno(fuente)), linea, columna);
      assert.equal(a?.texto(), texto);
      assert.equal(a?.lugar && `${a.lugar.modulo}:${a.lugar.pos.linea}:${a.lugar.pos.columna}`, lugar);
    }),
    cuenta: (nombre: string, conMarca: string, texto: RegExp | undefined, doc?: RegExp) => test(`cuenta ${nombre}`, () => {
      const { fuente, linea, columna } = donde(conMarca), x = explicar("p", entorno(fuente), linea, columna);
      if (!texto) { assert.equal(x, undefined); return; }
      assert.match(x?.texto ?? "", texto);
      if (doc) assert.match(x?.doc ?? "", doc); else assert.equal(x?.doc, undefined);
    }),
  };
}

/** Las funciones que no llevan encima un comentario que diga qué hacen. */
export const sinExplicar = (firmas: Record<string, string>): string[] => Object.entries(firmas).flatMap(([n, f]) => {
  const ls = f.split("\n");
  return ls.flatMap((l, i) => { const m = /^\s*(?:suspende )?función ([\p{L}_]+)/u.exec(l); return m && !ls[i - 1]?.trim().endsWith("*/") ? [`${n} ${m[1]}`] : []; });
});
