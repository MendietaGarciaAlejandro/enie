/**
 * Escucha una grabación y apunta lo que oye: el tempo, el compás, la batería, el bajo, la melodía y los acordes.
 * Es todo cálculo, sin modelos entrenados ni nada que salga del equipo. No separa instrumentos: busca en el espectro
 * las notas y los golpes que mejor explican lo que suena, así que en una mezcla cargada se equivoca.
 */

export const HZ = 22050;
/** Más de esto no es una canción, y tardaría demasiado. */
export const MAX_SEGUNDOS = 6 * 60;
/** Cada pulso se parte en cuatro: es lo más corto que se apunta. */
export const PARTES = 4;

export interface NotaOida { tono: number; /** En cuartos de pulso, desde el principio del primer compás. */ desde: number; dura: number; fuerza: number }
export interface GolpeOido { muestra: string; desde: number; fuerte: boolean }
export interface Oida {
  tempo: number; pulsos: number; compases: number;
  /** El segundo de la grabación en que empieza el primer compás. Puede ser antes de que empiece. */
  inicio: number;
  golpes: GolpeOido[]; bajo: NotaOida[]; melodia: NotaOida[]; acordes: NotaOida[];
  /** Cómo suena la melodía, para elegirle instrumento: si se apaga sola y si es brillante. */
  timbre: { seApaga: boolean; brillo: number };
  /** Hay algo que podría ser una melodía, pero no se distingue, como una voz tapada por la mezcla. Entonces no se apunta. */
  sinMelodia: boolean;
}
/** La grabación separada en sus partes, a `HZ` y en un solo canal. Con ellas, cada cosa se busca donde está. */
export interface Partes { bateria: Float32Array; bajo: Float32Array; otros: Float32Array; voz: Float32Array }
/** Cuenta por dónde va, de 0 a 1, y deja que lo demás siga funcionando. */
export type Pausa = (cuanto: number) => Promise<void> | void;

// ── Espectros ──────────────────────────────────────

/** Transformada rápida de Fourier, en el sitio. */
class Fourier {
  private n: number;
  private cos: Float64Array;
  private sen: Float64Array;
  private vuelta: Uint32Array;
  private re: Float64Array;
  private im: Float64Array;
  private ventana: Float64Array;
  constructor(n: number) {
    this.n = n;
    this.cos = Float64Array.from({ length: n / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / n));
    this.sen = Float64Array.from({ length: n / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / n));
    this.ventana = Float64Array.from({ length: n }, (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)) * (4 / n));
    const bits = Math.log2(n);
    this.vuelta = Uint32Array.from({ length: n }, (_, i) => { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); return r; });
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
  }
  /** La fuerza de cada frecuencia en el trozo que empieza en `desde`. Fuera de la grabación hay silencio. */
  medir(x: Float32Array, desde: number, sale: Float32Array, donde: number, cuantos: number): void {
    const { n, re, im, cos, sen, vuelta, ventana } = this;
    for (let i = 0; i < n; i++) { const j = desde + i; re[vuelta[i]] = j >= 0 && j < x.length ? x[j] * ventana[i] : 0; }
    im.fill(0);
    for (let m = 2; m <= n; m *= 2) {
      const mitad = m / 2, salto = n / m;
      for (let a = 0; a < n; a += m) for (let k = 0, w = 0; k < mitad; k++, w += salto) {
        const p = a + k, q = p + mitad, r = re[q] * cos[w] + im[q] * sen[w], s = im[q] * cos[w] - re[q] * sen[w];
        re[q] = re[p] - r; im[q] = im[p] - s; re[p] += r; im[p] += s;
      }
    }
    for (let k = 0; k < cuantos; k++) sale[donde + k] = Math.hypot(re[k], im[k]);
  }
}

interface Tabla { datos: Float32Array; filas: number; columnas: number }
const tabla = (filas: number, columnas: number): Tabla => ({ datos: new Float32Array(filas * columnas), filas, columnas });
const percentil = (xs: ArrayLike<number>, p: number): number => { const s = Float64Array.from(xs).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

// ── Los golpes en el tiempo ────────────────────────

const N_CORTA = 1024, SALTO = 256, BANDAS = 40;
/** Cuadros por segundo del espectro corto, y cuánto tarda en notarse un golpe en él. */
const CUADROS = HZ / SALTO, RETRASO = 0.012;

/** Los límites de las bandas, en casillas del espectro corto: más anchas cuanto más agudas. */
const LIMITES = (() => {
  const r = [1];
  for (let b = 1; b <= BANDAS; b++) r.push(Math.max(r[b - 1] + 1, Math.round((30 * (HZ / 2 / 30) ** (b / BANDAS) * N_CORTA) / HZ)));
  return r.map((x) => Math.min(x, N_CORTA / 2));
})();

async function enBandas(x: Float32Array, pausa: Pausa): Promise<Tabla> {
  const f = new Fourier(N_CORTA), t = tabla(Math.ceil(x.length / SALTO) + 1, BANDAS), uno = new Float32Array(N_CORTA / 2 + 1);
  for (let i = 0; i < t.filas; i++) {
    f.medir(x, i * SALTO - N_CORTA / 2, uno, 0, uno.length);
    for (let b = 0; b < BANDAS; b++) { let s = 0; for (let k = LIMITES[b]; k < LIMITES[b + 1]; k++) s += uno[k] * uno[k]; t.datos[i * BANDAS + b] = Math.sqrt(s); }
    if (i % 200 === 0) await pausa(i / t.filas);
  }
  return t;
}

/** Cuánto entra de nuevo en cada momento, en todas las frecuencias. */
function entradas(t: Tabla): Float32Array {
  const r = new Float32Array(t.filas), ref = percentil(t.datos, 0.95) || 1, l = t.datos.map((v) => Math.log1p((60 * v) / ref));
  for (let i = 2; i < t.filas; i++) { let s = 0; for (let b = 0; b < BANDAS; b++) s += Math.max(0, l[i * BANDAS + b] - l[(i - 2) * BANDAS + b]); r[i] = s; }
  // Lo que cuenta es lo que sobresale de su alrededor.
  const lado = Math.round(CUADROS * 0.35), suma = new Float64Array(t.filas + 1);
  for (let i = 0; i < t.filas; i++) suma[i + 1] = suma[i] + r[i];
  return r.map((v, i) => { const a = Math.max(0, i - lado), b = Math.min(t.filas, i + lado); return Math.max(0, v - (suma[b] - suma[a]) / (b - a)); });
}
const entre = (x: ArrayLike<number>, i: number): number => { const a = Math.floor(i), f = i - a; return a < 0 || a + 1 >= x.length ? 0 : x[a] * (1 - f) + x[a + 1] * f; };

// ── El tempo y los pulsos ──────────────────────────

/** El periodo de un pulso, en cuadros, y en cuál cae el primero. */
function pulsosDe(o: Float32Array): { periodo: number; fase: number } {
  const max = Math.round((CUADROS * 60) / 40) * 4, ac = new Float64Array(max + 2);
  for (let d = 1; d <= max + 1; d++) { let s = 0; for (let i = d; i < o.length; i++) s += o[i] * o[i - d]; ac[d] = s / Math.max(1, o.length - d); }
  let mejor = -1, periodo = CUADROS / 2;
  for (let bpm = 60; bpm <= 190; bpm += 0.5) {
    const p = (CUADROS * 60) / bpm;
    // Un pulso de verdad se nota también en sus múltiplos y en su mitad. Lo normal es que esté cerca de 115.
    const s = (entre(ac, p) + 0.6 * entre(ac, 2 * p) + 0.5 * entre(ac, 4 * p) + 0.4 * entre(ac, p / 2)) * Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.55) ** 2);
    if (s > mejor) { mejor = s; periodo = p; }
  }
  // Con toda la grabación, un poco de error en el tempo se nota mucho al final: se afina buscando la rejilla que más coincide.
  const cuadra = (p: number, f: number) => { let s = 0; for (let i = f, k = 0; i < o.length; i += p / 4, k++) s += entre(o, i) * (k % 4 === 0 ? 1 : k % 2 === 0 ? 0.6 : 0.3); return s; };
  let fase = 0;
  mejor = -1;
  const probar = (p: number, f: number) => { const s = cuadra(p, f); if (s > mejor) { mejor = s; [periodo, fase] = [p, f]; } };
  const fino = Math.max(0.0002, 1.5 / o.length), centro = periodo;
  for (let e = -0.02; e <= 0.02; e += fino) for (let f = 0; f < centro; f += 1.5) probar(centro * (1 + e), f);
  for (let q = 0; q < 3; q++) { const [p, f] = [periodo, fase]; for (let a = -4; a <= 4; a++) for (let b = -3; b <= 3; b++) probar(p * (1 + (a * fino) / (4 * 2 ** q)), f + (b * 0.5) / 2 ** q); }
  return { periodo, fase };
}

