import { execFileSync } from "node:child_process";
import { vigilado } from "../src/ejecucion/hilos.ts";
import { compilar } from "../src/nucleo/compilador.ts";
import { cargar, ejecutarModulos } from "../src/ejecucion/ejecutor.ts";
import { crearRuntime, ya } from "../src/ejecucion/runtime.ts";
import { CASOS, type Caso } from "./casos.ts";

/** Cuánto tarda cada caso en Ñ y en JavaScript: node rendimiento/medir.ts [nombre] */

export interface Medida { enie: number; js: number; veces: number }

/** Compila el programa y devuelve su función `prueba`. `vigilar` es como lo ejecutan el editor y las páginas. */
export function preparar(codigo: string, vigilar = false): () => unknown {
  const p = compilar("caso.enie", { leer: (id) => (id === "caso.enie" ? codigo : undefined), resolver: (_, r) => r, firmas: {} }, { vigilar });
  const $ = crearRuntime({ escribir() {}, fallar(e) { throw e; } });
  const { prueba } = ya(ejecutarModulos($, cargar(p), {}, {})) as { prueba: () => unknown };
  return () => vigilado(() => ya(prueba()));
}
/** Lo que tarda cuando V8 ya lo ha optimizado. Se coge la mejor, que es la que menos ha molestado el resto del equipo. */
function cronometrar(f: () => unknown, vueltas: number): number {
  let mejor = Infinity;
  for (let i = 0; i < vueltas; i++) { const t = performance.now(); f(); mejor = Math.min(mejor, performance.now() - t); }
  return mejor;
}
export function medir({ enie, js }: Caso, vueltas = 12, vigilar = false): Medida {
  const f = preparar(enie, vigilar), a = f(), b = js();
  if (Math.abs(Number(a) - Number(b)) > 1) throw new Error(`no dan lo mismo: ${a} y ${b}`);
  const r = { js: cronometrar(js, vueltas), enie: cronometrar(f, vueltas) };
  return { ...r, veces: r.enie / r.js };
}

/** En su propio proceso: lo que V8 aprende con un caso le estropea los demás. */
export function medirAparte(nombre: string, vigilar = false): Medida {
  return JSON.parse(execFileSync(process.execPath, [import.meta.filename, "--uno", nombre, ...(vigilar ? ["--vigilar"] : [])], { encoding: "utf8" }));
}

if (import.meta.main) {
  if (process.argv[2] === "--uno") console.log(JSON.stringify(medir(CASOS[process.argv[3]], 12, process.argv.includes("--vigilar"))));
  else {
    console.log(`${"".padEnd(34)}${"JavaScript".padStart(12)}${"Ñ".padStart(12)}${"veces".padStart(8)}${"en el editor".padStart(16)}`);
    for (const n of Object.keys(CASOS).filter((n) => n.includes(process.argv[2] ?? ""))) {
      const m = medirAparte(n), e = medirAparte(n, true);
      console.log(`${n.padEnd(34)}${`${m.js.toFixed(1)} ms`.padStart(12)}${`${m.enie.toFixed(1)} ms`.padStart(12)}${m.veces.toFixed(1).padStart(8)}${e.veces.toFixed(1).padStart(16)}`);
    }
  }
}
