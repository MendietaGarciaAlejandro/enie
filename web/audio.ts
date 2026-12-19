import { MUESTRAS, type Efecto, type Golpe, type Salida } from "../src/biblioteca/musica.ts";

interface Cadena { entrada: AudioNode; uso: number; soltar(): void }
type Ctx = BaseAudioContext;

/** Sintetizadores, percusión, sonidos propios y efectos con Web Audio. */
export class Audio implements Salida {
  ctx = new AudioContext({ latencyHint: "interactive" });
  analizador = this.ctx.createAnalyser();
  /** Se cumple cuando la percusión está preparada. */
  listo: Promise<void>;
  private entrada: AudioNode;
  private mezcla: GainNode;
  private fabrica = new Map<string, AudioBuffer>();
  private propias = new Map<string, AudioBuffer>();
  private alReves = new WeakMap<AudioBuffer, AudioBuffer>();
  private ecos = new Map<number, AudioBuffer>();
  /** Efectos en marcha. Se reutilizan entre vueltas para que sus colas no se corten. */
  private cadenas = new Map<string, Cadena>();

  constructor() {
    const { ctx } = this;
    const compresor = ctx.createDynamicsCompressor();
    compresor.threshold.value = -14;
    compresor.ratio.value = 5;
    this.analizador.fftSize = 1024;
    compresor.connect(this.analizador).connect(ctx.destination);
    this.entrada = compresor;
    this.mezcla = this.nuevaMezcla();
    this.listo = Promise.all(MUESTRAS.map(async (m) => { this.fabrica.set(m, await fabricar(m, ctx.sampleRate)); })).then(() => {});
  }
  private nuevaMezcla(): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = 0.6;
    g.connect(this.entrada);
    return g;
  }

  ahora(): number { return this.ctx.currentTime; }
  muestras(): string[] { return [...new Set([...this.propias.keys(), ...MUESTRAS])]; }
  duracion(muestra: string): number | undefined { return this.buscar(muestra)?.duration; }
  /** Un sonido propio con el mismo nombre sustituye al de fábrica. */
  private buscar(m: string): AudioBuffer | undefined { return this.propias.get(m) ?? this.fabrica.get(m); }
  async agregar(nombre: string, datos: ArrayBuffer): Promise<void> { this.propias.set(nombre, await this.ctx.decodeAudioData(datos)); }
  quitar(nombre: string): void { this.propias.delete(nombre); }

  /** Calla también lo que ya estaba programado y las colas de los efectos. */
  callar(): void {
    const vieja = this.mezcla, cadenas = [...this.cadenas.values()], t = this.ahora();
    vieja.gain.setValueAtTime(vieja.gain.value, t);
    vieja.gain.linearRampToValueAtTime(0, t + 0.04);
    setTimeout(() => { vieja.disconnect(); for (const c of cadenas) c.soltar(); }, 100);
    this.cadenas.clear();
    this.mezcla = this.nuevaMezcla();
  }

  nota(cuando: number, tono: number, duracion: number, volumen: number, sinte: string, efectos: Efecto[]): void {
    const { ctx } = this, t = Math.max(cuando, this.ahora());
    const hz = 440 * 2 ** ((tono - 69) / 12);
    const fin = t + duracion * 0.9, cola = fin + 0.6, v = Math.min(volumen, 2) * 0.35;
    const destino = this.destino(efectos, cola + 2);
    if (sinte === "campana") {
      oscilador(ctx, "sine", hz, t, t + 2.5, envolvente(ctx, destino, t, v, 0.003, t + 0.01, 0.35));
      oscilador(ctx, "sine", hz * 2.76, t, t + 1.2, envolvente(ctx, destino, t, v * 0.35, 0.002, t + 0.01, 0.12));
      return;
    }
    const g = envolvente(ctx, destino, t, v, 0.008, fin, 0.06);
    if (sinte === "seno" || sinte === "triangulo") { oscilador(ctx, sinte === "seno" ? "sine" : "triangle", hz, t, cola, g); return; }
    const bajo = sinte === "bajo", f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = bajo ? 6 : 2;
    f.frequency.setValueAtTime(Math.min(hz * (bajo ? 5 : 8), 12000), t);
    f.frequency.setTargetAtTime(Math.min(hz * (bajo ? 1.5 : 4), 9000), t, 0.12);
    f.connect(g);
    const tipo = sinte === "cuadrada" ? "square" : "sawtooth";
    oscilador(ctx, tipo, hz, t, cola, f).detune.value = -4;
    oscilador(ctx, tipo, hz, t, cola, f).detune.value = 5;
  }

  golpe(cuando: number, muestra: string, { volumen, velocidad, desde, hasta, efectos }: Golpe): void {
    const { ctx } = this;
    let b = this.buscar(muestra);
    if (!b) return;
    if (velocidad < 0) { b = this.invertir(b); [desde, hasta] = [1 - hasta, 1 - desde]; }
    const ritmo = Math.abs(velocidad), dentro = (hasta - desde) * b.duration, dura = dentro / ritmo;
    const t = Math.max(cuando, this.ahora()), v = Math.min(volumen, 2);
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b;
    s.playbackRate.value = ritmo;
    // Entrada y salida suaves, para que un corte no haga «clic».
    const borde = Math.min(0.003, dura / 4);
    g.gain.setValueAtTime(desde > 0 ? 0 : v, t);
    if (desde > 0) g.gain.linearRampToValueAtTime(v, t + borde);
    g.gain.setValueAtTime(v, t + dura - borde);
    g.gain.linearRampToValueAtTime(0, t + dura);
    s.connect(g).connect(this.destino(efectos, t + dura));
    s.start(t, desde * b.duration, dentro);
  }
  private invertir(b: AudioBuffer): AudioBuffer {
    let r = this.alReves.get(b);
    if (!r) {
      r = this.ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
      for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(b.getChannelData(c).toReversed(), c);
      this.alReves.set(b, r);
    }
    return r;
  }

  // ── Efectos ──────────────────────────────────────────────────

  /** Por dónde entra el sonido; `efectos` va del bloque de fuera al de dentro. */
  private destino(efectos: Efecto[], fin: number): AudioNode {
    let d: AudioNode = this.mezcla, clave = "";
    for (const e of efectos) {
      clave += JSON.stringify(e);
      let c = this.cadenas.get(clave);
      if (!c) this.cadenas.set(clave, c = this.crearEfecto(e, d));
      c.uso = Math.max(c.uso, fin);
      d = c.entrada;
    }
    if (this.cadenas.size > 24) {
      for (const [k, c] of this.cadenas) if (c.uso < this.ahora() - 10) { c.soltar(); this.cadenas.delete(k); }
    }
    return d;
  }

  private crearEfecto(e: Efecto, destino: AudioNode): Cadena {
    const { ctx } = this, { cantidad: c } = e;
    const entrada = ctx.createGain(), seco = ctx.createGain(), mojado = ctx.createGain();
    const nodos: AudioNode[] = [entrada, seco, mojado], lfos: OscillatorNode[] = [];
    const nodo = <T extends AudioNode>(n: T): T => { nodos.push(n); return n; };
    const vaiven = (hz: number, cuanto: number, param: AudioParam) => {
      const o = nodo(ctx.createOscillator()), g = nodo(ctx.createGain());
      o.frequency.value = hz;
      g.gain.value = cuanto;
      o.connect(g).connect(param);
      o.start();
      lfos.push(o);
    };
    seco.gain.value = 1 - e.mezcla;
    mojado.gain.value = e.mezcla;
    entrada.connect(seco).connect(destino);
    mojado.connect(destino);

    switch (e.nombre) {
      case "eco": {
        const d = nodo(ctx.createDelay(10)), vuelve = nodo(ctx.createGain()), f = nodo(ctx.createBiquadFilter());
        d.delayTime.value = Math.min(e.segundos, 10);
        vuelve.gain.value = c * 0.9;
        f.frequency.value = 5000;
        entrada.connect(d).connect(f).connect(mojado);
        f.connect(vuelve).connect(d);
        seco.gain.value = 1;
        break;
      }
      case "reverberacion": {
        const r = nodo(ctx.createConvolver());
        r.buffer = this.sala(c);
        entrada.connect(r).connect(mojado);
        break;
      }
      case "paso_bajo": case "paso_alto": {
        const f = nodo(ctx.createBiquadFilter()), bajo = e.nombre === "paso_bajo";
        f.type = bajo ? "lowpass" : "highpass";
        f.frequency.value = bajo ? 18000 * (150 / 18000) ** c : 30 * (6000 / 30) ** c;
        f.Q.value = 1.5;
        entrada.connect(f).connect(mojado);
        break;
      }
      case "distorsion": {
        const w = nodo(ctx.createWaveShaper()), k = 1 + c * 40;
        w.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(k * (i / 512 - 1)) / (1 + c * 1.5));
        w.oversample = "2x";
        entrada.connect(w).connect(mojado);
        break;
      }
      case "coro":
        for (const [base, hz] of [[0.018, 0.7], [0.026, 1.1]]) {
          const d = nodo(ctx.createDelay(0.1));
          d.delayTime.value = base;
          vaiven(hz, c * 0.008, d.delayTime);
          entrada.connect(d).connect(mojado);
        }
        break;
      case "tremolo": {
        const g = nodo(ctx.createGain());
        g.gain.value = 1 - c / 2;
        vaiven(1 / e.segundos, c / 2, g.gain);
        entrada.connect(g).connect(mojado);
        break;
      }
    }
    return { entrada, uso: 0, soltar() { for (const o of lfos) o.stop(); for (const n of nodos) n.disconnect(); } };
  }

  /** Respuesta de una sala: ruido que se apaga. */
  private sala(tamano: number): AudioBuffer {
    let b = this.ecos.get(tamano);
    if (b) return b;
    const { sampleRate } = this.ctx, largo = Math.ceil(sampleRate * (0.4 + tamano * 4));
    b = this.ctx.createBuffer(2, largo, sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / largo) ** 3;
    }
    if (this.ecos.size > 16) this.ecos.clear();
    this.ecos.set(tamano, b);
    return b;
  }
}

