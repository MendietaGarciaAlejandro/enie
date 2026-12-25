import { NOTA_DE_GOLPE } from "@enie/musica/biblioteca/aparatos.ts";
import { MotorMusical, type Salida } from "@enie/musica/biblioteca/musica.ts";
import { ErrorEjecucion } from "@enie/lenguaje/ejecucion/errores.ts";
import { Hilo, type Gen } from "@enie/lenguaje/ejecucion/hilos.ts";
import { pistaNueva, pistasDe, pulsosDe, type PistaPuesta } from "./cancion.ts";

/**
 * Llevar una canción a otro programa: se toca entera sin que suene, apuntando cada nota, y lo apuntado se escribe
 * como archivo MIDI o como DAWproject, que abren Studio Pro, Bitwig y Cubase. Así vale para cualquier bloque,
 * también los escritos a mano. Van las notas, no el sonido: cada programa pone sus instrumentos.
 */

/** Los pulsos se cuentan desde el principio de la canción. */
export interface NotaTocada { pulso: number; dura: number; tono: number; /** De 0 a 1. */ fuerza: number; golpe: boolean }
export interface PistaTocada { pista: PistaPuesta; notas: NotaTocada[]; sinte?: string }
export interface CancionTocada {
  /** Los de un compás, y los de toda la canción. */
  pulsos: number; total: number;
  tempos: { pulso: number; bpm: number }[];
  pistas: PistaTocada[];
  /** Los golpes que no están entre los de siempre, y la nota que se les ha dado. */
  propios: [muestra: string, nota: number][];
}

/** Un motor que no suena: apunta cuándo empiezan los bucles y cómo cambia el tempo. */
class Escriba extends MotorMusical {
  empieza?: number;
  tempos: { pulso: number; bpm: number }[] = [{ pulso: 0, bpm: 120 }];
  override enVivo(nombre: string, bloque: unknown): void { this.empieza ??= this.pulso(); super.enVivo(nombre, bloque); }
  override tempo(bpm: number): void { super.tempo(bpm); this.tempos.push({ pulso: this.pulso(), bpm }); }
  /** Aquí no hay otro programa que marque el tempo. */
  override seguirReloj(): void {}
}

const PASO = 0.1, UN_GOLPE = 0.25, SE_RINDE = 60_000, CASI = 1e-6;

