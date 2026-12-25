import type { PrepararTerminal } from "@enie/lenguaje/paquete.ts";
import { ErrorEjecucion } from "@enie/lenguaje/ejecucion/errores.ts";
import { FIRMAS_ENIE } from "./biblioteca/enie.ts";

/** Fuera de una página, ñ/enie solo sirve para comprobar los programas que la usan. */
export const preparar: PrepararTerminal = () => ({
  bibliotecas: { "ñ/enie": { firmas: FIRMAS_ENIE, crear: () => { throw new ErrorEjecucion("Este programa es una página: se abre con «enie web»"); } } },
});
