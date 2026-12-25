import type { Parte, PrepararTerminal } from "@enie/lenguaje/paquete.ts";
import type { PuertoMidi } from "./biblioteca/aparatos.ts";
import { crearMidi } from "./biblioteca/midi.ts";
import { crearMusica, MotorMusical, MUESTRAS, NOTAS, type Efecto } from "./biblioteca/musica.ts";
import { crearOsc } from "./biblioteca/osc.ts";

/** La música en la terminal, que no tiene sonido: escribe cada nota en su momento. */

const ahora = () => performance.now() / 1000;
const inicio = ahora();
const nombreNota = new Map(Object.entries(NOTAS).sort(([a], [b]) => b.length - a.length).map(([n, v]) => [v, n]));
const linea = (cuando: number, s: string) => console.log(`♪ ${Math.max(0, cuando - inicio).toFixed(2).padStart(6)} s  ${s}`);

const con = (todos: Efecto[]) => { const efectos = todos.filter((e) => e.nombre !== "canal"); return efectos.length ? `  + ${efectos.map((e) => e.nombre).join(" + ")}` : ""; };

/** Tampoco tiene MIDI: escribe cada nota que mandaría. */
const puerto: PuertoMidi = {
  salidas: () => [], entradas: () => [], alRecibir() {},
  enviar(c, [estado, tono], salida) { if ((estado & 0xf0) === 0x90) linea(c, `${nombreNota.get(tono) ?? tono} (MIDI, canal ${(estado & 0x0f) + 1}${salida ? `, ${salida}` : ""})`); },
};

export const preparar: PrepararTerminal = (fallar): Parte => {
  let motor: MotorMusical | undefined;
  const obtenerMotor = () => motor ??= new MotorMusical({
    ahora,
    nota: (c, tono, dur, { sinte, efectos }) => linea(c, `${nombreNota.get(tono) ?? tono} (${dur.toFixed(2)} s, ${sinte})${con(efectos)}`),
    golpe: (c, muestra, g) => linea(c, muestra + con(g.efectos)),
    // Aquí no hay sonidos propios que medir: se acepta cualquiera, como si durase un segundo.
    duracion: () => 1,
    muestras: () => MUESTRAS,
    tieneInstrumento: () => true,
  }, { puerto, alFallar: (bucle, e) => fallar(e, bucle) });
  return {
    bibliotecas: { "ñ/motor": crearMusica(obtenerMotor), "ñ/motor_midi": crearMidi(obtenerMotor, puerto), "ñ/motor_osc": crearOsc(obtenerMotor) },
    async ejecutar(programa, alAcabar) {
      const m = obtenerMotor(), fin = m.evaluar(programa), reloj = setInterval(() => m.tic(), 20);
      try {
        await fin;
        if (alAcabar) { await alAcabar(); m.parar(); }
        while (m.sonando) await new Promise((r) => setTimeout(r, 50));
      } finally { clearInterval(reloj); }
    },
  };
};
