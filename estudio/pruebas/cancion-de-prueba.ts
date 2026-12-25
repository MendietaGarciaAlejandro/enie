/** Una canción calculada a mano, sin usar los sonidos de Ñ: así el oído no se examina con sus propias respuestas. */

export const HZ = 22050;
export const TEMPO = 120, COMPASES = 8, SEG = (60 / TEMPO) * 4 * COMPASES + 0.4;
/** En pulsos: cuándo, cuánto dura y qué tono. La melodía es de dos compases; el bajo, de uno por acorde. */
export const MELODIA: [number, number, number][] = [[0, 1, 76], [1, 0.5, 74], [1.5, 0.5, 72], [2, 2, 79], [4, 1, 77], [5, 1, 74], [6, 1, 71], [7, 1, 74]];
export const BAJO: [number, number, number][] = [[0, 2, 36], [2, 2, 36], [4, 2, 43], [6, 2, 43]];

export function cancionDePrueba(silencio = 0.1): Float32Array<ArrayBuffer> {
  const x = new Float32Array(Math.ceil(SEG * HZ)), en = (pulso: number) => silencio + (pulso * 60) / TEMPO;
  let azar = 5;
  const ruido = () => ((azar = (azar * 48271) % 2147483647) / 2147483647) * 2 - 1;
  const sonar = (cuando: number, dura: number, f: (t: number) => number) => { const a = Math.round(cuando * HZ); for (let i = 0; i < dura * HZ && a + i < x.length; i++) x[a + i] += f(i / HZ); };
  const nota = (cuando: number, dura: number, tono: number, fuerza: number, armonicos: number[]) => {
    const w = 2 * Math.PI * 440 * 2 ** ((tono - 69) / 12);
    sonar(cuando, dura, (t) => fuerza * Math.min(1, t / 0.008, (dura - t) / 0.02) * Math.exp(-t * 1.2) * armonicos.reduce((s, a, k) => s + a * Math.sin(w * (k + 1) * t), 0));
  };
  for (let c = 0; c < COMPASES; c++) for (let p = 0; p < 4; p++) {
    const t = en(c * 4 + p);
    if (p % 2 === 0) sonar(t, 0.3, (s) => 0.8 * Math.exp(-s * 14) * Math.sin(2 * Math.PI * (52 * s + 1.6 * (1 - Math.exp(-s * 30)))));
    else { let antes = 0; sonar(t, 0.18, (s) => { const r = ruido(), v = r - 0.4 * antes; antes = r; return Math.exp(-s * 24) * (0.22 * v + 0.2 * Math.sin(2 * Math.PI * 190 * s)); }); }
    for (const m of [0, 0.5]) { let a = 0, b = 0; sonar(t + (m * 60) / TEMPO, 0.05, (s) => { const r = ruido(), v = r - 2 * a + b; b = a; a = r; return 0.035 * Math.exp(-s * 90) * v; }); }
  }
  for (let i = 0; i < COMPASES / 2; i++) {
    for (const [p, d, n] of MELODIA) nota(en(i * 8 + p), (d * 60) / TEMPO, n, 0.22, [1, 0.45, 0.25, 0.12]);
    for (const [p, d, n] of BAJO) nota(en(i * 8 + p), (d * 60) / TEMPO, n, 0.35, [1, 0.5, 0.3]);
    for (const [k, acorde] of [[60, 64, 67], [59, 62, 67]].entries()) for (const n of acorde) nota(en(i * 8 + k * 4), 1.95, n, 0.07, [1, 0.3, 0.15]);
  }
  return x;
}
/** Un WAV de 16 bits. */
export function enWav(x: Float32Array): Buffer {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(HZ, 24); b.writeUInt32LE(HZ * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}

/**
 * Un reguetón como los de verdad, que es lo que más confunde: el bombo florece tarde, el bajo hace el tresillo (3-3-2) y casi nada
 * de lo que más suena cae en el pulso. Los acordes van a los lados y en el centro hay ruido que podría parecer una voz.
 */
export const RAICES = [46, 36, 44, 41], ACORDES_DEMBOW = [[0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7]];
export function dembowDePrueba(): { x: Float32Array<ArrayBuffer>; lado: Float32Array<ArrayBuffer> } {
  const compases = 12, x = new Float32Array(Math.ceil((compases * 2 + 0.5) * HZ)), lado = new Float32Array(x.length), en = (casilla: number) => 0.1 + casilla * 0.125;
  let azar = 9;
  const ruido = () => ((azar = (azar * 48271) % 2147483647) / 2147483647) * 2 - 1;
  const sonar = (s: Float32Array, cuando: number, dura: number, f: (t: number) => number) => { const a = Math.round(cuando * HZ); for (let i = 0; i < dura * HZ && a + i < s.length; i++) s[a + i] += f(i / HZ); };
  const tono = (t: number) => 2 * Math.PI * 440 * 2 ** ((t - 69) / 12);
  for (let c = 0; c < compases; c++) {
    const raiz = RAICES[c % 4], base = c * 16;
    for (const k of [0, 4, 8, 12]) sonar(x, en(base + k), 0.4, (t) => 0.75 * Math.min(1, (t / 0.05) ** 2) * Math.exp(-Math.max(0, t - 0.05) * 9) * Math.sin(2 * Math.PI * (45 * t + 2 * (1 - Math.exp(-t * 18)))));
    for (const k of [3, 6, 11, 14]) { let antes = 0; sonar(x, en(base + k), 0.15, (t) => { const r = ruido(), v = r - 0.4 * antes; antes = r; return Math.exp(-t * 26) * (0.25 * v + 0.15 * Math.sin(2 * Math.PI * 200 * t)); }); }
    for (const k of [2, 6, 10, 14]) { let a = 0, b = 0; sonar(x, en(base + k), 0.05, (t) => { const r = ruido(), v = r - 2 * a + b; b = a; a = r; return 0.05 * Math.exp(-t * 80) * v; }); }
    for (const k of [0, 3, 6, 8, 11, 14]) sonar(x, en(base + k), 0.23, (t) => 0.3 * Math.min(1, t / 0.006, (0.23 - t) / 0.02) * (Math.sin(tono(raiz) * t) + 0.5 * Math.sin(2 * tono(raiz) * t) + 0.3 * Math.sin(3 * tono(raiz) * t)));
    for (const n of ACORDES_DEMBOW[c % 4]) { const w = tono(raiz + n + (raiz + n < 48 ? 24 : 12)); for (const [s, fase] of [[x, 0], [lado, 1]] as const) sonar(s, en(base), 1.98, (t) => 0.07 * Math.min(1, t / 0.02, (1.98 - t) / 0.03) * (Math.sin(w * t + fase) + 0.4 * Math.sin(2 * w * t + fase))); }
  }
  // Una voz hablada: sílabas de ruido con altura que resbala, sin notas.
  for (let s = 0; s < compases * 10; s++) { const f0 = 110 + 50 * ruido(), sube = 60 * ruido(); sonar(x, 0.1 + s * 0.2 + 0.03 * ruido(), 0.15, (t) => 0.12 * Math.sin((Math.PI * t) / 0.15) * [1, 2, 3, 4, 5].reduce((q, h) => q + Math.sin(2 * Math.PI * h * (f0 * t + sube * t * t * 3)) / h, 0)); }
  return { x, lado };
}
