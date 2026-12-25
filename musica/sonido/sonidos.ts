import { sinTildes } from "@enie/lenguaje/nucleo/lexico.ts";

/** Sonidos propios, guardados en este navegador (IndexedDB). No se envían a ningún sitio. */

const MB = 1024 * 1024;

/** "Mi Loop (1).wav" → "mi_loop_1" */
export const nombreDe = (archivo: string): string => nombreLimpio(archivo.replace(/\.[^.]+$/, ""));
/** "Grand Piano" → "grand_piano". El # de una nota es «s», como en Ñ. */
export function nombreLimpio(s: string): string {
  const n = sinTildes(s).toLowerCase().replace(/([a-g])#/g, "$1s").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
  return n || "sonido";
}
export function problema(f: File): string | undefined {
  const limite = /\.sf2$/i.test(f.name) ? 300 : 50;
  return f.size > limite * MB ? `ocupa más de ${limite} MB` : undefined;
}

let bd: Promise<IDBDatabase> | undefined;
const pedir = <T>(r: IDBRequest<T>) => new Promise<T>((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
async function almacen(modo: IDBTransactionMode): Promise<IDBObjectStore> {
  bd ??= (() => {
    const r = indexedDB.open("enie", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("sonidos");
    return pedir(r);
  })();
  return (await bd).transaction("sonidos", modo).objectStore("sonidos");
}

export async function guardar(nombre: string, datos: ArrayBuffer): Promise<void> { await pedir((await almacen("readwrite")).put(datos, nombre)); }
export async function borrar(nombre: string): Promise<void> { await pedir((await almacen("readwrite")).delete(nombre)); }
export async function guardados(): Promise<[string, ArrayBuffer][]> {
  const a = await almacen("readonly");
  const [claves, valores] = await Promise.all([pedir(a.getAllKeys()), pedir(a.getAll())]);
  return claves.map((k, i) => [String(k), valores[i]]);
}
