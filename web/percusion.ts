/** La percusión: cada golpe se fabrica una vez, como si fuera una grabación. */

type Ctx = OfflineAudioContext;
export const DURACION: Record<string, number> = {
  bombo: 0.6, bombo_grave: 1.4, caja: 0.4, aro: 0.12, palmas: 0.4, charles: 0.15, charles_abierto: 0.7, platillo: 2.2,
  tom: 0.7, conga: 0.4, claves: 0.15, cencerro: 0.5, maraca: 0.15, bateria_120: 2,
};

/** Un compás a 120 pulsos por minuto: en qué dieciseisavos suena cada golpe, y cuánto. */
const COMPAS: Record<string, Record<number, number>> = {
  bombo: { 0: 0.9, 2: 0.6, 7: 0.7, 10: 0.9 },
  caja: { 4: 1, 9: 0.25, 12: 1, 15: 0.35 },
  charles: { 0: 0.8, 2: 0.5, 4: 0.8, 6: 0.5, 8: 0.8, 10: 0.5, 12: 0.8 },
  charles_abierto: { 14: 0.5 },
};

export function fabricar(muestra: string, hz: number): Promise<AudioBuffer> {
  const ctx: Ctx = new OfflineAudioContext(1, Math.ceil(DURACION[muestra] * hz), hz);
  const ruido = ctx.createBuffer(1, Math.ceil(hz * 2.5), hz), d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  /** Cuándo y con qué fuerza suena el golpe que se está fabricando. */
  let inicio = 0, fuerza = 1;
  const sobre = (t: number, pico: number, ataque: number, fin: number, caida: number) => {
    [t, fin, pico] = [t + inicio, fin + inicio, pico * fuerza];
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pico, t + ataque);
    g.gain.setTargetAtTime(0, Math.max(t + ataque, fin), caida);
    g.connect(ctx.destination);
    return g;
  };
  const soplo = (t: number, dura: number, v: number, tipo: BiquadFilterType, corte: number, ataque = 0.001) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = ruido;
    f.type = tipo;
    f.frequency.value = corte;
    s.connect(f).connect(sobre(t, v, ataque, t + ataque + 0.001, dura / 5));
    s.start(t + inicio);
  };
  const tono = (tipo: OscillatorType, desde: number, hasta: number, baja: number, v: number, caida: number) => {
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(desde, inicio);
    o.frequency.exponentialRampToValueAtTime(hasta, inicio + baja);
    o.connect(sobre(0, v, 0.002, 0.02, caida));
    o.start(inicio);
  };
  const golpe = (muestra: string) => { switch (muestra) {
    case "bombo": tono("sine", 150, 45, 0.12, 1, 0.1); break;
    case "bombo_grave": tono("sine", 130, 41, 0.09, 1, 0.32); soplo(0, 0.02, 0.2, "lowpass", 3000); break;
    case "caja": tono("triangle", 190, 170, 0.1, 0.4, 0.03); soplo(0, 0.28, 0.5, "highpass", 1500); break;
    case "aro": tono("square", 1700, 1650, 0.05, 0.22, 0.012); soplo(0, 0.03, 0.4, "bandpass", 3000); break;
    case "palmas": for (const t of [0, 0.012, 0.025]) soplo(t, t === 0.025 ? 0.25 : 0.03, 0.5, "bandpass", 1300); break;
    case "charles": soplo(0, 0.08, 0.28, "highpass", 7500); break;
    case "charles_abierto": soplo(0, 0.5, 0.24, "highpass", 7000); break;
    case "platillo": soplo(0, 2, 0.3, "highpass", 5000); soplo(0, 0.6, 0.12, "bandpass", 3500); break;
    case "tom": tono("sine", 220, 95, 0.25, 0.8, 0.12); break;
    case "conga": tono("sine", 260, 205, 0.05, 0.8, 0.06); soplo(0, 0.02, 0.25, "bandpass", 1800); break;
    case "claves": tono("sine", 2450, 2400, 0.05, 0.5, 0.022); break;
    case "cencerro": tono("square", 562, 560, 0.1, 0.16, 0.07); tono("square", 845, 843, 0.1, 0.16, 0.07); break;
    case "maraca": soplo(0, 0.07, 0.3, "bandpass", 6500, 0.015); break;
  } };
  if (muestra === "bateria_120") {
    for (const [m, golpes] of Object.entries(COMPAS)) for (const [paso, v] of Object.entries(golpes)) { inicio = Number(paso) / 8; fuerza = v; golpe(m); }
  } else golpe(muestra);
  return ctx.startRendering();
}
