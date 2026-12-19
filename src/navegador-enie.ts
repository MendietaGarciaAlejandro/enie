import { Audio } from "../web/audio.ts";
import { ayudarAEscribir, colorear, irA, numerar, reemplazar } from "../web/campo.ts";
import { EJEMPLOS } from "../web/ejemplos.ts";
import { Grabadora, nombreDeGrabacion } from "../web/grabar.ts";
import { PuertoWeb } from "../web/midi.ts";
import { SonidosPropios, type Propio } from "../web/propios.ts";
import { arrancarReloj } from "../web/reloj.ts";
import { Luces, tramosDe, type ConTramos } from "../web/vista.ts";
import { matematicas, tiempo } from "./biblioteca/comun.ts";
import { FIRMAS_ENIE } from "./biblioteca/enie.ts";
import { crearMidi } from "./biblioteca/midi.ts";
import { crearMusica, MotorMusical } from "./biblioteca/musica.ts";
import { correrPruebas, crearPruebas, type Prueba } from "./biblioteca/pruebas.ts";
import { red } from "./biblioteca/red.ts";
import { archivoReal, descargar, piezas } from "./biblioteca/web.ts";
import { cargar, ejecutarModulos, localizar, type Biblioteca } from "./ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "./ejecucion/errores.ts";
import { Hilo } from "./ejecucion/hilos.ts";
import { crearRuntime } from "./ejecucion/runtime.ts";
import { compilar, type Programa } from "./nucleo/compilador.ts";
import { ErroresCompilacion, ErrorEnie } from "./nucleo/errores.ts";
import { formatear } from "./nucleo/formateador.ts";

/** La parte de ñ/enie que hay detrás de una página: el compilador, el sonido y el campo donde se escribe. */

const ENTRADA = "tu programa", EN_ESCRITORIO = "Este módulo necesita la app de escritorio o la orden «enie»", CON_ORDEN = "Se abre o se ejecuta con la orden «enie»";
const AUSENTES = { "ñ/archivos": EN_ESCRITORIO, "ñ/datos": EN_ESCRITORIO, "ñ/osc": EN_ESCRITORIO, "ñ/servidor": CON_ORDEN, "ñ/web": CON_ORDEN, "ñ/enie": CON_ORDEN };
/** Segundos de lo que ya ha sonado que se recuerdan. */
const MEMORIA = 8;

interface Fallo { mensaje: string; linea: number | null; columna: number | null; pista: string | null }

