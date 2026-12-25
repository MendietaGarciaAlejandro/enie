import type { Biblioteca } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "@enie/lenguaje/ejecucion/errores.ts";
import { alAzar, AZAR, Azar, Hilo, origen, sembrar, type Espera, type Gen } from "@enie/lenguaje/ejecucion/hilos.ts";
import { llamar, recibe } from "@enie/lenguaje/ejecucion/runtime.ts";
import { sinTildes } from "@enie/lenguaje/nucleo/lexico.ts";
import { mandarNotas, NOTA_DE_GOLPE, type PuertoMidi } from "./aparatos.ts";

/** `mezcla`, `cantidad` y `resonancia` van de 0 a 1; `segundos` es el tiempo del eco o del trémolo; `corte`, en hercios. */
export interface Efecto {
  nombre: string; mezcla: number; cantidad: number; segundos: number; corte: number | null; resonancia: number | null;
  /** Solo están si se indican: si no, cada efecto tiene los suyos. El retardo, en segundos; la frecuencia, en hercios. */
  frecuencia?: number; retardo?: number; realimentacion?: number; ancho?: number; onda?: string;
  /** Solo en «canal», que es el volumen (en `cantidad`) y el lado de un bucle entero. */
  lado?: number;
  /** Si el programa puede cambiarlo mientras suena: no se comparte con otros iguales, y recuerda sus últimos cambios. */
  propio?: { id: number; cambios: CambioEfecto[] };
}
/** Desde `cuando`, el efecto tarda `segundos` en quedar como `efecto`. */
export interface CambioEfecto { cuando: number; segundos: number; efecto: Efecto }
/** Lo que se puede cambiar de una nota o de un golpe que ya suena. */
export interface Ajuste { tono?: number; velocidad?: number; volumen?: number; corte?: number; resonancia?: number; lado?: number }
export interface Cambiable { cambiar(cuando: number, ajuste: Ajuste, segundos: number): void; /** La apaga, como al levantar el dedo de una tecla. */ soltar?(): void }
/** Cómo suena una muestra: `desde` y `hasta` (de 0 a 1) eligen un trozo; con velocidad negativa va al revés. `estirar` la alarga sin cambiar su tono. */
export interface Golpe { volumen: number; velocidad: number; estirar: number; desde: number; hasta: number; lado: number; corte: number | null; resonancia: number; efectos: Efecto[] }
/**
 * Cómo suena una nota. Los tiempos van en segundos, y `null` es lo habitual de cada sintetizador.
 * `lado` va de -1 (izquierda) a 1 (derecha); `corte`, en hercios; `barrido`, las octavas
 * por encima del corte en que empieza el filtro antes de bajar a él; lo demás, de 0 a 1.
 */
export interface Timbre {
  sinte: string; volumen: number; efectos: Efecto[];
  ataque: number | null; caida: number | null; sosten: number | null; relajacion: number | null;
  corte: number | null; resonancia: number; lado: number; vibrato: number; barrido: number;
}
/** Quien hace sonar la música: el navegador, la terminal o una prueba. Los tiempos van en segundos. */
export interface Salida {
  ahora(): number;
  nota(cuando: number, tono: number, duracion: number, timbre: Timbre): Cambiable | void;
  golpe(cuando: number, muestra: string, golpe: Golpe): Cambiable | void;
  cambiarEfecto?(id: number, cambio: CambioEfecto): void;
  /** Calla en el momento, también lo que ya estaba programado. */
  callar?(): void;
  /** Segundos que tarda en salir por los altavoces. */
  retraso?(): number;
  /** Trae un sonido o un banco de una dirección. */
  cargar?(nombre: string, direccion: string): Promise<void>;
  /** Lo que dura una muestra, o `undefined` si no existe. */
  duracion(muestra: string): number | undefined;
  muestras(): string[];
  /** Los instrumentos que ha cargado el usuario, que se usan como un sintetizador más. */
  tieneInstrumento?(nombre: string): boolean;
  instrumentos?(): string[];
}
/** Algo que va a sonar, y de qué parte del código sale. */
export interface Sonado {
  cuando: number; duracion: number; volumen: number; tono?: number; muestra?: string;
  /** El `en_vivo` al que pertenece; vacío si está fuera de todos. */
  bucle: string;
  /** El programa que se ejecutó, y en él la llamada que suena y la que creó el bucle. */
  fuente?: string; tramo?: [number, number]; zona?: [number, number];
  /** Si sale de un texto con notación: el texto y qué parte de él suena. */
  marcas?: [texto: string, desde: number, hasta: number][];
}
type Lugar = Pick<Sonado, "bucle" | "fuente" | "zona">;
export interface OpcionesMotor {
  /** Se llama un poco antes de que suene cada cosa. */
  alSonar?(s: Sonado): void;
  /** Cuánto antes se programa cada sonido, para que el ritmo no dependa de lo ocupado que esté el programa. */
  anticipo?: number;
  /** Por dónde sale lo que va a otro aparato. */
  puerto?: PuertoMidi;
  alFallar(bucle: string, error: unknown, sigueAnterior: boolean): void;
}

interface Version { bloque: unknown; efectos: Efecto[]; semilla: string; lugar: Lugar }
interface Bucle { nombre: string; actual?: Version; previo?: Version; siguiente?: Version; version: unknown; termina: boolean; vuelta: number; hilo?: Hilo }
/** Lo que se ejecuta al pulsar las teclas de un teclado MIDI. */
interface Teclado { entrada: string | null; canal: number | null; bloque: unknown; version: unknown; datos: Record<symbol, unknown> }
/** Algo que escucha fuera, como un puerto de la red, y el bloque que se ejecuta con cada mensaje. */
interface Escucha { bloque: unknown; version: unknown; datos: Record<symbol, unknown>; cerrar(): void }
interface Pendiente { pulso: number; hilo: Hilo; seguir: () => void }
/** Desde `pulso`, que suena en `seg`, el tempo es `bpm`. */
interface Tramo { pulso: number; seg: number; bpm: number }

const PULSO = Symbol("pulso"), VERSION = Symbol("version"), VUELTA = Symbol("vuelta"), EFECTOS = Symbol("efectos");
const SEMILLA = Symbol("semilla"), CUENTAS = Symbol("cuentas"), RECIBIDOS = Symbol("recibidos"), SINCRONIZADO = Symbol("sincronizado"), LUGAR = Symbol("lugar"), SOLTAR = Symbol("soltar"), LIMITE = Symbol("límite"), AHORA_MISMO = Symbol("ahora mismo"), APARATO = Symbol("aparato");
/** Donde suena lo que toca un hilo, si no es aquí. */
interface Aparato { canal: number; salida: string | null }
interface Aviso { id: number; pulso: number; valor: unknown }
const COMPAS = 4, MAX_COMPAS = 16;

