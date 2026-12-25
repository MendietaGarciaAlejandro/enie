import { matematicas, tiempo } from "../biblioteca/comun.ts";
import { crearServidor } from "../biblioteca/http.ts";
import { usuarios } from "../biblioteca/usuarios.ts";
import { correrPruebas, crearPruebas, type Prueba } from "../biblioteca/pruebas.ts";
import { datos } from "../biblioteca/servidor.ts";
import { cargar, ejecutarModulos, localizar, type Biblioteca } from "../ejecucion/ejecutor.ts";
import { Hilo } from "../ejecucion/hilos.ts";
import { crearRuntime } from "../ejecucion/runtime.ts";
import { compilar, type Programa } from "../nucleo/compilador.ts";
import { ErroresCompilacion } from "../nucleo/errores.ts";
import { formatear } from "../nucleo/formateador.ts";

/** Para probar programas sin abrir otro proceso. Cada paquete le da las bibliotecas que añade, y qué funciones se iluminan en el editor. */
export function crearAyuda(mas: Record<string, Biblioteca> = {}, escritas: Record<string, string> = {}, origen?: ReadonlySet<string>) {
  let pruebas: Prueba[] = [];
  const base: Record<string, Biblioteca> = { "ñ/pruebas": crearPruebas((p) => pruebas.push(p)), "ñ/matematicas": matematicas, "ñ/tiempo": tiempo, "ñ/datos": datos, "ñ/motor_usuarios": usuarios, "ñ/servidor": crearServidor(() => ({ carpeta: ".", fallar() {} })), ...mas };

  function preparar(fuente: string, libs = base, otros: Record<string, string> = {}, vigilar = false): Programa {
    const archivos: Record<string, string> = { principal: fuente, ...otros };
    const p = compilar("principal", {
      leer: (id) => archivos[id], resolver: (_, r) => r,
      firmas: Object.fromEntries(Object.entries(libs).map(([n, b]) => [n, b.firmas])), escritas,
    }, { vigilar, origen: vigilar ? origen : undefined });
    // De paso, todo programa correcto de las pruebas comprueba el formateador: no pierde nada y repetirlo no cambia nada.
    const limpio = formatear(fuente);
    if (formatear(limpio) !== limpio) throw new Error(`Dar formato dos veces no da lo mismo:\n${limpio}\n---\n${formatear(limpio)}`);
    return p;
  }

  /** Ejecuta un programa y devuelve lo que muestra; si falla, añade `! línea: mensaje`. */
  async function correr(fuente: string, otros?: Record<string, string>, vigilar?: boolean): Promise<string[]> {
    const p = preparar(fuente, base, otros, vigilar), sale: string[] = [];
    const anotar = (e: unknown) => { const l = localizar(e, p); sale.push(`! ${l.linea}: ${l.mensaje}`); };
    const $ = crearRuntime({ escribir: (l) => sale.push(l), fallar: anotar }), externos: Record<string, unknown> = { js: globalThis };
    for (const x of p.externos) if (x !== "js") externos[x] = await import(x.slice(3));
    try { await new Hilo(ejecutarModulos($, cargar(p), base, externos)).iniciar().fin; } catch (e) { anotar(e); }
    return sale;
  }

  /** Pasa las pruebas de un programa: `✓ nombre` o `✗ nombre | línea: motivo`. */
  async function probar(fuente: string, otros?: Record<string, string>): Promise<string[]> {
    const suyas: Prueba[] = pruebas = [], p = preparar(fuente, base, otros), sale: string[] = [];
    const $ = crearRuntime({ escribir: (l) => sale.push(l), fallar: (e) => sale.push(String(e)) });
    await new Hilo(ejecutarModulos($, cargar(p), base, { js: globalThis })).iniciar().fin;
    await correrPruebas(suyas, "principal", (n, e) => { const l = e === undefined ? undefined : localizar(e, p); sale.push(l ? `✗ ${n} | ${l.linea}: ${l.mensaje}` : `✓ ${n}`); });
    return sale;
  }

  function errores(fuente: string, otros?: Record<string, string>): string[] {
    try { preparar(fuente, base, otros); return []; } catch (e) {
      if (!(e instanceof ErroresCompilacion)) throw e;
      return e.errores.map((x) => `${x.posicion.linea}: ${x.message}${x.pista ? ` | ${x.pista}` : ""}`);
    }
  }
  return { base, preparar, correr, probar, errores };
}
export type Ayuda = ReturnType<typeof crearAyuda>;

export const { correr, probar, errores } = crearAyuda();
