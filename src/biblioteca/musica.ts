import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import { Hilo, type Espera, type Gen } from "../ejecucion/hilos.ts";
import { llamar } from "../ejecucion/runtime.ts";
import { sinTildes } from "../nucleo/lexico.ts";

/** `mezcla` y `cantidad` van de 0 a 1; `segundos` es el tiempo del eco o del trémolo. */
export interface Efecto { nombre: string; mezcla: number; cantidad: number; segundos: number }
/** Cómo suena una muestra: `desde` y `hasta` (de 0 a 1) eligen un trozo; con velocidad negativa va al revés. */
export interface Golpe { volumen: number; velocidad: number; desde: number; hasta: number; efectos: Efecto[] }
/** Quien hace sonar la música: el navegador, la terminal o una prueba. Los tiempos van en segundos. */
export interface Salida {
  ahora(): number;
  nota(cuando: number, tono: number, duracion: number, volumen: number, sinte: string, efectos: Efecto[]): void;
  golpe(cuando: number, muestra: string, golpe: Golpe): void;
  /** Lo que dura una muestra, o `undefined` si no existe. */
  duracion(muestra: string): number | undefined;
  muestras(): string[];
}
export interface OpcionesMotor {
  /** Cuánto antes se programa cada sonido, para que el ritmo no dependa de lo ocupado que esté el programa. */
  anticipo?: number;
  alFallar(bucle: string, error: unknown, sigueAnterior: boolean): void;
}

interface Version { bloque: unknown; efectos: Efecto[] }
interface Bucle { nombre: string; actual?: Version; previo?: Version; siguiente?: Version; version: unknown; termina: boolean; vuelta: number; hilo?: Hilo }
interface Pendiente { pulso: number; hilo: Hilo; seguir: () => void }
/** Desde `pulso`, que suena en `seg`, el tempo es `bpm`. */
interface Tramo { pulso: number; seg: number; bpm: number }

const PULSO = Symbol("pulso"), VERSION = Symbol("version"), VUELTA = Symbol("vuelta"), EFECTOS = Symbol("efectos");
const COMPAS = 4;

/**
 * Reloj musical. Cada hilo lleva su propia posición en pulsos, que solo avanza con `esperar`:
 * por eso los bucles no se desajustan, aunque el programa se retrase un poco.
 */
export class MotorMusical {
  salida: Salida;
  bucles = new Map<string, Bucle>();
  private anticipo: number;
  private alFallar: OpcionesMotor["alFallar"];
  private tramos: Tramo[] = [{ pulso: 0, seg: 0, bpm: 120 }];
  private cola: Pendiente[] = [];
  private principal?: Hilo;

  constructor(salida: Salida, { anticipo = 0.15, alFallar }: OpcionesMotor) {
    this.salida = salida;
    this.anticipo = anticipo;
    this.alFallar = alFallar;
  }

  get sonando(): boolean { return this.cola.length > 0 || this.bucles.size > 0; }
  segundos(pulso: number): number {
    const t = this.tramos.findLast((t) => t.pulso <= pulso) ?? this.tramos[0];
    return t.seg + ((pulso - t.pulso) * 60) / t.bpm;
  }
  pulsoEn(seg: number): number {
    const t = this.tramos.findLast((t) => t.seg <= seg) ?? this.tramos[0];
    return t.pulso + ((seg - t.seg) * t.bpm) / 60;
  }
  tempoEn(pulso: number): number { return (this.tramos.findLast((t) => t.pulso <= pulso) ?? this.tramos[0]).bpm; }
  private nuevoTramo(pulso: number, seg: number, bpm: number) {
    this.tramos = [...this.tramos.filter((t) => t.pulso < pulso).slice(-8), { pulso, seg, bpm }];
  }

  /** Pone en marcha un programa. Si ya hay música, entra al empezar el siguiente compás. */
  evaluar(gen: Gen): Promise<unknown> {
    this.principal?.cancelar();
    let inicio = 0;
    const pronto = this.salida.ahora() + this.anticipo;
    if (this.sonando) inicio = Math.ceil(this.pulsoEn(pronto) / COMPAS - 1e-6) * COMPAS;
    else this.tramos = [{ pulso: 0, seg: pronto, bpm: 120 }];
    const version = {};
    const hilo = this.principal = new Hilo(gen, { [PULSO]: inicio, [VERSION]: version });
    hilo.iniciar();
    return hilo.fin.then((v) => {
      // Los bucles que ya no están en el programa acaban su vuelta y se van.
      if (this.principal === hilo && !hilo.cancelado) for (const b of this.bucles.values()) if (b.version !== version) b.termina = true;
      return v;
    });
  }

