import type { Cambiable, Timbre } from "../src/biblioteca/musica.ts";
import { leerSf2 } from "./sf2.ts";
import { nombreLimpio } from "./sonidos.ts";
import { Deslizador, Voz } from "./voz.ts";

/** Instrumentos hechos con grabaciones: los de un SoundFont o los que forman tus propios sonidos. */

export interface Zona {
  teclas: [number, number]; fuerzas: [number, number];
  grabacion(): AudioBuffer;
  /** En segundos. */
  bucle?: [number, number];
  raiz: number; escala: number; cents: number; lado: number; volumen: number;
  ataque: number; mantiene: number; caida: number; sosten: number; relajacion: number; corte: number | null;
}
export interface Instrumento { zonas: Zona[] }

/** Los instrumentos de un banco, por su nombre. Las grabaciones se preparan la primera vez que suenan. */
export function abrirBanco(ctx: BaseAudioContext, datos: ArrayBuffer): Map<string, Instrumento> {
  const { pcm, presets } = leerSf2(datos), r = new Map<string, Instrumento>(), listas = new Map<string, AudioBuffer>();
  for (const p of presets) {
    const base = nombreLimpio(p.nombre);
    let nombre = base;
    for (let n = 2; r.has(nombre); n++) nombre = `${base}_${n}`;
    r.set(nombre, {
      zonas: p.zonas.map(({ muestra: m, bucle, ...z }) => {
        const hz = Math.max(3000, Math.min(192000, m.hz || 44100));
        return {
          ...z, bucle: bucle && [bucle[0] / hz, bucle[1] / hz],
          grabacion() {
            const clave = `${m.inicio}/${m.fin}/${hz}`;
            let b = listas.get(clave);
            if (!b) {
              listas.set(clave, b = ctx.createBuffer(1, m.fin - m.inicio, hz));
              b.copyToChannel(Float32Array.from(pcm.subarray(m.inicio, m.fin), (x) => x / 32768), 0);
            }
            return b;
          },
        };
      }),
    });
  }
  return r;
}

const GRADOS: Record<string, number> = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11, c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** "piano_fa4s" o "piano_fs4" → ["piano", 66]. */
export function notaEnNombre(nombre: string): [instrumento: string, tono: number] | undefined {
  const m = /^(.+)_(do|re|mi|fa|sol|la|si|[a-g])([sb]?)(\d)([sb]?)$/.exec(nombre);
  if (!m || (m[3] && m[5])) return;
  const altera = m[3] || m[5];
  return [m[1], (Number(m[4]) + 1) * 12 + GRADOS[m[2]] + (altera === "s" ? 1 : altera === "b" ? -1 : 0)];
}
/** Un instrumento con las notas que haya grabadas: cada tecla usa la más cercana. Una sola grabación vale por su Do4. */
export function deGrabaciones(notas: [tono: number, b: AudioBuffer][]): Instrumento {
  const orden = notas.toSorted((a, b) => a[0] - b[0]);
  const medio = (i: number) => Math.floor((orden[i][0] + orden[i + 1][0]) / 2);
  return {
    zonas: orden.map(([raiz, b], i) => ({
      teclas: [i ? medio(i - 1) + 1 : 0, i < orden.length - 1 ? medio(i) : 127], fuerzas: [0, 127], grabacion: () => b, raiz, escala: 1, cents: 0, lado: 0, volumen: 1,
      ataque: 0.001, mantiene: 0, caida: 0.1, sosten: 1, relajacion: 0.6, corte: null,
    })),
  };
}

/** En un SoundFont, los tiempos son los que tarda en bajar 100 dB: esto los pasa a constantes de tiempo. */
const CIEN_DB = Math.log(1e5);
const VOLUMEN = 0.6;

