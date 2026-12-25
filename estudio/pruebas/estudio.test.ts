import assert from "node:assert/strict";
import { test } from "node:test";
import { cambiarCancion, cambiarPulsos, funcionesDe, meterFuncion, pistaNueva, pistasDe, pulsosDe, soloFuncion, soloPista } from "../canciones/cancion.ts";
import { formatear } from "@enie/lenguaje/nucleo/formateador.ts";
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

/** Cada pista suena por su canal, que aquí da igual. */
const sinCanal = (sonidos: string[]) => sonidos.map((x) => x.replace(" +canal", ""));

test("una canción suena por compases, calla en los huecos y vuelve a empezar", async () => {
  const e = escenario();
  e.evaluar(CANCION);
  const r = sinCanal(await e.hasta(16.5));
  assert.deepEqual(e.fallos, []);
  // A 120, un compás son 2 segundos, y la canción dura cuatro compases.
  assert.deepEqual(r.filter((x) => / bombo/.test(x)), ["0 bombo", "2 bombo", "6 bombo", "8 bombo", "10 bombo", "14 bombo", "16 bombo"]);
  assert.deepEqual(r.filter((x) => / 60/.test(x)), ["2 60", "2.5 60", "3 60", "3.5 60", "10 60", "10.5 60", "11 60", "11.5 60"]);
});

const VALS = `usar "ñ/estudio"

función ritmo() {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    esperar(2)
}
función melodía() {
    nota(Do4)
    esperar(1)
}
// Un bloque de 4 no cabe dos veces en un compás de 3.
función larga() {
    nota(Re4)
    esperar(4)
}

canción([
    pista("a", [bloque(ritmo, compás: 1, dura: 2), bloque(ritmo, compás: 4, dura: 1)]),
    pista("b", [bloque(melodía, compás: 2, dura: 1), bloque(larga, compás: 3, dura: 2)]),
], pulsos: 3)
`;

test("un vals va de tres en tres, y vuelve a empezar en su sitio", async () => {
  const e = escenario();
  e.evaluar(VALS);
  const r = sinCanal(await e.hasta(8.2));
  assert.deepEqual(e.fallos, []);
  assert.equal(e.motor.compas, 3);
  // A 120, un compás de 3 es segundo y medio, y la canción dura cuatro.
  assert.deepEqual(r.filter((x) => / bombo/.test(x)), ["0 bombo", "1.5 bombo", "4.5 bombo", "6 bombo", "7.5 bombo"]);
  assert.deepEqual(r.filter((x) => / 60/.test(x)), ["1.5 60", "2 60", "2.5 60", "7.5 60", "8 60"]);
  assert.deepEqual(r.filter((x) => / 62/.test(x)), ["3 62"]);
  // Una pista nueva entra al empezar un compás de 3, no de 4.
  e.evaluar(cambiarCancion(VALS, (ps) => { ps.push({ ...pistaNueva("c"), bloques: [{ nombre: "melodía", compas: 1, dura: 4 }] }); }));
  const nueva = (await e.hasta(12)).filter((x) => /60/.test(x)).map((x) => Number(x.split(" ")[0])).find((t) => t > 8);
  assert.equal(nueva! % 1.5, 0);
  assert.deepEqual(e.fallos, []);
});

test("cambiar de compás mientras suena vuelve a cuadrar solo", async () => {
  const e = escenario(), de4 = cambiarPulsos(VALS, 4);
  for (const [antes, despues, dura] of [[de4, VALS, 1.5], [VALS, de4, 2]] as const) {
    e.evaluar(antes);
    const desde = e.motor.salida.ahora();
    await e.hasta(desde + 3.2);
    e.evaluar(despues);
    const r = (await e.hasta(desde + 24)).filter((x) => / bombo/.test(x)).map((x) => Number(x.split(" ")[0])).filter((t) => t > desde + 8);
    assert.ok(r.length > 4);
    // A 120 sin cambios de tempo, los compases empiezan siempre en un múltiplo de lo que duran.
    for (const t of r) { const c = t / dura; assert.ok(Math.abs(c - Math.round(c)) < 0.01, `${t} no empieza un compás de ${dura * 2}`); }
    assert.deepEqual(e.fallos, []);
  }
});

test("el compás se lee y se cambia en el código, y nada más", () => {
  assert.equal(pulsosDe(VALS), 3);
  assert.equal(pulsosDe(CANCION), 4);
  assert.equal(pulsosDe("mostrar(1)"), 4);
  const tres = cambiarPulsos(CANCION, 3);
  assert.equal(tres, CANCION.replace(/\]\)\n$/, "], pulsos: 3)\n"));
  assert.deepEqual(pistasDe(tres), pistasDe(CANCION));
  assert.equal(cambiarPulsos(tres, 4), CANCION);
  assert.equal(cambiarPulsos(CANCION, 4), CANCION);
  assert.equal(pulsosDe(CANCION.replace(/\]\)\n$/, "], 6,)\n")), 6);
  // Al cambiar los bloques, el compás sigue.
  assert.equal(pulsosDe(cambiarCancion(tres, (ps) => { ps.push(pistaNueva("otra")); })), 3);
  assert.deepEqual(errores(tres), []);
  assert.equal(pistasDe(CANCION.replace(/\]\)\n$/, "], pulsos: n)\n")), undefined);
});