  /** Reanuda los hilos a los que les toca. Hay que llamarlo a menudo. */
  tic(): void {
    const ahora = this.salida.ahora();
    const primero = this.cola[0];
    // Tras una parada larga (el equipo suspendido), sigue desde aquí sin soltar todo de golpe.
    if (primero && this.segundos(primero.pulso) < ahora - 0.5) this.nuevoTramo(primero.pulso, ahora + this.anticipo, this.tempoEn(primero.pulso));
    while (this.cola.length && this.segundos(this.cola[0].pulso) <= ahora + this.anticipo) {
      const p = this.cola.shift()!;
      if (!p.hilo.cancelado) p.seguir();
    }
  }

  parar(): void {
    this.principal?.cancelar();
    for (const b of this.bucles.values()) b.hilo?.cancelar();
    this.bucles.clear();
    this.cola = [];
  }

  /** Posición en pulsos del hilo que se está ejecutando. */
  pulso(hilo = Hilo.actual): number {
    const p = hilo?.datos[PULSO];
    return typeof p === "number" ? p : Math.max(0, this.pulsoEn(this.salida.ahora() + this.anticipo));
  }
  esperar(pulsos: number): Espera {
    if (!(pulsos >= 0.01)) throw new ErrorEjecucion("Hay que esperar al menos 0.01 pulsos");
    return this.hasta(this.pulso() + pulsos);
  }
  private hasta(pulso: number): Espera {
    return {
      suscribir: (hilo, seguir) => {
        hilo.datos[PULSO] = pulso;
        let i = this.cola.length;
        while (i > 0 && this.cola[i - 1].pulso > pulso) i--;
        this.cola.splice(i, 0, { pulso, hilo, seguir });
      },
    };
  }
  tempo(bpm: number): void {
    if (!(bpm >= 20 && bpm <= 999)) throw new ErrorEjecucion("El tempo tiene que estar entre 20 y 999");
    const p = this.pulso();
    if (this.tempoEn(p) !== bpm || this.tramos.at(-1)!.pulso > p) this.nuevoTramo(p, this.segundos(p), bpm);
  }

  /** Efectos activos en el hilo actual, del bloque de fuera al de dentro. */
  get efectos(): Efecto[] { return (Hilo.actual?.datos[EFECTOS] as Efecto[] | undefined) ?? []; }
  *conEfecto(efecto: Efecto, bloque: unknown): Gen {
    const { datos } = Hilo.actual!, antes = this.efectos;
    datos[EFECTOS] = [...antes, efecto];
    try { return yield* llamar(bloque); } finally { datos[EFECTOS] = antes; }
  }

  enVivo(nombre: string, bloque: unknown): void {
    const siguiente = { bloque, efectos: this.efectos };
    const version = Hilo.actual?.datos[VERSION];
    const b = this.bucles.get(nombre);
    if (b) { Object.assign(b, { siguiente, version, termina: false }); return; }
    const nuevo: Bucle = { nombre, siguiente, version, termina: false, vuelta: 0 };
    this.bucles.set(nombre, nuevo);
    const hilo = nuevo.hilo = new Hilo(this.girar(nuevo), { [PULSO]: this.pulso(), [VERSION]: version });
    hilo.iniciar();
    const fuera = () => { if (this.bucles.get(nombre) === nuevo) this.bucles.delete(nombre); };
    hilo.fin.then(fuera, (e) => { fuera(); this.alFallar(nombre, e, false); });
  }
  detener(nombre: string): void { const b = this.bucles.get(nombre); if (b) b.termina = true; }
  get vuelta(): number { return (Hilo.actual?.datos[VUELTA] as number | undefined) ?? 0; }