/** Toca la canción de un programa sin que suene. `lanzar` da el programa, listo para ejecutarse con ese motor. */
export async function apuntar(codigo: string, sonidos: Pick<Salida, "duracion" | "muestras" | "tieneInstrumento" | "instrumentos">, lanzar: (motor: () => MotorMusical) => Gen): Promise<CancionTocada> {
  const puestas = pistasDe(codigo);
  if (!puestas) throw new ErrorEjecucion("La canción está escrita de una forma que no se puede llevar a otro programa, con cuentas o listas aparte");
  const pulsos = pulsosDe(codigo), total = pulsos * Math.max(0, ...puestas.flatMap((p) => p.bloques.map((b) => b.compas + b.dura - 1)));
  if (!total) throw new ErrorEjecucion("La canción no tiene ningún bloque");

  const pistas = new Map(puestas.map((p): [string, PistaTocada] => [p.nombre, { pista: p, notas: [] }])), propios = new Map<string, number>(), fallos: unknown[] = [];
  let t = 0, ultima: PistaTocada | undefined;
  const nota = (muestra: string): number => {
    const suya = NOTA_DE_GOLPE[muestra] ?? propios.get(muestra);
    if (suya !== undefined) return suya;
    // Por encima de las que usan las baterías.
    const n = Math.min(127, 82 + propios.size);
    propios.set(muestra, n);
    return n;
  };
  const motor: Escriba = new Escriba({
    ahora: () => t, golpe() {}, nota: (_c, _t, _d, { sinte }) => { if (ultima) ultima.sinte ??= sinte; },
    duracion: (m) => sonidos.duracion(m), muestras: () => sonidos.muestras(), tieneInstrumento: (n) => !!sonidos.tieneInstrumento?.(n), instrumentos: () => sonidos.instrumentos?.() ?? [],
  }, {
    alFallar: (_, e) => { fallos.push(e); },
    alSonar({ bucle, cuando, duracion, volumen, tono, muestra }) {
      ultima = undefined;
      if (!bucle) return;
      if (!pistas.has(bucle)) pistas.set(bucle, { pista: pistaNueva(bucle), notas: [] });
      ultima = pistas.get(bucle)!;
      const pulso = motor.pulsoEn(cuando), dura = (duracion * motor.tempoEn(pulso)) / 60, golpe = muestra !== undefined;
      ultima.notas.push({ pulso, dura: golpe ? Math.min(UN_GOLPE, dura) : dura, tono: golpe ? nota(muestra) : Math.max(0, Math.min(127, Math.round(tono!))), fuerza: Math.min(1, volumen), golpe });
    },
  });

  // Mientras tanto la página sigue viva, pero no hace falta redibujarla con cada nota.
  const redibujar = Hilo.alAvanzar;
  const empezo = performance.now();
  let respiro = empezo, inicio = 0;
  try {
    Hilo.alAvanzar = undefined;
    motor.evaluar(lanzar(() => motor)).catch((e) => fallos.push(e));
    for (;;) {
      for (let i = 0; i < 4; i++) await null;
      if (fallos.length) throw fallos[0];
      // La línea de tiempo se cuenta desde el pulso 0: si el programa espera antes, se toma la primera vuelta entera.
      if (motor.empieza !== undefined) inicio = Math.ceil(motor.empieza / total - CASI) * total;
      if (motor.empieza !== undefined && motor.pulsoEn(t) >= inicio + total) break;
      t += PASO;
      motor.tic();
      const ahora = performance.now();
      if (ahora - empezo > SE_RINDE || (motor.empieza === undefined && !motor.sonando && t > 60)) throw new ErrorEjecucion("El programa no llega a tocar la canción");
      if (ahora - respiro > 20) { Hilo.alAvanzar = redibujar; await new Promise((r) => setTimeout(r)); Hilo.alAvanzar = undefined; respiro = performance.now(); }
    }
  } finally { Hilo.alAvanzar = redibujar; motor.parar(); }

  const tempos: CancionTocada["tempos"] = [];
  for (const { pulso, bpm } of motor.tempos.toSorted((a, b) => a.pulso - b.pulso)) {
    const p = Math.max(0, pulso - inicio);
    if (p >= total - CASI) break;
    if (tempos.length && p - tempos.at(-1)!.pulso < CASI) tempos.pop();
    if (tempos.at(-1)?.bpm !== bpm) tempos.push({ pulso: p, bpm });
  }
  for (const p of pistas.values()) p.notas = limpias(p.notas, inicio, total);
  if (![...pistas.values()].some((p) => p.notas.length)) throw new ErrorEjecucion("La canción no tiene ninguna nota");
  return { pulsos, total, tempos, pistas: [...pistas.values()], propios: [...propios] };
}

/** Las de la primera vuelta. Una nota no puede volver a empezar si aún suena: se acorta la de antes. */
function limpias(notas: NotaTocada[], inicio: number, total: number): NotaTocada[] {
  const r: NotaTocada[] = [], sonando = new Map<string, NotaTocada>();
  const suyas = notas.filter((n) => n.pulso >= inicio - CASI && n.pulso < inicio + total - CASI).map((n) => ({ ...n, pulso: Math.max(0, +(n.pulso - inicio).toFixed(6)) }));
  for (const n of suyas.sort((a, b) => a.pulso - b.pulso || a.tono - b.tono)) {
    const clave = `${n.golpe} ${n.tono}`, antes = sonando.get(clave);
    if (antes && n.pulso - antes.pulso < 0.001) { antes.fuerza = Math.max(antes.fuerza, n.fuerza); antes.dura = Math.max(antes.dura, n.dura); continue; }
    if (antes) antes.dura = Math.min(antes.dura, n.pulso - antes.pulso);
    n.dura = Math.max(0.01, Math.min(n.dura, total - n.pulso));
    sonando.set(clave, n);
    r.push(n);
  }
  for (const n of r) n.dura = +n.dura.toFixed(6);
  return r;
}

// ── Archivo MIDI ───────────────────────────────────────────────

/** Con qué instrumento de los 128 de siempre se parece más cada sintetizador. */
const INSTRUMENTOS: Record<string, number> = {
  seno: 79, triangulo: 79, cuadrada: 80, sierra: 81, pulso: 80, chip: 80, supersierra: 81, bajo: 33, sub: 39, acido: 38, organo: 16, metales: 61, cuerdas: 48, colchon: 89,
  flauta: 73, voz: 52, piano: 0, electrico: 4, marimba: 12, campana: 14, guitarra: 24, ruido: 122,
};
const PARTES = 480, DE_GOLPES = 9;
const largo = (n: number): number[] => { const r = [n & 0x7f]; while ((n >>= 7)) r.unshift((n & 0x7f) | 0x80); return r; };
const en = (n: number, bytes: number): number[] => Array.from({ length: bytes }, (_, i) => (n >>> (8 * (bytes - 1 - i))) & 0xff);
const utf8 = new TextEncoder();
const aviso = (tipo: number, datos: Iterable<number>): number[] => { const d = [...datos]; return [0xff, tipo, ...largo(d.length), ...d]; };

