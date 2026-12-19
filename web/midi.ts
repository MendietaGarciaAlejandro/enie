import type { PuertoMidi } from "../src/biblioteca/midi.ts";
import { ErrorEjecucion } from "../src/ejecucion/errores.ts";

/** MIDI de verdad, con Web MIDI. El permiso se pide la primera vez que un programa lo necesita. */
export class PuertoWeb implements PuertoMidi {
  private ctx: AudioContext;
  private acceso?: MIDIAccess;
  private recibir: (datos: ArrayLike<number>, entrada: string) => void = () => {};
  constructor(ctx: AudioContext) { this.ctx = ctx; }

  async preparar(): Promise<void> {
    if (this.acceso) return;
    if (!navigator.requestMIDIAccess) throw new Error("este navegador no tiene MIDI: usa Chrome, Edge o la app de escritorio");
    try { this.acceso = await navigator.requestMIDIAccess(); } catch { throw new Error("el navegador no ha dado permiso para usar MIDI"); }
    const escuchar = () => { for (const e of this.acceso!.inputs.values()) e.onmidimessage = ({ data }) => { if (data) this.recibir(data, e.name ?? ""); }; };
    this.acceso.onstatechange = escuchar;
    escuchar();
  }
  salidas(): string[] { return [...(this.acceso?.outputs.values() ?? [])].map((s) => s.name ?? ""); }
  entradas(): string[] { return [...(this.acceso?.inputs.values() ?? [])].map((s) => s.name ?? ""); }
  alRecibir(f: (datos: ArrayLike<number>, entrada: string) => void): void { this.recibir = f; }

  enviar(cuando: number, datos: number[], salida: string | null): void {
    const todas = [...(this.acceso?.outputs.values() ?? [])];
    if (!todas.length) throw new ErrorEjecucion("No hay ninguna salida MIDI conectada");
    const s = salida === null ? todas[0] : todas.find((x) => x.name?.toLowerCase().includes(salida.toLowerCase()));
    if (!s) throw new ErrorEjecucion(`No hay ninguna salida MIDI que se llame «${salida}». Hay: ${this.salidas().join(", ")}`);
    // El reloj del audio y el de MIDI son distintos: se usa el momento en que el sonido sale por los altavoces.
    const { contextTime = 0, performanceTime = 0 } = this.ctx.getOutputTimestamp();
    const base = performanceTime ? performanceTime - contextTime * 1000 : performance.now() - this.ctx.currentTime * 1000;
    s.send(datos, Math.max(performance.now(), base + cuando * 1000));
  }
  /** Apaga todas las notas, también las que ya estaban mandadas para dentro de un momento. */
  callar(): void {
    for (const s of this.acceso?.outputs.values() ?? []) {
      for (let canal = 0; canal < 16; canal++) for (const espera of [0, 250]) s.send([0xb0 + canal, 123, 0], performance.now() + espera);
    }
  }
}
