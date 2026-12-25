import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, type BuildOptions } from "esbuild";
import { matematicas, tiempo } from "@enie/lenguaje/biblioteca/comun.ts";
import { FIRMAS_ENIE } from "@enie/estudio/biblioteca/enie.ts";
import { PAQUETES } from "@enie/estudio/paquete.ts";
import { crearWeb } from "@enie/lenguaje/biblioteca/web.ts";
import { compilar } from "@enie/lenguaje/nucleo/compilador.ts";
import { dibujarError, ErroresCompilacion } from "@enie/lenguaje/nucleo/errores.ts";
import type { Programa } from "@enie/lenguaje/nucleo/compilador.ts";
import { comoCodigo, crearSitio } from "@enie/lenguaje/sitio.ts";
import { FIRMAS_ESCRITORIO } from "./firmas.ts";

const raiz = fileURLToPath(new URL("..", import.meta.url)), salida = `${raiz}construido/`;

rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });
cpSync(`${raiz}estudio/paginas/editor/publico/estilo.css`, `${salida}estilo.css`);
cpSync(`${raiz}escritorio/icono.png`, `${salida}icono.png`);
// El motor con el que se separan los instrumentos de un audio. Es de Microsoft, con licencia MIT.
for (const f of ["mjs", "wasm"]) cpSync(`${raiz}node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.${f}`, `${salida}motor/ort-wasm-simd-threaded.${f}`);
cpSync(`${raiz}escritorio/motor-licencia.txt`, `${salida}motor/LICENSE.txt`);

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

writeFileSync(`${salida}sonidos.html`, '<!doctype html><meta charset="utf-8"><title>Sonidos</title><script src="sonidos.js"></script>\n');

/** Las dos pantallas, la del editor y la de Ñ Studio, están escritas en Ñ. */
function compilada(programa: string): Programa {
  const entrada = resolve(raiz, programa), leer = (id: string) => (existsSync(id) ? readFileSync(id, "utf8") : undefined);
  try {
    return compilar(entrada, {
      leer, resolver: (desde, r) => resolve(dirname(desde), r.endsWith(".enie") ? r : `${r}.enie`),
      firmas: { "ñ/web": crearWeb({ fallar() {} }).firmas, "ñ/enie": FIRMAS_ENIE, "ñ/escritorio": FIRMAS_ESCRITORIO, "ñ/matematicas": matematicas.firmas, "ñ/tiempo": tiempo.firmas },
    });
  } catch (e) {
    if (!(e instanceof ErroresCompilacion)) throw e;
    for (const x of e.errores) console.error(dibujarError(x, leer(x.modulo)));
    process.exit(1);
  }
}

const comun = { bundle: true, minify: true, platform: "node", external: ["electron", "pg-native"], charset: "utf8", target: "es2024" } satisfies BuildOptions;
await Promise.all([
  build({ ...comun, entryPoints: [`${raiz}escritorio/principal.ts`], outfile: `${salida}principal.cjs`, format: "cjs" }),
  build({ ...comun, entryPoints: [`${raiz}escritorio/puente.ts`], outfile: `${salida}puente.cjs`, format: "cjs" }),
  // La misma página que en la web, sin nada que venga de fuera.
  crearSitio(compilada("estudio/paginas/estudio/estudio.enie"), PAQUETES, `${salida}estudio`, false, true),
  // Una página que solo sabe leer los sonidos añadidos en el editor, para Ñ Studio.
  build({ ...comun, platform: "browser", outfile: `${salida}sonidos.js`, format: "iife", stdin: { contents: 'import { guardados } from "@enie/musica/sonido/sonidos.ts"; globalThis.guardados = guardados;', resolveDir: `${raiz}escritorio`, loader: "ts" } }),
  build({ ...comun, entryPoints: [`${raiz}escritorio/separar.ts`], outfile: `${salida}separar.mjs`, format: "esm" }),
  build({ ...comun, entryPoints: [`${raiz}escritorio/red.ts`], outfile: `${salida}red.cjs`, format: "cjs" }),
  build({
    ...comun, outfile: `${salida}pantalla.js`, format: "iife",
    stdin: { contents: `import { abrirVentana } from "./pantalla.ts";\nabrirVentana(${comoCodigo(compilada("estudio/paginas/editor/escritorio.enie"))});`, resolveDir: `${raiz}escritorio`, loader: "js" },
  }),
]);
