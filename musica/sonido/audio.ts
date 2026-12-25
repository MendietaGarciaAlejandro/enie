import { MUESTRAS, type Cambiable, type CambioEfecto, type Efecto, type Golpe, type Salida, type Timbre } from "../biblioteca/musica.ts";
import { crearEfecto, type Cadena } from "./efectos.ts";
import { estirar as estirarMuestras } from "./estirar.ts";
import { abrirBanco, deGrabaciones, notaEnNombre, tocarInstrumento, type Instrumento } from "./instrumentos.ts";
import { DURACION, fabricar } from "./percusion.ts";
import { ErrorEjecucion } from "@enie/lenguaje/ejecucion/errores.ts";
import { esSf2 } from "./sf2.ts";
import { sintetizar, Taller } from "./sintes.ts";
import { Deslizador, Voz } from "./voz.ts";

/** Hace sonar la música con Web Audio. Con otro contexto, la calcula sin tocarla (para las pruebas). */
export class Audio<C extends BaseAudioContext = AudioContext> implements Salida {
  ctx: C;
  analizador: AnalyserNode;
  /** Se cumple cuando la percusión está preparada. */
  listo: Promise<void>;
  private taller: Taller;
  private entrada: AudioNode;
  private mezcla: GainNode;
  private fabrica = new Map<string, AudioBuffer>();
  private propias = new Map<string, AudioBuffer>();
  private bancos = new Map<string, Map<string, Instrumento>>();
  /** Los que forman tus sonidos, según se van pidiendo. */
  private formados = new Map<string, Instrumento | undefined>();
  private estiradas = new WeakMap<AudioBuffer, Map<string, AudioBuffer>>();
  private alReves = new WeakMap<AudioBuffer, AudioBuffer>();
  /** Efectos en marcha. Se reutilizan entre vueltas para que sus colas no se corten. */
  private cadenas = new Map<string, Cadena & { id?: number }>();