/** Cómo se reparten el bombo y la caja por el compás en los estilos más comunes, en dieciseisavos. */
const ESTILOS: { pulsos: number; bombo: number[]; caja: number[] }[] = [
  { pulsos: 4, bombo: [0, 8], caja: [4, 12] },
  { pulsos: 4, bombo: [0, 4, 8, 12], caja: [4, 12] },
  // Dembow, el ritmo del reguetón: la caja nunca cae con el bombo.
  { pulsos: 4, bombo: [0, 4, 8, 12], caja: [3, 6, 11, 14] },
  { pulsos: 4, bombo: [0, 6, 8, 14], caja: [4, 12] },
  { pulsos: 4, bombo: [0, 10], caja: [8] },
  { pulsos: 3, bombo: [0], caja: [4, 8] },
];
/** Cuánto encaja la grabación en cada estilo si el compás empezara en cada casilla: lo mejor de todos los estilos. */
function encajes(g: Golpes, casillas: number, pulsos: number, cual?: (typeof ESTILOS)[number][]): Float64Array {
  const largo = pulsos * PARTES, r = new Float64Array(largo).fill(-1);
  const plegar = (v: Float32Array) => { const p = new Float64Array(largo), tope = percentil(v, 0.97) || 1; for (let c = 0; c < casillas; c++) p[c % largo] += Math.min(1, v[c] / tope); const m = p.reduce((a, b) => a + b, 0) / largo; for (let i = 0; i < largo; i++) p[i] -= m; const n = Math.hypot(...p) || 1; return p.map((x) => x / n); };
  const [bombo, caja] = [plegar(g.bombo), plegar(g.caja)];
  for (const e of ESTILOS) if (e.pulsos === pulsos) for (let d = 0; d < largo; d++) {
    const con = (p: Float64Array, donde: number[]) => { const m = donde.length / largo, n = Math.sqrt(donde.length * (1 - m)); let v = 0; for (const x of donde) v += p[(x + d) % largo]; return v / n; };
    const v = con(bombo, e.bombo) * 0.5 + con(caja, e.caja) * 0.5;
    if (v > r[d]) { r[d] = v; if (cual) cual[d] = e; }
  }
  return r;
}

// ── La batería ─────────────────────────────────────

const BATERIA = ["bombo", "caja", "charles"] as const;
type Golpes3 = Record<(typeof BATERIA)[number], Float32Array>;
type Golpes = Golpes3 & { /** Lo fuerte que es cada golpe, si lo hay, sin mirar si lo parece. */ fuerza: Golpes3; /** Lo que hay de nuevo en cada frecuencia al empezar cada casilla, y lo que hay en total. */ nuevo: Float32Array; total: Float32Array };

/** Cuánta fuerza hay entre 35 y 135 Hz, cada 4 milésimas. Es una curva y no un espectro: en los graves importa cuándo empiezan a subir. */
const CADA_GRAVE = 0.004;
function curvaDeGraves(x: Float32Array): Float32Array {
  const paso = CADA_GRAVE * HZ, ka = 1 - Math.exp((-2 * Math.PI * 135) / HZ), kb = 1 - Math.exp((-2 * Math.PI * 35) / HZ), r = new Float32Array(Math.ceil(x.length / paso) + 1);
  let a = 0, a2 = 0, b = 0, e = 0;
  // La media tarda unas 12 milésimas: menos, y se verían las ondas una a una.
  const suave = 1 - Math.exp(-1 / (0.012 * HZ));
  for (let i = 0, k = 0; i < x.length; i++) {
    a += ka * (x[i] - a); a2 += ka * (a - a2); b += kb * (a2 - b);
    e += suave * ((a2 - b) ** 2 - e);
    if (i >= k * paso) r[k++] = Math.sqrt(e);
  }
  return r;
}
/** La mayor subida que empieza en esa casilla. Un bombo muy comprimido puede florecer media casilla después de su golpe. */
function subidaGrave(curva: Float32Array, desde: number, hasta: number): { sube: number; alto: number; en: number } {
  const alcance = Math.round(0.07 / CADA_GRAVE), r = { sube: 0, alto: 0, en: 0 }, fin = hasta / CADA_GRAVE;
  for (let u = Math.max(0, Math.round(desde / CADA_GRAVE)); u < fin && u < curva.length; u++) {
    let k = u;
    for (let d = 1; d <= alcance; d++) if ((curva[u + d] ?? 0) > curva[k]) k = u + d;
    const sube = curva[k] - curva[u];
    if (sube <= r.sube) continue;
    // Es de esta casilla si arranca en ella: si solo se la ve venir, es de la siguiente.
    let arranca = u;
    while (curva[arranca] < curva[u] + sube * 0.2) arranca++;
    if (arranca < fin) { r.sube = sube; r.alto = curva[k]; r.en = k * CADA_GRAVE; }
  }
  return r;
}

/** En cada casilla, cuánto hay de cada golpe en lo que entra nuevo: lo que ya sonaba de antes no cuenta. */
async function golpesDe(x: Float32Array, casillas: number, momento: (c: number) => number, rejilla: (c: number) => number, pausa: Pausa): Promise<Golpes> {
  const f = new Fourier(N_CORTA), n = N_CORTA / 2, tres = (): Golpes3 => ({ bombo: new Float32Array(casillas), caja: new Float32Array(casillas), charles: new Float32Array(casillas) }), r: Golpes = { ...tres(), fuerza: tres(), nuevo: new Float32Array(casillas * n), total: new Float32Array(casillas * n) };
  const curva = curvaDeGraves(x), [antes, a, b, nuevo] = Array.from({ length: 4 }, () => new Float32Array(n)), k = (hz: number) => Math.round((hz * N_CORTA) / HZ);
  const cimas = new Float64Array(casillas);
  const fuerza = (q: Float32Array, de: number, hasta: number) => { let e = 0; for (let i = k(de); i < k(hasta) && i < n; i++) e += q[i] * q[i]; return Math.sqrt(e); };
  /** Cerca de 1 si está repartido por igual, como un ruido; cerca de 0 si son picos, como una nota. */
  const repartido = (q: Float32Array, de: number, hasta: number) => { let l = 0, m = 0, c = 0; for (let i = k(de); i < k(hasta) && i < n; i += 4) { const v = q[i] + q[i + 1] + q[i + 2] + q[i + 3] + 1e-7; l += Math.log(v); m += v; c++; } return Math.exp(l / c) / (m / c); };
  for (let c = 0; c < casillas; c++) {
    const en = momento(c) * HZ, ver = (s: number, q: Float32Array) => f.medir(x, Math.round(en + s * HZ), q, 0, n);
    ver(-0.052, antes); ver(-0.002, a); ver(0.018, b);
    for (let i = 0; i < n; i++) { const v = Math.max(a[i], b[i]); nuevo[i] = Math.max(0, v - antes[i]); r.total[c * n + i] = v; }
    r.nuevo.set(nuevo, c * n);
    const t = rejilla(c), ancho = rejilla(c + 1) - t, { sube: grave, alto, en: cima } = subidaGrave(curva, t - 0.35 * ancho, t + 0.6 * ancho), k0 = Math.round((cima + 0.11) / CADA_GRAVE);
    let queda = Infinity;
    for (let d = 0; d < 0.09 / CADA_GRAVE; d++) queda = Math.min(queda, curva[k0 + d] ?? 0);
    // Un bajo sigue sonando; un bombo se apaga. Si están los dos, los graves no se apagan del todo, y cuenta que suban de golpe.
    r.bombo[c] = grave * Math.max(0.25, Math.min(1, (0.8 - queda / (alto || 1)) / 0.35)) * Math.min(1, grave / (alto * 0.5 || 1)) ** 2;
    cimas[c] = cima;
    const medio = fuerza(nuevo, 1100, 5000), agudo = fuerza(nuevo, 5000, 11000);
    r.fuerza.bombo[c] = grave; r.fuerza.caja[c] = Math.hypot(medio, agudo); r.fuerza.charles[c] = agudo;
    // Una caja es casi todo ruido, y no solo muy agudo, como el charles.
    const entre01 = (v: number) => Math.max(0, Math.min(1, v));
    r.caja[c] = Math.min(medio, agudo * 1.6 + medio * 0.25) * entre01(repartido(nuevo, 1100, 7000) / 0.6) ** 2 * entre01((3 - agudo / (medio || 1)) / 0.9);
    r.charles[c] = agudo * Math.min(1, repartido(nuevo, 5500, 10500) / 0.6);
    if (c % 60 === 0) await pausa(c / casillas);
  }
  // Una misma subida puede caber en dos casillas: es un solo golpe, y es de la primera.
  for (let c = 1; c < casillas; c++) if (r.bombo[c] && r.bombo[c - 1] && cimas[c] - cimas[c - 1] < 0.09) {
    const de = r.bombo[c - 1] > r.bombo[c] * 0.6 ? c - 1 : c, otra = de === c ? c - 1 : c;
    r.bombo[de] = Math.max(r.bombo[c], r.bombo[c - 1]); r.fuerza.bombo[de] = Math.max(r.fuerza.bombo[c], r.fuerza.bombo[c - 1]); r.bombo[otra] = 0;
  }
  return r;
}

