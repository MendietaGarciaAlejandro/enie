import type { Programa } from "../nucleo/compilador.ts";
import { lugar, traducir } from "./errores.ts";
import { esperar, type Runtime } from "./runtime.ts";
import type { Gen } from "./hilos.ts";

export interface Biblioteca {
  /** Lo que ofrece, escrito como declaraciones de Ñ. */
  firmas: string;
  crear($: Runtime): object;
}
export type CuerpoModulo = ($: Runtime, $m: (id: string) => unknown) => Gen;

/** Ejecuta los módulos en orden; el último es el programa principal. */
export function* ejecutarModulos($: Runtime, modulos: [string, CuerpoModulo][], bibliotecas: Record<string, Biblioteca>, externos: Record<string, unknown>): Gen {
  const listos = new Map<string, unknown>(Object.entries(externos));
  const obtener = (id: string) => {
    if (!listos.has(id)) listos.set(id, bibliotecas[id].crear($));
    return listos.get(id);
  };
  let ultimo: unknown = null;
  for (const [id, f] of modulos) listos.set(id, ultimo = yield* esperar(f($, obtener)));
  return ultimo;
}

/** Convierte el código generado en funciones. Las líneas de los errores apuntan a `enie:///modulo`. */
export function cargar(p: Programa): [string, CuerpoModulo][] {
  // Entre el error y la línea de quien lo provocó puede haber muchas llamadas de una biblioteca.
  Error.stackTraceLimit = Math.max(Error.stackTraceLimit ?? 0, 100);
  return p.modulos.map((m) => [
    m.id,
    (0, eval)(`(function* ($, $m) { "use strict";\n${m.codigo}\n})\n//# sourceURL=enie:///${encodeURIComponent(m.id).replace(/[()]/g, "_")}`) as CuerpoModulo,
  ]);
}

/** Mensaje de un error de ejecución, con su módulo y su línea de Ñ si se conocen. */
export function localizar(e: unknown, p: Programa): { mensaje: string; modulo?: string; linea?: number } {
  const t = traducir(e);
  const l = lugar(t);
  const m = l && p.modulos.find((x) => encodeURIComponent(x.id).replace(/[()]/g, "_") === encodeURIComponent(l.modulo).replace(/[()]/g, "_"));
  // Una línea de una biblioteca no le dice nada a quien la usa.
  return m && !m.id.startsWith("ñ/") ? { mensaje: t.mensaje, modulo: m.id, linea: m.lineas[l!.linea - 2] } : { mensaje: t.mensaje };
}
