/** Graba lo que suena, tal cual sale, en un WAV de 16 bits. */

const MINUTOS = 60;

const enteros = (x: Float32Array): Int16Array<ArrayBuffer> => Int16Array.from(x, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));

/** "Ñ 2026-12-19 18.30.05.wav" */
export function nombreDeGrabacion(d = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, "0");
  return `Ñ ${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}.${dos(d.getMinutes())}.${dos(d.getSeconds())}.wav`;
}

/** Un WAV estéreo a partir de trozos con las muestras de los dos canales alternadas. */
export function wav(trozos: Int16Array<ArrayBuffer>[], hz: number): Blob {
  const bytes = trozos.reduce((n, t) => n + t.byteLength, 0), c = new DataView(new ArrayBuffer(44));
  const texto = (en: number, s: string) => { for (let i = 0; i < s.length; i++) c.setUint8(en + i, s.charCodeAt(i)); };
  texto(0, "RIFF"); c.setUint32(4, 36 + bytes, true); texto(8, "WAVEfmt ");
  c.setUint32(16, 16, true); c.setUint16(20, 1, true); c.setUint16(22, 2, true);
  c.setUint32(24, hz, true); c.setUint32(28, hz * 4, true); c.setUint16(32, 4, true); c.setUint16(34, 16, true);
  texto(36, "data"); c.setUint32(40, bytes, true);
  return new Blob([c, ...trozos], { type: "audio/wav" });
}

// Corre en el hilo del sonido, para no perder nada aunque la página esté ocupada. Junta unas 4000 muestras por envío.
const PROCESADOR = `registerProcessor("grabadora", class extends AudioWorkletProcessor {
  constructor() { super(); this.x = new Float32Array(8192); this.n = 0; this.fin = false; this.port.onmessage = () => { this.fin = true; }; }
  process([e]) {
    // El navegador puede seguir llamando un momento después de terminar.
    if (this.acabado) return false;
    const a = e[0], b = e[1] ?? a;
    for (let i = 0; i < (a ? a.length : 0); i++) { this.x[this.n++] = a[i]; this.x[this.n++] = b[i]; if (this.n === 8192) { this.port.postMessage(this.x); this.n = 0; } }
    if (this.fin) { this.port.postMessage(this.x.slice(0, this.n)); this.port.postMessage(null); this.acabado = true; }
    return !this.fin;
  }
});`;

export class Grabadora {
  private ctx: AudioContext;
  private origen: AudioNode;
  private cargado?: Promise<void>;
  private nodo?: AudioWorkletNode;
  private trozos: Int16Array<ArrayBuffer>[] = [];
  private acabar!: (b: Blob | undefined) => void;
  constructor(ctx: AudioContext, origen: AudioNode) {
    this.ctx = ctx;
    this.origen = origen;
  }
  get grabando(): boolean { return !!this.nodo; }
  /** Cuenta desde el primer sonido: el silencio de antes no se graba. */
  get segundos(): number { return this.trozos.reduce((n, t) => n + t.length, 0) / 2 / this.ctx.sampleRate; }

  /** Empieza a grabar. La promesa de dentro da el archivo al terminar, o nada si no ha sonado nada. */
  async empezar(): Promise<{ archivo: Promise<Blob | undefined> }> {
    const { ctx } = this;
    await (this.cargado ??= ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([PROCESADOR], { type: "text/javascript" }))));
    const nodo = this.nodo = new AudioWorkletNode(ctx, "grabadora", { channelCount: 2, channelCountMode: "explicit" });
    this.trozos = [];
    const archivo = new Promise<Blob | undefined>((r) => { this.acabar = r; });
    nodo.port.onmessage = ({ data }: { data: Float32Array | null }) => {
      if (!data) {
        nodo.disconnect();
        this.origen.disconnect(nodo);
        this.acabar(this.trozos.length ? wav(this.trozos, ctx.sampleRate) : undefined);
        this.trozos = [];
        return;
      }
      if (!this.trozos.length) {
        const i = data.findIndex((v) => Math.abs(v) > 1e-4);
        if (i < 0) return;
        data = data.subarray(i - (i % 2));
      }
      this.trozos.push(enteros(data));
      if (this.segundos > MINUTOS * 60) this.terminar();
    };
    this.origen.connect(nodo);
    // No añade sonido: solo hace que el navegador lo tenga en cuenta.
    nodo.connect(ctx.destination);
    return { archivo };
  }
  terminar(): void {
    this.nodo?.port.postMessage("fin");
    this.nodo = undefined;
  }
}