/** Se queda con lo que de verdad son golpes: lo que se acerca a los más fuertes de su clase, si esos ya son algo. */
function elegirGolpes(g: Golpes, ataque: Float32Array): GolpeOido[] {
  const r: GolpeOido[] = [], casillas = ataque.length, tope = { bombo: percentil(g.bombo, 0.97), caja: percentil(g.caja, 0.97), charles: percentil(g.charles, 0.9) };
  const hay = { bombo: tope.bombo > 0.065, caja: tope.caja > 0.012, charles: tope.charles > 0.0025 }, es = (que: (typeof BATERIA)[number], c: number, cuanto: number) => hay[que] && (que === "bombo" || ataque[c] > 0.06) && g[que][c] > tope[que] * cuanto;
  const cajas = Array.from({ length: casillas }, (_, c) => es("caja", c, 0.45)), entran = ataque.reduce((n, v) => n + (v > 0.06 ? 1 : 0), 0);
  // El martillo de un piano también hace ruido. Pero una caja en casi todo lo que suena no es una caja.
  const sobran = cajas.filter(Boolean).length > entran * 0.5, caja = sobran ? cajas.map(() => false) : cajas, posibles = caja.map((si, c) => !si && es("charles", c, 0.3));
  const charles = !hay.bombo && !caja.some(Boolean) && posibles.filter(Boolean).length > entran * 0.7 ? caja.map(() => false) : posibles;
  for (let c = 0; c < casillas; c++) {
    if (es("bombo", c, 0.4)) r.push({ muestra: "bombo", desde: c, fuerte: true });
    if (caja[c]) r.push({ muestra: "caja", desde: c, fuerte: true });
    // Debajo de una caja, el charles no se oye. Si está en el pulso de antes y en el de después, ahí también.
    if (charles[c] || (caja[c] && charles[c - PARTES] && charles[c + PARTES])) r.push({ muestra: "charles", desde: c, fuerte: true });
  }
  // Es suave lo que suena bastante menos de lo normal en los de su clase.
  for (const muestra of BATERIA) { const suyos = r.filter((x) => x.muestra === muestra), normal = percentil(suyos.map((x) => g.fuerza[muestra][x.desde]), 0.6); for (const x of suyos) x.fuerte = g.fuerza[muestra][x.desde] > normal * 0.6 || (muestra === "charles" && caja[x.desde]); }
  return r;
}

// ── Las notas ──────────────────────────────────────

const N_LARGA = 4096, GRAVE = 28, AGUDO = 91, TONOS = AGUDO - GRAVE + 1, TIMBRES = 3, HASTA_HZ = 5000;
export const hzDe = (tono: number): number => 440 * 2 ** ((tono - 69) / 12);

/** Las casillas del espectro largo se juntan por encima de 700 Hz, donde un semitono ya ocupa muchas. */
const GRUPOS = (() => {
  const r: [number, number][] = [], por = HZ / N_LARGA;
  let k = Math.floor(35 / por);
  while (k * por < HASTA_HZ) { const ancho = Math.max(1, Math.round((k * por * 0.0145) / por)); r.push([k, k + ancho]); k += ancho; }
  return r;
})();
const CUANTOS = GRUPOS.at(-1)![1] + 1;

/** Cómo se ve una nota: su frecuencia y sus armónicos, cada uno con el ancho que le da la ventana. */
function dibujoDeNotas(afinacion: number): Float64Array {
  const G = GRUPOS.length, w = new Float64Array(G * TONOS * TIMBRES), por = HZ / N_LARGA;
  const lobulo = (d: number) => { const x = Math.abs(d); return x >= 2 ? 0 : x < 1e-6 ? 1 : Math.abs(x - 1) < 1e-6 ? 0.5 : Math.abs(Math.sin(Math.PI * x) / (Math.PI * x * (1 - x * x))); };
  for (let n = 0; n < TONOS; n++) for (let q = 0; q < TIMBRES; q++) {
    const j = n * TIMBRES + q, f0 = hzDe(GRAVE + n + afinacion), cae = [0.08, 0.5, 0.82][q];
    let s = 0;
    for (let g = 0; g < G; g++) {
      let v = 0;
      for (let k = GRUPOS[g][0]; k < GRUPOS[g][1]; k++) { let u = 0; for (let a = Math.max(1, Math.floor((k - 2) * por / f0)); a <= 12 && a * f0 <= (k + 2) * por + f0; a++) u += cae ** (a - 1) * lobulo(k - (a * f0) / por); v += u * u; }
      w[g * TONOS * TIMBRES + j] = Math.sqrt(v);
      s += v;
    }
    s = Math.sqrt(s) || 1;
    for (let g = 0; g < G; g++) w[g * TONOS * TIMBRES + j] /= s;
  }
  return w;
}

/** El espectro medio de cada casilla, sin el ruido de fondo, y los picos con los que se mide la afinación. */
/** Con `lado`, lo que hay a los lados del estéreo, se queda solo con lo del centro, que es donde se ponen la voz y el bajo. */
async function espectroDeCasillas(x: Float32Array, casillas: number, segundo: (c: number) => number, pausa: Pausa, lado?: Float32Array): Promise<Tabla> {
  const f = new Fourier(N_LARGA), t = tabla(casillas, CUANTOS), uno = new Float32Array(CUANTOS), otro = new Float32Array(CUANTOS), suma = new Float64Array(CUANTOS + 1);
  for (let c = 0; c < casillas; c++) {
    const a = segundo(c), ancho = segundo(c + 1) - a, veces = Math.max(2, Math.min(5, Math.round(ancho / 0.035)));
    for (let v = 0; v < veces; v++) {
      // Empieza un poco después de la casilla: lo primero que se oye de una nota es el golpe, que no tiene altura.
      const en = Math.round((a + ancho * (0.25 + (0.75 * (v + 0.5)) / veces)) * HZ - N_LARGA / 2);
      f.medir(x, en, uno, 0, CUANTOS);
      if (lado) { f.medir(lado, en, otro, 0, CUANTOS); for (let k = 0; k < CUANTOS; k++) uno[k] = Math.max(0, uno[k] - 1.3 * otro[k]); }
      for (let k = 0; k < CUANTOS; k++) t.datos[c * CUANTOS + k] += uno[k] / veces;
    }
    // El ruido de los platos llena todo por igual; una nota sobresale de lo que tiene cerca.
    const fila = t.datos.subarray(c * CUANTOS, (c + 1) * CUANTOS);
    for (let k = 0; k < CUANTOS; k++) suma[k + 1] = suma[k] + fila[k];
    for (let k = 0; k < CUANTOS; k++) { const l = 14, i = Math.max(0, k - l), j = Math.min(CUANTOS, k + l + 1); uno[k] = Math.max(0, fila[k] - (0.9 * (suma[j] - suma[i])) / (j - i)); }
    fila.set(uno);
    if (c % 40 === 0) await pausa(c / casillas);
  }
  return t;
}

