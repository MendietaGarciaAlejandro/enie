import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import { Hilo } from "../ejecucion/hilos.ts";
import { aJson, deJson } from "./red.ts";

/** ñ/servidor: programas que atienden peticiones de páginas y de otros programas. Necesita Node. */

export interface EntornoServidor {
  /** Desde dónde se cuentan las rutas: la carpeta del programa. */
  carpeta: string;
  fallar(e: unknown): void;
  /** Crea una página escrita en Ñ; solo lo sabe hacer la orden «enie». */
  pagina?(programa: string, app: string): Promise<{ html: string; js: string }>;
  /** En un programa compilado, las páginas que ya van hechas dentro, por su ruta y su programa. */
  paginas?: Record<string, { html: string; js: string }>;
  /** Dentro de una app, el servidor es solo para su ventana: usa este puerto, y le dice cuál ha sido. La clave solo la sabe ella. */
  app?: { puerto: number; clave: string; abierto(puerto: number): void };
}

const MAX_CUERPO = 5 * 1024 * 1024;
const TIPOS: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".pdf": "application/pdf", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".woff2": "font/woff2",
};

/** Lo que se contesta. */
class Respuesta {
  estado: number; contenido: unknown; tipo?: string; cabeceras: Record<string, string>;
  constructor(estado: number, contenido: unknown, tipo?: string, cabeceras: Record<string, string> = {}) { this.estado = estado; this.contenido = contenido; this.tipo = tipo; this.cabeceras = cabeceras; }
}
/** Algo mal en lo que se ha pedido, y no en el programa. */
class MalPedido extends ErrorEjecucion { estado: number; constructor(estado: number, motivo: string) { super(motivo); this.estado = estado; } }
const rechazo = (estado: number, motivo: string) => new Respuesta(estado, { error: motivo });

/** Un archivo de una carpeta, sin dejar salir de ella ni enseñar los ocultos. */
export async function archivoDe(carpeta: string, trozos: string[]): Promise<((res: ServerResponse) => void) | undefined> {
  if (trozos.some((t) => t.startsWith(".") || /[\\/:\0]/.test(t))) return;
  let archivo = join(carpeta, ...trozos);
  if (!`${normalize(archivo)}${sep}`.startsWith(`${normalize(carpeta)}${sep}`)) return;
  try {
    let s = await stat(archivo);
    if (s.isDirectory()) s = await stat(archivo = join(archivo, "index.html"));
    // Se mira otra vez con su nombre de verdad: en Windows, «.secreto» también se puede llamar «SECRET~1», y un enlace puede llevar fuera.
    const real = relative(await realpath(carpeta), await realpath(archivo));
    if (isAbsolute(real) || real.split(sep).some((t) => t.startsWith("."))) return;
    const tipo = TIPOS[extname(archivo).toLowerCase()] ?? "application/octet-stream";
    return (res) => {
      res.writeHead(200, { "content-type": /^text|json/.test(tipo) ? `${tipo}; charset=utf-8` : tipo, "content-length": s.size });
      if (res.req.method === "HEAD") res.end(); else createReadStream(archivo).on("error", () => res.destroy()).pipe(res);
    };
  } catch { return; }
}

type Atender = (pet: IncomingMessage, ruta: string, partes: Record<string, string>, url: URL) => Promise<Respuesta | ((res: ServerResponse) => void)>;
interface Ruta { metodo: string; trozos: string[]; resto: boolean; atender: Atender }

export const trocear = (ruta: string) => ruta.split("/").filter(Boolean);
/** Las partes con nombre, como «:id», si la ruta encaja. */
function encaja(r: Ruta, trozos: string[]): Record<string, string> | undefined {
  if (r.resto ? trozos.length < r.trozos.length : trozos.length !== r.trozos.length) return;
  const partes: Record<string, string> = Object.create(null);
  for (const [i, t] of r.trozos.entries()) if (t.startsWith(":")) partes[t.slice(1)] = trozos[i]; else if (t !== trozos[i]) return;
  return partes;
}

