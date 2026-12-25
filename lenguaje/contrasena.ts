import { existsSync } from "node:fs";
import { basename } from "node:path";
import { createInterface } from "node:readline";
import { Writable, type Readable } from "node:stream";
import { esServidor, nombreDe } from "./biblioteca/servidores.ts";
import { unificado } from "./biblioteca/usuarios.ts";

/**
 * `enie contraseña datos.db`: pone otra contraseña a quien la haya olvidado, también a quien administra.
 * No pide la de antes: quien puede escribir en la base de datos ya puede hacer cualquier cosa con ella.
 */

interface Cuenta { id: number; nombre: string; único: string; administrador: number }
export interface Consola { entrada: Readable & { isTTY?: boolean }; salida: Writable }

/** Hace preguntas. En una terminal, lo que es secreto no se ve al escribirlo; si no, se lee una línea para cada una. */
export function preguntador({ entrada, salida }: Consola) {
  let callada = false;
  const eco = new Writable({ write(x, _, sigue) { if (!callada) salida.write(x); sigue(); } });
  const terminal = !!entrada.isTTY, rl = createInterface({ input: entrada, output: terminal ? eco : undefined, terminal }), lineas = rl[Symbol.asyncIterator]();
  // Con Ctrl + C se deja todo como estaba.
  rl.on("SIGINT", () => { salida.write("\nNo se ha cambiado nada\n"); process.exit(1); });
  return {
    async preguntar(que: string, secreto = false): Promise<string> {
      if (terminal) { salida.write(que); callada = secreto; }
      const l = await lineas.next();
      if (terminal && secreto) { callada = false; salida.write("\n"); }
      return l.done ? "" : l.value;
    },
    cerrar: () => rl.close(),
  };
}

/** El cambio lo hace la propia biblioteca ñ/usuarios, con sus mismas reglas. */
export const CAMBIAR = `usar "ñ/datos"
usar "ñ/usuarios"
usar "js" como js

constante orden = js.enie_orden
intentar {
    abrir_cuentas(abrir(orden.bd)).cambiar_contraseña(orden.id, orden.nueva)
} capturar e { orden.fallar(e.mensaje) }
`;
/** En un servidor, quién hay también se pregunta con Ñ. */
const LISTAR = `usar "ñ/datos"
usar "ñ/usuarios"
usar "js" como js

constante orden = js.enie_orden
intentar {
    constante bd = abrir(orden.bd)
    para c en abrir_cuentas(bd).todas() { orden.apuntar(c.id, c.nombre, c.administrador) }
    bd.cerrar()
} capturar e { orden.fallar(e.mensaje) }
`;

function delArchivo(bd: string, archivo: string): Cuenta[] {
  // Abrir una que no existe la crearía.
  if (!existsSync(bd)) throw new Error(`no encuentro la base de datos ${archivo}`);
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  try {
    const db = new DatabaseSync(bd, { readOnly: true });
    try { return db.prepare("SELECT id, nombre, único, administrador FROM enie_usuarios ORDER BY único").all() as unknown as Cuenta[]; } finally { db.close(); }
  } catch (e) {
    throw new Error(/no such table/.test(String(e)) ? `en ${archivo} no hay cuentas de ñ/usuarios` : `${archivo} no es una base de datos que se pueda leer`);
  }
}

/** `ejecutar` pasa un programa de Ñ. Lanza un error, para leer, si no se puede cambiar. */
export async function cambiarContrasena(bd: string, quien: string | undefined, consola: Consola, ejecutar: (programa: string) => Promise<void>): Promise<void> {
  const decir = (s: string) => consola.salida.write(`${s}\n`), archivo = esServidor(bd) ? nombreDe(bd) : basename(bd), minuscula = (s: string) => `${s[0].toLowerCase()}${s.slice(1)}`;
  /** Pasa uno de los programas de arriba. Devuelve lo que haya fallado. */
  const pasar = async (programa: string, mas: object) => {
    let fallo: string | undefined;
    const global = globalThis as { enie_orden?: unknown };
    global.enie_orden = { bd, fallar: (m: string) => { fallo = m; }, ...mas };
    try { await ejecutar(programa); } finally { delete global.enie_orden; }
    return fallo;
  };
  const cuentas = esServidor(bd) ? [] as Cuenta[] : delArchivo(bd, archivo);
  if (esServidor(bd)) {
    const fallo = await pasar(LISTAR, { apuntar: (id: number, nombre: string, administrador: boolean) => cuentas.push({ id, nombre, único: unificado(nombre), administrador: Number(administrador) }) });
    if (fallo) throw new Error(minuscula(fallo));
  }
  if (!cuentas.length) throw new Error(`en ${archivo} todavía no hay ninguna cuenta`);

  const p = preguntador(consola);
  try {
    if (quien === undefined) {
      decir(`Cuentas de ${archivo}:`);
      for (const c of cuentas) decir(`  ${c.nombre}${c.administrador ? " (administra)" : ""}`);
      quien = cuentas.length === 1 ? cuentas[0].nombre : await p.preguntar("¿De quién es la contraseña? ");
    }
    const cuenta = cuentas.find((c) => c.único === unificado(quien!));
    if (!cuenta) throw new Error(`en ${archivo} no hay nadie que se llame «${quien}»`);
    const nueva = await p.preguntar(`Contraseña nueva para ${cuenta.nombre}: `, true);
    if (nueva !== await p.preguntar("Otra vez, para comprobarla: ", true)) throw new Error("las dos no son iguales. No se ha cambiado nada");

    const fallo = await pasar(CAMBIAR, { id: cuenta.id, nueva });
    if (fallo) throw new Error(`${minuscula(fallo)}. No se ha cambiado nada`);
    decir(`Hecho: ${cuenta.nombre} ya puede entrar con la nueva. Se han cerrado las sesiones que tuviera abiertas.`);
  } finally { p.cerrar(); }
}
