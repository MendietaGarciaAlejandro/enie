import { EFECTOS_DISPONIBLES, MUESTRAS, SINTES, type Golpe, type Timbre } from "../src/biblioteca/musica.ts";
import { Audio } from "../web/audio.ts";
import type { Medida } from "./sonido.ts";

/** Se ejecuta en una página de verdad, que es donde hay Web Audio: la lanza sonido.ts. */

const HZ = 44100;
/** Empieza un poco después, como en la realidad, donde nada suena en el instante cero. */
const INICIO = 0.5;
const NOTA: Timbre = { sinte: "triangulo", volumen: 0.7, efectos: [], ataque: null, caida: null, sosten: null, relajacion: null, corte: null, resonancia: 0, lado: 0, vibrato: 0 };
const GOLPE: Golpe = { volumen: 1, velocidad: 1, desde: 0, hasta: 1, lado: 0, corte: null, resonancia: 0, efectos: [] };

async function medir(nombre: string, dura: number, hz: number, tocar: (a: Audio<OfflineAudioContext>) => void): Promise<Medida> {
  const ctx = new OfflineAudioContext(2, HZ * 5.5, HZ), a = new Audio(ctx);
  await a.listo;
  tocar(a);
  const b = await ctx.startRendering(), [i, d] = [0, 1].map((c) => b.getChannelData(c).subarray(HZ * INICIO));
  const suma = i.map((x, n) => (x + d[n]) / 2);
  const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  const sonando = (x: Float32Array) => x.subarray(0, Math.round(HZ * dura));
  // Lo agudo: la energía de la diferencia entre muestras seguidas, que crece con la frecuencia.
  const trozo = sonando(suma), resta = trozo.map((x, n) => (n ? x - trozo[n - 1] : 0));
  return {
    nombre, pico: i.reduce((m, x, n) => Math.max(m, Math.abs(x), Math.abs(d[n])), 0), volumen: rms(trozo), cola: rms(suma.subarray(HZ * 4.5)),
    cents: hz && desafinado(suma, hz), brillo: rms(resta) / (2 * rms(trozo)), izquierda: rms(sonando(i)), derecha: rms(sonando(d)), raro: suma.some((x) => !Number.isFinite(x)),
  };
}

/** A cuántos cents de `hz` está lo que más suena alrededor, buscando un semitono a cada lado. */
function desafinado(x: Float32Array, hz: number): number {
  const desde = Math.round(HZ * 0.1), n = 16384;
  let mejor = 0, cual = 0;
  for (let cents = -100; cents <= 100; cents += 4) {
    const w = (2 * Math.PI * hz * 2 ** (cents / 1200)) / HZ;
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const v = x[desde + i] * (1 - Math.cos((2 * Math.PI * i) / n));
      re += v * Math.cos(w * i);
      im += v * Math.sin(w * i);
    }
    const e = re * re + im * im;
    if (e > mejor) { mejor = e; cual = cents; }
  }
  return cual;
}

export async function medirTodo(): Promise<Medida[]> {
  const r: Medida[] = [];
  const nota = (nombre: string, cambio: Partial<Timbre>, tono = 69, dura = 0.8) => medir(nombre, 0.6, 440 * 2 ** ((tono - 69) / 12), (a) => a.nota(INICIO, tono, dura, { ...NOTA, ...cambio })).then((m) => r.push(m));
  for (const sinte of SINTES) {
    await nota(sinte, { sinte });
    await nota(`${sinte} grave`, { sinte }, 45);
    await nota(`${sinte} agudo`, { sinte }, 93);
  }
  await nota("corte bajo", { sinte: "sierra", corte: 500 });
  await nota("corte alto", { sinte: "sierra", corte: 12000 });
  await nota("muy resonante", { sinte: "sierra", corte: 900, resonancia: 1 });
  await nota("izquierda", { lado: -0.8 });
  await nota("derecha", { lado: 0.8 });
  await nota("ataque lento", { sinte: "sierra", ataque: 1.5 });
  await nota("ajustes extremos", { sinte: "supersierra", ataque: 0, caida: 0, sosten: 0.5, relajacion: 0, vibrato: 1, volumen: 2 });
  await nota("muy corta", { sinte: "colchon", ataque: 0.01 }, 69, 0.05);
  const golpe = (nombre: string, muestra: string, cambio: Partial<Golpe> = {}) => medir(nombre, 0.15, 0, (a) => a.golpe(INICIO, muestra, { ...GOLPE, ...cambio })).then((m) => r.push(m));
  for (const m of MUESTRAS) await golpe(m, m);
  await golpe("golpe a la derecha", "caja", { lado: 0.8 });
  await golpe("golpe apagado", "caja", { corte: 400 });
  await nota("sin efecto", { sinte: "sierra" });
  for (const [e, mezcla] of Object.entries(EFECTOS_DISPONIBLES)) await nota(`con ${e}`, { sinte: "sierra", efectos: [{ nombre: e, mezcla, cantidad: 0.5, segundos: 0.375 }] });
  return r;
}