async function leerCuerpo(pet: IncomingMessage): Promise<string> {
  const trozos: Buffer[] = [];
  let n = 0;
  for await (const t of pet as AsyncIterable<Buffer>) { n += t.length; if (n > MAX_CUERPO) throw new MalPedido(413, "Lo que se manda ocupa demasiado"); trozos.push(t); }
  return Buffer.concat(trozos).toString("utf8");
}

/**
 * Para las páginas hechas en Ñ: solo se ejecuta su propio programa, aunque alguien consiga meter código en un texto.
 * «unsafe-eval» es por cómo se cargan los programas al ejecutarlos con la orden «enie»; y «blob:», por el reloj de la música.
 */
const SOLO_SU_PROGRAMA = "script-src 'self' 'unsafe-eval' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'";
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function crearServidor(entorno: () => EntornoServidor): Biblioteca {
  return {
    firmas: `
/* Lo que alguien ha pedido. */
estructura Petición {
  método: Texto
  /* Sin barras de más ni al final: «//notas/» llega como «/notas». */
  ruta: Texto
  /* Lo que va tras «?» en la dirección. */
  consulta: Mapa<Texto>
  cabeceras: Mapa<Texto>
  cuerpo: Texto
  /* Desde qué equipo llega. */
  equipo: Texto
  /* Un trozo de la ruta: en «GET /tareas/:id», parte("id"). */
  función parte(nombre: Texto): Texto
  /* Lo que se ha mandado en JSON, como listas, mapas y números. */
  función datos(): Cualquiera
}
estructura Respuesta {
  estado: Número
}
/* atender("GET /tareas") { p => … }. Lo que devuelve el bloque es la respuesta: un texto, o cualquier otra cosa en JSON. */
función atender(que: Texto, bloque: (Petición) => Cualquiera)
/* Se ejecuta antes de atender cualquier petición, exista o no. Si devuelve una respuesta, es la que se da: así se cierra el paso. */
función antes_de_atender(bloque: (Petición) => Respuesta?)
/* Una Respuesta a medida */
función responder(contenido: Cualquiera, estado: Número = 200, tipo: Texto? = nulo, cabeceras: Mapa<Texto>? = nulo): Respuesta
/* Contesta con un error: devolver rechazar(404, "No existe") */
función rechazar(estado: Número, motivo: Texto): Respuesta
/* Manda a otra dirección */
función redirigir(dirección: Texto): Respuesta
/* Los archivos de una carpeta, como la que crea «enie web». */
función servir_carpeta(ruta: Texto, carpeta: Texto)
/* Una página escrita en Ñ con ñ/web. */
función servir_página(ruta: Texto, programa: Texto)
/* Empieza a atender. Con «red», también a otros equipos. */
suspende función escuchar(puerto: Número = 8080, red: Lógico = falso)
`,
    crear: ($) => {
      const rutas: Ruta[] = [], desde = (r: string) => resolve(entorno().carpeta, r);
      const anadir = (metodo: string, ruta: string, resto: boolean, atender: Atender) => {
        if (!ruta.startsWith("/")) throw new ErrorEjecucion(`Una ruta empieza por «/»: "/${ruta}"`);
        rutas.push({ metodo, trozos: trocear(ruta), resto, atender });
      };
      const antes: unknown[] = [];
      /** Lo que reciben los bloques. El cuerpo solo se puede leer una vez, y puede hacer falta en varios. */
      const cuerpos = new WeakMap<IncomingMessage, Promise<string>>();
      const peticion = async (pet: IncomingMessage, ruta: string, partes: Record<string, string>, url: URL) => {
        let leyendo = cuerpos.get(pet);
        if (!leyendo) cuerpos.set(pet, leyendo = leerCuerpo(pet));
        const cuerpo = await leyendo, mapa = (x: Iterable<[string, string]>) => $.mapa([...x]);
        return {
          metodo: pet.method!, ruta, cuerpo, equipo: pet.socket.remoteAddress ?? "", consulta: mapa(url.searchParams),
          cabeceras: mapa(Object.entries(pet.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : v ?? ""])),
          parte(n: string) { if (!(n in partes)) throw new ErrorEjecucion(`La ruta no tiene «:${n}»`); return partes[n]; },
          datos() { try { return deJson($, cuerpo); } catch { throw new MalPedido(400, cuerpo ? "Lo que se ha mandado no es JSON" : "No se ha mandado nada"); } },
        };
      };
      const deCarpeta = (carpeta: string, saltar: number): Atender => async (_, __, ___, url) => (await archivoDe(carpeta, trocear(url.pathname).map(decodeURIComponent).slice(saltar))) ?? rechazo(404, "No existe");

      const contestar = (res: ServerResponse, r: Respuesta) => {
        const { contenido, estado, tipo, cabeceras } = r, nada = contenido == null;
        const cuerpo = nada ? "" : typeof contenido === "string" ? contenido : aJson($, contenido);
        res.writeHead(nada && estado === 200 ? 204 : estado, {
          // Puede llevar datos de quien lo pide: no se guardan en el navegador ni por el camino, salvo que se diga otra cosa.
          "cache-control": "no-store",
          ...(nada ? {} : { "content-type": tipo ?? (typeof contenido === "string" ? "text/plain; charset=utf-8" : "application/json; charset=utf-8") }), ...cabeceras,
        }).end(res.req.method === "HEAD" ? undefined : cuerpo);
      };
      const resolver = async (pet: IncomingMessage, red: boolean): ReturnType<Atender> => {
        const host = pet.headers.host ?? "";
        // Otra página abierta en el mismo navegador no puede usar este servidor en nombre de quien la visita.
        if (!red && !LOCAL.test(host)) return rechazo(403, "Este servidor solo atiende a su propio equipo");
        // Al equipo llegan también otros programas, y otras personas que tengan cuenta en él.
        if (!red && entorno().app && pet.headers["x-enie-app"] !== entorno().app!.clave) return rechazo(403, "Este servidor solo atiende a su app");
        const { origin } = pet.headers;
        if (origin && !/^(GET|HEAD|OPTIONS)$/.test(pet.method!) && URL.parse(origin)?.host !== host) return rechazo(403, "La petición viene de otra página");
        const url = URL.parse(pet.url!, "http://local");
        let trozos: string[];
        try { trozos = trocear(url!.pathname).map(decodeURIComponent); } catch { return rechazo(400, "La dirección no se entiende"); }
        const metodo = pet.method === "HEAD" ? "GET" : pet.method!;
        // La misma que se usa para buscar quién atiende. Si no, con «/.//privado» se esquivaría a quien vigile lo que empieza por «/privado».
        const ruta = `/${trozos.map((t) => t.replaceAll("/", "%2F")).join("/")}`;
        for (const b of antes) {
          const r = await new Hilo($.llamar(b, await peticion(pet, ruta, {}, url!)), {}).iniciar().fin;
          if (r instanceof Respuesta) return r;
          if (r != null) throw new ErrorEjecucion("antes_de_atender tiene que devolver una respuesta, como rechazar(401, …), o nulo");
        }
        let otroMetodo = false;
        for (const r of rutas) {
          const partes = encaja(r, trozos);
          if (!partes) continue;
          if (r.metodo === metodo) return r.atender(pet, ruta, partes, url!);
          otroMetodo = true;
        }
        return otroMetodo ? rechazo(405, `No se puede usar ${metodo} aquí`) : rechazo(404, "No existe");
      };

      return {
        atender(que: string, bloque: unknown) {
          const m = /^\s*(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)\s*$/i.exec(que);
          if (!m) throw new ErrorEjecucion(`«${que}» no se entiende: escribe el método y la ruta, como "GET /tareas" o "POST /tareas/:id"`);
          anadir(m[1].toUpperCase(), m[2], false, async (pet, ruta, partes, url) => {
            const r = await new Hilo($.llamar(bloque, await peticion(pet, ruta, partes, url)), {}).iniciar().fin;
            return r instanceof Respuesta ? r : new Respuesta(200, r);
          });
          return null;
        },
        antes_de_atender: (bloque: unknown) => { antes.push(bloque); return null; },
        responder: (contenido: unknown, estado = 200, tipo: string | null = null, cabeceras: Record<string, string> | null = null) => new Respuesta(estado, contenido, tipo ?? undefined, { ...cabeceras }),
        rechazar: (estado: number, motivo: string) => { if (!(estado >= 400 && estado <= 599)) throw new ErrorEjecucion("Para rechazar, el estado va de 400 a 599"); return rechazo(estado, motivo); },
        redirigir: (a: string) => new Respuesta(303, null, undefined, { location: a }),
        servir_carpeta(ruta: string, carpeta: string) { anadir("GET", ruta, true, deCarpeta(desde(carpeta), trocear(ruta).length)); return null; },
        servir_pagina(ruta: string, programa: string) {
          const { paginas } = entorno(), app = `/${[...trocear(ruta), "app.js"].join("/")}`, lista = paginas?.[`${ruta} ${programa}`], pagina = lista ? async () => lista : entorno().pagina;
          if (!pagina) throw new ErrorEjecucion("Al compilar no se ha encontrado esta página: escribe su ruta y su programa entre comillas, en la propia llamada a servir_página");
          let hecha: ReturnType<typeof pagina> | undefined;
          anadir("GET", ruta, false, async () => { hecha = pagina(desde(programa), app); return new Respuesta(200, (await hecha).html, "text/html; charset=utf-8", { "content-security-policy": SOLO_SU_PROGRAMA }); });
          anadir("GET", app, false, async () => new Respuesta(200, (await (hecha ??= pagina(desde(programa), app))).js, "text/javascript; charset=utf-8"));
          return null;
        },
        escuchar(puerto = 8080, red = false) {
          if (!(Number.isInteger(puerto) && puerto >= 0 && puerto <= 65535)) throw new ErrorEjecucion("El puerto tiene que ser un número entero entre 1 y 65535");
          // Las carpetas, lo último: así no tapan lo que se atiende dentro de ellas.
          rutas.sort((a, b) => Number(a.resto) - Number(b.resto) || (a.resto ? b.trozos.length - a.trozos.length : a.trozos.filter((t) => t.startsWith(":")).length - b.trozos.filter((t) => t.startsWith(":")).length));
          const s = createServer(async (pet, res) => {
            res.setHeader("x-content-type-options", "nosniff");
            // Que otra web no pueda enseñar estas páginas dentro de la suya para que alguien pulse sin saber dónde, ni sepa desde cuál se llega.
            res.setHeader("x-frame-options", "SAMEORIGIN");
            res.setHeader("referrer-policy", "same-origin");
            if (!red) res.setHeader("cross-origin-resource-policy", "same-origin");
            try {
              const r = await resolver(pet, red);
              if (typeof r === "function") r(res); else contestar(res, r);
            } catch (e) {
              if (res.headersSent) { res.destroy(); return; }
              if (e instanceof MalPedido) { contestar(res, rechazo(e.estado, e.mensaje)); return; }
              // Quien pide no tiene por qué saber qué ha fallado por dentro; quien lo programa, sí.
              entorno().fallar(e);
              contestar(res, rechazo(500, "Algo ha fallado en el servidor"));
            }
          });
          const suya = red ? undefined : entorno().app;
          if (suya) {
            return new Promise((bien, mal) => {
              // Si otro programa tiene el suyo, vale cualquiera.
              s.once("error", () => { s.once("error", mal); s.listen(0, "127.0.0.1"); });
              s.once("listening", () => { suya.abierto((s.address() as { port: number }).port); bien(null); });
              s.listen(suya.puerto, "127.0.0.1");
            });
          }
          return new Promise((bien, mal) => {
            s.once("error", (e: NodeJS.ErrnoException) => mal(new ErrorEjecucion(e.code === "EADDRINUSE" ? `El puerto ${puerto} ya está en uso` : e.code === "EACCES" ? `No hay permiso para usar el puerto ${puerto}` : e.message)));
            s.listen(puerto, red ? undefined : "127.0.0.1", () => { console.log(`Atendiendo en http://localhost:${(s.address() as { port: number }).port}`); bien(null); });
          });
        },
      };
    },
  };
}
