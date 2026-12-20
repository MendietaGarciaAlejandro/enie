import assert from "node:assert/strict";
import { test } from "node:test";
import { cambiarCancion, funcionesDe, meterFuncion, pistasDe, soloFuncion } from "../src/nucleo/cancion.ts";
import { formatear } from "../src/nucleo/formateador.ts";
import { correr, errores, escenario } from "./ayuda.ts";

/** Ñ Studio: la canción es el código, y la línea de tiempo solo otra forma de verlo. */

const CANCION = `usar "ñ/estudio"

tempo(120)

// El ritmo de siempre.
// Con caja.
función ritmo() {
    tocar(bombo)
    esperar(2)
    tocar(caja)
    esperar(2)
}
función melodía() {
    nota(Do4)
    esperar(1)
}

canción([
    // Lo que sostiene todo.
    pista("Batería", [
        bloque(ritmo, compás: 1, dura: 2), // entra sola
        bloque(ritmo, compás: 4, dura: 1),
    ]),
    pista("Voz \\{1\\}", [bloque(melodía, compás: 2, dura: 1)]),
])
`;

test("una canción suena por compases, calla en los huecos y vuelve a empezar", async () => {
  const e = escenario();
  e.evaluar(CANCION);
  const r = await e.hasta(16.5);
  assert.deepEqual(e.fallos, []);
  // A 120, un compás son 2 segundos, y la canción dura cuatro compases.
  assert.deepEqual(r.filter((x) => / bombo/.test(x)), ["0 bombo", "2 bombo", "6 bombo", "8 bombo", "10 bombo", "14 bombo", "16 bombo"]);
  assert.deepEqual(r.filter((x) => / 60/.test(x)), ["2 60", "2.5 60", "3 60", "3.5 60", "10 60", "10.5 60", "11 60", "11.5 60"]);
});

test("mover un bloque mientras suena entra sin parar la música ni perder el compás", async () => {
  const e = escenario();
  e.evaluar(CANCION);
  await e.hasta(3);
  // La melodía pasa del compás 2 al 4.
  e.evaluar(cambiarCancion(CANCION, (ps) => { ps[1].bloques[0].compas = 4; }));
  const r = await e.hasta(8.1);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(r.filter((x) => / bombo/.test(x)), ["6 bombo", "8 bombo"]);
  assert.deepEqual(r.filter((x) => / 60/.test(x) && Number(x.split(" ")[0]) >= 4), ["6 60", "6.5 60", "7 60", "7.5 60"]);
});

test("un bloque que no espera, o que dura un compás y pico, no descoloca a los demás", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/estudio"\nfunción golpe() { tocar(bombo) }\nfunción largo() {\n nota(Do4)\n esperar(5)\n}\ncanción([pista("a", [bloque(golpe, 1, 2)]), pista("b", [bloque(largo, 1, 2)])])`);
  const r = await e.hasta(7.9);
  assert.deepEqual([e.fallos, r.filter((x) => / bombo/.test(x)), r.filter((x) => / 60/.test(x))], [[], ["0 bombo", "2 bombo", "4 bombo", "6 bombo"], ["0 60", "4 60"]]);
});

test("lo que está mal puesto se explica", async () => {
  const con = (x: string) => correr(`usar "ñ/estudio"\nfunción f() { esperar(1) }\n${x}`);
  assert.match((await con("bloque(f, compás: 0)")).join(), /el primero es el 1/);
  assert.match((await con("bloque(f, dura: 1.5)")).join(), /compases enteros/);
  assert.match((await con('canción([pista("a", []), pista("a", [])])')).join(), /dos pistas que se llaman «a»/);
  assert.match(errores(`usar "ñ/estudio"\nfunción f(x: Número) { esperar(x) }\nbloque(f)`).join(), /bloque|suena/);
});