export function enMidi(c: CancionTocada, nombre: string): Uint8Array<ArrayBuffer> {
  const parte = (que: string, datos: number[]) => [...utf8.encode(que), ...en(datos.length, 4), ...datos], fin = Math.round(c.total * PARTES);
  /** `orden`: a la vez, primero lo que se apaga. */
  const pista = (sucesos: { en: number; orden: number; datos: number[] }[]) => {
    const r: number[] = [];
    let va = 0;
    for (const s of [...sucesos.sort((a, b) => a.en - b.en || a.orden - b.orden), { en: fin, datos: aviso(0x2f, []) }]) { for (const x of largo(s.en - va)) r.push(x); for (const x of s.datos) r.push(x); va = s.en; }
    return parte("MTrk", r);
  };
  const primera = pista([
    { en: 0, orden: 0, datos: aviso(0x03, utf8.encode(nombre)) },
    { en: 0, orden: 1, datos: aviso(0x58, [c.pulsos, 2, 24, 8]) },
    ...c.tempos.map(({ pulso, bpm }) => ({ en: Math.round(pulso * PARTES), orden: 2, datos: aviso(0x51, en(Math.round(60_000_000 / bpm), 3)) })),
  ]);
  const suyas = c.pistas.map(({ pista: p, notas, sinte }, i) => {
    // El canal 10 es el de la batería. Si hay más de 15 pistas, se repiten.
    const canal = i % 15 + (i % 15 >= DE_GOLPES ? 1 : 0), de = (n: NotaTocada) => (n.golpe ? DE_GOLPES : canal), usados = [...new Set(notas.map(de))];
    return pista([
      { en: 0, orden: 0, datos: aviso(0x03, utf8.encode(p.nombre)) },
      ...usados.flatMap((x) => [
        { en: 0, orden: 1, datos: [0xb0 + x, 7, p.callada ? 0 : Math.min(127, Math.round(p.volumen * 100))] },
        { en: 0, orden: 1, datos: [0xb0 + x, 10, Math.max(0, Math.min(127, Math.round(64 + p.lado * 63)))] },
        ...(x === DE_GOLPES || sinte === undefined ? [] : [{ en: 0, orden: 1, datos: [0xc0 + x, INSTRUMENTOS[sinte] ?? 0] }]),
      ]),
      ...notas.flatMap((n) => {
        const desde = Math.round(n.pulso * PARTES), hasta = Math.max(desde + 1, Math.round((n.pulso + n.dura) * PARTES));
        return [{ en: desde, orden: 3, datos: [0x90 + de(n), n.tono, Math.max(1, Math.round(n.fuerza * 127))] }, { en: Math.min(fin, hasta), orden: 2, datos: [0x80 + de(n), n.tono, 0] }];
      }),
    ]);
  });
  return Uint8Array.from([...parte("MThd", [...en(1, 2), ...en(suyas.length + 1, 2), ...en(PARTES, 2)]), ...primera, ...suyas.flat()]);
}

// ── DAWproject ─────────────────────────────────────────────────

/** Los signos que en XML significan otra cosa, y los que no puede llevar. */
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"\t\r\n]/g, (c) => `&#${c.charCodeAt(0)};`).toWellFormed();
const cifra = (n: number) => String(+n.toFixed(6));

