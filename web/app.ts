import { editor, iniciar } from "./editor.ts";
import { EJEMPLOS } from "./ejemplos.ts";

const GUARDADO = "enie:codigo";
const enEscritorio = "Este módulo necesita la app de escritorio o la orden «enie»";

iniciar({
  bibliotecas: {},
  ausentes: { "ñ/archivos": enEscritorio, "ñ/datos": enEscritorio },
  leer: () => undefined,
  resolver: (_, ruta) => ruta,
  cargarJs: () => Promise.reject(new Error("en la web solo se puede usar \"js\"")),
}, () => {
  try { localStorage.setItem(GUARDADO, editor.texto); } catch { /* sin almacenamiento */ }
});

let guardado: string | null = null;
try { guardado = localStorage.getItem(GUARDADO); } catch { /* sin almacenamiento */ }
editor.abrir(guardado?.trim() ? guardado : EJEMPLOS["Primer ritmo"], "tu programa");
