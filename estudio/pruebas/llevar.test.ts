import assert from "node:assert/strict";
import { test } from "node:test";
import { cargar, ejecutarModulos } from "@enie/lenguaje/ejecucion/ejecutor.ts";
import { crearRuntime } from "@enie/lenguaje/ejecucion/runtime.ts";
import { crearMusica, MUESTRAS } from "@enie/musica/biblioteca/musica.ts";
import { crearMidi } from "@enie/musica/biblioteca/midi.ts";
import { apuntar, enDawproject, enMidi, proyecto, type NotaTocada } from "../canciones/llevar.ts";
import { suya } from "./ayuda.ts";

/** Las canciones de Ñ Studio, en otros programas. */

const DURAN: Record<string, number> = { ...Object.fromEntries(MUESTRAS.map((m) => [m, 0.5])), loop: 4 };
const llevar = (codigo: string) => apuntar(codigo, { duracion: (m) => DURAN[m], muestras: () => Object.keys(DURAN) }, (motor) => {
  const libs = { ...suya.base, "ñ/motor": crearMusica(motor), "ñ/motor_midi": crearMidi(motor, { salidas: () => [], entradas: () => [], enviar() {}, alRecibir() {} }) };
  return ejecutarModulos(crearRuntime({ escribir() {}, fallar() {} }), cargar(suya.preparar(codigo, libs, {}, true)), libs, {});
});
const cortas = (ns: NotaTocada[]) => ns.map((n) => `${+n.pulso.toFixed(3)} ${n.tono} ${+n.dura.toFixed(3)} ${+n.fuerza.toFixed(2)}`);

const CANCION = `usar "ñ/estudio"
tempo(90)
función ritmo() { rejilla({ bombo: "x...o...", caja: "....x..." }, paso: 0.5) }
función bajo() {
    para t en [La2, Do3] {
        nota(t, 1.5, 0.5, sinte: "bajo")
        esperar(2)
    }
}
canción([
    pista("Batería <&>", [bloque(ritmo, compás: 2, dura: 1)], volumen: 1.5, lado: -0.5),
    pista("Bajo", [bloque(bajo, compás: 1, dura: 1), bloque(bajo, compás: 3, dura: 1)], callada: verdadero),
])
`;

test("se apuntan todas las notas de una canción, aunque los bloques estén escritos a mano", async () => {
  const c = await llevar(CANCION);
  assert.deepEqual([c.pulsos, c.total, c.tempos, c.propios], [4, 12, [{ pulso: 0, bpm: 90 }], []]);
  assert.deepEqual(c.pistas.map((p) => [p.pista.nombre, p.sinte]), [["Batería <&>", undefined], ["Bajo", "bajo"]]);
  assert.deepEqual(cortas(c.pistas[0].notas), ["4 36 0.25 1", "6 36 0.25 0.4", "6 38 0.25 1"]);
  assert.deepEqual(cortas(c.pistas[1].notas), ["0 45 1.5 0.5", "2 48 1.5 0.5", "8 45 1.5 0.5", "10 48 1.5 0.5"]);
});

test("el tempo puede cambiar a mitad, y lo que pasa antes de la canción no cuenta", async () => {
  const c = await llevar(`usar "ñ/estudio"
función a() {
    tempo(60)
    nota([Do4, Mi4], 2)
    esperar(4)
}
función b() {
    tempo(150)
    nota(Do4, 0.5)
    esperar(4)
}
nota(Do5)
esperar(3)
canción([pista("x", [bloque(a, compás: 1, dura: 1), bloque(b, compás: 2, dura: 1)])])
`);
  assert.deepEqual(c.tempos, [{ pulso: 0, bpm: 60 }, { pulso: 4, bpm: 150 }]);
  assert.deepEqual(cortas(c.pistas[0].notas), ["0 60 2 0.7", "0 64 2 0.7", "4 60 0.5 0.7"]);
  assert.match(proyecto(c, "1"), /<TempoAutomation[^]*time="4" value="150"/);
});

test("una nota se acorta si vuelve a empezar antes de acabar, y nada se sale del final", async () => {
  const c = await llevar(`usar "ñ/estudio"
función a() {
    repetir 4 veces {
        nota(Do4, 3)
        esperar(1)
    }
}
canción([pista("x", [bloque(a, compás: 1, dura: 1)])])
`);
  assert.deepEqual(cortas(c.pistas[0].notas), ["0 60 1 0.7", "1 60 1 0.7", "2 60 1 0.7", "3 60 1 0.7"]);
});

test("un sonido tuyo recibe una nota que no usa ninguna batería, y se dice cuál es", async () => {
  const c = await llevar(`usar "ñ/estudio"
función a() {
    tocar("loop")
    tocar(bombo)
    esperar(4)
}
canción([pista("x", [bloque(a, compás: 1, dura: 1)])])
`);
  assert.deepEqual(c.propios, [["loop", 82]]);
  assert.deepEqual(c.pistas[0].notas.map((n) => n.tono), [36, 82]);
});

