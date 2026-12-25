import type { Cambiable, Timbre } from "../src/biblioteca/musica.ts";
import { Deslizador, Voz } from "./voz.ts";

/** Los sintetizadores: cada uno es una receta, y `sintetizar` sabe tocarlas todas. */

type Onda = OscillatorType | "pulso" | "pulso_fino";
interface Receta {
  osc?: { onda: Onda; /** Múltiplo de la nota. */ x?: number; cents?: number; nivel?: number; /** Segundos en apagarse por su cuenta. */ caida?: number }[];
  /** Una onda que modula la frecuencia de las demás: timbres metálicos y de piano eléctrico. */
  fm?: { x: number; indice: number; caida?: number };
  ruido?: { nivel: number; /** Múltiplo de la nota en que se centra. */ x: number; q: number; caida?: number };
  /** Cuerda pulsada (Karplus-Strong): `brillo` de 0 a 1. */
  cuerda?: { brillo: number };
  /** Segundos; el sostén, de 0 a 1. */
  sobre?: { a?: number; d?: number; s?: number; r?: number };
  /** Filtro que empieza en `env` veces su corte y va hacia él. */
  filtro?: { x: number; q: number; env?: number; caida?: number };
  /** Resonancias fijas, como las de una boca. */
  formantes?: [hz: number, nivel: number][];
  vibrato?: { hz: number; cents: number; tarda: number };
  /** Para que todos suenen con una fuerza parecida. */
  nivel: number;
}

const sierras = (...cents: number[]) => cents.map((c) => ({ onda: "sawtooth" as const, cents: c, nivel: 1 / Math.sqrt(cents.length) }));
const armonicos = (...niveles: [x: number, nivel: number, caida?: number][]) => niveles.map(([x, nivel, caida]) => ({ onda: "sine" as const, x, nivel, caida }));

export const RECETAS: Record<string, Receta> = {
  seno: { osc: [{ onda: "sine" }], nivel: 0.82 },
  triangulo: { osc: [{ onda: "triangle" }], nivel: 1 },
  cuadrada: { osc: [{ onda: "square", cents: -4, nivel: 0.5 }, { onda: "square", cents: 5, nivel: 0.5 }], filtro: { x: 4, q: 2, env: 2, caida: 0.35 }, nivel: 0.9 },
  sierra: { osc: sierras(-4, 5), filtro: { x: 4, q: 2, env: 2, caida: 0.35 }, nivel: 1.1 },
  pulso: { osc: [{ onda: "pulso" }], filtro: { x: 10, q: 1 }, nivel: 1.1 },
  chip: { osc: [{ onda: "pulso_fino" }], sobre: { a: 0.001, r: 0.03 }, nivel: 1.7 },
  supersierra: { osc: sierras(-29, -17, -8, 0, 9, 18, 28), filtro: { x: 9, q: 0.8 }, sobre: { a: 0.01, r: 0.25 }, nivel: 1.3 },
  bajo: { osc: sierras(-4, 5), filtro: { x: 1.5, q: 6, env: 3.3, caida: 0.35 }, nivel: 0.9 },
  sub: { osc: [{ onda: "sine" }, { onda: "triangle", nivel: 0.35 }], sobre: { a: 0.01, r: 0.1 }, nivel: 0.65 },
  acido: { osc: [{ onda: "sawtooth" }], filtro: { x: 1.5, q: 14, env: 9, caida: 0.2 }, sobre: { a: 0.003, d: 0.4, s: 0.5, r: 0.05 }, nivel: 1.3 },
  organo: { osc: armonicos([0.5, 0.5], [1, 1], [2, 0.7], [3, 0.35], [4, 0.3], [6, 0.15], [8, 0.12]), sobre: { a: 0.01, r: 0.06 }, nivel: 0.58 },
  metales: { osc: sierras(-6, 0, 6), filtro: { x: 5, q: 1.2, env: 0.25, caida: 0.12 }, sobre: { a: 0.04, d: 0.2, s: 0.8, r: 0.12 }, nivel: 1.5 },
  cuerdas: { osc: sierras(-11, -3, 4, 10), filtro: { x: 4.5, q: 0.7 }, sobre: { a: 0.22, r: 0.5 }, vibrato: { hz: 5.2, cents: 9, tarda: 0.3 }, nivel: 1.3 },
  colchon: { osc: [...sierras(-12, 11), { onda: "triangle", x: 0.5, nivel: 0.5 }], filtro: { x: 2.5, q: 0.8, env: 0.5, caida: 1 }, sobre: { a: 0.6, r: 1.3 }, nivel: 1.5 },
  flauta: { osc: armonicos([1, 1], [2, 0.18], [3, 0.06]), ruido: { nivel: 0.25, x: 2, q: 3 }, sobre: { a: 0.07, r: 0.12 }, vibrato: { hz: 5, cents: 12, tarda: 0.25 }, nivel: 0.8 },
  voz: { osc: sierras(-5, 5), formantes: [[720, 1], [1180, 0.55], [2600, 0.3], [3400, 0.12]], sobre: { a: 0.08, r: 0.2 }, vibrato: { hz: 5.5, cents: 18, tarda: 0.2 }, nivel: 6.5 },
  piano: { osc: armonicos([1, 1, 1.6], [2.001, 0.55, 1.1], [3.003, 0.3, 0.7], [4.008, 0.18, 0.5], [5.015, 0.1, 0.35], [6.02, 0.07, 0.25]), ruido: { nivel: 0.3, x: 5, q: 0.7, caida: 0.015 }, sobre: { a: 0.002, d: 2.2, s: 0, r: 0.25 }, nivel: 1.4 },
  electrico: { osc: [{ onda: "sine" }, { onda: "sine", x: 14, nivel: 0.07, caida: 0.06 }], fm: { x: 1, indice: 1.3, caida: 0.5 }, sobre: { a: 0.002, d: 1.8, s: 0, r: 0.3 }, nivel: 1.4 },
  marimba: { osc: armonicos([1, 1, 0.35], [4, 0.35, 0.09], [9.8, 0.12, 0.03]), sobre: { a: 0.001, d: 0.6, s: 0, r: 0.4 }, nivel: 2.5 },
  campana: { osc: armonicos([1, 1, 1.1], [2.76, 0.4, 0.45], [5.4, 0.16, 0.18]), sobre: { a: 0.002, d: 1.8, s: 0, r: 1.8 }, nivel: 1.7 },
  guitarra: { cuerda: { brillo: 0.75 }, sobre: { a: 0.001, r: 0.12 }, nivel: 1.5 },
  ruido: { ruido: { nivel: 1, x: 1, q: 2 }, sobre: { a: 0.005, r: 0.1 }, nivel: 7 },
};

