import { PARTES, type NotaOida, type Oida } from "../../web/oido.ts";
import { funcionDibujada, type FilaDeRitmo, type NotaPuesta } from "./bloques.ts";
import { cambiarCancion, pistaNueva, type BloquePuesto, type PistaPuesta } from "./cancion.ts";

/** De lo que se ha oído a una canción de Ñ Studio: los compases que se parecen son el mismo bloque, puesto varias veces. */

export interface CancionOida { nombre: string; codigo: string; tempo: number; pulsos: number; compases: number; bloques: number; sinMelodia: boolean }

/** Lo que pasa en un tramo de una pista, con el tiempo contado desde su principio. */
interface Suceso { que: string | number; desde: number; dura: number; fuerza: number }

/** Cuánto coinciden dos tramos, de 0 a 1. Con `margen`, vale que una nota se adelante o se atrase un poco. */
function parecido(a: Suceso[], b: Suceso[], margen: number): number {
  if (!a.length || !b.length) return a.length === b.length ? 1 : 0;
  const libres = [...b];
  let bien = 0;
  for (const x of a) { const i = libres.findIndex((y) => y.que === x.que && Math.abs(y.desde - x.desde) <= margen); if (i >= 0) { bien++; libres.splice(i, 1); } }
  return (2 * bien) / (a.length + b.length);
}

interface Reparto { /** De cuántos compases es cada tramo. */ largo: number; /** Los distintos, y cuál toca en cada tramo; −1 si no suena nada. */ distintos: Suceso[][]; orden: number[] }
/** Junta los tramos que se parecen. Los fallos del oído no se repiten igual: de cada grupo queda el que más se parece a los demás. */
function repartir(todo: Suceso[], compases: number, casillas: number, igual: number, margen: number): Reparto {
  let mejor: Reparto | undefined, menos = Infinity;
  for (const largo of [1, 2, 4]) {
    if (largo > 1 && compases < largo * 2) break;
    const ancho = largo * casillas, tramos = Array.from({ length: Math.ceil(compases / largo) }, (_, i) => todo.filter((s) => s.desde >= i * ancho && s.desde < (i + 1) * ancho).map((s) => ({ ...s, desde: s.desde - i * ancho, dura: Math.min(s.dura, (i + 1) * ancho - s.desde) })));
    const grupos: Suceso[][][] = [], orden = tramos.map((t) => {
      if (!t.length) return -1;
      let cual = -1, cuanto = igual;
      for (const [g, suyos] of grupos.entries()) { const p = suyos.reduce((s, u) => s + parecido(t, u, margen), 0) / suyos.length; if (p >= cuanto) { cuanto = p; cual = g; } }
      if (cual < 0) cual = grupos.push([]) - 1;
      grupos[cual].push(t);
      return cual;
    });
    const distintos = grupos.map((g) => g.map((t) => [g.reduce((s, u) => s + parecido(t, u, margen), 0) + t.length * 1e-6, t] as const).reduce((a, b) => (b[0] > a[0] ? b : a))[1].map((s) => {
      // La fuerza, la normal entre todas las veces que se repite.
      const suyas = g.flatMap((u) => u.filter((x) => x.que === s.que && Math.abs(x.desde - s.desde) <= margen).slice(0, 1)).map((x) => x.fuerza).sort((a, b) => a - b);
      return { ...s, fuerza: suyas[suyas.length >> 1] };
    }));
    // Pocos bloques y cortos se entienden mejor; muchos de un compás suelto, no.
    const cuesta = distintos.length * (largo + 2.5) + orden.filter((x, i) => x !== orden[i - 1]).length * 0.7;
    if (cuesta < menos) { menos = cuesta; mejor = { largo, distintos, orden }; }
  }
  return mejor!;
}

