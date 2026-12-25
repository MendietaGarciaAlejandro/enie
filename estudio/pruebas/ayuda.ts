import { conMusica, escenario as deMusica } from "@enie/musica/pruebas/ayuda.ts";
import { ESTUDIO } from "../biblioteca/estudio-enie.ts";

/** Como la de la música, con ñ/estudio. */
export const suya = conMusica({ "ñ/estudio": ESTUDIO });
export const { correr, probar, errores } = suya;
export const escenario = () => deMusica(suya);
