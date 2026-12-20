import { contextBridge, ipcRenderer } from "electron";
import type { CarpetaDeMusica } from "../src/navegador-enie.ts";

/** Lo único que la ventana de Ñ Studio puede pedirle al equipo: su carpeta. Lo demás es como en un navegador. */

contextBridge.exposeInMainWorld("EnieEstudio", {
  carpeta: ipcRenderer.sendSync("estudio-carpeta"),
  leer: (estante) => ipcRenderer.invoke("estudio-leer", estante),
  guardar: (estante, nombre, codigo) => ipcRenderer.send("estudio-guardar", estante, nombre, codigo),
  renombrar: (estante, nombre, nuevo) => ipcRenderer.send("estudio-renombrar", estante, nombre, nuevo),
  borrar: (estante, nombre) => ipcRenderer.send("estudio-borrar", estante, nombre),
  abrir: () => ipcRenderer.send("estudio-abrir"),
  alCambiar: (f) => { ipcRenderer.on("estudio-cambio", () => f()); },
  alFallar: (f) => { ipcRenderer.on("estudio-fallo", (_, mensaje: string) => f(mensaje)); },
} satisfies CarpetaDeMusica);
