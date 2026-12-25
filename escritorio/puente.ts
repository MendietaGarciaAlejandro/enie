import { contextBridge, ipcRenderer } from "electron";
import type { CarpetaDeMusica } from "@enie/estudio/navegador.ts";

/** Lo único que la ventana de Ñ Studio puede pedirle al equipo: su carpeta, los sonidos añadidos en el editor y separar un audio. Lo demás es como en un navegador. */

/** Pide algo que tarda, y va contando por dónde va. */
async function contando<T>(avance: (cuanto: number) => void, pedir: () => Promise<T>): Promise<T> {
  const oir = (_: unknown, x: number) => avance(x);
  ipcRenderer.on("estudio-avance", oir);
  try { return await pedir(); } finally { ipcRenderer.off("estudio-avance", oir); }
}

contextBridge.exposeInMainWorld("EnieEstudio", {
  carpeta: ipcRenderer.sendSync("estudio-carpeta"),
  sonidos: () => ipcRenderer.invoke("estudio-sonidos"),
  leer: (estante) => ipcRenderer.invoke("estudio-leer", estante),
  guardar: (estante, nombre, codigo) => ipcRenderer.send("estudio-guardar", estante, nombre, codigo),
  renombrar: (estante, nombre, nuevo) => ipcRenderer.send("estudio-renombrar", estante, nombre, nuevo),
  borrar: (estante, nombre) => ipcRenderer.send("estudio-borrar", estante, nombre),
  abrir: () => ipcRenderer.send("estudio-abrir"),
  haySeparador: () => ipcRenderer.invoke("estudio-separador"),
  descargarSeparador: (avance) => contando(avance, () => ipcRenderer.invoke("estudio-descargar-separador")),
  separar: (izquierda, derecha, avance) => contando(avance, () => ipcRenderer.invoke("estudio-separar", izquierda, derecha)),
  alCambiar: (f) => { ipcRenderer.on("estudio-cambio", () => f()); },
  alFallar: (f) => { ipcRenderer.on("estudio-fallo", (_, mensaje: string) => f(mensaje)); },
} satisfies CarpetaDeMusica);