export function tocarInstrumento(ctx: BaseAudioContext, { zonas }: Instrumento, destino: AudioNode, t: number, tono: number, duracion: number, timbre: Timbre): Cambiable {
  const tecla = Math.round(tono), fuerza = Math.max(1, Math.min(127, Math.round(timbre.volumen * 127)));
  const suenan = zonas.filter((z) => tecla >= z.teclas[0] && tecla <= z.teclas[1] && fuerza >= z.fuerzas[0] && fuerza <= z.fuerzas[1]);
  const bus = ctx.createGain(), voz = new Voz(ctx, bus, destino, suenan.every((z) => !z.lado));
  bus.gain.value = Math.min(timbre.volumen || 1, 2) * VOLUMEN;
  if (timbre.corte !== null || timbre.barrido) voz.corte(timbre.corte ?? 1000);
  if (timbre.barrido) voz.barrido(timbre.barrido, t, timbre.caida ?? 0.3);
  if (timbre.resonancia) voz.resonancia(timbre.resonancia);
  if (timbre.lado) voz.lado(timbre.lado);
  if (!timbre.volumen) voz.volumen(0);

  const suelta = t + duracion * 0.92, tonos: [Deslizador, number][] = [], fuentes: AudioScheduledSourceNode[] = [], afinables: AudioParam[] = [];
  let acaba = suelta, apaga = 0.05;
  for (const z of suenan) {
    const s = ctx.createBufferSource(), sobre = ctx.createGain(), g = sobre.gain;
    const a = Math.max(0.001, timbre.ataque ?? z.ataque), tau = Math.max(0.002, timbre.caida === null ? z.caida / CIEN_DB : timbre.caida / 3), sosten = timbre.sosten ?? z.sosten;
    const rel = Math.max(0.02, timbre.relajacion ?? z.relajacion), baja = t + a + (timbre.caida === null ? z.mantiene : 0), fin = suelta + rel + 0.02;
    s.buffer = z.grabacion();
    s.playbackRate.value = 2 ** (((tono - z.raiz) * z.escala * 100 + z.cents) / 1200);
    if (z.bucle) { s.loop = true; [s.loopStart, s.loopEnd] = z.bucle; }
    g.setValueAtTime(0, t);
    if (suelta <= t + a) g.linearRampToValueAtTime((z.volumen * (suelta - t)) / a, suelta);
    else {
      g.linearRampToValueAtTime(z.volumen, t + a);
      if (baja < suelta) {
        g.setTargetAtTime(z.volumen * sosten, baja, tau);
        g.setValueAtTime(z.volumen * (sosten + (1 - sosten) * Math.exp((baja - suelta) / tau)), suelta);
      }
    }
    g.setTargetAtTime(0, suelta, rel / CIEN_DB * 1.5);
    g.setValueAtTime(0, fin);
    let n: AudioNode = s;
    if (z.corte !== null && timbre.corte === null) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = Math.min(z.corte, ctx.sampleRate * 0.45);
      n = n.connect(f);
    }
    n = n.connect(sobre);
    if (z.lado) { const p = ctx.createStereoPanner(); p.pan.value = z.lado; n = n.connect(p); }
    n.connect(bus);
    s.start(t);
    s.stop(fin);
    fuentes.push(s);
    afinables.push(s.detune);
    tonos.push([new Deslizador(s.detune, 0), z.escala]);
    acaba = Math.max(acaba, fin);
    apaga = Math.max(apaga, Math.min(rel, 2));
  }
  if (timbre.vibrato && suenan.length) {
    const o = ctx.createOscillator(), cuanto = ctx.createGain();
    o.frequency.value = 5.5;
    cuanto.gain.setValueAtTime(0, t);
    cuanto.gain.linearRampToValueAtTime(timbre.vibrato * 100, t + 0.1);
    o.connect(cuanto);
    for (const p of afinables) cuanto.connect(p);
    o.start(t);
    o.stop(acaba);
    fuentes.push(o);
  }
  return {
    soltar() {
      const t2 = Math.max(ctx.currentTime, t + 0.02), fin = t2 + apaga * 0.6;
      if (fin >= acaba) return;
      voz.volumen(0, t2, apaga * 0.6);
      for (const f of fuentes) f.stop(fin + 0.02);
    },
    cambiar(cuando, a, segundos) {
      const t2 = Math.max(cuando, t);
      if (t2 >= acaba) return;
      if (a.tono !== undefined) for (const [d, escala] of tonos) d.ir((a.tono - tono) * 100 * escala, t2, segundos);
      if (a.volumen !== undefined) voz.volumen(Math.min(a.volumen, 2) / Math.min(timbre.volumen || 1, 2), t2, segundos);
      if (a.corte !== undefined) voz.corte(a.corte, t2, segundos);
      if (a.resonancia !== undefined) voz.resonancia(a.resonancia, t2, segundos);
      if (a.lado !== undefined) voz.lado(a.lado, t2, segundos);
    },
  };
}
