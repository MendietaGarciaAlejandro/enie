import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";

/** Lo que ñ/usuarios (usuarios-enie.ts) necesita de Node: cifrar contraseñas, claves al azar y frenar a quien las prueba. */

/** Lo que recomienda OWASP para scrypt: 32 MB y unas décimas de segundo por contraseña. */
const N = 2 ** 15, R = 8, P = 3, LARGO = 32;
/** Cifrar cuesta a propósito: sin un tope, pedirlo mil veces a la vez pararía el servidor. Los demás esperan su turno. */
const MAX_A_LA_VEZ = 8, MAX_ESPERANDO = 200;
/** Intentos con un mismo nombre, y con cualquiera, desde el mismo sitio. */
const INTENTOS = 5, INTENTOS_DE_UN_EQUIPO = 100, ESPERA = 15 * 60_000;
/** Cuántos sitios se recuerdan: sin un tope, mandar nombres sin parar llenaría la memoria. */
const MAX_RECORDADOS = 20_000;

const cripto = () => process.getBuiltinModule("node:crypto");
let aLaVez = 0;
const turnos: (() => void)[] = [];
async function scrypt(clave: string, sal: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  if (turnos.length >= MAX_ESPERANDO) throw new ErrorEjecucion("Hay demasiada gente entrando a la vez: prueba dentro de un momento");
  if (aLaVez >= MAX_A_LA_VEZ) await new Promise<void>((r) => { turnos.push(r); }); else aLaVez++;
  try {
    // La misma «ñ» se puede escribir de dos formas según el equipo: se guarda siempre de una.
    return await new Promise((bien, mal) => cripto().scrypt(clave.normalize("NFC"), sal, LARGO, { N: n, r, p, maxmem: 256 * n * r }, (e, x) => (e ? mal(e) : bien(x))));
    // Quien acaba le deja su sitio al siguiente.
  } finally { const otro = turnos.shift(); if (otro) otro(); else aLaVez--; }
}

/** De dónde viene alguien. Con IPv6, quien tiene una dirección tiene miles: se mira solo la parte que es de su red. */
export function sitioDe(equipo: string): string {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(equipo)?.[1] ?? equipo;
  if (!v4.includes(":")) return v4;
  const [antes, despues] = v4.split("%")[0].split("::"), a = antes.split(":").filter(Boolean), b = despues?.split(":").filter(Boolean) ?? [];
  return [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b].slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(":");
}
const deEsteEquipo = (equipo: string) => /^(127\.|::1$|::ffff:127\.|$)/i.test(equipo);

/** Dos nombres que solo cambian en las mayúsculas, o en cómo se escriben por dentro las tildes, son el mismo. */
export const unificado = (t: string): string => t.normalize("NFC").trim().toLowerCase();

const fallos = new Map<string, { veces: number; hasta: number }>();
/** Cuenta uno más, y dice si todavía se puede. */
function contar(clave: string, maximo: number): boolean {
  const t = Date.now();
  let f = fallos.get(clave);
  if (!f || f.hasta < t) {
    // Al final, para que los más antiguos sean siempre los primeros.
    fallos.delete(clave);
    fallos.set(clave, f = { veces: 0, hasta: t + ESPERA });
    for (const [k, x] of fallos) { if (x.hasta >= t && fallos.size <= MAX_RECORDADOS) break; fallos.delete(k); }
  }
  return ++f.veces <= maximo;
}

export const usuarios: Biblioteca = {
  firmas: `
suspende función cifrar(clave: Texto): Texto
suspende función coincide(clave: Texto, cifrada: Texto): Lógico
función clave_al_azar(): Texto
función huella(texto: Texto): Texto
función unificado(texto: Texto): Texto
/* Cuenta un intento. Falso si ya van demasiados. */
función intento(quien: Texto, equipo: Texto): Lógico
función acierto(quien: Texto, equipo: Texto)
`,
  crear: () => ({
    async cifrar(clave: string) {
      const sal = cripto().randomBytes(16);
      return ["scrypt", N, R, P, sal.toString("base64url"), (await scrypt(clave, sal, N, R, P)).toString("base64url")].join("$");
    },
    async coincide(clave: string, cifrada: string) {
      const [que, n, r, p, sal, hecha] = cifrada.split("$");
      if (que !== "scrypt" || !hecha) throw new ErrorEjecucion("La contraseña guardada no se entiende");
      return cripto().timingSafeEqual(await scrypt(clave, Buffer.from(sal, "base64url"), Number(n), Number(r), Number(p)), Buffer.from(hecha, "base64url"));
    },
    clave_al_azar: () => cripto().randomBytes(32).toString("base64url"),
    huella: (t: string) => cripto().createHash("sha256").update(t).digest("base64url"),
    unificado,
    // Se cuenta antes de comprobarla: si no, muchos a la vez pasarían todos.
    intento(quien: string, equipo: string) {
      const sitio = sitioDe(equipo);
      // Detrás de otro servidor, todo el mundo parece venir de este equipo: ahí no se puede cortar a uno sin cortar a todos.
      return contar(`${sitio} ${quien}`, INTENTOS) && (deEsteEquipo(equipo) || contar(sitio, INTENTOS_DE_UN_EQUIPO));
    },
    acierto(quien: string, equipo: string) {
      const sitio = sitioDe(equipo), suyos = fallos.get(sitio);
      fallos.delete(`${sitio} ${quien}`);
      if (suyos) suyos.veces--;
      return null;
    },
  }),
};
