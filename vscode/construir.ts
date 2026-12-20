import { cpSync, mkdirSync, rmSync } from "node:fs";
import { build, type BuildOptions } from "esbuild";

const aqui = import.meta.dirname, dist = `${aqui}/dist`;
const comun = { bundle: true, platform: "node", charset: "utf8", target: "es2023", logLevel: "error" } satisfies BuildOptions;

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(`${aqui}/../escritorio/icono.png`, `${dist}/icono.png`);
// Lleva dentro el compilador, así que su licencia va con él.
for (const f of ["LICENSE", "EXCEPCION.md"]) cpSync(`${aqui}/../${f}`, `${dist}/${f}`);
await Promise.all([
  build({ ...comun, entryPoints: [`${aqui}/src/extension.ts`], outfile: `${dist}/extension.cjs`, format: "cjs", minify: true, external: ["vscode"] }),
  // La orden «enie», para ejecutar programas. Compilar a un archivo necesita esbuild, que no va incluido.
  build({ ...comun, entryPoints: [`${aqui}/../src/cli.ts`], outfile: `${dist}/enie.mjs`, format: "esm", minify: true, external: ["esbuild", "pg-native"],
    // Las librerías de bases de datos usan «require», que en un módulo no existe.
    banner: { js: 'import { createRequire as $requerir } from "node:module"; const require = $requerir(import.meta.url);' } }),
  // El panel donde suena la música, que es una página.
  build({ ...comun, platform: "browser", entryPoints: [`${aqui}/src/panel.ts`], outfile: `${dist}/panel.js`, format: "iife", minify: true }),
  build({ ...comun, entryPoints: [`${aqui}/src/prueba.ts`], outfile: `${aqui}/dist-prueba/prueba.cjs`, format: "cjs", external: ["vscode"] }),
]);
