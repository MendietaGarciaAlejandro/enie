import { existsSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ipcRenderer } from "electron";
import { crearOsc } from "../src/biblioteca/osc.ts";
import { archivos, datos } from "../src/biblioteca/servidor.ts";
import type { CuerpoModulo } from "../src/ejecucion/ejecutor.ts";
import { crearEnie } from "../src/navegador-enie.ts";
import { iniciarWeb } from "../src/navegador.ts";
import { abierto, crearEscritorio, grabarPendiente, leerPrograma, type Inicio, type MenuPropio } from "./biblioteca.ts";

/** La ventana de la app: la interfaz está escrita en Ñ (interfaz/escritorio.enie), y los programas que se ejecutan en ella pueden usar Node. */

const SIN_NOMBRE = "sin título.enie";

export async function abrirVentana(modulos: [string, CuerpoModulo][]): Promise<void> {
  const [inicio, menus]: [Omit<Inicio, "menus">, MenuPropio[]] = await Promise.all([ipcRenderer.invoke("inicio"), process.platform === "darwin" ? [] : ipcRenderer.invoke("menus")]);
  const enie = crearEnie({
    entrada: () => abierto.ruta ?? SIN_NOMBRE,
    bibliotecas: (motor) => ({ "ñ/archivos": archivos, "ñ/datos": datos, "ñ/motor_osc": crearOsc(motor) }),
    leer: leerPrograma,
    resolver(desde, r) {
      const completa = resolve(desde === SIN_NOMBRE ? homedir() : dirname(desde), r);
      return completa.endsWith(".enie") || existsSync(completa) ? completa : `${completa}.enie`;
    },
    cargarJs: async (n) => createRequire(join(abierto.carpeta(), "x.js"))(n),
    // Las rutas de un programa se cuentan desde su carpeta.
    antesDeEjecutar() { grabarPendiente(); process.chdir(abierto.carpeta()); },
    async guardarAudio(audio, nombre) {
      const r: string | undefined = await ipcRenderer.invoke("elegir-guardar-audio", join(abierto.carpeta(), nombre));
      if (!r) return false;
      writeFileSync(r, new Uint8Array(await audio.arrayBuffer()));
      return true;
    },
  });
  await iniciarWeb(modulos, {}, undefined, undefined, { "ñ/enie": enie, "ñ/escritorio": crearEscritorio({ ...inicio, menus }) });
}
