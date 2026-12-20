import { execFileSync } from "node:child_process";
import { readFileSync, unlinkSync } from "node:fs";

/** Windows y Mac apuntan en cada archivo que se descarga que viene de internet. En Linux no hay nada así. */

const MARCA_MAC = "com.apple.quarantine";

export function vieneDeFuera(ruta: string): boolean {
  try {
    // 3 es internet, y 4, un sitio que Windows sabe que es peligroso.
    if (process.platform === "win32") return /^ZoneId=[34]/m.test(readFileSync(`${ruta}:Zone.Identifier`, "utf8"));
    if (process.platform === "darwin") return execFileSync("/usr/bin/xattr", ["-p", MARCA_MAC, ruta], { stdio: ["ignore", "pipe", "ignore"] }).length > 0;
  } catch { /* no la tiene */ }
  return false;
}
/** Quita la marca, para no volver a preguntar. Si no se puede, se preguntará otra vez. */
export function darPorBueno(ruta: string): void {
  try {
    if (process.platform === "win32") unlinkSync(`${ruta}:Zone.Identifier`);
    else if (process.platform === "darwin") execFileSync("/usr/bin/xattr", ["-d", MARCA_MAC, ruta], { stdio: "ignore" });
  } catch { /* de solo lectura */ }
}
