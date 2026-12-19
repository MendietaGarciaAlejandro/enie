#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compilar, type Entorno, type Programa } from "./nucleo/compilador.ts";
import { dibujarError, ErroresCompilacion, ErrorEnie } from "./nucleo/errores.ts";
import { correrPruebas } from "./biblioteca/pruebas.ts";
import { cargar, localizar } from "./ejecucion/ejecutor.ts";
import { BIBLIOTECAS, iniciar, pruebas } from "./terminal.ts";

const AYUDA = `Ñ 0.1

  enie programa.enie                     ejecuta un programa
  enie revisar programa.enie             busca errores sin ejecutarlo
  enie probar [archivo o carpeta]        pasa las pruebas escritas con ñ/pruebas
  enie compilar programa.enie [salida]   crea un archivo .mjs que funciona con Node, sin Ñ`;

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
  await iniciar(cargar(p), externos, p.bibliotecas.includes("ñ/musica"), (e, bucle) => mostrarFallo(e, p, bucle && `en «${bucle}»: `), alAcabar);
}

/** Los archivos de una carpeta que usan ñ/pruebas. */
function conPruebas(ruta: string): string[] {
  if (statSync(ruta).isFile()) return [ruta];
  return readdirSync(ruta, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "es")).flatMap((x) => {
    const r = join(ruta, x.name);
    if (x.isDirectory()) return x.name === "node_modules" || x.name.startsWith(".") ? [] : conPruebas(r);
    return x.isFile() && x.name.endsWith(".enie") && /^\s*usar\b.*"ñ\/pruebas"/m.test(readFileSync(r, "utf8").normalize("NFC")) ? [r] : [];
  });
}
async function probar(ruta: string) {
  const archivos = conPruebas(ruta);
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
], { ${externos.map((x, i) => `${JSON.stringify(x)}: x${i}`).join(", ")} }, ${p.bibliotecas.includes("ñ/musica")});
`.replace(/"m\d+:((?:[^"\\]|\\.)*)"/g, '"$1"');
  await build({
    stdin: { contents: codigo, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: "js" },
    bundle: true, format: "esm", platform: "node", packages: "external", charset: "utf8", outfile: salida, logLevel: "error",
  });
  console.log(`Creado ${nombre(salida)}`);
}

const args = process.argv.slice(2);
const orden = ["ejecutar", "revisar", "compilar", "probar"].includes(args[0]) ? args.shift()! : "ejecutar";
if (orden === "probar") args[0] ??= ".";
if (!args.length || args[0] === "--ayuda" || args[0] === "--help") console.log(AYUDA);
else {
  const entrada = resolve(args[0]);
  if (!existsSync(entrada)) { console.error(`Error: no encuentro el archivo ${args[0]}`); process.exit(1); }
  if (orden === "probar") await probar(entrada);
  else try {
    const p = compilar(entrada, entorno);
    if (orden === "revisar") console.log("Todo bien: no hay errores");
    else if (orden === "compilar") await crearArchivo(p, resolve(args[1] ?? entrada.replace(/(\.enie)?$/, ".mjs")));
    else await ejecutar(p);
  } catch (e) { mostrarErrores(e); }
}