/** Qué parte de lo que suena tiene una altura clara: cerca de 1 si canta, y de 0 si habla, grita o es ruido. */
function claridad(x: Float32Array): number {
  const W = 1024, MAX = 315, MIN = 26, tope = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  let claros = 0, todos = 0;
  const cada = Math.max(882, Math.floor(x.length / 1500));
  for (let t = 0; t + W + MAX < x.length; t += cada) {
    let e = 0;
    for (let i = 0; i < W; i++) e += x[t + i] ** 2;
    if (Math.sqrt(e / W) < tope * 0.05) continue;
    todos++;
    // Una onda que se repite se parece a sí misma un poco más tarde.
    let suma = 0, menos = 1;
    for (let k = 1; k <= MAX; k++) { let q = 0; for (let i = 0; i < W; i += 2) { const d = x[t + i] - x[t + i + k]; q += d * d; } suma += q; if (k >= MIN) menos = Math.min(menos, (q * k) / (suma || 1)); }
    if (menos < 0.3) claros++;
  }
  return todos ? claros / todos : 0;
}

/** Cuánto se aparta la grabación del La de 440, en semitonos: de −0,5 a 0,5. */
function afinacionDe(t: Tabla): number {
  let re = 0, im = 0;
  for (let c = 0; c < t.filas; c++) {
    const f = t.datos.subarray(c * t.columnas, (c + 1) * t.columnas), alto = f.reduce((a, b) => Math.max(a, b), 0);
    for (let k = Math.ceil((200 * N_LARGA) / HZ); k < (2000 * N_LARGA) / HZ; k++) {
      if (f[k] < alto * 0.1 || f[k] < f[k - 1] || f[k] <= f[k + 1]) continue;
      const [a, b, d] = [f[k - 1], f[k], f[k + 1]], hz = ((k + (0.5 * (a - d)) / (a - 2 * b + d || 1)) * HZ) / N_LARGA, m = 69 + 12 * Math.log2(hz / 440), v = 2 * Math.PI * (m - Math.round(m));
      re += b * Math.cos(v); im += b * Math.sin(v);
    }
  }
  return re || im ? Math.atan2(im, re) / (2 * Math.PI) : 0;
}

/** Cuánto suena cada tono en cada casilla: los que, sumados, mejor explican su espectro. */
async function tonosDe(t: Tabla, pausa: Pausa, afinacion = afinacionDe(t)): Promise<Tabla> {
  const w = dibujoDeNotas(afinacion), G = GRUPOS.length, K = TONOS * TIMBRES, sale = tabla(t.filas, TONOS), v = new Float64Array(G), va = new Float64Array(G), h = new Float64Array(K), num = new Float64Array(K);
  // Qué grupos toca cada nota, para no multiplicar por ceros.
  const toca = Array.from({ length: K }, (_, j) => { const r: number[] = []; for (let g = 0; g < G; g++) if (w[g * K + j] > 0.003) r.push(g); return r; });
  const pesos = toca.map((gs, j) => Float64Array.from(gs, (g) => w[g * K + j])), total = pesos.map((p) => p.reduce((a, b) => a + b, 0));
  for (let c = 0; c < t.filas; c++) {
    let hay = 0;
    for (let g = 0; g < G; g++) { let s = 0; for (let k = GRUPOS[g][0]; k < GRUPOS[g][1]; k++) s += t.datos[c * CUANTOS + k] ** 2; v[g] = Math.sqrt(s) ** 0.8; hay += v[g]; }
    if (hay > 1e-4) {
      h.fill(hay / K);
      for (let it = 0; it < 40; it++) {
        va.fill(1e-9);
        for (let j = 0; j < K; j++) { const x = h[j]; if (x > 1e-9) { const gs = toca[j], p = pesos[j]; for (let i = 0; i < gs.length; i++) va[gs[i]] += p[i] * x; } }
        for (let j = 0; j < K; j++) {
          if (h[j] <= 1e-9) { num[j] = 0; continue; }
          const gs = toca[j], p = pesos[j];
          let s = 0;
          for (let i = 0; i < gs.length; i++) s += (p[i] * v[gs[i]]) / va[gs[i]];
          // El castigo a tener muchas notas evita que una se reparta entre sus vecinas y sus octavas.
          h[j] *= s / (total[j] + 0.12);
        }
      }
      for (let n = 0; n < TONOS; n++) { let s = 0; for (let q = 0; q < TIMBRES; q++) s += h[n * TIMBRES + q]; sale.datos[c * TONOS + n] = s; }
    }
    if (c % 20 === 0) await pausa(c / t.filas);
  }
  return sale;
}

/** De todos los tonos, una sola voz: el camino con más fuerza que no salta sin motivo. −1 es silencio. */
function voz(p: Tabla, desde: number, hasta: number, peso: (tono: number) => number, umbral: number, salto: number): Int16Array {
  const E = hasta - desde + 2, T = p.filas, antes = new Int16Array(T * E), r = new Int16Array(T).fill(-1);
  let s = new Float64Array(E), u = new Float64Array(E);
  for (let t = 0; t < T; t++) {
    let mejor = 0;
    for (let e = 1; e < E; e++) if (s[e] > s[mejor]) mejor = e;
    for (let e = 0; e < E; e++) {
      const suena = e ? p.datos[t * TONOS + desde - GRAVE + e - 1] * peso(desde + e - 1) - umbral : 0;
      // Seguir igual es gratis; cambiar cuesta, y más cuanto más lejos.
      let de = e, v = s[e];
      const cuesta = (o: number) => (o && e ? salto * (1 + Math.min(12, Math.abs(o - e)) / 12) : salto * 0.6);
      if (s[mejor] - cuesta(mejor) > v) { de = mejor; v = s[mejor] - cuesta(mejor); }
      for (let o = Math.max(1, e - 7); e && o <= Math.min(E - 1, e + 7); o++) if (s[o] - cuesta(o) > v) { de = o; v = s[o] - cuesta(o); }
      antes[t * E + e] = de;
      u[e] = v + suena;
    }
    [s, u] = [u, s];
  }
  let e = 0;
  for (let i = 1; i < E; i++) if (s[i] > s[e]) e = i;
  for (let t = T - 1; t >= 0; t--) { r[t] = e ? desde + e - 1 : -1; e = antes[t * E + e]; }
  return r;
}

/** Qué parte de lo que suena de esa nota acaba de entrar, de 0 a 1: así se distingue tocarla otra vez de que siga sonando. */
function entrando(g: Golpes, c: number, tono: number): number {
  const n = N_CORTA / 2, f0 = (hzDe(tono) * N_CORTA) / HZ;
  let nuevo = 0, total = 0;
  for (let a = 1; a <= 4; a++) { const k = Math.round(f0 * a); for (let i = k - 1; i <= k + 1 && i < n; i++) { nuevo += g.nuevo[c * n + i] ** 2; total += g.total[c * n + i] ** 2; } }
  return total ? Math.sqrt(nuevo / total) : 0;
}

