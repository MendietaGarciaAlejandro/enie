import { ErrorEjecucion } from "../ejecucion/errores.ts";
import type { Runtime } from "../ejecucion/runtime.ts";
import { deJson } from "./red.ts";

/** Bases de datos que están en un servidor: PostgreSQL, y MySQL o MariaDB. Aquí solo lo que cambia de una a otra. */

/** Un valor ya preparado para una consulta: `Decimal`, fechas y enumeraciones llegan como texto. */
export type Valor = null | string | number | boolean;
export type Fila = Record<string, unknown>;
export interface Cliente {
  /** `textos` son los trozos de SQL, y entre cada dos va un valor. */
  pedir(textos: readonly string[], valores: Valor[]): Promise<{ filas: Fila[]; cuantas: number }>;
}
export interface Servidor extends Cliente {
  /** Aparta una conexión para una transacción. Al soltarla, si algo ha ido mal, se tira. */
  apartar(): Promise<Cliente & { soltar(mal: boolean): void }>;
  cerrar(): void;
}

export const esServidor = (ruta: string): boolean => /^(postgres|postgresql|mysql|mariadb):\/\//i.test(ruta);
/** Cuál es, para decírselo a alguien: sin el usuario ni la contraseña. */
export const nombreDe = (ruta: string): string => { try { const u = new URL(ruta); return `${decodeURIComponent(u.pathname.slice(1))} en ${u.host}`; } catch { return "la base de datos"; } };
export const motorDe = (ruta: string): "postgresql" | "mysql" => (/^postgres/i.test(ruta) ? "postgresql" : "mysql");

/** Conexiones abiertas a la vez, como mucho. */
const CUANTAS = 10, ESPERA_MS = 10_000;

async function traer<T>(nombre: string, traer: () => Promise<T>): Promise<T> {
  try { return await traer(); } catch (e) {
    throw new ErrorEjecucion(`Para usar esta base de datos hace falta su librería: npm install ${nombre}`, e);
  }
}

/** Lo que puede ir mal al conectar, dicho para quien programa. Nunca se enseña la contraseña, que va en la dirección. */
function alConectar(e: unknown, ruta: string): ErrorEjecucion {
  const { code = "", message = "" } = e as { code?: string; message?: string };
  let host = "el servidor", base = "";
  try { const u = new URL(ruta); host = u.host; base = decodeURIComponent(u.pathname.slice(1)); } catch { /* se dice sin más detalle */ }
  if (/^(28|ER_ACCESS_DENIED)/.test(code)) return new ErrorEjecucion(`${host} no acepta ese usuario o esa contraseña`, e);
  if (/^(3D000|ER_BAD_DB_ERROR)$/.test(code)) return new ErrorEjecucion(`En ${host} no existe la base de datos «${base}»`, e);
  if (/^(ECONN|ENOTFOUND|EHOST|ENET|ETIMEDOUT|EAI_|PROTOCOL_CONNECTION_LOST)/.test(code) || /timeout|terminated/i.test(message)) return new ErrorEjecucion(`No se puede conectar con la base de datos de ${host}`, e);
  return new ErrorEjecucion(`No se puede usar la base de datos de ${host}: ${message || code}`, e);
}

export async function conectar($: Runtime, ruta: string): Promise<Servidor> {
  try { new URL(ruta); } catch { throw new ErrorEjecucion("La dirección no se entiende: escribe algo como postgres://usuario:contraseña@servidor/base"); }
  const s = await (motorDe(ruta) === "postgresql" ? conectarPostgres($, ruta) : conectarMysql($, ruta));
  // Que se sepa ahora si no se puede, y no en la primera consulta.
  try { await s.pedir(["SELECT 1"], []); } catch (e) { s.cerrar(); throw alConectar(e, ruta); }
  return s;
}

const entero = (t: string) => { const n = Number(t); return Number.isSafeInteger(n) ? n : t; };
const sinFraccion = (t: string) => t.replace(/\.\d+$/, "");

