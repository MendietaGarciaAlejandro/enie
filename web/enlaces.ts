/** Un programa entero dentro de un enlace: no pasa por ningún servidor, así que no hay cuentas ni nada que caduque. */

const MARCA = "programa=";
/** Más de lo que nadie va a escribir a mano; sin tope, un enlace corto podría llenar la memoria. */
const MAXIMO = 1_000_000;

const por = (b: Blob, t: CompressionStream | DecompressionStream) => b.stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);

export async function empaquetar(codigo: string): Promise<string> {
  const b = new Uint8Array(await new Response(por(new Blob([codigo]), new CompressionStream("deflate-raw"))).arrayBuffer());
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return MARCA + btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** El programa que lleva, o nada si no es uno de estos enlaces o ha llegado cortado. */
export async function desempaquetar(ruta: string): Promise<string | undefined> {
  if (!ruta.startsWith(MARCA)) return undefined;
  try {
    const dentro = atob(ruta.slice(MARCA.length).replaceAll("-", "+").replaceAll("_", "/")), lector = por(new Blob([Uint8Array.from(dentro, (c) => c.charCodeAt(0))]), new DecompressionStream("deflate-raw")).getReader();
    const trozos: Uint8Array<ArrayBuffer>[] = [];
    for (let n = 0; ;) {
      const { value, done } = await lector.read();
      if (done) break;
      n += value.length;
      if (n > MAXIMO) { void lector.cancel(); return undefined; }
      trozos.push(value as Uint8Array<ArrayBuffer>);
    }
    return new TextDecoder("utf-8", { fatal: true }).decode(await new Blob(trozos).arrayBuffer());
  } catch { return undefined; }
}