test("mover un bloque mientras suena entra sin parar la música ni perder el compás", async () => {
  const e = escenario();
  e.evaluar(CANCION);
  sinCanal(await e.hasta(3));
  // La melodía pasa del compás 2 al 4.
  e.evaluar(cambiarCancion(CANCION, (ps) => { ps[1].bloques[0].compas = 4; }));
  const r = sinCanal(await e.hasta(8.1));
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(r.filter((x) => / bombo/.test(x)), ["6 bombo", "8 bombo"]);
  assert.deepEqual(r.filter((x) => / 60/.test(x) && Number(x.split(" ")[0]) >= 4), ["6 60", "6.5 60", "7 60", "7.5 60"]);
});

test("un bloque que no espera, o que dura un compás y pico, no descoloca a los demás", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/estudio"\nfunción golpe() { tocar(bombo) }\nfunción largo() {\n nota(Do4)\n esperar(5)\n}\ncanción([pista("a", [bloque(golpe, 1, 2)]), pista("b", [bloque(largo, 1, 2)])])`);
  const r = sinCanal(await e.hasta(7.9));
  assert.deepEqual([e.fallos, r.filter((x) => / bombo/.test(x)), r.filter((x) => / 60/.test(x))], [[], ["0 bombo", "2 bombo", "4 bombo", "6 bombo"], ["0 60", "4 60"]]);
});

test("durante corta un bloque a su tiempo, con sus notas, y sigue en su pulso", async () => {
  const e = escenario();
  e.evaluar(`durante(2) { nota(Do4, 8)\n esperar(1.5)\n nota(Re4)\n esperar(1)\n nota(Mi4) }\nnota(Fa4)\nesperar(1)
durante(4) { nota(Sol4)\n esperar(1) }\nnota(La4)\nesperar(1)
durante(3) { durante(1) { mientras verdadero { tocar(bombo)\n esperar(0.5) } }\n con_efecto("eco") { esperar(9) } }\nnota(Si4)
intentar { durante(1) { lanzar "ay" } } capturar x { nota(Do5) }
intentar { durante(0) { nota(Do4) } } capturar x { nota(Re5) }`);
  // A 120, un pulso es medio segundo.
  assert.deepEqual(await e.hasta(6), ["0 60", "0.75 62", "1 65", "1.5 67", "2 69", "2.5 bombo", "2.75 bombo", "4 71", "4 72", "4 74"]);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.sonados.slice(0, 3).map((s) => +s.duracion.toFixed(3)), [1, 0.25, 0.5]);
});

