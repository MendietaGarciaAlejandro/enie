import type { Biblioteca } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "@enie/lenguaje/ejecucion/errores.ts";
import { origen } from "@enie/lenguaje/ejecucion/hilos.ts";
import type { MotorMusical } from "./musica.ts";

/** Los aparatos MIDI del equipo. */
export interface PuertoMidi {
  salidas(): string[];
  entradas(): string[];
  /** `cuando`, en segundos del reloj de la música. Sin `salida`, la primera que haya. */
  enviar(cuando: number, datos: number[], salida: string | null): void;
  /** `cuando`, en segundos del reloj de la música; si no se sabe, ahora. */
  alRecibir(f: (datos: ArrayLike<number>, entrada: string, cuando?: number) => void): void;
}

const entre = (n: number, a: number, b: number, que: string) => { if (!(n >= a && n <= b)) throw new ErrorEjecucion(`${que} tiene que estar entre ${a} y ${b}`); };
const entero = (n: number, a: number, b: number, que: string) => { if (!Number.isInteger(n)) throw new ErrorEjecucion(`${que} tiene que ser un número entero`); entre(n, a, b, que); };
/** Escucha un reloj MIDI, que da 24 avisos por pulso, y calcula a qué tempo va y por dónde. */
class RelojExterno {
  private n = 0;
  /** Si se ha oído el «empieza», se sabe cuál es el primer pulso del compás. */
  private conPrincipio = false;
  private avisos: [n: number, t: number][] = [];
  empieza(): void { this.n = 0; this.avisos = []; this.conPrincipio = true; }
  aviso(t: number, ajustar: (pulso: number, seg: number, bpm: number, vuelta: number) => void): void {
    const { avisos } = this, antes = avisos.at(-1);
    // Tras un silencio largo, lo anterior ya no sirve.
    if (antes && (t - antes[1] > 0.5 || t < antes[1])) avisos.length = 0;
    avisos.push([this.n++, t]);
    if (avisos.length > 48) avisos.shift();
    if (avisos.length < 24 || this.n % 6) return;
    // La recta que mejor pasa por todos: así no importa que cada aviso llegue un poco antes o después.
    const k = avisos.length, mn = avisos.reduce((s, a) => s + a[0], 0) / k, mt = avisos.reduce((s, a) => s + a[1], 0) / k;
    const paso = avisos.reduce((s, a) => s + (a[0] - mn) * (a[1] - mt), 0) / avisos.reduce((s, a) => s + (a[0] - mn) ** 2, 0);
    if (paso > 0) ajustar(mn / 24, mt, 60 / (24 * paso), this.conPrincipio ? 4 : 1);
  }
}

const de0a127 = (x: number) => Math.round(x * 127);

