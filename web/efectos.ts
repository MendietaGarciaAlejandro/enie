import type { CambioEfecto, Efecto } from "../src/biblioteca/musica.ts";
import { Deslizador } from "./voz.ts";

/** Un efecto en marcha: el sonido entra por `entrada`. */
export interface Cadena { entrada: AudioNode; uso: number; cambiar(c: CambioEfecto): void; soltar(): void }

const salas = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();
/** Respuesta de una sala: ruido que se apaga. */
function sala(ctx: BaseAudioContext, tamano: number): AudioBuffer {
  let suyas = salas.get(ctx);
  if (!suyas) salas.set(ctx, suyas = new Map());
  let b = suyas.get(tamano);
  if (b) return b;
  const largo = Math.ceil(ctx.sampleRate * (0.4 + tamano * 4));
  b = ctx.createBuffer(2, largo, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / largo) ** 3;
  }
  if (suyas.size > 16) suyas.clear();
  suyas.set(tamano, b);
  return b;
}

/** `cuando` es el primer sonido: lo que va y viene empieza con él, para ir a compás. */
export function crearEfecto(ctx: BaseAudioContext, e: Efecto, destino: AudioNode, cuando: number): Cadena {
  const moviles: { d: Deslizador; valor: (e: Efecto) => number; ultimo: number }[] = [];
  /** Un ajuste que depende de los del efecto, y cambia con ellos. */
  const pon = (p: AudioParam, valor: (e: Efecto) => number, exponencial = false) => { const x = valor(e); moviles.push({ d: new Deslizador(p, x, exponencial), valor, ultimo: x }); };
  const entrada = ctx.createGain(), seco = ctx.createGain(), mojado = ctx.createGain();
  const nodos: AudioNode[] = [entrada, seco, mojado], lfos: OscillatorNode[] = [];
  const nodo = <T extends AudioNode>(n: T): T => { nodos.push(n); return n; };
  const filtro = (tipo: BiquadFilterType, hz: number | ((e: Efecto) => number), q: number | ((e: Efecto) => number) = 0.7) => {
    const f = nodo(ctx.createBiquadFilter());
    f.type = tipo;
    if (typeof hz === "number") f.frequency.value = hz; else pon(f.frequency, (e) => Math.min(hz(e), ctx.sampleRate * 0.45), true);
    if (typeof q === "number") f.Q.value = q; else pon(f.Q, q);
    return f;
  };
  const ganancia = (valor: (e: Efecto) => number, exponencial = false) => { const g = nodo(ctx.createGain()); pon(g.gain, valor, exponencial); return g; };
  const vaiven = (hz: (e: Efecto) => number, cuanto: (e: Efecto) => number, param: AudioParam, onda: OscillatorType = "sine", suave?: number) => {
    const o = nodo(ctx.createOscillator()), g = ganancia(cuanto);
    o.type = onda;
    pon(o.frequency, hz);
    (suave ? o.connect(filtro("lowpass", suave)) : o).connect(g).connect(param);
    o.start(cuando);
    lfos.push(o);
  };
  const curva = (f: (x: number) => number, sobremuestreo: OverSampleType) => {
    const w = nodo(ctx.createWaveShaper());
    w.curve = Float32Array.from({ length: 4097 }, (_, i) => f(i / 2048 - 1));
    w.oversample = sobremuestreo;
    return w;
  };
  // El eco se suma al sonido original, que no baja.
  pon(seco.gain, (e) => (e.nombre === "eco" ? 1 : 1 - e.mezcla));
  pon(mojado.gain, (e) => e.mezcla);
  const vuelta = (e: Efecto) => 1 / e.segundos, resuena = (normal: number) => (e: Efecto) => (e.resonancia === null ? normal : 0.7 + e.resonancia * 20);
  entrada.connect(seco).connect(destino);
  mojado.connect(destino);

  switch (e.nombre) {
    case "eco": {
      const d = nodo(ctx.createDelay(10)), vuelve = ganancia((e) => e.cantidad * 0.9), f = filtro("lowpass", (e) => e.corte ?? 5000);
      pon(d.delayTime, (e) => Math.min(e.segundos, 10));
      entrada.connect(d).connect(f).connect(mojado);
      f.connect(vuelve).connect(d);
      break;
    }
    case "reverberacion": {
      const r = nodo(ctx.createConvolver());
      r.buffer = sala(ctx, e.cantidad);
      // Sin corte, la sala no apaga nada.
      entrada.connect(r).connect(filtro("lowpass", (e) => e.corte ?? 20000)).connect(mojado);
      break;
    }
    case "paso_bajo": entrada.connect(filtro("lowpass", (e) => e.corte ?? 18000 * (150 / 18000) ** e.cantidad, resuena(1.5))).connect(mojado); break;
    case "paso_alto": entrada.connect(filtro("highpass", (e) => e.corte ?? 30 * (6000 / 30) ** e.cantidad, resuena(1.5))).connect(mojado); break;
    case "paso_banda": entrada.connect(filtro("bandpass", (e) => e.corte ?? 150 * (6000 / 150) ** e.cantidad, resuena(2))).connect(mojado); break;
    // La curva es fija: lo que cambia es con cuánta fuerza se entra en ella, y al salir se compensa.
    case "distorsion": entrada.connect(ganancia((e) => (1 + e.cantidad * 40) / 41, true)).connect(curva((x) => Math.tanh(41 * x), "2x")).connect(ganancia((e) => 1 / (1 + e.cantidad * 6), true)).connect(mojado); break;
    case "bits": {
      // Menos niveles de volumen, como en las consolas antiguas.
      const niveles = (e: Efecto) => 2 ** (7 - 3.5 * e.cantidad);
      entrada.connect(ganancia((e) => niveles(e) / 128, true)).connect(curva((x) => Math.round(x * 128) / 128, "none")).connect(ganancia((e) => 128 / niveles(e), true)).connect(mojado);
      break;
    }
    case "anillo": {
      const g = nodo(ctx.createGain());
      g.gain.value = 0;
      vaiven((e) => 30 * (1500 / 30) ** e.cantidad, () => 1, g.gain);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "coro":
      for (const [base, hz] of [[0.018, 0.7], [0.026, 1.1]]) {
        const d = nodo(ctx.createDelay(0.1));
        d.delayTime.value = base;
        vaiven(() => hz, (e) => e.cantidad * 0.008, d.delayTime);
        entrada.connect(d).connect(mojado);
      }
      break;
    case "flanger": {
      const d = nodo(ctx.createDelay(0.05)), vuelve = ganancia((e) => e.cantidad * 0.8);
      d.delayTime.value = 0.0035;
      vaiven(vuelta, () => 0.0025, d.delayTime);
      entrada.connect(d).connect(mojado);
      d.connect(vuelve).connect(d);
      break;
    }
    case "fase": {
      let n: AudioNode = entrada;
      for (const hz of [300, 700, 1500, 3200]) {
        const f = filtro("allpass", hz, 0.6);
        vaiven(vuelta, (e) => hz * 0.8 * e.cantidad, f.frequency);
        n = n.connect(f);
      }
      n.connect(mojado);
      break;
    }
    case "tremolo": {
      const g = ganancia((e) => 1 - e.cantidad / 2);
      vaiven(vuelta, (e) => e.cantidad / 2, g.gain);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "puerta": {
      // Abre media vuelta y cierra la otra media; suavizada, para que no haga «clic».
      const g = ganancia((e) => 1 - e.cantidad / 2);
      vaiven(vuelta, (e) => e.cantidad / 2, g.gain, "square", 120);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "vaiven": {
      const p = nodo(ctx.createStereoPanner());
      vaiven(vuelta, (e) => e.cantidad, p.pan);
      entrada.connect(p).connect(mojado);
      break;
    }
  }
  const cambiar = ({ cuando, segundos, efecto }: CambioEfecto) => {
    for (const m of moviles) {
      const x = m.valor(efecto);
      if (x !== m.ultimo) m.d.ir(m.ultimo = x, cuando, segundos);
    }
  };
  e.propio?.cambios.forEach(cambiar);
  return { entrada, uso: 0, cambiar, soltar() { for (const o of lfos) o.stop(); for (const n of nodos) n.disconnect(); } };
}