test("un bloque más largo que su hueco se corta al acabar, y no se mete en el siguiente", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/estudio"\nfunción largo() { nota(Do4, 8)\n esperar(6)\n nota(Re4)\n esperar(2) }\nfunción otro() { nota(Mi4)\n esperar(4) }
canción([pista("a", [bloque(largo, 1, 1), bloque(otro, 2, 1), bloque(largo, 3, 3)])])`);
  // El tercero dura tres compases: cabe una vez entero, y la segunda se corta a la mitad.
  assert.deepEqual(sinCanal(await e.hasta(10.5)), ["0 60", "2 64", "4 60", "7 62", "8 60", "10 60"]);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.sonados.filter((s) => s.tono === 60).map((s) => +s.duracion.toFixed(3)), [2, 4, 2, 2]);
});

test("lo que está mal puesto se explica", async () => {
  const con = (x: string) => correr(`usar "ñ/estudio"\nfunción f() { esperar(1) }\n${x}`);
  assert.match((await con("bloque(f, compás: 0)")).join(), /el primero es el 1/);
  assert.match((await con("bloque(f, dura: 1.5)")).join(), /compases enteros/);
  assert.match((await con('canción([pista("a", []), pista("a", [])])')).join(), /dos pistas que se llaman «a»/);
  assert.match(errores(`usar "ñ/estudio"\nfunción f(x: Número) { esperar(x) }\nbloque(f)`).join(), /bloque|suena/);
});

test("se lee la canción que hay escrita", () => {
  assert.deepEqual(pistasDe(CANCION)!.map(({ nombre, bloques }) => ({ nombre, bloques })), [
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
  const r = cambiarCancion(CANCION, (ps) => { ps[0].bloques.push({ nombre: "melodía", compas: 3, dura: 1 }); ps.push(pistaNueva('Coro "2"')); });
  assert.equal(formatear(r), r);
  assert.deepEqual(pistasDe(r)!.map((p) => [p.nombre, p.bloques.map((b) => b.compas)]), [["Batería", [1, 3, 4]], ["Voz {1}", [2]], ['Coro "2"', []]]);
  assert.deepEqual(errores(r), []);
  // Lo de fuera de la canción no se toca.
  assert.equal(r.slice(0, r.indexOf("canción([")), CANCION.slice(0, CANCION.indexOf("canción([")));
  // En un programa sin canción, se añade.
  const nuevo = cambiarCancion("función f() { esperar(1) }\n", (ps) => { ps.push({ ...pistaNueva("a"), bloques: [{ nombre: "f", compas: 1, dura: 4 }] }); });
  assert.deepEqual(errores(nuevo), []);
  assert.deepEqual(pistasDe(nuevo), [{ ...pistaNueva("a"), bloques: [{ nombre: "f", compas: 1, dura: 4 }] }]);
});

test("los ajustes de una pista se escriben solo si cambian, y en su sitio", () => {
  const r = cambiarCancion(CANCION, (ps) => { Object.assign(ps[0], { volumen: 0.8, lado: -0.25 }); Object.assign(ps[1], { nombre: "Coro {a}", eco: 0.3, reverberacion: 0.123456, callada: true }); });
  // Los comentarios de dentro siguen, y lo demás también.
  assert.equal(r, CANCION.replace("dura: 1),\n    ]),", "dura: 1),\n    ], volumen: 0.8, lado: -0.25),").replace('"Voz \\{1\\}", [bloque(melodía, compás: 2, dura: 1)])', '"Coro \\{a\\}", [bloque(melodía, compás: 2, dura: 1)], eco: 0.3, reverberación: 0.12, callada: verdadero)'));
  assert.deepEqual(errores(r), []);
  assert.deepEqual(pistasDe(r)!.map((p) => [p.nombre, p.volumen, p.lado, p.eco, p.reverberacion, p.callada]), [["Batería", 0.8, -0.25, 0, 0, false], ["Coro {a}", 1, 0, 0.3, 0.12, true]]);
  // Al dejarlos como estaban, desaparecen; y al rehacer la lista, se conservan.
  assert.equal(cambiarCancion(r, (ps) => { Object.assign(ps[0], { volumen: 1, lado: 0 }); Object.assign(ps[1], { nombre: "Voz {1}", eco: 0, reverberacion: 0, callada: false }); }), CANCION);
  const otra = cambiarCancion(r, (ps) => { ps.push(pistaNueva("c")); });
  assert.equal(formatear(otra), otra);
  assert.deepEqual(pistasDe(otra)!.slice(0, 2), pistasDe(r));
  assert.deepEqual(pistasDe(soloPista(r, 1))!.map((p) => p.callada), [true, false]);
  for (const c of ['canción([pista("a", [], volumen: x)])', 'canción([pista("a", [], 0.5)])', 'canción([pista("a", [], otro: 1)])']) assert.equal(pistasDe(c), undefined, c);
});

test("el volumen y el lado de un bucle cambian al momento, y los efectos de una pista van con ella", async () => {
  const e = escenario();
  // Dicho antes vale desde el principio; después, desde la siguiente vuelta.
  e.evaluar('mezclar("a", volumen: 0.5)\nen_vivo "a" { nota(Do4)\n esperar(1) }\nen_vivo "b" { nota(Re4)\n esperar(1) }\nmezclar("b", lado: -1)');
  assert.deepEqual(await e.hasta(0.4), ["0 60 +canal", "0 62"]);
  assert.equal(e.cambios.length, 0);
  e.evaluar('mezclar("a", volumen: 0.2)\nen_vivo "a" { nota(Do4)\n esperar(1) }\nen_vivo "b" { nota(Re4)\n esperar(1) }');
  // Sin esperar al compás. Y de «b» ya no se dice nada, así que vuelve al centro.
  assert.deepEqual(e.cambios.map((c) => c.replace(/mezcla:\d+,|segundos:0,|corte:null,|resonancia:null,/g, "")), ["0.3 canal {cantidad:0.2,lado:0} en 0.03"]);
  await e.hasta(0.5);
  assert.match(e.cambios[1], /canal .*cantidad:1,.*lado:0/);
  assert.deepEqual(e.fallos, []);

  const s = escenario();
  s.evaluar('usar "ñ/estudio"\nfunción f() { nota(Do4)\n esperar(4) }\ncanción([pista("a", [bloque(f, 1, 1)], volumen: 0.5, eco: 0.3, reverberación: 0.2), pista("b", [bloque(f, 1, 1)], callada: verdadero)])');
  assert.deepEqual(await s.hasta(0.4), ["0 60 +canal +reverberacion +eco", "0 60 +canal"]);
  assert.deepEqual(s.efectos.map((x) => x[0].cantidad), [0.5, 0]);
  const mal = escenario();
  mal.evaluar('mezclar("a", volumen: 3)');
  await mal.hasta(0.1);
  assert.match(mal.fallos.join(), /El volumen de un bucle tiene que estar entre 0 y 2/);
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
