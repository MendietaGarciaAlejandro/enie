import { editor, iniciar } from "./editor.ts";
import { EJEMPLOS } from "./ejemplos.ts";

const GUARDADO = "enie:codigo";
const enEscritorio = "Este módulo necesita la app de escritorio o la orden «enie»";

const ORDEN = "Los servidores se ejecutan con la orden «enie»";
iniciar({
  bibliotecas: {},
  ausentes: { "ñ/archivos": enEscritorio, "ñ/datos": enEscritorio, "ñ/osc": enEscritorio, "ñ/servidor": ORDEN, "ñ/web": "Es para páginas: se abren con la orden «enie web»" },
  leer: () => undefined,
  resolver: (_, ruta) => ruta,
  async guardarAudio(audio, nombre) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(audio);
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    return true;
  },
  cargarJs: () => Promise.reject(new Error("en la web solo se puede usar \"js\"")),
}, () => {
  try { localStorage.setItem(GUARDADO, editor.texto); } catch { /* sin almacenamiento */ }
});

let guardado: string | null = null;
try { guardado = localStorage.getItem(GUARDADO); } catch { /* sin almacenamiento */ }
editor.abrir(guardado?.trim() ? guardado : EJEMPLOS["Primer ritmo"], "tu programa");
