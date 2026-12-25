import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores, escenario } from "./ayuda.ts";

const VER = `usar "ñ/patrones"
función ver<T>(p: Patrón<T>, ciclo: Número = 0) { mostrar(p.eventos(ciclo).mapear((t, _, v) => "{t.redondear(3)}:{v}").unir(" ")) }
constante ab = pasos_de(["a", "b"])
constante abcd = pasos_de(["a", "b", "c", "d"])
`;
const da = (nombre: string, fuente: string, ...sale: string[]) =>
  test(nombre, async () => assert.deepEqual(await correr(VER + fuente), sale));

da("crear: pasos, listas dentro de listas y huecos", `ver(abcd)\nver(puro(1))\nver(a_patrón(["a", ["b", nulo, "c"], nulo]))\nver(silencio())\nmostrar(a_patrón([1, [2, 3]]).eventos())`,
  "0:a 0.25:b 0.5:c 0.75:d", "0:1", "0:a 0.333:b 0.556:c", "", "[(0, 0.5, 1), (0.5, 0.25, 2), (0.75, 0.25, 3)]");
da("rápido y lento", `ver(ab.rápido(2))\nver(ab.lento(2))\nver(ab.lento(2), 1)\nver(ab.rápido(1.5))\nver(ab.rápido(1.5), 1)`,
  "0:a 0.25:b 0.5:a 0.75:b", "0:a", "0:b", "0:a 0.333:b 0.667:a", "0:b 0.333:a 0.667:b");
da("desplazado, al revés y comprimido", `ver(ab.desplazado(0.25))\nver(ab.desplazado(-0.25))\nver(a_patrón(["a", ["b", "c"]]).al_revés(), 3)\nver(ab.comprimido(0.25, 0.75), 2)\nver(puro("a").desplazado(0.5))`,
  "0.25:a 0.75:b", "0.25:b 0.75:a", "0:c 0.25:b 0.5:a", "0.25:a 0.5:b", "0.5:a");
da("según el ciclo", `constante c = ab.cada(2, p => p.al_revés())\nver(c)\nver(c, 1)\nver(ab.palíndromo(), 1)\nver(abcd.iterado(4), 1)\nver(abcd.iterado(4), 4)`,
  "0:b 0.5:a", "0:a 0.5:b", "0:b 0.5:a", "0:b 0.25:c 0.5:d 0.75:a", "0:a 0.25:b 0.5:c 0.75:d");
da("por turnos: cada patrón sigue donde se quedó", `constante t = alternar([ab.lento(2), puro("z")])\npara i en 0..3 { ver(t, i) }\nver(seguidos([puro("x"), ab]))\nver(alternar([ab]), 5)`,
  "0:a", "0:z", "0:b", "0:z", "0:x 0.5:a 0.75:b", "0:a 0.5:b");
da("ritmos", `ver(puro("x").euclides(3, 8))\nver(ab.redoblado(2))\nver(abcd.enmascarado(pasos_de([verdadero, falso])))\nver(abcd.con_ritmo(pasos_de([falso, verdadero])))\nver(ab.redoblado(3).rápido(2).lento(2))`,
  "0:x 0.375:x 0.75:x", "0:a 0.25:a 0.5:b 0.75:b", "0:a 0.25:b", "0.5:c", "0:a 0.167:a 0.333:a 0.5:b 0.667:b 0.833:b");
da("juntar", `ver(ab.junto_a(puro("z")))\nver(puro("a").desfasado(0.25, p => p.con(x => x.mayusculas())))\nver(pasos_de([1, 2]).combinar(pasos_de([10, 20, 30, 40]), (x, y) => x + y))`,
  "0:a 0:z 0.5:b", "0:a 0.25:A", "0:11 0.5:32");
da("operadores y señales", `ver(pasos_de([0, 0]) + onda_sierra)\nver((pasos_de([1, 2]) * 10 - 1) + pasos_de([0, 100]))\nver(onda_sierra.segmentado(4).en_rango(0, 8))\nver(onda_seno.segmentado(4).con(x => x.redondear(2)))\nver(onda_triángulo.segmentado(4))\nver(onda_sierra)\nver(onda_sierra.rápido(2).segmentado(4))`,
  "0:0 0.5:0.5", "0:9 0.5:119", "0:0 0.25:2 0.5:4 0.75:6", "0:0.5 0.25:1 0.5:0.5 0.75:0", "0:0 0.25:0.5 0.5:1 0.75:0.5", "", "0:0 0.25:0.5 0.5:0 0.75:0.5");

da("un arreglo: cada parte empieza por su principio", `constante t = arreglo([(1, puro("x")), (2, ab.lento(2)), (1, silencio())])\npara i en 0..5 { ver(t, i) }`,
  "0:x", "0:a", "0:b", "", "0:x", "0:a");
