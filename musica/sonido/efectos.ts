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
  const nodos: AudioNode[] = [entrada, seco, mojado], lfos: AudioScheduledSourceNode[] = [];
  const nodo = <T extends AudioNode>(n: T): T => { nodos.push(n); return n; };
  const filtro = (tipo: BiquadFilterType, hz: number | ((e: Efecto) => number), q: number | ((e: Efecto) => number) = 0.7) => {
    const f = nodo(ctx.createBiquadFilter());
    f.type = tipo;
    if (typeof hz === "number") f.frequency.value = hz; else pon(f.frequency, (e) => Math.min(hz(e), ctx.sampleRate * 0.45), true);
    if (typeof q === "number") f.Q.value = q; else pon(f.Q, q);
    return f;
  };
  const ganancia = (valor: (e: Efecto) => number, exponencial = false) => { const g = nodo(ctx.createGain()); pon(g.gain, valor, exponencial); return g; };
  const ONDAS: Record<string, OscillatorType> = { seno: "sine", triangulo: "triangle", cuadrada: "square", sierra: "sawtooth" };
  const vaiven = (hz: (e: Efecto) => number, cuanto: (e: Efecto) => number, param: AudioParam) => {
    const o = nodo(ctx.createOscillator()), g = ganancia(cuanto);
    o.type = ONDAS[e.onda ?? "seno"];
    pon(o.frequency, hz);
    // Una onda con esquinas haría «clic» en cada una.
    (o.type === "square" || o.type === "sawtooth" ? o.connect(filtro("lowpass", 120)) : o).connect(g).connect(param);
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
    // Un eco que rebota de un lado a otro.
    case "ping": {
      const f = filtro("lowpass", (e) => e.corte ?? 5000), vuelve = ganancia((e) => e.cantidad * 0.9);
      let n: AudioNode = entrada.connect(f);
      for (const lado of [-0.9, 0.9]) {
        const d = nodo(ctx.createDelay(10)), p = nodo(ctx.createStereoPanner());
        pon(d.delayTime, (e) => Math.min(e.segundos, 10));
        p.pan.value = lado;
        n = n.connect(d);
        n.connect(p).connect(mojado);
      }
      n.connect(vuelve).connect(f);
      break;
    }
    case "reverberacion": {
      const r = nodo(ctx.createConvolver());
      r.buffer = sala(ctx, e.cantidad);
      const antes = nodo(ctx.createDelay(1));
      pon(antes.delayTime, (e) => e.retardo ?? 0);
      // Sin corte, la sala no apaga nada.
      entrada.connect(antes).connect(r).connect(filtro("lowpass", (e) => e.corte ?? 20000)).connect(mojado);
      break;
    }
    case "paso_bajo": entrada.connect(filtro("lowpass", (e) => e.corte ?? 18000 * (150 / 18000) ** e.cantidad, resuena(1.5))).connect(mojado); break;
    case "paso_alto": entrada.connect(filtro("highpass", (e) => e.corte ?? 30 * (6000 / 30) ** e.cantidad, resuena(1.5))).connect(mojado); break;
    case "paso_banda": entrada.connect(filtro("bandpass", (e) => e.corte ?? 150 * (6000 / 150) ** e.cantidad, resuena(2))).connect(mojado); break;
    // La curva es fija: lo que cambia es con cuánta fuerza se entra en ella, y al salir se compensa.
    case "distorsion": entrada.connect(ganancia((e) => (1 + e.cantidad * 40) / 41, true)).connect(curva((x) => Math.tanh(41 * x), "2x")).connect(ganancia((e) => 1 / (1 + e.cantidad * 6), true)).connect(filtro("lowpass", (e) => e.corte ?? 20000)).connect(mojado); break;
    case "bits": {
      // Menos niveles de volumen, como en las consolas antiguas.
      const niveles = (e: Efecto) => 2 ** (7 - 3.5 * e.cantidad);
      entrada.connect(ganancia((e) => niveles(e) / 128, true)).connect(curva((x) => Math.round(x * 128) / 128, "none")).connect(ganancia((e) => 128 / niveles(e), true)).connect(mojado);
      break;
    }
    case "anillo": {
      const g = nodo(ctx.createGain());
      g.gain.value = 0;
      vaiven((e) => e.frecuencia ?? 30 * (1500 / 30) ** e.cantidad, () => 1, g.gain);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "coro":
      for (const [base, hz] of [[0.018, 0.7], [0.026, 1.1]]) {
        const d = nodo(ctx.createDelay(1));
        pon(d.delayTime, (e) => base + (e.retardo ?? 0));
        vaiven(() => hz, (e) => e.cantidad * 0.008, d.delayTime);
        entrada.connect(d).connect(mojado);
      }
      break;
    case "flanger": {
      const d = nodo(ctx.createDelay(1)), vuelve = ganancia((e) => e.realimentacion ?? e.cantidad * 0.8), medio = (e: Efecto) => e.retardo ?? 0.0035;
      pon(d.delayTime, medio);
      vaiven(vuelta, (e) => medio(e) * 0.7, d.delayTime);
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
      // El navegador exige un retardo en todo lo que vuelve a entrar: el menor que hay.
      const d = nodo(ctx.createDelay(0.05));
      n.connect(ganancia((e) => e.realimentacion ?? 0)).connect(d).connect(entrada);
      break;
    }
    case "wah": {
      const f = filtro("bandpass", (e) => e.corte ?? 700, resuena(4));
      vaiven(vuelta, (e) => e.cantidad * 2400, f.detune);
      entrada.connect(f).connect(ganancia(() => 1.6)).connect(mojado);
      break;
    }
    case "vocal": {
      // Las tres resonancias de la boca en cada vocal; entre dos, un punto intermedio.
      const VOCALES = [[730, 1090, 2440], [530, 1840, 2480], [300, 2290, 3010], [570, 840, 2410], [300, 870, 2240]];
      [2.6, 1.8, 0.9].forEach((nivel, i) => {
        const hz = (e: Efecto) => { const x = e.cantidad * 4, v = Math.min(3, Math.floor(x)); return VOCALES[v][i] * (VOCALES[v + 1][i] / VOCALES[v][i]) ** (x - v); };
        entrada.connect(filtro("bandpass", hz, 7)).connect(ganancia(() => nivel)).connect(mojado);
      });
      break;
    }
    case "compresor": {
      const c = nodo(ctx.createDynamicsCompressor());
      c.knee.value = 8;
      c.attack.value = 0.004;
      c.release.value = 0.15;
      pon(c.threshold, (e) => -12 - 34 * e.cantidad);
      pon(c.ratio, (e) => 2 + 10 * e.cantidad);
      entrada.connect(c).connect(mojado);
      break;
    }
    case "tremolo": {
      const g = ganancia((e) => 1 - e.cantidad / 2);
      vaiven(vuelta, (e) => e.cantidad / 2, g.gain);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "puerta": {
      // Una rampa de -1 a 1 en cada vuelta: está abierta mientras no llega al ancho. Suavizada, para que no haga «clic».
      const g = ganancia((e) => 1 - e.cantidad), rampa = nodo(ctx.createOscillator()), hasta = nodo(ctx.createConstantSource()), suma = nodo(ctx.createGain()), menos = nodo(ctx.createGain());
      const n = 512, imag = new Float32Array(n);
      for (let i = 1; i < n; i++) imag[i] = -2 / (Math.PI * i);
      rampa.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(n), imag, { disableNormalization: true }));
      pon(rampa.frequency, vuelta);
      pon(hasta.offset, (e) => 2 * (e.ancho ?? 0.5) - 1);
      menos.gain.value = -1;
      rampa.connect(menos).connect(suma);
      hasta.connect(suma);
      suma.connect(curva((x) => (x > 0 ? 1 : 0), "none")).connect(filtro("lowpass", 120)).connect(ganancia((e) => e.cantidad)).connect(g.gain);
      rampa.start(cuando);
      hasta.start(cuando);
      lfos.push(rampa, hasta);
      entrada.connect(g).connect(mojado);
      break;
    }
    case "canal": {
      // Siempre en estéreo: así, en el centro, lo que entra sale tal cual.
      const p = nodo(ctx.createStereoPanner());
      Object.assign(entrada, { channelCount: 2, channelCountMode: "explicit" });
      pon(p.pan, (e) => e.lado ?? 0);
      entrada.connect(ganancia((e) => e.cantidad)).connect(p).connect(mojado);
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
