import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { utilityProcess } from "electron";
import type { Parte, Pedido, Respuesta } from "./separar.ts";

/**
 * El modelo que separa los instrumentos. No va en la app: su licencia no está clara y pesa mucho.
 * Quien lo quiera lo descarga de su origen, y solo se usa si es exactamente el archivo que se ha probado.
 */
export interface Modelo { direccion: string; bytes: number; sha256: string }
export const DEMUCS: Modelo = {
  direccion: "https://huggingface.co/StemSplitio/htdemucs-onnx/resolve/d54ed9eb60e258ea82131c6ee14578628816456a/htdemucs_fp16weights.onnx",
  bytes: 165_612_636, sha256: "d05c269d0178d2a72ad484b10b11dd370193fc923201c3b27a99f848745db70a",
};

export class Separador {
  private archivo: string;
  private modelo: Modelo;
  private bajando?: Promise<void>;
  private proceso?: Electron.UtilityProcess;
  constructor(carpeta: string, modelo = DEMUCS) { this.archivo = resolve(carpeta, "htdemucs.onnx"); this.modelo = modelo; }

  /** Solo llega a llamarse así cuando se ha descargado entero y su huella coincide. */
  get listo(): boolean { return existsSync(this.archivo) && statSync(this.archivo).size === this.modelo.bytes; }

  descargar(avance: (cuanto: number) => void): Promise<void> { return (this.bajando ??= this.bajar(avance).finally(() => { this.bajando = undefined; })); }
  private async bajar(avance: (cuanto: number) => void): Promise<void> {
    if (this.listo) return;
    const { direccion, bytes, sha256 } = this.modelo, temporal = `${this.archivo}.tmp`, huella = createHash("sha256");
    mkdirSync(dirname(this.archivo), { recursive: true });
    try {
      const r = await fetch(direccion);
      if (!r.ok || !r.body) throw new Error(`el servidor ha contestado ${r.status}`);
      let van = 0, dicho = 0;
      const contar = new Transform({
        transform(trozo: Buffer, _, seguir) {
          van += trozo.length;
          if (van > bytes) { seguir(new Error("no es el archivo que se esperaba")); return; }
          huella.update(trozo);
          if (van - dicho > bytes / 200) { dicho = van; avance(van / bytes); }
          seguir(null, trozo);
        },
      });
      await pipeline(Readable.fromWeb(r.body as never), contar, createWriteStream(temporal));
      if (van !== bytes || huella.digest("hex") !== sha256) throw new Error("no es el archivo que se esperaba");
      renameSync(temporal, this.archivo);
    } catch (e) {
      rmSync(temporal, { force: true });
      throw new Error(`No se ha podido descargar el separador: ${(e as Error).message}`);
    }
  }

  /** La grabación, a 44100 muestras por segundo; las partes salen a la mitad y en un canal. */
  separar(izquierda: Float32Array, derecha: Float32Array, avance: (cuanto: number) => void): Promise<Record<Parte, Float32Array>> {
    if (!this.listo) return Promise.reject(new Error("Falta descargar el separador"));
    if (this.proceso) return Promise.reject(new Error("Ya se está separando otra canción"));
    // Lo que hay dentro del archivo de la app no se puede abrir como un archivo normal: el motor va fuera.
    const motor = resolve(__dirname, "motor").replace("app.asar", "app.asar.unpacked"), p = this.proceso = utilityProcess.fork(resolve(__dirname, "separar.mjs"), [], { serviceName: "Separador de Ñ Studio" });
    return new Promise<Record<Parte, Float32Array>>((bien, mal) => {
      p.on("message", (r: Respuesta) => { if ("avance" in r) avance(r.avance); else if ("partes" in r) bien(r.partes); else mal(new Error(`No se ha podido separar: ${r.fallo}`)); });
      p.on("exit", () => mal(new Error("La separación se ha cortado. Puede que falte memoria: prueba con menos programas abiertos")));
      p.postMessage({ modelo: this.archivo, motor, izquierda, derecha } satisfies Pedido);
    }).finally(() => { this.proceso = undefined; p.kill(); });
  }
  parar(): void { this.proceso?.kill(); }
}
