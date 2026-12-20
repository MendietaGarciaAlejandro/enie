import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, watch, writeFileSync, type FSWatcher } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * La carpeta de Ñ Studio: las canciones y los bloques de cada uno, en archivos .enie que se pueden copiar y editar con otro programa.
 * La usan la app y la extensión de VS Code, así que tiene que estar donde las dos la encuentren sin preguntar.
 */
export const CARPETA = join(homedir(), "Ñ Studio");

const ESTANTES = ["canciones", "bloques"] as const;
export type Estante = (typeof ESTANTES)[number];
export interface Guardada { nombre: string; codigo: string }

/** Nadie escribe a mano un programa tan grande: será otra cosa con la misma extensión. */
const MAXIMO = 2 ** 20;
const ESPERA_MS = 150, INTENTOS = 20;

/** Si un nombre vale para un archivo en cualquier sistema. Es también lo que impide salirse de la carpeta. */
export const nombreValido = (n: unknown): n is string =>
  typeof n === "string" && n.length > 0 && n.length <= 100 && !/[\\/:*?"<>|\p{Cc}]/u.test(n) && !/^[. ]|[. ]$/.test(n) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n);

export class Estanteria {
  carpeta: string;
  /** Cómo quedó cada archivo la última vez que se leyó o se escribió aquí. */
  private sabido = new Map<string, string>();
  private pendientes = new Map<string, string>();
  private espera?: ReturnType<typeof setTimeout>;
  private intentos = 0;
  private vigias: FSWatcher[] = [];
  private aviso?: ReturnType<typeof setTimeout>;
  private alFallar: (mensaje: string) => void;

  constructor(carpeta: string, alFallar: (mensaje: string) => void = () => {}) { this.carpeta = carpeta; this.alFallar = alFallar; }

  private ruta(estante: Estante, nombre: string): string {
    if (!ESTANTES.includes(estante)) throw new Error(`No hay ningún estante «${estante}»`);
    if (!nombreValido(nombre)) throw new Error(`«${nombre}» no vale como nombre de archivo`);
    return join(this.carpeta, estante, `${nombre}.enie`);
  }
  private mirar(estante: Estante): (Guardada & { ruta: string })[] {
    let archivos: string[];
    try { archivos = readdirSync(join(this.carpeta, estante)); } catch { return []; }
    return archivos.filter((a) => a.endsWith(".enie") && nombreValido(a.slice(0, -5))).flatMap((a) => {
      const nombre = a.slice(0, -5), ruta = this.ruta(estante, nombre);
      try {
        const s = statSync(ruta);
        if (!s.isFile() || s.size > MAXIMO) return [];
        // Lo que no esté en UTF-8 no se enseña: al guardarlo se estropearía.
        return [{ nombre, ruta, codigo: new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(ruta)).replaceAll("\r\n", "\n") }];
      } catch { return []; }
    });
  }
  leer(estante: Estante): Guardada[] {
    this.volcar();
    for (const r of [...this.sabido.keys()]) if (r.startsWith(join(this.carpeta, estante))) this.sabido.delete(r);
    const hay = this.mirar(estante);
    for (const x of hay) this.sabido.set(x.ruta, x.codigo);
    return hay.map(({ nombre, codigo }) => ({ nombre, codigo })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  }

  /** Se escribe un momento después, para no hacerlo en cada letra. */
  guardar(estante: Estante, nombre: string, codigo: string): void {
    const r = this.ruta(estante, nombre);
    if (this.sabido.get(r) === codigo) return;
    this.sabido.set(r, codigo);
    this.pendientes.set(r, codigo);
    this.intentos = 0;
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.volcar(), ESPERA_MS);
  }
  /** Escribe ya lo que falte. */
  volcar(): void {
    clearTimeout(this.espera);
    for (const [r, codigo] of this.pendientes) {
      try {
        for (const e of ESTANTES) mkdirSync(join(this.carpeta, e), { recursive: true });
        // Con otro nombre primero: si se va la luz a medias, queda lo que había.
        writeFileSync(`${r}.tmp`, codigo);
        renameSync(`${r}.tmp`, r);
        this.pendientes.delete(r);
      } catch (e) {
        // En Windows, un antivirus puede tenerlo abierto un momento.
        if (++this.intentos < INTENTOS) this.espera = setTimeout(() => this.volcar(), ESPERA_MS);
        else this.alFallar(`No se ha podido guardar: ${(e as Error).message}`);
      }
    }
  }
  renombrar(estante: Estante, nombre: string, nuevo: string): void {
    const de = this.ruta(estante, nombre), a = this.ruta(estante, nuevo);
    this.volcar();
    const codigo = this.sabido.get(de);
    // Una canción recién empezada puede no tener archivo todavía.
    if (codigo === undefined) return;
    renameSync(de, a);
    this.sabido.delete(de);
    this.sabido.set(a, codigo);
  }
  borrar(estante: Estante, nombre: string): void {
    const r = this.ruta(estante, nombre);
    this.pendientes.delete(r);
    this.sabido.delete(r);
    rmSync(r, { force: true });
  }

  /** Avisa cuando otro programa cambia algo. Lo que se guarda desde aquí no cuenta. */
  vigilar(alCambiar: () => void): void {
    for (const e of ESTANTES) {
      mkdirSync(join(this.carpeta, e), { recursive: true });
      const v = watch(join(this.carpeta, e), () => {
        clearTimeout(this.aviso);
        this.aviso = setTimeout(() => {
          const hay = ESTANTES.flatMap((x) => this.mirar(x));
          if (this.pendientes.size) return;
          if (hay.length !== this.sabido.size || hay.some((x) => this.sabido.get(x.ruta) !== x.codigo)) alCambiar();
        }, ESPERA_MS);
      });
      // Si alguien borra la carpeta, deja de mirarse, y se vuelve a crear al guardar.
      v.on("error", () => v.close());
      this.vigias.push(v);
    }
  }
  cerrar(): void {
    clearTimeout(this.aviso);
    this.volcar();
    clearTimeout(this.espera);
    for (const v of this.vigias.splice(0)) v.close();
  }
}