/**
 * Reloj musical. Cada hilo lleva su propia posición en pulsos, que solo avanza con `esperar`:
 * por eso los bucles no se desajustan, aunque el programa se retrase un poco.
 */
export class MotorMusical {
  salida: Salida;
  bucles = new Map<string, Bucle>();
  private teclados = new Map<string, Teclado>();
  private escuchas = new Map<string, Escucha>();
  /** Si el tempo lo marca otro programa: de qué entrada, y qué versión del programa lo pidió. */
  externo?: { entrada: string | null; version: unknown };
  private anticipo: number;
  private alFallar: OpcionesMotor["alFallar"];
  private alSonar: OpcionesMotor["alSonar"];
  private puerto: PuertoMidi | undefined;
  private preparado?: Promise<void>;
  private listo = false;
  private sinPermiso = "";
  private tramos: Tramo[] = [{ pulso: 0, seg: 0, bpm: 120 }];
  private cola: Pendiente[] = [];
  private principal?: Hilo;
  /** El último aviso de cada nombre, y los hilos que esperan el siguiente. */
  private avisos = new Map<string, Aviso>();
  /** Lo que hay que hacer cuando se oiga cierto momento. */
  private porOir: { seg: number; bloque: unknown; datos: Record<symbol, unknown> }[] = [];
  private version: unknown;
  /** Los pulsos de un compás, y qué versión del programa lo pidió. */
  compas = COMPAS;
  private compasDe: unknown;
  private esperando: { nombre: string; hilo: Hilo; seguir: (valor: unknown) => void }[] = [];
  private nAvisos = 0;
  /** El volumen y el lado de cada bucle, y qué versión del programa los pidió. */
  private canales = new Map<string, { efecto: Efecto; version: unknown }>();

  constructor(salida: Salida, { anticipo = 0.15, alFallar, alSonar, puerto }: OpcionesMotor) {
    this.puerto = puerto;
    this.salida = salida;
    this.anticipo = anticipo;
    this.alFallar = alFallar;
    this.alSonar = alSonar;
  }

  get sonando(): boolean { return this.cola.length > 0 || this.bucles.size > 0 || this.escuchas.size > 0; }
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
  evaluar(gen: Gen, fuente?: string): Promise<unknown> {
    this.principal?.cancelar();
    let inicio = 0;
    const pronto = this.salida.ahora() + this.anticipo;
    if (this.sonando) inicio = Math.ceil(this.pulsoEn(pronto) / this.compas - 1e-6) * this.compas;
    else { this.tramos = [{ pulso: 0, seg: pronto, bpm: 120 }]; this.compas = COMPAS; }
    const version = this.version = {};
    const hilo = this.principal = new Hilo(gen, { [PULSO]: inicio, [VERSION]: version, [AZAR]: new Azar("0"), [LUGAR]: { bucle: "", fuente } });
    hilo.iniciar();
    return hilo.fin.then((v) => {
      // Los bucles que ya no están en el programa acaban su vuelta y se van.
      if (this.principal === hilo && !hilo.cancelado) for (const b of this.bucles.values()) if (b.version !== version) this.terminar(b);
      if (this.principal === hilo && !hilo.cancelado) for (const [k, t] of this.teclados) if (t.version !== version) this.teclados.delete(k);
      if (this.principal === hilo && !hilo.cancelado) {
        for (const [k, e] of this.escuchas) if (e.version !== version) { e.cerrar(); this.escuchas.delete(k); }
        if (this.externo?.version !== version) this.externo = undefined;
        if (this.compasDe !== version) this.compas = COMPAS;
        // Un programa que ya no dice nada de un bucle lo deja como estaba al principio.
        for (const [n, c] of this.canales) if (c.version !== version) { this.canal(n, 1, 0); this.canales.delete(n); }
      }
      return v;
    });
  }

  /** Reanuda los hilos a los que les toca. Hay que llamarlo a menudo. */
  tic(): void {
    const ahora = this.salida.ahora();
    this.oir(ahora - (this.salida.retraso?.() ?? 0));
    const primero = this.cola[0];
    // Tras una parada larga (el equipo suspendido), sigue desde aquí sin soltar todo de golpe.
    if (primero && this.segundos(primero.pulso) < ahora - 0.5) this.nuevoTramo(primero.pulso, ahora + this.anticipo, this.tempoEn(primero.pulso));
    let parado = 0, pulso = -1;
    while (this.cola.length && this.segundos(this.cola[0].pulso) <= ahora + this.anticipo) {
      const p = this.cola.shift()!;
      if (!p.hilo.cancelado) p.seguir();
      parado = p.pulso > pulso ? 0 : parado + 1;
      pulso = p.pulso;
      if (parado > 10_000) {
        this.parar();
        this.alFallar("", new ErrorEjecucion("Hay bucles que se avisan entre sí sin parar: alguno necesita un esperar(…)"), false);
      }
    }
  }

  private oir(seg: number) {
    if (!this.porOir.length) return;
    const ya = this.porOir.filter((x) => x.seg <= seg);
    this.porOir = this.porOir.filter((x) => x.seg > seg);
    for (const { bloque, datos } of ya) new Hilo(llamar(bloque), datos).iniciar().fin.catch((e) => this.alFallar("", e, false));
  }
  /** El programa va un poco por delante de lo que se oye: esto espera a que se oiga el pulso actual. */
  alOirse(bloque: unknown): void {
    this.porOir.push({ seg: this.segundos(this.pulso()), bloque, datos: { ...Hilo.actual?.datos, [PULSO]: this.pulso() } });
  }
  /** Lo que haga alguien ahora, como pulsar un botón, suena ya, sin esperar al pulso. */
  datosDeAhora(): Record<symbol, unknown> {
    // Puede ser antes del pulso 0: la música empieza con un margen, y el primer clic no tiene que esperarlo.
    return { [PULSO]: this.pulsoEn(this.salida.ahora() + 0.005), [VERSION]: this.version, [LUGAR]: { bucle: "" }, [AHORA_MISMO]: true };
  }
  /** Para los bucles y calla, pero el programa sigue. */
  callar(): void {
    for (const b of this.bucles.values()) b.hilo?.cancelar();
    this.bucles.clear();
    this.porOir = [];
    this.salida.callar?.();
  }

