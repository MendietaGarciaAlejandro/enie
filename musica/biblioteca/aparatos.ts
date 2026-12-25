import { ErrorEjecucion } from "@enie/lenguaje/ejecucion/errores.ts";
import type { MotorMusical } from "./musica.ts";

/** Lo que hace falta para tocar en otro aparato o en otro programa, por MIDI. */

/** Los aparatos MIDI del equipo. */
export interface PuertoMidi {
  salidas(): string[];
  entradas(): string[];
  /** Pide permiso, si hace falta. Hasta entonces no hay salidas. */
  preparar?(): Promise<void>;
  /** `cuando`, en segundos del reloj de la música. Sin `salida`, la primera que haya. */
  enviar(cuando: number, datos: number[], salida: string | null): void;
  /** `cuando`, en segundos del reloj de la música; si no se sabe, ahora. */
  alRecibir(f: (datos: ArrayLike<number>, entrada: string, cuando?: number) => void): void;
}

/** Qué nota es cada percusión en casi todos los aparatos, que suelen tocarlas en el canal 10. */
export const NOTA_DE_GOLPE: Record<string, number> = {
  bombo: 36, bombo_grave: 36, aro: 37, caja: 38, palmas: 39, charles: 42, tom: 45, charles_abierto: 46, platillo: 49, cencerro: 56, conga: 63, maraca: 70, claves: 75,
};

const de0a127 = (x: number) => Math.round(x * 127);

/** Manda unas notas. Sin duración, y si las toca una tecla, acaban al soltarla. */
export function mandarNotas(m: MotorMusical, puerto: PuertoMidi, tonos: number[], cuando: number, segs: number, volumen: number, canal: number, salida: string | null, sinFin = false): void {
  if (!(segs > 0 && volumen > 0)) return;
  for (const t of tonos.map(Math.round)) {
    if (!(t >= 0 && t <= 127)) throw new ErrorEjecucion("Esa nota no se puede tocar por MIDI: van de la 0 a la 127");
    puerto.enviar(cuando, [0x8f + canal, t, Math.max(1, Math.min(127, de0a127(volumen)))], salida);
    const apagar = (c: number) => puerto.enviar(c, [0x7f + canal, t, 0], salida);
    // Acaba un poco antes, para que la siguiente igual vuelva a empezar.
    if (sinFin && m.conTecla) m.alSoltar(() => apagar(Math.max(cuando, m.salida.ahora())));
    else apagar(cuando + Math.max(segs * 0.95, segs - 0.02));
  }
}
