import { ErrorEjecucion } from "./errores.ts";

export type Gen = Generator<unknown, unknown, unknown>;

/** Algo por lo que un hilo puede esperar. Cada biblioteca define las suyas (un pulso, un tiempo…). */
export interface Espera {
  suscribir(hilo: Hilo, seguir: (valor?: unknown) => void, fallar: (error: unknown) => void): void;
}
export const esEspera = (v: unknown): v is Espera => typeof (v as Espera | null)?.suscribir === "function";

/** De qué parte del código sale lo siguiente que suene. Quien hace el sonido lo recoge. */
export const origen: { tramo?: [number, number]; marcas?: [string, number, number][] } = {};

const LIMITE_MS = 2000;
let inicioTramo = 0, cuenta = 0;

/** Se llama en cada vuelta de los bucles vigilados. */
export function pulso(): void {
  if ((++cuenta & 255) === 0 && performance.now() - inicioTramo > LIMITE_MS) {
    throw new ErrorEjecucion("Este bucle lleva demasiado tiempo sin pausa y bloquearía el programa");
  }
}

/** Ejecuta algo fuera de un hilo con el mismo límite de tiempo. */
export function vigilado<T>(f: () => T): T {
  const previo = inicioTramo;
  inicioTramo = performance.now();
  try { return f(); } finally { inicioTramo = previo; }
}

/** Números al azar que se repiten si se parte de la misma semilla. */
export class Azar {
  readonly semilla: string;
  private estado: number;
  private ramas = 0;
  constructor(semilla: string, estado = semilla) {
    this.semilla = semilla;
    let h = 2166136261;
    for (let i = 0; i < estado.length; i++) h = Math.imul(h ^ estado.charCodeAt(i), 16777619);
    this.estado = h >>> 0;
  }
  /** Entre 0 y 1, sin incluir el 1 (mulberry32). */
  siguiente(): number {
    this.estado = (this.estado + 0x6d2b79f5) | 0;
    let t = Math.imul(this.estado ^ (this.estado >>> 15), 1 | this.estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Para un hilo nuevo: así no depende de en qué orden avancen los dos. */
  rama(): Azar { return new Azar(this.semilla, `${this.semilla}/${++this.ramas}`); }
}
export const AZAR = Symbol("azar");
/** El azar del hilo actual; si no tiene semilla, uno distinto cada vez. */
export const alAzar = (): number => (Hilo.actual?.datos[AZAR] as Azar | undefined)?.siguiente() ?? Math.random();
export const sembrar = (semilla: number): void => { Hilo.actual!.datos[AZAR] = new Azar(String(semilla)); };

/** Un hilo de Ñ: una función que puede pausarse y seguir después. Nunca corren dos a la vez. */
export class Hilo {
  static actual: Hilo | undefined;
  /** Se llama cada vez que un hilo ha hecho algo: puede haber cambiado cualquier variable. */
  static alAvanzar: (() => void) | undefined;
  /** Datos de las bibliotecas. Un hilo hereda los de quien lo lanzó. */
  datos: Record<symbol, unknown>;
  cancelado = false;
  terminado = false;
  readonly fin: Promise<unknown>;
  private gen: Gen;
  private activo = false;
  private resolver!: (v: unknown) => void;
  private rechazar!: (e: unknown) => void;

  constructor(gen: Gen, datos: Record<symbol, unknown> = Hilo.actual?.datos ?? {}) {
    this.gen = gen;
    this.datos = { ...datos };
    const azar = datos[AZAR] as Azar | undefined;
    if (azar) this.datos[AZAR] = azar.rama();
    this.fin = new Promise((a, b) => { this.resolver = a; this.rechazar = b; });
  }

  iniciar(): this { this.avanzar("next"); return this; }

  cancelar(): void {
    if (this.cancelado || this.terminado) return;
    this.cancelado = true;
    if (!this.activo) this.cerrar();
  }
  private cerrar() {
    this.terminado = true;
    try { this.gen.return(undefined); } catch { /* ya no importa */ }
    this.resolver(null);
  }

  private avanzar(modo: "next" | "throw", valor?: unknown) {
    if (this.terminado) return;
    const previo = Hilo.actual, tramo = inicioTramo;
    Hilo.actual = this;
    this.activo = true;
    inicioTramo = performance.now();
    let r: IteratorResult<unknown>;
    try { r = this.gen[modo](valor); } catch (e) {
      this.terminado = true;
      this.rechazar(e);
      return;
    } finally {
      Hilo.actual = previo;
      this.activo = false;
      inicioTramo = tramo;
      Hilo.alAvanzar?.();
    }
    if (r.done) { this.terminado = true; this.resolver(r.value ?? null); return; }
    if (this.cancelado) { this.cerrar(); return; }
    let usado = false;
    const una = (modo: "next" | "throw") => (v?: unknown) => { if (!usado) { usado = true; this.avanzar(modo, v); } };
    if (esEspera(r.value)) r.value.suscribir(this, una("next"), una("throw"));
    else Promise.resolve(r.value).then(una("next"), una("throw"));
  }
}
