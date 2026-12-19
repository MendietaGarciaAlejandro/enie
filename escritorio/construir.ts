import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build, type BuildOptions } from "esbuild";

const raiz = fileURLToPath(new URL("..", import.meta.url)), salida = `${raiz}construido/`;

rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });
cpSync(`${raiz}interfaz/publico/estilo.css`, `${salida}estilo.css`);
cpSync(`${raiz}escritorio/icono.png`, `${salida}icono.png`);

// Solo se ejecuta código de la app y el de los programas de Ñ («unsafe-eval»).
const reglas = "default-src 'self'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src *; object-src 'none'";
const html = readFileSync(`${raiz}web/index.html`, "utf8")
  .replace('<script type="module" src="app.js"></script>', '<script src="pantalla.js"></script>')
  .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${reglas}">`);
if (!html.includes("pantalla.js") || !html.includes(reglas)) throw new Error("web/index.html ha cambiado: revisa escritorio/construir.ts");
writeFileSync(`${salida}index.html`, html);

const comun = { bundle: true, minify: true, platform: "node", external: ["electron"], charset: "utf8", target: "es2024" } satisfies BuildOptions;
await Promise.all([
  build({ ...comun, entryPoints: [`${raiz}escritorio/principal.ts`], outfile: `${salida}principal.cjs`, format: "cjs" }),
  build({ ...comun, entryPoints: [`${raiz}escritorio/pantalla.ts`], outfile: `${salida}pantalla.js`, format: "iife" }),
]);