/** Junta en notas las casillas seguidas de una voz. Si a mitad la fuerza vuelve a subir, es que se ha tocado otra vez. */
function enNotas(v: Int16Array, p: Tabla, ataque: Float32Array, g: Golpes, grave: boolean): NotaOida[] {
  const r: (NotaOida & { alto: number })[] = [], fuerza = (t: number, tono: number) => p.datos[t * TONOS + tono - GRAVE] ?? 0;
  let apagada = -1;
  // La ventana con la que se miran las notas es larga y las oye venir: el principio va donde se oye el golpe.
  if (!grave) for (let t = v.length - 2; t > 0; t--) if (v[t] >= 0 && v[t] !== v[t - 1] && v[t + 1] === v[t] && ataque[t] < 0.25 && ataque[t + 1] > 0.12 && entrando(g, t + 1, v[t]) > entrando(g, t, v[t]) + 0.25) v[t] = v[t - 1];
  for (let t = 0; t < v.length; t++) {
    if (v[t] < 0) continue;
    const u = r.at(-1), sigue = u && t > 0 && v[t - 1] === v[t] && (u.desde + u.dura === t || apagada === t - 1), a = fuerza(t, v[t]), b = t ? fuerza(t - 1, v[t]) : 0;
    // En los graves, un bombo encima parecería una nota nueva: ahí solo vale que suba de verdad.
    const otra = grave ? ataque[t] > 0.25 && a > b * 1.5 : ataque[t] > 0.12 && a > b * 0.75 && entrando(g, t, v[t]) > 0.45;
    if (!sigue || (otra && u.dura > 1)) { r.push({ tono: v[t], desde: t, dura: 1, fuerza: 1, alto: a }); continue; }
    // Lo que queda de una nota que se apaga no es otra nota.
    if (apagada === t - 1 || a < u.alto * 0.2) { apagada = t; continue; }
    u.dura++;
    u.alto = Math.max(u.alto, a);
  }
  const medio = percentil(r.map((n) => n.alto), 0.6) || 1;
  return r.map(({ alto, ...n }) => ({ ...n, fuerza: Math.max(0.4, Math.min(1.3, Math.round((alto / medio) ** 0.8 * 5) / 5)) }));
}

// ── Lo que se repite ───────────────────────────────

/**
 * La música se repite, y los fallos no: cada compás se cambia por la media de los que se le parecen.
 * `datos` tiene `ancho` valores por casilla, y los compases empiezan en `desde`.
 */
function promediar(datos: Float32Array, ancho: number, casillas: number, desde: number, largo: number, minimo: number): void {
  const compases = Math.floor((casillas - desde) / largo), T = largo * ancho, trozo = (i: number) => datos.subarray((desde + i * largo) * ancho, (desde + (i + 1) * largo) * ancho);
  if (compases < 3) return;
  // Se comparan un poco difuminados: una nota que entra una casilla antes sigue siendo la misma idea.
  const normales = Array.from({ length: compases }, (_, i) => {
    const t = trozo(i), r = new Float32Array(T);
    for (let c = 0; c < largo; c++) for (let k = 0; k < ancho; k++) r[c * ancho + k] = t[c * ancho + k] + 0.4 * ((c ? t[(c - 1) * ancho + k] : 0) + (c < largo - 1 ? t[(c + 1) * ancho + k] : 0));
    let m = 0;
    for (const v of r) m += v;
    m /= T;
    let n = 0;
    for (let j = 0; j < T; j++) { r[j] -= m; n += r[j] * r[j]; }
    n = Math.sqrt(n) || 1;
    for (let j = 0; j < T; j++) r[j] /= n;
    return r;
  });
  const nuevo = new Float32Array(compases * T);
  for (let i = 0; i < compases; i++) {
    let total = 0;
    for (let j = 0; j < compases; j++) {
      let p = 0;
      if (j === i) p = 1; else for (let k = 0; k < T; k++) p += normales[i][k] * normales[j][k];
      if (p < minimo) continue;
      const peso = ((p - minimo) / (1 - minimo)) ** 1.5 + (i === j ? 0.15 : 0.02), t = trozo(j);
      for (let k = 0; k < T; k++) nuevo[i * T + k] += t[k] * peso;
      total += peso;
    }
    for (let k = 0; k < T; k++) nuevo[i * T + k] /= total;
  }
  datos.set(nuevo, desde * ancho);
}

// ── La tonalidad ───────────────────────────────────

/** Cuánto pesa cada grado en una canción mayor o menor (Krumhansl y Kessler). */
const PERFILES = [[6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]];
const ESCALAS = [[0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]];
/** De cada una de las doce notas, si es de la escala de la canción. El séptimo grado menor puede ir subido, que es muy común. */
interface Escala { dentro: boolean[]; raiz: number; menor: boolean }
function escalaDe(p: Tabla): Escala {
  const croma = new Float64Array(12);
  for (let c = 0; c < p.filas; c++) for (let n = 0; n < TONOS; n++) croma[(GRAVE + n) % 12] += Math.min(1, p.datos[c * TONOS + n]);
  const media = croma.reduce((a, b) => a + b, 0) / 12;
  let mejor = -Infinity, raiz = 0, modo = 0;
  for (let r = 0; r < 12; r++) for (const [m, perfil] of PERFILES.entries()) {
    const q = perfil.reduce((a, b) => a + b, 0) / 12;
    let s = 0, n = 0;
    for (let k = 0; k < 12; k++) { s += (croma[(r + k) % 12] - media) * (perfil[k] - q); n += (perfil[k] - q) ** 2; }
    if (s / Math.sqrt(n) > mejor) { mejor = s / Math.sqrt(n); raiz = r; modo = m; }
  }
  const dentro = new Array<boolean>(12).fill(false);
  for (const k of ESCALAS[modo]) dentro[(raiz + k) % 12] = true;
  return { dentro, raiz, menor: modo === 1 };
}

/** Los dos acordes de siempre, mayor y menor. */
const FORMAS = [[0, 4, 7], [0, 3, 7]];

// ── La nota que manda en los graves ────────────────

const N_GRAVE = 8192;
/** En cada medio compás, cuánto suena cada una de las doce notas entre 55 y 180 Hz. La ventana es larga: aquí importa la altura, no el momento. */
function raicesDe(x: Float32Array, tramos: number, desde: (tramo: number) => number, afinacion: number): Tabla {
  const f = new Fourier(N_GRAVE), t = tabla(tramos, 12), K = Math.ceil((200 * N_GRAVE) / HZ), uno = new Float32Array(K);
  for (let i = 0; i < tramos; i++) {
    const a = desde(i), z = desde(i + 1);
    for (let v = 0; v < 3; v++) {
      f.medir(x, Math.round((a + ((z - a) * (v + 0.7)) / 3) * HZ - N_GRAVE / 2), uno, 0, K);
      for (let k = Math.ceil((54 * N_GRAVE) / HZ); k < (180 * N_GRAVE) / HZ; k++) {
        if (uno[k] < uno[k - 1] || uno[k] <= uno[k + 1]) continue;
        const [p, q, r] = [uno[k - 1], uno[k], uno[k + 1]], hz = ((k + (0.5 * (p - r)) / (p - 2 * q + r || 1)) * HZ) / N_GRAVE, m = 69 + 12 * Math.log2(hz / 440) - afinacion;
        if (Math.abs(m - Math.round(m)) < 0.4) t.datos[i * 12 + (((Math.round(m) % 12) + 12) % 12)] += q;
      }
    }
    const fila = t.datos.subarray(i * 12, (i + 1) * 12), n = Math.hypot(...fila);
    // Casi en silencio no manda nadie.
    if (n > 0.004) for (let k = 0; k < 12; k++) fila[k] /= n; else fila.fill(0);
  }
  return t;
}

// ── Los acordes ────────────────────────────────────

