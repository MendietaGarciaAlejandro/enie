import { Audio } from "../web/audio.ts";
import { PuertoWeb } from "../web/midi.ts";
import { arrancarReloj } from "../web/reloj.ts";
import { crearMidi } from "./biblioteca/midi.ts";
import { crearMusica, MotorMusical } from "./biblioteca/musica.ts";
import type { Biblioteca } from "./ejecucion/ejecutor.ts";
import type { Gen } from "./ejecucion/hilos.ts";

/** Lo que necesita una página para sonar. Solo se incluye en las que usan música. */
export interface Musica {
  bibliotecas: Record<string, Biblioteca>;
  ejecutar(gen: Gen): Promise<unknown>;
  /** En qué punto de la música está lo que haga alguien ahora mismo. */
  datos(): Record<symbol, unknown>;
}

export async function prepararMusica(fallar: (e: unknown) => void, conMidi: boolean): Promise<Musica> {
  const audio = new Audio(new AudioContext({ latencyHint: "interactive" })), motor = new MotorMusical(audio, { alFallar: (_, e) => fallar(e) }), puerto = new PuertoWeb(audio.ctx);
  // Los navegadores no dejan sonar a una página hasta que alguien la toca. Mientras, el reloj de la música está parado.
  const despertar = () => { if (audio.ctx.state === "suspended") void audio.ctx.resume(); };
  for (const s of ["pointerdown", "keydown"]) addEventListener(s, despertar, true);
  arrancarReloj(() => motor.tic());
  if (conMidi) try { await puerto.preparar(); } catch (e) { fallar(new Error(`No se puede usar MIDI: ${(e as Error).message}`)); }
  return { bibliotecas: { "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": crearMidi(() => motor, puerto) }, ejecutar: (gen) => motor.evaluar(gen), datos: () => motor.datosDeAhora() };
}
