import { cpSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const aqui = fileURLToPath(new URL(".", import.meta.url));
export const SITIO = fileURLToPath(new URL("../sitio/", import.meta.url));

/** Crea en `sitio/` una página que funciona en cualquier alojamiento estático. */
export async function construir(): Promise<void> {
  mkdirSync(SITIO, { recursive: true });
  for (const f of ["index.html", "estilo.css"]) cpSync(aqui + f, SITIO + f);
  await build({ entryPoints: [`${aqui}app.ts`], outfile: `${SITIO}app.js`, bundle: true, minify: true, format: "esm", target: "es2023", charset: "utf8" });
}

if (import.meta.main) { await construir(); console.log("Página creada en sitio/"); }