  private *girar(b: Bucle): Gen {
    while (!b.termina) {
      if (b.siguiente) { b.previo = b.actual; b.actual = b.siguiente; b.siguiente = undefined; }
      const antes = this.pulso();
      Object.assign(Hilo.actual!.datos, { [VUELTA]: b.vuelta++, [EFECTOS]: b.actual!.efectos });
      try {
        yield* llamar(b.actual!.bloque);
        if (this.pulso() === antes) throw new ErrorEjecucion(`«${b.nombre}» necesita al menos un esperar(…) para no repetirse sin parar`);
        b.previo = undefined;
      } catch (e) {
        if (!b.previo) throw e;
        // La versión nueva falla: vuelve la anterior en el siguiente compás.
        this.alFallar(b.nombre, e, true);
        b.actual = b.previo;
        b.previo = undefined;
        yield this.hasta((Math.floor(this.pulso() / COMPAS) + 1) * COMPAS);
      }
    }
    return null;
  }
}

// ── Notas, escalas y acordes ───────────────────────────────────

const GRADOS: [string, number][] = [["Do", 0], ["Re", 2], ["Mi", 4], ["Fa", 5], ["Sol", 7], ["La", 9], ["Si", 11]];
/** Do4 es 60, como en MIDI. «s» es sostenido y «b» bemol: Fa3s, Si4b. */
export const NOTAS: Record<string, number> = {};
for (let octava = 0; octava <= 8; octava++) {
  for (const [n, g] of GRADOS) {
    const v = (octava + 1) * 12 + g;
    Object.assign(NOTAS, { [`${n}${octava}`]: v, [`${n}${octava}s`]: v + 1, [`${n}${octava}b`]: v - 1 });
  }
}
export const MUESTRAS = ["bombo", "caja", "charles", "charles_abierto", "palmas", "tom", "aro", "cencerro", "platillo"];
export const SINTES = ["seno", "triangulo", "cuadrada", "sierra", "bajo", "campana"];
/** Cada efecto, con su mezcla habitual. */
export const EFECTOS_DISPONIBLES: Record<string, number> = { eco: 0.35, reverberacion: 0.35, paso_bajo: 1, paso_alto: 1, distorsion: 1, coro: 0.5, tremolo: 1 };
const ESCALAS: Record<string, number[]> = {
  mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10], pentatonica: [0, 2, 4, 7, 9], pentatonica_menor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10], dorica: [0, 2, 3, 5, 7, 9, 10], frigia: [0, 1, 3, 5, 7, 8, 10], flamenca: [0, 1, 4, 5, 7, 8, 10], cromatica: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};
const ACORDES: Record<string, number[]> = {
  mayor: [0, 4, 7], menor: [0, 3, 7], disminuido: [0, 3, 6], aumentado: [0, 4, 8], septima: [0, 4, 7, 10], mayor7: [0, 4, 7, 11], menor7: [0, 3, 7, 10], sus4: [0, 5, 7],
};
function uno<T>(tabla: Record<string, T>, n: string, que: string): T {
  n = sinTildes(n);
  if (!Object.hasOwn(tabla, n)) throw new ErrorEjecucion(`No existe ${que} «${n}». Hay: ${Object.keys(tabla).join(", ")}`);
  return tabla[n];
}

