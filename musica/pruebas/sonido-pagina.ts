import { EFECTOS_DISPONIBLES, MUESTRAS, SINTES, type Ajuste, type Cambiable, type CambioEfecto, type Efecto, type Golpe, type Timbre } from "../src/biblioteca/musica.ts";
import { Audio } from "../web/audio.ts";
import { fabricarBanco } from "./banco.ts";
import type { Medida } from "./sonido.ts";

/** Se ejecuta en una página de verdad, que es donde hay Web Audio: la lanza sonido.ts. */

const HZ = 44100;
/** Empieza un poco después, como en la realidad, donde nada suena en el instante cero. */
const INICIO = 0.5;
const BANCO = fabricarBanco();
const NOTA: Timbre = { sinte: "triangulo", volumen: 0.7, efectos: [], ataque: null, caida: null, sosten: null, relajacion: null, corte: null, resonancia: 0, lado: 0, vibrato: 0, barrido: 0 };
const GOLPE: Golpe = { volumen: 1, velocidad: 1, estirar: 1, desde: 0, hasta: 1, lado: 0, corte: null, resonancia: 0, efectos: [] };

async function medir(nombre: string, dura: number, hz: number, tocar: (a: Audio<OfflineAudioContext>) => unknown, luego?: { en: number; haz: (a: Audio<OfflineAudioContext>, sonando: Cambiable) => void }): Promise<Medida> {
  const ctx = new OfflineAudioContext(2, HZ * 5.5, HZ), a = new Audio(ctx);
  await a.listo;
  a.agregarBanco("prueba", BANCO);
  const suena = tocar(a) as Cambiable;
  // Como en la realidad: el cambio llega con el sonido en marcha, un poco antes de su momento.
  if (luego) ctx.suspend(INICIO + luego.en - 0.1).then(() => { luego.haz(a, suena); ctx.resume(); });
  const b = await ctx.startRendering(), [i, d] = [0, 1].map((c) => b.getChannelData(c).subarray(HZ * INICIO));
  const suma = i.map((x, n) => (x + d[n]) / 2);
  const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  const sonando = (x: Float32Array) => x.subarray(0, Math.round(HZ * dura));
  // Lo agudo: la energía de la diferencia entre muestras seguidas, que crece con la frecuencia.
  const trozo = sonando(suma), resta = trozo.map((x, n) => (n ? x - trozo[n - 1] : 0));
  return {
    nombre, aspereza: suma.reduce((m, _, n) => (n > 1 ? Math.max(m, Math.abs(suma[n] - 2 * suma[n - 1] + suma[n - 2])) : 0), 0), pico: i.reduce((m, x, n) => Math.max(m, Math.abs(x), Math.abs(d[n])), 0), volumen: rms(trozo), cola: rms(suma.subarray(HZ * 4.5)),
    cents: hz && desafinado(suma, hz), brillo: rms(resta) / (2 * rms(trozo) || 1), izquierda: rms(sonando(i)), derecha: rms(sonando(d)), raro: suma.some((x) => !Number.isFinite(x)),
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
  await nota("barrido", { sinte: "sierra", corte: 500, barrido: 4, caida: 0.5 });
  await nota("banco barrido", { sinte: "cuerda_facil", corte: 100, barrido: 4, caida: 0.5 }, 69, 2);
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
  for (const [e, mezcla] of Object.entries(EFECTOS_DISPONIBLES)) await nota(`con ${e}`, { sinte: "sierra", efectos: [{ nombre: e, mezcla, cantidad: 0.5, segundos: 0.375, corte: null, resonancia: null }] });

  // ── Instrumentos grabados. La grabación dura medio segundo: si la nota sigue, es por el bucle.
  for (const [donde, tono] of [["", 69], [" grave", 57], [" agudo", 81]] as const) await nota(`banco${donde}`, { sinte: "cuerda_facil" }, tono, 2);
  await nota("banco flojo", { sinte: "dos_fuerzas", volumen: 0.3 }, 57, 2);
  await nota("banco fuerte", { sinte: "prueba:dos_fuerzas", volumen: 0.9 }, 57, 2);
  await nota("banco kit", { sinte: "kit" }, 36, 0.3);
  await nota("banco sin esa nota", { sinte: "kit" }, 40, 0.3);
  await nota("banco filtrado", { sinte: "cuerda_facil", corte: 100, lado: 0.8 }, 69, 2);
  await medir("banco cambia", 0.6, 440, (a) => a.nota(INICIO, 57, 3, { ...NOTA, sinte: "cuerda_facil" }), { en: 0.1, haz: (_, s) => s.cambiar(INICIO + 0.1, { tono: 69 }, 0) }).then((m) => r.push(m));
  await medir("banco se suelta", 0.6, 440, (a) => a.nota(INICIO, 69, 8, { ...NOTA, sinte: "cuerda_facil" }), { en: 0.2, haz: (_, s) => s.soltar!() }).then((m) => r.push(m));

  // ── Cambios mientras suena. Se mide desde el 0.1 hasta el 0.6, y el cambio llega en el 0.15.
  const cambiar = (nombre: string, cambio: Partial<Timbre>, ajustes: [en: number, Ajuste, segundos: number][], tono = 69, hz = 440) =>
    medir(nombre, 0.6, hz, (a) => a.nota(INICIO, tono, 3, { ...NOTA, sosten: 1, ...cambio }), { en: 0.15, haz: (_, s) => { for (const [en, a, d] of ajustes) s.cambiar(INICIO + en, a, d); } }).then((m) => r.push(m));
  await nota("seno largo", { sinte: "seno" }, 69, 3);
  for (const sinte of ["sierra", "electrico", "guitarra", "acido"]) await cambiar(`${sinte} sube`, { sinte }, [[0.15, { tono: 69 }, 0]], 64);
  await cambiar("se calla", { sinte: "seno" }, [[0.15, { volumen: 0 }, 0.05]]);
  await medir("se suelta", 0.6, 440, (a) => a.nota(INICIO, 69, 3, { ...NOTA, sinte: "seno" }), { en: 0.2, haz: (_, s) => s.soltar!() }).then((m) => r.push(m));
  await cambiar("aparece", { sinte: "seno", volumen: 0 }, [[0.15, { volumen: 0.7 }, 0.05]]);
  await cambiar("se arrepiente", { sinte: "seno" }, [[0.15, { volumen: 0 }, 0.4], [0.25, { volumen: 0.7 }, 0.05]]);
  await cambiar("se va a la derecha", { sinte: "seno" }, [[0.15, { lado: 1 }, 0.05]]);
  await cambiar("se filtra", { sinte: "seno" }, [[0.15, { corte: 60 }, 0.05]]);
  await cambiar("se abre", { sinte: "sierra", corte: 300 }, [[0.15, { corte: 12000 }, 0.05]]);
  await nota("cerrado", { sinte: "sierra", corte: 300 }, 69, 3);
  await medir("golpe que se frena", 0.6, 0, (a) => a.golpe(INICIO, "platillo", GOLPE), { en: 0.15, haz: (_, s) => s.cambiar(INICIO + 0.15, { velocidad: 0.3 }, 0.1) }).then((m) => r.push(m));
  const efecto = async (nombre: string, e: Partial<Efecto>, c: Partial<Efecto> | undefined) => {
    const base: Efecto = { nombre: "paso_bajo", mezcla: 1, cantidad: 0.5, segundos: 0.375, corte: null, resonancia: null, ...e }, propio = { id: 1, cambios: [] as CambioEfecto[] };
    await medir(nombre, 0.6, 0, (a) => a.nota(INICIO, 69, 3, { ...NOTA, sinte: "seno", efectos: [{ ...base, propio }] }), {
      en: 0.15, haz: (a) => { if (c) a.cambiarEfecto(1, { cuando: INICIO + 0.15, segundos: 0.05, efecto: { ...base, ...c } }); },
    }).then((m) => r.push(m));
  };
  for (const [e, c] of Object.entries(CAMBIOS)) {
    await efecto(`${e} fijo`, { nombre: e, mezcla: e === "fase" ? 0.5 : 1 }, undefined);
    await efecto(`${e} cambia`, { nombre: e, mezcla: e === "fase" ? 0.5 : 1 }, c);
  }
  // ── El canal de un bucle: en el centro no cambia nada, y luego se mueve mientras suena.
  await efecto("canal fijo", { nombre: "canal", cantidad: 1, lado: 0 }, undefined);
  await efecto("canal flojo", { nombre: "canal", cantidad: 1, lado: 0 }, { cantidad: 0.1 });
  await efecto("canal a la derecha", { nombre: "canal", cantidad: 1, lado: 0 }, { cantidad: 1, lado: 1 });
  // ── Ajustes propios de cada efecto: cada uno, con el mínimo y el máximo.
  for (const [e, ajuste, valores, sinte] of PROPIOS) {
    for (const [cual, x] of [["menos", valores[0]], ["más", valores[1]]] as const) {
      await nota(`${e} ${ajuste} ${cual}`, { sinte, efectos: [{ nombre: e, mezcla: 1, cantidad: e === "puerta" || e === "tremolo" ? 1 : 0.5, segundos: 0.1, corte: null, resonancia: null, [ajuste]: x }] }, 69, 3);
    }
  }
  return r;
}

/** Cada ajuste, con dos valores que se tienen que distinguir. */
export const PROPIOS: [efecto: string, ajuste: string, valores: [number | string, number | string], sinte: string][] = [
  ["distorsion", "corte", [300, 12000], "sierra"], ["ping", "corte", [200, 12000], "sierra"], ["wah", "corte", [200, 3000], "sierra"], ["wah", "resonancia", [0, 1], "sierra"],
  ["anillo", "frecuencia", [5, 3000], "seno"], ["reverberacion", "retardo", [0.001, 0.4], "seno"], ["coro", "retardo", [0.001, 0.4], "seno"], ["flanger", "retardo", [0.001, 0.02], "sierra"],
  ["flanger", "realimentacion", [0, 0.9], "sierra"], ["fase", "realimentacion", [0, 0.9], "sierra"], ["puerta", "ancho", [0.1, 0.9], "seno"], ["tremolo", "onda", ["seno", "cuadrada"], "seno"],
];

/** Un cambio de cada efecto que se tiene que notar en un tono puro. */
const CAMBIOS: Record<string, Partial<Efecto>> = {
  eco: { mezcla: 0 }, reverberacion: { mezcla: 0 }, paso_bajo: { corte: 80 }, paso_alto: { corte: 8000 }, paso_banda: { corte: 8000 }, distorsion: { cantidad: 0 }, coro: { mezcla: 0 },
  tremolo: { mezcla: 0 }, bits: { cantidad: 0 }, anillo: { mezcla: 0 }, flanger: { mezcla: 0 }, fase: { mezcla: 0 }, puerta: { mezcla: 0 }, vaiven: { mezcla: 0 }, ping: { mezcla: 0 }, wah: { mezcla: 0 }, vocal: { cantidad: 1 }, compresor: { mezcla: 0 },
};
