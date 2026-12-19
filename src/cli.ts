#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compilar, type Entorno, type Programa } from "./nucleo/compilador.ts";
import { dibujarError, ErroresCompilacion, ErrorEnie } from "./nucleo/errores.ts";
import { formatear } from "./nucleo/formateador.ts";
import { correrPruebas } from "./biblioteca/pruebas.ts";
import { esServidor } from "./biblioteca/servidores.ts";
import { cambiarContrasena } from "./contrasena.ts";
import { cargar, localizar } from "./ejecucion/ejecutor.ts";
import { AUSENTES_WEB, crearSitio, prepararPagina, servirSitio, type Compilar } from "./sitio.ts";
import { BIBLIOTECAS, iniciar, pruebas, servidor } from "./terminal.ts";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
const AYUDA = `Ñ ${version}

  enie programa.enie                     ejecuta un programa
  enie revisar programa.enie             busca errores sin ejecutarlo
  enie probar [archivo o carpeta]        pasa las pruebas escritas con ñ/pruebas
  enie formatear [archivo o carpeta]     ordena el código; con --comprobar, solo dice cuál lo necesita
  enie compilar programa.enie [salida]   crea un archivo .mjs que funciona con Node, sin Ñ
  enie web programa.enie [carpeta]       abre una página hecha con ñ/web; con carpeta, la crea para publicarla;
                                         con --puerto=4321 se elige dónde se abre
  enie contraseña datos.db [nombre]      pone otra contraseña a quien la haya olvidado, en un programa con ñ/usuarios`;

const nombre = (id: string) => relative(process.cwd(), id) || id;
const conExtension = (r: string) => (existsSync(r) || r.endsWith(".enie") ? r : `${r}.enie`);
const fuente = (id: string) => (existsSync(id) ? readFileSync(id, "utf8") : undefined);

const entorno: Entorno = {
  leer: fuente,
  resolver: (desde, ruta) => conExtension(resolve(dirname(desde), ruta)),
  firmas: Object.fromEntries(Object.entries(BIBLIOTECAS).map(([n, b]) => [n, b.firmas])),
};

function mostrarError(m: string, modulo?: string, linea?: number, columna?: number, pista?: string) {
  if (!modulo || !linea) { console.error(`Error: ${m}`); return; }
  const codigo = fuente(modulo);
  const e = new ErrorEnie(m, { linea, columna: columna ?? (/\S/.exec(codigo?.split(/\r?\n/)[linea - 1] ?? "")?.index ?? 0) + 1 }, pista);
  e.modulo = nombre(modulo);
  console.error(dibujarError(e, codigo));
}

function mostrarFallo(e: unknown, p: Programa, donde = "") {
  const l = localizar(e, p);
  mostrarError(donde + l.mensaje, l.modulo, l.linea);
  process.exitCode = 1;
}

async function ejecutar(p: Programa, alAcabar?: () => Promise<void>) {
  servidor.carpeta = dirname(p.entrada);
  const cargarModulo = createRequire(p.entrada);
  const externos: Record<string, unknown> = {};
  for (const x of p.externos) {
    if (x === "js") continue;
    const n = x.slice(3);
    try {
      const donde = n.startsWith("node:") ? n : pathToFileURL(cargarModulo.resolve(n)).href;
      externos[x] = donde.startsWith("file:node:") ? await import(n) : await import(donde);
    } catch (e) { console.error(`Error: no se pudo cargar el módulo de JavaScript "${n}": ${(e as Error).message}`); process.exitCode = 1; return; }
  }
  await iniciar(cargar(p), externos, p.bibliotecas.includes("ñ/motor"), (e, bucle) => mostrarFallo(e, p, bucle && `en «${bucle}»: `), alAcabar);
}

