import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import type { Runtime } from "../ejecucion/runtime.ts";

/** De JSON a valores de Ñ: los objetos son mapas, que luego se adaptan al tipo que se pida. */
export function deJson($: Runtime, texto: string): unknown {
  const pasar = (v: unknown): unknown => (Array.isArray(v) ? v.map(pasar) : v && typeof v === "object" ? $.mapa(Object.entries(v).map(([k, x]) => [k, pasar(x)] as const)) : v);
  return pasar(JSON.parse(texto));
}
/** Un Decimal viaja como texto, para no perder céntimos. */
export const aJson = ($: Runtime, v: unknown): string => JSON.stringify(v ?? null, (_, x) => (x instanceof $.Decimal ? x.toString() : x));

/** ñ/red: pide datos a un servidor. Funciona igual en una página y en la terminal. */
export const red: Biblioteca = {
  firmas: `
/* Pide algo a un servidor y espera su respuesta: lo que venga en JSON llega como listas, mapas y números; lo demás, como texto. */
suspende función pedir(direccion: Texto, metodo: Texto = "GET", datos: Cualquiera = nulo, cabeceras: Mapa<Texto>? = nulo): Cualquiera
`,
  crear: ($) => ({
    async pedir(direccion: string, metodo = "GET", datos: unknown = null, cabeceras: Record<string, string> | null = null) {
      const suyas = new Headers(Object.entries(cabeceras ?? {}));
      let cuerpo: string | undefined;
      if (datos !== null) {
        if (/^(get|head)$/i.test(metodo)) throw new ErrorEjecucion("Con GET no se mandan datos: usa POST, o ponlos en la dirección");
        cuerpo = typeof datos === "string" && suyas.has("content-type") ? datos : aJson($, datos);
        if (!suyas.has("content-type")) suyas.set("content-type", "application/json");
      }
      let r: Response, texto: string;
      try {
        r = await fetch(direccion, { method: metodo.toUpperCase(), headers: suyas, body: cuerpo, signal: AbortSignal.timeout(30_000) });
        texto = await r.text();
      } catch (e) {
        if (e instanceof Error && e.name === "TimeoutError") throw new ErrorEjecucion(`${direccion} no contesta`);
        if (/invalid url|failed to parse url/i.test(String(e))) throw new ErrorEjecucion(`«${direccion}» no es una dirección completa, como https://ejemplo.es/datos`);
        throw new ErrorEjecucion(`No se puede conectar con ${direccion}`);
      }
      const esJson = /\bjson\b/i.test(r.headers.get("content-type") ?? "");
      let contenido: unknown = texto;
      if (esJson) try { contenido = texto === "" ? null : deJson($, texto); } catch { throw new ErrorEjecucion(`${direccion} ha contestado algo que no se entiende`); }
      if (!r.ok) {
        const motivo = esJson ? (contenido as { error?: unknown } | null)?.error : texto.length < 200 ? texto : undefined;
        throw new ErrorEjecucion(typeof motivo === "string" && motivo.trim() ? motivo.trim() : `${direccion} ha contestado con el error ${r.status}`);
      }
      return contenido === "" ? null : contenido;
    },
  }),
};
