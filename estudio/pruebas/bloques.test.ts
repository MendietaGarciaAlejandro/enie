import assert from "node:assert/strict";
import { test } from "node:test";
import { bloqueNuevo, bloqueVisual, cambiarBloque, instrumentos, llamarFuncion, nombreDeNota } from "../canciones/bloques.ts";
import { formatear } from "@enie/lenguaje/nucleo/formateador.ts";
import { errores, escenario } from "./ayuda.ts";

/** Los ritmos y las melodías que se dibujan: el dibujo es el código. */

const PROGRAMA = `usar "ñ/estudio"

// Mi ritmo.
función ritmo() {
    rejilla({
        bombo: "x...x...", // el de abajo
        caja: "..x...xo",
    })
}
función melodía() {
    notas([
        (Do4, 0, 1),
        (Mi4, 0.5, 0.25),
        (Fa4s, 2, 2),
    ], sinte: "marimba")
}

canción([pista("a", [bloque(ritmo, 1, 1)]), pista("b", [bloque(melodía, 1, 1)])])
`;

test("un ritmo y una melodía dibujados suenan donde dicen", async () => {
  const e = escenario();
  e.evaluar(PROGRAMA);
  const r = (await e.hasta(1.95)).map((x) => x.replace(" +canal", ""));
  assert.deepEqual(e.fallos, []);
  // A 120, cada paso es 0,125 segundos. El ritmo dura dos pulsos, y se repite hasta llenar el compás.
  assert.deepEqual(r.filter((x) => /bombo|caja/.test(x)), ["0 bombo", "0.25 caja", "0.5 bombo", "0.75 caja", "0.875 caja", "1 bombo", "1.25 caja", "1.5 bombo", "1.75 caja", "1.875 caja"]);
  assert.deepEqual(r.filter((x) => !/bombo|caja/.test(x)), ["0 60", "0.25 64", "1 66"]);
  assert.deepEqual(e.sonados.filter((s) => s.tono).map((s) => [s.tono, +s.duracion.toFixed(3)]), [[60, 0.5], [64, 0.125], [66, 1]]);
  assert.ok(e.timbres.every((t) => t.sinte === "marimba"));
});

test("las notas valen en cualquier orden, y un signo raro se explica", async () => {
  const e = escenario();
  e.evaluar('usar "ñ/estudio"\nnotas([(Sol4, 1, 1), (Do4, 0, 1), (La4, 9, 1)], dura: 2)\nnota(Si4)\nrejilla({ bombo: "x" }, paso: 1)\nnota(Do5)\nnotas([])\nnota(Re5)');
  assert.deepEqual(await e.hasta(4), ["0 60", "0.5 67", "1 71", "1 bombo", "1.5 72", "3.5 74"]);
  const mal = escenario();
  mal.evaluar('usar "ñ/estudio"\nrejilla({ bombo: "x?" })');
  assert.deepEqual(await mal.hasta(1), ["0 bombo"]);
  assert.match(mal.fallos.join(), /«\?» no es nada/);
});

test("cada nota puede llevar su fuerza, y lo de antes sigue valiendo", async () => {
  const e = escenario();
  // Escritas aquí, con y sin fuerza; y en una lista hecha con un cálculo, que solo tiene tres valores.
  e.evaluar('usar "ñ/estudio"\nnotas([(Do4, 0, 1), (Re4, 1, 1, 0.5), (Mi4, 2, 1, 1.5)], dura: 3, volumen: 0.6)\nnotas([65, 67].mapear(t => (t, 0, 1)), dura: 1)');
  await e.hasta(3);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.sonados.map((s) => [s.tono, +s.volumen.toFixed(3)]), [[60, 0.6], [62, 0.3], [64, 0.9], [65, 0.7], [67, 0.7]]);
  assert.match(errores('usar "ñ/estudio"\nnotas([(Do4, 0)])').join(), /Número/);
  assert.match(errores('usar "ñ/estudio"\nnotas([(Do4, 0, 1, 1, 1)])').join(), /Número/);
  assert.match(errores('usar "ñ/estudio"\nnotas([(Do4, 0, 1, "a")])').join(), /Texto/);
});

