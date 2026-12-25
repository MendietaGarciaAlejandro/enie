import { SOLO_FUERA, type Paquete } from "@enie/lenguaje/paquete.ts";
import { ESCRITAS, VALORES } from "./escritas.ts";
import { preparar } from "./terminal.ts";

/** ñ/música, ñ/patrones, ñ/midi y ñ/osc. */
export const musica: Paquete = {
  carpeta: import.meta.dirname, escritas: ESCRITAS, valores: VALORES, terminal: preparar,
  enPagina: ["ñ/motor", "ñ/motor_midi"], ausentes: { "ñ/osc": SOLO_FUERA },
};
