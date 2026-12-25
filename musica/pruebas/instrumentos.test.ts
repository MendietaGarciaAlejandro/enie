import assert from "node:assert/strict";
import { test } from "node:test";
import { deGrabaciones, notaEnNombre } from "../sonido/instrumentos.ts";
import { esSf2, leerSf2 } from "../sonido/sf2.ts";
import { nombreDe } from "../sonido/sonidos.ts";
import { escenario } from "./ayuda.ts";
import { fabricarBanco } from "./banco.ts";

const cerca = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3 * Math.max(1, Math.abs(b)), `${a} no es ${b}`);

test("lee los instrumentos de un SoundFont", () => {
  const datos = fabricarBanco();
  assert.ok(esSf2(datos));
  const { presets, pcm } = leerSf2(datos);
  assert.deepEqual(presets.map((p) => [p.nombre, p.banco, p.programa, p.zonas.length]), [["Cuerda Fácil", 0, 0, 2], ["Dos Fuerzas", 0, 1, 2], ["Kit", 128, 0, 1], ["Kit", 0, 0, 2]]);
  assert.equal(pcm.length, 2 * (11025 + 46));
  const [a, b] = presets[0].zonas;
  // Lo de la zona común vale para las dos, y lo que nadie dice es lo de fábrica.
  assert.deepEqual([a.lado, b.lado, a.raiz, a.escala, a.corte, a.sosten, a.volumen], [-1, 1, 69, 1, null, 1, 1]);
  assert.deepEqual([a.bucle, b.bucle], [[50, 5050], [50, 5050]]);
  cerca(a.relajacion, 0.25);
  // El preset suma una octava, y el instrumento manda en la raíz.
  const [floja, fuerte] = presets[1].zonas;
  assert.deepEqual([floja.fuerzas, floja.raiz, floja.cents, fuerte.fuerzas, fuerte.raiz], [[0, 63], 81, 1200, [64, 127], 69]);
  assert.deepEqual([presets[2].zonas[0].teclas, presets[2].zonas[0].bucle], [[36, 36], undefined]);
  // El rango del preset recorta el del instrumento.
  assert.deepEqual(presets[3].zonas[0].teclas, [0, 60]);
});
test("un archivo que no vale se explica", () => {
  assert.throws(() => leerSf2(new ArrayBuffer(100)), /no es un SoundFont 2/);
  assert.throws(() => leerSf2(fabricarBanco().slice(0, 20000)), /incompleto/);
  assert.throws(() => leerSf2(fabricarBanco({ tipo: 0x11 })), /comprimido/);
});
test("los nombres de los archivos dicen qué nota llevan", () => {
  const de = (archivo: string) => notaEnNombre(nombreDe(archivo));
  assert.deepEqual(de("Mi Piano Do4.wav"), ["mi_piano", 60]);
  assert.deepEqual(de("piano-C#4.wav"), ["piano", 61]);
  assert.deepEqual(de("piano_Fa4s.wav"), ["piano", 66]);
  assert.deepEqual(de("cello Bb2.flac"), ["cello", 46]);
  assert.deepEqual(de("cello b2.flac"), ["cello", 47]);
  for (const n of ["mi_loop.wav", "bombo_1.wav", "do4.wav", "bateria_120.wav"]) assert.equal(de(n), undefined, n);
});
test("cada tecla usa la grabación más cercana", () => {
  const b = {} as AudioBuffer;
  assert.deepEqual(deGrabaciones([[72, b], [48, b], [60, b]]).zonas.map((z) => [z.raiz, z.teclas]), [[48, [0, 54]], [60, [55, 66]], [72, [67, 127]]]);
  assert.deepEqual(deGrabaciones([[60, b]]).zonas[0].teclas, [0, 127]);
});
test("un instrumento cargado se usa como sintetizador, y uno que no existe se dice", async () => {
  const e = escenario();
  e.motor.salida.tieneInstrumento = (n) => n === "mi_piano";
  e.motor.salida.instrumentos = () => ["mi_piano"];
  e.evaluar('nota(Do4, sinte: "mi_piano")\nnota(Do4, sinte: "mi_violin")');
  await e.hasta(0.1);
  assert.deepEqual(e.timbres.map((t) => t.sinte), ["mi_piano"]);
  assert.match(e.fallos[0], /No existe el sintetizador «mi_violin». Hay: mi_piano, seno/);
});
