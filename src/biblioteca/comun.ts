import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";

const raiz = (n: number) => { if (n < 0) throw new ErrorEjecucion("No existe la raíz cuadrada de un número negativo"); return Math.sqrt(n); };

export const matematicas: Biblioteca = {
  firmas: `
constante PI: Numero
función raiz(n: Numero): Numero
función seno(n: Numero): Numero
función coseno(n: Numero): Numero
función tangente(n: Numero): Numero
función logaritmo(n: Numero): Numero
función minimo(a: Numero, b: Numero): Numero
función maximo(a: Numero, b: Numero): Numero
/* Al azar entre los dos, como decimal o como entero (ambos incluidos). */
función azar(desde: Numero = 0, hasta: Numero = 1): Numero
función azar_entero(desde: Numero, hasta: Numero): Numero
`,
  crear: () => ({
    PI: Math.PI, raiz, seno: Math.sin, coseno: Math.cos, tangente: Math.tan, logaritmo: Math.log, minimo: Math.min, maximo: Math.max,
    azar: (a = 0, b = 1) => a + Math.random() * (b - a),
    azar_entero: (a: number, b: number) => Math.floor(a + Math.random() * (b - a + 1)),
  }),
};

export const tiempo: Biblioteca = {
  firmas: `
suspende función dormir(segundos: Numero)
función ahora(): Numero
función hoy(): Texto
/* Ejecuta el bloque a la vez que el resto del programa. */
función hilo(bloque: () => Nada)
`,
  crear: ($) => ({
    dormir: (s: number) => new Promise((r) => setTimeout(r, s * 1000)),
    ahora: () => Date.now() / 1000,
    hoy: () => {
      const d = new Date(), dos = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
    },
    hilo: (bloque: unknown) => { new $.Hilo($.llamar(bloque)).iniciar().fin.catch($.fallar); return null; },
  }),
};
