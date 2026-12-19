import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";

/** Lo que ñ/usuarios (usuarios-enie.ts) necesita de Node: cifrar contraseñas, claves al azar y frenar a quien las prueba. */

/** Lo que recomienda OWASP para scrypt: 32 MB y unas décimas de segundo por contraseña. */
const N = 2 ** 15, R = 8, P = 3, LARGO = 32;
/** Cifrar cuesta a propósito: sin un tope, pedirlo mil veces a la vez pararía el servidor. */
const MAX_A_LA_VEZ = 8;
const INTENTOS = 5, ESPERA = 15 * 60_000;

const cripto = () => process.getBuiltinModule("node:crypto");
let aLaVez = 0;
async function scrypt(clave: string, sal: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  if (aLaVez >= MAX_A_LA_VEZ) throw new ErrorEjecucion("Hay demasiada gente entrando a la vez: prueba dentro de un momento");
  aLaVez++;
  try {
    // La misma «ñ» se puede escribir de dos formas según el equipo: se guarda siempre de una.
    return await new Promise((bien, mal) => cripto().scrypt(clave.normalize("NFC"), sal, LARGO, { N: n, r, p, maxmem: 256 * n * r }, (e, x) => (e ? mal(e) : bien(x))));
  } finally { aLaVez--; }
}

/** Dos nombres que solo cambian en las mayúsculas, o en cómo se escriben por dentro las tildes, son el mismo. */
export const unificado = (t: string): string => t.normalize("NFC").trim().toLowerCase();

const fallos = new Map<string, { veces: number; hasta: number }>();

export const usuarios: Biblioteca = {
  firmas: `
suspende función cifrar(clave: Texto): Texto
suspende función coincide(clave: Texto, cifrada: Texto): Lógico
función clave_al_azar(): Texto
función huella(texto: Texto): Texto
función unificado(texto: Texto): Texto
/* Cuenta un intento. Falso si ya van demasiados. */
función intento(quien: Texto): Lógico
función acierto(quien: Texto)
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
    intento(quien: string) {
      const t = Date.now();
      if (fallos.size > 10_000) for (const [k, f] of fallos) if (f.hasta < t) fallos.delete(k);
      let f = fallos.get(quien);
      if (!f || f.hasta < t) fallos.set(quien, f = { veces: 0, hasta: t + ESPERA });
      // Se cuenta antes de comprobarla: si no, muchos a la vez pasarían todos.
      return ++f.veces <= INTENTOS;
    },
    acierto: (quien: string) => { fallos.delete(quien); return null; },
  }),
};
