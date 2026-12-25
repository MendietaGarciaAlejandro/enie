import assert from "node:assert/strict";
import { createSocket } from "node:dgram";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { escribirOsc, leerOsc } from "../src/biblioteca/osc.ts";
import { escenario } from "./ayuda.ts";

// ── OSC ──

test("los mensajes OSC siguen el formato", () => {
  // El ejemplo de la especificación: /oscillator/4/frequency con 440 en coma flotante, aquí como entero.
  assert.equal(Buffer.from(escribirOsc("/a/b", [440, "hola"])).toString("hex"), "2f612f62000000002c697300000001b8686f6c6100000000");
  const valores = [1, -2.5, "ñandú", true, false, null, 2 ** 40, 0.7];
  const [[ruta, leidos]] = leerOsc(escribirOsc("/prueba", valores));
  assert.equal(ruta, "/prueba");
  assert.deepEqual(leidos.map((x) => (typeof x === "number" && x > 1e9 ? 2 ** 40 : x)), valores);
  assert.deepEqual(leerOsc(escribirOsc("/sin", [])), [["/sin", []]]);
});
test("un paquete puede traer varios mensajes, y uno roto no estropea nada", () => {
  const trozo = (m: Uint8Array) => { const n = Buffer.alloc(4); n.writeInt32BE(m.length); return Buffer.concat([n, m]); };
  const paquete = Buffer.concat([Buffer.from("#bundle\0"), Buffer.alloc(8), trozo(escribirOsc("/a", [1])), trozo(escribirOsc("/b", ["x"]))]);
  assert.deepEqual(leerOsc(paquete), [["/a", [1]], ["/b", ["x"]]]);
  assert.deepEqual(leerOsc(Buffer.from("cualquier cosa\0\0")), []);
});

async function puertoLibre(): Promise<number> {
  const s = createSocket("udp4");
  await new Promise<void>((r) => s.bind(0, "127.0.0.1", r));
  const { port } = s.address() as AddressInfo;
  await new Promise<void>((r) => s.close(r));
  return port;
}
/** Deja pasar tiempo de verdad, que es lo que tarda la red, hasta que se cumpla. */
async function espera(f: () => boolean, que: string) {
  for (const t = Date.now(); !f();) { assert.ok(Date.now() - t < 5000, `no ha llegado a pasar: ${que}`); await new Promise((r) => setTimeout(r, 5)); }
}

test("manda y recibe por la red, y al parar cierra el puerto", async () => {
  const [puerto, suyo] = [await puertoLibre(), await puertoLibre()], llega: unknown[] = [];
  const otro = createSocket("udp4");
  otro.on("message", (d) => llega.push(...leerOsc(d)));
  await new Promise<void>((r) => otro.bind(suyo, "127.0.0.1", r));
  const e = escenario();
  try {
    e.evaluar(`usar "ñ/osc"
osc("/hola", [1, "dos"], puerto: ${suyo})
sonar("a", golpes("bombo").volumen(0.5).por_osc("/golpe", ${suyo}))
escuchar_osc(${puerto}) { ruta, valores => nota(Número(valores[0]), volumen: si ruta == "/fuerte" entonces 1 sino 0.5) }`);
    await e.hasta(0.1);
    assert.deepEqual(e.fallos, []);
    await espera(() => llega.length === 2, "que lleguen los mensajes");
    assert.deepEqual(llega.toSorted(), [["/golpe", ["bombo", 0.5, 4]], ["/hola", [1, "dos"]]].toSorted());
    // Un puerto recién abierto puede perder lo primero que le llega: en UDP se insiste.
    await espera(() => { otro.send(escribirOsc("/fuerte", [64]), puerto, "127.0.0.1"); return e.timbres.length > 0; }, "que suene lo recibido");
    assert.equal(e.timbres[0].volumen, 1);
    // Otro programa que no escucha deja el puerto libre.
    e.evaluar("nota(nulo)");
    await e.hasta(4);
    const libre = createSocket("udp4");
    await new Promise<void>((bien, mal) => { libre.on("error", mal); libre.bind(puerto, "127.0.0.1", bien); });
    libre.close();
  } finally { e.motor.parar(); otro.close(); }
});
test("los errores de OSC se explican", async () => {
  const ocupado = createSocket("udp4");
  await new Promise<void>((r) => ocupado.bind(0, "127.0.0.1", r));
  const { port } = ocupado.address() as AddressInfo;
  try {
    for (const [codigo, mensaje] of [
      ['osc("hola")', /empieza por «\/»: "\/hola"/], ['osc("/a", puerto: 0)', /El puerto tiene que ser/], ['osc("/a", [[1]])', /solo se pueden mandar/],
      [`escuchar_osc(${port}) { _, _2 => }`, /Otro programa ya está usando el puerto/],
    ] as const) {
      const e = escenario();
      e.evaluar(`usar "ñ/osc"\n${codigo}`);
      await e.hasta(0.1);
      await espera(() => e.fallos.length > 0, codigo);
      assert.match(e.fallos[0], mensaje);
      e.motor.parar();
    }
  } finally { ocupado.close(); }
});

