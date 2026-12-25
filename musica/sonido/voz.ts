/** Un ajuste que va de un valor a otro poco a poco, aunque el anterior no haya terminado. */
export class Deslizador {
  private param: AudioParam;
  private exponencial: boolean;
  /** Va de `a`, en el segundo `t0`, a `b`, en `t1`. */
  private tramo: { t0: number; a: number; t1: number; b: number };
  constructor(param: AudioParam, valor: number, exponencial = false) {
    this.param = param;
    this.exponencial = exponencial;
    this.tramo = { t0: 0, a: valor, t1: 0, b: valor };
    param.value = valor;
  }
  private en(t: number): number {
    const { t0, a, t1, b } = this.tramo, x = t >= t1 ? 1 : Math.max(0, (t - t0) / (t1 - t0));
    return this.exponencial ? a * (b / a) ** x : a + (b - a) * x;
  }
  ir(valor: number, t: number, segundos: number): void {
    const { param } = this, desde = this.en(t), aMedias = t > this.tramo.t0 && t < this.tramo.t1;
    // Un cambio de golpe haría «clic».
    const fin = t + Math.max(0.01, segundos);
    const subir = (v: number, cuando: number) => { if (this.exponencial) param.exponentialRampToValueAtTime(v, cuando); else param.linearRampToValueAtTime(v, cuando); };
    param.cancelScheduledValues(t);
    // Al cancelar se pierde el final del cambio anterior: se repone hasta aquí.
    if (aMedias) subir(desde, t); else param.setValueAtTime(desde, t);
    subir(valor, fin);
    this.tramo = { t0: t, a: desde, t1: fin, b: valor };
  }
}

const RESONANCIA = (r: number) => 0.7 + r * 20;

/**
 * Lo último por lo que pasa una nota o un golpe: filtro, lado y volumen. Solo se pone lo que hace
 * falta, y se puede añadir cuando ya está sonando.
 */
export class Voz {
  private ctx: BaseAudioContext;
  private ultimo: AudioNode;
  private destino: AudioNode;
  private mono: boolean;
  private lados?: Deslizador;
  private fuerza?: Deslizador;
  private filtro?: { frecuencia: AudioParam; corte: Deslizador; q: Deslizador; hz: number };
  private cents = { tono: 0, corte: 0, fijo: false };

  constructor(ctx: BaseAudioContext, origen: AudioNode, destino: AudioNode, mono = true) {
    this.ctx = ctx;
    this.ultimo = origen;
    this.destino = destino;
    this.mono = mono;
    origen.connect(destino);
  }
  private poner(n: AudioNode) {
    this.ultimo.disconnect();
    this.ultimo.connect(n).connect(this.destino);
    this.ultimo = n;
  }
  lado(x: number, t = 0, segundos = 0): void {
    if (!this.lados) {
      const p = this.ctx.createStereoPanner();
      if (this.mono) {
        // En el centro reparte un sonido mono entre los dos lados y baja: se compensa.
        const g = this.ctx.createGain();
        g.gain.value = Math.SQRT2;
        this.poner(g);
      }
      this.poner(p);
      this.lados = new Deslizador(p.pan, t ? 0 : x);
    }
    if (t) this.lados.ir(x, t, segundos);
  }
  volumen(x: number, t = 0, segundos = 0): void {
    if (!this.fuerza) {
      const g = this.ctx.createGain();
      this.poner(g);
      this.fuerza = new Deslizador(g.gain, t ? 1 : x);
    }
    if (t) this.fuerza.ir(x, t, segundos);
  }
  /** El filtro que ya lleva el sonido. `fijo`: su corte no sube y baja con la nota. */
  conFiltro(f: BiquadFilterNode, hz: number, q: number, fijo: boolean): void {
    this.filtro = { frecuencia: f.frequency, corte: new Deslizador(f.detune, 0), q: new Deslizador(f.Q, q), hz };
    this.cents.fijo = fijo;
  }
  /** Un filtro empieza vacío, y ponerlo de golpe en un sonido en marcha haría «clic»: entra poco a poco. */
  private fundir(n: AudioNode) {
    const { ctx } = this, t = ctx.currentTime, sin = ctx.createGain(), con = ctx.createGain(), suma = ctx.createGain();
    for (const [g, a, b] of [[sin.gain, 1, 0], [con.gain, 0, 1]] as const) { g.setValueAtTime(a, t); g.linearRampToValueAtTime(b, t + 0.01); }
    this.ultimo.disconnect();
    this.ultimo.connect(sin).connect(suma);
    this.ultimo.connect(n).connect(con).connect(suma).connect(this.destino);
    this.ultimo = suma;
  }
  private conseguirFiltro(sonando: boolean, hz = this.ctx.sampleRate * 0.45) {
    if (!this.filtro) {
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = hz;
      if (sonando) this.fundir(f); else this.poner(f);
      this.conFiltro(f, hz, RESONANCIA(0), true);
    }
    return this.filtro!;
  }
  /** Empieza unas octavas por encima (o por debajo) del corte y va hacia él. */
  barrido(octavas: number, t: number, caida: number): void {
    const f = this.filtro!.frecuencia, hz = f.value, tope = this.ctx.sampleRate * 0.45;
    f.setValueAtTime(Math.min(hz * 2 ** octavas, tope), t);
    f.setTargetAtTime(hz, t, caida / 3);
  }
  corte(hz: number, t = 0, segundos = 0): void {
    const tope = Math.min(hz, this.ctx.sampleRate * 0.45), f = this.conseguirFiltro(t > 0, t ? undefined : tope);
    if (!t) return;
    this.cents.corte = 1200 * Math.log2(tope / f.hz);
    this.cents.fijo = true;
    f.corte.ir(this.cents.corte, t, segundos);
  }
  resonancia(r: number, t = 0, segundos = 0): void { this.conseguirFiltro(t > 0).q.ir(RESONANCIA(r), t, segundos); }
  /** El filtro de un sintetizador acompaña a la nota cuando cambia de tono. */
  tono(cents: number, t: number, segundos: number): void {
    if (this.filtro && !this.cents.fijo) this.filtro.corte.ir(cents, t, segundos);
  }
}