/** Los programas de una carpeta, o el propio archivo si se indica uno. */
function programas(ruta: string): string[] {
  if (statSync(ruta).isFile()) return [ruta];
  return readdirSync(ruta, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "es")).flatMap((x) => {
    const r = join(ruta, x.name);
    if (x.isDirectory()) return x.name === "node_modules" || x.name.startsWith(".") ? [] : programas(r);
    return x.isFile() && x.name.endsWith(".enie") ? [r] : [];
  });
}
/** Da formato y devuelve si todo estaba, o ha quedado, en orden. */
function ordenar(ruta: string, soloComprobar: boolean): boolean {
  let cambian = 0, mal = 0;
  for (const a of programas(ruta)) {
    try {
      // Si no es UTF-8, leerlo y volver a escribirlo lo estropearía.
      const antes = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(a));
      const lf = formatear(antes), despues = antes.includes("\r\n") ? lf.replaceAll("\n", "\r\n") : lf;
      if (antes === despues) continue;
      cambian++;
      console.log(nombre(a));
      if (!soloComprobar) writeFileSync(a, despues);
    } catch (e) {
      mal++;
      if (e instanceof ErrorEnie) mostrarError(e.message, a, e.posicion.linea, e.posicion.columna, e.pista);
      else console.error(`${nombre(a)}: ${e instanceof TypeError ? "no está en UTF-8" : (e as Error).message}`);
    }
  }
  const cuantos = `${cambian} ${cambian === 1 ? "archivo" : "archivos"}`;
  console.log(!cambian ? (mal ? "No he cambiado nada" : "Todo está en orden") : soloComprobar ? `Falta dar formato a ${cuantos}` : `He dado formato a ${cuantos}`);
  return !mal && !(soloComprobar && cambian);
}

async function probar(ruta: string) {
  const usaPruebas = (a: string) => /^\s*usar\b.*"ñ\/pruebas"/m.test(fuente(a)!.normalize("NFC"));
  const archivos = statSync(ruta).isFile() ? [ruta] : programas(ruta).filter(usaPruebas);
  let bien = 0, mal = 0;
  for (const a of archivos) {
    console.log(nombre(a));
    pruebas.length = 0;
    try {
      const p = compilar(a, entorno);
      await ejecutar(p, async () => {
        const r = await correrPruebas(pruebas, a, (n, e) => {
          console.log(`  ${e === undefined ? "✓" : "✗"} ${n}`);
          if (e !== undefined) mostrarFallo(e, p);
        });
        bien += r.bien;
        mal += r.mal;
      });
    } catch (e) { mostrarErrores(e); }
  }
  if (!bien && !mal) { console.log(archivos.length ? "No hay ninguna prueba" : `No hay pruebas en ${nombre(ruta)}: se escriben con usar "ñ/pruebas"`); return; }
  console.log(`\n${mal ? `${mal} mal, ` : ""}${bien} bien`);
}

const entornoWeb: Entorno = { ...entorno, firmas: Object.fromEntries(Object.entries(entorno.firmas).filter(([n]) => !AUSENTES_WEB[n] && n !== "ñ/motor_osc" && n !== "ñ/motor_usuarios")), ausentes: AUSENTES_WEB };
const compilarWeb = (entrada: string): Compilar => () => {
  try { return { programa: compilar(entrada, entornoWeb, { vigilar: true }) }; } catch (e) {
    if (!(e instanceof ErroresCompilacion)) throw e;
    return { errores: e.errores.map((x) => { x.modulo = nombre(x.modulo); return dibujarError(x, fuente(resolve(x.modulo))); }).join("\n\n") };
  }
};
servidor.pagina = async (programa, app) => {
  const r = conExtension(programa);
  if (!existsSync(r)) throw new Error(`No encuentro la página ${nombre(r)}`);
  return prepararPagina(compilarWeb(r), app, false);
};

