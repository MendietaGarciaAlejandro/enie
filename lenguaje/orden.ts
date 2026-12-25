import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compilar, revisar, type Entorno, type Programa } from "./nucleo/compilador.ts";
import { dibujarError, ErroresCompilacion, ErrorEnie } from "./nucleo/errores.ts";
import { formatear } from "./nucleo/formateador.ts";
import { correrPruebas } from "./biblioteca/pruebas.ts";
import { esServidor } from "./biblioteca/servidores.ts";
import { construir } from "./construir.ts";
import { cambiarContrasena } from "./contrasena.ts";
import { cargar, localizar } from "./ejecucion/ejecutor.ts";
import { rutaDeFuente } from "./fuentes.ts";
import { enTerminal, type Paquete } from "./paquete.ts";
import { codigoDePrograma, crearSitio, entornoDePagina, hacerPaginas, prepararPagina, servirSitio, type Compilar } from "./sitio.ts";
import { conocer, iniciar, pruebas, servidor } from "./terminal.ts";

const ayuda = (version: string) => `Ñ ${version}

  enie programa.enie                     ejecuta un programa
  enie revisar programa.enie             busca errores sin ejecutarlo
  enie probar [archivo o carpeta]        pasa las pruebas escritas con ñ/pruebas
  enie formatear [archivo o carpeta]     ordena el código; con --comprobar, solo dice cuál lo necesita
  enie compilar programa.enie [salida]   crea un archivo .mjs que funciona con Node, sin Ñ
  enie web programa.enie [carpeta]       abre una página hecha con ñ/web; con carpeta, la crea para publicarla;
                                         con --puerto=4321 se elige dónde se abre
  enie app programa.enie [carpeta]       hace una app de escritorio con una página o un servidor; con --instalador, su instalador;
                                         y se le puede dar --nombre="Mi app" y --version=1.0.0
  enie app programa.enie --android       hace con una página una app de Android, en un archivo .apk;
                                         con --depurar, se puede inspeccionar desde Chrome, en chrome://inspect
  enie contraseña datos.db [nombre]      pone otra contraseña a quien la haya olvidado, en un programa con ñ/usuarios`;

const nombre = (id: string) => relative(process.cwd(), id) || id;
const fuente = (id: string) => (existsSync(id) ? readFileSync(id, "utf8") : undefined);

function mostrarError(m: string, modulo?: string, linea?: number, columna?: number, pista?: string) {
  if (!modulo || !linea) { console.error(`Error: ${m}`); return; }
  const codigo = fuente(modulo);
  const e = new ErrorEnie(m, { linea, columna: columna ?? (/\S/.exec(codigo?.split(/\r?\n/)[linea - 1] ?? "")?.index ?? 0) + 1 }, pista);
  e.modulo = nombre(modulo);
  console.error(dibujarError(e, codigo));
}

function mostrarFallo(e: unknown, p: Programa, donde = "") {
  const l = localizar(e, p);
  mostrarError(donde + l.mensaje, l.modulo, l.linea);
  process.exitCode = 1;
}

function mostrarErrores(e: unknown) {
  if (!(e instanceof ErroresCompilacion)) { console.error(`Error: ${(e as Error).message}`); process.exitCode = 1; return; }
  e.errores.forEach((x, i) => { if (i) console.error(); mostrarError(x.message, x.modulo, x.posicion.linea, x.posicion.columna, x.pista); });
  process.exitCode = 1;
}

/** Los programas de una carpeta, o el propio archivo si se indica uno. */
function programas(ruta: string): string[] {
  if (statSync(ruta).isFile()) return [ruta];
  return readdirSync(ruta, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "es")).flatMap((x) => {
    const r = join(ruta, x.name);
    if (x.isDirectory()) return x.name === "node_modules" || x.name.startsWith(".") ? [] : programas(r);
    return x.isFile() && x.name.endsWith(".enie") ? [r] : [];
  });
}
/** Da formato y devuelve si todo estaba, o ha quedado, en orden. */
function ordenar(ruta: string, soloComprobar: boolean): boolean {
  let cambian = 0, mal = 0;
  for (const a of programas(ruta)) {
    try {
      // Si no es UTF-8, leerlo y volver a escribirlo lo estropearía.
      const antes = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(a));
      const lf = formatear(antes), despues = antes.includes("\r\n") ? lf.replaceAll("\n", "\r\n") : lf;
      if (antes === despues) continue;
      cambian++;
      console.log(nombre(a));
      if (!soloComprobar) writeFileSync(a, despues);
    } catch (e) {
      mal++;
      if (e instanceof ErrorEnie) mostrarError(e.message, a, e.posicion.linea, e.posicion.columna, e.pista);
      else console.error(`${nombre(a)}: ${e instanceof TypeError ? "no está en UTF-8" : (e as Error).message}`);
    }
  }
  const cuantos = `${cambian} ${cambian === 1 ? "archivo" : "archivos"}`;
  console.log(!cambian ? (mal ? "No he cambiado nada" : "Todo está en orden") : soloComprobar ? `Falta dar formato a ${cuantos}` : `He dado formato a ${cuantos}`);
  return !mal && !(soloComprobar && cambian);
}

