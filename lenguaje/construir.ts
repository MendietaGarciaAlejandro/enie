import type { BuildOptions, BuildResult } from "esbuild";

/**
 * Junta código de JavaScript. La librería se busca al usarla, y no antes: la extensión de VS Code no la lleva,
 * y sin ella tiene que poder ejecutar programas.
 */
export async function construir<T extends BuildOptions>(opciones: T): Promise<BuildResult<T>> {
  let esbuild: typeof import("esbuild");
  try { esbuild = await import("esbuild"); } catch { throw new Error("para esto hace falta esbuild, que aquí no está: hazlo desde la carpeta del proyecto de Ñ"); }
  return esbuild.build(opciones as never) as Promise<BuildResult<T>>;
}
