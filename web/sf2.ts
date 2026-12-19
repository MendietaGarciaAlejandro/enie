/**
 * Lee bancos SoundFont 2 (.sf2): un archivo con muchos instrumentos grabados. Solo interpreta los
 * datos; hacerlos sonar es cosa de instrumentos.ts. Los tiempos se dan en segundos.
 */

export interface Muestra { /** Posiciones dentro de `pcm`. */ inicio: number; fin: number; hz: number }
export interface ZonaSf {
  teclas: [number, number]; fuerzas: [number, number];
  muestra: Muestra;
  /** En muestras, desde el inicio. */
  bucle?: [number, number];
  raiz: number;
  /** Cuánto sube cada tecla, en semitonos: casi siempre 1. */
  escala: number;
  cents: number; lado: number; volumen: number;
  ataque: number; mantiene: number; caida: number; sosten: number; relajacion: number;
  /** En hercios, o nada si deja pasar todo. */
  corte: number | null;
}
export interface Preset { nombre: string; banco: number; programa: number; zonas: ZonaSf[] }
export interface Banco { pcm: Int16Array; presets: Preset[] }

export function esSf2(d: ArrayBuffer): boolean {
  return d.byteLength > 12 && String.fromCharCode(...new Uint8Array(d, 0, 4), ...new Uint8Array(d, 8, 4)) === "RIFFsfbk";
}

// Los generadores que se usan, con su número en el formato.
const G = {
  inicio: 0, fin: 1, inicioBucle: 2, finBucle: 3, inicioGrueso: 4, corte: 8, finGrueso: 12, lado: 17, ataque: 34, mantiene: 35, caida: 36, sosten: 37, relajacion: 38,
  instrumento: 41, teclas: 43, fuerzas: 44, inicioBucleGrueso: 45, atenua: 48, finBucleGrueso: 50, semitonos: 51, cents: 52, muestra: 53, modo: 54, escala: 56, raiz: 58,
};
const DE_FABRICA: Record<number, number> = { [G.corte]: 13500, [G.ataque]: -12000, [G.mantiene]: -12000, [G.caida]: -12000, [G.relajacion]: -12000, [G.escala]: 100, [G.raiz]: -1 };
/** Lo que un preset no puede sumar a lo que dice el instrumento. */
const NO_SE_SUMAN = new Set([G.inicio, G.fin, G.inicioBucle, G.finBucle, G.inicioGrueso, G.finGrueso, G.inicioBucleGrueso, G.finBucleGrueso, G.instrumento, G.teclas, G.fuerzas, G.muestra, G.modo, G.raiz]);

type Gens = Map<number, number>;