const VOLUMEN = 0.35;

/** Lo que se calcula una vez y sirve para muchas notas. */
export class Taller {
  private ctx: BaseAudioContext;
  readonly ruido: AudioBuffer;
  private ondas = new Map<Onda, PeriodicWave>();
  private cuerdas = new Map<string, AudioBuffer>();
  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  onda(onda: "pulso" | "pulso_fino"): PeriodicWave {
    let w = this.ondas.get(onda);
    if (!w) {
      const ancho = onda === "pulso" ? 0.25 : 0.125, n = 64, real = new Float32Array(n), imag = new Float32Array(n);
      for (let i = 1; i < n; i++) real[i] = (2 / (i * Math.PI)) * Math.sin(Math.PI * i * ancho);
      this.ondas.set(onda, w = this.ctx.createPeriodicWave(real, imag));
    }
    return w;
  }
  /** Una cuerda pulsada: un golpe de ruido que da vueltas y pierde agudos en cada una. */
  cuerda(hz: number, brillo: number): AudioBuffer {
    const clave = `${hz.toFixed(2)}/${brillo}`;
    let b = this.cuerdas.get(clave);
    if (b) return b;
    // En agudo da muchas más vueltas por segundo, así que en cada una tiene que perder menos.
    const { sampleRate } = this.ctx, apaga = 0.5 * Math.min(1, 220 / hz), pierde = 10 ** (-3 / (hz * 4)), vuelta = sampleRate / hz - apaga, n = Math.max(1, Math.floor(vuelta)), f = vuelta - n;
    b = this.ctx.createBuffer(1, Math.ceil(sampleRate * 4), sampleRate);
    const y = b.getChannelData(0), media = (i: number) => (i < 0 ? 0 : y[i]);
    let antes = 0, suma = 0;
    for (let i = 0; i < n; i++) { antes += brillo * (this.ruido.getChannelData(0)[i] - antes); y[i] = antes; suma += antes; }
    for (let i = 0; i < n; i++) y[i] -= suma / n;
    let previo = 0;
    for (let i = n; i < y.length; i++) {
      const x = (1 - f) * media(i - n) + f * media(i - n - 1);
      y[i] = pierde * ((1 - apaga) * x + apaga * previo);
      previo = x;
    }
    // Igual de fuerte en toda la escala: se mide el primer cuarto de segundo.
    const inicio = y.subarray(0, sampleRate / 4), fuerza = Math.sqrt(inicio.reduce((m, x) => m + x * x, 0) / inicio.length) || 1;
    for (let i = 0; i < y.length; i++) y[i] *= 0.4 / fuerza;
    if (this.cuerdas.size > 64) this.cuerdas.clear();
    this.cuerdas.set(clave, b);
    return b;
  }
}

