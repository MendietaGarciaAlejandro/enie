import type { Paquete } from "@enie/lenguaje/paquete.ts";
import { musica } from "@enie/musica/paquete.ts";
import { ESTUDIO } from "./biblioteca/estudio-enie.ts";
import { preparar } from "./terminal.ts";

/** ñ/estudio, para montar canciones con bloques, y ñ/enie, con la que están hechas las páginas de Ñ en vivo y Ñ Studio. */
export const estudio: Paquete = {
  carpeta: import.meta.dirname, escritas: { "ñ/estudio": ESTUDIO }, terminal: preparar,
  // En ellas se escriben programas, y se ejecutan allí mismo.
  enPagina: ["ñ/enie"], creaCodigo: true,
};

/** Todo lo que lleva Ñ además del lenguaje. */
export const PAQUETES: readonly Paquete[] = [musica, estudio];