export function crearMusica(motor: () => MotorMusical): Biblioteca {
  const tabla = (l: string[]) => Object.fromEntries(l.map((x) => [x, true]));
  const sintes = tabla(SINTES);
  const entre = (n: number, a: number, b: number, que: string) => { if (!(n >= a && n <= b)) throw new ErrorEjecucion(`${que} tiene que estar entre ${a} y ${b}`); };
  /** Segundos que dura la muestra; falla si no existe. */
  const medir = (m: MotorMusical, muestra: string): number => {
    const d = m.salida.duracion(muestra);
    if (d === undefined) throw new ErrorEjecucion(`No existe el sonido «${muestra}». Hay: ${m.salida.muestras().join(", ")}`);
    return d;
  };
  return {
    firmas: `
${Object.keys(NOTAS).map((n) => `constante ${n}: Numero`).join("\n")}
${MUESTRAS.map((n) => `constante ${n}: Texto`).join("\n")}
función tempo(pulsos_por_minuto: Numero)
suspende función esperar(pulsos: Numero)
/* El tono es una nota (Do4), una lista de notas que suenan a la vez o nulo (silencio). */
función nota(tono: Cualquiera, duracion: Numero = 1, volumen: Numero = 0.7, sinte: Texto = "triangulo")
/* Con «pulsos», la muestra se ajusta para durar justo eso. */
función tocar(muestra: Texto, volumen: Numero = 1, velocidad: Numero = 1, desde: Numero = 0, hasta: Numero = 1, pulsos: Numero? = nulo)
función pulsos_de(muestra: Texto): Numero
suspende función con_efecto(efecto: Texto, cantidad: Numero = 0.5, mezcla: Numero? = nulo, pulsos: Numero = 0.75, bloque: () => Nada)
función en_vivo(nombre: Texto, bloque: () => Nada)
función detener(nombre: Texto)
función vuelta(): Numero
función pulso(): Numero
función elegir<T>(lista: Lista<T>): T
función acorde(raiz: Numero, tipo: Texto = "mayor"): Lista<Numero>
función escala(raiz: Numero, tipo: Texto = "mayor", octavas: Numero = 1): Lista<Numero>
`,
    crear: () => {
      const m = motor();
      return {
        ...NOTAS,
        ...Object.fromEntries(MUESTRAS.map((x) => [x, x])),
        tempo: (bpm: number) => { m.tempo(bpm); return null; },
        esperar: (p: number) => m.esperar(p),
        nota(tono: unknown, duracion = 1, volumen = 0.7, sinte = "triangulo") {
          sinte = sinTildes(sinte);
          uno(sintes, sinte, "el sintetizador");
          const p = m.pulso(), cuando = m.segundos(p), segs = m.segundos(p + duracion) - cuando;
          for (const t of Array.isArray(tono) ? tono : tono == null ? [] : [tono]) {
            if (typeof t !== "number" || !(t >= 0 && t <= 127)) throw new ErrorEjecucion("El tono tiene que ser una nota, como Do4");
            if (segs > 0 && volumen > 0) m.salida.nota(cuando, t, segs, volumen, sinte, m.efectos);
          }
          return null;
        },
        tocar(muestra: string, volumen = 1, velocidad = 1, desde = 0, hasta = 1, pulsos: number | null = null) {
          muestra = sinTildes(muestra);
          const dura = medir(m, muestra), p = m.pulso(), cuando = m.segundos(p);
          if (!(desde >= 0 && desde < hasta && hasta <= 1)) throw new ErrorEjecucion("«desde» y «hasta» van de 0 a 1, y «desde» tiene que ser menor");
          if (pulsos !== null) {
            if (!(pulsos > 0)) throw new ErrorEjecucion("Los pulsos tienen que ser más de 0");
            velocidad = (Math.sign(velocidad) * dura * (hasta - desde)) / (m.segundos(p + pulsos) - cuando);
          }
          entre(Math.abs(velocidad), 0.02, 50, "La velocidad (sin contar el signo)");
          if (volumen > 0) m.salida.golpe(cuando, muestra, { volumen, velocidad, desde, hasta, efectos: m.efectos });
          return null;
        },
        pulsos_de: (muestra: string) => (medir(m, sinTildes(muestra)) * m.tempoEn(m.pulso())) / 60,
        con_efecto(nombre: string, cantidad = 0.5, mezcla: number | null = null, pulsos = 0.75, bloque: unknown) {
          nombre = sinTildes(nombre);
          const habitual = uno(EFECTOS_DISPONIBLES, nombre, "el efecto");
          mezcla ??= habitual;
          entre(cantidad, 0, 1, "La cantidad");
          entre(mezcla, 0, 1, "La mezcla");
          entre(pulsos, 0.01, 64, "Los pulsos del efecto");
          return m.conEfecto({ nombre, mezcla, cantidad, segundos: (pulsos * 60) / m.tempoEn(m.pulso()) }, bloque);
        },
        en_vivo: (nombre: string, bloque: unknown) => { m.enVivo(nombre, bloque); return null; },
        detener: (nombre: string) => { m.detener(nombre); return null; },
        vuelta: () => m.vuelta,
        pulso: () => m.pulso(),
        elegir(l: unknown[]) { if (!l.length) throw new ErrorEjecucion("No se puede elegir de una lista vacía"); return l[Math.floor(Math.random() * l.length)]; },
        acorde: (raiz: number, tipo = "mayor") => uno(ACORDES, tipo, "el acorde").map((x) => raiz + x),
        escala: (raiz: number, tipo = "mayor", octavas = 1) => {
          const e = uno(ESCALAS, tipo, "la escala");
          return [...Array.from({ length: octavas }, (_, o) => e.map((x) => raiz + 12 * o + x)).flat(), raiz + 12 * octavas];
        },
      };
    },
  };
}