  parar(): void {
    this.principal?.cancelar();
    for (const b of this.bucles.values()) b.hilo?.cancelar();
    this.bucles.clear();
    this.porOir = [];
    this.teclados.clear();
    this.canales.clear();
    for (const e of this.escuchas.values()) e.cerrar();
    this.escuchas.clear();
    this.externo = undefined;
    this.cola = [];
    this.esperando = [];
    this.avisos.clear();
    // La próxima vez se vuelve a pedir.
    if (this.sinPermiso) { this.sinPermiso = ""; this.preparado = undefined; }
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
  private hasta(pulso: number): Espera & { pulso: number } {
    return { pulso, suscribir: (hilo, seguir) => this.encolar(pulso, hilo, seguir) };
  }
  /** Hasta qué pulso puede sonar lo que toque este hilo. */
  get limite(): number { return (Hilo.actual?.datos[LIMITE] as number | undefined) ?? Infinity; }
  /** Ejecuta un bloque y, si a los `pulsos` no ha acabado, lo deja ahí y sigue. */
  *durante(pulsos: number, bloque: unknown): Gen {
    const { datos } = Hilo.actual!, antes = datos[LIMITE], fin = Math.min(this.limite, this.pulso() + pulsos), gen = llamar(bloque);
    datos[LIMITE] = fin;
    try {
      let r = gen.next();
      while (!r.done) {
        // Lo que espere más allá del final ya no llega a pasar.
        if ((r.value as { pulso?: number }).pulso! >= fin - 1e-6) { gen.return(undefined); yield this.hasta(fin); return null; }
        let x: unknown;
        try { x = yield r.value; } catch (e) { r = gen.throw(e); continue; }
        r = gen.next(x);
      }
      return null;
    } finally {
      gen.return(undefined);
      datos[LIMITE] = antes;
    }
  }
  private encolar(pulso: number, hilo: Hilo, seguir: () => void) {
    hilo.datos[PULSO] = pulso;
    let i = this.cola.length;
    while (i > 0 && this.cola[i - 1].pulso > pulso) i--;
    this.cola.splice(i, 0, { pulso, hilo, seguir });
  }

  /** Despierta, en este mismo pulso, a quien espere este aviso. */
  avisar(nombre: string, valor: unknown): void {
    const a = { id: ++this.nAvisos, pulso: this.pulso(), valor };
    this.avisos.set(nombre, a);
    // Un hilo que empieza más adelante, como un bucle nuevo, no atiende avisos de antes.
    const listos = this.esperando.filter((e) => e.nombre === nombre && a.pulso >= this.pulso(e.hilo) - 1e-6);
    this.esperando = this.esperando.filter((e) => !listos.includes(e));
    for (const e of listos) if (!e.hilo.cancelado) this.entregar(nombre, a, e.hilo, e.seguir);
  }
  private entregar(nombre: string, a: Aviso, hilo: Hilo, seguir: (valor: unknown) => void) {
    (hilo.datos[RECIBIDOS] as Map<string, number>).set(nombre, a.id);
    this.encolar(a.pulso, hilo, () => seguir(a.valor));
  }
  esperarA(nombre: string): Espera {
    return {
      suscribir: (hilo, seguir) => {
        const recibidos = (hilo.datos[RECIBIDOS] ??= new Map()) as Map<string, number>, a = this.avisos.get(nombre);
        hilo.datos[SINCRONIZADO] = true;
        // Si el aviso se dio en este mismo pulso, también vale: da igual qué bucle vaya antes.
        if (a && Math.abs(a.pulso - this.pulso(hilo)) < 1e-6 && recibidos.get(nombre) !== a.id) { this.entregar(nombre, a, hilo, seguir); return; }
        // Un bucle que ya se iba no puede quedarse esperando un aviso que quizá no llegue.
        if ([...this.bucles.values()].some((b) => b.hilo === hilo && b.termina)) { hilo.cancelar(); return; }
        this.esperando.push({ nombre, hilo, seguir });
      },
    };
  }
  private terminar(b: Bucle) {
    b.termina = true;
    if (this.espera(b)) b.hilo!.cancelar();
  }
  private espera(b: Bucle): boolean { return this.esperando.some((e) => e.hilo === b.hilo); }
  contador(nombre: string): number {
    const { datos } = Hilo.actual!, cuentas = (datos[CUENTAS] ??= new Map()) as Map<string, number>, n = cuentas.get(nombre) ?? 0;
    cuentas.set(nombre, n + 1);
    return n;
  }
  pulsosPorCompas(n: number): void {
    if (!Number.isInteger(n) || n < 1 || n > MAX_COMPAS) throw new ErrorEjecucion(`Un compás tiene entre 1 y ${MAX_COMPAS} pulsos enteros`);
    this.compas = n;
    this.compasDe = Hilo.actual?.datos[VERSION];
  }
  tempo(bpm: number): void {
    if (!(bpm >= 20 && bpm <= 999)) throw new ErrorEjecucion("El tempo tiene que estar entre 20 y 999");
    // Si el tempo lo marca otro, el del programa no cuenta.
    if (this.externo) return;
    const p = this.pulso();
    if (this.tempoEn(p) !== bpm || this.tramos.at(-1)!.pulso > p) this.nuevoTramo(p, this.segundos(p), bpm);
  }

  private get lugar(): Lugar { return (Hilo.actual?.datos[LUGAR] as Lugar | undefined) ?? { bucle: "" }; }
  /** Avisa de lo que va a sonar, una vez por cada tono. */
  suena(cuando: number, duracion: number, volumen: number, que: { tonos?: number[]; muestra?: string }): void {
    const { tramo, marcas } = origen, comun = { cuando, duracion, volumen, ...this.lugar, tramo, marcas };
    origen.tramo = origen.marcas = undefined;
    if (!this.alSonar || !(volumen > 0)) return;
    for (const tono of que.tonos ?? []) this.alSonar({ ...comun, tono });
    if (que.muestra !== undefined) this.alSonar({ ...comun, muestra: que.muestra });
  }

  teclado(entrada: string | null, canal: number | null, bloque: unknown): void {
    const datos = Hilo.actual!.datos;
    this.teclados.set(`${entrada}/${canal}`, { entrada, canal, bloque, version: datos[VERSION], datos: { ...datos } });
  }
  /** Se ha pulsado una tecla: suena ya, sin esperar al pulso. Devuelve lo que hay que hacer al soltarla. */
  tecla(tono: number, fuerza: number, canal: number, entrada: string): (() => void)[] {
    const fines: (() => void)[] = [];
    for (const t of this.teclados.values()) {
      if ((t.canal !== null && t.canal !== canal) || (t.entrada !== null && !entrada.toLowerCase().includes(t.entrada.toLowerCase()))) continue;
      const hilo = new Hilo(llamar(t.bloque, tono, fuerza), { ...t.datos, [PULSO]: Math.max(0, this.pulsoEn(this.salida.ahora() + 0.005)), [SOLTAR]: fines });
      hilo.iniciar().fin.catch((e) => this.alFallar("teclado", e, false));
    }
    return fines;
  }
  /** Abre algo que escucha fuera. Si ya estaba abierto, solo cambia lo que se hace con cada mensaje. */
  escuchar(clave: string, bloque: unknown, abrir: (lanzar: (...valores: unknown[]) => void, fallar: (e: unknown) => void) => () => void): void {
    const datos = Hilo.actual!.datos, antes = this.escuchas.get(clave), nuevo = { bloque, version: datos[VERSION], datos: { ...datos } };
    if (antes) { Object.assign(antes, nuevo); return; }
    const e: Escucha = { ...nuevo, cerrar() {} };
    this.escuchas.set(clave, e);
    e.cerrar = abrir((...valores) => {
      const hilo = new Hilo(llamar(e.bloque, ...valores), { ...e.datos, [PULSO]: Math.max(0, this.pulsoEn(this.salida.ahora() + 0.005)) });
      hilo.iniciar().fin.catch((x) => this.alFallar(clave, x, false));
    }, (x) => { e.cerrar(); this.escuchas.delete(clave); this.alFallar(clave, x, false); });
  }
  seguirReloj(entrada: string | null): void { this.externo = { entrada, version: Hilo.actual!.datos[VERSION] }; }
  /**
   * El reloj de fuera está en el pulso `pulso` en el segundo `seg`, a `bpm`. Se le alcanza corriendo o frenando
   * un poco, sin saltos. `vuelta` es cada cuánto da igual un pulso que otro: un compás, o un pulso si no se sabe cuál es el primero.
   */
  ajustar(pulso: number, seg: number, bpm: number, vuelta: number): void {
    const cuando = this.salida.ahora() + this.anticipo, p = this.pulsoEn(cuando), fuera = pulso + ((cuando - seg) * bpm) / 60;
    const falta = fuera - p - vuelta * Math.round((fuera - p) / vuelta);
    this.nuevoTramo(p, cuando, Math.max(20, Math.min(999, bpm * (1 + Math.max(-0.25, Math.min(0.25, falta))))));
  }

  /** Si el hilo actual responde a una tecla, que seguirá sonando hasta que se suelte. */
  get conTecla(): boolean { return !!Hilo.actual?.datos[SOLTAR]; }
  alSoltar(f: () => void): void { (Hilo.actual?.datos[SOLTAR] as (() => void)[] | undefined)?.push(f); }

  /** Efectos activos en el hilo actual, del bloque de fuera al de dentro. */
  get efectos(): Efecto[] { return (Hilo.actual?.datos[EFECTOS] as Efecto[] | undefined) ?? []; }
  *conEfecto(efecto: Efecto, bloque: unknown, control?: unknown): Gen {
    const { datos } = Hilo.actual!, antes = this.efectos;
    datos[EFECTOS] = [...antes, efecto];
    try { return yield* llamar(bloque, control); } finally { datos[EFECTOS] = antes; }
  }

  /** Lo que suene en el bloque se toca en otro aparato o programa, y no aquí. */
  *conMidi(canal: number, salida: string | null, bloque: unknown): Gen {
    const { datos } = Hilo.actual!, antes = datos[APARATO];
    datos[APARATO] = { canal, salida } satisfies Aparato;
    try { return yield* llamar(bloque); } finally { datos[APARATO] = antes; }
  }
  /** Manda fuera unas notas, si es donde tienen que sonar. Si no, da falso. */
  fuera(tonos: () => number[], cuando: number, segs: number, volumen: number, sinFin = false): boolean {
    const a = Hilo.actual?.datos[APARATO] as Aparato | undefined, { puerto } = this;
    if (!a) return false;
    const suyas = tonos();
    if (!puerto) return true;
    // Hasta que haya permiso no hay a dónde mandar, y la música no espera.
    if (!this.listo && puerto.preparar) {
      if (this.sinPermiso) throw new ErrorEjecucion(`No se puede usar MIDI: ${this.sinPermiso}`);
      this.preparado ??= puerto.preparar().then(() => { this.listo = true; }, (e: Error) => { this.sinPermiso = e.message; });
      return true;
    }
    // El volumen de la pista también cuenta, aunque el sonido no pase por aquí.
    mandarNotas(this, puerto, suyas, cuando, segs, volumen * (this.canales.get(this.lugar.bucle)?.efecto.cantidad ?? 1), a.canal, a.salida, sinFin);
    return true;
  }

  /** El volumen y el lado de todo lo que suena en un bucle. Se oye al momento, sin esperar a su vuelta. */
  canal(nombre: string, volumen: number, lado: number): void {
    const version = Hilo.actual?.datos[VERSION] ?? this.version, hay = this.canales.get(nombre);
    if (!hay) {
      const efecto: Efecto = { nombre: "canal", mezcla: 1, cantidad: volumen, segundos: 0, corte: null, resonancia: null, lado, propio: { id: ++nEfectos, cambios: [] } };
      this.canales.set(nombre, { efecto, version });
      // Si el bucle ya estaba en marcha, entra en su siguiente vuelta.
      const b = this.bucles.get(nombre);
      for (const v of [b?.siguiente, b?.actual]) if (v) v.efectos = [efecto, ...v.efectos];
      return;
    }
    hay.version = version;
    const { efecto } = hay, { cambios, id } = efecto.propio!;
    if (efecto.cantidad === volumen && efecto.lado === lado) return;
    Object.assign(efecto, { cantidad: volumen, lado });
    // Un poco de tiempo, para que no haga «clic».
    const cambio: CambioEfecto = { cuando: this.salida.ahora(), segundos: 0.03, efecto: { ...efecto, propio: undefined } };
    cambios.push(cambio);
    if (cambios.length > 8) cambios.shift();
    this.salida.cambiarEfecto?.(id, cambio);
  }
  enVivo(nombre: string, bloque: unknown): void {
    // Cada bucle tiene su azar, que depende de la semilla del programa y de su nombre.
    const base = (Hilo.actual?.datos[AZAR] as Azar | undefined)?.semilla ?? "0";
    const suyo = this.canales.get(nombre)?.efecto;
    const siguiente = { bloque, efectos: suyo ? [suyo, ...this.efectos] : this.efectos, semilla: `${base}:${nombre}`, lugar: { bucle: nombre, fuente: this.lugar.fuente, zona: origen.tramo } };
    origen.tramo = undefined;
    const version = Hilo.actual?.datos[VERSION];
    const b = this.bucles.get(nombre);
    // Si está esperando un aviso, quizá el cambio sea justo ese: empieza de nuevo en vez de seguir esperando.
    const atascado = b && this.espera(b);
    if (atascado) b.hilo!.cancelar();
    else if (b) { Object.assign(b, { siguiente, version, termina: false }); return; }
    const nuevo: Bucle = { nombre, siguiente, version, termina: false, vuelta: b?.vuelta ?? 0 };
    this.bucles.set(nombre, nuevo);
    // Una nota que toca alguien suena ya, pero un bucle necesita su margen, o el primer golpe llegaría tarde.
    const empieza = Hilo.actual?.datos[AHORA_MISMO] ? Math.max(this.pulso(), this.pulsoEn(this.salida.ahora() + this.anticipo)) : this.pulso();
    const hilo = nuevo.hilo = new Hilo(this.girar(nuevo), { [PULSO]: empieza, [VERSION]: version });
    hilo.iniciar();
    const fuera = () => { if (this.bucles.get(nombre) === nuevo) this.bucles.delete(nombre); };
    hilo.fin.then(fuera, (e) => { fuera(); this.alFallar(nombre, e, false); });
  }
  detener(nombre: string): void { const b = this.bucles.get(nombre); if (b) this.terminar(b); }
  get vuelta(): number { return (Hilo.actual?.datos[VUELTA] as number | undefined) ?? 0; }

  private *girar(b: Bucle): Gen {
    while (!b.termina) {
      const { datos } = Hilo.actual!;
      if (b.siguiente) { b.previo = b.actual; b.actual = b.siguiente; b.siguiente = undefined; }
      if (datos[SEMILLA] !== b.actual!.semilla) { datos[SEMILLA] = b.actual!.semilla; datos[AZAR] = new Azar(b.actual!.semilla); }
      const antes = this.pulso();
      Object.assign(datos, { [VERSION]: b.version, [VUELTA]: b.vuelta++, [EFECTOS]: b.actual!.efectos, [LUGAR]: b.actual!.lugar, [SINCRONIZADO]: false });
      this.avisar(b.nombre, null);
      try {
        yield* llamar(b.actual!.bloque);
        if (this.pulso() === antes && !datos[SINCRONIZADO]) throw new ErrorEjecucion(`«${b.nombre}» necesita al menos un esperar(…) para no repetirse sin parar`);
        b.previo = undefined;
      } catch (e) {
        if (!b.previo) throw e;
        // La versión nueva falla: vuelve la anterior en el siguiente compás.
        this.alFallar(b.nombre, e, true);
        b.actual = b.previo;
        b.previo = undefined;
        yield this.hasta((Math.floor(this.pulso() / this.compas) + 1) * this.compas);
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
export const MUESTRAS = ["bombo", "caja", "charles", "charles_abierto", "palmas", "tom", "aro", "cencerro", "platillo", "bombo_grave", "conga", "claves", "maraca", "bateria_120"];
export const SINTES = [
  "seno", "triangulo", "cuadrada", "sierra", "pulso", "chip", "supersierra", "bajo", "sub", "acido", "organo", "metales", "cuerdas", "colchon",
  "flauta", "voz", "piano", "electrico", "marimba", "campana", "guitarra", "ruido",
];
/** Cada efecto, con su mezcla habitual. */
export const EFECTOS_DISPONIBLES: Record<string, number> = { eco: 0.35, reverberacion: 0.35, paso_bajo: 1, paso_alto: 1, distorsion: 1, coro: 0.5, tremolo: 1, paso_banda: 1, bits: 1, anillo: 0.5, flanger: 0.5, fase: 0.5, puerta: 1, vaiven: 1, ping: 0.35, wah: 1, vocal: 1, compresor: 1 };
export const ESCALAS: Record<string, number[]> = {
  mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10], pentatonica: [0, 2, 4, 7, 9], pentatonica_menor: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10], dorica: [0, 2, 3, 5, 7, 9, 10], frigia: [0, 1, 3, 5, 7, 8, 10], flamenca: [0, 1, 4, 5, 7, 8, 10], cromatica: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  lidia: [0, 2, 4, 6, 7, 9, 11], mixolidia: [0, 2, 4, 5, 7, 9, 10], locria: [0, 1, 3, 5, 6, 8, 10], menor_armonica: [0, 2, 3, 5, 7, 8, 11], menor_melodica: [0, 2, 3, 5, 7, 9, 11],
  tonos_enteros: [0, 2, 4, 6, 8, 10], disminuida: [0, 2, 3, 5, 6, 8, 9, 11], hungara: [0, 2, 3, 6, 7, 8, 11], japonesa: [0, 1, 5, 7, 8],
};
export const ACORDES: Record<string, number[]> = {
  mayor: [0, 4, 7], menor: [0, 3, 7], disminuido: [0, 3, 6], aumentado: [0, 4, 8], septima: [0, 4, 7, 10], mayor7: [0, 4, 7, 11], menor7: [0, 3, 7, 10], sus4: [0, 5, 7],
  sus2: [0, 2, 7], quinta: [0, 7], mayor6: [0, 4, 7, 9], menor6: [0, 3, 7, 9], novena: [0, 4, 7, 10, 14], mayor9: [0, 4, 7, 11, 14], menor9: [0, 3, 7, 10, 14],
  anadida9: [0, 4, 7, 14], semidisminuido: [0, 3, 6, 10], disminuido7: [0, 3, 6, 9], menor_mayor7: [0, 3, 7, 11],
};
function sinNota(muestra: string): never { throw new ErrorEjecucion(`«${muestra}» no tiene una nota MIDI`); }
function uno<T>(tabla: Record<string, T>, n: string, que: string): T {
  n = sinTildes(n);
  if (!Object.hasOwn(tabla, n)) throw new ErrorEjecucion(`No existe ${que} «${n}». Hay: ${Object.keys(tabla).join(", ")}`);
  return tabla[n];
}

type N = number | null;
const FILTROS = ["paso_bajo", "paso_alto", "paso_banda"];
/** Los ajustes que no son de todos: entre qué valores van y qué efectos los entienden. */
const AJUSTES_PROPIOS = {
  corte: { que: "El corte", de: 20, a: 20000, efectos: [...FILTROS, "eco", "ping", "reverberacion", "distorsion", "wah"] },
  resonancia: { que: "La resonancia", de: 0, a: 1, efectos: [...FILTROS, "wah"] },
  frecuencia: { que: "La frecuencia", de: 0.1, a: 20000, efectos: ["anillo"] },
  retardo: { que: "El retardo", de: 0.0005, a: 0.5, efectos: ["reverberacion", "coro", "flanger"] },
  realimentacion: { que: "La realimentación", de: 0, a: 0.95, efectos: ["flanger", "fase"] },
  ancho: { que: "El ancho", de: 0.05, a: 0.95, efectos: ["puerta"] },
};
type AjusteEfecto = keyof typeof AJUSTES_PROPIOS;
export const ONDAS_EFECTO = ["seno", "triangulo", "cuadrada", "sierra"];
const CON_ONDA = ["tremolo", "vaiven", "wah", "flanger", "fase"];
/** Solo lo que se indica. */
const puestos = (a: { [k in AjusteEfecto]?: N }) => Object.fromEntries(Object.entries(a).filter(([, x]) => x !== null));
let nEfectos = 0;

export function crearMusica(motor: () => MotorMusical): Biblioteca {
  const tabla = (l: string[]) => Object.fromEntries(l.map((x) => [x, true]));
  const sintes = tabla(SINTES);
  const entre = (n: number, a: number, b: number, que: string) => { if (!(n >= a && n <= b)) throw new ErrorEjecucion(`${que} tiene que estar entre ${a} y ${b}`); };
  const colocado = (corte: N, resonancia: number, lado: number) => {
    if (corte !== null) entre(corte, 20, 20000, "El corte");
    entre(resonancia, 0, 1, "La resonancia");
    entre(lado, -1, 1, "El lado");
  };
  const revisarEfecto = (e: Efecto, pulsos: number) => {
    const { nombre, mezcla, cantidad } = e;
    entre(cantidad, 0, 1, "La cantidad");
    entre(mezcla, 0, 1, "La mezcla");
    entre(pulsos, 0.01, 64, "Los pulsos del efecto");
    const loTienen = (ajuste: string, efectos: string[]) => { if (!efectos.includes(nombre)) throw new ErrorEjecucion(`El efecto «${nombre}» no tiene «${ajuste}». Lo tienen: ${efectos.join(", ")}`); };
    for (const [ajuste, { que, de, a, efectos }] of Object.entries(AJUSTES_PROPIOS)) {
      const x = e[ajuste as AjusteEfecto];
      if (x == null) continue;
      loTienen(ajuste, efectos);
      entre(x, de, a, que);
    }
    if (e.onda !== undefined) { loTienen("onda", CON_ONDA); uno(tabla(ONDAS_EFECTO), e.onda, "la onda"); }
  };
  const tonoValido = (t: unknown): number => {
    if (typeof t !== "number" || !(t >= 0 && t <= 127)) throw new ErrorEjecucion("El tono tiene que ser una nota, como Do4");
    return t;
  };
  /** Lo que devuelven `nota` y `tocar`. */
  const sonando = (m: MotorMusical, voces: (Cambiable | void)[], esNota: boolean) => ({
    cambiar(tono: unknown = null, volumen: N = null, corte: N = null, resonancia: N = null, lado: N = null, velocidad: N = null, durante = 0) {
      colocado(corte, resonancia ?? 0, lado ?? 0);
      entre(volumen ?? 0, 0, 100, "El volumen");
      entre(durante, 0, 1000, "La duración del cambio");
      if (tono !== null && !esNota) throw new ErrorEjecucion("Un golpe no tiene tono: cambia su velocidad");
      if (velocidad !== null) {
        if (esNota) throw new ErrorEjecucion("Una nota no tiene velocidad: cambia su tono");
        entre(velocidad, 0.02, 50, "La velocidad");
      }
      const tonos = (Array.isArray(tono) ? tono : tono === null ? [] : [tono]).map(tonoValido);
      if (tonos.length && tonos.length !== voces.length) throw new ErrorEjecucion(`Suenan ${voces.length} notas, así que hacen falta ${voces.length} tonos, y hay ${tonos.length}`);
      const p = m.pulso(), cuando = m.segundos(p), segundos = m.segundos(p + durante) - cuando;
      const comun = Object.entries({ volumen, corte, resonancia, lado, velocidad }).filter(([, x]) => x !== null);
      voces.forEach((v, i) => v?.cambiar(cuando, { ...Object.fromEntries(comun), ...(tonos.length ? { tono: tonos[i] } : {}) }, segundos));
      return null;
    },
  });
  /** Segundos que dura la muestra; falla si no existe. */
  const medir = (m: MotorMusical, muestra: string): number => {
    const d = m.salida.duracion(muestra);
    if (d === undefined) throw new ErrorEjecucion(`No existe el sonido «${muestra}». Hay: ${m.salida.muestras().join(", ")}`);
    return d;
  };
  return {
    firmas: `
/* Una nota o un golpe que está sonando. Lo que no se indica no cambia; «durante» son los pulsos que tarda. */
estructura Sonando {
  /* Cambia la nota mientras suena. Lo que no se indica sigue igual; «durante» son los pulsos que tarda */
  función cambiar(tono: Cualquiera = nulo, volumen: Número? = nulo, corte: Número? = nulo, resonancia: Número? = nulo, lado: Número? = nulo, velocidad: Número? = nulo, durante: Número = 0)
}
/* Un efecto en marcha: lo recibe el bloque de con_efecto. */
estructura EfectoActivo {
  /* Cambia el efecto mientras suena. Lo que no se indica sigue igual; «durante» son los pulsos que tarda */
  función cambiar(cantidad: Número? = nulo, mezcla: Número? = nulo, pulsos: Número? = nulo, corte: Número? = nulo, resonancia: Número? = nulo, durante: Número = 0, frecuencia: Número? = nulo, retardo: Número? = nulo, realimentación: Número? = nulo, ancho: Número? = nulo)
}
${Object.keys(NOTAS).map((n) => `constante ${n}: Número`).join("\n")}
${MUESTRAS.map((n) => `constante ${n}: Texto`).join("\n")}
/* A qué velocidad va la música. Si no se indica, 120 */
función tempo(pulsos_por_minuto: Número)
/* Cuántos pulsos tiene un compás, 4 si no se dice. Los cambios y los bucles nuevos entran al empezar uno: con 3, un vals no se descoloca. */
función pulsos_por_compás(pulsos: Número)
/* Deja pasar esos pulsos antes de seguir. esperar(0.5) es medio pulso */
suspende función esperar(pulsos: Número)
/* Toca una nota (Do4), una lista de notas a la vez o un silencio (nulo). «sinte» es el instrumento */
función nota(tono: Cualquiera, duración: Número = 1, volumen: Número = 0.7, sinte: Texto = "triangulo", ataque: Número? = nulo, caída: Número? = nulo, sostén: Número? = nulo, relajación: Número? = nulo, corte: Número? = nulo, resonancia: Número = 0, lado: Número = 0, vibrato: Número = 0, barrido: Número = 0): Sonando
/* Toca una percusión, como bombo, o un sonido tuyo. Con «pulsos» dura justo eso; «trozo: 3, de: 8» toca solo un trozo */
función tocar(muestra: Texto, volumen: Número = 1, velocidad: Número = 1, desde: Número = 0, hasta: Número = 1, pulsos: Número? = nulo, lado: Número = 0, corte: Número? = nulo, resonancia: Número = 0, trozo: Número? = nulo, de: Número = 8, semitonos: Número = 0, mantener_tono: Lógico = falso): Sonando
/* De qué partes de un texto sale lo siguiente que suene, para que el editor las ilumine. */
función marcar_origen(marcas: Lista<(Texto, Número, Número)>)
/* Los pulsos que dura un sonido */
función pulsos_de(muestra: Texto): Número
/* Aplica un efecto a todo lo que suene dentro del bloque */
suspende función con_efecto(efecto: Texto, cantidad: Número = 0.5, mezcla: Número? = nulo, pulsos: Número = 0.75, corte: Número? = nulo, resonancia: Número? = nulo, frecuencia: Número? = nulo, retardo: Número? = nulo, realimentación: Número? = nulo, ancho: Número? = nulo, onda: Texto? = nulo, bloque: (EfectoActivo) => Nada)
/* Lo que suene dentro del bloque se toca por MIDI en otro aparato o programa, en vez de aquí. Sin salida, en la primera que haya */
suspende función con_midi(canal: Número = 1, salida: Texto? = nulo, bloque: () => Nada)
/* Ejecuta el bloque, pero a los tantos pulsos lo corta, con las notas que aún sonaran. Si acaba antes, sigue */
suspende función durante(pulsos: Número, bloque: () => Nada)
/* Repite el bloque para siempre. Al volver a ejecutar, se cambia sin parar la música */
función en_vivo(nombre: Texto, bloque: () => Nada)
/* Cambia el volumen (de 0 a 2) y el lado (de -1 a 1) de todo lo que suena en un en_vivo. Se oye al momento */
función mezclar(nombre: Texto, volumen: Número = 1, lado: Número = 0)
/* Termina un en_vivo al acabar su vuelta */
función detener(nombre: Texto)
/* Para todos los en_vivo y calla en el momento. */
función callar()
/* Ejecuta el bloque cuando se oiga el pulso actual: el programa siempre va un poco por delante. Para que lo que se ve vaya con lo que suena. */
función al_oírse(bloque: () => Nada)
/* Trae un sonido, o un banco .sf2, de una dirección. */
suspende función cargar_sonido(nombre: Texto, dirección: Texto)
/* En qué vuelta va el bucle: 0 la primera */
función vuelta(): Número
/* En qué pulso está, contando desde que empezó la música */
función pulso(): Número
/* Un valor al azar de la lista */
función elegir<T>(lista: Lista<T>): T
/* Elige qué azar suena */
función semilla(n: Número)
/* 0 la primera vez, 1 la segunda… Cada bucle lleva sus cuentas. */
función contador(nombre: Texto = ""): Número
/* Da un aviso, con un valor si se quiere. Cada en_vivo da uno con su nombre al empezar cada vuelta. */
función avisar(aviso: Texto, valor: Cualquiera = nulo)
/* Espera al próximo aviso y sigue en su mismo pulso. Devuelve su valor. */
suspende función esperar_a(aviso: Texto): Cualquiera
/* Las notas de un acorde: acorde(La3, "menor"). Con una inversión, la más grave sube una octava */
función acorde(raíz: Número, tipo: Texto = "mayor", inversión: Número = 0): Lista<Número>
/* Las notas de una escala, que combinan bien entre sí: escala(La3, "pentatónica") */
función escala(raíz: Número, tipo: Texto = "mayor", octavas: Número = 1): Lista<Número>
`,
    crear: () => {
      const m = motor();
      return {
        ...NOTAS,
        ...Object.fromEntries(MUESTRAS.map((x) => [x, x])),
        tempo: (bpm: number) => { m.tempo(bpm); return null; },
        pulsos_por_compas: (n: number) => { m.pulsosPorCompas(n); return null; },
        esperar: (p: number) => m.esperar(p),
        nota(tono: unknown, duracion?: number, volumen = 0.7, sinte = "triangulo", ataque: N = null, caida: N = null, sosten: N = null, relajacion: N = null, corte: N = null, resonancia = 0, lado = 0, vibrato = 0, barrido = 0) {
          sinte = sinTildes(sinte);
          if (!m.salida.tieneInstrumento?.(sinte)) uno({ ...tabla((m.salida.instrumentos?.() ?? []).slice(0, 30)), ...sintes }, sinte, "el sintetizador");
          for (const [que, x] of [["El ataque", ataque], ["La caída", caida], ["La relajación", relajacion]] as const) if (x !== null) entre(x, 0, 20, que);
          if (sosten !== null) entre(sosten, 0, 1, "El sostén");
          entre(vibrato, 0, 1, "El vibrato");
          entre(barrido, -8, 8, "El barrido");
          colocado(corte, resonancia, lado);
          const timbre: Timbre = { sinte, volumen, efectos: m.efectos, ataque, caida, sosten, relajacion, corte, resonancia, lado, vibrato, barrido };
          const p = m.pulso(), cuando = m.segundos(p), segs = m.segundos(Math.min(m.limite, p + (duracion ?? (m.conTecla ? 64 : 1)))) - cuando;
          const voces = (Array.isArray(tono) ? tono : tono == null ? [] : [tono]).map(tonoValido);
          m.suena(cuando, segs, volumen, { tonos: voces });
          if (m.fuera(() => voces, cuando, segs, volumen, duracion === undefined)) return sonando(m, voces.map(() => undefined), true);
          const suenan = voces.map((t) => (segs > 0 && volumen >= 0 ? m.salida.nota(cuando, t, segs, timbre) : undefined));
          if (m.conTecla) for (const v of suenan) m.alSoltar(() => v?.soltar?.());
          return sonando(m, suenan, true);
        },
        tocar(muestra: string, volumen = 1, velocidad = 1, desde = 0, hasta = 1, pulsos: N = null, lado = 0, corte: N = null, resonancia = 0, trozo: N = null, de = 8, semitonos = 0, mantener_tono = false) {
          muestra = sinTildes(muestra);
          colocado(corte, resonancia, lado);
          const dura = medir(m, muestra), p = m.pulso(), cuando = m.segundos(p);
          if (trozo !== null) {
            if (!(de >= 1 && Number.isInteger(de) && Number.isInteger(trozo))) throw new ErrorEjecucion("«trozo» y «de» tienen que ser números enteros, como trozo: 3, de: 8");
            const n = ((trozo % de) + de) % de;
            [desde, hasta] = [n / de, (n + 1) / de];
          }
          if (!(desde >= 0 && desde < hasta && hasta <= 1)) throw new ErrorEjecucion("«desde» y «hasta» van de 0 a 1, y «desde» tiene que ser menor");
          if (pulsos !== null) {
            if (!(pulsos > 0)) throw new ErrorEjecucion("Los pulsos tienen que ser más de 0");
            velocidad = (Math.sign(velocidad) * dura * (hasta - desde)) / (m.segundos(p + pulsos) - cuando);
          }
          entre(Math.abs(velocidad), 0.02, 50, "La velocidad (sin contar el signo)");
          entre(semitonos, -48, 48, "Los semitonos");
          // Ir más deprisa sube el tono y acorta: estirar a la vez deja solo una de las dos cosas.
          let estirar = 1;
          if (mantener_tono) { estirar = 1 / Math.abs(velocidad); velocidad = Math.sign(velocidad); }
          const sube = 2 ** (semitonos / 12);
          velocidad *= sube;
          estirar *= sube;
          if (!(estirar >= 0.05 && estirar <= 20)) throw new ErrorEjecucion(`No se puede estirar tanto una muestra: serían ${+estirar.toPrecision(2)} veces, y el límite es 20`);
          const segs = (dura * (hasta - desde) * estirar) / Math.abs(velocidad);
          m.suena(cuando, segs, volumen, { muestra });
          if (m.fuera(() => [NOTA_DE_GOLPE[muestra] ?? sinNota(muestra)], cuando, segs, volumen)) return sonando(m, [], false);
          return sonando(m, [volumen >= 0 ? m.salida.golpe(cuando, muestra, { volumen, velocidad, estirar, desde, hasta, lado, corte, resonancia, efectos: m.efectos }) : undefined], false);
        },
        marcar_origen: (marcas: [string, number, number][]) => { origen.marcas = marcas; return null; },
        pulsos_de: (muestra: string) => (medir(m, sinTildes(muestra)) * m.tempoEn(m.pulso())) / 60,
        con_efecto(nombre: string, cantidad = 0.5, mezcla: number | null = null, pulsos = 0.75, corte: N = null, resonancia: N = null, frecuencia: N = null, retardo: N = null, realimentacion: N = null, ancho: N = null, onda: string | null = null, bloque: unknown) {
          nombre = sinTildes(nombre);
          const habitual = uno(EFECTOS_DISPONIBLES, nombre, "el efecto");
          const efecto: Efecto = { nombre, mezcla: mezcla ?? habitual, cantidad, segundos: (pulsos * 60) / m.tempoEn(m.pulso()), corte, resonancia, ...puestos({ frecuencia, retardo, realimentacion, ancho }), ...(onda === null ? {} : { onda: sinTildes(onda) }) };
          revisarEfecto(efecto, pulsos);
          // Si el bloque no pide el efecto, nadie puede cambiarlo, y todos los iguales comparten uno.
          if (!recibe(bloque)) return m.conEfecto(efecto, bloque);
          const propio = efecto.propio = { id: ++nEfectos, cambios: [] as CambioEfecto[] };
          let ahora: Efecto = { ...efecto, propio: undefined };
          return m.conEfecto(efecto, bloque, {
            cambiar(cantidad: N = null, mezcla: N = null, pulsos: N = null, corte: N = null, resonancia: N = null, durante = 0, frecuencia: N = null, retardo: N = null, realimentacion: N = null, ancho: N = null) {
              if (cantidad !== null && nombre === "reverberacion") throw new ErrorEjecucion("El tamaño de la sala no puede cambiar mientras suena: cambia la mezcla o el corte");
              entre(durante, 0, 1000, "La duración del cambio");
              const p = m.pulso(), cuando = m.segundos(p);
              const nuevo: Efecto = {
                ...ahora, cantidad: cantidad ?? ahora.cantidad, mezcla: mezcla ?? ahora.mezcla, resonancia: resonancia ?? ahora.resonancia,
                segundos: pulsos === null ? ahora.segundos : (pulsos * 60) / m.tempoEn(p),
                // En los filtros, la cantidad y el corte dicen lo mismo: vale lo último que se indique.
                corte: corte ?? (cantidad !== null && FILTROS.includes(nombre) ? null : ahora.corte),
                ...puestos({ frecuencia, retardo, realimentacion, ancho }),
              };
              revisarEfecto(nuevo, pulsos ?? 1);
              ahora = nuevo;
              const cambio = { cuando, segundos: m.segundos(p + durante) - cuando, efecto: nuevo };
              propio.cambios.push(cambio);
              if (propio.cambios.length > 8) propio.cambios.shift();
              m.salida.cambiarEfecto?.(propio.id, cambio);
              return null;
            },
          });
        },
        con_midi(canal = 1, salida: string | null = null, bloque: unknown) {
          if (!Number.isInteger(canal)) throw new ErrorEjecucion("El canal tiene que ser un número entero");
          entre(canal, 1, 16, "El canal");
          return m.conMidi(canal, salida, bloque);
        },
        durante(pulsos: number, bloque: unknown) { if (!(pulsos > 0)) throw new ErrorEjecucion("Hay que decir cuántos pulsos, y más de 0"); return m.durante(pulsos, bloque); },
        en_vivo: (nombre: string, bloque: unknown) => { m.enVivo(nombre, bloque); return null; },
        mezclar(nombre: string, volumen = 1, lado = 0) {
          entre(volumen, 0, 2, "El volumen de un bucle");
          entre(lado, -1, 1, "El lado");
          m.canal(nombre, volumen, lado);
          return null;
        },
        detener: (nombre: string) => { m.detener(nombre); return null; },
        callar: () => { m.callar(); return null; },
        al_oirse: (bloque: unknown) => { m.alOirse(bloque); return null; },
        cargar_sonido: async (nombre: string, direccion: string) => { await m.salida.cargar?.(sinTildes(nombre), direccion); return null; },
        vuelta: () => m.vuelta,
        pulso: () => m.pulso(),
        elegir(l: unknown[]) { if (!l.length) throw new ErrorEjecucion("No se puede elegir de una lista vacía"); return l[Math.floor(alAzar() * l.length)]; },
        semilla: (n: number) => { sembrar(n); return null; },
        contador: (nombre = "") => m.contador(nombre),
        avisar: (nombre: string, valor: unknown = null) => { m.avisar(nombre, valor); return null; },
        esperar_a: (nombre: string) => m.esperarA(nombre),
        acorde(raiz: number, tipo = "mayor", inversion = 0) {
          const notas = uno(ACORDES, tipo, "el acorde").map((x) => raiz + x);
          if (!Number.isInteger(inversion)) throw new ErrorEjecucion("La inversión tiene que ser un número entero");
          entre(inversion, 0, notas.length, "La inversión");
          return [...notas.slice(inversion), ...notas.slice(0, inversion).map((x) => x + 12)];
        },
        escala: (raiz: number, tipo = "mayor", octavas = 1) => {
          const e = uno(ESCALAS, tipo, "la escala");
          return [...Array.from({ length: octavas }, (_, o) => e.map((x) => raiz + 12 * o + x)).flat(), raiz + 12 * octavas];
        },
      };
    },
  };
}
