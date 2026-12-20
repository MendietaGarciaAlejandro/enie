import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { ipcRenderer, webUtils } from "electron";
import { archivoReal, piezas } from "../src/biblioteca/web.ts";
import type { Biblioteca } from "../src/ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../src/ejecucion/errores.ts";
import { Hilo } from "../src/ejecucion/hilos.ts";
import { FIRMAS_ESCRITORIO } from "./firmas.ts";

/** ñ/escritorio: lo que la interfaz, escrita en Ñ, necesita del sistema. Es solo para esta app. */

export interface EntradaMenu { etiqueta: string; atajo: string; separador: boolean }
export interface MenuPropio { etiqueta: string; entradas: EntradaMenu[] }
/** Lo que hay que saber antes de dibujar nada. */
export interface Inicio { pedida?: string; sesion: string; menus: MenuPropio[] }
interface Sesion { ruta: string | null; texto: string | null }

/** El programa abierto: sus archivos y los del editor se cuentan desde su carpeta. */
export const abierto: { ruta?: string; carpeta(): string } = { carpeta() { return this.ruta ? dirname(this.ruta) : homedir(); } };

let pendiente: Sesion | undefined, espera: ReturnType<typeof setTimeout> | undefined, archivoSesion = "";
/** Va a un archivo porque localStorage tarda segundos en llegar al disco, y un cierre brusco lo perdería. */
export function grabarPendiente(alCerrar = false): void {
  clearTimeout(espera);
  if (!pendiente) return;
  // En Windows no se puede cambiar un archivo que otro programa tiene abierto, como hace un momento un antivirus.
  // Sigue pendiente hasta que se pueda. Al cerrar no hay después: se insiste un poco.
  for (const fin = Date.now() + (alCerrar ? 500 : 0); ;) {
    try {
      writeFileSync(`${archivoSesion}.tmp`, JSON.stringify(pendiente));
      renameSync(`${archivoSesion}.tmp`, archivoSesion);
      pendiente = undefined;
      return;
    } catch (e) {
      if (Date.now() < fin) continue;
      console.error("No se pudo grabar la sesión", e);
      espera = setTimeout(grabarPendiente, 500);
      return;
    }
  }
}

/** El texto de un archivo. Falla si no es UTF-8, porque al guardarlo se estropearía. */
const leer = (r: string): string => new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(r));
export const leerPrograma = (id: string): string | undefined => (existsSync(id) ? leer(id) : undefined);

export function crearEscritorio(inicio: Inicio): Biblioteca {
  archivoSesion = inicio.sesion;
  let maximizada = false, activa = document.hasFocus();
  const cambia = (f: () => void) => () => { f(); Hilo.alAvanzar?.(); };
  ipcRenderer.on("maximizada", (_, si: boolean) => cambia(() => { maximizada = si; })());
  addEventListener("blur", cambia(() => { activa = false; }));
  addEventListener("focus", cambia(() => { activa = true; }));
  addEventListener("beforeunload", () => grabarPendiente(true));
  return {
    firmas: FIRMAS_ESCRITORIO,
    crear: () => ({
      en_mac: () => process.platform === "darwin",
      activa: () => activa,
      maximizada: () => maximizada,
      ventana: (accion: string) => { ipcRenderer.send("ventana", accion); return null; },
      menus: () => inicio.menus,
      pulsar_menu: (i: number, j: number) => { ipcRenderer.send("menu", i, j); return null; },
      al_ordenar: (b: unknown) => { ipcRenderer.on("orden", (_, orden: string, dato?: string) => piezas.reaccionar!(b, orden, dato ?? null)); return null; },
      programa_pedido: () => inicio.pedida ?? null,
      programa_abierto: (ruta: string | null) => { abierto.ruta = ruta ?? undefined; return null; },
      nombre_de: (ruta: string) => basename(ruta),
      en_carpeta_personal: (nombre: string) => join(homedir(), nombre),
      existe_programa: (ruta: string) => existsSync(ruta),
      leer_programa(ruta: string) {
        let t: string;
        try { t = leer(ruta); } catch (e) { throw new ErrorEjecucion(e instanceof TypeError ? "El archivo no está en UTF-8" : (e as Error).message); }
        return { texto: t.replaceAll("\r\n", "\n"), con_retorno: t.includes("\r\n") };
      },
      escribir_programa(ruta: string, texto: string, conRetorno: boolean) {
        try { writeFileSync(ruta, conRetorno ? texto.replaceAll("\n", "\r\n") : texto); } catch (e) { throw new ErrorEjecucion((e as Error).message); }
        return null;
      },
      ruta_de: (a: unknown) => { const f = archivoReal(a); return f ? webUtils.getPathForFile(f) : null; },
      elegir_para_abrir: async () => (await ipcRenderer.invoke("elegir-abrir")) ?? null,
      elegir_para_guardar: async (sugerida: string) => (await ipcRenderer.invoke("elegir-guardar", sugerida)) ?? null,
      preguntar_si_guardar: (nombre: string) => ipcRenderer.invoke("preguntar-guardar", nombre),
      avisar_de_cambios: (hay: boolean, enArchivo: boolean) => { ipcRenderer.send("estado", hay, enArchivo); return null; },
      cerrar_ya: () => { grabarPendiente(true); ipcRenderer.send("cerrar-ya"); return null; },
      sesion(): Sesion {
        // Si es la primera vez o está dañada, se empieza de cero.
        try { const s = JSON.parse(readFileSync(archivoSesion, "utf8")); return { ruta: s.ruta ?? null, texto: s.texto ?? null }; } catch { return { ruta: null, texto: null }; }
      },
      grabar_sesion(ruta: string | null, texto: string | null) {
        pendiente = { ruta, texto };
        clearTimeout(espera);
        espera = setTimeout(grabarPendiente, 200);
        return null;
      },
    }),
  };
}
