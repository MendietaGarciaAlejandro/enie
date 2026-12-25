import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";

/** Que el lenguaje siga sin depender de los demás, y que cada paquete diga en su package.json todo lo que usa. */

const raiz = resolve(import.meta.dirname, ".."), leer = (...r: string[]) => readFileSync(join(raiz, ...r), "utf8");
const { workspaces } = JSON.parse(leer("package.json")) as { workspaces: string[] };
/** Todo lo que se importa en una carpeta, con el archivo que lo hace. */
const importa = (carpeta: string) => readdirSync(join(raiz, carpeta), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !/^(dist|node_modules)/.test(f)).flatMap((f) => {
  const codigo = leer(carpeta, f);
  return [...codigo.matchAll(/^(?:import|export)\b[^"'`;]*?\bfrom "([^"]+)"/gm), ...codigo.matchAll(/\bimport\("([^"]+)"\)/g)].map(([, que]) => ({ archivo: join(carpeta, f), que }));
});
/** "@enie/lenguaje/orden.ts" es de "@enie/lenguaje", y "mysql2/promise", de "mysql2". */
const paqueteDe = (que: string) => que.split("/").slice(0, que.startsWith("@") ? 2 : 1).join("/");

test("cada paquete solo depende de los que tiene debajo", () => {
  const suyos = Object.fromEntries(workspaces.map((c) => [c, Object.keys(JSON.parse(leer(c, "package.json")).dependencies ?? {}).filter((n) => n.startsWith("@enie/")).map((n) => n.slice(6)).sort()]));
  assert.deepEqual(suyos, { lenguaje: [], musica: ["lenguaje"], estudio: ["lenguaje", "musica"], escritorio: ["estudio", "lenguaje", "musica"] });
});

for (const c of [...workspaces, "vscode"]) {
  test(`${c} usa los demás paquetes por su nombre, y solo los que dice`, () => {
    const { dependencies, devDependencies } = JSON.parse(leer(c === "vscode" ? "" : c, "package.json")), dichos = Object.keys({ ...dependencies, ...devDependencies });
    // La extensión lleva dentro todo lo de Ñ, y sus herramientas están en el package.json de la raíz.
    if (c === "vscode") dichos.push("vscode", "esbuild", ...workspaces.map((w) => `@enie/${w}`));
    const todo = importa(c);
    assert.ok(todo.length > 10, `${todo.length}`);
    // Con la ruta de un archivo de otro paquete, en Windows puede acabar cargado dos veces: una como d:\ y otra como D:\.
    const vale = ({ archivo, que }: (typeof todo)[number]) => que.startsWith("node:") || (que.startsWith(".") ? !relative(join(raiz, c), resolve(raiz, dirname(archivo), que)).startsWith("..") : dichos.includes(paqueteDe(que)));
    assert.deepEqual(todo.filter((x) => !vale(x)).map((x) => `${x.archivo}: ${x.que}`), []);
  });
}