const deNotas = (ns: NotaOida[]): Suceso[] => ns.map((n) => ({ que: n.tono, desde: n.desde, dura: n.dura, fuerza: n.fuerza }));
/** La fuerza solo se apunta si se nota: lo demás es ruido en el código. */
const redonda = (f: number) => (f <= 0.7 || f >= 1.25 ? Math.round(f * 10) / 10 : 1);
const enPulsos = (ss: Suceso[]): NotaPuesta[] => ss.map((s) => ({ tono: s.que as number, pulso: s.desde / PARTES, dura: s.dura / PARTES, fuerza: redonda(s.fuerza) }));
function filas(ss: Suceso[], casillas: number): FilaDeRitmo[] {
  return ["bombo", "caja", "charles"].flatMap((muestra) => {
    const suyos = ss.filter((s) => s.que === muestra), pasos = Array.from({ length: casillas }, () => ".");
    for (const s of suyos) pasos[s.desde] = s.fuerza >= 1 ? "x" : "o";
    return suyos.length ? [{ muestra, pasos: pasos.join("") }] : [];
  });
}

export function cancionDe(o: Oida, titulo = ""): CancionOida {
  const casillas = o.pulsos * PARTES, funciones: string[] = [], pistas: PistaPuesta[] = [];
  const tempo = Math.abs(o.tempo - Math.round(o.tempo)) < 0.15 ? Math.round(o.tempo) : Math.round(o.tempo * 10) / 10;
  const poner = (nombre: string, base: string, r: Reparto, dibujar: (t: Suceso[], pulsos: number) => Parameters<typeof funcionDibujada>[1]) => {
    if (!r.distintos.length) return;
    const suyo = (g: number) => (g ? `${base}_${g + 1}` : base), bloques: BloquePuesto[] = [];
    for (const [g, t] of r.distintos.entries()) funciones.push(funcionDibujada(suyo(g), dibujar(t, r.largo * o.pulsos)));
    for (const [i, g] of r.orden.entries()) {
      const u = bloques.at(-1);
      if (g < 0) continue;
      if (u && u.nombre === suyo(g) && r.orden[i - 1] === g) u.dura += r.largo; else bloques.push({ nombre: suyo(g), compas: i * r.largo + 1, dura: r.largo });
    }
    pistas.push({ ...pistaNueva(nombre), bloques });
  };
  const notas = (sinte: string, volumen: number) => (t: Suceso[], dura: number) => ({ clase: "melodía" as const, notas: enPulsos(t), dura, sinte, volumen });

  poner("Batería", "ritmo", repartir(o.golpes.map((g) => ({ que: g.muestra, desde: g.desde, dura: 1, fuerza: g.fuerte ? 1 : 0.4 })), o.compases, casillas, 0.75, 0), (t, pulsos) => ({ clase: "ritmo", filas: filas(t, pulsos * PARTES) }));
  poner("Bajo", "bajo", repartir(deNotas(o.bajo), o.compases, casillas, 0.65, 1), notas("bajo", 0.7));
  poner("Melodía", "melodía", repartir(deNotas(o.melodia), o.compases, casillas, 0.65, 1), notas(o.timbre.seApaga ? (o.timbre.brillo > 0.5 ? "piano" : "marimba") : o.timbre.brillo > 0.7 ? "cuadrada" : "flauta", 0.5));
  poner("Acordes", "acordes", repartir(deNotas(o.acordes), o.compases, casillas, 0.8, 0), notas("colchon", 0.25));

  const de = titulo.replace(/\s+/g, " ").trim().slice(0, 80);
  const codigo = `usar "ñ/estudio"\n\n// Sacada de oído${de ? ` de «${de}»` : ""}: es una aproximación, para partir de ella.\ntempo(${tempo})\n\n${funciones.join("\n\n")}\n\ncanción([]${o.pulsos === 4 ? "" : `, pulsos: ${o.pulsos}`})\n`;
  return { codigo: cambiarCancion(codigo, (ps) => { ps.push(...pistas); }), nombre: de, tempo, pulsos: o.pulsos, compases: o.compases, bloques: funciones.length, sinMelodia: o.sinMelodia };
}
