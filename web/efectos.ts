import type { Efecto } from "../src/biblioteca/musica.ts";

/** Un efecto en marcha: el sonido entra por `entrada`. */
export interface Cadena { entrada: AudioNode; uso: number; soltar(): void }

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
  const { cantidad: c } = e;
  const entrada = ctx.createGain(), seco = ctx.createGain(), mojado = ctx.createGain();
  const nodos: AudioNode[] = [entrada, seco, mojado], lfos: OscillatorNode[] = [];
  const nodo = <T extends AudioNode>(n: T): T => { nodos.push(n); return n; };
  const filtro = (tipo: BiquadFilterType, hz: number, q = 0.7) => {
    const f = nodo(ctx.createBiquadFilter());
    f.type = tipo;
    f.frequency.value = hz;
    f.Q.value = q;
    return f;
  };
  const vaiven = (hz: number, cuanto: number, param: AudioParam, onda: OscillatorType = "sine", suave?: number) => {
    const o = nodo(ctx.createOscillator()), g = nodo(ctx.createGain());
    o.type = onda;
    o.frequency.value = hz;
    g.gain.value = cuanto;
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
  seco.gain.value = 1 - e.mezcla;
  mojado.gain.value = e.mezcla;
  entrada.connect(seco).connect(destino);
  mojado.connect(destino);

  switch (e.nombre) {
    case "eco": {
      const d = nodo(ctx.createDelay(10)), vuelve = nodo(ctx.createGain()), f = filtro("lowpass", 5000);
      d.delayTime.value = Math.min(e.segundos, 10);
      vuelve.gain.value = c * 0.9;
      entrada.connect(d).connect(f).connect(mojado);
      f.connect(vuelve).connect(d);
      seco.gain.value = 1;
      break;
    }
    case "reverberacion": {
      const r = nodo(ctx.createConvolver());
      r.buffer = sala(ctx, c);
      entrada.connect(r).connect(mojado);
      break;
    }
    case "paso_bajo": entrada.connect(filtro("lowpass", 18000 * (150 / 18000) ** c, 1.5)).connect(mojado); break;
    case "paso_alto": entrada.connect(filtro("highpass", 30 * (6000 / 30) ** c, 1.5)).connect(mojado); break;
    case "paso_banda": entrada.connect(filtro("bandpass", 150 * (6000 / 150) ** c, 2)).connect(mojado); break;
    case "distorsion": entrada.connect(curva((x) => Math.tanh((1 + c * 40) * x) / (1 + c * 6), "2x")).connect(mojado); break;
    case "bits": {
      // Menos niveles de volumen, como en las consolas antiguas.
      const niveles = 2 ** (7 - 3.5 * c);
      entrada.connect(curva((x) => Math.round(x * niveles) / niveles, "none")).connect(mojado);
      break;
    }
    case "anillo": {
      const g = nodo(ctx.createGain());
      g.gain.value = 0;
      vaiven(30 * (1500 / 30) ** c, 1, g.gain);
      entrada.connect(g).connect(mojado);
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
    case "flanger": {
      const d = nodo(ctx.createDelay(0.05)), vuelve = nodo(ctx.createGain());
      d.delayTime.value = 0.0035;
      vuelve.gain.value = c * 0.8;
      vaiven(1 / e.segundos, 0.0025, d.delayTime);
      entrada.connect(d).connect(mojado);
      d.connect(vuelve).connect(d);
      break;
    }
    case "fase": {
      let n: AudioNode = entrada;
      for (const hz of [300, 700, 1500, 3200]) {
        const f = filtro("allpass", hz, 0.6);
        vaiven(1 / e.segundos, hz * 0.8 * c, f.frequency);
        n = n.connect(f);
      }
      n.connect(mojado);
      break;
    }
    case "tremolo": {
      const g = nodo(ctx.createGain());
      g.gain.value = 1 - c / 2;
      vaiven(1 / e.segundos, c / 2, g.gain);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "puerta": {
      // Abre media vuelta y cierra la otra media; suavizada, para que no haga «clic».
      const g = nodo(ctx.createGain());
      g.gain.value = 1 - c / 2;
      vaiven(1 / e.segundos, c / 2, g.gain, "square", 120);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "vaiven": {
      const p = nodo(ctx.createStereoPanner());
      vaiven(1 / e.segundos, c, p.pan);
      entrada.connect(p).connect(mojado);
      break;
    }
  }
  return { entrada, uso: 0, soltar() { for (const o of lfos) o.stop(); for (const n of nodos) n.disconnect(); } };
}
