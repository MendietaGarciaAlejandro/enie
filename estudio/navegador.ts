import { Audio } from "@enie/musica/sonido/audio.ts";
import { Ayudante } from "./editor/ayudante.ts";
import { bloqueNuevo, bloqueVisual, cambiarBloque, instrumentos, llamarFuncion, nombreDeNota, percusiones, type BloqueVisual } from "./canciones/bloques.ts";
import { cambiarCancion, cambiarPulsos, pulsosDe, funcionesDe, meterFuncion, pistaNueva, pistasDe, soloFuncion, soloPista, type PistaPuesta } from "./canciones/cancion.ts";
import { desempaquetar, empaquetar } from "./editor/enlaces.ts";
import { ayudarAEscribir, colorear, irA, moverCursor, numerar, reemplazar, teclear } from "./editor/campo.ts";
import { EJEMPLOS } from "./editor/ejemplos.ts";
import { LECCIONES } from "./editor/lecciones.ts";
import { Grabadora, nombreDeGrabacion } from "@enie/musica/sonido/grabar.ts";
import { PuertoWeb } from "@enie/musica/sonido/midi.ts";
import { SonidosPropios, type Propio } from "./editor/propios.ts";
import { arrancarReloj } from "@enie/musica/sonido/reloj.ts";
import { escuchar, HZ, MAX_SEGUNDOS, type Partes } from "./canciones/oido.ts";
import { Luces, SE_ILUMINAN, tramosDe, type ConTramos } from "@enie/musica/sonido/luces.ts";
import { matematicas, tiempo } from "@enie/lenguaje/biblioteca/comun.ts";
import { FIRMAS_ENIE } from "./biblioteca/enie.ts";
import { ESTUDIO } from "./biblioteca/estudio-enie.ts";
import { ESCRITAS, VALORES } from "@enie/musica/escritas.ts";
import { crearMidi } from "@enie/musica/biblioteca/midi.ts";
import { crearMusica, MotorMusical } from "@enie/musica/biblioteca/musica.ts";
import { correrPruebas, crearPruebas, type Prueba } from "@enie/lenguaje/biblioteca/pruebas.ts";
import { red } from "@enie/lenguaje/biblioteca/red.ts";
import { archivoReal, descargar, piezas } from "@enie/lenguaje/biblioteca/web.ts";
import { cargar, ejecutarModulos, localizar, type Biblioteca } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "@enie/lenguaje/ejecucion/errores.ts";
import { Hilo } from "@enie/lenguaje/ejecucion/hilos.ts";
import { crearRuntime } from "@enie/lenguaje/ejecucion/runtime.ts";
import { completar, explicar } from "@enie/lenguaje/nucleo/asistente.ts";
import { compilar, type Entorno, type Programa } from "@enie/lenguaje/nucleo/compilador.ts";
import { ErroresCompilacion, ErrorEnie } from "@enie/lenguaje/nucleo/errores.ts";
import { formatear } from "@enie/lenguaje/nucleo/formateador.ts";
import { normalizar } from "@enie/lenguaje/nucleo/lexico.ts";
import type { PrepararPagina } from "@enie/lenguaje/paquete.ts";
import { apuntar, enDawproject, enMidi } from "./canciones/llevar.ts";
import { cancionDe } from "./canciones/transcripcion.ts";

/** La parte de ñ/enie que hay detrás de una página: el compilador, el sonido y el campo donde se escribe. */

const ENTRADA = "tu programa", EN_ESCRITORIO = "Este módulo necesita la app de escritorio o la orden «enie»", CON_ORDEN = "Se abre o se ejecuta con la orden «enie»";
const AUSENTES = { "ñ/servidor": CON_ORDEN, "ñ/usuarios": CON_ORDEN, "ñ/web": CON_ORDEN, "ñ/enie": CON_ORDEN };
/** Dónde está el editor en la red, para los enlaces que se hacen desde una app. */
const EN_LA_RED = "https://mendietagarciaalejandro.github.io/enie/editor/";
/** Si una canción manda algo a otro programa: el permiso se pide antes de empezar, y no a mitad. */
const SALE_POR_MIDI = /(?<![\p{L}\p{N}_])(con_midi|midi\s*:)/u;
/** Segundos de lo que ya ha sonado que se recuerdan. */
const MEMORIA = 8;

