import assert from "node:assert/strict";
import { test } from "node:test";
import { CASOS } from "../rendimiento/casos.ts";
import { medirAparte } from "../rendimiento/medir.ts";

/**
 * Que Ñ no se vuelva lento sin que nadie se entere. Se compara con JavaScript en el mismo equipo, así da igual lo rápido que sea.
 * Los límites van holgados: avisan de un cambio a peor de verdad, no de que el equipo esté ocupado.
 */
const LIMITES: Record<string, number> = { "dinero con Decimal": 12, "listas de listas": 7, "según y enumeraciones": 9, "funciones que reciben funciones": 7 };

for (const n of Object.keys(CASOS)) {
  test(`rendimiento: ${n}`, { timeout: 60_000 }, (t) => {
    const limite = LIMITES[n] ?? 4;
    let m = medirAparte(n);
    // Un mal momento del equipo no cuenta: tiene que ser lento las dos veces.
    if (m.veces > limite) m = medirAparte(n);
    t.diagnostic(`${n}: ${m.veces.toFixed(1)} veces lo que tarda JavaScript`);
    assert.ok(m.veces <= limite, `tarda ${m.veces.toFixed(1)} veces más que JavaScript (${m.enie.toFixed(1)} ms frente a ${m.js.toFixed(1)}), y el límite es ${limite}`);
  });
}