  constructor(ctx: C) {
    this.ctx = ctx;
    this.taller = new Taller(ctx);
    this.analizador = ctx.createAnalyser();
    const compresor = ctx.createDynamicsCompressor();
    compresor.threshold.value = -14;
    compresor.ratio.value = 5;
    this.analizador.fftSize = 1024;
    // Por muchas cosas que suenen, nada pasa del máximo: los picos se redondean en vez de cortarse.
    const mitad = ctx.createGain(), techo = ctx.createWaveShaper();
    mitad.gain.value = 0.5;
    techo.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i / 2048 - 1) * 2, a = Math.abs(x);
      return a < 0.8 ? x : Math.sign(x) * (0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
    });
    compresor.connect(mitad).connect(techo).connect(this.analizador).connect(ctx.destination);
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
  duracion(muestra: string): number | undefined { return this.buscar(muestra)?.duration ?? DURACION[muestra]; }
  retraso(): number { return (this.ctx as unknown as AudioContext).outputLatency || 0; }
  async cargar(nombre: string, direccion: string): Promise<void> {
    let datos: ArrayBuffer;
    try { const r = await fetch(direccion); if (!r.ok) throw r; datos = await r.arrayBuffer(); } catch { throw new ErrorEjecucion(`No se puede traer el sonido ${direccion}`); }
    try { if (esSf2(datos)) this.agregarBanco(nombre, datos); else await this.agregar(nombre, datos); } catch { throw new ErrorEjecucion(`${direccion} no es un archivo de audio que se pueda usar`); }
  }
  /** Un sonido propio con el mismo nombre sustituye al de fábrica. */
  private buscar(m: string): AudioBuffer | undefined { return this.propias.get(m) ?? this.fabrica.get(m); }
  async agregar(nombre: string, datos: ArrayBuffer): Promise<void> {
    this.propias.set(nombre, await this.ctx.decodeAudioData(datos));
    this.formados.clear();
  }
  /** Un SoundFont. Devuelve los nombres de sus instrumentos. */
  agregarBanco(nombre: string, datos: ArrayBuffer): string[] {
    const b = abrirBanco(this.ctx, datos);
    if (!b.size) throw new Error("no tiene ningún instrumento");
    this.bancos.delete(nombre);
    this.bancos.set(nombre, b);
    return [...b.keys()];
  }
  quitarBanco(nombre: string): void { this.bancos.delete(nombre); }
  instrumentos(): string[] {
    const propios = [...this.propias.keys()].map((n) => notaEnNombre(n)?.[0] ?? n);
    return [...new Set([...propios, ...[...this.bancos.values()].flatMap((b) => [...b.keys()])])];
  }
  tieneInstrumento(nombre: string): boolean { return !!this.instrumento(nombre); }
  /** Primero tus sonidos, luego el último banco que lo tenga. Con "banco:instrumento" se elige cuál. */
  private instrumento(nombre: string): Instrumento | undefined {
    if (!this.formados.has(nombre)) {
      const notas = [...this.propias].flatMap(([n, b]): [number, AudioBuffer][] => { const x = notaEnNombre(n); return x?.[0] === nombre ? [[x[1], b]] : []; });
      const suelto = this.propias.get(nombre);
      this.formados.set(nombre, notas.length ? deGrabaciones(notas) : suelto && deGrabaciones([[60, suelto]]));
    }
    const [banco, dentro] = nombre.split(":");
    return this.formados.get(nombre) ?? (dentro ? this.bancos.get(banco)?.get(dentro) : [...this.bancos.values()].findLast((b) => b.has(nombre))?.get(nombre));
  }
  quitar(nombre: string): void { this.propias.delete(nombre); this.formados.clear(); }

  /** Calla también lo que ya estaba programado y las colas de los efectos. */
  callar(): void {
    const vieja = this.mezcla, cadenas = [...this.cadenas.values()], t = this.ahora();
    vieja.gain.setValueAtTime(vieja.gain.value, t);
    vieja.gain.linearRampToValueAtTime(0, t + 0.04);
    setTimeout(() => { vieja.disconnect(); for (const c of cadenas) c.soltar(); }, 100);
    this.cadenas.clear();
    this.mezcla = this.nuevaMezcla();
  }

  nota(cuando: number, tono: number, duracion: number, timbre: Timbre): Cambiable {
    const t = Math.max(cuando, this.ahora());
    // Cuánto durará en total no se sabe hasta tocarla; para conservar sus efectos basta con un margen.
    const destino = this.destino(timbre.efectos, t, t + duracion + (timbre.relajacion ?? 2) * 2);
    const i = this.instrumento(timbre.sinte);
    if (i) return tocarInstrumento(this.ctx, i, destino, t, tono, duracion, timbre);
    return sintetizar(this.ctx, this.taller, destino, t, tono, duracion, timbre);
  }

  golpe(cuando: number, muestra: string, { volumen, velocidad, estirar, desde, hasta, lado, corte, resonancia, efectos }: Golpe): Cambiable | void {
    const { ctx } = this;
    let b = this.buscar(muestra);
    if (!b) return;
    if (velocidad < 0) { b = this.invertir(b); [desde, hasta] = [1 - hasta, 1 - desde]; }
    const corta = desde > 0;
    if (Math.abs(estirar - 1) > 0.001) { b = this.estirada(b, desde, hasta, estirar); [desde, hasta] = [0, 1]; }
    const ritmo = Math.abs(velocidad), dentro = (hasta - desde) * b.duration, dura = dentro / ritmo;
    const t = Math.max(cuando, this.ahora()), v = Math.min(volumen || 1, 2);
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b;
    const marcha = new Deslizador(s.playbackRate, ritmo, true);
    // Entrada y salida suaves, para que un corte no haga «clic».
    const borde = Math.min(0.003, dura / 4);
    g.gain.setValueAtTime(corta ? 0 : v, t);
    if (corta) g.gain.linearRampToValueAtTime(v, t + borde);
    g.gain.setValueAtTime(v, t + dura - borde);
    g.gain.linearRampToValueAtTime(0, t + dura);
    const voz = new Voz(ctx, s.connect(g), this.destino(efectos, t, t + dura), b.numberOfChannels === 1);
    if (corte !== null) voz.corte(corte);
    if (resonancia) voz.resonancia(resonancia);
    if (lado) voz.lado(lado);
    if (!volumen) voz.volumen(0);
    s.start(t, desde * b.duration, dentro);
    let final = t + dura;
    return {
      cambiar(cuando, a, segundos) {
        const t2 = Math.max(cuando, t);
        if (t2 >= final) return;
        if (a.velocidad !== undefined) {
          // Ya no acabará cuando se pensaba: se quita el final previsto y termina con la muestra.
          g.gain.cancelScheduledValues(Math.max(t2, t + borde + 0.0001));
          final = Infinity;
          marcha.ir(a.velocidad, t2, segundos);
        }
        if (a.volumen !== undefined) voz.volumen(Math.min(a.volumen, 2) / v, t2, segundos);
        if (a.corte !== undefined) voz.corte(a.corte, t2, segundos);
        if (a.resonancia !== undefined) voz.resonancia(a.resonancia, t2, segundos);
        if (a.lado !== undefined) voz.lado(a.lado, t2, segundos);
      },
    };
  }
  /** Calcularlo cuesta unos milisegundos, así que se guarda: lo normal es que se repita en cada vuelta. */
  private estirada(b: AudioBuffer, desde: number, hasta: number, factor: number): AudioBuffer {
    let suyas = this.estiradas.get(b);
    if (!suyas) this.estiradas.set(b, suyas = new Map());
    const clave = [desde, hasta, factor].map((x) => x.toFixed(4)).join();
    let r = suyas.get(clave);
    if (!r) {
      const trozos = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c).subarray(Math.round(desde * b.length), Math.max(Math.round(desde * b.length) + 1, Math.round(hasta * b.length))));
      const nuevas = estirarMuestras(trozos, factor);
      r = this.ctx.createBuffer(nuevas.length, nuevas[0].length, b.sampleRate);
      for (const [c, datos] of nuevas.entries()) r.copyToChannel(datos, c);
      if (suyas.size >= 64) suyas.delete(suyas.keys().next().value!);
      suyas.set(clave, r);
    }
    return r;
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

  cambiarEfecto(id: number, cambio: CambioEfecto): void {
    // Si no está en marcha, ya recibirá sus cambios al crearse.
    for (const c of this.cadenas.values()) if (c.id === id) c.cambiar(cambio);
  }

  /** Por dónde entra el sonido; `efectos` va del bloque de fuera al de dentro. */
  private destino(efectos: Efecto[], t: number, fin: number): AudioNode {
    let d: AudioNode = this.mezcla, clave = "";
    for (const e of efectos) {
      clave += e.propio ? `#${e.propio.id}` : JSON.stringify(e);
      let c = this.cadenas.get(clave);
      if (!c) this.cadenas.set(clave, c = { ...crearEfecto(this.ctx, e, d, t), id: e.propio?.id });
      c.uso = Math.max(c.uso, fin);
      d = c.entrada;
    }
    if (this.cadenas.size > 24) {
      for (const [k, c] of this.cadenas) if (c.uso < this.ahora() - 10) { c.soltar(); this.cadenas.delete(k); }
    }
    return d;
  }
}
