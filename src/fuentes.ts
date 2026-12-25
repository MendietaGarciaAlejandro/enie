import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

/** Los programas de Ñ que hay en el disco, y los que ellos usan. */

/** Nadie escribe a mano un programa tan grande: será otra cosa. */
const MAXIMO = 16 * 2 ** 20;
/** Para enseñar un programa se leen los que usa. Si uno nombra una carpeta, falla; y leer un dispositivo puede no acabar nunca. */
const esArchivo = (ruta: string) => { try { const s = statSync(ruta); return s.isFile() && s.size <= MAXIMO; } catch { return false; } };

export const leerFuente = (ruta: string): string | undefined => (esArchivo(ruta) ? readFileSync(ruta, "utf8") : undefined);
/** El archivo que nombra un programa, contando desde su carpeta. La extensión se puede callar. */
export function rutaDeFuente(carpeta: string, ruta: string): string {
  const r = resolve(carpeta, ruta);
  return r.endsWith(".enie") || esArchivo(r) ? r : `${r}.enie`;
}
