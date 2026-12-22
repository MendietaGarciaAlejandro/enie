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
