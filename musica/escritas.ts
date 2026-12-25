import { sinTildes } from "@enie/lenguaje/nucleo/lexico.ts";
import { MIDI } from "./biblioteca/midi-enie.ts";
import { ACORDES, EFECTOS_DISPONIBLES, ESCALAS, MUESTRAS, SINTES } from "./biblioteca/musica.ts";
import { MUSICA } from "./biblioteca/musica-enie.ts";
import { OSC } from "./biblioteca/osc-enie.ts";
import { PATRONES } from "./biblioteca/patrones.ts";

/** Lo que el compilador tiene que saber de la música. No necesita Node, así que también va en el editor de la web. */

export const ESCRITAS: Record<string, string> = { "ñ/música": MUSICA, "ñ/patrones": PATRONES, "ñ/midi": MIDI, "ñ/osc": OSC };

const CON_TILDE = new Map(["triángulo", "ácido", "órgano", "colchón", "eléctrico", "reverberación", "distorsión", "trémolo", "vaivén", "séptima", "pentatónica", "pentatónica_menor", "dórica",
  "menor_armónica", "menor_melódica", "cromática", "húngara", "batería_120"].map((x) => [sinTildes(x), x]));
/** Por dentro van sin tildes; al sugerirlos, como se escriben. */
const bien = (nombres: readonly string[]) => nombres.map((n) => CON_TILDE.get(n) ?? n);
const sintes = bien(SINTES), efectos = bien(Object.keys(EFECTOS_DISPONIBLES)), muestras = bien(MUESTRAS);

/** Lo que se sabe que vale en el texto de un parámetro. Con `*`, en el de cualquier función. */
export const VALORES: Record<string, readonly string[]> = {
  "*.sinte": sintes, "sinte.x": sintes, "con_efecto.efecto": efectos, "efecto.nombre": efectos, "escala.tipo": bien(Object.keys(ESCALAS)), "acorde.tipo": bien(Object.keys(ACORDES)),
  "golpes.muestras": muestras, "tocar.muestra": muestras, "pulsos_de.muestra": muestras,
};
