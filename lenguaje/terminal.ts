import { dirname } from "node:path";
import { matematicas, tiempo } from "./biblioteca/comun.ts";
import { crearMidi, type PuertoMidi } from "./biblioteca/midi.ts";
import { crearMusica, MotorMusical, MUESTRAS, NOTAS, type Efecto } from "./biblioteca/musica.ts";
import { crearOsc } from "./biblioteca/osc.ts";
import { crearPruebas, type Prueba } from "./biblioteca/pruebas.ts";
import { enie } from "./biblioteca/enie.ts";
import { crearServidor, type EntornoServidor } from "./biblioteca/http.ts";
import { red } from "./biblioteca/red.ts";
import { crearWeb } from "./biblioteca/web.ts";
import { archivos, datos } from "./biblioteca/servidor.ts";
import { usuarios } from "./biblioteca/usuarios.ts";
import { ejecutarModulos, type Biblioteca, type CuerpoModulo } from "./ejecucion/ejecutor.ts";
import { traducir } from "./ejecucion/errores.ts";
import { Hilo } from "./ejecucion/hilos.ts";
import { crearRuntime } from "./ejecucion/runtime.ts";

/** Todo lo que necesita un programa de Ñ para funcionar en Node. También va dentro de los programas compilados. */

const ahora = () => performance.now() / 1000;
const inicio = ahora();
const nombreNota = new Map(Object.entries(NOTAS).sort(([a], [b]) => b.length - a.length).map(([n, v]) => [v, n]));
const linea = (cuando: number, s: string) => console.log(`♪ ${Math.max(0, cuando - inicio).toFixed(2).padStart(6)} s  ${s}`);

const con = (todos: Efecto[]) => { const efectos = todos.filter((e) => e.nombre !== "canal"); return efectos.length ? `  + ${efectos.map((e) => e.nombre).join(" + ")}` : ""; };

let alFallar = (e: unknown, bucle?: string) => { console.error(`Error${bucle ? ` en «${bucle}»` : ""}: ${traducir(e).mensaje}`); process.exitCode = 1; };
let motor: MotorMusical | undefined;

/** La terminal no tiene sonido: escribe cada nota en su momento. */
function obtenerMotor(): MotorMusical {
  return motor ??= new MotorMusical({
    ahora,
    nota: (c, tono, dur, { sinte, efectos }) => linea(c, `${nombreNota.get(tono) ?? tono} (${dur.toFixed(2)} s, ${sinte})${con(efectos)}`),
    golpe: (c, muestra, g) => linea(c, muestra + con(g.efectos)),
    // Aquí no hay sonidos propios que medir: se acepta cualquiera, como si durase un segundo.
    duracion: () => 1,
    muestras: () => MUESTRAS,
    tieneInstrumento: () => true,
  }, { alFallar: (bucle, e) => alFallar(e, bucle) });
}

/** Tampoco tiene MIDI: escribe cada nota que mandaría. */
const puerto: PuertoMidi = {
  salidas: () => [], entradas: () => [], alRecibir() {},
  enviar(c, [estado, tono], salida) { if ((estado & 0xf0) === 0x90) linea(c, `${nombreNota.get(tono) ?? tono} (MIDI, canal ${(estado & 0x0f) + 1}${salida ? `, ${salida}` : ""})`); },
};

/** Las pruebas del último programa. Al ejecutarlo sin más, se quedan aquí sin pasar. */
export const pruebas: Prueba[] = [];

/** Un programa compilado cuenta las rutas desde su propia carpeta; la orden «enie» pone aquí la del programa. */
export const servidor: EntornoServidor = { carpeta: dirname(process.argv[1] ?? "."), fallar: (e) => alFallar(e) };

export const BIBLIOTECAS: Record<string, Biblioteca> = {
  "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/archivos": archivos, "ñ/datos": datos, "ñ/motor": crearMusica(obtenerMotor), "ñ/motor_midi": crearMidi(obtenerMotor, puerto), "ñ/motor_osc": crearOsc(obtenerMotor),
  "ñ/red": red, "ñ/servidor": crearServidor(() => servidor), "ñ/motor_usuarios": usuarios,
  "ñ/enie": enie,
  "ñ/web": crearWeb({ fallar: (e) => alFallar(e) }),
  "ñ/pruebas": crearPruebas((p) => pruebas.push(p)),
};

export async function iniciar(modulos: [string, CuerpoModulo][], externos: Record<string, unknown>, conMusica: boolean, fallar?: typeof alFallar, alAcabar?: () => Promise<void>): Promise<void> {
  if (fallar) alFallar = fallar;
  const $ = crearRuntime({ escribir: (l) => console.log(l), fallar: (e) => alFallar(e) });
  const gen = ejecutarModulos($, modulos, BIBLIOTECAS, { ...externos, js: globalThis });
  try {
    if (!conMusica) { await new Hilo(gen).iniciar().fin; await alAcabar?.(); return; }
    const m = obtenerMotor();
    const fin = m.evaluar(gen);
    const reloj = setInterval(() => m.tic(), 20);
    try {
      await fin;
      if (alAcabar) { await alAcabar(); m.parar(); }
      while (m.sonando) await new Promise((r) => setTimeout(r, 50));
    } finally { clearInterval(reloj); }
  } catch (e) { alFallar(e); }
}
