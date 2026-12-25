import assert from "node:assert/strict";
import { test } from "node:test";
import { bloqueVisual } from "../canciones/bloques.ts";
import { pistasDe, pulsosDe } from "../canciones/cancion.ts";
import { formatear } from "@enie/lenguaje/nucleo/formateador.ts";
import { cancionDe } from "../canciones/transcripcion.ts";
import { escuchar, HZ, PARTES, type NotaOida, type Oida } from "../canciones/oido.ts";
import { errores } from "./ayuda.ts";
import { ACORDES_DEMBOW, BAJO, cancionDePrueba, COMPASES, dembowDePrueba, MELODIA, RAICES } from "./cancion-de-prueba.ts";

/** De una grabación a una canción. Lo que se oye es aproximado, así que se pide un mínimo de aciertos, no todos. */

const acierta = (oidas: NotaOida[], son: [number, number, number][], cada: number, veces: number) => {
  const reales = Array.from({ length: veces }, (_, i) => son.map(([p, , t]) => [p + i * cada, t])).flat();
  return reales.filter(([p, t]) => oidas.some((n) => n.tono === t && Math.abs(n.desde / PARTES - p) < 0.3)).length / reales.length;
};

test("de una grabación saca el tempo, el compás, la batería, el bajo, la melodía y los acordes", async () => {
  const pasos: number[] = [], o = (await escuchar(cancionDePrueba(), (c) => { pasos.push(c); }))!;
  assert.ok(Math.abs(o.tempo - 120) < 0.3, `tempo ${o.tempo}`);
  assert.equal(o.pulsos, 4);
  assert.ok(Math.abs(o.inicio - 0.1) < 0.05, `empieza en ${o.inicio}`);
  const de = (m: string) => o.golpes.filter((g) => g.muestra === m).map((g) => g.desde / PARTES).filter((p) => p < COMPASES * 4), F = (oido: number[], real: number[]) => (2 * oido.filter((p) => real.includes(p)).length) / (oido.length + real.length);
  const todos = Array.from({ length: COMPASES * 4 }, (_, i) => i);
  assert.ok(F(de("bombo"), todos.filter((p) => p % 2 === 0)) > 0.9, `bombo ${de("bombo")}`);
  assert.ok(F(de("caja"), todos.filter((p) => p % 2)) > 0.9, `caja ${de("caja")}`);
  assert.ok(acierta(o.melodia, MELODIA, 8, 4) > 0.75, JSON.stringify(o.melodia.slice(0, 12)));
  assert.ok(acierta(o.bajo, BAJO.filter((_, i) => i % 2 === 0), 8, 4) > 0.85, JSON.stringify(o.bajo.slice(0, 8)));
  // Do mayor y Sol mayor, y ninguna nota de otros acordes.
  assert.ok(o.acordes.length >= 12 && o.acordes.every((n) => [0, 2, 4, 7, 11].includes(n.tono % 12)), JSON.stringify(o.acordes.slice(0, 8)));
  // Cuenta por dónde va, sin volver atrás.
  assert.ok(pasos.length > 10 && pasos.every((c, i) => c >= (pasos[i - 1] ?? 0) - 1e-9 && c <= 1));
});

test("aguanta que esté baja, desafinada o empiece tarde", async () => {
  const bien = cancionDePrueba(), baja = bien.map((v) => v * 0.01), tarde = new Float32Array(bien.length + HZ);
  tarde.set(bien, HZ);
  // Medio tono de La a 440 menos: como un disco que gira un poco lento.
  const lenta = Float32Array.from({ length: Math.floor(bien.length / 0.982) }, (_, i) => { const p = i * 0.982, k = Math.floor(p); return bien[k] + ((bien[k + 1] ?? 0) - bien[k]) * (p - k); });
  for (const [x, tempo] of [[baja, 120], [tarde, 120], [lenta, 120 * 0.982]] as const) {
    const o = (await escuchar(x))!;
    assert.ok(Math.abs(o.tempo - tempo) < 0.5, `${o.tempo} en lugar de ${tempo}`);
    assert.ok(acierta(o.melodia, MELODIA, 8, 4) > 0.6 || x === tarde, `melodía a ${tempo}`);
  }
});