da("por partes: transforma una distinta en cada ciclo", `constante p = abcd.por_partes(2, p => p.redoblado(2))\nver(p)\nver(p, 1)\nver(p, 2)`,
  "0:a 0.125:a 0.25:b 0.375:b 0.5:c 0.75:d", "0:a 0.25:b 0.5:c 0.625:c 0.75:d 0.875:d", "0:a 0.125:a 0.25:b 0.375:b 0.5:c 0.75:d");
da("la onda suave no da saltos", `constante v = (0..<400).mapear(i => onda_suave.rápido(4).segmentado(100).eventos((i / 100).piso())[i % 100]).mapear((_, _2, x) => x)
mostrar(v.todos(x => x >= 0 y x <= 1), (1..<400).todos(i => (v[i] - v[i - 1]).absoluto() < 0.07), v.ordenada(x => x)[399] - v.ordenada(x => x)[0] > 0.5)`, "verdadero verdadero verdadero");

da("el azar se repite, no pierde nada y cambia con la variante", `constante m = puro("x").rápido(100)
constante n = m.aclarado(0.3).eventos(5).longitud()
mostrar(n > 55 y n < 85, m.aclarado(0.3).eventos(5) == m.aclarado(0.3).eventos(5), m.aclarado(0.3, 9).eventos(5) == m.aclarado(0.3).eventos(5))
constante v = m.a_veces(p => p.con(_ => "y"), 0.3).eventos(5)
mostrar(v.longitud(), v.filtrar((_, _2, x) => x == "y").longitud() + m.aclarado(0.3, 1).eventos(5).longitud())
mostrar(m.aclarado(0).eventos().longitud(), m.aclarado(1).eventos().longitud())
constante r = onda_azar.segmentado(50).eventos().mapear((_, _2, x) => x)
mostrar(r.todos(x => x >= 0 y x < 1), r.sumar() > 15 y r.sumar() < 35)`,
  "verdadero verdadero falso", "100 100", "100 0", "verdadero verdadero");

da("los tiempos no se desgastan", `constante p = pasos_de(["a", "b", "c"])
constante q = p.rápido(7).lento(7).al_revés().al_revés().desplazado(1 / 3).desplazado(-1 / 3)
mostrar((0..200).todos(c => p.eventos(c) == q.eventos(c)))
mostrar((0..50).todos(c => puro(1).rápido(13).eventos(c).longitud() == 13), (0..50).todos(c => p.comprimido(0.1, 0.7).eventos(c).longitud() == 3))
mostrar(p.eventos(100000) == p.eventos(0))`, "verdadero", "verdadero verdadero", "verdadero");

da("consultar un trozo cualquiera da los mismos eventos que el ciclo entero", `constante p = apilar([abcd.redoblado(3).al_revés(), abcd.comprimido(0.1, 0.9).rápido(3), abcd.euclides(5, 8).iterado(3).desplazado(0.07)])
constante U = 26611200
variable trozos = 0
variable t = 0
mientras t < 3 * U {
  constante fin = si t + 1234567 < 3 * U entonces t + 1234567 sino 3 * U
  trozos += p.consultar(t, fin).filtrar(e => e.empieza()).longitud()
  t = fin
}
mostrar(trozos == (0..2).mapear(c => p.eventos(c).longitud()).sumar(), trozos)`, "verdadero 87");

// ── Sonido. A 120 pulsos por minuto, un ciclo de 4 pulsos dura 2 s. ──

async function suena(codigo: string, hasta: number) {
  const e = escenario();
  e.evaluar(`usar "ñ/patrones"\n${codigo}`);
  const r = await e.hasta(hasta);
  assert.deepEqual(e.fallos, []);
  return r;
}

test("suena a su tiempo, con cambios que también son patrones", async () => {
  assert.deepEqual(await suena(`sonar("a", notas([Do4, [Mi4, nulo]]).subir([0, 12]))`, 2.05), ["0 60", "1 76", "2 60"]);
  assert.deepEqual(await suena(`sonar("a", golpes([bombo, caja]).velocidad([1, 2]).efecto("eco").efecto("coro"), 2)`, 1.05), ["0 bombo +coro +eco", "0.5 caja x2 +coro +eco", "1 bombo +coro +eco"]);
  assert.deepEqual(await suena(`sonar("a", apilar([notas(Do4), notas(Mi4)]))`, 1), ["0 60", "0 64"]);
});

test("los patrones van a la vez, empiecen cuando empiecen, y se cambian sin cortes", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/patrones"\nsonar("a", notas([1, 2].mapear(x => x)))\nesperar(1)\nsonar("b", notas(9))`);
  assert.deepEqual((await e.hasta(2.05)).sort(), ["0 1", "1 2", "2 1", "2 9"]);
  e.evaluar(`usar "ñ/patrones"\nsonar("a", notas([3, 4]))\nsonar("c", notas(8).lento(2))`);
  // «b» ya no está, y «c» suena un ciclo sí y otro no.
  assert.deepEqual((await e.hasta(6.05)).filter((s) => parseFloat(s) >= 3.9).sort(), ["4 3", "4 8", "5 4", "6 3"]);
  assert.deepEqual(e.fallos, []);
});