/** Cada medio compás, el acorde mayor o menor que mejor encaja, si hay notas a la vez que lo formen. */
function acordesDe(p: Tabla, casillas: number, largo: number, bajo: Int16Array, melodia: Int16Array, escala: Escala, raices: (tramo: number) => Float32Array | undefined, lados: boolean): NotaOida[] {
  const tramos = Math.floor(casillas / largo), notas: number[][] = [], fuerza: number[] = [];
  let hay = 0;
  for (let i = 0; i < tramos; i++) {
    const croma = new Float64Array(12);
    let juntas = 0;
    for (let c = i * largo; c < (i + 1) * largo; c++) {
      const fila = p.datos.subarray(c * TONOS, (c + 1) * TONOS), alto = fila.reduce((a, b) => Math.max(a, b), 0);
      let otras = 0;
      for (let n = 0; n < TONOS; n++) {
        const tono = GRAVE + n, v = fila[n];
        if (v < alto * 0.12 || tono > 84) continue;
        croma[tono % 12] += v * (tono === melodia[c] ? 0.3 : tono < 48 ? 0.6 : 1);
        if (tono >= 47 && tono !== melodia[c] && tono !== bajo[c] && (tono - bajo[c]) % 12) otras++;
      }
      if (otras >= 2) juntas++;
    }
    const raices_ = raices(i), manda = raices_ ? raices_.indexOf(Math.max(...raices_)) : -1, clara = manda >= 0 && raices_![manda] > 0.6;
    if (juntas < largo * 0.35 && !(lados && clara)) { notas.push([]); fuerza.push(0); continue; }
    hay++;
    const norma = Math.hypot(...croma) || 1;
    let mejor = -1, cual: number[] = [];
    for (let raiz = 0; raiz < 12; raiz++) for (const forma of FORMAS) {
      // Los de fuera de la escala son raros, menos el quinto mayor de una canción menor.
      const fuera = forma.filter((x) => !escala.dentro[(raiz + x) % 12]).length, quinto = escala.menor && forma[1] === 4 && (raiz - escala.raiz + 12) % 12 === 7;
      const v = (forma.reduce((s, x, k) => s + croma[(raiz + x) % 12] * (k ? 1 : 1.15), 0) / norma) * (fuera ? (quinto ? 0.95 : 0.85) : 1) + (clara && raiz === manda ? (lados ? 0.4 : 0.22) : 0);
      if (v > mejor) { mejor = v; cual = forma.map((x) => (raiz + x) % 12); }
    }
    // Sin estar seguro no se apunta: un acorde equivocado se oye mucho.
    notas.push(mejor > 1.25 ? cual : []);
    fuerza.push(mejor);
  }
  if (hay < tramos * 0.15) return [];
  const r: NotaOida[] = [];
  let centro = 60;
  for (let i = 0; i < tramos; i++) {
    let j = i + 1;
    while (j < tramos && j % 2 && String(notas[j]) === String(notas[i])) j++;
    if (notas[i].length) {
      // Cada nota, en la octava que menos se mueve: así suena a acordes seguidos y no a saltos.
      const suyas = notas[i].map((x) => x + 12 * Math.round((centro - x) / 12)).sort((a, b) => a - b);
      centro = Math.max(56, Math.min(64, suyas.reduce((a, b) => a + b, 0) / suyas.length));
      for (const tono of suyas) r.push({ tono, desde: i * largo, dura: (j - i) * largo, fuerza: 1 });
    }
    i = j - 1;
  }
  return r;
}

// ── Todo junto ─────────────────────────────────────

/**
 * `x` es la grabación en un solo canal, a `HZ` muestras por segundo, y `lado`, si era estéreo, la diferencia entre los dos.
 * Nada si no hay música que apuntar.
 */