/** Deja sonando una nota y devuelve con qué cambiarla. */
export function sintetizar(ctx: BaseAudioContext, taller: Taller, destino: AudioNode, t: number, tono: number, duracion: number, timbre: Timbre): Cambiable {
  const r = RECETAS[timbre.sinte], hz = 440 * 2 ** ((tono - 69) / 12), techo = ctx.sampleRate * 0.45;
  const a = Math.max(0.001, timbre.ataque ?? r.sobre?.a ?? 0.006), d = Math.max(0.005, timbre.caida ?? r.sobre?.d ?? 0.1);
  const s = timbre.sosten ?? r.sobre?.s ?? 1, rel = Math.max(0.01, timbre.relajacion ?? r.sobre?.r ?? 0.08);
  const fuerza = Math.min(timbre.volumen || 1, 2) * VOLUMEN * r.nivel / (1 + timbre.resonancia);

  // Envolvente: sube en `a`, baja a `s` en `d`, y al soltar la nota se apaga en `rel`.
  const suelta = t + duracion * 0.92, acaba = suelta + rel * 1.6 + 0.02;
  const sobre = ctx.createGain(), g = sobre.gain;
  g.setValueAtTime(0, t);
  if (suelta <= t + a) g.linearRampToValueAtTime(fuerza * (suelta - t) / a, suelta);
  else {
    g.linearRampToValueAtTime(fuerza, t + a);
    g.setTargetAtTime(fuerza * s, t + a, d / 3);
    g.setValueAtTime(fuerza * (s + (1 - s) * Math.exp((-3 * (suelta - t - a)) / d)), suelta);
  }
  g.setTargetAtTime(0, suelta, rel / 4);
  g.setValueAtTime(0, acaba);

  const salida = new Voz(ctx, sobre, destino);
  if (timbre.lado) salida.lado(timbre.lado);
  if (!timbre.volumen) salida.volumen(0);

  // Filtro: el de la receta o el que se pida, con su resonancia.
  let entrada: AudioNode = sobre;
  if (r.filtro || timbre.corte !== null || timbre.barrido) {
    const f = ctx.createBiquadFilter(), { x = 1, q = 0.7, env = 1, caida = 0.3 } = r.filtro ?? {};
    const corte = Math.min(timbre.corte ?? hz * x, techo);
    f.type = "lowpass";
    salida.conFiltro(f, corte, timbre.resonancia ? 0.7 + timbre.resonancia * 20 : q, timbre.corte !== null);
    // El barrido que se pide sustituye al de la receta, y baja a la vez que el volumen.
    f.frequency.setValueAtTime(Math.min(corte * (timbre.barrido ? 2 ** timbre.barrido : env), techo), t);
    f.frequency.setTargetAtTime(corte, t, (timbre.barrido ? timbre.caida ?? 0.3 : caida) / 3);
    f.connect(sobre);
    entrada = f;
  }
  if (r.formantes) {
    const suma = ctx.createGain();
    for (const [hzf, nivel] of r.formantes) {
      const f = ctx.createBiquadFilter(), n = ctx.createGain();
      f.type = "bandpass";
      f.frequency.value = hzf;
      f.Q.value = 7;
      n.gain.value = nivel;
      suma.connect(f).connect(n).connect(entrada);
    }
    entrada = suma;
  }

  /** Conecta una fuente con su nivel, que puede apagarse antes que la nota. */
  const fuentes: AudioScheduledSourceNode[] = [];
  const poner = (fuente: AudioScheduledSourceNode, nivel: number, caida?: number, espera = 0) => {
    const n = ctx.createGain();
    n.gain.setValueAtTime(nivel, t);
    if (caida) n.gain.setTargetAtTime(0, t + a, caida / 3);
    fuente.connect(n).connect(entrada);
    fuente.start(t + espera);
    fuente.stop(acaba);
    fuentes.push(fuente);
  };
  let voz = 0;
  const afinables: AudioParam[] = [], tonos: [Deslizador, number][] = [], frecuencias: AudioParam[] = [];
  for (const { onda, x = 1, cents = 0, nivel = 1, caida } of r.osc ?? []) {
    voz++;
    if (hz * x > techo) continue;
    const o = ctx.createOscillator();
    if (onda === "pulso" || onda === "pulso_fino") o.setPeriodicWave(taller.onda(onda)); else o.type = onda;
    o.frequency.value = hz * x;
    tonos.push([new Deslizador(o.detune, cents), cents]);
    afinables.push(o.detune);
    if (x === 1) frecuencias.push(o.frequency);
    // Las voces desafinadas no empiezan a la vez: sumarían sus picos en un chasquido.
    poner(o, nivel, caida, cents ? ((voz * 0.382) % 1) / hz : 0);
  }
  if (r.fm) {
    const m = ctx.createOscillator(), cuanto = ctx.createGain();
    m.frequency.value = hz * r.fm.x;
    tonos.push([new Deslizador(m.detune, 0), 0]);
    cuanto.gain.setValueAtTime(hz * r.fm.x * r.fm.indice, t);
    if (r.fm.caida) cuanto.gain.setTargetAtTime(hz * r.fm.x * r.fm.indice * 0.15, t, r.fm.caida / 3);
    m.connect(cuanto);
    for (const f of frecuencias) cuanto.connect(f);
    m.start(t);
    m.stop(acaba);
    fuentes.push(m);
  }
  if (r.ruido) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), suma = ctx.createGain();
    n.buffer = taller.ruido;
    n.loop = true;
    f.type = "bandpass";
    f.frequency.value = Math.min(hz * r.ruido.x, techo);
    f.Q.value = r.ruido.q;
    tonos.push([new Deslizador(f.detune, 0), 0]);
    // Cuanto más aguda la banda, más ancha: se compensa para que no suene más fuerte.
    suma.gain.setValueAtTime(r.ruido.nivel * Math.sqrt(440 / hz), t);
    if (r.ruido.caida) suma.gain.setTargetAtTime(0, t, r.ruido.caida);
    n.connect(f).connect(suma).connect(entrada);
    n.start(t, Math.random());
    n.stop(acaba);
    fuentes.push(n);
  }
  if (r.cuerda) {
    const c = ctx.createBufferSource();
    c.buffer = taller.cuerda(hz, r.cuerda.brillo);
    afinables.push(c.detune);
    tonos.push([new Deslizador(c.detune, 0), 0]);
    poner(c, 1);
  }
  const { hz: ritmo, cents, tarda } = timbre.vibrato ? { hz: 5.5, cents: timbre.vibrato * 100, tarda: 0.1 } : r.vibrato ?? { hz: 0, cents: 0, tarda: 0 };
  if (cents) {
    const o = ctx.createOscillator(), cuanto = ctx.createGain();
    o.frequency.value = ritmo;
    cuanto.gain.setValueAtTime(0, t);
    cuanto.gain.linearRampToValueAtTime(cents, t + tarda);
    o.connect(cuanto);
    for (const p of afinables) cuanto.connect(p);
    o.start(t);
    o.stop(acaba);
    fuentes.push(o);
  }
  return {
    soltar() {
      const t2 = Math.max(ctx.currentTime, t + 0.02), fin = t2 + rel;
      if (fin >= acaba) return;
      salida.volumen(0, t2, rel);
      for (const f of fuentes) f.stop(fin + 0.02);
    },
    cambiar(cuando, a, segundos) {
      const t2 = Math.max(cuando, t);
      if (t2 >= acaba) return;
      if (a.tono !== undefined) {
        const cents = (a.tono - tono) * 100;
        for (const [d, suyo] of tonos) d.ir(suyo + cents, t2, segundos);
        salida.tono(cents, t2, segundos);
      }
      if (a.volumen !== undefined) salida.volumen(Math.min(a.volumen, 2) / Math.min(timbre.volumen || 1, 2), t2, segundos);
      if (a.corte !== undefined) salida.corte(a.corte, t2, segundos);
      if (a.resonancia !== undefined) salida.resonancia(a.resonancia, t2, segundos);
      if (a.lado !== undefined) salida.lado(a.lado, t2, segundos);
    },
  };
}
