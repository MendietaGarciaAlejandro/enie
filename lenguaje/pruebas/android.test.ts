import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { buscarSdk } from "../app/android.ts";

/** «enie app --android». Aquí se mira el archivo que sale: abrirlo necesita un móvil. */

const raiz = resolve(import.meta.dirname, "../.."), dir = mkdtempSync(join(tmpdir(), "enie android ñ-")), sdk = buscarSdk();
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
const correr = (que: string, ...args: string[]) => new Promise<[number, string]>((r) => execFile(que, args, { cwd: dir }, (e, a, b) => r([e ? Number(e.code) || 1 : 0, `${a}${b}`])));
const enie = (...args: string[]) => correr(process.execPath, join(raiz, "lenguaje/enie.ts"), ...args);

test("una página como app de Android, con su nombre, su versión y lo que lleva", { timeout: 120_000, skip: !sdk && "no están las herramientas de Android" }, async () => {
  mkdirSync(join(dir, "publico"));
  writeFileSync(join(dir, "publico", "canción.txt"), "la");
  writeFileSync(join(dir, "pagina.enie"), `usar "ñ/web"\npágina("Hola") { título("Hola") }\n`);
  const [mal, dicho] = await enie("app", "pagina.enie", "sale", "--android", `--nombre=2 d'Óscar & "Peña"`.replaceAll('"', "«"), "--version=1.2.3");
  assert.equal(mal, 0, dicho);
  const [apk] = readdirSync(join(dir, "sale"));
  assert.equal(apk, "2-d-oscar-pena-1.2.3.apk");
  const ruta = join(dir, "sale", apk), exe = process.platform === "win32" ? ".exe" : "", [, datos] = await correr(join(sdk!.herramientas, `aapt2${exe}`), "dump", "badging", ruta);
  assert.match(datos, /name='es\.enie\.app\.a2doscarpena' versionCode='1002003' versionName='1\.2\.3'/);
  assert.match(datos, /application-label:'2 d\\?'Óscar & «Peña«'/);
  assert.match(datos, /launchable-activity: name='es\.enie\.Principal'/);
  assert.equal((await correr(join(sdk!.herramientas, `zipalign${exe}`), "-c", "4", ruta))[0], 0);
  // Los nombres de lo que hay en un zip van sin comprimir.
  const b = readFileSync(ruta);
  for (const n of ["classes.dex", "resources.arsc", "assets/sitio/index.html", "assets/sitio/app.js", "assets/sitio/canción.txt"]) assert.ok(b.includes(n), n);
});

test("lo que no puede ser una app de Android se explica", { timeout: 60_000 }, async () => {
  writeFileSync(join(dir, "servidor.enie"), `usar "ñ/servidor"\nservir_página("/", "pagina.enie")\nescuchar(8080)\n`);
  writeFileSync(join(dir, "datos.enie"), `usar "ñ/web"\nusar "ñ/datos"\npágina("x") { título("x") }\n`);
  writeFileSync(join(dir, "bien.enie"), `usar "ñ/web"\npágina("x") { título("x") }\n`);
  await Promise.all(([["servidor.enie", /un servidor no puede ser una app de Android/], ["datos.enie", /ñ\/datos/], ["bien.enie", /tres números/, "--version=dos"]] as [string, RegExp, string?][]).map(async ([programa, error, ...mas]) => {
    const [mal, porque] = await enie("app", programa, "nada", "--android", ...mas.map(String));
    assert.equal(mal, 1, porque);
    assert.match(porque, error);
  }));
});