export async function escuchar(x: Float32Array, pausa: Pausa = () => {}, lado?: Float32Array, partes?: Partes): Promise<Oida | undefined> {
  x = x.subarray(0, HZ * MAX_SEGUNDOS);
  const pico = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (pico < 1e-3 || x.length < HZ * 2) return undefined;
  if (Math.abs(pico - 1) > 0.05) { x = x.map((v) => v / pico); lado = lado?.map((v) => v / pico); if (partes) partes = { bateria: partes.bateria.map((v) => v / pico), bajo: partes.bajo.map((v) => v / pico), otros: partes.otros.map((v) => v / pico), voz: partes.voz.map((v) => v / pico) }; }
  // Casi mono: no hay nada a los lados que quitar.
  const energia = (y: Float32Array) => { let e = 0; for (let k = 0; k < y.length; k += 7) e += y[k] * y[k]; return e; };
  if (lado && energia(lado) < energia(x) * 0.002) lado = undefined;
  // Una parte casi vacía es que ese instrumento no está.
  const esta = (y?: Float32Array) => !!y && energia(y) > energia(x) * 0.004;
  const tramo = (a: number, b: number): Pausa => (c) => pausa(a + (b - a) * c);

  const v = await enBandas(x, tramo(0, 0.1)), o = entradas(v), { periodo, fase } = pulsosDe(o);
  await pausa(0.12);
  // Se cuenta desde el primer pulso que hay en la grabación; luego se verá cuál empieza compás.
  let primero = fase % periodo;
  const cuantos = () => Math.floor((v.filas - primero) / periodo) * PARTES, cuadro = (c: number) => primero + (c * periodo) / PARTES, segundo = (c: number) => cuadro(c) / CUADROS - RETRASO;
  if (cuantos() < 4 * PARTES) return undefined;
  const maxO = percentil(o, 0.99) || 1, atender = (casillas: number) => {
    // Quien toca no cae justo en la rejilla: se mira en lo más fuerte que haya cerca.
    const ataque = new Float32Array(casillas), justo = new Float32Array(casillas);
    for (let c = 0; c < casillas; c++) { const i = Math.round(cuadro(c)); let k = i; for (let d = -3; d <= 3; d++) if ((o[i + d] ?? 0) > (o[k] ?? 0)) k = i + d; ataque[c] = (o[k] ?? 0) / maxO; justo[c] = (ataque[c] > 0.06 ? k : cuadro(c)) / CUADROS - RETRASO; }
    return { ataque, justo };
  };
  let casillas = cuantos(), { ataque, justo } = atender(casillas), oidos = await golpesDe(x, casillas, (c) => justo[c], segundo, tramo(0.12, 0.2));
  // En mucha música, lo que más suena no cae en el pulso. Si algún estilo encaja mucho mejor corrido unas casillas, el pulso es ese.
  const encaja = encajes(oidos, casillas, 4), porParte = Array.from({ length: PARTES }, (_, q) => Math.max(...encaja.filter((_, d) => d % PARTES === q))), q = porParte.indexOf(Math.max(...porParte));
  if (porParte[q] > porParte[0] + 0.12) {
    primero = (primero + (q * periodo) / PARTES) % periodo;
    casillas = cuantos();
    ({ ataque, justo } = atender(casillas));
    oidos = await golpesDe(x, casillas, (c) => justo[c], segundo, tramo(0.2, 0.28));
  }

  // El bombo se sigue buscando en la mezcla, que lo conserva entero; la caja y el charles, sin la voz encima.
  if (partes && esta(partes.bateria)) { const solos = await golpesDe(partes.bateria, casillas, (c) => justo[c], segundo, tramo(0.24, 0.28)); for (const m of ["caja", "charles"] as const) { oidos[m] = solos[m]; oidos.fuerza[m] = solos.fuerza[m]; } }
  const espectro = await espectroDeCasillas(x, casillas, segundo, tramo(0.28, 0.36)), afinacion = afinacionDe(espectro), p = await tonosDe(espectro, tramo(0.36, 0.55), afinacion);
  const tonos = async (y: Float32Array, a: number, b: number) => tonosDe(await espectroDeCasillas(y, casillas, segundo, tramo(a, (a + b) / 2)), tramo((a + b) / 2, b), afinacion);
  const soloBajo = partes && esta(partes.bajo) ? await tonos(partes.bajo, 0.55, 0.62) : undefined;
  // La melodía es de la voz si canta. Si habla o no hay, puede llevarla algún instrumento.
  const voz_ = partes && esta(partes.voz) ? await tonos(partes.voz, 0.62, 0.72) : undefined, canta = !!voz_ && claridad(partes!.voz) > 0.35, resto = partes && esta(partes.otros) ? await tonos(partes.otros, 0.72, 0.84) : undefined;
  const fuente = canta ? partes!.voz : resto ? partes!.otros : undefined, suyos = fuente ? await golpesDe(fuente, casillas, (c) => justo[c], segundo, tramo(0.84, 0.88)) : oidos;
  const centro = partes && (canta || resto) ? { ...(canta ? voz_! : resto!), datos: (canta ? voz_! : resto!).datos.slice() } : lado ? await tonosDe(await espectroDeCasillas(x, casillas, segundo, tramo(0.55, 0.62), lado), tramo(0.62, 0.78), afinacion) : { ...p, datos: p.datos.slice() };
  // A los lados están los acordes, sin el bajo ni la voz, cuyos armónicos los confunden: el quinto del bajo hace mayor cualquier acorde.
  const lados = resto ? resto : lado ? await tonosDe(await espectroDeCasillas(lado, casillas, segundo, tramo(0.78, 0.84)), tramo(0.84, 0.98), afinacion) : undefined;
  // La fuerza se mide respecto a lo normal en esta grabación.
  for (const t of new Set([p, centro, lados, soloBajo].filter((t) => !!t))) { const alto = percentil(t.datos.filter((_, i) => i % 3 === 0), 0.985) || 1; for (let i = 0; i < t.datos.length; i++) t.datos[i] /= alto; }
  const pesoBajo = (t: number) => (t < 48 ? 1 : 0.7);

  const { compas, desplazado } = compasDe(elegirGolpes(oidos, ataque), enNotas(voz(p, GRAVE, 52, pesoBajo, 0.3, 0.5), p, ataque, oidos, true), p, casillas / PARTES, Math.round(Math.max(0, ataque.findIndex((v) => v > 0.3)) / PARTES), oidos);
  const quita = desplazado * PARTES, largo = compas * PARTES;

  // Sabiendo dónde empieza cada compás, se junta lo que se repite: el patrón queda y los fallos se van.
  {
    const clases = BATERIA.length, juntos = new Float32Array(casillas * clases), topes = BATERIA.map((m) => percentil(oidos[m], 0.97) || 1);
    for (let c = 0; c < casillas; c++) for (const [k, m] of BATERIA.entries()) juntos[c * clases + k] = Math.min(1.2, oidos[m][c] / topes[k]);
    promediar(juntos, clases, casillas, quita, largo, 0.35);
    // Si la canción sigue claramente un estilo, lo dudoso se decide a su favor.
    const cual: (typeof ESTILOS)[number][] = [], cuanto = encajes(oidos, casillas, compas, cual)[quita % largo], e = cual[quita % largo];
    if (e && cuanto > 0.35) for (let c = 0; c < casillas; c++) { const d = (c - quita + largo) % largo; if (e.bombo.includes(d) && juntos[c * clases] > 0.15) juntos[c * clases] += 0.3 * cuanto; if (e.caja.includes(d) && juntos[c * clases + 1] > 0.15) juntos[c * clases + 1] += 0.3 * cuanto; }
    for (let c = 0; c < casillas; c++) for (const [k, m] of BATERIA.entries()) oidos[m][c] = juntos[c * clases + k] * topes[k];
    promediar(ataque, 1, casillas, quita, largo, 0.35);
  }
  const graves = 53 - GRAVE, abajo = tabla(casillas, graves);
  for (let c = 0; c < casillas; c++) for (let n = 0; n < graves; n++) abajo.datos[c * graves + n] = soloBajo ? soloBajo.datos[c * TONOS + n] : Math.max(p.datos[c * TONOS + n], centro.datos[c * TONOS + n]);
  promediar(abajo.datos, graves, casillas, quita, largo, 0.55);
  promediar(p.datos, TONOS, casillas, quita, largo, 0.6);
  if (lados) promediar(lados.datos, TONOS, casillas, quita, largo, 0.45);
  // Un arpegio se repite cada compás; una voz, solo en los estribillos.
  promediar(centro.datos, TONOS, casillas, quita, largo, resto && !canta ? 0.5 : 0.75);
  for (let c = 0; c < casillas; c++) for (let n = 0; n < graves; n++) p.datos[c * TONOS + n] = abajo.datos[c * graves + n];
  // La nota que manda en cada medio compás, contando también con las veces que se repite.
  const medioCompas = compas % 2 ? largo : largo / 2, porCompas = largo / medioCompas, tramos = Math.ceil((casillas - quita) / medioCompas), raices = raicesDe(partes && soloBajo ? partes.bajo : x, tramos, (i) => segundo(quita + i * medioCompas), afinacion);
  promediar(raices.datos, 12, tramos, 0, porCompas, 0.5);
  // Los graves dicen la raíz, y los lados, el acorde. Por separado dudan; juntos, casi nunca.
  if (lados) {
    const suya = escalaDe(lados);
    for (let i = 0; i < tramos; i++) {
      const r = raices.datos.subarray(i * 12, (i + 1) * 12), croma = new Float64Array(12);
      for (let c = quita + i * medioCompas; c < Math.min(casillas, quita + (i + 1) * medioCompas); c++) for (let n = 47 - GRAVE; n < 84 - GRAVE; n++) croma[(GRAVE + n) % 12] += lados.datos[c * TONOS + n];
      const norma = Math.hypot(...croma);
      if (!norma || !Math.max(...r)) continue;
      let mejor = 0, raiz = -1;
      for (let k = 0; k < 12; k++) for (const forma of FORMAS) { const v = forma.reduce((s, x) => s + croma[(k + x) % 12], 0) / norma + 0.9 * r[k] - 0.12 * forma.filter((x) => !suya.dentro[(k + x) % 12]).length; if (v > mejor) { mejor = v; raiz = k; } }
      if (r[raiz] < 0.3 || mejor < 1.35) continue;
      for (let k = 0; k < 12; k++) r[k] *= k === raiz ? 0 : 0.5;
      r[raiz] = 0.92;
    }
  }
  const raizEn = (c: number) => { const i = Math.floor((c - quita) / medioCompas); return i < 0 || i >= tramos ? undefined : raices.datos.subarray(i * 12, (i + 1) * 12); };
  for (let c = 0; c < casillas; c++) {
    const r = raizEn(c), manda = r ? Math.max(...r) : 0;
    // Tras un bombo, lo más grave es suyo, no del bajo.
    const conBombo = !soloBajo && [0, 1, 2].some((d) => c >= d && oidos.bombo[c - d] > percentil(oidos.bombo, 0.97) * 0.4);
    for (let n = 0; n < graves; n++) { let q = 1; if (manda > 0.6) q = 0.45 + 0.9 * r![(GRAVE + n) % 12]; if (conBombo && GRAVE + n < 33) q *= 0.35; p.datos[c * TONOS + n] *= q; }
  }
  // El bajo cambia de nota con cada acorde, pero su ritmo se repite: donde no se oye bien, se completa con el de los compases parecidos.
  const suRitmo = new Float32Array(casillas), suTono = new Int16Array(casillas).fill(-1);
  if (!soloBajo) for (let i = 0; i < tramos; i++) {
    const r = raices.datos.subarray(i * 12, (i + 1) * 12), manda = r.indexOf(Math.max(...r));
    if (r[manda] < 0.65) continue;
    const de = quita + i * medioCompas, a = Math.min(casillas, de + medioCompas), octavas = [33, 45].map((o) => o + ((manda - 9 + 12) % 12)).filter((t) => t <= 52);
    const cuanto = octavas.map((t) => { let e = 0; for (let c = de; c < a; c++) e += p.datos[c * TONOS + t - GRAVE]; return e; }), tono = octavas[cuanto.indexOf(Math.max(...cuanto))];
    for (let c = de; c < a; c++) { suTono[c] = tono; suRitmo[c] = p.datos[c * TONOS + tono - GRAVE]; }
  }
  promediar(suRitmo, 1, casillas, quita, largo, 0.25);
  for (let c = 0; c < casillas; c++) if (suTono[c] >= 0) { const k = c * TONOS + suTono[c] - GRAVE; p.datos[k] = Math.max(p.datos[k], suRitmo[c]); }
  const escala = escalaDe(lados ?? p), enEscala = (t: Tabla, cuanto: number) => { for (let c = 0; c < casillas; c++) for (let n = 0; n < TONOS; n++) if (!escala.dentro[(GRAVE + n) % 12]) t.datos[c * TONOS + n] *= cuanto; };
  enEscala(centro, 0.7);

  const golpes = elegirGolpes(oidos, ataque), vBajo = voz(p, GRAVE, 52, (t) => pesoBajo(t) * (escala.dentro[t % 12] ? 1 : 0.7), 0.3, 0.5);
  // La melodía es lo que se mueve: una nota recién tocada cuenta más que un fondo que ya estaba.
  const vivo = tabla(casillas, TONOS);
  for (let c = 0; c < casillas; c++) for (let n = 0; n < TONOS; n++) {
    const i = c * TONOS + n, entra = Math.max(0, centro.datos[i] - (c ? centro.datos[i - TONOS] : 0));
    vivo.datos[i] = centro.datos[i] * 0.7 + Math.max(entra, c ? 0.6 * (vivo.datos[i - TONOS] - 0.7 * centro.datos[i - TONOS]) : 0) * 0.9;
  }
  // Los armónicos del bajo suenan como notas más agudas.
  for (let c = 0; c < casillas; c++) if (vBajo[c] >= 0) for (const a of [12, 19, 24, 28, 31]) { const n = vBajo[c] + a - GRAVE; if (n < TONOS) vivo.datos[c * TONOS + n] *= 0.6; }
  const vMelodia = voz(vivo, 52, AGUDO, (t) => 0.62 + 0.88 * Math.min(1, (t - 52) / 25), 0.32, 0.45);
  // Un toque muy grave que no es de la nota que manda es la cola de un bombo.
  const bajo = enNotas(vBajo, p, ataque, oidos, true).filter((n) => { const r = raizEn(n.desde); return !(r && Math.max(...r) > 0.6 && r[n.tono % 12] < 0.3 && (n.dura <= 2 || n.tono < 33)); }), sueltas = enNotas(vMelodia, centro, ataque, suyos, false);

  // Lo que va antes del primer compás entero se guarda en uno propio, con silencio delante.
  const antes = quita ? largo - quita : 0, mover = <T extends { desde: number }>(xs: T[]) => xs.map((n) => ({ ...n, desde: n.desde + antes }));
  const compases = Math.ceil((casillas + antes) / largo);
  const medio = compas % 2 ? largo : largo / 2, corrida = tabla(casillas + antes, TONOS);
  corrida.datos.set((lados ?? p).datos, antes * TONOS);
  const correr = (q: Int16Array) => { const r = new Int16Array(q.length + antes).fill(-1); r.set(q, antes); return r; };
  const acordes = acordesDe(corrida, casillas + antes, medio, correr(vBajo), correr(vMelodia), escala, (i) => raizEn(i * medio - antes + 1), !!lados);
  // Una nota larga y no muy aguda que está en el acorde es parte del fondo, no de la melodía.
  const enAcorde = (n: NotaOida) => acordes.some((a) => (a.tono - n.tono) % 12 === 0 && a.desde < n.desde + n.dura && a.desde + a.dura > n.desde);
  const deCompas = (n: NotaOida) => Math.floor(n.desde / largo), grave = Map.groupBy(mover(sueltas), deCompas);
  // Y un compás en el que solo hay notas del acorde y a su altura, también.
  const soloFondo = new Set([...grave].filter(([, ns]) => ns.every((n) => n.tono <= 65 && enAcorde(n))).map(([c]) => c));
  const quizas = mover(sueltas).filter((n) => !soloFondo.has(deCompas(n)) && !(n.dura >= largo * 0.6 && n.tono <= 67 && enAcorde(n)));
  // Si lo que se ha seguido es una parte pequeña de lo que suena y aparece a ratos, no es una melodía: es ruido que parece notas.
  const proporciones: number[] = [];
  for (const n of quizas) for (let c = Math.max(0, n.desde - antes); c < Math.min(casillas, n.desde - antes + n.dura); c++) { let todo = 0; for (let k = 52 - GRAVE; k < TONOS; k++) todo += centro.datos[c * TONOS + k]; proporciones.push(centro.datos[c * TONOS + n.tono - GRAVE] / (todo || 1)); }
  const sinMelodia = quizas.length > 0 && proporciones.length < casillas * 0.35 && percentil(proporciones, 0.5) < 0.16, melodia = sinMelodia ? [] : quizas;
  await pausa(1);
  return {
    tempo: Math.round(((CUADROS * 60) / periodo) * 100) / 100, pulsos: compas, compases, inicio: segundo(-antes),
    golpes: mover(golpes), bajo: mover(bajo), melodia, acordes, timbre: timbreDe(sueltas, centro, x, segundo), sinMelodia,
  };
}

