import assert from "node:assert/strict";
import { test } from "node:test";
import { EJEMPLOS } from "../web/ejemplos.ts";
import { escenario } from "./ayuda.ts";

// A 120 pulsos por minuto, un pulso dura 0.5 s. `hasta(t)` oye lo que empieza antes o en t.

test("los bucles suenan a su tiempo, aunque el reloj vaya a saltos", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { tocar(bombo)\n esperar(1) }\nen_vivo "b" { nota(Do4)\n esperar(1.5) }`);
  assert.deepEqual(await e.hasta(1.55), ["0 bombo", "0 60", "0.5 bombo", "0.75 60", "1 bombo", "1.5 60", "1.5 bombo"]);
  assert.deepEqual(e.fallos, []);
});

test("un cambio entra en la siguiente vuelta, sin cortes", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { tocar(bombo)\n esperar(2) }`);
  await e.hasta(0.3);
  e.evaluar(`en_vivo "a" { tocar(caja)\n esperar(2) }`);
  assert.deepEqual(await e.hasta(2.05), ["1 caja", "2 caja"]);
});

test("los bucles nuevos entran en el compás y los borrados se van", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { tocar(bombo)\n esperar(1) }`);
  await e.hasta(0.7);
  e.evaluar(`en_vivo "b" { tocar(caja)\n esperar(4) }`);
  assert.deepEqual(await e.hasta(4.05), ["2 caja", "4 caja"]);
  assert.deepEqual([...e.motor.bucles.keys()], ["b"]);
});

test("si la versión nueva falla, sigue la anterior", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { tocar(bombo)\n esperar(1) }`);
  await e.hasta(0.2);
  e.evaluar(`en_vivo "a" { nota([Do4][5])\n esperar(1) }`);
  assert.deepEqual(await e.hasta(2.55), ["2 bombo", "2.5 bombo"]);
  assert.equal(e.fallos.length, 1);
  assert.match(e.fallos[0], /^a: No existe la posición 5.*\(sigue\)$/);
});

test("un en_vivo sin esperar avisa y se para", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { tocar(bombo) }`);
  await e.hasta(0.5);
  assert.match(e.fallos[0], /necesita al menos un esperar/);
  assert.equal(e.motor.sonando, false);
});

test("tempo, acordes, silencios y vuelta", async () => {
  const e = escenario();
  e.evaluar(`tempo(60)\nnota(acorde(Do4, "menor"))\nesperar(1)\nnota(nulo)\ntempo(240)\nesperar(1)\nnota(escala(La3)[7])\nen_vivo "v" { si vuelta() < 2 { nota(60 + vuelta()) }\n esperar(1) }`);
  assert.deepEqual(await e.hasta(1.9), ["0 60", "0 63", "0 67", "1.25 69", "1.25 60", "1.5 61"]);
});

test("las funciones del usuario también llevan el ritmo", async () => {
  const e = escenario();
  e.evaluar(`función frase(ns: Lista<Número>) { para n en ns { nota(n)\n esperar(0.5) } }\nen_vivo "f" { frase([Do4, Re4])\n [Mi4, Fa4].mapear(n => { nota(n)\n esperar(0.5)\n devolver n }) }`);
  assert.deepEqual(await e.hasta(1.05), ["0 60", "0.25 62", "0.5 64", "0.75 65", "1 60"]);
});

test("tras suspender el equipo no suena todo de golpe", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { tocar(bombo)\n esperar(1) }`);
  await e.hasta(0.2);
  e.saltar(60);
  assert.equal((await e.hasta(61.2)).length, 2);
});

test("parar lo calla todo", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { tocar(bombo)\n esperar(1) }`);
  await e.hasta(0.2);
  e.motor.parar();
  assert.deepEqual(await e.hasta(3), []);
});

test("los efectos se anidan, envuelven bucles y se quitan al salir", async () => {
  const e = escenario();
  e.evaluar(`con_efecto "eco" {
    con_efecto("reverberación", 0.8) { nota(Do4) }
    esperar(1)
    en_vivo "a" { tocar(bombo)\n con_efecto("coro") { tocar(caja) }\n esperar(8) }
    nota(Re4)
  }
  nota(Mi4)`);
  assert.deepEqual(await e.hasta(0.6), ["0 60 +eco +reverberacion", "0.5 bombo +eco", "0.5 caja +eco +coro", "0.5 62 +eco", "0.5 64"]);
  assert.deepEqual(e.fallos, []);
});

test("un bucle que ya suena cambia de efecto en la siguiente vuelta", async () => {
  const e = escenario(), bucle = `en_vivo "a" { tocar(bombo)\n esperar(1) }`;
  e.evaluar(bucle);
  await e.hasta(0.2);
  e.evaluar(`con_efecto("eco") { ${bucle} }`);
  assert.deepEqual(await e.hasta(0.6), ["0.5 bombo +eco"]);
  e.evaluar(bucle);
  assert.deepEqual(await e.hasta(1.1), ["1 bombo"]);
});

test("un fallo dentro de un efecto no lo deja puesto", async () => {
  const e = escenario();
  e.evaluar(`intentar { con_efecto("eco") { lanzar "uy" } } capturar { }\nnota(Do4)`);
  assert.deepEqual(await e.hasta(0.2), ["0 60"]);
});

test("muestras: velocidad, ajuste a pulsos y duración", async () => {
  const e = escenario();
  e.evaluar(`tocar(bombo, velocidad: -2)
  tocar("loop", pulsos: 4)
  tocar("loop", desde: 0.5, pulsos: 8)
  esperar(pulsos_de("loop") / 8)
  nota(Do4)`);
  assert.deepEqual(await e.hasta(0.6), ["0 bombo x-2", "0 loop x2", "0 loop x0.5", "0.5 60"]);
});

for (const [que, codigo, patron] of [
  ["sonido", `tocar("lop")`, /No existe el sonido «lop». Hay: bombo, .*loop/],
  ["trozo", `tocar(bombo, desde: 0.5, hasta: 0.2)`, /«desde» tiene que ser menor/],
  ["efecto", `con_efecto("ecco") { }`, /No existe el efecto «ecco». Hay: eco, /],
  ["cantidad", `con_efecto("eco", 3) { }`, /La cantidad tiene que estar entre 0 y 1/],
] as const) {
  test(`error: ${que} no válido`, async () => {
    const e = escenario();
    e.evaluar(codigo);
    await e.hasta(0.1);
    assert.match(e.fallos[0], patron);
  });
}

test("las tildes tampoco importan en los nombres de escalas y sintetizadores", async () => {
  const e = escenario();
  e.evaluar(`nota(escala(La4, "pentatónica_menor")[1], sinte: "triángulo")`);
  assert.deepEqual(await e.hasta(0.1), ["0 72"]);
});

for (const [nombre, codigo] of Object.entries(EJEMPLOS).filter(([, c]) => c.includes("ñ/música"))) {
  test(`ejemplo del editor: ${nombre}`, async () => {
    const e = escenario();
    e.evaluar(codigo.replace('usar "ñ/música"', ""));
    assert.ok((await e.hasta(20)).length > 20);
    assert.deepEqual(e.fallos, []);
  });
}
