import { sinTildes } from "../src/nucleo/lexico.ts";

/** Sonidos propios, guardados en este navegador (IndexedDB). No se envían a ningún sitio. */

const MAX_BYTES = 50 * 1024 * 1024;

/** "Mi Loop (1).wav" → "mi_loop_1" */
export function nombreDe(archivo: string): string {
  const n = sinTildes(archivo.replace(/\.[^.]+$/, "")).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
  return n || "sonido";
}
export function problema(f: File): string | undefined {
  return f.size > MAX_BYTES ? "ocupa más de 50 MB" : undefined;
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