test("se lee el dibujo de un bloque, y lo escrito de otra forma se deja en paz", () => {
  assert.deepEqual(bloqueVisual(PROGRAMA, "ritmo"), { clase: "ritmo", filas: [{ muestra: "bombo", pasos: "x...x..." }, { muestra: "caja", pasos: "..x...xo" }], paso: 0.25, notas: [], dura: 4, sinte: "triangulo", volumen: 0.7 });
  assert.deepEqual(bloqueVisual(PROGRAMA, "melodia")!.notas, [{ tono: 60, pulso: 0, dura: 1, fuerza: 1 }, { tono: 64, pulso: 0.5, dura: 0.25, fuerza: 1 }, { tono: 66, pulso: 2, dura: 2, fuerza: 1 }]);
  assert.equal(bloqueVisual(PROGRAMA, "melodía")!.sinte, "marimba");
  assert.equal(bloqueVisual(PROGRAMA, "otra"), undefined);
  for (const c of ["tocar(bombo)", 'rejilla({ bombo: "x" })\nesperar(1)', "rejilla(filas)", 'rejilla({ bombo: "x{1}" })', 'rejilla({ bombo: "x?" })', 'rejilla({ a: "xx", b: "x" })', "notas([(n, 0, 1)])", "notas([(Do4, 0)])", "notas([(Do4 + 1, 0, 1)])", "notas([(Do4, 0, 1)], 4)", "notas([], otro: 1)", "si x { notas([]) }"]) {
    const p = `función f() {\n${c}\n}`;
    assert.equal(bloqueVisual(p, "f"), undefined, c);
    assert.equal(cambiarBloque(p, "f", bloqueVisual(PROGRAMA, "ritmo")!), p);
  }
});

test("dar un golpe cambia un signo, y nada más", () => {
  const b = bloqueVisual(PROGRAMA, "ritmo")!;
  b.filas[1].pasos = "x.x...xo";
  assert.equal(cambiarBloque(PROGRAMA, "ritmo", b), PROGRAMA.replace("..x...xo", "x.x...xo"));
  assert.equal(cambiarBloque(PROGRAMA, "ritmo", bloqueVisual(PROGRAMA, "ritmo")!), PROGRAMA);
});

test("lo que se dibuja deja un código en orden, que se vuelve a leer igual", () => {
  const b = bloqueVisual(PROGRAMA, "ritmo")!, m = bloqueVisual(PROGRAMA, "melodía")!;
  b.filas.push({ muestra: 'mi "sonido" 1', pasos: "x......." });
  b.paso = 0.5;
  m.notas.push({ tono: 61, pulso: 0, dura: 0.5, fuerza: 0.6 });
  Object.assign(m, { dura: 8, volumen: 0.5, sinte: "triangulo" });
  const r = cambiarBloque(cambiarBloque(PROGRAMA, "ritmo", b), "melodía", m);
  assert.deepEqual(errores(r), []);
  assert.equal(formatear(r).split("canción")[0], r.split("canción")[0]);
  assert.deepEqual(bloqueVisual(r, "ritmo"), b);
  // Las notas quedan ordenadas por su pulso, y las de a la vez, de aguda a grave.
  assert.deepEqual(bloqueVisual(r, "melodía"), { ...m, notas: [{ tono: 61, pulso: 0, dura: 0.5, fuerza: 0.6 }, { tono: 60, pulso: 0, dura: 1, fuerza: 1 }, { tono: 64, pulso: 0.5, dura: 0.25, fuerza: 1 }, { tono: 66, pulso: 2, dura: 2, fuerza: 1 }] });
  assert.ok(r.includes("// Mi ritmo.") && r.includes("(Do4s, 0, 0.5, 0.6),\n        (Do4, 0, 1),"), r);
  for (const clase of ["ritmo", "melodía"] as const) {
    const n = bloqueNuevo(clase);
    assert.equal(formatear(n), `${n}\n`);
    assert.equal(bloqueVisual(n, clase)!.clase, clase);
  }
  assert.ok(instrumentos().includes("piano"));
  assert.deepEqual([60, 61, 70, 12].map(nombreDeNota), ["Do4", "Do4s", "La4s", "Do0"]);
});

test("cambiar el nombre de un bloque lo cambia en todas partes", () => {
  const r = llamarFuncion(PROGRAMA, "ritmo", " mi ritmo ")!;
  assert.equal(r, PROGRAMA.replace("función ritmo()", "función mi_ritmo()").replace("bloque(ritmo,", "bloque(mi_ritmo,"));
  assert.deepEqual(errores(r), []);
  // Lo que ya se usa, lo que no es un nombre y las palabras de Ñ no valen.
  for (const n of ["melodia", "melodía", "", "3x", "a-b", "si", "a.b", '"a"']) assert.equal(llamarFuncion(PROGRAMA, "ritmo", n), undefined, n);
  assert.equal(llamarFuncion('función a() {}\nmostrar("{a()} a", x.a, b)', "a", "c"), 'función c() {}\nmostrar("{c()} a", x.a, b)');
});
