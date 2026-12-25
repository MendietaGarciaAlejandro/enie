import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import { alAzar, sembrar } from "../ejecucion/hilos.ts";

const raiz = (n: number) => { if (n < 0) throw new ErrorEjecucion("No existe la raíz cuadrada de un número negativo"); return Math.sqrt(n); };

export const matematicas: Biblioteca = {
  firmas: `
constante PI: Número
/* La raíz cuadrada */
función raíz(n: Número): Número
/* El seno de un ángulo en radianes */
función seno(n: Número): Número
/* El coseno de un ángulo en radianes */
función coseno(n: Número): Número
/* La tangente de un ángulo en radianes */
función tangente(n: Número): Número
/* El logaritmo natural */
función logaritmo(n: Número): Número
/* El menor de los dos */
función mínimo(a: Número, b: Número): Número
/* El mayor de los dos */
función máximo(a: Número, b: Número): Número
/* Al azar entre los dos, como decimal o como entero (ambos incluidos). */
función azar(desde: Número = 0, hasta: Número = 1): Número
/* Un entero al azar entre los dos, ambos incluidos */
función azar_entero(desde: Número, hasta: Número): Número
/* Desde aquí, el azar es siempre el mismo para la misma semilla. */
función semilla(n: Número)
`,
  crear: () => ({
    PI: Math.PI, raiz, seno: Math.sin, coseno: Math.cos, tangente: Math.tan, logaritmo: Math.log, minimo: Math.min, maximo: Math.max,
    azar: (a = 0, b = 1) => a + alAzar() * (b - a),
    azar_entero: (a: number, b: number) => Math.floor(a + alAzar() * (b - a + 1)),
    semilla: (n: number) => { sembrar(n); return null; },
  }),
};

export const tiempo: Biblioteca = {
  firmas: `
/* Espera */
suspende función dormir(segundos: Número)
/* Segundos desde 1970 */
función ahora(): Número
/* Año, mes, día, hora, minuto y segundo del equipo. En ñ/fechas hay algo más cómodo. */
función reloj(): (Número, Número, Número, Número, Número, Número)
/* Ejecuta el bloque a la vez que el resto del programa. */
función hilo(bloque: () => Nada)
`,
  crear: ($) => ({
    dormir: (s: number) => new Promise((r) => setTimeout(r, s * 1000)),
    ahora: () => Date.now() / 1000,
    reloj: () => {
      const d = new Date();
      return $.tupla(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
    },
    hilo: (bloque: unknown) => { new $.Hilo($.llamar(bloque)).iniciar().fin.catch($.fallar); return null; },
  }),
};
