import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { ipcRenderer } from "electron";
import { crearOsc } from "@enie/musica/biblioteca/osc.ts";
import { archivos, datos } from "@enie/lenguaje/biblioteca/servidor.ts";
import type { Udp } from "@enie/musica/biblioteca/udp.ts";
import type { CuerpoModulo } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { leerFuente, rutaDeFuente } from "@enie/lenguaje/fuentes.ts";
import { crearEnie } from "@enie/estudio/navegador.ts";
import { iniciarWeb } from "@enie/lenguaje/navegador.ts";
import { darPorBueno, vieneDeFuera } from "./procedencia.ts";
import { abierto, crearEscritorio, grabarPendiente, type Inicio, type MenuPropio } from "./biblioteca.ts";
import type { Aviso, Orden } from "./red.ts";

/** La ventana de la app: la interfaz está escrita en Ñ (estudio/paginas/editor/escritorio.enie), y los programas que se ejecutan en ella pueden usar Node. */

const SIN_NOMBRE = "sin título.enie";

/** La red va en su propio proceso (red.ts), que se pone en marcha la primera vez que hace falta. */
function redAparte(): Udp {
  let canal: MessagePort | undefined, ultimo = 0;
  const escuchas = new Map<number, { recibir: (d: Uint8Array) => void; fallar: (e: { code?: string; message: string }) => void }>();
  const mandar = (o: Orden) => {
    if (!canal) {
      const { port1, port2 } = new MessageChannel();
      canal = port1;
      canal.onmessage = ({ data }: MessageEvent<Aviso>) => { const e = escuchas.get(data.id); if ("fallo" in data) e?.fallar(data.fallo); else e?.recibir(data.datos); };
      // Si ese proceso se cierra, lo siguiente que haga falta abre otro.
      port1.addEventListener("close", () => {
        canal = undefined;
        for (const [id, e] of [...escuchas]) { escuchas.delete(id); e.fallar({ message: "se ha cortado la red" }); }
      });
      ipcRenderer.postMessage("red", null, [port2]);
    }
    canal.postMessage(o);
  };
  return {
    enviar: (datos, puerto, equipo) => mandar({ que: "enviar", datos, puerto, equipo }),
    escuchar(puerto, red, recibir, fallar) {
      const id = ++ultimo;
      escuchas.set(id, { recibir, fallar });
      mandar({ que: "escuchar", id, puerto, red });
      return () => { if (escuchas.delete(id)) mandar({ que: "cerrar", id }); };
    },
  };
}

export async function abrirVentana(modulos: [string, CuerpoModulo][]): Promise<void> {
  const [inicio, menus]: [Omit<Inicio, "menus">, MenuPropio[]] = await Promise.all([ipcRenderer.invoke("inicio"), process.platform === "darwin" ? [] : ipcRenderer.invoke("menus")]);
  const udp = redAparte();
  const enie = crearEnie({
    entrada: () => abierto.ruta ?? SIN_NOMBRE,
    bibliotecas: (motor) => ({ "ñ/archivos": archivos, "ñ/datos": datos, "ñ/motor_osc": crearOsc(motor, udp) }),
    leer: leerFuente,
    resolver: (desde, r) => rutaDeFuente(desde === SIN_NOMBRE ? homedir() : dirname(desde), r),
    cargarJs: async (n) => createRequire(join(abierto.carpeta(), "x.js"))(n),
    // Las rutas de un programa se cuentan desde su carpeta.
    async antesDeEjecutar() {
      if (abierto.ruta && vieneDeFuera(abierto.ruta)) {
        if (!(await ipcRenderer.invoke("preguntar-confiar", basename(abierto.ruta)))) return false;
        darPorBueno(abierto.ruta);
      }
      grabarPendiente();
      process.chdir(abierto.carpeta());
      return true;
    },
    async guardarAudio(audio, nombre) {
      const r: string | undefined = await ipcRenderer.invoke("elegir-guardar-audio", join(abierto.carpeta(), nombre));
      if (!r) return false;
      writeFileSync(r, new Uint8Array(await audio.arrayBuffer()));
      return true;
    },
  });
  await iniciarWeb(modulos, {}, { mas: { "ñ/enie": enie, "ñ/escritorio": crearEscritorio({ ...inicio, menus }) } });
}