test("lo que no se puede llevar, lo dice", async () => {
  for (const [codigo, mensaje] of [
    ['usar "ñ/estudio"\ncanción([pista("x", [])])', /ningún bloque/],
    ['usar "ñ/estudio"\nfunción a() { esperar(4) }\ncanción([pista("x", [bloque(a, compás: 1, dura: 1)])])', /ninguna nota/],
    ['usar "ñ/estudio"\nfunción a() { esperar(4) }\ncanción([pista("x", [bloque(a, compás: 1 + 1, dura: 1)])])', /con cuentas o listas aparte/],
    ['usar "ñ/estudio"\nfunción a() { tocar("nada") }\ncanción([pista("x", [bloque(a, compás: 1, dura: 1)])])', /No existe el sonido «nada»/],
    ['usar "ñ/estudio"\nfunción a() { lanzar "uy" }\ncanción([pista("x", [bloque(a, compás: 1, dura: 1)])])', /uy/],
  ] as const) await assert.rejects(llevar(codigo), mensaje);
});

/** Lee un archivo MIDI como lo haría otro programa. */
function leerMidi(b: Uint8Array) {
  const v = new DataView(b.buffer), texto = (i: number, n: number) => new TextDecoder().decode(b.subarray(i, i + n));
  assert.equal(texto(0, 4), "MThd");
  const cuantas = v.getUint16(10), pistas: string[][] = [];
  let i = 14;
  for (let k = 0; k < cuantas; k++) {
    assert.equal(texto(i, 4), "MTrk");
    const fin = i + 8 + v.getUint32(i + 4), r: string[] = [];
    let t = 0;
    i += 8;
    const largo = () => { let n = 0; for (;;) { const x = b[i++]; n = (n << 7) | (x & 0x7f); if (x < 0x80) return n; } };
    while (i < fin) {
      t += largo();
      const e = b[i++];
      if (e === 0xff) { const que = b[i++], n = largo(); r.push(`${t} ${que === 3 ? `«${texto(i, n)}»` : `m${que} ${[...b.subarray(i, i + n)].join(" ")}`}`); i += n; } else { const n = e >> 4 === 12 ? 1 : 2; r.push(`${t} ${e} ${[...b.subarray(i, i + n)].join(" ")}`); i += n; }
    }
    assert.equal(i, fin);
    pistas.push(r);
  }
  assert.equal(i, b.length);
  return { pistas, partes: v.getUint16(12) };
}

test("el archivo MIDI lleva una pista por cada una, con su mezcla", async () => {
  const { pistas, partes } = leerMidi(enMidi(await llevar(CANCION), "Mi canción"));
  assert.equal(partes, 480);
  // 90 pulsos por minuto son 666667 millonésimas de segundo cada uno.
  assert.deepEqual(pistas[0], ["0 «Mi canción»", "0 m88 4 2 24 8", "0 m81 10 44 43", "5760 m47 "]);
  assert.deepEqual(pistas[1], ["0 «Batería <&>»", "0 185 7 127", "0 185 10 33", "1920 153 36 127", "2040 137 36 0", "2880 153 36 51", "2880 153 38 127", "3000 137 36 0", "3000 137 38 0", "5760 m47 "]);
  assert.deepEqual(pistas[2].slice(0, 6), ["0 «Bajo»", "0 177 7 0", "0 177 10 64", "0 193 33", "0 145 45 64", "720 129 45 0"]);
});

test("el DAWproject lleva los bloques, la mezcla y el tempo", async () => {
  const c = await llevar(CANCION), x = proyecto(c, "1");
  assert.match(x, /<Tempo [^>]*value="90"/);
  assert.match(x, /name="Batería &#60;&#38;&#62;"/);
  assert.match(x, /<Pan [^>]*value="0.25"[^>]*>\s*<Volume [^>]*value="1.5"/);
  assert.equal(x.match(/<Mute value="true"/g)?.length, 1);
  assert.deepEqual([...x.matchAll(/<Clip time="(\S+)" duration="(\S+)" playStart="0" name="(.*?)"/g)].map((m) => m.slice(1).join(" ")), ["4 4 ritmo", "0 4 bajo", "8 4 bajo"]);
  // Las notas cuentan desde el principio de su bloque.
  assert.match(x, /<Clip time="8"[^]*?<Note time="0" duration="1.5" channel="0" key="45" vel="0.5"/);
  const ids = [...x.matchAll(/ id="(\w+)"/g)].map((m) => m[1]), usados = [...x.matchAll(/(?:track|destination|parameter)="(\w+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(usados.every((u) => ids.includes(u)));
  const zip = enDawproject(c, "Mi canción", "1"), texto = new TextDecoder().decode(zip);
  assert.ok(texto.startsWith("PK") && texto.includes("project.xml") && texto.includes("<Title>Mi canción</Title>"));
});

test("dos pistas pueden sonar en otro programa, cada una por su canal y con su volumen", async () => {
  const e = (await import("./ayuda.ts")).escenario();
  e.evaluar(`usar "ñ/estudio"
función ritmo() {
    tocar(bombo)
    esperar(4)
}
función bajo() {
    nota(La2, 1, 0.5)
    esperar(4)
}
canción([
    pista("a", [bloque(ritmo, compás: 1, dura: 1)], midi: 10),
    pista("b", [bloque(bajo, compás: 1, dura: 1)], volumen: 0.5, midi: 2, salida: "sinte"),
    pista("c", [bloque(bajo, compás: 1, dura: 1)], midi: 3, callada: verdadero),
    pista("d", [bloque(bajo, compás: 1, dura: 1)]),
])
`);
  const aqui = await e.hasta(1);
  assert.deepEqual(e.fallos, []);
  assert.deepEqual(aqui, ["0 45 +canal"]);
  assert.deepEqual(e.enviados.map((x) => x.replace(/^\S+ /, "")), ["153 36 127", "137 36 0", "145 45 32 sinte", "129 45 0 sinte"]);
});
