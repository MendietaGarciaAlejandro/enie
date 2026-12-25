import { dirname } from "node:path";
import { matematicas, tiempo } from "./biblioteca/comun.ts";
import { crearPruebas, type Prueba } from "./biblioteca/pruebas.ts";
import { crearServidor, type EntornoServidor } from "./biblioteca/http.ts";
import { red } from "./biblioteca/red.ts";
import { crearWeb } from "./biblioteca/web.ts";
import { archivos, datos } from "./biblioteca/servidor.ts";
import { usuarios } from "./biblioteca/usuarios.ts";
import { ejecutarModulos, type Biblioteca, type CuerpoModulo } from "./ejecucion/ejecutor.ts";
import { traducir } from "./ejecucion/errores.ts";
import { Hilo } from "./ejecucion/hilos.ts";
import { crearRuntime } from "./ejecucion/runtime.ts";
import type { Entorno } from "./nucleo/compilador.ts";
import { nativasDe, type Fallar, type Paquete, type PrepararTerminal } from "./paquete.ts";

/** Todo lo que necesita un programa de Ñ para funcionar en Node. También va dentro de los programas compilados. */

let alFallar: Fallar = (e, bucle) => { console.error(`Error${bucle ? ` en «${bucle}»` : ""}: ${traducir(e).mensaje}`); process.exitCode = 1; };

/** Las pruebas del último programa. Al ejecutarlo sin más, se quedan aquí sin pasar. */
export const pruebas: Prueba[] = [];

/** Un programa compilado cuenta las rutas desde su propia carpeta; la orden «enie» pone aquí la del programa. */
export const servidor: EntornoServidor = { carpeta: dirname(process.argv[1] ?? "."), fallar: (e) => alFallar(e) };

/** Las del lenguaje. */
export const BIBLIOTECAS: Record<string, Biblioteca> = {
  "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/archivos": archivos, "ñ/datos": datos,
  "ñ/red": red, "ñ/servidor": crearServidor(() => servidor), "ñ/motor_usuarios": usuarios,
  "ñ/web": crearWeb({ fallar: (e) => alFallar(e) }),
  "ñ/pruebas": crearPruebas((p) => pruebas.push(p)),
};

/** Lo que el compilador tiene que saber de todas las que hay en la terminal: las del lenguaje y las de esos paquetes. */
export function conocer(paquetes: readonly Paquete[] = []): Required<Pick<Entorno, "firmas" | "escritas" | "valores">> {
  return {
    firmas: Object.fromEntries([BIBLIOTECAS, ...paquetes.map(nativasDe)].flatMap((x) => Object.entries(x)).map(([n, b]) => [n, b.firmas])),
    escritas: Object.assign({}, ...paquetes.map((q) => q.escritas)), valores: Object.assign({}, ...paquetes.map((q) => q.valores)),
  };
}

/** `partes` son los «preparar» de los paquetes que usa el programa, además del lenguaje. */
export async function iniciar(modulos: [string, CuerpoModulo][], externos: Record<string, unknown>, partes: PrepararTerminal[] = [], fallar?: Fallar, alAcabar?: () => Promise<void>): Promise<void> {
  if (fallar) alFallar = fallar;
  const suyas = partes.map((f) => f((e, donde) => alFallar(e, donde))), quien = suyas.find((x) => x.ejecutar);
  const $ = crearRuntime({ escribir: (l) => console.log(l), fallar: (e) => alFallar(e) });
  const gen = ejecutarModulos($, modulos, Object.assign({}, BIBLIOTECAS, ...suyas.map((x) => x.bibliotecas)), { ...externos, js: globalThis });
  try {
    if (quien) await quien.ejecutar!(gen, alAcabar);
    else { await new Hilo(gen).iniciar().fin; await alAcabar?.(); }
  } catch (e) { alFallar(e); }
}
