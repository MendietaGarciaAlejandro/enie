import type { Sent } from "./arbol.ts";
import { FECHAS } from "../biblioteca/fechas.ts";
import { USUARIOS } from "../biblioteca/usuarios-enie.ts";
import { Comprobador, propagar, type Ayuda, type Exportados } from "./comprobador.ts";
import { ErroresCompilacion, ErrorEnie, parecido } from "./errores.ts";
import { generar, type CodigoModulo, type Opciones } from "./generador.ts";
import { sinTildes, normalizar } from "./lexico.ts";
import { analizarSintaxis } from "./sintaxis.ts";

export interface Entorno {
  /** Código de un archivo, o `undefined` si no existe. */
  leer(id: string): string | undefined;
  /** Identifica el archivo `ruta` visto desde el módulo `desde`. */
  resolver(desde: string, ruta: string): string;
  /** Firmas de cada biblioteca hecha en JavaScript: "ñ/tiempo" → "función dormir(…)". */
  firmas: Record<string, string>;
  /** Bibliotecas escritas en Ñ, además de las del lenguaje: "ñ/música" → su código. Se compilan con el programa, como un archivo más. */
  escritas?: Record<string, string>;
  /** Bibliotecas que existen, pero no en este entorno. */
  ausentes?: Record<string, string>;
  /** Textos que valen en un parámetro, para sugerirlos: "acorde.tipo" → mayor, menor… Con «*», en el de cualquier función. */
  valores?: Record<string, readonly string[]>;
}
export interface Modulo extends CodigoModulo { id: string }
export interface Programa { modulos: Modulo[]; entrada: string; externos: string[]; bibliotecas: string[] }

/** Las del lenguaje que están escritas en Ñ. */
const PROPIAS = { "ñ/fechas": FECHAS, "ñ/usuarios": USUARIOS };
/** Todas las escritas en Ñ, por su nombre sin tildes. */
const escritasDe = (e: Entorno) => new Map(Object.entries({ ...PROPIAS, ...e.escritas }).map(([nombre, codigo]) => [sinTildes(nombre), { nombre, codigo }]));
/** La parte en JavaScript de una biblioteca escrita en Ñ, como «ñ/motor_usuarios». Se puede usar, pero no se anuncia. */
const esInterna = (n: string) => /^ñ\/motor(_|$)/.test(n);

const firmasListas = new Map<string, Exportados>();
function exportaBiblioteca(id: string, firmas: string): Exportados {
  let e = firmasListas.get(firmas);
  if (!e) firmasListas.set(firmas, e = new Comprobador(id, true).declararFirmas(firmas));
  return e;
}

/** Los nombres que admite `usar`, como se escriben. Sin contar los archivos propios ni JavaScript. */
export function modulosDisponibles(entorno: Entorno): string[] {
  const escritas = escritasDe(entorno);
  return [...Object.keys(entorno.firmas), ...escritas.keys()].filter((n) => !entorno.ausentes?.[n] && !esInterna(n)).sort().map((n) => escritas.get(n)?.nombre ?? (n === "ñ/matematicas" ? "ñ/matemáticas" : n));
}

export interface Revision {
  errores: ErrorEnie[];
  /** Falso si algo impidió comprobar todo el programa. */
  sintaxisCorrecta: boolean;
  arboles: { id: string; arbol: Sent[] }[];
  externos: Set<string>;
  bibliotecas: Set<string>;
}

/** Comprueba un programa y los archivos que usa, sin generar código. Nunca lanza los errores del programa. */
export function revisar(entrada: string, entorno: Entorno, ayuda: Ayuda = {}): Revision {
  const hechos = new Map<string, Exportados>();
  const arboles: { id: string; arbol: Sent[] }[] = [];
  const enCurso: string[] = [];
  const externos = new Set<string>(), bibliotecas = new Set<string>(), escritas = escritasDe(entorno);
  const comprobadores: Comprobador[] = [];
  /** Un error que no deja seguir. */
  const fallo = (modulo: string, e: ErrorEnie): never => {
    e.modulo = modulo;
    throw e;
  };

  function modulo(id: string, fuente: string): void {
    enCurso.push(id);
    let arbol: Sent[];
    try { arbol = analizarSintaxis(fuente); } catch (e) {
      if (e instanceof ErrorEnie) return fallo(id, e);
      throw e;
    }
    for (const s of arbol) {
      if (s.k !== "usar") continue;
      if (s.modulo === "js" || s.modulo.startsWith("js:")) { s.id = s.modulo; externos.add(s.modulo); continue; }
      const nombre = sinTildes(s.modulo);
      if (Object.hasOwn(entorno.firmas, nombre)) {
        s.id = nombre;
        bibliotecas.add(nombre);
        hechos.set(nombre, exportaBiblioteca(nombre, entorno.firmas[nombre]));
        continue;
      }
      const escrita = escritas.get(nombre);
      if (escrita && !entorno.ausentes?.[nombre]) {
        s.id = nombre;
        if (!hechos.has(nombre)) modulo(nombre, escrita.codigo);
        continue;
      }
      const ausente = entorno.ausentes?.[nombre];
      if (ausente) fallo(id, new ErrorEnie(`"${s.modulo}" no está disponible aquí`, s.pos, ausente));
      if (!s.modulo.startsWith(".")) {
        const p = parecido(nombre, [...Object.keys(entorno.firmas), ...escritas.keys()]);
        fallo(id, new ErrorEnie(`No existe el módulo "${s.modulo}"`, s.pos, p ? `¿Querías decir "${p}"?` : `Para usar un archivo tuyo: usar "./${s.modulo}"`));
      }
      s.id = entorno.resolver(id, s.modulo);
      if (hechos.has(s.id)) continue;
      if (enCurso.includes(s.id)) fallo(id, new ErrorEnie(`"${s.modulo}" ya está usando este archivo, y no pueden usarse el uno al otro`, s.pos, "Mueve lo que comparten a un tercer archivo"));
      const f = entorno.leer(s.id);
      if (f === undefined) fallo(id, new ErrorEnie(`No encuentro el archivo "${s.modulo}"`, s.pos));
      modulo(s.id, f!);
    }
    const c = new Comprobador(id, false, id === entrada ? ayuda : {}, normalizar(fuente));
    c.comprobar(arbol, (m) => hechos.get(m)!);
    comprobadores.push(c);
    hechos.set(id, c.exporta);
    arboles.push({ id, arbol });
    enCurso.pop();
  }

  const fuente = entorno.leer(entrada);
  if (fuente === undefined) throw new Error(`No encuentro el archivo ${entrada}`);
  let grave: ErrorEnie | undefined;
  try {
    modulo(entrada, fuente);
    propagar(comprobadores);
  } catch (e) {
    if (!(e instanceof ErrorEnie)) throw e;
    grave = e;
  }
  return { errores: [...comprobadores.flatMap((c) => c.errores), ...(grave ? [grave] : [])], sintaxisCorrecta: !grave, arboles, externos, bibliotecas };
}

export function compilar(entrada: string, entorno: Entorno, opciones: Opciones = {}): Programa {
  const { errores, arboles, externos, bibliotecas } = revisar(entrada, entorno);
  if (errores.length) throw new ErroresCompilacion(errores);
  return {
    entrada, externos: [...externos], bibliotecas: [...bibliotecas],
    modulos: arboles.map(({ id, arbol }) => ({ id, ...generar(arbol, { ...opciones, origen: id === entrada ? opciones.origen : undefined }) })),
  };
}