interface Fallo { mensaje: string; linea: number | null; columna: number | null; pista: string | null }

/** Lo que cambia entre una página y la app de escritorio. */
export interface PlataformaEnie {
  /** Cómo se identifica el programa que se está escribiendo. */
  entrada(): string;
  bibliotecas(motor: () => MotorMusical): Record<string, Biblioteca>;
  ausentes?: Record<string, string>;
  leer(id: string): string | undefined;
  resolver(desde: string, ruta: string): string;
  cargarJs(nombre: string): Promise<unknown>;
  /** Si da falso, no se ejecuta. */
  antesDeEjecutar?(): Promise<boolean>;
  /** Guarda una grabación; devuelve si lo ha hecho. */
  guardarAudio(audio: Blob, nombre: string): Promise<boolean>;
}
/** La carpeta de Ñ Studio, que en la app pone escritorio/puente.ts. En un navegador no hay. */
export interface CarpetaDeMusica {
  carpeta: string;
  /** Los que se han añadido en el editor. */
  sonidos(): Promise<[string, ArrayBuffer][]>;
  leer(estante: string): Promise<{ nombre: string; codigo: string }[]>;
  guardar(estante: string, nombre: string, codigo: string): void;
  renombrar(estante: string, nombre: string, nuevo: string): void;
  borrar(estante: string, nombre: string): void;
  abrir(): void;
  /** Si está descargado lo que separa los instrumentos de un audio. */
  haySeparador(): Promise<boolean>;
  descargarSeparador(avance: (cuanto: number) => void): Promise<void>;
  /** Recibe los dos canales a 44100 muestras por segundo. */
  separar(izquierda: Float32Array, derecha: Float32Array, avance: (cuanto: number) => void): Promise<Partes>;
  alCambiar(f: () => void): void;
  alFallar(f: (mensaje: string) => void): void;
}
/** Electron pone delante de un error de dónde viene, y eso no le dice nada a quien lo lee. */
const sinPrefijo = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "");
const carpetaDeMusica = () => (globalThis as { EnieEstudio?: CarpetaDeMusica }).EnieEstudio;
const EN_PAGINA: PlataformaEnie = {
  entrada: () => ENTRADA, bibliotecas: () => ({}), leer: () => undefined, resolver: (_, r) => r,
  ausentes: { "ñ/archivos": EN_ESCRITORIO, "ñ/datos": EN_ESCRITORIO, "ñ/osc": EN_ESCRITORIO },
  cargarJs: () => Promise.reject(new Error("en la web solo se puede usar \"js\"")),
  guardarAudio: async (audio, nombre) => { descargar(nombre, audio); return true; },
};