export function leerSf2(datos: ArrayBuffer): Banco {
  const v = new DataView(datos), fin = datos.byteLength;
  const trozos = new Map<string, [inicio: number, largo: number]>();
  const id = (p: number) => String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
  const recorrer = (p: number, hasta: number) => {
    while (p + 8 <= hasta) {
      const nombre = id(p), largo = v.getUint32(p + 4, true);
      if (p + 8 + largo > fin) throw new Error("el archivo está incompleto");
      if (nombre === "LIST") recorrer(p + 12, p + 8 + largo); else trozos.set(nombre, [p + 8, largo]);
      p += 8 + largo + (largo % 2);
    }
  };
  if (!esSf2(datos)) throw new Error("no es un SoundFont 2");
  recorrer(12, Math.min(fin, 8 + v.getUint32(4, true)));
  /** Las fichas de una tabla; la última solo marca el final. */
  const tabla = <T>(nombre: string, tam: number, leer: (p: number) => T): T[] => {
    const t = trozos.get(nombre);
    if (!t) throw new Error(`le falta la parte «${nombre}»`);
    return Array.from({ length: Math.floor(t[1] / tam) }, (_, i) => leer(t[0] + i * tam));
  };
  const texto = (p: number) => { let s = ""; for (let i = 0; i < 20 && v.getUint8(p + i); i++) s += String.fromCharCode(v.getUint8(p + i)); return s.trim(); };
  const u16 = (p: number) => v.getUint16(p, true);

  const presets = tabla("phdr", 38, (p) => ({ nombre: texto(p), programa: u16(p + 20), banco: u16(p + 22), bolsa: u16(p + 24) }));
  const instrumentos = tabla("inst", 22, (p) => u16(p + 20));
  const muestras = tabla("shdr", 46, (p) => ({
    inicio: v.getUint32(p + 20, true), fin: v.getUint32(p + 24, true), bucleA: v.getUint32(p + 28, true), bucleB: v.getUint32(p + 32, true),
    hz: v.getUint32(p + 36, true), raiz: v.getUint8(p + 40), cents: v.getInt8(p + 41), tipo: u16(p + 44),
  }));
  if (muestras.some((m) => m.tipo & 0x10)) throw new Error("es un SoundFont comprimido (.sf3), y solo se admiten los .sf2");
  const gen = (p: number): [number, number] => {
    const g = u16(p);
    // Los rangos son dos números juntos; los índices no tienen signo.
    return [g, g === G.teclas || g === G.fuerzas || g === G.instrumento || g === G.muestra ? u16(p + 2) : v.getInt16(p + 2, true)];
  };
  const pgen = tabla("pgen", 4, gen), igen = tabla("igen", 4, gen), pbag = tabla("pbag", 4, u16), ibag = tabla("ibag", 4, u16);

  /** Las zonas de una ficha. La primera, si no acaba en lo que se busca, vale para todas las demás. */
  const zonas = (bolsas: number[], gens: [number, number][], desde: number, hasta: number, busca: number): Gens[] => {
    const r: Gens[] = [];
    let comunes: Gens = new Map();
    for (let b = desde; b < hasta; b++) {
      const z: Gens = new Map(gens.slice(bolsas[b], bolsas[b + 1]));
      if (z.has(busca)) r.push(new Map([...comunes, ...z])); else if (b === desde) comunes = z;
    }
    return r;
  };
  const rango = (x: number | undefined): [number, number] => (x === undefined ? [0, 127] : [x & 0xff, x >> 8]);
  const cruce = (a: [number, number], b: [number, number]): [number, number] => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
  const deInstrumento = new Map<number, Gens[]>();

  const [pos, bytes] = trozos.get("smpl") ?? [0, 0];
  const pcm = pos % 2 ? new Int16Array(datos.slice(pos, pos + bytes - (bytes % 2))) : new Int16Array(datos, pos, bytes >> 1);
  return {
    pcm,
    presets: presets.slice(0, -1).map((p, i) => ({
      nombre: p.nombre, banco: p.banco, programa: p.programa,
      zonas: zonas(pbag, pgen, p.bolsa, presets[i + 1].bolsa, G.instrumento).flatMap((pz) => {
        const n = pz.get(G.instrumento)!;
        if (n + 1 >= instrumentos.length) return [];
        let suyas = deInstrumento.get(n);
        if (!suyas) deInstrumento.set(n, suyas = zonas(ibag, igen, instrumentos[n], instrumentos[n + 1], G.muestra));
        return suyas.flatMap((iz): ZonaSf[] => {
          const m = muestras[iz.get(G.muestra)!], teclas = cruce(rango(pz.get(G.teclas)), rango(iz.get(G.teclas))), fuerzas = cruce(rango(pz.get(G.fuerzas)), rango(iz.get(G.fuerzas)));
          if (!m || teclas[0] > teclas[1] || fuerzas[0] > fuerzas[1]) return [];
          const g = (x: number) => (iz.get(x) ?? DE_FABRICA[x] ?? 0) + (NO_SE_SUMAN.has(x) ? 0 : pz.get(x) ?? 0);
          const inicio = m.inicio + g(G.inicio) + g(G.inicioGrueso) * 32768, final = Math.min(pcm.length, m.fin + g(G.fin) + g(G.finGrueso) * 32768);
          if (final - inicio < 2 || inicio < 0) return [];
          const a = m.bucleA + g(G.inicioBucle) + g(G.inicioBucleGrueso) * 32768 - inicio, b = m.bucleB + g(G.finBucle) + g(G.finBucleGrueso) * 32768 - inicio;
          const tiempo = (x: number) => 2 ** (Math.min(8000, g(x)) / 1200), raiz = g(G.raiz) >= 0 ? g(G.raiz) : m.raiz, corte = 8.176 * 2 ** (g(G.corte) / 1200);
          return [{
            teclas, fuerzas, muestra: { inicio, fin: final, hz: m.hz }, bucle: g(G.modo) & 1 && a >= 0 && b > a && b <= final - inicio ? [a, b] : undefined,
            raiz: raiz > 127 ? 60 : raiz, escala: g(G.escala) / 100, cents: g(G.semitonos) * 100 + g(G.cents) + m.cents,
            lado: Math.max(-1, Math.min(1, g(G.lado) / 500)),
            // Los aparatos de la época aplicaban el 40 % de lo que pedía el archivo, y los bancos cuentan con ello.
            volumen: 10 ** (-Math.max(0, g(G.atenua)) * 0.4 / 200), sosten: 10 ** (-Math.max(0, Math.min(1440, g(G.sosten))) / 200),
            ataque: tiempo(G.ataque), mantiene: tiempo(G.mantiene), caida: tiempo(G.caida), relajacion: tiempo(G.relajacion),
            corte: corte >= 19000 ? null : Math.max(20, corte),
          }];
        });
      }),
    })).filter((p) => p.zonas.length),
  };
}
