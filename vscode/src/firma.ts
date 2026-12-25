import { verify } from "node:crypto";

/** Qué extensión es la última. Está en vscode/publicada.json, en «main», y la firma vscode/firmar.ts. */
export interface Ficha { version: string; sha256: string; firma: string }

/**
 * De dónde salen las versiones nuevas, y con qué se comprueba que son de Ñ.
 * La otra mitad de la clave no ha estado nunca en GitHub: quien entrara en la cuenta podría cambiar lo publicado, pero no instalarlo en ningún equipo.
 */
export const ORIGEN = {
  ficha: "https://raw.githubusercontent.com/MendietaGarciaAlejandro/enie/main/vscode/publicada.json",
  descargas: "https://github.com/MendietaGarciaAlejandro/enie/releases/download",
  clave: "MCowBQYDK2VwAyEANCIwyf8xPNMw1Lz2eBlhwieDHf6AqH5818dWhvC+kog=",
};

export const loFirmado = (version: string, sha256: string): Buffer => Buffer.from(`enie-vscode ${version} ${sha256}`);

/** Lo que dice una ficha, si su firma es buena. */
export function leerFicha(texto: string, clave: string): Ficha | undefined {
  try {
    const { version, sha256, firma } = JSON.parse(texto) as Ficha;
    // La versión va dentro de una dirección y de una ruta.
    if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[0-9a-f]{64}$/.test(sha256)) return undefined;
    const buena = verify(null, loFirmado(version, sha256), { key: Buffer.from(clave, "base64"), type: "spki", format: "der" }, Buffer.from(firma, "base64"));
    return buena ? { version, sha256, firma } : undefined;
  } catch { return undefined; }
}