/** La parte de ñ/midi que habla con los aparatos; el resto está escrito en Ñ, en midi-enie.ts. */
export function crearMidi(motor: () => MotorMusical, puerto: PuertoMidi): Biblioteca {
  /** Dónde está cada mando, de 0 a 1, y qué hay que hacer al soltar cada tecla. */
  const mandos = new Map<number, number>(), pulsadas = new Map<string, () => void>(), conPedal = new Set<string>();
  let pedal = false;
  const reloj = new RelojExterno();
  const soltar = (clave: string) => { pulsadas.get(clave)?.(); pulsadas.delete(clave); conPedal.delete(clave); };
  puerto.alRecibir((datos, entrada, cuando) => {
    if (datos[0] >= 0xf8) {
      const { externo } = motor();
      if (!externo || (externo.entrada !== null && !entrada.toLowerCase().includes(externo.entrada.toLowerCase()))) return;
      if (datos[0] === 0xfa) reloj.empieza();
      else if (datos[0] === 0xf8) reloj.aviso(cuando ?? motor().salida.ahora(), (...x) => motor().ajustar(...x));
      return;
    }
    const [estado, n, v] = [datos[0], datos[1], datos[2]], tipo = estado & 0xf0, canal = (estado & 0x0f) + 1, clave = `${entrada}/${canal}/${n}`;
    if (tipo === 0x90 && v > 0) {
      soltar(clave);
      const fines = motor().tecla(n, v / 127, canal, entrada);
      pulsadas.set(clave, () => { for (const f of fines) f(); });
    } else if (tipo === 0x90 || tipo === 0x80) { if (pedal) conPedal.add(clave); else soltar(clave); }
    else if (tipo === 0xb0) {
      mandos.set(n, v / 127);
      // El 64 es el pedal: mientras se pisa, lo que se suelta sigue sonando.
      if (n === 64) { pedal = v >= 64; if (!pedal) for (const c of [...conPedal]) soltar(c); }
    }
  });
  return {
    firmas: `
/* Los nombres de lo que hay conectado */
función salidas_midi(): Lista<Texto>
/* Los nombres de lo que hay conectado */
función entradas_midi(): Lista<Texto>
/* Manda una nota, o varias a la vez, a un aparato o a otro programa. Sin salida, a la primera que haya. */
función midi(tono: Cualquiera, duración: Número = 1, volumen: Número = 0.7, canal: Número = 1, salida: Texto? = nulo)
/* Mueve un mando de otro aparato; el valor va de 0 a 1. */
función mandar_control(control: Número, valor: Número, canal: Número = 1, salida: Texto? = nulo)
/* Manda un mensaje tal cual, como una lista de números de 0 a 255. */
función mandar_midi(datos: Lista<Número>, salida: Texto? = nulo)
/* El tempo lo marca otro programa o aparato con su reloj MIDI, y tempo() deja de contar. */
función seguir_reloj(entrada: Texto? = nulo)
/* Dónde está un mando de tu teclado, de 0 a 1. */
función control(control: Número, si_falta: Número = 0): Número
/* Se ejecuta con cada tecla que se pulsa: recibe su tono y su fuerza, de 0 a 1. Al soltarla, se apagan sus notas. */
función teclado(entrada: Texto? = nulo, canal: Número? = nulo, bloque: (Número, Número) => Nada)
`,
    crear: () => {
      const m = motor();
      return {
        salidas_midi: () => puerto.salidas(),
        entradas_midi: () => puerto.entradas(),
        midi(tono: unknown, duracion?: number, volumen = 0.7, canal = 1, salida: string | null = null) {
          entero(canal, 1, 16, "El canal");
          const tonos = (Array.isArray(tono) ? tono : tono == null ? [] : [tono]) as number[];
          for (const t of tonos) if (typeof t !== "number" || !(t >= 0 && t <= 127)) throw new ErrorEjecucion("El tono tiene que ser una nota, como Do4");
          const p = m.pulso(), cuando = m.segundos(p), segs = m.segundos(p + (duracion ?? 1)) - cuando;
          m.suena(cuando, segs, volumen, { tonos });
          if (!(segs > 0 && volumen > 0)) return null;
          for (const t of tonos.map(Math.round)) {
            puerto.enviar(cuando, [0x8f + canal, t, Math.max(1, Math.min(127, de0a127(volumen)))], salida);
            const apagar = (c: number) => puerto.enviar(c, [0x7f + canal, t, 0], salida);
            // Acaba un poco antes, para que la siguiente igual vuelva a empezar. Con una tecla, acaba al soltarla.
            if (duracion === undefined && m.conTecla) m.alSoltar(() => apagar(Math.max(cuando, m.salida.ahora())));
            else apagar(cuando + Math.max(segs * 0.95, segs - 0.02));
          }
          return null;
        },
        mandar_control(control: number, valor: number, canal = 1, salida: string | null = null) {
          entero(control, 0, 127, "El control");
          entre(valor, 0, 1, "El valor");
          entero(canal, 1, 16, "El canal");
          origen.tramo = undefined;
          puerto.enviar(m.segundos(m.pulso()), [0xaf + canal, control, de0a127(valor)], salida);
          return null;
        },
        mandar_midi(datos: number[], salida: string | null = null) {
          if (!datos.length) throw new ErrorEjecucion("El mensaje está vacío");
          for (const d of datos) entero(d, 0, 255, "Cada número de un mensaje MIDI");
          if (datos[0] < 128) throw new ErrorEjecucion("Un mensaje MIDI empieza por un número de 128 o más");
          puerto.enviar(m.segundos(m.pulso()), datos, salida);
          return null;
        },
        seguir_reloj(entrada: string | null = null) { m.seguirReloj(entrada); return null; },
        control(control: number, siFalta = 0) { entero(control, 0, 127, "El control"); return mandos.get(control) ?? siFalta; },
        teclado(entrada: string | null = null, canal: number | null = null, bloque: unknown) {
          if (canal !== null) entero(canal, 1, 16, "El canal");
          m.teclado(entrada, canal, bloque);
          return null;
        },
      };
    },
  };
}
