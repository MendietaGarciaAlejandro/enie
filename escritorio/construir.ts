import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, type BuildOptions } from "esbuild";
import { matematicas, tiempo } from "../src/biblioteca/comun.ts";
import { FIRMAS_ENIE } from "../src/biblioteca/enie.ts";
import { crearWeb } from "../src/biblioteca/web.ts";
import { compilar } from "../src/nucleo/compilador.ts";
import { dibujarError, ErroresCompilacion } from "../src/nucleo/errores.ts";
import { comoCodigo } from "../src/sitio.ts";
import { FIRMAS_ESCRITORIO } from "./firmas.ts";

const raiz = fileURLToPath(new URL("..", import.meta.url)), salida = `${raiz}construido/`;

rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });
cpSync(`${raiz}interfaz/publico/estilo.css`, `${salida}estilo.css`);
cpSync(`${raiz}escritorio/icono.png`, `${salida}icono.png`);

// Solo se ejecuta código de la app y el de los programas de Ñ («unsafe-eval»).
const reglas = "default-src 'self'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src *; object-src 'none'";
writeFileSync(`${salida}index.html`, `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${reglas}">
<title>Ñ en vivo</title>
</head>
<body>
<script src="pantalla.js"></script>
</body>
</html>
`);

/** La interfaz, escrita en Ñ, como código de JavaScript. */
function interfaz(): string {
  const entrada = resolve(raiz, "interfaz/escritorio.enie"), leer = (id: string) => (existsSync(id) ? readFileSync(id, "utf8") : undefined);
  try {
    return comoCodigo(compilar(entrada, {
      leer, resolver: (desde, r) => resolve(dirname(desde), r.endsWith(".enie") ? r : `${r}.enie`),
      firmas: { "ñ/web": crearWeb({ fallar() {} }).firmas, "ñ/enie": FIRMAS_ENIE, "ñ/escritorio": FIRMAS_ESCRITORIO, "ñ/matematicas": matematicas.firmas, "ñ/tiempo": tiempo.firmas },
    }));
  } catch (e) {
    if (!(e instanceof ErroresCompilacion)) throw e;
    for (const x of e.errores) console.error(dibujarError(x, leer(x.modulo)));
    process.exit(1);
  }
}

const comun = { bundle: true, minify: true, platform: "node", external: ["electron", "pg-native"], charset: "utf8", target: "es2024" } satisfies BuildOptions;
await Promise.all([
  build({ ...comun, entryPoints: [`${raiz}escritorio/principal.ts`], outfile: `${salida}principal.cjs`, format: "cjs" }),
  build({ ...comun, entryPoints: [`${raiz}escritorio/red.ts`], outfile: `${salida}red.cjs`, format: "cjs" }),
  build({
    ...comun, outfile: `${salida}pantalla.js`, format: "iife",
    stdin: { contents: `import { abrirVentana } from "./pantalla.ts";\nabrirVentana(${interfaz()});`, resolveDir: `${raiz}escritorio`, loader: "js" },
  }),
]);