export function crearEnie(plataforma: PlataformaEnie = EN_PAGINA): Biblioteca {
  return {
    firmas: FIRMAS_ENIE,
    crear: () => {
      const audio = new Audio(new AudioContext({ latencyHint: "interactive" })), puerto = new PuertoWeb(audio.ctx), propios = new SonidosPropios(audio, carpetaDeMusica()?.sonidos), grabadora = new Grabadora(audio.ctx, audio.analizador);
      void propios.listos.then(() => Hilo.alAvanzar?.());
      const segundosGrabados = () => (grabadora.grabando ? Math.floor(grabadora.segundos) : null), propio = (s: { nombre: string; es_banco: boolean; instrumentos: string[] }): Propio => (s.es_banco ? s : { nombre: s.nombre });
      let sonados: ConTramos[] = [], programa: Programa | undefined, suelto: Hilo | undefined, pruebas: Prueba[] = [], alFallar: unknown, ejecutado = "", ultimo: HTMLTextAreaElement | undefined;
      const decir = (b: unknown, x: unknown) => { if (b) piezas.reaccionar!(b, x); };
      /** Un fallo en el programa que se está escribiendo lleva su línea; en otro archivo, se dice cuál. */
      const fallo = (mensaje: string, modulo?: string, linea?: number, columna?: number, pista?: string | null): Fallo =>
        linea && modulo !== undefined && modulo !== ejecutado ? { mensaje: `En ${modulo.split(/[\\/]/).at(-1)}, línea ${linea}: ${mensaje}`, linea: null, columna: null, pista: pista ?? null } : { mensaje, linea: linea ?? null, columna: columna ?? null, pista: pista ?? null };
      const contar = (e: unknown, antes = "", pista: string | null = null) => {
        const l = localizar(e, programa!);
        decir(alFallar, fallo(antes + l.mensaje, l.modulo, l.linea, undefined, pista));
      };
      const motor = new MotorMusical(audio, {
        puerto,
        alSonar: (s) => { if (sonados.length > 2000) sonados.splice(0, 1000); sonados.push({ ...s, tramos: tramosDe(s) }); },
        alFallar: (bucle, e, sigue) => contar(e, bucle && `En «${bucle}»: `, sigue ? "Sigue sonando la versión anterior" : bucle ? "Este bucle se ha parado" : "Se ha parado la música"),
      });
      const bibliotecas: Record<string, Biblioteca> = {
        "ñ/pruebas": crearPruebas((x) => pruebas.push(x)), "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/red": red, "ñ/motor": crearMusica(() => motor), "ñ/motor_midi": crearMidi(() => motor, puerto), ...plataforma.bibliotecas(() => motor),
      };
      const deTodos = { firmas: Object.fromEntries(Object.entries(bibliotecas).map(([n, b]) => [n, b.firmas])), escritas: { ...ESCRITAS, "ñ/estudio": ESTUDIO }, valores: VALORES, ausentes: { ...AUSENTES, ...plataforma.ausentes } };

      const entorno = (codigo: string, entrada = plataforma.entrada()): Entorno => ({ leer: (id) => (id === entrada ? codigo : plataforma.leer(id)), resolver: plataforma.resolver, ...deTodos });

      /** El segundo que se está oyendo, que va un poco por detrás del que se programa. */
      const oido = () => audio.ahora() - audio.retraso();
      const pulsoOido = () => (motor.sonando ? Math.floor(motor.pulsoEn(oido())) : null);
      let oyendo: Grabadora | undefined, convertirlo = true;
      const segundosOidos = () => (oyendo ? Math.floor(oyendo.segundos) : null);
      /** Lo que hay en un audio, como canción. Va por trozos, para que ni la página ni la música se paren. */
      const oir = async (datos: ArrayBuffer, titulo: string, alAvanzar: unknown, separar: boolean) => {
        const separador = separar ? carpetaDeMusica() : undefined, entero = separador && datos.slice(0);
        if (separar && !separador) throw new ErrorEjecucion("Separar los instrumentos solo se puede en la app de escritorio");
        let sonido: AudioBuffer;
        // Al leerlo en un contexto con otra velocidad, el navegador lo convierte.
        try { sonido = await new OfflineAudioContext(1, 1, HZ).decodeAudioData(datos); } catch { throw new ErrorEjecucion("No es un archivo de audio que se pueda leer"); }
        const x = sonido.getChannelData(0).slice(0, HZ * MAX_SEGUNDOS), otro = sonido.numberOfChannels > 1 ? sonido.getChannelData(1) : undefined, lado = otro && x.map((v, i) => v - otro[i]);
        if (otro) for (let i = 0; i < x.length; i++) x[i] += otro[i];
        let partes: Partes | undefined;
        if (separador) {
          const e = await new OfflineAudioContext(2, 1, 44_100).decodeAudioData(entero!), canal = (c: number) => e.getChannelData(Math.min(c, e.numberOfChannels - 1)).slice(0, 44_100 * MAX_SEGUNDOS);
          // Separar es casi todo el trabajo.
          try { partes = await separador.separar(canal(0), canal(1), (cuanto) => decir(alAvanzar, cuanto * 0.9)); } catch (e) { throw new ErrorEjecucion(sinPrefijo(e)); }
        }
        const ya = partes ? 0.9 : 0;
        let antes = performance.now(), dicho = 0;
        const o = await escuchar(x, async (cuanto) => {
          const t = performance.now();
          if (t - dicho > 120) { dicho = t; decir(alAvanzar, ya + (1 - ya) * cuanto); }
          if (t - antes > 10) { await new Promise((r) => setTimeout(r)); antes = performance.now(); }
        }, lado, partes);
        if (!o || !(o.golpes.length + o.bajo.length + o.melodia.length + o.acordes.length)) throw new ErrorEjecucion("No se oye música en esa grabación, o es demasiado corta");
        const { sinMelodia, ...c } = cancionDe(o, titulo);
        return { ...c, sin_melodia: sinMelodia };
      };
      let visto = "";
      arrancarReloj(() => {
        motor.tic();
        const ahora = `${pulsoOido()} ${segundosGrabados()} ${segundosOidos()} ${[...motor.bucles.keys()].join("\n")}`;
        // Si ha cambiado lo que se ve de la música, hay que volver a dibujar la página.
        if (ahora !== visto) { visto = ahora; Hilo.alAvanzar?.(); }
      });
      const callar = () => { suelto?.cancelar(); motor.parar(); audio.callar(); puerto.callar(); sonados = []; };

      // Los móviles no dicen si el teclado está en la pantalla, pero se nota: se escribe y hay bastante menos alto que antes.
      const conDedos = matchMedia("(pointer: coarse)");
      let tecleando = false;
      const vigilarTeclado = (codigo: HTMLTextAreaElement, editor: HTMLElement) => {
        const altos = new Map<number, number>();
        const mirar = () => {
          const alto = Math.max(altos.get(innerWidth) ?? 0, innerHeight), ahora = conDedos.matches && document.activeElement === codigo && innerHeight < alto * 0.8;
          altos.set(innerWidth, alto);
          if (ahora === tecleando) return;
          tecleando = ahora;
          Hilo.alAvanzar?.();
          // Con menos sitio, que se siga viendo dónde se escribe.
          if (ahora) requestAnimationFrame(() => {
            const linea = codigo.value.slice(0, codigo.selectionStart).split("\n").length, uno = parseFloat(getComputedStyle(codigo).lineHeight), y = linea * uno;
            if (y + uno > editor.scrollTop + editor.clientHeight || y - uno < editor.scrollTop) editor.scrollTop = y - editor.clientHeight / 2;
          });
        };
        addEventListener("resize", mirar);
        codigo.addEventListener("focus", mirar);
        codigo.addEventListener("blur", mirar);
        mirar();
      };

      const montarCampo = (dom: HTMLElement) => {
        dom.className = "editor";
        dom.innerHTML = '<div id="numeros" aria-hidden="true"></div><div class="capas"><pre id="pintado" aria-hidden="true"></pre><textarea id="codigo" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div>';
        const [numeros, pintado, codigo] = ["#numeros", "#pintado", "#codigo"].map((s) => dom.querySelector(s)!) as [HTMLElement, HTMLElement, HTMLTextAreaElement];
        const luces = new Luces(codigo, pintado);
        let bloque: unknown, mal: ReadonlySet<number> = new Set(), dibujado = "\0", documento: number | undefined;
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
        // Después de pintar: las sugerencias se colocan sobre lo pintado.
        const ayudante = new Ayudante(codigo, pintado, {
          sugerir(texto, linea, columna) {
            const suyos = propios.lista(), sueltos = suyos.map((p) => p.nombre), instrumentos = suyos.flatMap((p) => p.instrumentos ?? [p.nombre]);
            return completar(plataforma.entrada(), entorno(texto), linea, columna, { "*.sinte": instrumentos, "sinte.x": instrumentos, "tocar.muestra": sueltos, "golpes.muestras": sueltos, "pulsos_de.muestra": sueltos });
          },
          explicar: (texto, linea, columna) => explicar(plataforma.entrada(), entorno(texto), linea, columna),
        });
        ultimo = codigo;
        vigilarTeclado(codigo, dom);
        const iluminar = () => {
          if (!dom.isConnected) return;
          const t = oido();
          sonados = sonados.filter((s) => s.cuando + s.duracion > t - MEMORIA);
          luces.iluminar(t, sonados);
          requestAnimationFrame(iluminar);
        };
        requestAnimationFrame(iluminar);
        return (d: { nombre: string; valor: string; mal: number[]; documento: number; bloque: unknown }) => {
          bloque = d.bloque;
          mal = new Set(d.mal);
          codigo.setAttribute("aria-label", d.nombre);
          dom.setAttribute("aria-label", "Editor");
          if (codigo.value !== d.valor) {
            // Lo que cambia el programa también se puede deshacer, salvo si es otro documento.
            const estaba = document.activeElement === codigo;
            if (documento === d.documento) reemplazar(codigo, d.valor); else codigo.value = d.valor;
            // En un móvil, quedarse ahí sacaría el teclado.
            if (conDedos.matches && !estaba) codigo.blur();
          }
          if (documento !== d.documento) { ayudante.cerrar(); codigo.setSelectionRange(0, 0); if (d.documento && !conDedos.matches) queueMicrotask(() => codigo.focus()); }
          documento = d.documento;
          pintar();
        };
      };

      return {
        async ejecutar(codigo: string, alMostrar: unknown, fallar: unknown, conJs = true) {
          alFallar = fallar;
          const entrada = ejecutado = plataforma.entrada();
          let p: Programa;
          try {
            p = compilar(entrada, entorno(codigo), { vigilar: true, origen: SE_ILUMINAN });
          } catch (e) {
            if (!(e instanceof ErroresCompilacion)) throw e;
            for (const x of e.errores) decir(fallar, fallo(x.message, x.modulo, x.posicion.linea, x.posicion.columna, x.pista));
            return null;
          }
          if (!conJs && p.externos.length) {
            const antes = /^[ \t]*usar\b[^\n]*"js[":]/m.exec(normalizar(codigo))?.index;
            decir(fallar, fallo("Este programa usa JavaScript, y aquí no se puede", entrada, antes === undefined ? undefined : normalizar(codigo).slice(0, antes).split("\n").length, undefined, "Con JavaScript, un programa de otra persona podría hacer cualquier cosa en esta página. En Ñ en vivo sí se puede usar"));
            return null;
          }
          const externos: Record<string, unknown> = { js: globalThis };
          for (const x of p.externos) {
            if (x === "js") continue;
            try { externos[x] = await plataforma.cargarJs(x.slice(3)); } catch (e) { decir(fallar, fallo(`No se pudo cargar "${x}": ${(e as Error).message}`)); return null; }
          }
          if (p.bibliotecas.includes("ñ/motor_midi") || SALE_POR_MIDI.test(codigo)) await puerto.preparar().catch((e: Error) => { throw new ErrorEjecucion(`No se puede usar MIDI: ${e.message}`); });

          if ((await plataforma.antesDeEjecutar?.()) === false) return null;

          programa = p;
          const suyas: Prueba[] = pruebas = [], mostrar = (s: string) => decir(alMostrar, s || " ");
          const $ = crearRuntime({ escribir: mostrar, fallar: (e) => contar(e) }), gen = ejecutarModulos($, cargar(p), bibliotecas, externos);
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
            await correrPruebas(suyas, entrada, (n, e) => (e === undefined ? mostrar(`✓ ${n}`) : contar(e, `✗ ${n}: `)));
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
          return (await plataforma.guardarAudio(b, nombre)) ? nombre : "";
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
        async enlace_de(codigo: string, pagina = "") {
          // Una app no tiene una dirección que otros puedan abrir.
          const aqui = /^https?:$/.test(location.protocol) && !("EnieAndroid" in globalThis) ? location.href : EN_LA_RED, u = new URL(pagina || ".", aqui);
          if (!pagina) u.pathname = new URL(aqui).pathname;
          u.hash = await empaquetar(codigo);
          return u.href;
        },
        programa_de_enlace: async (ruta: string) => (await desempaquetar(ruta)) ?? null,
        // Si no se puede compilar, tampoco se puede ejecutar.
        usa_javascript(codigo: string) { try { return compilar(plataforma.entrada(), entorno(codigo)).externos.length > 0; } catch { return false; } },
        pistas_de: (codigo: string) => pistasDe(codigo) ?? null,
        poner_bloque: (codigo: string, pista: number, nombre: string, compas: number, dura = 4) => cambiarCancion(codigo, (ps) => { ps[pista]?.bloques.push({ nombre, compas, dura }); }),
        mover_bloque: (codigo: string, pista: number, bloque: number, aPista: number, compas: number, dura: number) => cambiarCancion(codigo, (ps) => {
          const b = ps[pista]?.bloques[bloque];
          if (!b || !ps[aPista]) return;
          Object.assign(b, { compas: Math.max(1, Math.round(compas)), dura: Math.max(1, Math.round(dura)) });
          if (aPista !== pista) { ps[pista].bloques.splice(bloque, 1); ps[aPista].bloques.push(b); }
        }),
        quitar_bloque: (codigo: string, pista: number, bloque: number) => cambiarCancion(codigo, (ps) => { ps[pista]?.bloques.splice(bloque, 1); }),
        poner_pista: (codigo: string, nombre: string) => cambiarCancion(codigo, (ps) => { ps.push(pistaNueva(nombre)); }),
        cambiar_pista: (codigo: string, pista: number, nueva: PistaPuesta) => cambiarCancion(codigo, (ps) => {
          const { nombre, volumen, lado, eco, reverberacion, callada, midi, salida } = nueva;
          if (ps[pista]) Object.assign(ps[pista], { nombre, volumen, lado, eco, reverberacion, callada, midi, salida });
        }),
        solo_pista: soloPista,
        async llevar_cancion(codigo: string, nombre: string, formato: string) {
          if (formato !== "mid" && formato !== "dawproject") throw new ErrorEjecucion(`No se puede llevar como «${formato}»: solo como "mid" o "dawproject"`);
          let p: Programa;
          try { p = compilar(plataforma.entrada(), entorno(codigo), { vigilar: true, origen: SE_ILUMINAN }); } catch (e) {
            if (!(e instanceof ErroresCompilacion)) throw e;
            throw new ErrorEjecucion(`Antes hay que arreglar la línea ${e.errores[0].posicion.linea}: ${e.errores[0].message}`);
          }
          if (p.externos.length) throw new ErrorEjecucion("Este programa usa JavaScript, y aquí no se puede");
          await Promise.all([audio.listo, propios.listos]);
          let c;
          try {
            c = await apuntar(codigo, audio, (mudo) => ejecutarModulos(crearRuntime({ escribir() {}, fallar() {} }), cargar(p), {
              ...bibliotecas, "ñ/motor": crearMusica(mudo), "ñ/motor_midi": crearMidi(mudo, { salidas: () => [], entradas: () => [], enviar() {}, alRecibir() {} }), "ñ/pruebas": crearPruebas(() => {}),
            }, {}));
          } catch (e) { const l = localizar(e, p); throw new ErrorEjecucion(l.linea && l.modulo === plataforma.entrada() ? `Línea ${l.linea}: ${l.mensaje}` : l.mensaje); }
          descargar(`${nombre}.${formato}`, new Blob([formato === "mid" ? enMidi(c, nombre) : enDawproject(c, nombre, "1.0")], { type: formato === "mid" ? "audio/midi" : "application/octet-stream" }));
          return c.propios.map(([muestra]) => muestra);
        },
        async aparatos_midi() {
          try { await puerto.preparar(); } catch (e) { throw new ErrorEjecucion(`No se puede usar MIDI: ${(e as Error).message}`); }
          return puerto.salidas();
        },
        mezclar_pista: (nombre: string, volumen: number, lado: number) => { if (motor.bucles.has(nombre)) motor.canal(nombre, volumen, lado); return null; },
        quitar_pista: (codigo: string, pista: number) => cambiarCancion(codigo, (ps) => { ps.splice(pista, 1); }),
        funciones_de: (codigo: string) => funcionesDe(codigo).map(({ nombre, codigo }) => ({ nombre, codigo })),
        meter_funcion(codigo: string, suya: string) { const r = meterFuncion(codigo, suya); if (!r) throw new ErrorEjecucion("Un bloque es una función que no recibe nada"); return r; },
        solo_funcion: soloFuncion,
        bloque_visual: (codigo: string, nombre: string) => bloqueVisual(codigo, nombre) ?? null,
        cambiar_bloque: (codigo: string, nombre: string, nuevo: BloqueVisual) => cambiarBloque(codigo, nombre, nuevo),
        bloque_nuevo: (clase: string, pulsos = 4) => bloqueNuevo(clase === "ritmo" ? "ritmo" : "melodía", pulsos),
        compas_de: pulsosDe,
        cambiar_compas: cambiarPulsos,
        fila_de_ritmo: (muestra: string, pasos: string) => ({ muestra, pasos }),
        nota_puesta: (tono: number, pulso: number, dura: number, fuerza = 1) => ({ tono, pulso, dura, fuerza }),
        llamar_funcion: (codigo: string, nombre: string, nuevo: string) => llamarFuncion(codigo, nombre, nuevo) ?? null,
        async cancion_de_audio(archivo: unknown, alAvanzar: unknown, separar = false) {
          const f = archivoReal(archivo);
          if (!f) throw new ErrorEjecucion("Solo se puede convertir un archivo elegido en la página");
          return oir(await f.arrayBuffer(), f.name.replace(/\.[^.]+$/, ""), alAvanzar, separar);
        },
        async cancion_del_microfono(alAvanzar: unknown, separar = false) {
          if (oyendo) throw new ErrorEjecucion("Ya se está oyendo el micrófono");
          callar();
          let entrada: MediaStream;
          // Lo que hacen los navegadores para que se entienda una voz estropea la música.
          try { entrada = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch (e) {
            throw new ErrorEjecucion((e as Error).name === "NotFoundError" ? "No hay ningún micrófono" : "No hay permiso para usar el micrófono");
          }
          const fuente = audio.ctx.createMediaStreamSource(entrada);
          try {
            await audio.ctx.resume();
            convertirlo = true;
            const g = oyendo = new Grabadora(audio.ctx, fuente), { archivo } = await g.empezar();
            Hilo.alAvanzar?.();
            const reloj = setTimeout(() => g.terminar(), MAX_SEGUNDOS * 1000), oido = await archivo;
            clearTimeout(reloj);
            oyendo = undefined;
            for (const t of entrada.getTracks()) t.stop();
            if (!convertirlo) return null;
            if (!oido) throw new ErrorEjecucion("No se ha oído nada");
            return await oir(await oido.arrayBuffer(), "", alAvanzar, separar);
          } finally { oyendo = undefined; fuente.disconnect(); for (const t of entrada.getTracks()) t.stop(); }
        },
        separador: async () => { const c = carpetaDeMusica(); return c ? ((await c.haySeparador()) ? "listo" : "falta") : null; },
        async descargar_separador(alAvanzar: unknown) {
          const c = carpetaDeMusica();
          if (!c) throw new ErrorEjecucion("Separar los instrumentos solo se puede en la app de escritorio");
          try { await c.descargarSeparador((x) => decir(alAvanzar, x)); } catch (e) { throw new ErrorEjecucion(sinPrefijo(e)); }
          return null;
        },
        dejar_de_oir(convertir = true) { convertirlo = convertir; oyendo?.terminar(); return null; },
        oyendo: segundosOidos,
        carpeta_de_musica: () => carpetaDeMusica()?.carpeta ?? null,
        leer_musica: async (estante: string) => (await carpetaDeMusica()?.leer(estante)) ?? [],
        guardar_musica: (estante: string, nombre: string, codigo: string) => { carpetaDeMusica()?.guardar(estante, nombre, codigo); return null; },
        renombrar_musica: (estante: string, nombre: string, nuevo: string) => { carpetaDeMusica()?.renombrar(estante, nombre, nuevo); return null; },
        borrar_musica: (estante: string, nombre: string) => { carpetaDeMusica()?.borrar(estante, nombre); return null; },
        abrir_carpeta_de_musica: () => { carpetaDeMusica()?.abrir(); return null; },
        al_cambiar_musica(falla: unknown, bloque: unknown) {
          carpetaDeMusica()?.alCambiar(() => piezas.reaccionar!(bloque));
          carpetaDeMusica()?.alFallar((m) => piezas.reaccionar!(falla, m));
          return null;
        },
        nombre_de_nota: nombreDeNota, percusiones, instrumentos,
        ejemplos: () => Object.keys(EJEMPLOS),
        lecciones: () => LECCIONES,
        ejemplo(nombre: string) { if (!Object.hasOwn(EJEMPLOS, nombre)) throw new ErrorEjecucion(`No hay ningún ejemplo que se llame «${nombre}»`); return EJEMPLOS[nombre]; },
        bucles: () => [...motor.bucles.keys()],
        pulso_que_suena: pulsoOido,
        compas_que_suena: () => motor.compas,
        segundo: oido,
        pulso_en: (s: number) => motor.pulsoEn(s),
        segundo_de: (p: number) => motor.segundos(p),
        sonados: () => sonados.map((s) => ({ cuando: s.cuando, duracion: s.duracion, volumen: s.volumen, tono: s.tono ?? null, muestra: s.muestra ?? null, bucle: s.bucle })),
        onda(puntos = 256) {
          const todo = new Float32Array(audio.analizador.fftSize), n = Math.max(2, Math.min(todo.length, Math.floor(puntos)));
          audio.analizador.getFloatTimeDomainData(todo);
          return Array.from({ length: n }, (_, i) => todo[Math.floor((i * (todo.length - 1)) / (n - 1))]);
        },
        campo_de_codigo(nombre: string, valor: string, mal: number[] = [], documento = 0, bloque: unknown) { piezas.poner!("section", montarCampo, { nombre, valor, mal, documento, bloque }); return null; },
        teclear: (antes: string, despues = "") => { if (ultimo) teclear(ultimo, antes, despues); return null; },
        mover_cursor: (letras: number) => { if (ultimo) moverCursor(ultimo, Math.trunc(letras)); return null; },
        deshacer: () => { if (ultimo) { ultimo.focus(); document.execCommand("undo"); } return null; },
        teclado_a_la_vista: () => tecleando,
        ir_a: (linea: number, columna = 1) => { if (ultimo) irA(ultimo, linea, columna); return null; },
      };
    },
  };
}

/** En una página. La app de escritorio llama a crearEnie con lo suyo. */
export const preparar: PrepararPagina = () => ({ bibliotecas: { "ñ/enie": crearEnie() } });
