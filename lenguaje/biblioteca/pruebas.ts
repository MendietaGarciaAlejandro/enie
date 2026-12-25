import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion, lugar, traducir } from "../ejecucion/errores.ts";
import { Hilo } from "../ejecucion/hilos.ts";
import { aTexto, comparar, igual, llamar } from "../ejecucion/runtime.ts";

export interface Prueba { nombre: string; bloque: unknown; modulo?: string }

/** Cómo se cuenta que una comparación no se cumple: `comprobar(a == b)`. */
const NO_SE_CUMPLE: Record<string, [(a: unknown, b: unknown) => boolean, (a: string, b: string) => string]> = {
  "==": [igual, (a, b) => `Esperaba ${b}, pero es ${a}`],
  "!=": [(a, b) => !igual(a, b), (a) => `No esperaba ${a}`],
  "<": [(a, b) => comparar(a, b) < 0, (a, b) => `${a} no es menor que ${b}`],
  ">": [(a, b) => comparar(a, b) > 0, (a, b) => `${a} no es mayor que ${b}`],
  "<=": [(a, b) => comparar(a, b) <= 0, (a, b) => `${a} es mayor que ${b}`],
  ">=": [(a, b) => comparar(a, b) >= 0, (a, b) => `${a} es menor que ${b}`],
};
const fallo = (motivo: string, mensaje: string): never => { throw new ErrorEjecucion(mensaje ? `${mensaje}. ${motivo}` : motivo); };

/** `prueba` solo anota: quien ejecuta el programa decide si las pasa. Así pueden estar junto al código. */
export function crearPruebas(anotar: (p: Prueba) => void): Biblioteca {
  return {
    firmas: `
/* Define una prueba */
función prueba(nombre: Texto, bloque: () => Nada)
/* Falla si no se cumple. Si es una comparación, enseña los dos valores */
función comprobar(condición: Lógico, mensaje: Texto = "")
/* Comprueba que el bloque falla y, si se indica, que el error contiene ese texto. */
suspende función comprobar_error(texto: Texto = "", bloque: () => Nada)
`,
    crear: () => ({
      prueba: (nombre: string, bloque: unknown) => { anotar({ nombre, bloque, modulo: lugar(new Error())?.modulo }); return null; },
      comprobar: Object.assign((cumple: boolean, mensaje = "") => (cumple ? null : fallo("No se cumple la condición", mensaje)), {
        /** El compilador lo usa cuando la condición es una comparación, para poder enseñar los dos valores. */
        par(a: unknown, op: string, b: unknown, mensaje = "") {
          const [cumple, motivo] = NO_SE_CUMPLE[op];
          return cumple(a, b) ? null : fallo(motivo(aTexto(a, true), aTexto(b, true)), mensaje);
        },
      }),
      *comprobar_error(texto = "", bloque: unknown) {
        let mensaje: string;
        try { yield* llamar(bloque); } catch (e) {
          mensaje = traducir(e).mensaje;
          if (!mensaje.includes(texto)) fallo(`Esperaba un error con ${aTexto(texto, true)}, pero fue ${aTexto(mensaje, true)}`, "");
          return null;
        }
        return fallo("Esperaba un error, pero no ha fallado", "");
      },
    }),
  };
}

const LIMITE_S = 10;

/** Pasa, una detrás de otra, las pruebas que hay en el archivo `entrada`. Las de los módulos que usa no cuentan. */
export async function correrPruebas(pruebas: Prueba[], entrada: string, avisar: (nombre: string, error?: unknown) => void): Promise<{ bien: number; mal: number }> {
  const total = { bien: 0, mal: 0 };
  // En los errores, los paréntesis de una ruta aparecen cambiados.
  const limpio = (s: string) => s.replace(/[()]/g, "_");
  for (const p of pruebas) {
    if (p.modulo !== undefined && limpio(p.modulo) !== limpio(entrada)) continue;
    const hilo = new Hilo(llamar(p.bloque));
    let reloj: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([hilo.iniciar().fin, new Promise((_, mal) => { reloj = setTimeout(() => mal(new ErrorEjecucion(`No ha terminado en ${LIMITE_S} segundos`)), LIMITE_S * 1000); })]);
      total.bien++;
      avisar(p.nombre);
    } catch (e) {
      total.mal++;
      avisar(p.nombre, e);
    } finally { clearTimeout(reloj); hilo.cancelar(); }
  }
  return total;
}