// ── Piezas de síntesis ─────────────────────────────────────────

function envolvente(ctx: Ctx, destino: AudioNode, t: number, pico: number, ataque: number, fin: number, caida: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pico, t + ataque);
  g.gain.setTargetAtTime(0, Math.max(t + ataque, fin), caida);
  g.connect(destino);
  return g;
}
function oscilador(ctx: Ctx, tipo: OscillatorType, hz: number, t: number, fin: number, destino: AudioNode): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(hz, t);
  o.connect(destino);
  o.start(t);
  o.stop(fin);
  return o;
}

const DURACION: Record<string, number> = { bombo: 0.6, caja: 0.4, charles: 0.15, charles_abierto: 0.7, palmas: 0.4, tom: 0.7, aro: 0.12, cencerro: 0.5, platillo: 2.2 };

/** Crea cada percusión una vez, como si fuera una grabación. */
function fabricar(muestra: string, hz: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(DURACION[muestra] * hz), hz);
  const ruido = ctx.createBuffer(1, Math.ceil(hz * 2.5), hz);
  const d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const soplo = (t: number, dura: number, v: number, tipo: BiquadFilterType, corte: number) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = ruido;
    f.type = tipo;
    f.frequency.value = corte;
    s.connect(f).connect(envolvente(ctx, ctx.destination, t, v, 0.001, t + 0.002, dura / 5));
    s.start(t);
  };
  const tono = (tipo: OscillatorType, desde: number, hasta: number, baja: number, v: number, caida: number) => {
    const o = oscilador(ctx, tipo, desde, 0, DURACION[muestra], envolvente(ctx, ctx.destination, 0, v, 0.002, 0.02, caida));
    o.frequency.exponentialRampToValueAtTime(hasta, baja);
  };
  switch (muestra) {
    case "bombo": tono("sine", 150, 45, 0.12, 1, 0.1); break;
    case "caja": tono("triangle", 190, 170, 0.1, 0.4, 0.03); soplo(0, 0.28, 0.5, "highpass", 1500); break;
    case "charles": soplo(0, 0.08, 0.28, "highpass", 7500); break;
    case "charles_abierto": soplo(0, 0.5, 0.24, "highpass", 7000); break;
    case "palmas": for (const t of [0, 0.012, 0.025]) soplo(t, t === 0.025 ? 0.25 : 0.03, 0.5, "bandpass", 1300); break;
    case "tom": tono("sine", 220, 95, 0.25, 0.8, 0.12); break;
    case "aro": tono("square", 1700, 1650, 0.05, 0.22, 0.012); soplo(0, 0.03, 0.4, "bandpass", 3000); break;
    case "cencerro": tono("square", 562, 560, 0.1, 0.16, 0.07); tono("square", 845, 843, 0.1, 0.16, 0.07); break;
    case "platillo": soplo(0, 2, 0.3, "highpass", 5000); soplo(0, 0.6, 0.12, "bandpass", 3500); break;
  }
  return ctx.startRendering();
}
