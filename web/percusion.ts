/** La percusión: cada golpe se fabrica una vez, como si fuera una grabación. */

type Ctx = OfflineAudioContext;
const DURACION: Record<string, number> = {
  bombo: 0.6, bombo_grave: 1.4, caja: 0.4, aro: 0.12, palmas: 0.4, charles: 0.15, charles_abierto: 0.7, platillo: 2.2,
  tom: 0.7, conga: 0.4, claves: 0.15, cencerro: 0.5, maraca: 0.15,
};

export function fabricar(muestra: string, hz: number): Promise<AudioBuffer> {
  const ctx: Ctx = new OfflineAudioContext(1, Math.ceil(DURACION[muestra] * hz), hz);
  const ruido = ctx.createBuffer(1, Math.ceil(hz * 2.5), hz), d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  const sobre = (t: number, pico: number, ataque: number, fin: number, caida: number) => {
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
    s.start(t);
  };
  const tono = (tipo: OscillatorType, desde: number, hasta: number, baja: number, v: number, caida: number) => {
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(desde, 0);
    o.frequency.exponentialRampToValueAtTime(hasta, baja);
    o.connect(sobre(0, v, 0.002, 0.02, caida));
    o.start(0);
  };
  switch (muestra) {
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
  }
  return ctx.startRendering();
}