test("también dentro de un en_vivo normal, con lo demás de ñ/música", async () => {
  assert.deepEqual(await suena(`en_vivo "a" { con_efecto("eco") { notas([1, 2]).tocar(2) }\n nota(7) }`, 1.05), ["0 1 +eco", "0.5 2 +eco", "1 7", "1 1 +eco"]);
});

da("los sonidos guardan sus ajustes", `constante s = notas([Do4, Mi4]).volumen([0.1, 0.2]).largo(0.5).sinte("bajo").eventos()
mostrar(s.mapear((_, _2, x) => (x.tono, x.volumen, x.largo, x.sinte)))`, '[(60, 0.1, 0.5, "bajo"), (64, 0.2, 0.5, "bajo")]');

test("cada ajuste del sonido llega hasta el final, y también puede ser un patrón", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/patrones"\nsonar("a", notas("do4 mi4").sinte("ácido").ataque(0.1).caída(0.2).sostén(0.3).relajación(0.4).corte("500 900").barrido(2).resonancia(0.5).vibrato(0.6).lado([-1, 1]))`);
  await e.hasta(1.05);
  assert.deepEqual(e.fallos, []);
  const t = { sinte: "acido", volumen: 0.7, efectos: [], ataque: 0.1, caida: 0.2, sosten: 0.3, relajacion: 0.4, corte: 500, resonancia: 0.5, lado: -1, vibrato: 0.6, barrido: 2 };
  assert.deepEqual(e.timbres, [t, { ...t, corte: 900, lado: 1 }]);
});
test("trozos de una muestra: en otro orden, encajados y troceados", async () => {
  assert.deepEqual(await suena(`sonar("a", trozos("bombo", 4, "3 0"))`, 1.05), ["0 bombo 0.75-1", "1 bombo 0-0.25", "2 bombo 0.75-1"].slice(0, 2));
  assert.deepEqual(await suena(`sonar("a", golpes("bombo").encajado().subir(12))`, 1), ["0 bombo x2 estirada 8"]);
  assert.deepEqual(await suena(`sonar("a", golpes("bombo").troceado(2))`, 1.05), ["0 bombo 0-0.5", "1 bombo 0.5-1"]);
});
test("los efectos de un patrón admiten los mismos ajustes, y el último puesto queda por fuera", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/patrones"\nsonar("a", notas("do4 mi4").efecto("puerta", "0.2 0.8", ancho: 0.3, pulsos: 1).efecto("eco", corte: 900))`);
  await e.hasta(1.05);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(e.efectos.map((l) => l.map((x) => [x.nombre, x.cantidad, x.segundos, x.ancho, x.corte])), [0.2, 0.8].map((c) => [["eco", 0.5, 0.375, undefined, 900], ["puerta", c, 0.5, 0.3, null]]));
});
test("un acorde, nota a nota, con inversión", async () => {
  assert.deepEqual(await suena(`sonar("a", acordes("do4:menor:1").arpegiado("0 2 3 -1"))`, 1.6), ["0 63", "0.5 72", "1 75", "1.5 60"]);
  assert.deepEqual(await suena(`sonar("a", acordes("<do4 ~>").arpegiado("0 1"))`, 3.5), ["0 60", "1 64"]);
});
test("a los lados: el original por la izquierda y la copia por la derecha", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/patrones"\nsonar("a", notas("do4").a_los_lados(p => p.subir(12)))`);
  assert.deepEqual(await e.hasta(1), ["0 60", "0 72"]);
  assert.deepEqual(e.timbres.map((t) => t.lado), [-0.8, 0.8]);
});

test("usar ñ/patrones y ñ/música a la vez no da conflictos", () => {
  assert.deepEqual(errores(`usar "ñ/patrones"\nusar "ñ/música"\nusar "ñ/matemáticas"\nen_vivo "a" { nota(Do4)\n esperar(1) }`), []);
});
test("errores que se entienden, en tu línea", async () => {
  assert.deepEqual(await correr(`usar "ñ/patrones"\nmostrar(puro(1).rápido(0).eventos())`), ["! 2: La velocidad de un patrón tiene que ser mayor que 0"]);
  assert.match((await correr(`usar "ñ/patrones"\nconstante p = notas(["x"])\nmostrar(p.eventos())`))[0], /^! 3: «x» no es una nota como do4/);
  const e = escenario();
  e.evaluar(`usar "ñ/patrones"\nsonar("a", notas("x"))`);
  await e.hasta(0.1);
  assert.match(e.fallos[0], /^a: «x» no es una nota/);
  assert.match(errores(`usar "ñ/patrones"\nmostrar(pasos_de(["a"]) + 1)\npasos_de([1]).sinte("bajo")`).join("\n"), /2: No se puede sumar Patrón<Texto> y Número.*\n3: «Patrón» no tiene «sinte»/);
});
