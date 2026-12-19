import assert from "node:assert/strict";
import { test } from "node:test";
import { Hilo } from "../src/ejecucion/hilos.ts";
import { llamar } from "../src/ejecucion/runtime.ts";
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
  assert.deepEqual(await e.hasta(0.6), ["0 bombo x-2", "0 loop x2", "0 loop x0.5 0.5-1", "0.5 60"]);
});
test("muestras: trozos, estirar sin cambiar el tono y cambiar el tono sin estirar", async () => {
  const e = escenario();
  e.evaluar(`tocar("loop", trozo: 9, de: 8)\ntocar("loop", pulsos: 4, mantener_tono: verdadero)\ntocar("loop", semitonos: 12)`);
  assert.deepEqual(await e.hasta(0.1), ["0 loop 0.125-0.25", "0 loop estirada 0.5", "0 loop x2 estirada 2"]);
  assert.deepEqual(e.fallos, []);
});

for (const [que, codigo, patron] of [
  ["sonido", `tocar("lop")`, /No existe el sonido «lop». Hay: bombo, .*loop/],
  ["trozo", `tocar(bombo, desde: 0.5, hasta: 0.2)`, /«desde» tiene que ser menor/],
  ["efecto", `con_efecto("ecco") { }`, /No existe el efecto «ecco». Hay: eco, /],
  ["corte", `nota(Do4, corte: 5)`, /El corte tiene que estar entre 20 y 20000/],
  ["lado", `tocar(caja, lado: 2)`, /El lado tiene que estar entre -1 y 1/],
  ["sostén", `nota(Do4, sostén: 3)`, /El sostén tiene que estar entre 0 y 1/],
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

for (const [nombre, codigo] of Object.entries(EJEMPLOS).filter(([, c]) => /ñ\/(música|patrones)/.test(c))) {
  test(`ejemplo del editor: ${nombre}`, async () => {
    const e = escenario();
    e.evaluar(codigo.replace('usar "ñ/música"', ""));
    assert.ok((await e.hasta(20)).length > 20);
    assert.deepEqual(e.fallos, []);
  });
}

// ── Azar ──

const MELODIA = `en_vivo "a" { nota(elegir(0..100))\n esperar(0.5) }`;
async function suena(codigo: string, hasta = 2) {
  const e = escenario();
  e.evaluar(codigo);
  const r = await e.hasta(hasta);
  assert.deepEqual(e.fallos, []);
  return r;
}

test("el azar se repite, y cada semilla y cada bucle tienen el suyo", async () => {
  const uno = await suena(MELODIA);
  assert.deepEqual(await suena(MELODIA), uno);
  assert.ok(new Set(uno.map((s) => s.split(" ")[1])).size > 5);
  assert.notDeepEqual(await suena(`semilla(1)\n${MELODIA}`), uno);
  assert.notDeepEqual(await suena(MELODIA.replace('"a"', '"b"')), uno);
  // Otro bucle al lado no cambia nada.
  const juntos = await suena(`en_vivo "z" { nota(elegir(200..201) - 100)\n esperar(0.3) }\n${MELODIA}`);
  assert.deepEqual(juntos.filter((s) => uno.includes(s)).length, uno.length);
});

test("una semilla dentro del bucle repite la frase", async () => {
  const s = (await suena(`en_vivo "a" { semilla(3)\n repetir 4 { nota(elegir(0..100))\n esperar(0.5) } }`, 2.2)).map((x) => x.split(" ")[1]);
  assert.deepEqual(s.slice(4, 8), s.slice(0, 4));
  assert.ok(new Set(s).size > 1);
});

test("al cambiar la semilla sin parar, el bucle cambia de azar", async () => {
  const limpio = (await suena(`semilla(5)\n${MELODIA}`)).map((x) => x.split(" ")[1]);
  const e = escenario();
  e.evaluar(MELODIA);
  await e.hasta(0.1);
  e.evaluar(`semilla(5)\n${MELODIA}`);
  assert.deepEqual((await e.hasta(1.5)).map((x) => x.split(" ")[1]).slice(0, 4), limpio.slice(0, 4));
});

test("ñ/matemáticas usa el mismo azar, y semilla es una sola", async () => {
  const c = `usar "ñ/matematicas"\nsemilla(2)\nen_vivo "a" { nota(azar_entero(0, 100))\n esperar(0.5) }`;
  assert.deepEqual(await suena(c), await suena(c));
});

// ── Avisos ──

test("un bucle espera al aviso de otro y sigue en su pulso, vaya antes o después", async () => {
  const a = `en_vivo "a" { avisar("ya", 60 + vuelta())\n esperar(2) }`, b = `en_vivo "b" { nota(esperar_a("ya")) }`;
  assert.deepEqual(await suena(`${a}\n${b}`, 2.05), ["0 60", "1 61", "2 62"]);
  assert.deepEqual(await suena(`${b}\n${a}`, 2.05), ["0 60", "1 61", "2 62"]);
});

test("cada en_vivo avisa con su nombre, y el programa también puede esperar", async () => {
  assert.deepEqual(await suena(`en_vivo "a" { esperar(1.5) }\nesperar(0.5)\nesperar_a("a")\nnota(1)`, 2), ["0.75 1"]);
  assert.deepEqual(await suena(`en_vivo "a" { esperar(1) }\nen_vivo "b" { esperar_a("a")\n esperar(0.5)\n nota(1) }`, 1.1), ["0.25 1", "0.75 1"]);
});

test("un bucle que espera un aviso se puede corregir, quitar y detener", async () => {
  const e = escenario(), a = `en_vivo "a" { esperar(1) }`;
  e.evaluar(`${a}\nen_vivo "b" { esperar_a("mal")\n nota(1) }`);
  assert.deepEqual(await e.hasta(1), []);
  e.evaluar(`${a}\nen_vivo "b" { esperar_a("a")\n nota(1) }`);
  assert.deepEqual(await e.hasta(2.6), ["2 1", "2.5 1"]);
  e.evaluar(a);
  await e.hasta(5);
  assert.deepEqual([...e.motor.bucles.keys()], ["a"]);
  e.evaluar(`en_vivo "c" { esperar_a("nunca") }\nesperar(1)\ndetener("c")`);
  await e.hasta(9);
  assert.equal(e.motor.sonando, false);
  assert.deepEqual(e.fallos, []);
});

test("dos bucles que se avisan sin avanzar se detienen con una explicación", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { esperar_a("b") }\nen_vivo "b" { esperar_a("a") }`);
  await e.hasta(0.2);
  assert.match(e.fallos[0], /se avisan entre sí sin parar/);
  assert.equal(e.motor.sonando, false);
});

// ── Lo escrito en Ñ ──

test("listas circulares, turnos y ritmos", async () => {
  assert.deepEqual(await suena(`constante l = [1, 2, 3]
para n en [l.circular(4), l.circular(-1)] + l.girada() + l.girada(-1) + l.espejo() + [1].espejo() + l.estirada(2) { nota(n)\n esperar(0.1) }`, 2).then((s) => s.map((x) => x.split(" ")[1]).join("")),
    "23" + "231" + "312" + "12321" + "1" + "112233");
  assert.deepEqual(await suena(`en_vivo "a" { nota([1, 2].turno())\n nota([7, 8, 9].turno("x"))\n esperar(1) }`, 1.1), ["0 1", "0 7", "0.5 2", "0.5 8", "1 1", "1 9"]);
  const ritmo = async (c: string) => (await suena(`para g en ${c} { nota(si g entonces 1 sino 0)\n esperar(0.1) }`)).map((x) => (x.endsWith("1") ? "x" : "·")).join("");
  assert.equal(await ritmo("repartir(3, 8)"), "x··x··x·");
  assert.equal(await ritmo("repartir(2, 5, 1)"), "··x·x");
  assert.equal((await ritmo("repartir(5, 8)")).replaceAll("·", "").length, 5);
});

test("barajar no pierde ni repite nada, y no toca la lista", async () => {
  const s = (await suena(`constante l = 1..9\nconstante b = l.barajada()\npara n en b + l { nota(n)\n esperar(0.1) }`)).map((x) => Number(x.split(" ")[1]));
  assert.deepEqual(s.slice(0, 9).toSorted((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.notDeepEqual(s.slice(0, 9), s.slice(9));
  assert.deepEqual(s.slice(9), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("los ajustes de una nota llegan a la salida; sin ellos, los decide el sintetizador", async () => {
  const e = escenario();
  e.evaluar(`nota(Do4)\nnota(Do4, sinte: "órgano", caída: 0.2, lado: -0.5, corte: 800)`);
  await e.hasta(0.1);
  assert.deepEqual(e.fallos, []);
  const t = { sinte: "triangulo", volumen: 0.7, efectos: [], ataque: null, caida: null, sosten: null, relajacion: null, corte: null, resonancia: 0, lado: 0, vibrato: 0, barrido: 0 };
  assert.deepEqual(e.timbres, [t, { ...t, sinte: "organo", caida: 0.2, lado: -0.5, corte: 800 }]);
});

test("una nota y un golpe se pueden cambiar mientras suenan, cada uno a su tiempo", async () => {
  const e = escenario();
  e.evaluar(`constante n = nota(Do4, 8)
constante a = nota([Do4, Mi4], 8)
constante g = tocar(caja, volumen: 0)
esperar(1)
n.cambiar(tono: Sol4, corte: 2000, durante: 4)
a.cambiar(tono: [Re4, Fa4])
a.cambiar(volumen: 0)
g.cambiar(velocidad: 2, lado: -1, volumen: 1, durante: 1)
nota(nulo).cambiar(volumen: 1)`);
  await e.hasta(1);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.cambios, ["0.5 60 {corte:2000,tono:67} en 2", "0.5 60 {tono:62}", "0.5 64 {tono:65}", "0.5 60 {volumen:0}", "0.5 64 {volumen:0}", "0.5 caja {volumen:1,lado:-1,velocidad:2} en 0.5"]);
});
test("un efecto se cambia desde su bloque, también desde otro bucle", async () => {
  const e = escenario();
  e.evaluar(`con_efecto("paso_bajo", corte: 300, resonancia: 0.5) { filtro =>
    en_vivo "a" { nota(Do4)\n esperar(1) }
    en_vivo "b" {
      filtro.cambiar(corte: 3000, durante: 1)
      esperar(1)
      filtro.cambiar(cantidad: 0.2)
      esperar(4)
    }
}
con_efecto("eco") { nota(Do5) }`);
  assert.deepEqual((await e.hasta(0.8)).sort(), ["0 60 +paso_bajo", "0 72 +eco", "0.5 60 +paso_bajo"]);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.cambios, [
    "0 paso_bajo {mezcla:1,cantidad:0.5,segundos:0.375,corte:3000,resonancia:0.5} en 0.5",
    "0.5 paso_bajo {mezcla:1,cantidad:0.2,segundos:0.375,corte:null,resonancia:0.5}",
  ]);
});
test("los cambios que no pueden ser se explican", async () => {
  for (const [codigo, mensaje] of [
    ["nota(Do4).cambiar(velocidad: 2)", /Una nota no tiene velocidad: cambia su tono/],
    ["tocar(caja).cambiar(tono: Do4)", /Un golpe no tiene tono: cambia su velocidad/],
    ["nota([Do4, Mi4]).cambiar(tono: Do4)", /Suenan 2 notas, así que hacen falta 2 tonos, y hay 1/],
    ["nota(Do4).cambiar(corte: 1)", /El corte tiene que estar entre 20 y 20000/],
    [`con_efecto("coro", corte: 500) { }`, /El efecto «coro» no tiene «corte». Lo tienen: paso_bajo/],
    [`con_efecto("reverberación") { r => r.cambiar(cantidad: 1) }`, /El tamaño de la sala no puede cambiar mientras suena/],
  ] as const) {
    const e = escenario();
    e.evaluar(codigo);
    await e.hasta(0.2);
    assert.match(e.fallos[0] ?? "nada", mensaje, codigo);
  }
});
test("cada efecto admite sus ajustes, y solo los suyos", async () => {
  const e = escenario();
  e.evaluar(`con_efecto("trémolo", onda: "cuadrada") { nota(Do4) }
con_efecto("puerta", ancho: 0.25) { puerta => nota(Do4)\n puerta.cambiar(ancho: 0.75, pulsos: 1) }
con_efecto("flánger", retardo: 0.01, realimentación: 0.9) { nota(Do4) }`);
  await e.hasta(0.1);
  assert.deepEqual(e.fallos, []);
  const base = { mezcla: 1, cantidad: 0.5, segundos: 0.375, corte: null, resonancia: null };
  assert.deepEqual(e.efectos.map(([{ propio: _, ...x }]) => x), [
    { nombre: "tremolo", ...base, onda: "cuadrada" }, { nombre: "puerta", ...base, ancho: 0.25 }, { nombre: "flanger", ...base, mezcla: 0.5, retardo: 0.01, realimentacion: 0.9 },
  ]);
  assert.deepEqual(e.cambios, ["0 puerta {mezcla:1,cantidad:0.5,segundos:0.5,corte:null,resonancia:null,ancho:0.75}"]);
  for (const [codigo, mensaje] of [
    ['con_efecto("eco", ancho: 0.5) { }', /El efecto «eco» no tiene «ancho». Lo tienen: puerta/],
    ['con_efecto("eco", onda: "seno") { }', /El efecto «eco» no tiene «onda». Lo tienen: tremolo, /],
    ['con_efecto("trémolo", onda: "rara") { }', /No existe la onda «rara». Hay: seno, /],
    ['con_efecto("flánger", realimentación: 2) { }', /La realimentación tiene que estar entre 0 y 0.95/],
    ['con_efecto("anillo") { a => a.cambiar(frecuencia: 0) }', /La frecuencia tiene que estar entre 0.1 y 20000/],
  ] as const) {
    const otro = escenario();
    otro.evaluar(codigo);
    await otro.hasta(0.1);
    assert.match(otro.fallos[0] ?? "nada", mensaje, codigo);
  }
});
test("acordes invertidos, líneas y melodías", async () => {
  const e = escenario();
  e.evaluar(`melodía([Mi4b, Sol4, Do5, nulo], [0.5, 1], 0.5, "bajo")
nota(línea(60, 62, 3))
nota(acorde(Do4, "mayor", 3))
nota(acorde(Do4, "menor", 1))
acorde(Do4, "mayor", 4)`);
  assert.deepEqual(await e.hasta(1.6), ["0 63", "0.25 67", "0.75 72", "1.5 60", "1.5 61", "1.5 62", "1.5 72", "1.5 76", "1.5 79", "1.5 63", "1.5 67", "1.5 72"]);
  assert.match(e.fallos[0], /La inversión tiene que estar entre 0 y 3/);
});

test("al_oírse espera a que suene, y callar lo para todo menos el programa", async () => {
  const e = escenario();
  let calla = 0;
  e.motor.salida.callar = () => { calla++; };
  e.motor.salida.retraso = () => 0.04;
  e.evaluar(`variable visto = 0
en_vivo "a" {
  al_oírse { visto += 1 }
  esperar(1)
}
esperar(0.1)
nota(60 + visto)
esperar(0.3)
nota(60 + visto)
esperar(2)
callar()
nota(70)
esperar(2)
nota(60 + visto)`);
  // El programa va 0.1 s por delante, y el sonido tarda 0.04 s en oírse: al pulso 0.1 aún no se ha oído nada.
  assert.deepEqual(await e.hasta(1.15), ["0.05 60", "0.2 61"]);
  // Tras callar ya no hay bucle que cuente, y lo que no llegó a oírse se olvida.
  assert.deepEqual(await e.hasta(2.4), ["1.2 70", "2.2 63"]);
  assert.equal(calla, 1);
  assert.equal(e.motor.bucles.size, 0);
  assert.deepEqual(e.fallos, []);
});

test("lo que se toca con un botón suena ya, y un bucle empieza con su margen", async () => {
  const e = escenario();
  let pulsar: () => void = () => {};
  // Como el botón de una página: guarda el bloque y lo ejecuta cuando alguien lo pulsa.
  Object.assign(globalThis, { alPulsarEnLaPrueba: (f: unknown) => { pulsar = () => { new Hilo(llamar(f), e.motor.datosDeAhora()).iniciar(); }; } });
  e.evaluar('usar "js" como js\njs.alPulsarEnLaPrueba(() => { nota(60)\n en_vivo "a" { nota(40)\n esperar(1) } })');
  await e.hasta(1);
  pulsar();
  // El escenario resta los 0.1 s de margen: la nota va en el 1.005, y el bucle, en el 1.1.
  assert.deepEqual(await e.hasta(1.6), ["0.905 60", "1 40", "1.5 40"]);
  assert.deepEqual(e.fallos, []);
});
