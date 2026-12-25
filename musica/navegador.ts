import type { PrepararPagina } from "@enie/lenguaje/paquete.ts";
import { crearMidi } from "./biblioteca/midi.ts";
import { crearMusica, MotorMusical } from "./biblioteca/musica.ts";
import { Audio } from "./sonido/audio.ts";
import { PuertoWeb } from "./sonido/midi.ts";
import { arrancarReloj } from "./sonido/reloj.ts";

/** Lo que necesita una página para sonar. Solo se incluye en las que usan música. */
export const preparar: PrepararPagina = async (fallar, usadas) => {
  const audio = new Audio(new AudioContext({ latencyHint: "interactive" })), puerto = new PuertoWeb(audio.ctx), motor = new MotorMusical(audio, { puerto, alFallar: (_, e) => fallar(e) });
  // Los navegadores no dejan sonar a una página hasta que alguien la toca. Mientras, el reloj de la música está parado.
  const despertar = () => { if (audio.ctx.state === "suspended") void audio.ctx.resume(); };
  for (const s of ["pointerdown", "keydown"]) addEventListener(s, despertar, true);
  arrancarReloj(() => motor.tic());
  if (usadas.includes("ñ/motor_midi")) try { await puerto.preparar(); } catch (e) { fallar(new Error(`No se puede usar MIDI: ${(e as Error).message}`)); }
  return { bibliotecas: { "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": crearMidi(() => motor, puerto) }, ejecutar: (programa) => motor.evaluar(programa), datos: () => motor.datosDeAhora() };
};