/** El proyecto, según https://github.com/bitwig/dawproject */
export function proyecto(c: CancionTocada, version: string): string {
  let ids = 0;
  const id = () => `id="id${ids++}"`, idTempo = `id${ids++}`, idCompas = `id${ids++}`, idMezcla = `id${ids++}`;
  const canal = (suyo: string, volumen: number, lado: number, callada: boolean) => `
      <Channel audioChannels="2" ${suyo} solo="false">
        <Mute value="${callada}" ${id()} name="Mute"/>
        <Pan max="1" min="0" unit="normalized" value="${cifra((lado + 1) / 2)}" ${id()} name="Pan"/>
        <Volume max="2" min="0" unit="linear" value="${cifra(volumen)}" ${id()} name="Volume"/>
      </Channel>`;
  const pistas = c.pistas.map((p) => ({ ...p, id: `id${ids++}` }));
  const trozos = ({ pista, notas }: PistaTocada) => {
    // Un clip por bloque, como en Ñ Studio; lo que no tenga bloques va en uno solo.
    const huecos = pista.bloques.length ? pista.bloques.map((b) => ({ nombre: b.nombre.replaceAll("_", " "), desde: (b.compas - 1) * c.pulsos, dura: b.dura * c.pulsos })) : [{ nombre: pista.nombre, desde: 0, dura: c.total }];
    return huecos.map(({ nombre, desde, dura }) => {
      const suyas = notas.filter((n) => n.pulso >= desde - CASI && n.pulso < desde + dura - CASI);
      return `
          <Clip time="${cifra(desde)}" duration="${cifra(dura)}" playStart="0" name="${xml(nombre)}">
            <Notes ${id()}>${suyas.map((n) => `
              <Note time="${cifra(Math.max(0, n.pulso - desde))}" duration="${cifra(Math.min(n.dura, desde + dura - n.pulso))}" channel="${n.golpe ? DE_GOLPES : 0}" key="${n.tono}" vel="${cifra(n.fuerza)}" rel="0"/>`).join("")}
            </Notes>
          </Clip>`;
    }).join("");
  };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project version="1.0">
  <Application name="Ñ Studio" version="${xml(version)}"/>
  <Transport>
    <Tempo max="999" min="20" unit="bpm" value="${cifra(c.tempos[0].bpm)}" id="${idTempo}" name="Tempo"/>
    <TimeSignature denominator="4" numerator="${c.pulsos}" id="${idCompas}"/>
  </Transport>
  <Structure>${pistas.map(({ pista: p, id: suyo }) => `
    <Track contentType="notes" loaded="true" id="${suyo}" name="${xml(p.nombre)}">${canal(`destination="${idMezcla}" role="regular" ${id()}`, p.volumen, p.lado, p.callada)}
    </Track>`).join("")}
    <Track contentType="audio notes" loaded="true" ${id()} name="Master">${canal(`role="master" id="${idMezcla}"`, 1, 0, false)}
    </Track>
  </Structure>
  <Arrangement ${id()}>
    <Lanes timeUnit="beats" ${id()}>${pistas.map((p) => `
      <Lanes track="${p.id}" ${id()}>
        <Clips ${id()}>${trozos(p)}
        </Clips>
      </Lanes>`).join("")}
    </Lanes>${c.tempos.length > 1 ? `
    <TempoAutomation timeUnit="beats" unit="bpm" ${id()}>
      <Target parameter="${idTempo}"/>${c.tempos.map(({ pulso, bpm }) => `
      <RealPoint time="${cifra(pulso)}" value="${cifra(bpm)}" interpolation="hold"/>`).join("")}
    </TempoAutomation>` : ""}
  </Arrangement>
  <Scenes/>
</Project>
`;
}

export function enDawproject(c: CancionTocada, nombre: string, version: string): Uint8Array<ArrayBuffer> {
  return enZip([
    ["project.xml", proyecto(c, version)],
    ["metadata.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<MetaData>\n  <Title>${xml(nombre)}</Title>\n</MetaData>\n`],
  ]);
}

const RESTOS = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = RESTOS[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** Un ZIP sin comprimir: para unos pocos textos no hace falta más. */
function enZip(archivos: [string, string][]): Uint8Array<ArrayBuffer> {
  const trozos: Uint8Array[] = [], indice: Uint8Array[] = [];
  const cabeza = (largo: number, campos: [en: number, valor: number, bytes: 2 | 4][]) => { const v = new DataView(new ArrayBuffer(largo)); for (const [d, x, n] of campos) if (n === 2) v.setUint16(d, x, true); else v.setUint32(d, x, true); return new Uint8Array(v.buffer); };
  let va = 0;
  // La fecha es la primera que se puede poner: así la misma canción da siempre el mismo archivo.
  const FECHA = 0x21;
  for (const [nombre, texto] of archivos) {
    const n = utf8.encode(nombre), d = utf8.encode(texto), crc = crc32(d);
    trozos.push(cabeza(30, [[0, 0x04034b50, 4], [4, 20, 2], [12, FECHA, 2], [14, crc, 4], [18, d.length, 4], [22, d.length, 4], [26, n.length, 2]]), n, d);
    indice.push(cabeza(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [14, FECHA, 2], [16, crc, 4], [20, d.length, 4], [24, d.length, 4], [28, n.length, 2], [42, va, 4]]), n);
    va += 30 + n.length + d.length;
  }
  const suma = (l: Uint8Array[]) => l.reduce((s, x) => s + x.length, 0), pesa = suma(indice);
  const todo = [...trozos, ...indice, cabeza(22, [[0, 0x06054b50, 4], [8, archivos.length, 2], [10, archivos.length, 2], [12, pesa, 4], [16, va, 4]])], r = new Uint8Array(suma(todo));
  let en = 0;
  for (const x of todo) { r.set(x, en); en += x.length; }
  return r;
}