// ── El tempo compartido ──

test("marca el tempo a otro: 24 avisos por pulso", async () => {
  const e = escenario();
  e.evaluar('usar "ñ/midi"\ntempo(60)\nmandar_reloj()');
  await e.hasta(1.99);
  assert.deepEqual(e.fallos, []);
  assert.equal(e.enviados.filter((x) => x.endsWith(" 250")).length, 1);
  const avisos = e.enviados.filter((x) => x.endsWith(" 248")).map((x) => parseFloat(x)).filter((t) => t < 1.999);
  assert.equal(avisos.length, 48);
  for (const [i, t] of avisos.entries()) assert.ok(Math.abs(t - i / 24) < 0.002, `el aviso ${i} va en ${t}`);
});

/** Un reloj de fuera que no es perfecto: cada aviso llega hasta 2 ms antes o después. */
async function conReloj(bpm: number, pulsos: number, empieza: boolean, codigo: string) {
  const e = escenario(), paso = 60 / bpm / 24, t0 = 0.63;
  e.evaluar(`usar "ñ/midi"\n${codigo}`);
  await e.hasta(0.5);
  if (empieza) e.recibirEn(t0 - 0.01, 0xfa);
  let x = 7;
  for (let n = 0; n < pulsos * 24; n++) {
    x = (x * 16807) % 2147483647;
    const t = t0 + n * paso + (x / 2147483647 - 0.5) * 0.004;
    await e.hasta(t);
    e.recibirEn(t, 0xf8);
  }
  assert.deepEqual(e.fallos, []);
  /** En qué pulso del reloj de fuera ha caído cada nota de los últimos compases. */
  return e.sonados.filter((s) => s.cuando > t0 + (pulsos - 12) * paso * 24).map((s) => ({ tono: s.tono!, pulso: (s.cuando - t0) / (paso * 24) }));
}
test("sigue el tempo de otro programa, y el primer pulso del compás es el suyo", async () => {
  // Al seguir un reloj, tempo() no cuenta.
  const notas = await conReloj(132, 48, true, 'seguir_reloj()\ntempo(90)\nen_vivo "a" { nota(60)\n esperar(1)\n repetir 3 veces { nota(40)\n esperar(1) } }');
  assert.ok(notas.length >= 11, String(notas.length));
  for (const { tono, pulso } of notas) {
    assert.ok(Math.abs(pulso - Math.round(pulso)) < 0.02, `una nota cae en ${pulso.toFixed(3)}`);
    assert.equal(Math.round(pulso) % 4 === 0, tono === 60, `el principio del compás cae en ${pulso.toFixed(2)}`);
  }
});
test("sin el aviso de empezar, al menos los pulsos coinciden", async () => {
  for (const { pulso } of await conReloj(85, 32, false, 'seguir_reloj("tecl")\nen_vivo "a" { nota(60)\n esperar(1) }')) assert.ok(Math.abs(pulso - Math.round(pulso)) < 0.02, String(pulso));
});
test("sin pedirlo, o de otra entrada, el reloj no se sigue", async () => {
  for (const codigo of ["", 'seguir_reloj("otro")']) {
    const notas = await conReloj(60, 20, true, `${codigo}\nen_vivo "a" { nota(60)\n esperar(1) }`);
    assert.ok(Math.abs(notas[1].pulso - notas[0].pulso - 0.5) < 1e-3, "sigue a 120");
  }
});
