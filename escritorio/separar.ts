import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";
import * as ort from "onnxruntime-web";

/**
 * Proceso aparte que separa una grabación en batería, bajo, voz y lo demás, con el modelo Demucs.
 * Ocupa el procesador durante lo que dura la canción: en la ventana, pararía la música y la pantalla.
 */

export interface Pedido { modelo: string; motor: string; izquierda: Float32Array; derecha: Float32Array }
export type Respuesta = { avance: number } | { partes: Record<Parte, Float32Array> } | { fallo: string };
export type Parte = "bateria" | "bajo" | "otros" | "voz";

/** En el orden en que las da el modelo. */
const PARTES: Parte[] = ["bateria", "bajo", "otros", "voz"];
/** Las muestras que mira de una vez, a 44100 por segundo: 7,8 segundos. */
const TROZO = 343_980, PASO = Math.round(TROZO * 0.75);

async function separar({ modelo, motor, izquierda: L, derecha: R }: Pedido): Promise<Record<Parte, Float32Array>> {
  ort.env.logLevel = "error";
  ort.env.wasm.wasmPaths = pathToFileURL(`${motor}/`).href;
  // Se dejan un par libres, para que el equipo se pueda seguir usando.
  ort.env.wasm.numThreads = Math.max(1, Math.min(8, availableParallelism() - 2));
  // Preparado de antemano iría algo más rápido, pero no cabe en la memoria que tiene el motor.
  const s = await ort.InferenceSession.create(readFileSync(modelo), { executionProviders: ["wasm"], graphOptimizationLevel: "disabled", enableCpuMemArena: false, enableMemPattern: false });
  const n = L.length;
  let media = 0, varia = 0;
  for (let i = 0; i < n; i++) media += (L[i] + R[i]) / 2;
  media /= n || 1;
  for (let i = 0; i < n; i++) varia += ((L[i] + R[i]) / 2 - media) ** 2;
  const fuerza = Math.sqrt(varia / (n || 1)) || 1;
  // Se guarda ya a la mitad de muestras y en un canal, que es lo que necesita el oído. Seis minutos enteros no cabrían.
  const m = n >> 1, sale = PARTES.map(() => new Float32Array(m)), peso = new Float32Array(m);
  for (let a = 0; a < n; a += PASO) {
    const x = new Float32Array(2 * TROZO);
    for (let i = 0; i < TROZO && a + i < n; i++) { x[i] = (L[a + i] - media) / fuerza; x[TROZO + i] = (R[a + i] - media) / fuerza; }
    const [r] = Object.values(await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, [1, 2, TROZO]) })), y = r.data as Float32Array;
    // Los trozos se pisan, y se mezclan dando más peso al centro de cada uno: en los bordes separa peor.
    for (let i = a & 1; i + 1 < TROZO && a + i + 1 < n; i += 2) {
      const w = Math.min(i + 1, TROZO - i), en = (a + i) >> 1;
      if (en >= m) break;
      peso[en] += w;
      for (let k = 0; k < PARTES.length; k++) { const p = 2 * k * TROZO + i; sale[k][en] += ((y[p] + y[p + 1] + y[p + TROZO] + y[p + TROZO + 1]) / 2) * fuerza * w; }
    }
    r.dispose();
    process.parentPort.postMessage({ avance: Math.min(1, (a + TROZO) / n) } satisfies Respuesta);
    if (a + TROZO >= n) break;
  }
  for (const p of sale) for (let i = 0; i < m; i++) p[i] /= peso[i] || 1;
  return Object.fromEntries(PARTES.map((p, k) => [p, sale[k]])) as Record<Parte, Float32Array>;
}

process.parentPort.once("message", ({ data }: { data: Pedido }) => {
  separar(data).then((partes) => process.parentPort.postMessage({ partes } satisfies Respuesta), (e) => process.parentPort.postMessage({ fallo: String((e as Error)?.message ?? e).slice(0, 300) } satisfies Respuesta));
});
