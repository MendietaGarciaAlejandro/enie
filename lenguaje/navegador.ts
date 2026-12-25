import { matematicas, tiempo } from "./biblioteca/comun.ts";
import { red } from "./biblioteca/red.ts";
import { crearWeb } from "./biblioteca/web.ts";
import { ejecutarModulos, localizar, type Biblioteca, type CuerpoModulo } from "./ejecucion/ejecutor.ts";
import { Hilo } from "./ejecucion/hilos.ts";
import { crearRuntime } from "./ejecucion/runtime.ts";
import type { Musica } from "./navegador-musica.ts";
import type { Programa } from "./nucleo/compilador.ts";

/** Todo lo que necesita una página escrita en Ñ. Va dentro de lo que crea «enie web». */

let aviso: HTMLElement | undefined;
function mostrarFallo(e: unknown, p?: Programa) {
  const l = localizar(e, p ?? { modulos: [], entrada: "", externos: [], bibliotecas: [] });
  console.error(e);
  // Publicada, quien la visita no puede hacer nada con el error: se queda en la consola.
  if (!p) return;
  if (!aviso) {
    aviso = document.createElement("pre");
    aviso.id = "enie-error";
    aviso.setAttribute("role", "alert");
    aviso.style.cssText = "position:fixed;inset:auto 0 0 0;margin:0;padding:1rem;background:#8c1d18;color:#fff;font:1rem/1.5 ui-monospace,monospace;white-space:pre-wrap;z-index:99999";
  }
  aviso.textContent = `${l.linea ? `${l.modulo!.split(/[\\/]/).at(-1)}, línea ${l.linea}: ` : ""}${l.mensaje}`;
  document.body.append(aviso);
}

/** Con `programa`, se está desarrollando: los errores se ven en la página. */
export async function iniciarWeb(modulos: [string, CuerpoModulo][], externos: Record<string, unknown>, programa?: Programa, preparar?: (fallar: (e: unknown) => void) => Promise<Musica>, mas: Record<string, Biblioteca> = {}): Promise<void> {
  const fallar = (e: unknown) => mostrarFallo(e, programa), musica = await preparar?.(fallar);
  const bibliotecas: Record<string, Biblioteca> = { "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/red": red, "ñ/web": crearWeb({ fallar, bien: () => aviso?.remove(), datos: musica?.datos }), ...musica?.bibliotecas, ...mas };
  const $ = crearRuntime({ escribir: (l) => console.log(l), fallar });
  const gen = ejecutarModulos($, modulos, bibliotecas, { ...externos, js: globalThis });
  try { await (musica ? musica.ejecutar(gen) : new Hilo(gen).iniciar().fin); } catch (e) { fallar(e); }
}
