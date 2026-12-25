import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { construir } from "../construir.ts";
import type { Programa } from "../nucleo/compilador.ts";
import type { Paquete } from "../paquete.ts";
import { sinTildes } from "../nucleo/lexico.ts";
import { codigoDePrograma, crearSitio, necesitaNode, type PaginasHechas } from "../sitio.ts";

/** La orden «enie app»: hace una app de escritorio con una página o un servidor escritos en Ñ, para el sistema en que se crea. */

export interface OpcionesApp { nombre?: string; version?: string; instalador: boolean }

const aqui = fileURLToPath(new URL(".", import.meta.url)), requerir = createRequire(import.meta.url);
/** Para archivos e identificadores, que no admiten cualquier letra: «Mi Peña» es «mi-pena». */
export const llano = (s: string) => sinTildes(s).toLowerCase().replaceAll("ñ", "n").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "app";
/** Cómo se llama la app: lo que se diga o, si no, como el archivo. */
export function tituloDe(p: Programa, nombre?: string): string {
  const suelto = basename(p.entrada).replace(/\.enie$/i, "").replaceAll("_", " ");
  return nombre ?? `${suelto[0].toUpperCase()}${suelto.slice(1)}`;
}
/** Su dibujo, en publico/icono.png, o el de Ñ. */
export function iconoDe(p: Programa): string {
  const suyo = join(dirname(p.entrada), "publico", "icono.png");
  return existsSync(suyo) ? suyo : join(aqui, "icono.png");
}
/** Un puerto propio para cada app, siempre el mismo. */
const puertoDe = (s: string) => 20_000 + [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 20_000, 7);

/** Si se puede sustituir: solo lo que parece una app hecha antes. */
const esApp = (ruta: string) => existsSync(join(ruta, "resources", "app.asar")) || existsSync(join(ruta, "Contents", "Resources", "app.asar"));

/** Prepara en `carpeta` lo que Electron necesita. Aparte, para poder abrirla sin empaquetar. */
export async function prepararApp(p: Programa, paquetes: readonly Paquete[], paginas: PaginasHechas, carpeta: string, { nombre, version = "1.0.0" }: Pick<OpcionesApp, "nombre" | "version"> = {}): Promise<{ titulo: string; id: string }> {
  const servidor = p.bibliotecas.includes("ñ/servidor"), titulo = tituloDe(p, nombre), id = llano(titulo), origen = dirname(p.entrada);
  mkdirSync(carpeta, { recursive: true });
  const APP = { titulo, node: !servidor && necesitaNode(p), servidor, puerto: puertoDe(id) };
  await construir({ entryPoints: [join(aqui, "principal.ts")], outfile: join(carpeta, "principal.cjs"), bundle: true, format: "cjs", platform: "node", external: ["electron"], charset: "utf8", define: { APP: JSON.stringify(APP) }, logLevel: "error" });
  if (servidor) {
    await construir({
      stdin: { contents: codigoDePrograma(p, paquetes, paginas, true), resolveDir: origen, loader: "js" },
      bundle: true, format: "esm", platform: "node", external: ["electron", "pg-native"], charset: "utf8", outfile: join(carpeta, "programa.mjs"), logLevel: "error",
      // Muchas librerías usan «require», que en un módulo no existe.
      banner: { js: 'import { createRequire as $requerir } from "node:module"; const require = $requerir(import.meta.url);' },
    });
    for (const c of paginas.carpetas) if (existsSync(join(origen, c))) cpSync(join(origen, c), join(carpeta, c), { recursive: true });
  } else await crearSitio(p, paquetes, join(carpeta, "pagina"), true);
  cpSync(iconoDe(p), join(carpeta, "icono.png"));
  writeFileSync(join(carpeta, "package.json"), JSON.stringify({ name: id, productName: titulo, version, description: titulo, author: titulo, main: "principal.cjs" }, null, 2));
  return { titulo, id };
}

/** Crea la app en `salida` y devuelve dónde ha quedado cada cosa. */
export async function crearApp(p: Programa, paquetes: readonly Paquete[], paginas: PaginasHechas, salida: string, opciones: OpcionesApp): Promise<string[]> {
  let cli: string, electron: string;
  try { cli = requerir.resolve("electron-builder/cli.js"); electron = dirname(requerir.resolve("electron/package.json")); } catch { throw new Error("para crear apps hacen falta Electron y electron-builder: hazlo desde la carpeta del proyecto de Ñ, tras «npm install»"); }
  const dist = join(electron, "dist");
  if (!existsSync(dist)) throw new Error("falta descargar Electron: npx install-electron");

  mkdirSync(salida, { recursive: true });
  // En la misma carpeta, para que al acabar baste con cambiarlo de sitio.
  const obra = mkdtempSync(join(salida, ".creando-"));
  try {
    const carpeta = join(obra, "app"), hecho = join(obra, "hecho"), { titulo, id } = await prepararApp(p, paquetes, paginas, carpeta, opciones);
    const { version } = requerir("electron/package.json") as { version: string }, destino = process.platform === "win32" ? "nsis" : process.platform === "darwin" ? "dmg" : "AppImage";
    const config = {
      appId: `es.enie.app.${id.replaceAll("-", "")}`, productName: titulo, artifactName: `${id}-\${version}-\${os}-\${arch}.\${ext}`, electronVersion: version, electronDist: dist, electronLanguages: ["es", "en-US", "en"],
      // Que nadie pueda usar la app para ejecutar otra cosa en su nombre.
      electronFuses: { runAsNode: false, enableNodeOptionsEnvironmentVariable: false, enableNodeCliInspectArguments: false, onlyLoadAppFromAsar: true },
      directories: { output: hecho, buildResources: carpeta }, files: ["**/*"], icon: "icono.png", npmRebuild: false,
      win: { target: destino === "nsis" ? ["nsis"] : [], executableName: id }, nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, language: "3082" },
      // Mac guarda las letras con tilde en dos partes, y el nombre tiene que estar escrito igual que los archivos.
      mac: { target: ["dmg"], identity: "-", hardenedRuntime: false, extendInfo: { CFBundleName: titulo.normalize("NFD") } },
      linux: { target: ["AppImage"], executableName: id, category: "Utility" },
    };
    const conf = join(obra, "config.json");
    writeFileSync(conf, JSON.stringify(config));
    await new Promise<void>((bien, mal) => execFile(process.execPath, [cli, "--projectDir", carpeta, "--config", conf, "--publish", "never", ...(opciones.instalador ? [] : ["--dir"])], { maxBuffer: 1e8 }, (e, dicho, error) => (e ? mal(new Error(`no se ha podido crear la app:\n${`${dicho}${error}`.trim().split("\n").slice(-15).join("\n")}`)) : bien())));

    const dejar = (de: string, a: string) => {
      const final = join(salida, a);
      if (existsSync(final)) {
        if (!esApp(final) && !opciones.instalador) throw new Error(`ya hay algo que se llama «${a}» en esa carpeta: elige otra`);
        rmSync(final, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
      }
      renameSync(de, final);
      return final;
    };
    if (opciones.instalador) return readdirSync(hecho).filter((f) => /\.(exe|dmg|AppImage)$/.test(f)).map((f) => dejar(join(hecho, f), f));
    const suelta = readdirSync(hecho).find((f) => /^(win|mac|linux)/.test(f))!, entera = join(hecho, suelta);
    const paquete = process.platform === "darwin" ? readdirSync(entera).find((f) => f.endsWith(".app")) : undefined;
    return [paquete ? dejar(join(entera, paquete), paquete) : dejar(entera, titulo)];
  } finally { rmSync(obra, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
}
