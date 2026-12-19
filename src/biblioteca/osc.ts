import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";
import { origen } from "../ejecucion/hilos.ts";
import type { MotorMusical } from "./musica.ts";

/**
 * OSC: mensajes por la red, como los de SuperCollider, TouchOSC o Resolume. Va por UDP, así que
 * necesita Node: funciona en la app de escritorio y en la terminal.
 */

export type Valor = number | string | boolean | null;
const relleno = (n: number) => (4 - (n % 4)) % 4;

/** Un mensaje: la ruta, los tipos de sus valores y los valores, todo en bloques de 4 bytes. */
export function escribirOsc(ruta: string, valores: Valor[]): Uint8Array<ArrayBuffer> {
  const partes: Uint8Array[] = [], numero = (poner: (v: DataView) => void) => { const v = new DataView(new ArrayBuffer(4)); poner(v); partes.push(new Uint8Array(v.buffer)); };
  const texto = (s: string) => { const b = new TextEncoder().encode(`${s}\0`); partes.push(b, new Uint8Array(relleno(b.length))); };
  let tipos = ",";
  texto(ruta);
  const hueco = partes.length;
  for (const x of valores) {
    if (x === null) tipos += "N";
    else if (typeof x === "boolean") tipos += x ? "T" : "F";
    else if (typeof x === "string") { tipos += "s"; texto(x); }
    else if (Number.isInteger(x) && Math.abs(x) < 2 ** 31) { tipos += "i"; numero((v) => v.setInt32(0, x)); }
    else { tipos += "f"; numero((v) => v.setFloat32(0, x)); }
  }
  const cuerpo = partes.splice(hueco);
  texto(tipos);
  return Uint8Array.from([...partes, ...cuerpo].flatMap((p) => [...p]));
}

/** Los mensajes de un paquete, que puede traer varios. Lo que no se entiende se deja pasar. */
export function leerOsc(datos: Uint8Array): [ruta: string, valores: Valor[]][] {
  const v = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
  let p = 0;
  const texto = () => {
    const fin = datos.indexOf(0, p);
    if (fin < 0) throw new Error("texto sin cerrar");
    const s = new TextDecoder().decode(datos.subarray(p, fin));
    p = fin + 1 + relleno(fin + 1);
    return s;
  };
  const ruta = texto();
  if (ruta === "#bundle") {
    const r: [string, Valor[]][] = [];
    for (p += 8; p + 4 <= datos.length;) { const n = v.getInt32(p); p += 4; if (n <= 0 || p + n > datos.length) break; r.push(...leerOsc(datos.subarray(p, p + n))); p += n; }
    return r;
  }
  if (!ruta.startsWith("/")) return [];
  const valores: Valor[] = [];
  for (const t of p < datos.length ? texto().slice(1) : "") {
    switch (t) {
      case "i": valores.push(v.getInt32(p)); p += 4; break;
      // Con 7 cifras, que es lo que guarda: 0.7, y no 0.699999988.
      case "f": valores.push(Number(v.getFloat32(p).toPrecision(7))); p += 4; break;
      case "d": valores.push(v.getFloat64(p)); p += 8; break;
      case "h": valores.push(Number(v.getBigInt64(p))); p += 8; break;
      case "s": case "S": valores.push(texto()); break;
      case "T": valores.push(true); break;
      case "F": valores.push(false); break;
      case "N": valores.push(null); break;
      case "b": { const n = v.getInt32(p); p += 4 + n + relleno(n); valores.push(null); break; }
      default: return [[ruta, valores]];
    }
  }
  return [[ruta, valores]];
}

type Emisor = import("node:dgram").Socket;

export function crearOsc(motor: () => MotorMusical): Biblioteca {
  const emisores = new Map<boolean, Emisor>();
  const dgram = () => process.getBuiltinModule("node:dgram");
  /** Para hablar con este equipo, el socket se abre solo en él: abierto a la red, Windows pondría en marcha su cortafuegos. */
  const emisor = (equipo: string): Emisor => {
    const local = /^(localhost$|127\.)/i.test(equipo);
    let s = emisores.get(local);
    if (!s) {
      emisores.set(local, s = dgram().createSocket("udp4"));
      // Si nadie escucha no pasa nada: en UDP es lo normal.
      s.on("error", () => {});
      s.bind(0, local ? "127.0.0.1" : undefined);
      s.unref();
    }
    return s;
  };
  const puertoValido = (n: number) => { if (!(Number.isInteger(n) && n >= 1 && n <= 65535)) throw new ErrorEjecucion("El puerto tiene que ser un número entero entre 1 y 65535"); };
  return {
    firmas: `
/* Manda un mensaje a otro programa, en este equipo o en otro de la red. El puerto de fábrica es el de SuperCollider. */
función osc(ruta: Texto, valores: Lista<Cualquiera> = [], puerto: Número = 57120, equipo: Texto = "127.0.0.1")
/* Se ejecuta con cada mensaje que llega a ese puerto: recibe su ruta y sus valores. Con «red», también los de otros equipos. */
función escuchar_osc(puerto: Número, red: Lógico = falso, bloque: (Texto, Lista<Cualquiera>) => Nada)
`,
    crear: () => {
      const m = motor();
      return {
        osc(ruta: string, valores: unknown[] = [], puerto = 57120, equipo = "127.0.0.1") {
          origen.tramo = origen.marcas = undefined;
          if (!ruta.startsWith("/")) throw new ErrorEjecucion(`La ruta de un mensaje OSC empieza por «/»: "/${ruta}"`);
          puertoValido(puerto);
          const raro = valores.find((x) => x !== null && !["number", "string", "boolean"].includes(typeof x));
          if (raro !== undefined) throw new ErrorEjecucion("Por OSC solo se pueden mandar números, textos, lógicos y nulos");
          const datos = escribirOsc(ruta, valores as Valor[]), espera = (m.segundos(m.pulso()) - m.salida.ahora()) * 1000;
          setTimeout(() => emisor(equipo).send(datos, puerto, equipo, () => {}), Math.max(0, espera));
          return null;
        },
        escuchar_osc(puerto: number, red = false, bloque: unknown) {
          puertoValido(puerto);
          m.escuchar(`osc ${puerto}${red ? " red" : ""}`, bloque, (lanzar, fallar) => {
            const s = dgram().createSocket("udp4");
            s.on("message", (d) => { let todos: [string, Valor[]][] = []; try { todos = leerOsc(d); } catch { /* un paquete roto */ } for (const x of todos) lanzar(...x); });
            s.on("error", (e: NodeJS.ErrnoException) => fallar(new ErrorEjecucion(e.code === "EADDRINUSE" ? `Otro programa ya está usando el puerto ${puerto}` : `No se puede escuchar en el puerto ${puerto}: ${e.message}`)));
            s.bind(puerto, red ? undefined : "127.0.0.1");
            return () => { try { s.close(); } catch { /* ya estaba cerrado */ } };
          });
          return null;
        },
      };
    },
  };
}
