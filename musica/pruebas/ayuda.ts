import type { Biblioteca } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { cargar, ejecutarModulos, localizar } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { crearRuntime } from "@enie/lenguaje/ejecucion/runtime.ts";
import { crearAyuda, type Ayuda } from "@enie/lenguaje/pruebas/ayuda.ts";
import type { PuertoMidi } from "../biblioteca/aparatos.ts";
import { crearMidi } from "../biblioteca/midi.ts";
import { crearMusica, MotorMusical, MUESTRAS, type Ajuste, type Efecto, type Sonado, type Timbre } from "../biblioteca/musica.ts";
import { crearOsc } from "../biblioteca/osc.ts";
import { ESCRITAS } from "../escritas.ts";
import { SE_ILUMINAN } from "../sonido/luces.ts";

/** Para los programas que usan música sin escucharla. */
const mudo = new MotorMusical({ ahora: () => 0, nota() {}, golpe() {}, duracion: () => 1, muestras: () => MUESTRAS }, { alFallar() {} });
const MUDAS: Record<string, Biblioteca> = { "ñ/motor": crearMusica(() => mudo), "ñ/motor_midi": crearMidi(() => mudo, { salidas: () => [], entradas: () => [], enviar() {}, alRecibir() {} }), "ñ/motor_osc": crearOsc(() => mudo) };

/** Con la música, y con más bibliotecas escritas en Ñ si se le dan. */
export const conMusica = (escritas: Record<string, string> = {}): Ayuda => crearAyuda(MUDAS, { ...ESCRITAS, ...escritas }, SE_ILUMINAN);
const suya = conMusica();
export const { correr, probar, errores } = suya;

/** Escenario con un reloj manual: avanza la música sin esperar de verdad. */
export function escenario({ base, preparar } = suya) {
  let t = 0;
  const sonidos: string[] = [], fallos: string[] = [], anotar = (c: number, s: string) => sonidos.push(`${+(c - 0.1).toFixed(3)} ${s}`);
  const timbres: Timbre[] = [], cambios: string[] = [], efectos: Efecto[][] = [], sonados: Sonado[] = [];
  const anotarCambio = (quien: unknown, c: number, a: object, s: number) => { cambios.push(`${+(c - 0.1).toFixed(3)} ${quien} ${JSON.stringify(a).replaceAll('"', "")}${s ? ` en ${+s.toFixed(3)}` : ""}`); };
  const cambiable = (quien: unknown) => ({ soltar: () => { cambios.push(`${+(t - 0.1).toFixed(3)} suelta ${quien}`); }, cambiar: (c: number, a: Ajuste, s: number) => anotarCambio(quien, c, a, s) });
  const con = (es: Efecto[]) => es.map((x) => ` +${x.nombre}`).join("");
  const duraciones: Record<string, number> = { ...Object.fromEntries(MUESTRAS.map((m) => [m, 0.5])), loop: 4 };
  const enviados: string[] = [];
  let recibir: (datos: number[], entrada: string, cuando?: number) => void = () => {};
  const puerto: PuertoMidi = {
    salidas: () => ["Sinte"], entradas: () => ["Teclado"], alRecibir: (f) => { recibir = f; },
    enviar: (c, d, salida) => enviados.push(`${+(c - 0.1).toFixed(3)} ${d.join(" ")}${salida ? ` ${salida}` : ""}`),
  };
  const motor = new MotorMusical({
    ahora: () => t, nota: (c, tono, _d, timbre) => { timbres.push(timbre); efectos.push(timbre.efectos); anotar(c, tono + con(timbre.efectos)); return cambiable(tono); },
    golpe: (c, m, g) => { anotar(c, m + (g.velocidad === 1 ? "" : ` x${+g.velocidad.toFixed(3)}`) + (g.estirar === 1 ? "" : ` estirada ${+g.estirar.toFixed(3)}`) + (g.desde > 0 || g.hasta < 1 ? ` ${+g.desde.toFixed(3)}-${+g.hasta.toFixed(3)}` : "") + con(g.efectos)); return cambiable(m); },
    cambiarEfecto: (_, { cuando, efecto: { nombre, propio, ...e }, segundos }) => anotarCambio(nombre, cuando, e, segundos),
    duracion: (m) => duraciones[m], muestras: () => Object.keys(duraciones),
  }, { anticipo: 0.1, puerto, alSonar: (s) => sonados.push(s), alFallar: (b, e, sigue) => fallos.push(`${b}: ${localizar(e, { modulos: [] } as never).mensaje}${sigue ? " (sigue)" : ""}`) });
  const libs = { ...base, "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": crearMidi(() => motor, puerto), "ñ/motor_osc": crearOsc(() => motor) };
  return {
    motor, sonidos, fallos, timbres, cambios, efectos, sonados, enviados,
    /** Un mensaje MIDI que llega de fuera. */
    recibir: (...datos: number[]) => recibir(datos, "Teclado"),
    recibirEn: (cuando: number, ...datos: number[]) => recibir(datos, "Teclado", cuando),
    evaluar(fuente: string) {
      const $ = crearRuntime({ escribir: () => {}, fallar: (e) => fallos.push(String(e)) });
      const entera = `usar "ñ/musica"\n${fuente}`;
      motor.evaluar(ejecutarModulos($, cargar(preparar(entera, libs, {}, true)), libs, { js: globalThis }), entera).catch((e) => fallos.push(e.message));
    },
    /** Avanza hasta el segundo indicado y devuelve lo que ha sonado. */
    async hasta(fin: number): Promise<string[]> {
      while (t < fin - 1e-9) { t = Math.min(fin, t + 0.02); motor.tic(); await null; await null; await null; }
      await new Promise((r) => setImmediate(r));
      return sonidos.splice(0);
    },
    saltar(s: number) { t += s; },
  };
}
