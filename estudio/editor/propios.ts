import type { Audio } from "@enie/musica/sonido/audio.ts";
import { notaEnNombre } from "@enie/musica/sonido/instrumentos.ts";
import { esSf2 } from "@enie/musica/sonido/sf2.ts";
import { borrar, guardados, guardar, nombreDe, problema } from "@enie/musica/sonido/sonidos.ts";

/** Los sonidos y bancos que añade cada persona: suenan por su nombre y se recuerdan en su navegador. */

/** Con instrumentos, es un banco. */
export interface Propio { nombre: string; instrumentos?: string[] }
export class SonidoMalo extends Error { pista?: string; constructor(mensaje: string, pista?: string) { super(mensaje); this.pista = pista; } }

/** Los bancos se guardan con los demás sonidos, con esta marca delante. */
const BANCO = "banco:";

export class SonidosPropios {
  private audio: Audio;
  private sueltos = new Set<string>();
  private bancos = new Map<string, string[]>();
  /** Se cumple cuando se han recuperado los de la última vez; falso si no se ha podido. */
  listos: Promise<boolean>;
  /** `traer` da los que ya había; si no se dice, los de esta página. */
  constructor(audio: Audio, traer = guardados) {
    this.audio = audio;
    this.listos = traer().then((l) => Promise.all(l.map(async ([n, d]) => {
      if (n.startsWith(BANCO)) this.abrirBanco(n.slice(BANCO.length), d);
      else { await audio.agregar(n, d); this.sueltos.add(n); }
    }))).then(() => true, () => false);
  }
  private abrirBanco(n: string, datos: ArrayBuffer): string[] {
    const instrumentos = this.audio.agregarBanco(n, datos);
    this.bancos.set(n, instrumentos);
    return instrumentos;
  }

  lista(): Propio[] {
    return [...[...this.bancos].sort().map(([nombre, instrumentos]) => ({ nombre, instrumentos })), ...[...this.sueltos].sort().map((nombre) => ({ nombre }))];
  }

  /** Añade varios. Cuenta cómo se usa cada uno, o qué le pasa al que no vale, y sigue con los demás. */
  async agregar(archivos: Iterable<File>, decir: (s: string) => void, fallar: (e: SonidoMalo) => void): Promise<void> {
    const formados = new Set<string>();
    for (const f of archivos) {
      try {
        const mal = problema(f);
        if (mal) throw new SonidoMalo(`${f.name} ${mal}`);
        const n = nombreDe(f.name), datos = await f.arrayBuffer(), esBanco = esSf2(datos);
        if (esBanco) {
          let suyos: string[];
          try { suyos = this.abrirBanco(n, datos); } catch (e) { throw new SonidoMalo(`No se puede usar ${f.name}: ${(e as Error).message}`); }
          decir(`Banco nuevo, con ${suyos.length} instrumentos. Por ejemplo: nota(Do4, sinte: "${suyos[0]}")`);
        } else {
          // decodeAudioData se queda con los datos que recibe, así que se le da una copia.
          try { await this.audio.agregar(n, datos.slice(0)); } catch { throw new SonidoMalo(`No se puede leer ${f.name}`, "Usa un archivo de audio, como WAV, MP3 u OGG, o un SoundFont .sf2"); }
          this.sueltos.add(n);
          const forma = notaEnNombre(n)?.[0];
          if (!forma) decir(`Sonido nuevo: tocar("${n}")`);
          else if (!formados.has(forma)) { formados.add(forma); decir(`Instrumento nuevo: nota(Do4, sinte: "${forma}")`); }
        }
        try { await guardar((esBanco ? BANCO : "") + n, datos); } catch { throw new SonidoMalo(`«${n}» funciona, pero no se ha podido guardar para la próxima vez`); }
      } catch (e) { if (e instanceof SonidoMalo) fallar(e); else throw e; }
    }
  }
  async quitar({ nombre, instrumentos }: Propio): Promise<void> {
    if (instrumentos) { this.audio.quitarBanco(nombre); this.bancos.delete(nombre); } else { this.audio.quitar(nombre); this.sueltos.delete(nombre); }
    await borrar((instrumentos ? BANCO : "") + nombre).catch(() => {});
  }
  async oir({ nombre }: Propio, instrumento?: string): Promise<void> {
    const { audio } = this;
    await audio.ctx.resume();
    if (instrumento) audio.nota(audio.ahora(), 60, 1, { sinte: `${nombre}:${instrumento}`, volumen: 0.8, efectos: [], ataque: null, caida: null, sosten: null, relajacion: null, corte: null, resonancia: 0, lado: 0, vibrato: 0, barrido: 0 });
    else audio.golpe(audio.ahora(), nombre, { volumen: 1, velocidad: 1, estirar: 1, desde: 0, hasta: 1, lado: 0, corte: null, resonancia: 0, efectos: [] });
  }
}
