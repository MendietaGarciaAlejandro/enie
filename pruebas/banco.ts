/** Fabrica un SoundFont pequeño, para no depender de uno ajeno. */

const HZ = 22050, TONO = 441;
type Gen = [numero: number, valor: number];
const rango = (a: number, b: number) => a | (b << 8);

export function fabricarBanco({ tipo = 1 } = {}): ArrayBuffer {
  // Dos grabaciones de medio segundo: un La4 casi exacto (441 Hz), que da vueltas enteras en el bucle, y ruido.
  const largo = HZ / 2, seno = Int16Array.from({ length: largo }, (_, i) => 16000 * Math.sin((2 * Math.PI * TONO * i) / HZ));
  let x = 1;
  const ruido = Int16Array.from({ length: largo }, (_, i) => { x = (x * 16807) % 2147483647; return (x / 2147483647 - 0.5) * 30000 * Math.exp(-i / 900); });
  const pausa = 46, pcm = new Int16Array(2 * (largo + pausa));
  pcm.set(seno, 0);
  pcm.set(ruido, largo + pausa);

  const u16 = (...v: number[]) => v.flatMap((n) => [n & 0xff, (n >> 8) & 0xff]), u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)];
  const texto = (s: string, n = s.length) => Array.from({ length: n }, (_, i) => (i < s.length ? s.charCodeAt(i) : 0));
  const trozo = (id: string, d: number[]) => [...texto(id), ...u32(d.length), ...d, ...(d.length % 2 ? [0] : [])];
  const lista = (id: string, ...ts: number[][]) => trozo("LIST", [...texto(id), ...ts.flat()]);
  /** Cada ficha apunta a su primera bolsa, y cada bolsa a su primer generador; una más al final cierra la cuenta. */
  const tablas = (fichas: Gen[][][]) => {
    const primeras = [0], bolsas: number[] = [], gens: number[] = [];
    for (const zonas of fichas) {
      for (const z of zonas) { bolsas.push(...u16(gens.length / 4, 0)); for (const g of z) gens.push(...u16(...g)); }
      primeras.push(bolsas.length / 4);
    }
    bolsas.push(...u16(gens.length / 4, 0));
    return { primeras, bolsas, gens: [...gens, 0, 0, 0, 0] };
  };
  const inst = tablas([
    // Cuerda: una zona común con su envolvente, y dos grabaciones, una para cada lado.
    [[[38, -2400], [54, 1]], [[17, -500], [53, 0]], [[17, 500], [53, 0]]],
    // Dos fuerzas: la floja dice que su raíz está una octava más arriba.
    [[[44, rango(0, 63)], [58, 81], [54, 1], [53, 0]], [[44, rango(64, 127)], [54, 1], [53, 0]]],
    [[[43, rango(36, 36)], [38, 1200], [53, 1]]],
  ]);
  const pres = tablas([[[[51, 0], [41, 0]]], [[[51, 12], [41, 1]]], [[[41, 2]]], [[[43, rango(0, 60)], [41, 0]]]]);
  const presets: [string, number, number][] = [["Cuerda Fácil", 0, 0], ["Dos Fuerzas", 1, 0], ["Kit", 0, 128], ["Kit", 0, 0], ["EOP", 0, 0]];
  const muestra = (n: string, a: number) => [...texto(n, 20), ...u32(a), ...u32(a + largo), ...u32(a + 50), ...u32(a + 50 * 101), ...u32(HZ), 69, 0, ...u16(0, tipo)];
  const cuerpo = [
    ...texto("sfbk"), ...lista("INFO", trozo("ifil", u16(2, 1))),
    ...lista("sdta", trozo("smpl", [...new Uint8Array(pcm.buffer)])),
    ...lista("pdta",
      trozo("phdr", presets.flatMap(([n, p, b], i) => [...texto(n, 20), ...u16(p, b, pres.primeras[i]), ...Array<number>(12).fill(0)])),
      trozo("pbag", pres.bolsas), trozo("pmod", Array(10).fill(0)), trozo("pgen", pres.gens),
      trozo("inst", ["Cuerda", "Fuerzas", "Kit", "EOI"].flatMap((n, i) => [...texto(n, 20), ...u16(inst.primeras[i])])),
      trozo("ibag", inst.bolsas), trozo("imod", Array(10).fill(0)), trozo("igen", inst.gens),
      trozo("shdr", [...muestra("seno", 0), ...muestra("ruido", largo + pausa), ...texto("EOS", 46)])),
  ];
  return Uint8Array.from([...texto("RIFF"), ...u32(cuerpo.length), ...cuerpo]).buffer;
}