test("se lee la canción que hay escrita", () => {
  assert.deepEqual(pistasDe(CANCION), [
    { nombre: "Batería", bloques: [{ nombre: "ritmo", compas: 1, dura: 2 }, { nombre: "ritmo", compas: 4, dura: 1 }] }, { nombre: "Voz {1}", bloques: [{ nombre: "melodía", compas: 2, dura: 1 }] },
  ]);
  assert.deepEqual(pistasDe('mostrar("hola")'), []);
  // Sin nombres, en otro orden, con los valores de siempre o en una sola línea.
  assert.deepEqual(pistasDe('cancion([pista("a", [bloque(f), bloque(g, 5), bloque(h, dura: 2, compás: 9,)],)],)')![0].bloques, [{ nombre: "f", compas: 1, dura: 4 }, { nombre: "g", compas: 5, dura: 4 }, { nombre: "h", compas: 9, dura: 2 }]);
  // Lo que no es una lista tal cual sigue sonando, pero no se puede mover.
  for (const c of ['canción(pistas)', 'canción([pista(n, [])])', 'canción([pista("{n}", [])])', 'canción([pista("a", [bloque(f, 1 + 1)])])', 'canción([pista("a", [bloque(() => f(), 1)])])', 'canción([pista("a", [bloque(f, 1.5)])])', 'canción([])\ncanción([])', 'canción([pista("a"', 'mostrar("']) {
    assert.equal(pistasDe(c), undefined, c);
    assert.equal(cambiarCancion(c, (ps) => { ps.length = 0; }), c);
  }
});

test("mover un bloque solo cambia sus números", () => {
  const r = cambiarCancion(CANCION, (ps) => { Object.assign(ps[0].bloques[1], { compas: 12, dura: 3 }); });
  assert.equal(r, CANCION.replace("compás: 4, dura: 1", "compás: 12, dura: 3"));
  // Los comentarios siguen, y sin cambios no cambia nada.
  assert.equal(cambiarCancion(CANCION, () => {}), CANCION);
});

test("poner, quitar y cambiar de pista deja un código en orden", () => {
  const r = cambiarCancion(CANCION, (ps) => { ps[0].bloques.push({ nombre: "melodía", compas: 3, dura: 1 }); ps.push({ nombre: 'Coro "2"', bloques: [] }); });
  assert.equal(formatear(r), r);
  assert.deepEqual(pistasDe(r)!.map((p) => [p.nombre, p.bloques.map((b) => b.compas)]), [["Batería", [1, 3, 4]], ["Voz {1}", [2]], ['Coro "2"', []]]);
  assert.deepEqual(errores(r), []);
  // Lo de fuera de la canción no se toca.
  assert.equal(r.slice(0, r.indexOf("canción([")), CANCION.slice(0, CANCION.indexOf("canción([")));
  // En un programa sin canción, se añade.
  const nuevo = cambiarCancion("función f() { esperar(1) }\n", (ps) => { ps.push({ nombre: "a", bloques: [{ nombre: "f", compas: 1, dura: 4 }] }); });
  assert.deepEqual(errores(nuevo), []);
  assert.deepEqual(pistasDe(nuevo), [{ nombre: "a", bloques: [{ nombre: "f", compas: 1, dura: 4 }] }]);
});

test("las funciones se guardan con su comentario y se usan en otro programa", () => {
  const fs = funcionesDe(`${CANCION}función con(x: Número) { }\nestructura E {\n función dentro() { }\n}\n`);
  assert.deepEqual(fs.map((f) => f.nombre), ["ritmo", "melodía"]);
  assert.ok(fs[0].codigo.startsWith("// El ritmo de siempre.\n// Con caja.\nfunción ritmo() {") && fs[0].codigo.endsWith("esperar(2)\n}"), fs[0].codigo);
  const otro = 'usar "ñ/estudio"\n\nconstante ritmo = 3\n\ncanción([])\n', r = meterFuncion(otro, fs[0].codigo)!;
  // Ya hay algo que se llama así: cambia de nombre, también en la función.
  assert.equal(r.nombre, "ritmo_2");
  assert.deepEqual([errores(r.codigo), funcionesDe(r.codigo).map((f) => f.nombre), pistasDe(r.codigo)], [[], ["ritmo_2"], []]);
  assert.deepEqual(meterFuncion(r.codigo, funcionesDe(r.codigo)[0].codigo), r);
  assert.equal(meterFuncion(otro, "mostrar(1)"), undefined);
});

test("se puede escuchar una función sola", async () => {
  const solo = soloFuncion(CANCION, "melodía"), e = escenario();
  assert.deepEqual(errores(solo), []);
  e.evaluar(solo);
  assert.deepEqual(await e.hasta(1.4), ["0 60", "0.5 60", "1 60"]);
});