/** De cuántos pulsos es el compás y en cuál empieza. Al principio de un compás suele haber bombo, y cambiar el bajo y la armonía. */
function compasDe(golpes: GolpeOido[], bajo: NotaOida[], p: Tabla, pulsos: number, empieza: number, oidos: Golpes): { compas: number; desplazado: number } {
  const peso = new Float64Array(pulsos);
  for (const g of golpes) if (g.desde % PARTES === 0 && g.desde / PARTES < pulsos) peso[g.desde / PARTES] += g.muestra === "bombo" ? 1 : g.muestra === "caja" ? -0.7 : 0;
  for (const n of bajo) if (n.desde % PARTES === 0) peso[n.desde / PARTES] += Math.min(1, n.dura / 8);
  const croma = (i: number) => { const r = new Float64Array(12); for (let c = i * PARTES; c < (i + 1) * PARTES && c < p.filas; c++) for (let n = 0; n < TONOS; n++) r[(GRAVE + n) % 12] += p.datos[c * TONOS + n]; const s = Math.hypot(...r) || 1; return r.map((v) => v / s); };
  let previo = croma(0);
  const cambia = new Float64Array(pulsos);
  for (let i = 1; i < pulsos; i++) { const c = croma(i); cambia[i] = 1 - c.reduce((s, v, k) => s + v * previo[k], 0); previo = c; }
  const normal = cambia.reduce((a, b) => a + b, 0) / pulsos || 1;
  for (let i = 0; i < pulsos; i++) peso[i] += Math.min(2, cambia[i] / normal) * 0.6;
  const media = peso.reduce((a, b) => a + b, 0) / pulsos;
  const estilo = new Map([4, 3].map((m) => [m, encajes(oidos, pulsos * PARTES, m)]));
  let mejor = -Infinity, compas = 4, desplazado = 0;
  for (const m of [4, 3]) for (let d = 0; d < m; d++) {
    let s = 0, n = 0;
    for (let i = d; i < pulsos; i += m) { s += peso[i] - media; n++; }
    // Casi todo va de cuatro en cuatro: el tres tiene que notarse más.
    // Y una canción suele empezar en el primer tiempo.
    const v = (s / Math.max(1, n)) * (m === 3 ? 0.8 : 1) + (empieza % m === d ? 0.45 : 0) + 0.5 * estilo.get(m)![d * PARTES];
    if (v > mejor) { mejor = v; [compas, desplazado] = [m, d]; }
  }
  return { compas, desplazado };
}

function timbreDe(notas: NotaOida[], p: Tabla, x: Float32Array, segundo: (c: number) => number): Oida["timbre"] {
  const largas = notas.filter((n) => n.dura >= 4), cae = largas.map((n) => { const f = (c: number) => p.datos[(n.desde + c) * TONOS + n.tono - GRAVE]; return f(n.dura - 1) / (Math.max(f(0), f(1)) || 1); });
  const f = new Fourier(N_LARGA), uno = new Float32Array(CUANTOS);
  let bajo = 0, alto = 0;
  for (const n of notas.filter((_, i) => i % Math.ceil(notas.length / 60 || 1) === 0)) {
    f.medir(x, Math.round(segundo(n.desde + 0.5) * HZ), uno, 0, CUANTOS);
    const en = (a: number) => { const k = Math.round((hzDe(n.tono) * a * N_LARGA) / HZ); return k + 1 < CUANTOS ? Math.max(uno[k - 1], uno[k], uno[k + 1]) : 0; };
    bajo += en(1); alto += en(3) + en(4) + en(5);
  }
  return { seApaga: percentil(cae, 0.5) < 0.55, brillo: bajo ? alto / bajo : 0 };
}