/** Hace lo que se haya escrito detrás de «enie», con el lenguaje y los paquetes que se le den. */
export async function orden(version: string, paquetes: readonly Paquete[] = []): Promise<void> {
  const entorno: Entorno = { leer: fuente, resolver: (desde, ruta) => rutaDeFuente(dirname(desde), ruta), ...conocer(paquetes) }, entornoWeb = entornoDePagina(entorno, paquetes);

  async function ejecutar(p: Programa, alAcabar?: () => Promise<void>) {
    servidor.carpeta = dirname(p.entrada);
    const cargarModulo = createRequire(p.entrada);
    const externos: Record<string, unknown> = {};
    for (const x of p.externos) {
      if (x === "js") continue;
      const n = x.slice(3);
      try {
        const donde = n.startsWith("node:") ? n : pathToFileURL(cargarModulo.resolve(n)).href;
        externos[x] = donde.startsWith("file:node:") ? await import(n) : await import(donde);
      } catch (e) { console.error(`Error: no se pudo cargar el módulo de JavaScript "${n}": ${(e as Error).message}`); process.exitCode = 1; return; }
    }
    await iniciar(cargar(p), externos, enTerminal(paquetes, p.bibliotecas).map((q) => q.terminal!), (e, bucle) => mostrarFallo(e, p, bucle && `en «${bucle}»: `), alAcabar);
  }

  async function probar(ruta: string) {
    const usaPruebas = (a: string) => /^\s*usar\b.*"ñ\/pruebas"/m.test(fuente(a)!.normalize("NFC"));
    const archivos = statSync(ruta).isFile() ? [ruta] : programas(ruta).filter(usaPruebas);
    let bien = 0, mal = 0;
    for (const a of archivos) {
      console.log(nombre(a));
      pruebas.length = 0;
      try {
        const p = compilar(a, entorno);
        await ejecutar(p, async () => {
          const r = await correrPruebas(pruebas, a, (n, e) => {
            console.log(`  ${e === undefined ? "✓" : "✗"} ${n}`);
            if (e !== undefined) mostrarFallo(e, p);
          });
          bien += r.bien;
          mal += r.mal;
        });
      } catch (e) { mostrarErrores(e); }
    }
    if (!bien && !mal) { console.log(archivos.length ? "No hay ninguna prueba" : `No hay pruebas en ${nombre(ruta)}: se escriben con usar "ñ/pruebas"`); return; }
    console.log(`\n${mal ? `${mal} mal, ` : ""}${bien} bien`);
  }

  const compilarWeb = (entrada: string): Compilar => () => {
    try { return { programa: compilar(entrada, entornoWeb, { vigilar: true }) }; } catch (e) {
      if (!(e instanceof ErroresCompilacion)) throw e;
      return { errores: e.errores.map((x) => { x.modulo = nombre(x.modulo); return dibujarError(x, fuente(resolve(x.modulo))); }).join("\n\n") };
    }
  };
  servidor.pagina = async (programa, app) => {
    const r = rutaDeFuente(".", programa);
    if (!existsSync(r)) throw new Error(`No encuentro la página ${nombre(r)}`);
    return prepararPagina(compilarWeb(r), paquetes, app, false);
  };

  async function web(entrada: string, puerto: number, carpeta?: string) {
    if (carpeta !== undefined) {
      try { await crearSitio(compilar(entrada, entornoWeb), paquetes, resolve(carpeta)); console.log(`Página creada en ${nombre(resolve(carpeta))}`); } catch (e) { mostrarErrores(e); }
      return;
    }
    const abierta = await servirSitio(compilarWeb(entrada), paquetes, dirname(entrada), puerto);
    console.log(`${nombre(entrada)}: http://localhost:${abierta.puerto}\nSe recarga al guardar. Para terminar, Ctrl + C`);
  }

  /** Las páginas que sirve un programa, para que vayan dentro de él. */
  const susPaginas = (p: Programa) => hacerPaginas(p, paquetes, fuente, (r) => {
    const a = rutaDeFuente(".", r);
    if (!existsSync(a)) throw new Error(`no encuentro la página ${nombre(a)}`);
    return compilar(a, entornoWeb);
  });

  async function crearArchivo(p: Programa, salida: string) {
    await construir({
      stdin: { contents: codigoDePrograma(p, paquetes, await susPaginas(p)), resolveDir: dirname(fileURLToPath(import.meta.url)), loader: "js" },
      bundle: true, format: "esm", platform: "node", packages: "external", charset: "utf8", outfile: salida, logLevel: "error",
      // Los paquetes de otros los pone Node al ejecutarlo. Los de Ñ van dentro.
      plugins: [{ name: "enie", setup: (b) => b.onResolve({ filter: /^@enie\// }, (a) => ({ path: fileURLToPath(import.meta.resolve(a.path)) })) }],
    });
    console.log(`Creado ${nombre(salida)}`);
  }

  async function app(entrada: string, carpeta: string) {
    const { crearApp, prepararApp } = await import("./app/crear.ts"), opcion = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
    // Se mira primero qué es: un servidor necesita cosas que una página no puede usar.
    const usados = revisar(entrada, entorno).bibliotecas, esServidor = usados.has("ñ/servidor");
    if (!esServidor && !usados.has("ñ/web")) throw new Error("una app necesita una ventana: el programa tiene que usar ñ/web, o ñ/servidor con su página. Para uno de terminal está «enie compilar»");
    const titulo = opcion("nombre");
    if (titulo !== undefined && (!titulo.trim() || /[\\/:*?"<>|]|^\.|[. ]$/.test(titulo))) throw new Error("el nombre de una app no puede llevar signos como / : * ? ni acabar en punto");
    if (process.argv.includes("--android")) {
      if (esServidor) throw new Error("un servidor no puede ser una app de Android: hazla con su página, y que le pida los datos al servidor");
      const { crearAppAndroid } = await import("./app/android.ts");
      console.log(`Creado ${nombre(await crearAppAndroid(compilar(entrada, entornoWeb), paquetes, carpeta, { nombre: titulo, version: opcion("version"), depurar: process.argv.includes("--depurar") }))}`);
      return;
    }
    const p = compilar(entrada, esServidor ? entorno : entornoDePagina(entorno, paquetes, true)), paginas = esServidor ? await susPaginas(p) : { paginas: {}, carpetas: [] };
    if (esServidor && !Object.keys(paginas.paginas).some((x) => x.startsWith("/ ")) && !paginas.carpetas.length) throw new Error("la ventana enseña la página que haya en «/»: falta servir_página(\"/\", \"pagina.enie\")");
    if (process.argv.includes("--preparada")) { await prepararApp(p, paquetes, paginas, carpeta, { nombre: titulo }); console.log(`Preparada en ${nombre(carpeta)}`); return; }
    console.log("Creando la app: tarda un poco…");
    for (const r of await crearApp(p, paquetes, paginas, carpeta, { nombre: titulo, version: opcion("version"), instalador: process.argv.includes("--instalador") })) console.log(`Creado ${nombre(r)}`);
  }

  const args = process.argv.slice(2).filter((a) => !/^--(comprobar|instalador|preparada|android|depurar)$|^--(puerto|nombre|version)=/.test(a)), soloComprobar = process.argv.includes("--comprobar");
  const puerto = Number(process.argv.find((a) => a.startsWith("--puerto="))?.slice(9) ?? process.env.PORT ?? 4300);
  if (!(Number.isInteger(puerto) && puerto >= 0 && puerto <= 65535)) { console.error("Error: el puerto tiene que ser un número entre 0 y 65535"); process.exit(1); }
  const accion = ["ejecutar", "revisar", "compilar", "probar", "formatear", "web", "app", "contraseña"].includes(args[0]?.normalize("NFC")) ? args.shift()!.normalize("NFC") : "ejecutar";
  if (accion === "probar" || accion === "formatear") args[0] ??= ".";
  if (!args.length || args[0] === "--ayuda" || args[0] === "--help") console.log(ayuda(version));
  else if (accion === "contraseña") {
    const virtual = resolve("contraseña.enie"), conEste = (codigo: string): Entorno => ({ ...entorno, leer: (id) => (id === virtual ? codigo : fuente(id)) });
    try {
      await cambiarContrasena(esServidor(args[0]) ? args[0] : resolve(args[0]), args[1], { entrada: process.stdin, salida: process.stdout }, (codigo) => ejecutar(compilar(virtual, conEste(codigo))));
    } catch (e) { console.error(`Error: ${(e as Error).message}`); process.exitCode = 1; }
  } else {
    const entrada = resolve(args[0]);
    if (!existsSync(entrada)) { console.error(`Error: no encuentro el archivo ${args[0]}`); process.exit(1); }
    if (accion === "probar") await probar(entrada);
    else if (accion === "formatear") { if (!ordenar(entrada, soloComprobar)) process.exitCode = 1; }
    else if (accion === "web") await web(entrada, puerto, args[1]);
    else if (accion === "app") try { await app(entrada, resolve(args[1] ?? ".")); } catch (e) { mostrarErrores(e); }
    else try {
      const p = compilar(entrada, entorno);
      if (accion === "revisar") console.log("Todo bien: no hay errores");
      else if (accion === "compilar") await crearArchivo(p, resolve(args[1] ?? entrada.replace(/(\.enie)?$/, ".mjs")));
      else await ejecutar(p);
    } catch (e) { mostrarErrores(e); }
  }
}