async function conectarPostgres($: Runtime, ruta: string): Promise<Servidor> {
  const { default: pg } = await traer("pg", () => import("pg"));
  const decimal = (t: string) => $.Decimal.leer(t) ?? t;
  /** Cómo se lee cada tipo, por su número. Los demás, como fechas y textos, se dejan como llegan. */
  const TIPOS: Record<number, (t: string) => unknown> = {
    16: (t) => t === "t", 20: entero, 21: entero, 23: entero, 26: entero, 700: Number, 701: Number, 1700: decimal,
    114: (t) => deJson($, t), 3802: (t) => deJson($, t), 1083: sinFraccion, 1114: sinFraccion,
  };
  const types = { getTypeParser: (oid: number) => TIPOS[oid] ?? ((t: string) => t) };
  const pool = new pg.Pool({ connectionString: ruta, max: CUANTAS, connectionTimeoutMillis: ESPERA_MS, allowExitOnIdle: true, types });
  // Si el servidor se reinicia, las conexiones que no se usan se pierden: se abrirán otras.
  pool.on("error", () => {});
  const de = (c: { query: typeof pool.query }): Cliente => ({
    async pedir(textos, valores) {
      const r = await c.query({ text: textos.reduce((s, t, i) => `${s}$${i}${t}`), values: valores });
      return { filas: r.rows ?? [], cuantas: r.rowCount ?? 0 };
    },
  });
  return {
    ...de(pool),
    async apartar() { const c = await pool.connect(); return { ...de(c), soltar: (mal) => c.release(mal) }; },
    cerrar: () => { pool.end().catch(() => {}); },
  };
}

async function conectarMysql($: Runtime, ruta: string): Promise<Servidor> {
  const mysql = await traer("mysql2", () => import("mysql2/promise"));
  const pool = mysql.createPool({ uri: ruta.replace(/^mariadb:/i, "mysql:"), connectionLimit: CUANTAS, connectTimeout: ESPERA_MS, dateStrings: true, supportBigNumbers: true, charset: "utf8mb4" });
  // Una conexión que no se está usando no tiene que mantener el programa en marcha.
  type Suya = { stream: { ref(): void; unref(): void } };
  const suceso = pool.pool as unknown as { on(que: "acquire" | "release", f: (c: Suya) => void): void };
  suceso.on("acquire", (c) => c.stream.ref());
  suceso.on("release", (c) => c.stream.unref());
  /** DECIMAL llega como texto, y con él sus dos números de tipo. */
  const DECIMALES = new Set([0, 246]), HORAS = new Set([7, 11, 12]), JSON_ = 245;
  type Columna = { name: string; columnType?: number; type?: number };
  const leer = (filas: Fila[], columnas: Columna[]): Fila[] => filas.map((f) => $.mapa(columnas.map(({ name, columnType, type }) => {
    const v = f[name], t = columnType ?? type ?? -1;
    if (typeof v === "string") return [name, DECIMALES.has(t) ? $.Decimal.leer(v) ?? v : HORAS.has(t) ? sinFraccion(v) : v] as const;
    return [name, t === JSON_ && v !== null && typeof v === "object" ? deJson($, JSON.stringify(v)) : v ?? null] as const;
  })));
  const de = (c: Pick<typeof pool, "query" | "execute">): Cliente => ({
    async pedir(textos, valores) {
      // Los enteros van como texto: LIMIT no acepta un número con decimales, que es como se mandan los de JavaScript.
      const suyos = valores.map((v) => (typeof v === "boolean" ? Number(v) : typeof v === "number" && Number.isInteger(v) ? String(v) : v));
      // Crear tablas y cosas así no siempre se puede preparar antes; y sin valores no hace falta.
      const [r, columnas] = suyos.length ? await c.execute(textos.join("?"), suyos) : await c.query(textos.join("?"));
      return Array.isArray(r) ? { filas: leer(r as Fila[], (columnas ?? []) as Columna[]), cuantas: r.length } : { filas: [], cuantas: (r as { affectedRows?: number }).affectedRows ?? 0 };
    },
  });
  return {
    ...de(pool),
    async apartar() { const c = await pool.getConnection(); return { ...de(c as never), soltar: (mal) => { if (mal) c.destroy(); else c.release(); } }; },
    cerrar: () => { pool.end().catch(() => {}); },
  };
}