async function web(entrada: string, carpeta?: string) {
  if (carpeta !== undefined) {
    try { await crearSitio(compilar(entrada, entornoWeb), resolve(carpeta)); console.log(`Página creada en ${nombre(resolve(carpeta))}`); } catch (e) { mostrarErrores(e); }
    return;
  }
  const abierta = await servirSitio(compilarWeb(entrada), dirname(entrada), puerto);
  console.log(`${nombre(entrada)}: http://localhost:${abierta.puerto}\nSe recarga al guardar. Para terminar, Ctrl + C`);
}

function mostrarErrores(e: unknown) {
  if (!(e instanceof ErroresCompilacion)) throw e;
  e.errores.forEach((x, i) => { if (i) console.error(); mostrarError(x.message, x.modulo, x.posicion.linea, x.posicion.columna, x.pista); });
  process.exitCode = 1;
}

async function crearArchivo(p: Programa, salida: string) {
  const { build } = await import("esbuild");
  const externos = p.externos.filter((x) => x !== "js");
  const codigo = `
import { iniciar } from "./terminal.ts";
${externos.map((x, i) => `import * as x${i} from ${JSON.stringify(x.slice(3))};`).join("\n")}
await iniciar([
${p.modulos.map((m, i) => `[${JSON.stringify(`m${i}:${m.id}`)}, function* ($, $m) {\n${m.codigo}\n}]`).join(",\n")}
], { ${externos.map((x, i) => `${JSON.stringify(x)}: x${i}`).join(", ")} }, ${p.bibliotecas.includes("ñ/motor")});
`.replace(/"m\d+:((?:[^"\\]|\\.)*)"/g, '"$1"');
  await build({
    stdin: { contents: codigo, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: "js" },
    bundle: true, format: "esm", platform: "node", packages: "external", charset: "utf8", outfile: salida, logLevel: "error",
  });
  console.log(`Creado ${nombre(salida)}`);
}

const args = process.argv.slice(2).filter((a) => a !== "--comprobar" && !a.startsWith("--puerto=")), soloComprobar = process.argv.includes("--comprobar");
const puerto = Number(process.argv.find((a) => a.startsWith("--puerto="))?.slice(9) ?? process.env.PORT ?? 4300);
if (!(Number.isInteger(puerto) && puerto >= 0 && puerto <= 65535)) { console.error("Error: el puerto tiene que ser un número entre 0 y 65535"); process.exit(1); }
const orden = ["ejecutar", "revisar", "compilar", "probar", "formatear", "web", "contraseña"].includes(args[0]?.normalize("NFC")) ? args.shift()!.normalize("NFC") : "ejecutar";
if (orden === "probar" || orden === "formatear") args[0] ??= ".";
if (!args.length || args[0] === "--ayuda" || args[0] === "--help") console.log(AYUDA);
else if (orden === "contraseña") {
  const virtual = resolve("contraseña.enie"), conEste = (codigo: string): Entorno => ({ ...entorno, leer: (id) => (id === virtual ? codigo : fuente(id)) });
  try {
    await cambiarContrasena(esServidor(args[0]) ? args[0] : resolve(args[0]), args[1], { entrada: process.stdin, salida: process.stdout }, (codigo) => ejecutar(compilar(virtual, conEste(codigo))));
  } catch (e) { console.error(`Error: ${(e as Error).message}`); process.exitCode = 1; }
} else {
  const entrada = resolve(args[0]);
  if (!existsSync(entrada)) { console.error(`Error: no encuentro el archivo ${args[0]}`); process.exit(1); }
  if (orden === "probar") await probar(entrada);
  else if (orden === "formatear") { if (!ordenar(entrada, soloComprobar)) process.exitCode = 1; }
  else if (orden === "web") await web(entrada, args[1]);
  else try {
    const p = compilar(entrada, entorno);
    if (orden === "revisar") console.log("Todo bien: no hay errores");
    else if (orden === "compilar") await crearArchivo(p, resolve(args[1] ?? entrada.replace(/(\.enie)?$/, ".mjs")));
    else await ejecutar(p);
  } catch (e) { mostrarErrores(e); }
}