export function crearEnie(): Biblioteca {
  return {
    firmas: FIRMAS_ENIE,
    crear: () => {
      const audio = new Audio(new AudioContext({ latencyHint: "interactive" })), puerto = new PuertoWeb(audio.ctx), propios = new SonidosPropios(audio), grabadora = new Grabadora(audio.ctx, audio.analizador);
      void propios.listos.then(() => Hilo.alAvanzar?.());
      const segundosGrabados = () => (grabadora.grabando ? Math.floor(grabadora.segundos) : null), propio = (s: { nombre: string; es_banco: boolean; instrumentos: string[] }): Propio => (s.es_banco ? s : { nombre: s.nombre });
      let sonados: ConTramos[] = [], programa: Programa | undefined, suelto: Hilo | undefined, pruebas: Prueba[] = [], alFallar: unknown, ultimo: HTMLTextAreaElement | undefined;
      const decir = (b: unknown, x: unknown) => { if (b) piezas.reaccionar!(b, x); };
      const contar = (e: unknown, antes = "", pista: string | null = null) => {
        const l = localizar(e, programa!);
        decir(alFallar, { mensaje: antes + l.mensaje, linea: l.linea ?? null, columna: null, pista } satisfies Fallo);
      };
      const motor = new MotorMusical(audio, {
        alSonar: (s) => { if (sonados.length > 2000) sonados.splice(0, 1000); sonados.push({ ...s, tramos: tramosDe(s) }); },
        alFallar: (bucle, e, sigue) => contar(e, bucle && `En «${bucle}»: `, sigue ? "Sigue sonando la versión anterior" : bucle ? "Este bucle se ha parado" : "Se ha parado la música"),
      });
      const bibliotecas: Record<string, Biblioteca> = {
        "ñ/pruebas": crearPruebas((x) => pruebas.push(x)), "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/red": red, "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": crearMidi(() => motor, puerto),
      };
      const firmas = Object.fromEntries(Object.entries(bibliotecas).map(([n, b]) => [n, b.firmas]));

      /** El segundo que se está oyendo, que va un poco por detrás del que se programa. */
      const oido = () => audio.ahora() - audio.retraso();
      const pulsoOido = () => (motor.sonando ? Math.floor(motor.pulsoEn(oido())) : null);
      let visto = "";
      arrancarReloj(() => {
        motor.tic();
        const ahora = `${pulsoOido()} ${segundosGrabados()} ${[...motor.bucles.keys()].join("\n")}`;
        // Si ha cambiado lo que se ve de la música, hay que volver a dibujar la página.
        if (ahora !== visto) { visto = ahora; Hilo.alAvanzar?.(); }
      });
      const callar = () => { suelto?.cancelar(); motor.parar(); audio.callar(); puerto.callar(); sonados = []; };

      const montarCampo = (dom: HTMLElement) => {
        dom.className = "editor";
        dom.innerHTML = '<div id="numeros" aria-hidden="true"></div><div class="capas"><pre id="pintado" aria-hidden="true"></pre><textarea id="codigo" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div>';
        const [numeros, pintado, codigo] = ["#numeros", "#pintado", "#codigo"].map((s) => dom.querySelector(s)!) as [HTMLElement, HTMLElement, HTMLTextAreaElement];
        const luces = new Luces(codigo, pintado);
        let bloque: unknown, mal: ReadonlySet<number> = new Set(), dibujado = "\0", primera = true;
        const pintar = () => {
          const firma = `${[...mal].join()}\n${codigo.value}`;
          if (firma === dibujado) return;
          dibujado = firma;
          pintado.innerHTML = `${colorear(codigo.value)}\n`;
          numeros.innerHTML = numerar(codigo.value, mal);
          luces.repintado();
        };
        ayudarAEscribir(codigo);
        codigo.addEventListener("input", () => { pintar(); piezas.reaccionar!(bloque, codigo.value); });
        ultimo = codigo;
        const iluminar = () => {
          if (!dom.isConnected) return;
          const t = oido();
          sonados = sonados.filter((s) => s.cuando + s.duracion > t - MEMORIA);
          luces.iluminar(t, sonados);
          requestAnimationFrame(iluminar);
        };
        requestAnimationFrame(iluminar);
        return (d: { nombre: string; valor: string; mal: number[]; bloque: unknown }) => {
          bloque = d.bloque;
          mal = new Set(d.mal);
          codigo.setAttribute("aria-label", d.nombre);
          dom.setAttribute("aria-label", "Editor");
          if (codigo.value !== d.valor) {
            // Lo que cambia el programa también se puede deshacer, salvo lo primero que se pone.
            if (primera) codigo.value = d.valor; else reemplazar(codigo, d.valor);
            if (primera) codigo.setSelectionRange(0, 0);
          }
          primera = false;
          pintar();
        };
      };

      return {
        async ejecutar(codigo: string, alMostrar: unknown, fallar: unknown) {
          alFallar = fallar;
          let p: Programa;
          try {
            p = compilar(ENTRADA, { leer: (id) => (id === ENTRADA ? codigo : undefined), resolver: (_, r) => r, firmas, ausentes: AUSENTES }, { vigilar: true, origen: true });
          } catch (e) {
            if (!(e instanceof ErroresCompilacion)) throw e;
            for (const x of e.errores) decir(fallar, { mensaje: x.message, linea: x.posicion.linea, columna: x.posicion.columna, pista: x.pista ?? null } satisfies Fallo);
            return null;
          }
          const fuera = p.externos.find((x) => x !== "js");
          if (fuera) { decir(fallar, { mensaje: `No se pudo cargar "${fuera}": en la web solo se puede usar "js"`, linea: null, columna: null, pista: null } satisfies Fallo); return null; }
          if (p.bibliotecas.includes("ñ/motor_midi")) await puerto.preparar().catch((e: Error) => { throw new ErrorEjecucion(`No se puede usar MIDI: ${e.message}`); });

          programa = p;
          const suyas: Prueba[] = pruebas = [], mostrar = (s: string) => decir(alMostrar, s || " ");
          const $ = crearRuntime({ escribir: mostrar, fallar: (e) => contar(e) }), gen = ejecutarModulos($, cargar(p), bibliotecas, { js: globalThis });
          suelto?.cancelar();
          try {
            if (p.bibliotecas.includes("ñ/motor")) {
              await audio.ctx.resume();
              await Promise.all([audio.listo, propios.listos]);
              await motor.evaluar(gen, codigo);
            } else {
              callar();
              await (suelto = new Hilo(gen, {})).iniciar().fin;
            }
            await correrPruebas(suyas, ENTRADA, (n, e) => (e === undefined ? mostrar(`✓ ${n}`) : contar(e, `✗ ${n}: `)));
          } catch (e) { contar(e); }
          return null;
        },
        sonidos_propios: () => propios.lista().map((p) => ({ nombre: p.nombre, es_banco: !!p.instrumentos, instrumentos: p.instrumentos ?? [] })),
        async añadir_sonidos(archivos: unknown[], alMostrar: unknown, fallar: unknown) {
          const suyos = archivos.map((a) => { const f = archivoReal(a); if (!f) throw new ErrorEjecucion("Solo se pueden añadir archivos elegidos en la página"); return f; });
          await propios.agregar(suyos, (s) => decir(alMostrar, s), (e) => decir(fallar, { mensaje: e.message, linea: null, columna: null, pista: e.pista ?? null } satisfies Fallo));
          return null;
        },
        quitar_sonido(s: Parameters<typeof propio>[0]) { void propios.quitar(propio(s)); return null; },
        oir_sonido(s: Parameters<typeof propio>[0], instrumento: string | null = null) { void propios.oir(propio(s), instrumento ?? undefined); return null; },
        async grabar() {
          if (grabadora.grabando) throw new ErrorEjecucion("Ya se está grabando");
          await audio.ctx.resume();
          const { archivo } = await grabadora.empezar();
          // Que se vea en cuanto empieza, sin esperar al siguiente segundo.
          Hilo.alAvanzar?.();
          const b = await archivo;
          if (!b) return null;
          const nombre = nombreDeGrabacion();
          descargar(nombre, b);
          return nombre;
        },
        terminar_grabacion: () => { grabadora.terminar(); return null; },
        grabando: segundosGrabados,
        detener_programa: () => { callar(); return null; },
        dar_formato(codigo: string, fallar: unknown) {
          try { return formatear(codigo); } catch (e) {
            const suyo = e instanceof ErrorEnie ? e : undefined;
            decir(fallar, { mensaje: (e as Error).message, linea: suyo?.posicion.linea ?? null, columna: suyo?.posicion.columna ?? null, pista: suyo?.pista ?? null } satisfies Fallo);
            return codigo;
          }
        },
        ejemplos: () => Object.keys(EJEMPLOS),
        ejemplo(nombre: string) { if (!Object.hasOwn(EJEMPLOS, nombre)) throw new ErrorEjecucion(`No hay ningún ejemplo que se llame «${nombre}»`); return EJEMPLOS[nombre]; },
        bucles: () => [...motor.bucles.keys()],
        pulso_que_suena: pulsoOido,
        segundo: oido,
        pulso_en: (s: number) => motor.pulsoEn(s),
        segundo_de: (p: number) => motor.segundos(p),
        sonados: () => sonados.map((s) => ({ cuando: s.cuando, duracion: s.duracion, volumen: s.volumen, tono: s.tono ?? null, muestra: s.muestra ?? null, bucle: s.bucle })),
        onda(puntos = 256) {
          const todo = new Float32Array(audio.analizador.fftSize), n = Math.max(2, Math.min(todo.length, Math.floor(puntos)));
          audio.analizador.getFloatTimeDomainData(todo);
          return Array.from({ length: n }, (_, i) => todo[Math.floor((i * (todo.length - 1)) / (n - 1))]);
        },
        campo_de_codigo(nombre: string, valor: string, mal: number[] = [], bloque: unknown) { piezas.poner!("section", montarCampo, { nombre, valor, mal, bloque }); return null; },
        ir_a: (linea: number, columna = 1) => { if (ultimo) irA(ultimo, linea, columna); return null; },
      };
    },
  };
}
