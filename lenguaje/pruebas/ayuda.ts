import { matematicas, tiempo } from "../src/biblioteca/comun.ts";
import { crearMidi } from "../src/biblioteca/midi.ts";
import { crearMusica, MotorMusical, MUESTRAS, type Ajuste, type Efecto, type Sonado, type Timbre } from "../src/biblioteca/musica.ts";
import { crearOsc } from "../src/biblioteca/osc.ts";
import { crearServidor } from "../src/biblioteca/http.ts";
import { usuarios } from "../src/biblioteca/usuarios.ts";
import { correrPruebas, crearPruebas, type Prueba } from "../src/biblioteca/pruebas.ts";
import { datos } from "../src/biblioteca/servidor.ts";
import { cargar, ejecutarModulos, localizar, type Biblioteca } from "../src/ejecucion/ejecutor.ts";
import { Hilo } from "../src/ejecucion/hilos.ts";
import { crearRuntime } from "../src/ejecucion/runtime.ts";
import { compilar, type Programa } from "../src/nucleo/compilador.ts";
import { ErroresCompilacion } from "../src/nucleo/errores.ts";
import { formatear } from "../src/nucleo/formateador.ts";

/** Para los programas que usan música sin escucharla. */
const mudo = new MotorMusical({ ahora: () => 0, nota() {}, golpe() {}, duracion: () => 1, muestras: () => MUESTRAS }, { alFallar() {} });
let pruebas: Prueba[] = [];
const base: Record<string, Biblioteca> = { "ñ/motor": crearMusica(() => mudo), "ñ/motor_midi": crearMidi(() => mudo, { salidas: () => [], entradas: () => [], enviar() {}, alRecibir() {} }), "ñ/motor_osc": crearOsc(() => mudo), "ñ/pruebas": crearPruebas((p) => pruebas.push(p)), "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/datos": datos, "ñ/motor_usuarios": usuarios, "ñ/servidor": crearServidor(() => ({ carpeta: ".", fallar() {} })) };

export function preparar(fuente: string, libs = base, otros: Record<string, string> = {}, vigilar = false): Programa {
  const archivos: Record<string, string> = { principal: fuente, ...otros };
  const p = compilar("principal", {
    leer: (id) => archivos[id], resolver: (_, r) => r,
    firmas: Object.fromEntries(Object.entries(libs).map(([n, b]) => [n, b.firmas])),
  }, { vigilar, origen: vigilar });
  // De paso, todo programa correcto de las pruebas comprueba el formateador: no pierde nada y repetirlo no cambia nada.
  const limpio = formatear(fuente);
  if (formatear(limpio) !== limpio) throw new Error(`Dar formato dos veces no da lo mismo:\n${limpio}\n---\n${formatear(limpio)}`);
  return p;
}

/** Ejecuta un programa y devuelve lo que muestra; si falla, añade `! línea: mensaje`. */
export async function correr(fuente: string, otros?: Record<string, string>, vigilar?: boolean): Promise<string[]> {
  const p = preparar(fuente, base, otros, vigilar), sale: string[] = [];
  const anotar = (e: unknown) => { const l = localizar(e, p); sale.push(`! ${l.linea}: ${l.mensaje}`); };
  const $ = crearRuntime({ escribir: (l) => sale.push(l), fallar: anotar }), externos: Record<string, unknown> = { js: globalThis };
  for (const x of p.externos) if (x !== "js") externos[x] = await import(x.slice(3));
  try { await new Hilo(ejecutarModulos($, cargar(p), base, externos)).iniciar().fin; } catch (e) { anotar(e); }
  return sale;
}

/** Pasa las pruebas de un programa: `✓ nombre` o `✗ nombre | línea: motivo`. */
export async function probar(fuente: string, otros?: Record<string, string>): Promise<string[]> {
  const suyas: Prueba[] = pruebas = [], p = preparar(fuente, base, otros), sale: string[] = [];
  const $ = crearRuntime({ escribir: (l) => sale.push(l), fallar: (e) => sale.push(String(e)) });
  await new Hilo(ejecutarModulos($, cargar(p), base, { js: globalThis })).iniciar().fin;
  await correrPruebas(suyas, "principal", (n, e) => { const l = e === undefined ? undefined : localizar(e, p); sale.push(l ? `✗ ${n} | ${l.linea}: ${l.mensaje}` : `✓ ${n}`); });
  return sale;
}

export function errores(fuente: string, otros?: Record<string, string>): string[] {
  try { preparar(fuente, base, otros); return []; } catch (e) {
    if (!(e instanceof ErroresCompilacion)) throw e;
    return e.errores.map((x) => `${x.posicion.linea}: ${x.message}${x.pista ? ` | ${x.pista}` : ""}`);
  }
}

/** Escenario con un reloj manual: avanza la música sin esperar de verdad. */
export function escenario() {
  let t = 0;
  const sonidos: string[] = [], fallos: string[] = [], anotar = (c: number, s: string) => sonidos.push(`${+(c - 0.1).toFixed(3)} ${s}`);
  const timbres: Timbre[] = [], cambios: string[] = [], efectos: Efecto[][] = [], sonados: Sonado[] = [];
  const anotarCambio = (quien: unknown, c: number, a: object, s: number) => { cambios.push(`${+(c - 0.1).toFixed(3)} ${quien} ${JSON.stringify(a).replaceAll('"', "")}${s ? ` en ${+s.toFixed(3)}` : ""}`); };
  const cambiable = (quien: unknown) => ({ soltar: () => { cambios.push(`${+(t - 0.1).toFixed(3)} suelta ${quien}`); }, cambiar: (c: number, a: Ajuste, s: number) => anotarCambio(quien, c, a, s) });
  const con = (es: Efecto[]) => es.map((x) => ` +${x.nombre}`).join("");
  const duraciones: Record<string, number> = { ...Object.fromEntries(MUESTRAS.map((m) => [m, 0.5])), loop: 4 };
  const motor = new MotorMusical({
    ahora: () => t, nota: (c, tono, _d, timbre) => { timbres.push(timbre); efectos.push(timbre.efectos); anotar(c, tono + con(timbre.efectos)); return cambiable(tono); },
    golpe: (c, m, g) => { anotar(c, m + (g.velocidad === 1 ? "" : ` x${+g.velocidad.toFixed(3)}`) + (g.estirar === 1 ? "" : ` estirada ${+g.estirar.toFixed(3)}`) + (g.desde > 0 || g.hasta < 1 ? ` ${+g.desde.toFixed(3)}-${+g.hasta.toFixed(3)}` : "") + con(g.efectos)); return cambiable(m); },
    cambiarEfecto: (_, { cuando, efecto: { nombre, propio, ...e }, segundos }) => anotarCambio(nombre, cuando, e, segundos),
    duracion: (m) => duraciones[m], muestras: () => Object.keys(duraciones),
  }, { anticipo: 0.1, alSonar: (s) => sonados.push(s), alFallar: (b, e, sigue) => fallos.push(`${b}: ${localizar(e, { modulos: [] } as never).mensaje}${sigue ? " (sigue)" : ""}`) });
  const enviados: string[] = [];
  let recibir: (datos: number[], entrada: string, cuando?: number) => void = () => {};
  const midi = crearMidi(() => motor, {
    salidas: () => ["Sinte"], entradas: () => ["Teclado"], alRecibir: (f) => { recibir = f; },
    enviar: (c, d, salida) => enviados.push(`${+(c - 0.1).toFixed(3)} ${d.join(" ")}${salida ? ` ${salida}` : ""}`),
  });
  const libs = { ...base, "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": midi, "ñ/motor_osc": crearOsc(() => motor) };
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
