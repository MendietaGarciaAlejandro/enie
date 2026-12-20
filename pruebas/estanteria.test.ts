import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Estanteria, nombreValido } from "../escritorio/estanteria.ts";

/** La carpeta de Ñ Studio, con las canciones y los bloques en archivos. */

const raiz = mkdtempSync(join(tmpdir(), "enie estantería ñ-"));
after(() => rmSync(raiz, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
let n = 0;
const nueva = (alFallar?: (m: string) => void) => { const carpeta = join(raiz, String(++n)); return { carpeta, s: new Estanteria(carpeta, alFallar), en: (...r: string[]) => join(carpeta, ...r) }; };
async function hasta(f: () => unknown, que: string) {
  for (const t = Date.now(); Date.now() - t < 10_000;) { if (f()) return; await new Promise((r) => setTimeout(r, 10)); }
  throw new Error(`No ha llegado a pasar: ${que}`);
}

test("guarda, lee, cambia de nombre y borra", () => {
  const { s, en } = nueva();
  assert.deepEqual(s.leer("canciones"), []);
  s.guardar("canciones", "Canción 10", "a");
  s.guardar("canciones", "Canción 2", "b");
  s.guardar("canciones", "Canción 2", "c");
  s.guardar("bloques", "ritmo", "función ritmo() {}");
  assert.deepEqual(s.leer("canciones"), [{ nombre: "Canción 2", codigo: "c" }, { nombre: "Canción 10", codigo: "a" }]);
  s.renombrar("canciones", "Canción 2", "¿Tema?".replaceAll("?", ""));
  s.borrar("canciones", "Canción 10");
  assert.deepEqual(readdirSync(en("canciones")), ["¿Tema.enie"]);
  assert.equal(readFileSync(en("bloques", "ritmo.enie"), "utf8"), "función ritmo() {}");
  // Cambiar solo las mayúsculas no la pierde, aunque para el sistema sea el mismo archivo.
  s.renombrar("bloques", "ritmo", "Ritmo");
  assert.deepEqual(s.leer("bloques"), [{ nombre: "Ritmo", codigo: "función ritmo() {}" }]);
  // Algo que aún no se ha escrito y se borra no vuelve a aparecer.
  s.guardar("bloques", "otro", "x");
  s.borrar("bloques", "otro");
  s.cerrar();
  assert.ok(!existsSync(en("bloques", "otro.enie")));
});

test("no sale de su carpeta ni usa nombres que un sistema no admite", () => {
  const { s, en } = nueva();
  for (const mal of ["", "..", "../fuera", "..\\fuera", "/raíz", "C:x", "a/b", "nul", "CON.txt", "fin.", " espacio", "a\0b", "a\nb", "x".repeat(101)]) {
    assert.ok(!nombreValido(mal), JSON.stringify(mal));
    assert.throws(() => s.guardar("bloques", mal, "x"), /no vale/);
    assert.throws(() => s.borrar("bloques", mal), /no vale/);
    assert.throws(() => s.renombrar("bloques", "bien", mal), /no vale/);
  }
  assert.throws(() => s.guardar("../otro" as never, "x", "x"), /ningún estante/);
  assert.ok(!nombreValido(undefined) && nombreValido("Canción del ñandú (2)") && nombreValido("contar") && !existsSync(en("..", "fuera.enie")));
});

test("lo que no es un programa se deja en paz, y los saltos de línea de Windows no estorban", () => {
  const { s, en } = nueva();
  mkdirSync(en("bloques", "carpeta.enie"), { recursive: true });
  writeFileSync(en("bloques", "latin.enie"), Buffer.from([0x66, 0xf1]));
  writeFileSync(en("bloques", "enorme.enie"), "x".repeat(2 ** 20 + 1));
  writeFileSync(en("bloques", "nota.txt"), "x");
  writeFileSync(en("bloques", "bien.enie"), "a\r\nb");
  assert.deepEqual(s.leer("bloques"), [{ nombre: "bien", codigo: "a\nb" }]);
  // Si no cambia nada, no se toca.
  s.guardar("bloques", "bien", "a\nb");
  s.cerrar();
  assert.equal(readFileSync(en("bloques", "bien.enie"), "utf8"), "a\r\nb");
});

test("avisa de lo que cambia otro programa, y no de lo suyo", async () => {
  const { s, en } = nueva();
  let avisos = 0;
  s.vigilar(() => { avisos++; s.leer("canciones"); s.leer("bloques"); });
  try {
    // En Mac pueden llegar avisos de cuando se creó la carpeta.
    s.guardar("canciones", "a", "1");
    await hasta(() => existsSync(en("canciones", "a.enie")), "que la escriba");
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(avisos, 0);
    writeFileSync(en("canciones", "a.enie"), "2");
    await hasta(() => avisos === 1, "que avise del cambio");
    writeFileSync(en("bloques", "b.enie"), "x");
    await hasta(() => avisos === 2, "que avise de uno nuevo");
    rmSync(en("bloques", "b.enie"));
    await hasta(() => avisos === 3, "que avise de uno borrado");
  } finally { s.cerrar(); }
});

test("si no puede escribir, insiste, y si sigue sin poder lo dice", async () => {
  const fallos: string[] = [], { s, en } = nueva((m) => fallos.push(m));
  // Una carpeta con su nombre lo impide en todos los sistemas.
  mkdirSync(en("canciones", "a.enie", "dentro"), { recursive: true });
  s.guardar("canciones", "a", "1");
  await hasta(() => existsSync(en("canciones", "a.enie.tmp")), "que lo intente");
  rmSync(en("canciones", "a.enie"), { recursive: true });
  await hasta(() => existsSync(en("canciones", "a.enie")), "que lo consiga");
  assert.deepEqual(fallos, []);
  mkdirSync(en("canciones", "b.enie", "dentro"), { recursive: true });
  s.guardar("canciones", "b", "1");
  await hasta(() => fallos.length, "que lo diga");
  assert.match(fallos[0], /^No se ha podido guardar/);
  s.cerrar();
});
