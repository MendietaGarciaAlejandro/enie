import assert from "node:assert/strict";
import { test } from "node:test";
import { formatear } from "@enie/lenguaje/nucleo/formateador.ts";
import { LECCIONES } from "../editor/lecciones.ts";
import { correr, errores, escenario } from "./ayuda.ts";

async function suena(codigo: string, hasta: number) {
  const e = escenario();
  e.evaluar(codigo);
  const r = await e.hasta(hasta);
  assert.deepEqual(e.fallos, []);
  return r;
}
const leccion = (titulo: string) => LECCIONES.find((l) => l.titulo === titulo)!;
const FALLA = "Cuando algo falla", SIN_MUSICA = "Funciones que responden";

for (const [n, l] of LECCIONES.entries()) {
  test(`lección ${n + 1}: ${l.titulo}`, async () => {
    for (const [que, c] of [["el código", l.codigo], ["la solución", l.solucion]]) {
      assert.equal(formatear(c), c, que);
      const mal = errores(c);
      if (l.titulo === FALLA && que === "el código") { assert.equal(mal.length, 1); continue; }
      assert.deepEqual(mal, [], que);
      if (l.titulo === SIN_MUSICA) continue;
      // Un bucle sigue sonando; lo demás, al menos se oye.
      const s = await suena(c, 12), sigue = /en_vivo|sonar\(/.test(c);
      assert.ok(s.length > (sigue ? 8 : 0), `${que}: ${s}`);
      if (sigue) assert.ok(s.some((x) => Number(x.split(" ")[0]) > 8), `${que} se queda callada: ${s}`);
    }
    assert.notEqual(l.codigo, l.solucion);
    assert.ok(l.explicacion.length >= 2 && l.reto);
    for (const t of [...l.explicacion, l.reto]) assert.equal(t.split("`").length % 2, 1, `falta cerrar un código: ${t}`);
  });
}

test("las lecciones tienen títulos distintos", () => assert.equal(new Set(LECCIONES.map((l) => l.titulo)).size, LECCIONES.length));
test("la lección de los errores dice lo que cuenta su explicación", () => {
  assert.match(errores(leccion(FALLA).codigo)[0], /^4: No existe la función «espera».*«esperar»/);
});
test("lo que se oye es lo que dicen", async () => {
  const s = async (titulo: string, que: "codigo" | "solucion" = "codigo", hasta = 6) => await suena(leccion(titulo)[que], hasta);
  assert.deepEqual(await s("Tu primer sonido"), ["0 60"]);
  assert.deepEqual(await s("Una detrás de otra"), ["0 60", "0.5 64", "1 67"]);
  assert.deepEqual(await s("Una detrás de otra", "solucion"), ["0 60", "0.25 64", "0.5 67", "0.75 72"]);
  assert.deepEqual(await s("Poner nombre a las cosas", "solucion"), ["0 65", "0.25 69", "0.5 72"]);
  assert.equal((await s("Repetir", "solucion")).filter((x) => x.endsWith(" caja")).length, 3);
  assert.deepEqual((await s("Listas", "solucion")).map((x) => Number(x.split(" ")[1])), [62, 64, 65, 67, 67, 65, 64, 64]);
  // Cada cuatro vueltas, el remate.
  assert.deepEqual((await s("Decidir", "codigo", 1.95)).map((x) => x.split(" ")[1]), ["bombo", "bombo", "bombo", "caja", "caja", "caja", "caja"]);
});
test("la lección sin música muestra lo que dice", async () => {
  assert.deepEqual(await correr(leccion(SIN_MUSICA).solucion), ["0 puntos: Nada todavía", "3 puntos: Vas por buen camino", "5 puntos: ¡Perfecto!", "12 puntos: Eso no puede ser", "42"]);
});