test("un reguetón: el pulso no es lo que más suena, y el bajo y los acordes salen de los graves y de los lados", async () => {
  const { x, lado } = dembowDePrueba(), o = (await escuchar(x, undefined, lado))!;
  assert.ok(Math.abs(o.tempo - 120) < 0.2 && o.pulsos === 4, `${o.tempo} ${o.pulsos}`);
  assert.ok(Math.abs(o.inicio - 0.1) < 0.05, `empieza en ${o.inicio}`);
  const compas = (c: number, m: string) => { const f = Array.from({ length: 16 }, () => "."); for (const g of o.golpes) if (g.muestra === m && Math.floor(g.desde / 16) === c) f[g.desde % 16] = "x"; return f.join(""); };
  for (const c of [2, 5, 9]) assert.deepEqual([compas(c, "bombo"), compas(c, "caja")], ["x...x...x...x...", "...x..x....x..x."], `compás ${c + 1}`);
  // En cada compás, el bajo toca su raíz, y el acorde es el suyo: mayor o menor.
  for (let c = 0; c < 12; c++) {
    const suyo = o.bajo.filter((n) => Math.floor(n.desde / 16) === c), notas = new Set(o.acordes.filter((n) => Math.floor(n.desde / 16) === c).map((n) => n.tono % 12));
    assert.ok(suyo.length >= 3 && suyo.filter((n) => n.tono % 12 === RAICES[c % 4] % 12).length >= suyo.length * 0.8, `bajo del compás ${c + 1}: ${JSON.stringify(suyo)}`);
    assert.deepEqual([...notas].sort((a, b) => a - b), ACORDES_DEMBOW[c % 4].map((k) => (RAICES[c % 4] + k) % 12).sort((a, b) => a - b), `acorde del compás ${c + 1}`);
  }
  // Los cuatro acordes se repiten tres veces: es un bloque, o poco más.
  assert.ok(pistasDe(cancionDe(o).codigo)!.find((p) => p.nombre === "Acordes")!.bloques.length <= 2);
});

test("sin música no se inventa nada", async () => {
  assert.equal(await escuchar(new Float32Array(HZ * 5)), undefined);
  assert.equal(await escuchar(cancionDePrueba().subarray(0, HZ)), undefined);
  assert.equal(await escuchar(new Float32Array(0)), undefined);
});

test("lo oído se escribe como una canción que se puede tocar y dibujar", async () => {
  const c = cancionDe((await escuchar(cancionDePrueba()))!, 'Mi "tema" {1}\n// raro');
  assert.deepEqual(errores(c.codigo), []);
  assert.equal(formatear(c.codigo), c.codigo);
  assert.equal(c.tempo, 120);
  const ps = pistasDe(c.codigo)!;
  assert.deepEqual(ps.map((p) => p.nombre), ["Batería", "Bajo", "Melodía", "Acordes"]);
  // Todos los bloques se pueden abrir en la rejilla o en el teclado.
  for (const p of ps) for (const b of p.bloques) assert.ok(bloqueVisual(c.codigo, b.nombre), b.nombre);
  // La batería es siempre igual: un solo bloque para casi todo.
  assert.ok(ps[0].bloques[0].dura >= COMPASES - 1, JSON.stringify(ps[0].bloques));
  assert.ok(c.codigo.includes('// Sacada de oído de «Mi "tema" {1} // raro»'));
});

test("los compases que se parecen son el mismo bloque, aunque el oído falle en alguno", () => {
  const compas = (c: number, tonos: number[]): NotaOida[] => tonos.map((tono, i) => ({ tono, desde: c * 12 + i * 4, dura: 6, fuerza: 1 })), a = [60, 64, 67], b = [62, 65, 69];
  const melodia = [...compas(0, a), ...compas(1, b), ...compas(2, a), ...compas(3, [62, 65, 71]), ...compas(4, a), ...compas(5, b)];
  const o: Oida = { tempo: 97.52, pulsos: 3, compases: 8, inicio: 0, golpes: [], bajo: [], melodia, acordes: [], timbre: { seApaga: true, brillo: 0.9 }, sinMelodia: false }, c = cancionDe(o), [p] = pistasDe(c.codigo)!;
  assert.deepEqual([c.tempo, pulsosDe(c.codigo), p.nombre, new Set(p.bloques.map((x) => x.nombre)).size], [97.5, 3, "Melodía", 1]);
  assert.deepEqual(p.bloques.map((x) => [x.compas, x.dura]), [[1, 6]]);
  const v = bloqueVisual(c.codigo, p.bloques[0].nombre)!;
  assert.deepEqual([v.dura, v.sinte, v.notas.map((n) => n.tono)], [6, "piano", [...a, ...b]]);
  // Lo que se sale del bloque se corta, porque se repite.
  assert.equal(Math.max(...v.notas.map((n) => n.pulso + n.dura)), 6);
  assert.deepEqual(errores(c.codigo), []);
});
