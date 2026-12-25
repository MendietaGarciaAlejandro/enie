import { cpSync, existsSync, mkdirSync, readFileSync, statSync, watch, writeFileSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { archivoDe, trocear } from "./biblioteca/http.ts";
import { construir } from "./construir.ts";
import type { Entorno, Programa } from "./nucleo/compilador.ts";
import { enPagina, enTerminal, SOLO_FUERA, type Paquete } from "./paquete.ts";

/** La orden «enie web»: enseña una página escrita en Ñ mientras se hace, o la crea para publicarla. */

const AUSENTES: Record<string, string> = {
  "ñ/archivos": SOLO_FUERA, "ñ/datos": SOLO_FUERA, "ñ/servidor": SOLO_FUERA, "ñ/usuarios": SOLO_FUERA, "ñ/pruebas": "Las pruebas se pasan con «enie probar»",
};
/** Las del lenguaje que están en JavaScript y sí se pueden usar en una página. */
const EN_PAGINA = ["ñ/matematicas", "ñ/tiempo", "ñ/red", "ñ/web"];
/** Lo que una página solo puede usar dentro de una app. */
const SOLO_EN_APP = ["ñ/archivos", "ñ/datos"];

/** De lo que hay en la terminal, lo que se puede usar en una página. La de una app llega también a los archivos del equipo. */
export function entornoDePagina(terminal: Entorno, paquetes: readonly Paquete[], enApp = false): Entorno {
  const hay = [...EN_PAGINA, ...paquetes.flatMap((q) => q.enPagina ?? []), ...(enApp ? SOLO_EN_APP : [])];
  return {
    ...terminal, firmas: Object.fromEntries(hay.map((n) => [n, terminal.firmas[n]])),
    ausentes: Object.fromEntries(Object.entries(Object.assign({}, AUSENTES, ...paquetes.map((q) => q.ausentes)) as Record<string, string>).filter(([n]) => !hay.includes(n))),
  };
}

const escapar = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
const html = (dentro: string, cabecera = "<title>Ñ</title>") => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
${cabecera.trim()}
</head>
<body>
${dentro}
</body>
</html>
`;
const pagina = (app: string, cabecera?: string) => html(`<script src="${app}"></script>`, cabecera);
/** Las imágenes, sonidos y demás archivos de una página van en esta carpeta, junto al programa. */
const PUBLICO = "publico";
/** Lo que verán los buscadores y los chats, que no ejecutan el programa: el título, la descripción y la imagen. */
const CABECERA = "cabecera.html";
/** Recarga la página cuando cambia el programa. */
const RECARGAR = `new EventSource("/cambios").onmessage = () => location.reload();`;

/** Los módulos de un programa como código de JavaScript, para ponerlos dentro de otro. */
export const comoCodigo = (p: Programa): string => `[${sinRutas(p).modulos.map((m) => `[${JSON.stringify(m.id)}, function* ($, $m) {\n${m.codigo}\n}]`).join(",\n")}]`;

export const necesitaNode = (p: Programa): boolean => p.bibliotecas.some((b) => SOLO_EN_APP.includes(b)) || p.externos.some((x) => x !== "js");

const importar = (nombre: string, archivo: string) => `import { preparar as ${nombre} } from ${JSON.stringify(archivo)};\n`;

/** `enApp`: es para la ventana de una app, que puede llegar a los archivos del equipo. */
async function empaquetar(p: Programa, paquetes: readonly Paquete[], desarrollo: boolean, recargar = desarrollo, enApp = false): Promise<string> {
  const externos = p.externos.filter((x) => x !== "js"), aqui = fileURLToPath(new URL(".", import.meta.url));
  const ajenos = externos.map((x, i) => `import * as x${i} from ${JSON.stringify(x.slice(3))};`).join("\n"), suyos = `{ ${externos.map((x, i) => `${JSON.stringify(x)}: x${i}`).join(", ")} }`;
  // La música, por ejemplo, ocupa lo suyo: solo va en las páginas que la usan.
  const usados = enPagina(paquetes, p.bibliotecas), node = enApp && necesitaNode(p);
  const opciones = `{ ${[`partes: [${usados.map((_, i) => `p${i}`).join(", ")}]`, `usadas: ${JSON.stringify(p.bibliotecas)}`, ...(node ? ['mas: { "ñ/archivos": archivos, "ñ/datos": datos }'] : []), ...(desarrollo ? ["programa: p"] : [])].join(", ")} }`;
  // Los archivos que nombra el programa se cuentan desde la carpeta de datos de la app.
  const enSusDatos = node ? `import { archivos, datos } from ${JSON.stringify(join(aqui, "biblioteca/servidor.ts"))};\nprocess.chdir(process.argv.find((a) => a.startsWith("--enie-datos=")).slice(13));\n` : "";
  const codigo = desarrollo
    // Como texto, para que un error pueda decir en qué línea de Ñ está.
    ? `import { cargar } from ${JSON.stringify(join(aqui, "ejecucion/ejecutor.ts"))};\nconst p = ${JSON.stringify(p)};\niniciarWeb(cargar(p), ${suyos}, ${opciones});\n${recargar ? RECARGAR : ""}`
    : `iniciarWeb(${comoCodigo(p)}, ${suyos}, ${opciones});`;
  const r = await construir({
    stdin: { contents: `import { iniciarWeb } from ${JSON.stringify(join(aqui, "navegador.ts"))};\n${usados.map((q, i) => importar(`p${i}`, join(q.carpeta, "navegador.ts"))).join("")}${ajenos}\n${enSusDatos}${codigo}`, resolveDir: dirname(p.entrada), loader: "js" },
    bundle: true, format: "iife", platform: node ? "node" : "browser", external: node ? ["electron", "pg-native"] : [], target: "es2024", minify: !desarrollo, charset: "utf8", write: false, logLevel: "silent",
  });
  return r.outputFiles[0].text;
}

/** Una app solo ejecuta lo que lleva dentro. El editor y algunas librerías sí necesitan crear código sobre la marcha. */
const soloLoSuyo = (p: Programa, paquetes: readonly Paquete[]) => `<meta http-equiv="Content-Security-Policy" content="script-src 'self' blob:${enPagina(paquetes, p.bibliotecas).some((q) => q.creaCodigo) || p.externos.some((x) => x !== "js") ? " 'unsafe-eval'" : ""}; object-src 'none'; base-uri 'none'">`;
/** Crea una carpeta que funciona en cualquier alojamiento de páginas. */
export async function crearSitio(p: Programa, paquetes: readonly Paquete[], carpeta: string, enApp = false, cerrada = enApp): Promise<void> {
  const app = await empaquetar(p, paquetes, false, false, enApp);
  mkdirSync(carpeta, { recursive: true });
  const publico = join(dirname(p.entrada), PUBLICO);
  if (existsSync(publico)) cpSync(publico, carpeta, { recursive: true, filter: (r) => r !== join(publico, CABECERA) });
  const suya = join(publico, CABECERA);
  const cabecera = existsSync(suya) ? readFileSync(suya, "utf8") : "<title>Ñ</title>";
  writeFileSync(join(carpeta, "index.html"), pagina("app.js", cerrada ? `${soloLoSuyo(p, paquetes)}\n${cabecera}` : cabecera));
  writeFileSync(join(carpeta, "app.js"), app);
}
/** Lo publicado no debe contar en qué carpetas de este equipo estaba el programa. */
function sinRutas(p: Programa): Programa {
  const nombres = new Map(p.modulos.filter((m) => !m.id.startsWith("ñ/")).map((m, i) => [m.id, `m${i}`]));
  const cambiar = (s: string) => [...nombres].reduce((t, [de, a]) => t.replaceAll(JSON.stringify(de), JSON.stringify(a)).replaceAll(JSON.stringify(de).slice(1, -1), a), s);
  return { ...p, modulos: p.modulos.map((m) => ({ ...m, id: nombres.get(m.id) ?? m.id, codigo: cambiar(m.codigo) })) };
}

/** Las páginas que sirve un programa, ya hechas, y las carpetas con archivos. */
export interface PaginasHechas { paginas: Record<string, { html: string; js: string }>; carpetas: string[] }
/** Busca los servir_página("/", "pagina.enie") de un programa y las crea. `compilar` hace una, dada su ruta. */
export async function hacerPaginas(p: Programa, paquetes: readonly Paquete[], leer: (id: string) => string | undefined, compilar: (programa: string) => Programa): Promise<PaginasHechas> {
  const r: PaginasHechas = { paginas: {}, carpetas: [] };
  for (const { id } of p.modulos) {
    if (id.startsWith("ñ/")) continue;
    const fuente = leer(id) ?? "";
    for (const [, ruta, programa] of fuente.matchAll(/servir_p[aá]gina\(\s*"([^"{]*)"\s*,\s*"([^"{]*)"/g)) {
      r.paginas[`${ruta} ${programa}`] = { html: pagina(`/${[...trocear(ruta), "app.js"].join("/")}`), js: await empaquetar(compilar(join(dirname(p.entrada), programa)), paquetes, false) };
    }
    for (const [, carpeta] of fuente.matchAll(/servir_carpeta\(\s*"[^"{]*"\s*,\s*"([^"{]*)"/g)) r.carpetas.push(carpeta);
  }
  return r;
}
/** Un programa de Node como código de JavaScript: lo que necesita para funcionar, y él. */
export function codigoDePrograma(p: Programa, paquetes: readonly Paquete[], { paginas }: PaginasHechas, enApp = false): string {
  const externos = p.externos.filter((x) => x !== "js"), aqui = fileURLToPath(new URL(".", import.meta.url));
  const suyo = [...(Object.keys(paginas).length ? [`paginas: ${JSON.stringify(paginas)}`] : []), ...(enApp ? ["carpeta: import.meta.dirname", "app: { puerto: Number(process.env.ENIE_APP_PUERTO), clave: process.env.ENIE_APP_CLAVE, abierto: (puerto) => process.parentPort.postMessage({ puerto }) }"] : [])];
  const usados = enTerminal(paquetes, p.bibliotecas);
  return `import { iniciar${suyo.length ? ", servidor" : ""} } from ${JSON.stringify(join(aqui, "terminal.ts"))};
${usados.map((q, i) => importar(`p${i}`, join(q.carpeta, "terminal.ts"))).join("")}${externos.map((x, i) => `import * as x${i} from ${JSON.stringify(x.slice(3))};`).join("\n")}
${suyo.length ? `Object.assign(servidor, { ${suyo.join(", ")} });` : ""}
await iniciar(${comoCodigo(p)}, { ${externos.map((x, i) => `${JSON.stringify(x)}: x${i}`).join(", ")} }, [${usados.map((_, i) => `p${i}`).join(", ")}]);
`;
}

export type Compilar = () => { programa?: Programa; errores?: string };
/** La página lista para enseñarla, o una que cuenta los errores que tiene. */
export async function prepararPagina(compilar: Compilar, paquetes: readonly Paquete[], app: string, recargar: boolean): Promise<{ html: string; js: string }> {
  const fallo = (s: string) => ({ html: html(`<pre id="enie-error" role="alert" style="white-space:pre-wrap;font:1rem/1.5 ui-monospace,monospace">${escapar(s)}</pre>${recargar ? `<script>${RECARGAR}</script>` : ""}`), js: "" });
  try {
    const { programa, errores } = compilar();
    if (!programa) return fallo(errores!);
    return { html: pagina(app), js: await empaquetar(programa, paquetes, true, recargar) };
    // El programa puede faltar un momento, por ejemplo al cambiar de rama: se dice, y al volver se recarga.
  } catch (e) { return fallo(`No se ha podido crear la página: ${(e as Error).message}`); }
}

/** Sirve la página en este equipo y la recarga al guardar. `errores` son los de compilación, ya escritos para leer. */
export async function servirSitio(compilar: Compilar, paquetes: readonly Paquete[], carpeta: string, puerto: number): Promise<{ servidor: Server; puerto: number }> {
  const abiertas = new Set<ServerResponse>();
  let app: ReturnType<typeof prepararPagina> | undefined;
  /** Lo que se enseña es un error; y ha habido cambios desde que se preparó. */
  let fallida = false, cambiada = false;
  const preparar = async () => {
    cambiada = false;
    const a = await prepararPagina(compilar, paquetes, "app.js", true);
    fallida = !a.js;
    return a;
  };
  const servidor = createServer(async (pet, res) => {
    // Solo se atiende a este equipo por su nombre: así otra página abierta en el navegador no puede hacerse pasar por esta.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(pet.headers.host ?? "")) { res.writeHead(403).end(); return; }
    // Otra página abierta en el navegador no puede llevarse el programa.
    res.setHeader("cross-origin-resource-policy", "same-origin");
    const ruta = new URL(pet.url!, "http://localhost").pathname;
    if (ruta === "/cambios") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" }).write("\n");
      abiertas.add(res);
      // Algo cambió mientras la página se cargaba, cuando aún no podía enterarse.
      if (cambiada) res.write("data: 1\n\n");
      res.on("close", () => abiertas.delete(res));
      return;
    }
    if (ruta !== "/" && ruta !== "/app.js") {
      let trozos: string[] = [];
      try { trozos = trocear(ruta).map(decodeURIComponent); } catch { /* una dirección mal escrita */ }
      const enviar = trozos.length ? await archivoDe(join(carpeta, PUBLICO), trozos) : undefined;
      if (enviar) enviar(res); else res.writeHead(404).end();
      return;
    }
    if (ruta === "/") app = preparar();
    const a = await (app ??= preparar());
    res.writeHead(200, { "content-type": `${ruta === "/" ? "text/html" : "text/javascript"}; charset=utf-8`, "cache-control": "no-store" }).end(ruta === "/" ? a.html : a.js);
  });
  let espera: ReturnType<typeof setTimeout> | undefined;
  const inicio = Date.now(), guardados = new Map<string, number | undefined>();
  /** Windows y Mac avisan también si solo cambian los atributos o la fecha de acceso: recargar entonces perdería lo que hay en la página. */
  const seHaGuardado = (n: string) => {
    const t = statSync(join(carpeta, n), { throwIfNoEntry: false })?.mtimeMs, visto = guardados.has(n), antes = guardados.get(n);
    guardados.set(n, t);
    return visto ? t !== antes : t === undefined || t >= inicio;
  };
  const vigia = watch(carpeta, { recursive: true }, (que, n) => {
    if (!n || n.includes("node_modules") || !(/\.(enie|js|mjs|ts)$/.test(n) || n.startsWith(PUBLICO))) return;
    // Un archivo puede llegar ya hecho de otra carpeta, con su fecha. En Mac no se distingue: cualquier aviso de uno reciente es «rename».
    // Y avisa tarde: un archivo que falta un momento puede estar ya como antes. Si se ve un error, recargar no pierde nada.
    if (!seHaGuardado(n) && !fallida && (que === "change" || process.platform === "darwin")) return;
    cambiada = true;
    // Al guardar llegan varios avisos seguidos.
    clearTimeout(espera);
    espera = setTimeout(() => { for (const r of abiertas) r.write("data: 1\n\n"); }, 60);
  });
  servidor.on("close", () => vigia.close());
  for (;; puerto++) {
    const ocupado = await new Promise<boolean>((bien, mal) => {
      servidor.once("error", (e: NodeJS.ErrnoException) => (e.code === "EADDRINUSE" ? bien(true) : mal(e)));
      servidor.listen(puerto, "127.0.0.1", () => bien(false));
    });
    if (!ocupado) return { servidor, puerto: (servidor.address() as { port: number }).port };
  }
}
