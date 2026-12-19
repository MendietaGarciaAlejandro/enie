import { ErrorEnie, parecido, type Posicion } from "./errores.ts";
import type { Argumento, Destino, Expr, Funcion, Llamada, Nombre, Patron, Rama, Segun, Sent, TipoEscrito } from "./arbol.ts";
import { analizarSintaxis } from "./sintaxis.ts";
import { FIRMAS_GLOBALES, FIRMAS_METODOS } from "./firmas.ts";
import {
  argsDeInterfaz, asignable, cerrar, CUALQUIERA, DECIMAL, deducir, describir, describirFuncion, describirSimbolo, genericosDe, iguales, lista, LOGICO, NADA, nulable, NULO, NUMERO,
  SIMPLES, sustituir, TEXTO, tieneLibres, unir,
  type DefEnumeracion, type DefEstructura, type InfoFuncion, type Lugar, type Operador, type ParametroTipo, type Simbolo, type Tipo,
} from "./tipos.ts";

/** Está en varias bibliotecas porque es la misma en todas. */
const COMPARTIDAS = new Set(["semilla"]);

/** Un método añadido con `ampliar` a los valores de tipo `tipo`. */
interface Ampliacion { original: string; tipo: Tipo; genericos: string[]; nombre: string; info: InfoFuncion; js: string }
export class Exportados extends Map<string, Simbolo> { ampliaciones: Ampliacion[] = []; operadores: Operador[] = []; }

/** Algo que hay en el código, para que un editor lo explique o lleve a donde se define. */
export interface Anotacion { pos: Posicion; largo: number; texto: () => string; lugar?: Lugar; /** Lo que dice el comentario que tiene encima donde se define. */ doc?: string }
export interface Sugerencia {
  nombre: string;
  clase: "funcion" | "metodo" | "campo" | "variable" | "constante" | "tipo" | "caso" | "modulo" | "clave" | "texto";
  detalle: string;
  /** Para lo que se llama: si recibe algo. */
  recibe?: boolean;
  /** Se usa con un bloque detrás: en_vivo "a" { … } */
  bloque?: boolean;
  doc?: string;
}
/** Lo que un editor le pide al comprobador (ver asistente.ts). */
export interface Ayuda {
  anotar?(a: Anotacion): void;
  /** Un nombre inventado, puesto donde está el cursor; se sugiere lo que habría valido en su lugar. */
  marca?: string;
  sugerir?(s: Sugerencia[]): void;
  /** La marca está en un texto, que es el valor de ese parámetro. */
  enTexto?(funcion: string, parametro: string): void;
}
const deFuncion = (nombre: string, info: InfoFuncion, clase: "funcion" | "metodo"): Sugerencia => ({ nombre, clase, detalle: describirFuncion(info), recibe: info.params.length > 0, bloque: esperaBloque(info), doc: info.doc });
/** `hilo { … }` o `en_vivo "a" { … }`: solo un bloque que no da nada, o con un texto delante. */
const esperaBloque = ({ params }: InfoFuncion) => {
  const b = params.at(-1)?.tipo;
  return b?.c === "funcion" && b.retorno.c === "nada" && !b.params.length && (params.length === 1 || (params.length === 2 && params[0].tipo.c === "texto"));
};
function deSimbolo(s: Simbolo): Sugerencia {
  if (s.clase === "funcion" && s.info) return deFuncion(s.original, s.info, "funcion");
  return { nombre: s.original, clase: tipoDe(s) ? "tipo" : s.clase === "modulo" ? "modulo" : s.clase === "variable" ? "variable" : "constante", detalle: describirSimbolo(s), doc: s.doc };
}

/** Palabras de JavaScript que en Ñ son nombres normales. */
const RESERVADAS = `arguments await break case catch class const continue debugger default delete do else enum eval export extends
false finally for function if implements import in instanceof interface let new null package private protected public return static
super switch this throw true try typeof var void while with yield undefined NaN Infinity`.split(/\s+/);

class Ambito {
  padre?: Ambito;
  simbolos = new Map<string, Simbolo>();
  /** Variables que aquí se sabe que no son nulas. */
  estrechos = new Map<Simbolo, Tipo>();
  constructor(padre?: Ambito) { this.padre = padre; }
  buscar(n: string): Simbolo | undefined { return this.simbolos.get(n) ?? this.padre?.buscar(n); }
  estrecho(s: Simbolo): Tipo | undefined { return this.estrechos.get(s) ?? this.padre?.estrecho(s); }
  *nombres(): Iterable<string> { yield* this.simbolos.keys(); if (this.padre) yield* this.padre.nombres(); }
}
interface Contexto { info: InfoFuncion; retornos: Tipo[]; declarado?: Tipo; este?: Tipo; bucles: number; ignoraRetorno?: boolean }

const crearInfo = (nombre: string): InfoFuncion => ({ nombre, params: [], genericos: [], suspende: false, llamadas: new Set() });
/** Para anotar lo que se sabe de `este`, como de cualquier otro nombre. */
const ESTE: Simbolo = { nombre: "este", original: "este", js: "$este", tipo: CUALQUIERA, clase: "constante" };
/** Entre lo añadido a un tipo, lo de este archivo gana a lo que llega de otro módulo. */
const PROPIO = 4;
let serie = 0;
/** Cada `T` es distinta de las demás, aunque se llamen igual. */
const unicos = (genericos: string[]) => genericos.map((g) => `${g}@${++serie}`);
const numeral = (n: number, uno: string, varios = uno + "s") => `${n} ${n === 1 ? uno : varios}`;

export class Comprobador {
  modulo: string;
  errores: ErrorEnie[] = [];
  exporta = new Exportados();
  /** Los que se pueden usar en este módulo: los suyos y los de los módulos que usa. */
  private ampliaciones: Ampliacion[] = [];
  private operadores: Operador[] = [];
  infos: InfoFuncion[] = [];
  private ambito: Ambito;
  private ctx!: Contexto;
  /** Los genéricos que se pueden nombrar aquí: `T` → `T@7`. */
  private genericos: Map<string, string>[] = [];
  private usados = new Map<string, number>(RESERVADAS.map((r) => [r, 1]));
  private defectos: { info: InfoFuncion; pos: Posicion }[] = [];
  /** Funciones que dan su resultado en el momento, como las de una secuencia: nunca pueden esperar. */
  private inmediatas: { info: InfoFuncion; pos: Posicion; que?: string }[] = [];
  private frescos = 0;
  private nAmpliaciones = 0;
  private nativo: boolean;

  private ayuda: Ayuda;
  private fuente: string;

  private lineas?: string[];

  constructor(modulo: string, nativo = false, ayuda: Ayuda = {}, fuente = "") {
    this.fuente = fuente;
    this.modulo = modulo;
    this.nativo = nativo;
    this.ayuda = ayuda;
    this.ambito = new Ambito();
    if (nativo) return;
    for (const [n, s] of globales()) this.ambito.simbolos.set(n, s);
    this.ambito = new Ambito(this.ambito);
  }

  // ── Programa ─────────────────────────────────────────────────

  comprobar(programa: Sent[], importar: (modulo: string) => Exportados): void {
    let nModulo = 0;
    const origen = new Map<string, { modulo: string; sim: Simbolo }>();
    for (const s of programa) {
      if (s.k !== "usar") continue;
      s.js = `$${++nModulo}`;
      if (s.modulo === "js" || s.modulo.startsWith("js:")) {
        if (!s.alias) { this.error("Los módulos de JavaScript necesitan un nombre", s.pos, `Escribe: usar "${s.modulo}" como js`); continue; }
        this.ambito.simbolos.set(s.alias.nombre, { ...s.alias, js: s.js, tipo: CUALQUIERA, clase: "constante" });
        continue;
      }
      const exp = importar(s.id!);
      // Los métodos añadidos llegan con el módulo, se use como se use.
      for (const a of exp.ampliaciones) {
        const suya = { ...a, js: `${s.js}.${a.js}` };
        if (!this.ampliaciones.some((x) => x.info === a.info)) this.ampliaciones.push(suya);
        if (s.exportar) this.exporta.ampliaciones.push(suya);
      }
      for (const o of exp.operadores) {
        const suyo = { ...o, js: `${s.js}.${o.js}` };
        if (!this.operadores.some((x) => x.info === o.info)) this.operadores.push(suyo);
        if (s.exportar) this.exporta.operadores.push(suyo);
      }
      if (s.alias) {
        this.ambito.simbolos.set(s.alias.nombre, {
          ...s.alias, js: s.js, clase: "modulo", tipo: { c: "modulo", nombre: s.modulo, exporta: this.enlazar(exp, s.js) },
        });
        continue;
      }
      for (const n of s.nombres ?? []) {
        if (!exp.has(n.nombre)) this.error(`El módulo "${s.modulo}" no tiene «${n.original}»`, n.pos, this.quiza(n.nombre, exp.keys()));
      }
      for (const [n, sim] of this.enlazar(exp, s.js)) {
        if (s.nombres && !s.nombres.some((x) => x.nombre === n)) continue;
        if (s.exportar) this.exporta.set(n, sim);
        const otro = origen.get(n);
        // Puede llegar lo mismo por dos caminos, si un módulo exporta lo de otro.
        if (otro && otro.sim.identidad !== sim.identidad && !(COMPARTIDAS.has(n) && s.id!.startsWith("ñ/"))) this.error(`«${sim.original}» está en "${otro.modulo}" y en "${s.modulo}"`, s.pos, `Dale nombre a uno de los dos: usar "${s.modulo}" como m`);
        origen.set(n, { modulo: s.modulo, sim });
        this.ambito.simbolos.set(n, sim);
      }
    }
    this.ambito = new Ambito(this.ambito);
    const info = crearInfo("el programa");
    info.suspende = true;
    this.ctx = { info, retornos: [], bucles: 0 };
    this.sentencias(programa);
  }
  private enlazar(exp: Exportados, js: string): Map<string, Simbolo> {
    return new Map([...exp].map(([n, s]) => [n, { ...s, js: `${js}.${s.js}` }]));
  }

  /** Lee las firmas de una biblioteca escrita en JavaScript. */
  declararFirmas(firmas: string, genericos: string[] = []): Exportados {
    this.genericos.push(new Map(genericos.map((g) => [g, g])));
    this.ctx = { info: crearInfo(this.modulo), retornos: [], bucles: 0 };
    this.fuente = firmas;
    this.sentencias(analizarSintaxis(firmas, true));
    if (this.errores.length) throw new Error(`Firmas de ${this.modulo}: ${this.errores[0].message}`);
    for (const s of this.exporta.values()) s.js = s.nombre;
    return this.exporta;
  }

  /** Cuando ya se sabe qué funciones se pausan (ver `propagar`). */
  revisarDefectos() {
    for (const d of this.defectos) {
      if (d.info.suspende) this.error("Un valor por defecto no puede esperar ni llamar a funciones desconocidas", d.pos, "Usa nulo por defecto y calcula el valor dentro de la función");
    }
    for (const { info, pos, que } of this.inmediatas) {
      if (que) { if (info.espera) this.error(`${que} no puede esperar`, pos); continue; }
      const quien = info.produce ? [...(info.dentro ?? [])].find((l) => l.espera) : info.espera ? info : undefined;
      if (quien) this.error(info.produce ? `«${info.nombre}» produce una secuencia y no puede esperar, pero llama a «${quien.nombre}»` : "Las funciones de una secuencia no pueden esperar", pos, "Calcula los valores en la secuencia, y espera al recorrerla");
    }
  }

  private error(m: string, pos: Posicion, pista?: string): Tipo {
    const e = new ErrorEnie(m, pos, pista);
    e.modulo = this.modulo;
    if (!this.errores.some((x) => x.posicion.linea === pos.linea && x.posicion.columna === pos.columna)) this.errores.push(e);
    return CUALQUIERA;
  }
  private quiza(n: string, opciones: Iterable<string>): string | undefined {
    const p = parecido(n, opciones);
    return p && `¿Querías decir «${p}»?`;
  }

  // ── Ayuda para el editor ─────────────────────────────────────

  private lugar(pos: Posicion): Lugar | undefined { return this.nativo ? undefined : { modulo: this.modulo, pos }; }
  private anotar(n: { original: string; pos: Posicion }, texto: () => string, lugar?: Lugar, doc?: string) {
    this.ayuda.anotar?.({ pos: n.pos, largo: n.original.length, texto, lugar, doc });
  }
  private anotarFuncion(n: { original: string; pos: Posicion }, info: InfoFuncion) { this.anotar(n, () => describirFuncion(info), info.lugar, info.doc); }
  /** El comentario que hay justo encima: líneas con // o un solo bloque. */
  private comentario({ linea }: Posicion): string | undefined {
    this.lineas ??= this.fuente.split("\n");
    const de = (i: number) => this.lineas![i]?.trim() ?? "", r: string[] = [];
    let i = linea - 2;
    if (de(i).endsWith("*/")) {
      for (; i >= 0; i--) { r.unshift(de(i)); if (de(i).startsWith("/*")) break; }
      if (!r[0]?.startsWith("/*")) return undefined;
    } else for (; de(i).startsWith("//"); i--) r.unshift(de(i));
    return r.map((l) => l.replace(/^(\/\*+|\/\/+|\*(?!\/))\s?/, "").replace(/\s*\*\/$/, "")).join(" ").replace(/[─═-]{2,}/g, "").trim() || undefined;
  }
  private anotarSimbolo(n: { original: string; pos: Posicion }, s: Simbolo) { this.anotar(n, () => describirSimbolo(s), s.lugar, s.doc ?? s.info?.doc); }
  private esMarca(nombre: string): boolean { return this.ayuda.marca === nombre; }
  private sugerirAmbito() {
    const vistos = new Map<string, Simbolo>();
    for (const n of this.ambito.nombres()) if (!vistos.has(n) && !this.esMarca(n) && /^[\p{L}_]/u.test(n)) vistos.set(n, this.ambito.buscar(n)!);
    const conversiones = ["Número", "Texto", "Lógico", "Decimal"].map((nombre): Sugerencia => ({ nombre, clase: "tipo", detalle: `${nombre}(valor): convierte a ${nombre}`, recibe: true }));
    this.ayuda.sugerir?.([...[...vistos.values()].map(deSimbolo), ...conversiones]);
  }
  private sugerirTipos(simbolos: Iterable<Simbolo>, propios: boolean) {
    const basicos = propios ? ["Número", "Texto", "Lógico", "Decimal", "Lista", "Mapa", "Secuencia", "Cualquiera", "Nada", ...this.genericos.flatMap((g) => [...g.keys()])] : [];
    this.ayuda.sugerir?.([...basicos.map((nombre): Sugerencia => ({ nombre, clase: "tipo", detalle: "" })), ...[...simbolos].filter((s) => tipoDe(s)).map(deSimbolo)]);
  }
  private sugerirMiembros(t: Tipo) {
    const r: Sugerencia[] = [];
    if (t.c === "modulo") r.push(...[...t.exporta.values()].map(deSimbolo));
    if (t.c === "estructura" || t.c === "interfaz") {
      const suyos = genericosDe(t);
      r.push(...t.def.campos.map((c): Sugerencia => ({ nombre: c.original, clase: "campo", detalle: `${c.original}: ${describir(sustituir(c.tipo, suyos))}` })));
      for (const i of t.def.metodos.values()) r.push(deFuncion(i.nombre, i, "metodo"));
    }
    for (const i of metodosDe(t)?.values() ?? []) r.push(deFuncion(i.nombre, i, "metodo"));
    if (t.c !== "modulo" && t.c !== "cualquiera") {
      for (const n of this.nombresAmpliados(t)) { const a = this.ampliaciones.find((x) => x.nombre === n)!; r.push(deFuncion(a.original, a.info, "metodo")); }
    }
    this.ayuda.sugerir?.(r);
  }
  private sugerirCasos(def: DefEnumeracion) {
    this.ayuda.sugerir?.([...def.casos.values()].map((c) => ({ nombre: c.original, clase: "caso", detalle: c.campos.map((p) => `${p.original}: ${describir(p.tipo)}`).join(", "), recibe: c.campos.length > 0 })));
  }

  private declarar(n: { nombre: string; original: string; pos: Posicion }, tipo: Tipo, clase: Simbolo["clase"], mas: Partial<Simbolo> = {}): Simbolo {
    if (this.ambito.simbolos.has(n.nombre)) this.error(`Ya existe «${n.original}» aquí`, n.pos, "Las tildes no distinguen nombres: «numero» y «número» son el mismo");
    const veces = (this.usados.get(n.nombre) ?? 0) + 1;
    this.usados.set(n.nombre, veces);
    const s: Simbolo = { nombre: n.nombre, original: n.original, js: veces === 1 ? n.nombre : `${n.nombre}$${veces}`, tipo, clase, lugar: this.lugar(n.pos), identidad: {}, ...mas };
    this.ambito.simbolos.set(n.nombre, s);
    if (!n.original.startsWith("$")) this.anotarSimbolo(n, s);
    return s;
  }

  // ── Tipos escritos ───────────────────────────────────────────

  private tipo(t: TipoEscrito | undefined, siFalta = CUALQUIERA): Tipo {
    if (!t) return siFalta;
    const r = this.tipoBase(t);
    return t.nulable ? nulable(r) : r;
  }
  private tipoBase(t: TipoEscrito): Tipo {
    if (t.tupla) return { c: "tupla", partes: t.tupla.map((p) => this.tipo(p)) };
    if (t.params) return { c: "funcion", params: t.params.map((p) => this.tipo(p)), retorno: this.tipo(t.retorno) };
    if (t.nombre === "Lista" || t.nombre === "Mapa" || t.nombre === "Secuencia") {
      if (t.args.length > 1) return this.error(`${t.original} lleva un solo tipo`, t.pos, "Las claves de un Mapa siempre son Texto: Mapa<Número>");
      return { c: t.nombre === "Lista" ? "lista" : t.nombre === "Mapa" ? "mapa" : "secuencia", de: this.tipo(t.args[0]) };
    }
    if (t.modulo) {
      const m = this.ambito.buscar(t.modulo.nombre)?.tipo;
      if (this.esMarca(t.nombre) && m?.c === "modulo") this.sugerirTipos(m.exporta.values(), false);
      const suyo = m?.c === "modulo" ? m.exporta.get(t.nombre) : undefined;
      if (suyo) this.anotarSimbolo(t, suyo);
      if (m?.c !== "modulo") return this.error(`«${t.modulo.original}» no es un módulo`, t.modulo.pos);
      const r = tipoDe(m.exporta.get(t.nombre));
      return r ? this.conArgs(r, t) : this.error(`El módulo "${m.nombre}" no tiene el tipo «${t.original}»`, t.pos, this.quiza(t.nombre, [...m.exporta].filter(([, s]) => tipoDe(s)).map(([n]) => n)));
    }
    const generico = this.genericos.findLast((g) => g.has(t.nombre))?.get(t.nombre);
    const simple = generico ? { c: "generico", nombre: generico } as Tipo : Object.hasOwn(SIMPLES, t.nombre) ? SIMPLES[t.nombre] : undefined;
    if (simple) return t.args.length ? this.error(`«${t.original}» no lleva tipos entre < >`, t.pos) : simple;
    const sim = this.ambito.buscar(t.nombre), tipo = tipoDe(sim);
    if (tipo) { this.anotarSimbolo(t, sim!); return this.conArgs(tipo, t); }
    if (this.esMarca(t.nombre)) this.sugerirTipos([...this.ambito.nombres()].map((n) => this.ambito.buscar(n)!), true);
    const tipos = [...Object.keys(SIMPLES), "Lista", "Mapa", "Secuencia", ...[...this.ambito.nombres()].filter((n) => tipoDe(this.ambito.buscar(n)))];
    return this.error(`No conozco el tipo «${t.original}»`, t.pos, this.quiza(t.nombre, tipos) ?? (/^\p{Lu}$/u.test(t.nombre) ? `Si es un genérico, decláralo antes: función f<${t.nombre}>(…) o ampliar<${t.nombre}> …` : undefined));
  }

  /** `Caja<Número>`. Como en Lista, lo que no se indica es Cualquiera. */
  private conArgs(tipo: TipoDefinido, t: TipoEscrito): Tipo {
    const { genericos, nombre } = tipo.def, n = t.args.length;
    if (n && !genericos.length) return this.error(`«${nombre}» no lleva tipos entre < >`, t.pos);
    if (n && n !== genericos.length) return this.error(`«${nombre}» lleva ${numeral(genericos.length, "tipo")} entre < >, no ${n}`, t.pos);
    return { ...tipo, args: genericos.map((_, i) => (n ? this.tipo(t.args[i]) : CUALQUIERA)) } as Tipo;
  }
  /** Ejecuta `f` pudiendo nombrar los genéricos de una definición. */
  private conGenericos<T>(nombres: string[], ids: string[], f: () => T): T {
    const previos = this.genericos;
    this.genericos = [...previos, new Map(nombres.map((g, i) => [g, ids[i]]))];
    try { return f(); } finally { this.genericos = previos; }
  }

  // ── Sentencias ───────────────────────────────────────────────

  private bloque(ss: Sent[], preparar?: () => void) {
    this.ambito = new Ambito(this.ambito);
    try { preparar?.(); this.sentencias(ss); } finally { this.ambito = this.ambito.padre!; }
  }

  private sentencias(ss: Sent[]) {
    // Los tipos y las funciones se pueden usar antes de su definición.
    const enumeraciones = ss.filter((s) => s.k === "enumeracion");
    for (const s of enumeraciones) {
      s.enumeracion = { id: `${this.modulo}#${s.nombre}`, nombre: s.original, genericos: unicos(s.genericos), casos: new Map() };
      s.sim = this.declarar(s, NADA, "enumeracion", { enumeracion: s.enumeracion, doc: this.comentario(s.pos) });
      if (s.exportar) this.exporta.set(s.nombre, s.sim);
    }
    const interfaces = ss.filter((s) => s.k === "interfaz"), estructuras = ss.filter((s) => s.k === "estructura");
    for (const s of [...interfaces, ...estructuras]) {
      s.def = { id: `${this.modulo}#${s.nombre}`, nombre: s.original, nativa: this.nativo, campos: [], metodos: new Map(), operadores: [], genericos: unicos(s.genericos), interfaces: new Map() };
      s.sim = this.declarar(s, NADA, s.k, { [s.k === "interfaz" ? "interfaz" : "def"]: s.def, doc: this.comentario(s.pos) });
      if (s.exportar) this.exporta.set(s.nombre, s.sim);
    }
    for (const s of enumeraciones) this.conGenericos(s.genericos, s.enumeracion!.genericos, () => this.casos(s));
    const pendientes: (() => void)[] = [];
    for (const s of [...interfaces, ...estructuras]) pendientes.push(...this.conGenericos(s.genericos, s.def!.genericos, () => this.estructura(s)));
    for (const s of estructuras) pendientes.push(...this.conGenericos(s.genericos, s.def!.genericos, () => this.cumplir(s)));
    for (const s of ss) {
      if (s.k !== "definir") continue;
      const info = this.firma(s.fn);
      s.sim = this.declarar({ nombre: s.fn.nombre!, original: s.fn.original!, pos: s.fn.pos }, this.tipoFuncion(info), "funcion", { info });
      if (s.exportar) this.exporta.set(s.sim.nombre, s.sim);
      if (s.fn.cuerpo) pendientes.push(this.diferir(s.fn, info));
    }
    for (const s of ss) if (s.k === "ampliar") pendientes.push(...this.ampliar(s));
    ss.forEach((s, i) => this.sentencia(s, ss.slice(i + 1)));
    for (const p of pendientes) p();
    for (const s of ss) if (s.k === "definir") s.sim!.tipo = this.tipoFuncion(s.fn.info!);
  }

  /** El cuerpo se revisa al final del bloque, o antes si alguien necesita saber qué devuelve. */
  private diferir(fn: Funcion, info: InfoFuncion, este?: Tipo): () => void {
    const ambito = this.ambito, genericos = this.genericos;
    let hecho = false;
    const revisar = () => {
      if (hecho) return;
      hecho = true;
      const previo = { ambito: this.ambito, ctx: this.ctx, genericos: this.genericos };
      this.ambito = ambito;
      this.genericos = genericos;
      this.cuerpo(fn, info, este, fn.retorno && info.retorno);
      Object.assign(this, previo);
    };
    info.revisar = revisar;
    return revisar;
  }

  private firma(fn: Funcion): InfoFuncion {
    const info = crearInfo(fn.original ?? "la función");
    info.lugar = this.lugar(fn.pos);
    // Una función sin nombre no tiene encima nada que hable de ella.
    if (fn.original) info.doc = this.comentario(fn.pos);
    info.genericos = unicos(fn.genericos);
    this.conGenericos(fn.genericos, info.genericos, () => {
      info.params = fn.params.map((p) => ({ nombre: p.nombre, original: p.original, tipo: this.tipo(p.tipo), opcional: !!p.defecto, resto: p.resto }));
      if (fn.retorno || !fn.cuerpo) info.retorno = this.tipo(fn.retorno, NADA);
    });
    info.suspende = !!fn.suspende;
    // Una base de datos en un archivo contesta en el acto, y una en un servidor, no: solo se sabe al ejecutar.
    info.espera = info.suspende && !(this.nativo && this.modulo === "ñ/datos");
    if (fn.cuerpo && produce(fn.cuerpo)) {
      info.produce = true;
      info.dentro = new Set();
      this.inmediatas.push({ info, pos: fn.pos });
    }
    info.nativa = !fn.cuerpo;
    info.comprueba = this.nativo && this.modulo === "ñ/pruebas" && fn.nombre === "comprobar";
    info.conCuerpo = !!fn.cuerpo;
    this.infos.push(info);
    fn.info = info;
    return info;
  }
  private retornoDe(info: InfoFuncion): Tipo {
    if (!info.retorno) info.revisar?.();
    return info.retorno ?? CUALQUIERA;
  }
  private tipoFuncion(info: InfoFuncion): Tipo {
    // Los genéricos propios se abren al usar la función como valor.
    const abrir = new Map(info.genericos.map((g) => [g, CUALQUIERA]));
    return { c: "funcion", params: info.params.map((p) => sustituir(p.tipo, abrir)), retorno: sustituir(info.retorno ?? CUALQUIERA, abrir) };
  }

  private cuerpo(fn: Funcion, info: InfoFuncion, este: Tipo | undefined, declarado: Tipo | undefined, ignoraRetorno = false) {
    const previo = this.ctx, genericos = this.genericos;
    this.genericos = [...genericos, new Map(fn.genericos.map((g, i) => [g, info.genericos[i]]))];
    this.ctx = { info, retornos: [], declarado, este, bucles: 0, ignoraRetorno };
    this.ambito = new Ambito(this.ambito);
    fn.params.forEach((p, i) => {
      if (p.defecto) this.defecto(p.defecto, info.params[i].tipo);
      p.sim = this.declarar(p, info.params[i].tipo, "variable");
    });
    this.sentencias(fn.cuerpo!);
    this.ambito = this.ambito.padre!;
    const sale = siempreSale(fn.cuerpo!);
    if (info.produce) {
      if (declarado && declarado.c !== "secuencia" && declarado.c !== "cualquiera") this.error(`«${info.nombre}» usa «producir», así que devuelve una Secuencia, no ${describir(declarado)}`, fn.pos);
      info.retorno ??= { c: "secuencia", de: this.ctx.retornos.length ? this.ctx.retornos.reduce(unir) : CUALQUIERA };
    } else if (declarado && declarado.c !== "nada" && declarado.c !== "cualquiera" && !sale && !ignoraRetorno) {
      this.error(`«${info.nombre}» tiene que devolver ${describir(declarado)}, pero hay caminos que no devuelven nada`, fn.pos, "Añade un «devolver» al final");
    }
    if (!info.retorno) {
      const r = this.ctx.retornos;
      // Si solo lanza un error, vale donde se espera cualquier cosa.
      let t: Tipo = r.length ? r.reduce(unir) : sale && declarado ? declarado : NADA;
      if (r.length && t.c !== "nada" && !sale) t = nulable(t);
      info.retorno = t;
    }
    this.ctx = previo;
    this.genericos = genericos;
  }
  private ampliar(s: Extract<Sent, { k: "ampliar" }>): (() => void)[] {
    const ids = unicos(s.genericos);
    return this.conGenericos(s.genericos, ids, () => {
      const tipo = this.tipo(s.tipo);
      if (tipo.c === "generico" || tipo.c === "cualquiera" || tipo.c === "nada" || tipo.c === "sql") {
        if (tipo.c !== "cualquiera" || s.tipo.nombre === "Cualquiera") this.error(`No se puede ampliar ${describir(tipo)}`, s.tipo.pos, "Elige un tipo concreto, como Texto o Lista<Número>");
      }
      const libre = ids.findIndex((g) => !menciona(tipo, g));
      if (libre >= 0) this.error(`«${s.genericos[libre]}» no aparece en ${describir(tipo)}`, s.tipo.pos, "Si solo la usa un método, ponla en él: función f<T>(…)");
      s.js = [];
      const vistos = new Set<string>(), propios: Operador[] = [];
      const metodos = s.metodos.map((m) => {
        const nombre = m.nombre!, info = this.firma(m);
        if (vistos.has(nombre)) this.error(`«${m.original}» está repetido`, m.pos);
        else if (tieneMiembro(tipo, nombre)) this.error(`${describir(tipo)} ya tiene «${m.original}»`, m.pos, "Elige otro nombre: los métodos de un tipo no se pueden cambiar");
        vistos.add(nombre);
        const a: Ampliacion = { original: m.original!, tipo, genericos: ids, nombre, info, js: `$a${++this.nAmpliaciones}_${nombre}` };
        s.js!.push(a.js);
        this.ampliaciones.push(a);
        if (s.exportar) this.exporta.ampliaciones.push(a);
        return this.diferir(m, info, tipo);
      });
      return [...metodos, ...s.operadores.map((f) => {
        const o = this.operador(f, tipo, ids, `$a${++this.nAmpliaciones}_op`, false, propios);
        s.js!.push(o.js);
        propios.push(o);
        this.operadores.push(o);
        if (s.exportar) this.exporta.operadores.push(o);
        return this.diferirOperador(f, o);
      })];
    });
  }

  private operador(f: Funcion, tipo: Tipo, genericos: string[], js: string, metodo: boolean, hermanos: Operador[]): Operador {
    const info = this.firma(f), simbolo = f.nombre!.slice("operador ".length), [p] = info.params;
    const pos = f.pos;
    if (info.params.length > 1 || (!p && simbolo !== "-")) this.error(`El operador ${simbolo} recibe un solo valor`, pos, `Por ejemplo: operador ${simbolo}(otro: Número)`);
    else if (p && !f.params[0].tipo) this.error(`Indica el tipo de «${p.original}»`, f.params[0].pos, "Así Ñ sabe cuándo usar este operador");
    else if (f.params[0]?.defecto) this.error("El valor de un operador no puede omitirse", f.params[0].pos);
    else if (nativo(simbolo, tipo, p?.tipo)) this.error(`${describir(tipo)} ya tiene este operador`, pos, "Los operadores del lenguaje no se pueden cambiar");
    else if (hermanos.some((h) => h.simbolo === simbolo && h.info.params.length === info.params.length && (!p || iguales(h.info.params[0].tipo, p.tipo)))) this.error(`El operador ${simbolo} está repetido`, pos);
    return { simbolo, tipo, genericos, info, js, metodo };
  }
  private diferirOperador(f: Funcion, o: Operador): () => void {
    const revisar = this.diferir(f, o.info, o.tipo);
    return () => {
      revisar();
      if (o.info.retorno?.c === "nada") this.error(`El operador ${o.simbolo} tiene que devolver un valor`, f.pos);
    };
  }
  /** Busca un operador definido en Ñ para `a op b`, o para `-a` si no hay `der`. */
  private operarPropio(e: Extract<Expr, { k: "binario" | "unario" }>, a: Tipo, b?: Tipo, der?: Expr): Tipo | undefined {
    const suyos = a.c === "estructura" ? a.def.operadores : [];
    const sirven = [...suyos, ...this.operadores].filter((o) => o.simbolo === e.op && o.info.params.length === (der ? 1 : 0)).flatMap((o): { o: Operador; puntos: number; m: Map<string, Tipo>; param?: Tipo }[] => {
      const r = encaja(o.tipo, o.genericos, a);
      if (!r) return [];
      const puntos = r.puntos + (o.js.includes(".") ? 0 : PROPIO);
      if (!der) return [{ o, puntos, m: r.m, param: undefined }];
      const param = sustituir(sustituir(o.info.params[0].tipo, r.abrir), r.m), meta = param.c === "nulable" ? param.de : param;
      const literal = meta.c === "decimal" && b!.c === "numero" && esLiteral(der);
      if (asignable(b!, param) === "no" && !literal) return [];
      return [{ o, puntos: puntos + (iguales(b!, param) ? 8 : 0), m: r.m, param }];
    }).sort((x, y) => y.puntos - x.puntos);
    const [s] = sirven;
    if (!s) return undefined;
    if (sirven[1]?.puntos === s.puntos) this.error(`Hay varios operadores ${e.op} que sirven aquí`, e.pos, "Haz que sus tipos sean distintos, o usa un método");
    if (der) {
      const abierto = sustituir(s.o.info.params[0].tipo, new Map(s.o.genericos.map((g) => [g, { c: "generico", nombre: g, libre: true }])));
      deducir(abierto, b!, s.m);
      this.encajar(der, b!, s.param!, "este valor");
    }
    this.llama(s.o.info);
    e.propio = s.o;
    return cerrar(sustituir(this.retornoDe(s.o.info), new Map(s.o.genericos.map((g) => [g, s.m.get(g) ?? CUALQUIERA]))));
  }
  /** El método añadido que sirve para un valor de tipo `t`, y qué son ahí los genéricos del `ampliar`. */
  private ampliacionDe(t: Tipo, nombre: string, pos: Posicion): { a: Ampliacion; tipos: Map<string, Tipo> } | undefined {
    const sirven = this.ampliaciones.filter((a) => a.nombre === nombre).flatMap((a) => {
      const r = encaja(a.tipo, a.genericos, t);
      return r ? [{ a, puntos: r.puntos + (a.js.includes(".") ? 0 : PROPIO), tipos: new Map(a.genericos.map((g) => [g, r.m.get(g) ?? CUALQUIERA])) }] : [];
    }).sort((x, y) => y.puntos - x.puntos);
    if (sirven.length > 1 && sirven[0].puntos === sirven[1].puntos) this.error(`Hay varios métodos «${sirven[0].a.info.nombre}» para ${describir(t)}`, pos, "Cambia el nombre de uno, o usa solo uno de los módulos que lo añaden");
    return sirven[0];
  }
  private nombresAmpliados(t: Tipo): string[] {
    const previos = [...this.errores], r = [...new Set(this.ampliaciones.map((a) => a.nombre))].filter((n) => this.ampliacionDe(t, n, { linea: 0, columna: 0 }));
    this.errores = previos;
    return r;
  }

  /** Comprueba que la estructura tiene lo que prometen sus interfaces. */
  private cumplir(s: Extract<Sent, { k: "estructura" }>): (() => void)[] {
    const def = s.def!, despues: (() => void)[] = [], heredados = new Map<string, DefEstructura>();
    s.interfaces = [];
    for (const escrito of s.cumple) {
      const t = this.tipo(escrito);
      if (t.c === "cualquiera") continue;
      if (t.c !== "interfaz") { this.error(`«${describir(t)}» no es una interfaz`, escrito.pos, "Después de los dos puntos van las interfaces que cumple la estructura"); continue; }
      const i = t.def, falta: string[] = [];
      if (def.interfaces.has(i)) { this.error(`«${i.nombre}» está repetida`, escrito.pos); continue; }
      def.interfaces.set(i, t.args);
      const suyos = genericosDe(t);
      const m = escrito.modulo && this.ambito.buscar(escrito.modulo.nombre)?.tipo;
      s.interfaces.push((m?.c === "modulo" ? m.exporta.get(escrito.nombre) : this.ambito.buscar(escrito.nombre))!);
      for (const c of i.campos) {
        const mio = def.campos.find((x) => x.nombre === c.nombre);
        if (!mio) falta.push(`${c.original}: ${describir(sustituir(c.tipo, suyos))}`);
        else if (!iguales(mio.tipo, sustituir(c.tipo, suyos))) this.error(`En «${i.nombre}», «${c.original}» es ${describir(sustituir(c.tipo, suyos))}, no ${describir(mio.tipo)}`, s.campos.find((x) => x.nombre === c.nombre)!.pos);
      }
      for (const [n, suyo] of i.metodos) {
        const mio = s.metodos.find((x) => x.nombre === n);
        if (mio) {
          // Quien llama a través de la interfaz no sabe a cuál de todas: o se pausan todas, o ninguna.
          suyo.llamadas.add(mio.info!);
          mio.info!.llamadas.add(suyo);
          despues.push(() => this.compatible(mio, suyo, i, suyos));
        } else if (!suyo.conCuerpo) falta.push(`función ${suyo.nombre}(${suyo.params.map((p) => `${p.original}: ${describir(sustituir(p.tipo, suyos))}`).join(", ")})${suyo.retorno!.c === "nada" ? "" : `: ${describir(sustituir(suyo.retorno!, suyos))}`}`);
        else if (heredados.has(n)) this.error(`«${suyo.nombre}» viene de «${heredados.get(n)!.nombre}» y de «${i.nombre}»`, escrito.pos, `Escríbelo en «${s.original}» para dejar claro cuál usar`);
        else { heredados.set(n, i); def.metodos.set(n, suyo); }
      }
      if (falta.length) this.error(`A «${s.original}» le falta, para cumplir «${i.nombre}»: ${falta.join("; ")}`, s.pos);
    }
    return despues;
  }
  private compatible(mio: Funcion, suyo: InfoFuncion, i: DefEstructura, genericos: Map<string, Tipo>) {
    const info = mio.info!, en = `En «${i.nombre}», «${suyo.nombre}»`;
    if (info.genericos.length !== suyo.genericos.length) { this.error(`${en} lleva ${numeral(suyo.genericos.length, "tipo")} entre < >`, mio.pos); return; }
    const m = new Map(genericos);
    suyo.genericos.forEach((g, n) => m.set(g, { c: "generico", nombre: info.genericos[n] }));
    const sobra = info.params.slice(suyo.params.length).find((p) => !p.opcional);
    if (sobra) { this.error(`${en} no recibe «${sobra.original}»`, mio.pos, "Quítalo, o dale un valor por defecto"); return; }
    if (info.params.length < suyo.params.length) { this.error(`${en} también recibe «${suyo.params[info.params.length].original}»`, mio.pos); return; }
    suyo.params.forEach((p, n) => {
      const tipo = sustituir(p.tipo, m);
      if (asignable(tipo, info.params[n].tipo) === "no") this.error(`${en} recibe ${describir(tipo)}, no ${describir(info.params[n].tipo)}`, mio.params[n].pos);
      else if (p.opcional && !info.params[n].opcional) this.error(`${en} deja omitir «${p.original}»`, mio.params[n].pos, "Dale también aquí un valor por defecto");
    });
    const da = this.retornoDe(info), pide = sustituir(this.retornoDe(suyo), m);
    if (pide.c !== "nada" && asignable(da, pide) !== "si") this.error(`${en} devuelve ${describir(pide)}, no ${describir(da)}`, mio.pos);
  }

  private defecto(e: Expr, tipo: Tipo) {
    const previo = this.ctx;
    const info = crearInfo("valor por defecto");
    this.infos.push(info);
    this.defectos.push({ info, pos: e.pos });
    this.ctx = { info, retornos: [], bucles: 0 };
    this.valor(e, tipo, "el valor por defecto");
    this.ctx = previo;
  }

  private estructura(s: Extract<Sent, { k: "estructura" | "interfaz" }>): (() => void)[] {
    const def = s.def!, este: Tipo = { c: s.k, def, args: def.genericos.map((nombre) => ({ c: "generico", nombre })) };
    const vistos = new Set<string>();
    const repetido = (n: { nombre: string; original: string; pos: Posicion }) => {
      if (vistos.has(n.nombre)) this.error(`«${s.original}» ya tiene «${n.original}»`, n.pos);
      vistos.add(n.nombre);
    };
    for (const c of s.campos) {
      repetido(c);
      def.campos.push({ nombre: c.nombre, original: c.original, tipo: this.tipo(c.tipo), opcional: !!c.defecto, lugar: this.lugar(c.pos) });
    }
    const pendientes = s.metodos.map((m) => {
      repetido({ nombre: m.nombre!, original: m.original!, pos: m.pos });
      const info = this.firma(m);
      this.anotarFuncion({ original: m.original!, pos: m.pos }, info);
      // Un método de interfaz sin cuerpo no está en JavaScript: lo pone cada estructura.
      if (s.k === "interfaz") info.nativa = false;
      def.metodos.set(m.nombre!, info);
      return m.cuerpo ? this.diferir(m, info, este) : () => {};
    });
    if (s.k === "estructura") s.operadores.forEach((f, i) => {
      const menor = f.nombre === "operador <";
      const o = this.operador(f, este, def.genericos, menor ? "$menor" : `$op${i}`, true, def.operadores);
      def.operadores.push(o);
      pendientes.push(this.diferirOperador(f, o));
      if (!menor) return;
      this.inmediatas.push({ info: o.info, pos: f.pos, que: "El operador <" });
      if (o.info.params[0] && f.params[0].tipo && !iguales(o.info.params[0].tipo, este)) this.error(`El operador < compara con ${describir(este)}, no con ${describir(o.info.params[0].tipo)}`, f.params[0].pos);
      pendientes.push(() => { if (asignable(this.retornoDe(o.info), LOGICO) !== "si") this.error("El operador < tiene que devolver Lógico", f.pos); });
    });
    const escrito = s.metodos.find((m) => m.nombre === "a_texto" && m.cuerpo);
    if (escrito) {
      // Es como se escribe el valor en mostrar("{x}"), así que no puede ser cualquier cosa.
      this.inmediatas.push({ info: escrito.info!, pos: escrito.pos, que: "«a_texto»" });
      pendientes.push(() => {
        if (escrito.params.some((p) => !p.defecto) || asignable(this.retornoDe(escrito.info!), TEXTO) !== "si") this.error("«a_texto» no recibe nada y devuelve Texto", escrito.pos, "Ñ lo usa para escribir el valor. Para otra cosa, elige otro nombre");
      });
    }
    if (s.k === "estructura" && s.desde) {
      const f = s.desde, info = def.desde = this.firma(f);
      this.inmediatas.push({ info, pos: f.pos, que: "«desde»" });
      if (def.genericos.length) this.error("Una estructura con genéricos no puede tener «desde»", f.pos);
      if (info.params.length !== 1 || !iguales(info.params[0].tipo, TEXTO)) this.error("«desde» recibe un solo valor, de tipo Texto", f.pos, `Escribe: desde(texto: Texto): ${s.original} { … }`);
      if (!escrito) this.error("Para tener «desde» hace falta también «a_texto»", f.pos, "Así el valor se puede guardar como texto y volver a leerlo");
      pendientes.push(this.diferir(f, info), () => { if (asignable(this.retornoDe(info), este) !== "si") this.error(`«desde» tiene que devolver ${s.original}`, f.pos); });
    }
    return [() => {
      this.ambito = new Ambito(this.ambito);
      s.campos.forEach((c, i) => { if (c.defecto) this.defecto(c.defecto, def.campos[i].tipo); });
      this.ambito = this.ambito.padre!;
    }, ...pendientes];
  }

  private casos(s: Extract<Sent, { k: "enumeracion" }>) {
    const { casos } = s.enumeracion!;
    if (!s.casos.length) this.error(`«${s.original}» necesita al menos un caso`, s.pos);
    for (const c of s.casos) {
      if (casos.has(c.nombre)) this.error(`«${s.original}» ya tiene «${c.original}»`, c.pos);
      for (const p of c.campos) if (p.defecto) this.error("Los datos de un caso no pueden tener valor por defecto", p.pos);
      casos.set(c.nombre, { lugar: this.lugar(c.pos), original: c.original, campos: c.campos.map((p) => ({ nombre: p.nombre, original: p.original, tipo: this.tipo(p.tipo), opcional: false })) });
    }
  }

  /**
   * Revisa un `según`. Con una enumeración tienen que estar todos los casos, para que al
   * añadir uno nuevo el compilador señale dónde falta tratarlo.
   */
  private segun(s: Segun, rama: (r: Rama) => void, obligaSino: boolean) {
    const t = this.expr(s.valor);
    if (t.c === "nada" || t.c === "modulo") this.error("Esto no es un valor", s.valor.pos);
    const base = sinNulo(t), casos = base.c === "enumeracion" ? base.def.casos : undefined;
    const vistos = new Set<string>();
    const sujeto = s.valor.k === "nombre" || s.valor.k === "este" ? s.valor.sim : undefined;
    const visto = (clave: string, que: string, r: Rama, p: Patron) => {
      if (vistos.has(clave)) this.error(`El caso ${que} ya está tratado antes`, p.pos);
      if (!r.guarda) vistos.add(clave);
    };
    const una = (r: Rama, esNulo: boolean) => {
      this.ambito = new Ambito(this.ambito);
      const [unico] = r.patrones, concreta = r.patrones.length === 1 && unico.k === "caso" ? unico.estructura?.def : undefined;
      const sabido: Tipo = concreta ? this.concretar(concreta, base) : base, suyos = genericosDe(sabido);
      if (sujeto && !esNulo && sabido !== t) this.estrechar([[sujeto, sabido]], [r.guarda, r.cuerpo, r.valor]);
      for (const p of r.patrones) {
        if (p.k !== "caso" || !p.vars || r.patrones.length > 1) continue;
        const campos = casos?.get(p.nombre)?.campos ?? p.estructura?.def!.campos ?? [];
        p.vars.forEach((v, i) => { if (v.nombre !== "_") v.sim = this.declarar(v, campos[i] ? sustituir(campos[i].tipo, suyos) : CUALQUIERA, "constante"); });
      }
      if (r.guarda) this.condicion(r.guarda);
      rama(r);
      this.ambito = this.ambito.padre!;
    };
    for (const r of s.ramas) {
      for (const p of r.patrones) {
        if (p.k === "rango") {
          if (base.c !== "numero" && base.c !== "decimal") this.error(`Un rango no sirve para ${describir(t)}`, p.pos);
          else { this.valor(p.desde, base, "el inicio del rango"); this.valor(p.hasta, base, "el final del rango"); }
        } else if (p.k === "caso" && p.nombre === "_" && !p.vars) {
          if (!r.guarda) this.error("Para todos los demás casos usa «sino»", p.pos);
        } else if (p.k === "caso" && casos) {
          const c = casos.get(p.nombre);
          if (this.esMarca(p.nombre) && base.c === "enumeracion") this.sugerirCasos(base.def);
          if (c && base.c === "enumeracion") this.anotarCaso(p, base.def, c);
          if (!c) { this.error(`«${describir(base)}» no tiene el caso «${p.original}»`, p.pos, this.quiza(p.nombre, casos.keys())); continue; }
          visto(p.nombre, `«${c.original}»`, r, p);
          if (!p.vars) continue;
          if (!c.campos.length) this.error(`«${c.original}» no lleva datos`, p.pos, "Quita los paréntesis");
          else if (p.vars.length !== c.campos.length) this.error(`«${c.original}» lleva ${numeral(c.campos.length, "dato")}: ${c.campos.map((x) => x.original).join(", ")}`, p.pos, "Usa _ para los que no necesites");
          if (r.patrones.length > 1 && p.vars.some((v) => v.nombre !== "_")) this.error("Con varios casos juntos no se pueden usar sus datos", p.pos, "Sepáralos, o usa _");
        } else if (p.k === "caso" && (base.c === "interfaz" || base.c === "cualquiera") && this.ambito.buscar(p.nombre)?.def?.nativa === false) {
          const e = p.estructura = this.ambito.buscar(p.nombre)!, n = e.def!.campos.length;
          if (base.c === "interfaz" && !e.def!.interfaces.has(base.def)) this.error(`«${e.original}» no cumple «${base.def.nombre}», así que nunca será este caso`, p.pos);
          visto(p.nombre, `«${e.original}»`, r, p);
          if (p.vars && p.vars.length !== n) this.error(`«${e.original}» tiene ${numeral(n, "campo")}: ${e.def!.campos.map((x) => x.original).join(", ")}`, p.pos, "Usa _ para los que no necesites, o quita los paréntesis");
          if (r.patrones.length > 1 && p.vars?.some((v) => v.nombre !== "_")) this.error("Con varios casos juntos no se pueden usar sus datos", p.pos, "Sepáralos, o usa _");
        } else {
          if (p.k === "caso") {
            if (p.vars) { this.error(`«${p.original}» no es un caso: esto es ${describir(t)}`, p.pos); continue; }
            p.valor = { k: "nombre", pos: p.pos, nombre: p.nombre, original: p.original };
          }
          const v = p.valor!, tv = this.expr(v);
          if (v.k === "nombre" && v.sim && v.sim.clase !== "constante") this.error(`«${v.original}» no es una constante`, p.pos, `Para usar una variable, ponla en una condición: _ si … == ${v.original} => …`);
          if (v.k === "nulo") {
            if (t.c !== "nulable" && t.c !== "cualquiera") this.error("Esto nunca es nulo", p.pos);
            visto("nulo", "nulo", r, p);
          } else {
            if (tv.c !== "cualquiera" && t.c !== "cualquiera") this.encajar(v, tv, base, "este caso");
            if (v.k === "logico") visto(String(v.valor), v.valor ? "verdadero" : "falso", r, p);
            else if (v.k === "numero") visto(`n${Number(v.valor)}`, v.valor, r, p);
            else if (v.k === "texto" && v.partes.every((x) => typeof x === "string")) visto(`t${v.partes.join("")}`, `"${v.partes.join("")}"`, r, p);
          }
        }
      }
      una(r, r.patrones.some((p) => p.k === "valor" && p.valor.k === "nulo"));
    }
    if (s.sino) una(s.sino, !vistos.has("nulo"));

    const todos: [string, string][] = casos ? [...casos].map(([n, c]) => [n, `«${c.original}»`]) : base.c === "logico" ? [["verdadero", "verdadero"], ["falso", "falso"]] : [];
    if (base.c === "logico") todos.forEach((x) => { x[0] = String(x[0] === "verdadero"); });
    if (t.c === "nulable") todos.push(["nulo", "nulo"]);
    const cerrado = !!casos || base.c === "logico";
    const faltan = todos.filter(([n]) => !vistos.has(n)).map(([, n]) => n);
    s.completo = !!s.sino || (cerrado && !faltan.length);
    if (s.completo) return;
    if (casos || (obligaSino && cerrado)) this.error(`Este «según» no trata ${faltan.join(", ")}`, s.pos, "Añade esos casos, o «sino» para todos los demás");
    else if (obligaSino) this.error("Este «según» puede quedarse sin valor", s.pos, "Añade un caso «sino»");
  }

  /** Al saber que un Fuente<Número> es una Caja, se sabe que es una Caja<Número>. */
  private concretar(def: DefEstructura, base: Tipo): Tipo {
    const abierto: Tipo = { c: "estructura", def, args: def.genericos.map((nombre) => ({ c: "generico", nombre, libre: true })) };
    const m = new Map<string, Tipo>();
    if (base.c === "interfaz") argsDeInterfaz(abierto, base.def)?.forEach((x, i) => deducir(x, base.args[i], m));
    return cerrar(sustituir(abierto, m));
  }

  /** La enumeración que nombra `e`, si nombra una: `Estado` o `modulo.Estado`. */
  private enumeracionDe(e: Expr): DefEnumeracion | undefined {
    if (e.k === "nombre") {
      const s = this.ambito.buscar(e.nombre);
      if (s?.enumeracion) e.sim = s;
      return s?.enumeracion;
    }
    if (e.k !== "miembro" || e.obj.k !== "nombre" || this.ambito.buscar(e.obj.nombre)?.clase !== "modulo") return undefined;
    const t = this.expr(e.obj), s = t.c === "modulo" ? t.exporta.get(e.nombre) : undefined;
    if (s?.enumeracion) e.sim = s;
    return s?.enumeracion;
  }
  /** La estructura que nombra `e`, si nombra una: `Fecha` o `modulo.Fecha`. */
  private estructuraDe(e: Expr): DefEstructura | undefined {
    const m = e.k === "miembro" && e.obj.k === "nombre" ? this.ambito.buscar(e.obj.nombre)?.tipo : undefined;
    const s = e.k === "nombre" ? this.ambito.buscar(e.nombre) : e.k === "miembro" && m?.c === "modulo" ? m.exporta.get(e.nombre) : undefined;
    if (s?.def && (e.k === "nombre" || e.k === "miembro")) e.sim = s;
    return s?.def;
  }
  private anotarCaso(n: { original: string; pos: Posicion }, def: DefEnumeracion, c: { original: string; campos: ParametroTipo[]; lugar?: Lugar }) {
    this.anotar(n, () => `${def.nombre}.${c.original}${c.campos.length ? `(${c.campos.map((p) => `${p.original}: ${describir(p.tipo)}`).join(", ")})` : ""}`, c.lugar);
  }
  private casoDe(def: DefEnumeracion, e: Extract<Expr, { k: "miembro" }>) {
    const c = def.casos.get(e.nombre);
    if (this.esMarca(e.nombre)) this.sugerirCasos(def);
    if (c) this.anotarCaso(e, def, c);
    if (!c) this.error(`«${def.nombre}» no tiene el caso «${e.original}»`, e.pos, this.quiza(e.nombre, def.casos.keys()));
    return c;
  }

  private sentencia(s: Sent, siguen: Sent[]) {
    switch (s.k) {
      case "declarar": {
        if (this.nativo) {
          s.sim = this.declarar(s, this.tipo(s.tipo), "constante", { doc: this.comentario(s.pos) });
          this.exporta.set(s.nombre, s.sim);
          return;
        }
        const escrito = s.tipo && this.tipo(s.tipo);
        const t = this.valor(s.valor, escrito, `«${s.original}»`);
        const v = s.valor;
        const info = s.constante ? (v.k === "funcion" ? v.info : v.k === "nombre" ? v.sim?.info : undefined) : undefined;
        s.sim = this.declarar(s, escrito ?? (t.c === "nulo" ? CUALQUIERA : t), s.constante ? "constante" : "variable", { info, doc: this.comentario(s.pos) });
        if (s.exportar) this.exporta.set(s.nombre, s.sim);
        return;
      }
      case "separar": {
        const t = this.valor(s.valor, undefined, "este valor");
        this.separar(s.destino, t, s.constante ? "constante" : "variable");
        return;
      }
      case "asignar_varias": {
        const ts = s.destinos.map((d) => this.destinoNombre(d) ?? CUALQUIERA);
        const repetido = s.destinos.find((d, i) => s.destinos.findIndex((x) => x.nombre === d.nombre) < i);
        if (repetido) this.error(`«${repetido.original}» está repetida`, repetido.pos);
        this.valor(s.valor, { c: "tupla", partes: ts }, "este valor");
        return;
      }
      case "asignar": return this.asignar(s);
      case "expresion": {
        const e = s.expr;
        const t = this.expr(e);
        if (e.k === "binario" && e.op === "==") this.error("Esta comparación no hace nada", s.pos, "Para guardar un valor se usa un solo =");
        else if (e.k === "nombre" && t.c === "funcion") this.error(`Para llamar a «${e.original}» faltan los paréntesis`, s.pos, `Escribe ${e.original}()`);
        return;
      }
      case "si": {
        this.condicion(s.cond);
        const si = this.hechos(s.cond, true), no = this.hechos(s.cond, false);
        this.bloque(s.siSi, () => this.estrechar(si, s.siSi));
        if (s.siNo) this.bloque(s.siNo, () => this.estrechar(no, s.siNo!));
        if (siempreSale(s.siSi)) this.estrechar(no, siguen);
        return;
      }
      case "segun": return this.segun(s, (r) => this.bloque(r.cuerpo!), false);
      case "mientras":
        this.condicion(s.cond);
        return this.bucle(s.cuerpo, () => this.estrechar(this.hechos(s.cond, true), s.cuerpo));
      case "repetir":
        this.valor(s.veces, NUMERO, "las veces que se repite");
        return this.bucle(s.cuerpo);
      case "para": {
        const t = this.expr(s.en);
        let clave: Tipo = NUMERO, de: Tipo = CUALQUIERA;
        if (t.c === "lista" || t.c === "secuencia") de = t.de;
        else if (t.c === "texto") de = TEXTO;
        else if (t.c === "mapa") { clave = TEXTO; de = s.vars.length === 1 ? TEXTO : t.de; }
        else if (t.c === "cualquiera") clave = CUALQUIERA;
        else this.error(`No se puede recorrer un valor de tipo ${describir(t)}`, s.en.pos, t.c === "numero" ? "Para contar, usa un rango: para i en 1..10" : t.c === "nulable" ? "Puede ser nulo: compruébalo antes" : undefined);
        return this.bucle(s.cuerpo, () => {
          if (s.vars.length === 2) s.vars[0].sim = this.declarar(s.vars[0], clave, "constante");
          s.vars.at(-1)!.sim = this.declarar(s.vars.at(-1)!, de, "constante");
        });
      }
      case "devolver": {
        const c = this.ctx;
        if (c.info.nombre === "el programa") { this.error("«devolver» solo se usa dentro de una función", s.pos); if (s.valor) this.expr(s.valor); return; }
        if (c.info.produce) {
          if (s.valor) { this.expr(s.valor); this.error("Una función que usa «producir» no devuelve un valor", s.pos, "Para terminar la secuencia, escribe solo «devolver»"); }
          return;
        }
        if (c.ignoraRetorno) { if (s.valor) this.expr(s.valor); return; }
        if (!s.valor) {
          if (c.declarado && c.declarado.c !== "nada" && c.declarado.c !== "cualquiera") this.error(`Aquí hay que devolver ${describir(c.declarado)}`, s.pos);
          c.retornos.push(c.retornos.length && c.retornos[0].c !== "nada" ? NULO : NADA);
          return;
        }
        if (c.declarado?.c === "nada") { this.error(`«${c.info.nombre}» no devuelve nada`, s.pos, "Indica lo que devuelve después de los paréntesis: función f(): Número"); this.expr(s.valor); return; }
        const esperado = c.declarado;
        // `x => f(x)` vale aunque f no devuelva nada.
        const t = esperado ? this.valor(s.valor, esperado, "lo que devuelve la función") : this.expr(s.valor);
        c.retornos.push(t);
        return;
      }
      case "romper": case "continuar":
        if (!this.ctx.bucles) this.error(`«${s.k}» solo se usa dentro de un bucle`, s.pos);
        return;
      case "producir": {
        const c = this.ctx, de = c.declarado?.c === "secuencia" ? c.declarado.de : undefined;
        if (!c.info.produce) { this.error("«producir» solo se usa dentro de una función", s.pos); this.expr(s.valor); return; }
        c.retornos.push(this.valor(s.valor, de, "lo que se produce"));
        return;
      }
      case "lanzar": {
        this.lanza(s);
        return;
      }
      case "intentar":
        this.bloque(s.cuerpo);
        if (s.captura) this.bloque(s.captura, () => {
          if (s.error) s.error.sim = this.declarar(s.error, { c: "estructura", def: globales().get("Error")!.def!, args: [] }, "constante");
        });
        if (s.finalmente) this.bloque(s.finalmente);
        return;
    }
  }
  private bucle(cuerpo: Sent[], preparar?: () => void) {
    this.ctx.bucles++;
    this.bloque(cuerpo, preparar);
    this.ctx.bucles--;
  }
  private condicion(e: Expr) {
    const t = this.expr(e);
    const r = asignable(t, LOGICO);
    if (r === "comprobar") e.conv = { c: "comprobar", a: LOGICO };
    else if (r === "no") {
      this.error(`La condición tiene que ser verdadero o falso, pero es ${describir(t)}`, e.pos,
        t.c === "nulable" ? "Compara con nulo: … != nulo" : t.c === "lista" || t.c === "texto" ? "Compara su longitud: ….longitud() > 0" : t.c === "numero" ? "Compara el número: … != 0" : undefined);
    }
  }

  /** Crea una variable para cada parte de un valor de tipo `t`. */
  private separar(d: Destino, t: Tipo, clase: "constante" | "variable"): void {
    d.tipo = t;
    if (d.k === "nombre") {
      if (d.a.nombre !== "_") d.a.sim = this.declarar(d.a, t.c === "nulo" ? CUALQUIERA : t, clase);
      return;
    }
    const que = { tupla: "una tupla", lista: "una lista", campos: "una estructura" }[d.k];
    const no = (pista?: string) => {
      this.error(`Esto se separa como ${que}, pero es ${describir(t)}`, d.pos, t.c === "nulable" ? "Puede ser nulo: compruébalo antes" : pista);
      for (const x of [...d.partes.map((p) => ("a" in p && "campo" in p ? p.a : p as Destino)), ...(d.k === "lista" && d.resto ? [d.resto] : [])]) this.separar(x, CUALQUIERA, clase);
    };
    if (d.k === "tupla") {
      if (t.c !== "tupla" && t.c !== "cualquiera") return no(t.c === "lista" ? "Para una lista se usan corchetes: [a, b]" : undefined);
      if (t.c === "tupla" && t.partes.length !== d.partes.length) this.error(`La tupla tiene ${t.partes.length} valores, y aquí hay ${numeral(d.partes.length, "nombre")}`, d.pos, "Usa _ para los que no necesites");
      d.partes.forEach((p, i) => this.separar(p, (t.c === "tupla" ? t.partes[i] : undefined) ?? CUALQUIERA, clase));
    } else if (d.k === "lista") {
      if (t.c !== "lista" && t.c !== "cualquiera") return no(t.c === "tupla" ? "Para una tupla se usan paréntesis: (a, b)" : t.c === "secuencia" ? "Conviértela antes con a_lista()" : undefined);
      for (const p of d.partes) this.separar(p, t.c === "lista" ? t.de : CUALQUIERA, clase);
      if (d.resto) this.separar(d.resto, t, clase);
    } else {
      if (t.c !== "estructura" && t.c !== "interfaz" && t.c !== "cualquiera") return no(t.c === "mapa" ? "De un mapa se lee cada clave: mapa[\"clave\"]" : undefined);
      for (const { campo, a } of d.partes) {
        const c = "def" in t ? t.def.campos.find((x) => x.nombre === campo.nombre) : undefined;
        if ("def" in t && !c) this.error(`«${t.def.nombre}» no tiene el campo «${campo.original}»`, campo.pos, this.quiza(campo.nombre, t.def.campos.map((x) => x.nombre)));
        this.separar(a, c ? sustituir(c.tipo, genericosDe(t)) : CUALQUIERA, clase);
      }
    }
  }

  /** Comprueba que se puede dar otro valor a `d` y devuelve su tipo. */
  private destinoNombre(d: Extract<Expr, { k: "nombre" }>): Tipo | undefined {
    const sim = this.ambito.buscar(d.nombre);
    if (!sim) {
      this.error(`No existe «${d.original}»`, d.pos, this.quiza(d.nombre, this.ambito.nombres()) ?? `Para crearla: variable ${d.original} = …`);
      return undefined;
    }
    if (sim.clase !== "variable") {
      const que = { constante: "una constante", funcion: "una función", estructura: "una estructura", interfaz: "una interfaz", enumeracion: "una enumeración", modulo: "un módulo", variable: "" }[sim.clase];
      this.error(`«${d.original}» es ${que} y no se puede cambiar`, d.pos, sim.clase === "constante" ? "Declárala con «variable»" : undefined);
    }
    d.sim = sim;
    return d.tipo = sim.tipo;
  }

  private asignar(s: Extract<Sent, { k: "asignar" }>) {
    const d = s.destino;
    let t: Tipo;
    if (d.k === "nombre") {
      const suyo = this.destinoNombre(d);
      if (!suyo) { this.expr(s.valor); return; }
      t = suyo;
    } else {
      t = this.expr(d);
      if (d.k === "indice" && d.obj.tipo?.c === "texto") this.error("Los textos no se pueden modificar", d.pos, "Crea otro con reemplazar()");
      if (d.k === "indice" && d.obj.tipo?.c === "tupla") this.error("Una tupla no se puede modificar", d.pos, "Crea otra con los valores nuevos");
      if (d.k === "miembro" && d.obj.tipo?.c === "modulo") this.error("No se puede cambiar lo que hay en un módulo", d.pos);
    }
    if (s.op === "=") { this.valor(s.valor, t, "este valor"); return; }
    s.suma = { k: "binario", pos: s.pos, op: s.op[0], izq: d, der: s.valor };
    if (d.k !== "nombre") delete d.conv;
    const r = this.operar(s.suma, d.k === "nombre" ? this.ambito.estrecho(d.sim!) ?? t : t, this.expr(s.valor));
    this.encajar(s.suma, r, t, "este valor");
  }

  // ── Lo que se sabe tras comprobar una condición ──────────────

  private hechos(e: Expr, cierto: boolean): [Simbolo, Tipo][] {
    if (e.k === "unario" && e.op === "no") return this.hechos(e.expr, !cierto);
    if (e.k !== "binario") return [];
    if ((e.op === "y" && cierto) || (e.op === "o" && !cierto)) return [...this.hechos(e.izq, cierto), ...this.hechos(e.der, cierto)];
    if (e.op !== (cierto ? "!=" : "==")) return [];
    const n = e.der.k === "nulo" ? e.izq : e.izq.k === "nulo" ? e.der : undefined;
    return (n?.k === "nombre" || n?.k === "este") && n.sim && n.tipo?.c === "nulable" ? [[n.sim, n.tipo.de]] : [];
  }
  private estrechar(hechos: [Simbolo, Tipo][], zona: unknown) {
    for (const [s, t] of hechos) if (s.clase !== "variable" || !asigna(zona, s.nombre)) this.ambito.estrechos.set(s, t);
  }

  // ── Expresiones ──────────────────────────────────────────────

  /** Revisa `e` y comprueba que sirve donde se espera `tipo`. */
  private valor(e: Expr, tipo: Tipo | undefined, que: string): Tipo {
    const t = this.expr(e, tipo);
    if (!tipo) {
      if (t.c === "nada") return this.error(`${que[0].toUpperCase() + que.slice(1)} no puede ser esto: no devuelve ningún valor`, e.pos);
      if (t.c === "modulo") return this.error("Un módulo no es un valor", e.pos);
      return t;
    }
    this.encajar(e, t, tipo, que);
    return tipo;
  }
  private encajar(e: Expr, t: Tipo, tipo: Tipo, que: string) {
    const meta = tipo.c === "nulable" ? tipo.de : tipo;
    if (meta.c === "decimal" && t.c === "numero" && esLiteral(e)) { e.conv = { c: "decimal" }; return; }
    if (meta.c === "sql" && e.k === "texto") { e.conv = { c: "sql" }; return; }
    const r = asignable(t, tipo);
    if (r === "si") return;
    if (r === "comprobar") { e.conv = { c: "comprobar", a: cerrar(tipo) }; return; }
    let pista: string | undefined;
    if (t.c === "nulable" && asignable(t.de, tipo) !== "no") pista = "Puede ser nulo: compruébalo antes con «si … != nulo», o da una alternativa con ??";
    else if (meta.c === "decimal" && t.c === "numero") pista = "Conviértelo con Decimal(…)";
    else if (meta.c === "texto" && t.c !== "nada") pista = 'Conviértelo con Texto(…) o ponlo dentro de un texto: "{…}"';
    else if (meta.c === "numero" && (t.c === "texto" || t.c === "decimal")) pista = "Conviértelo con Número(…)";
    else if (meta.c === "sql") pista = "Escribe la consulta entre comillas aquí mismo: así los valores viajan seguros";
    this.error(`${que[0].toUpperCase() + que.slice(1)} tiene que ser ${describir(tipo)}, pero es ${describir(t)}`, e.pos, pista);
  }

  private expr(e: Expr, esperado?: Tipo): Tipo {
    const t = this.deducirTipo(e, esperado);
    e.tipo = t;
    if ((e.k === "nombre" || e.k === "miembro") && e.sim) {
      const s = e.sim;
      // Si aquí se sabe algo más concreto, como que no es nulo, se enseña eso.
      if (tipoDe(s) || s.info || s.clase === "modulo" || t === s.tipo) this.anotarSimbolo(e, s);
      else this.anotar(e, () => `${s.clase} ${s.original}: ${describir(t)}`, s.lugar, s.doc);
    }
    return t;
  }

  private lanza(e: { valor: Expr }) {
    const t = this.expr(e.valor);
    if (t.c !== "texto" && t.c !== "cualquiera" && !(t.c === "estructura" && t.def.id === "global#Error")) {
      this.error(`No se puede lanzar un valor de tipo ${describir(t)}`, e.valor.pos, 'Por ejemplo: lanzar "No hay stock"');
    }
  }
  /** Una de las salidas de `si … entonces … sino` o de `según`: si se espera algo que puede ser nulo, una sola puede serlo. Sin tipo si lanza un error. */
  private salida(e: Expr, meta: Tipo | undefined, puedeSerNulo: boolean): Tipo | undefined {
    if (e.k === "lanzar") { this.lanza(e); e.tipo = CUALQUIERA; return undefined; }
    if (meta && tieneLibres(meta)) meta = undefined;
    if (!meta || !puedeSerNulo) return this.valor(e, meta, "este valor");
    const t = this.expr(e, nulable(meta));
    if (t.c === "nulo") return t;
    const tipo = t.c === "nulable" ? nulable(meta) : meta;
    this.encajar(e, t, tipo, "este valor");
    return tipo;
  }

  private deducirTipo(e: Expr, esperado?: Tipo): Tipo {
    const puedeSerNulo = esperado?.c === "nulable";
    if (esperado?.c === "nulable") esperado = esperado.de;
    switch (e.k) {
      case "numero": return NUMERO;
      case "logico": return LOGICO;
      case "nulo": return NULO;
      case "texto":
        for (const p of e.partes) if (typeof p !== "string") this.valor(p, undefined, "lo que hay entre llaves");
        return TEXTO;
      case "este":
        if (!this.ctx.este) return this.error("«este» solo se usa en los métodos de una estructura o de una interfaz", e.pos);
        e.sim = ESTE;
        return this.ambito.estrecho(ESTE) ?? this.ctx.este;
      case "nombre": {
        const s = this.ambito.buscar(e.nombre);
        if (this.esMarca(e.nombre)) this.sugerirAmbito();
        if (!s) {
          if (Object.hasOwn(SIMPLES, e.nombre)) return this.error(`«${e.original}» es un tipo`, e.pos, `Para convertir un valor: ${e.original}(…)`);
          return this.error(`No existe «${e.original}»`, e.pos, this.quiza(e.nombre, this.ambito.nombres()));
        }
        if (s.clase === "estructura") return this.error(`Para crear «${e.original}» faltan los paréntesis`, e.pos, `Escribe ${e.original}(…)`);
        if (s.interfaz) return this.error(`«${e.original}» es una interfaz, no un valor`, e.pos, "Crea una estructura que la cumpla");
        if (s.enumeracion) return this.error(`«${e.original}» es una enumeración`, e.pos, `Elige uno de sus casos: ${e.original}.${[...s.enumeracion.casos.values()][0]?.original ?? "…"}`);
        e.sim = s;
        if (s.info) { this.retornoDe(s.info); return this.tipoFuncion(s.info); }
        return this.ambito.estrecho(s) ?? s.tipo;
      }
      case "lista": {
        const de = (esperado?.c === "lista" || esperado?.c === "secuencia") && !tieneLibres(esperado.de) ? esperado.de : undefined;
        if (de) { for (const x of e.elementos) this.valor(x, de, "cada elemento"); return lista(de); }
        const ts = e.elementos.map((x) => this.valor(x, undefined, "un elemento"));
        return lista(ts.length ? ts.reduce(unir) : CUALQUIERA);
      }
      case "tupla": {
        const ps = esperado?.c === "tupla" && esperado.partes.length === e.partes.length ? esperado.partes : undefined;
        return { c: "tupla", partes: e.partes.map((x, i) => this.valor(x, ps && !tieneLibres(ps[i]) ? ps[i] : undefined, "este valor")) };
      }
      case "mapa": {
        const de = esperado?.c === "mapa" && !tieneLibres(esperado.de) ? esperado.de : undefined;
        if (de) { for (const p of e.pares) this.valor(p.valor, de, `«${p.clave}»`); return { c: "mapa", de }; }
        const ts = e.pares.map((p) => this.valor(p.valor, undefined, `«${p.clave}»`));
        return { c: "mapa", de: ts.length ? ts.reduce(unir) : CUALQUIERA };
      }
      case "unario": {
        if (e.op === "no") { this.condicion(e.expr); return LOGICO; }
        const t = this.expr(e.expr);
        if (t.c === "numero" || t.c === "decimal" || t.c === "cualquiera") return t;
        return this.operarPropio(e, t) ?? this.error(`No se puede cambiar el signo de ${describir(t)}`, e.pos, "args" in t ? "Puedes definirlo: operador -() { … }" : undefined);
      }
      case "binario": {
        if (e.op === "y" || e.op === "o") {
          this.condicion(e.izq);
          this.ambito = new Ambito(this.ambito);
          this.estrechar(this.hechos(e.izq, e.op === "y"), e.der);
          this.condicion(e.der);
          this.ambito = this.ambito.padre!;
          return LOGICO;
        }
        const a = this.expr(e.izq);
        if (e.op === "??") {
          const base = a.c === "nulable" ? a.de : a;
          if (e.der.k === "lanzar") {
            if (a.c !== "nulable" && a.c !== "cualquiera") this.error(a.c === "nulo" ? "Esto siempre es nulo" : "Esto nunca es nulo, así que ?? no hace falta", e.pos);
            this.salida(e.der, undefined, false);
            return base;
          }
          if (a.c === "cualquiera" || a.c === "nulo") return unir(a, this.expr(e.der)).c === "nulable" ? CUALQUIERA : a.c === "nulo" ? e.der.tipo! : CUALQUIERA;
          if (a.c !== "nulable") this.error("Esto nunca es nulo, así que ?? no hace falta", e.pos);
          const b = this.expr(e.der, base);
          if (esperado?.c === "cualquiera" && asignable(b, base) === "no") return CUALQUIERA;
          if (b.c === "nulo" || b.c === "nulable") { this.encajar(e.der, b, a, "la alternativa"); return a; }
          this.encajar(e.der, b, base, "la alternativa");
          return base;
        }
        return this.operar(e, a, this.expr(e.der));
      }
      case "rango":
        this.valor(e.desde, NUMERO, "el inicio del rango");
        this.valor(e.hasta, NUMERO, "el final del rango");
        return lista(NUMERO);
      case "elegir": {
        this.condicion(e.cond);
        const rama = (x: Expr, cierto: boolean) => {
          this.ambito = new Ambito(this.ambito);
          this.estrechar(this.hechos(e.cond, cierto), x);
          const t = this.salida(x, esperado, puedeSerNulo);
          this.ambito = this.ambito.padre!;
          return t;
        };
        const a = rama(e.siSi, true), b = rama(e.siNo, false);
        return a && b ? unir(a, b) : a ?? b ?? CUALQUIERA;
      }
      case "segun": {
        // Se traduce a una función aparte, que se pausa si lo hace alguna de sus ramas.
        const info = e.info = crearInfo("según"), ctx = this.ctx;
        this.infos.push(info);
        ctx.info.llamadas.add(info);
        this.ctx = { ...ctx, info };
        const ts: Tipo[] = [];
        this.segun(e, (r) => { const t = this.salida(r.valor!, esperado, puedeSerNulo); if (t) ts.push(t); }, true);
        this.ctx = ctx;
        return ts.length ? ts.reduce(unir) : CUALQUIERA;
      }
      case "miembro": return this.miembro(e, esperado);
      case "hueco": return e.es!;
      case "lanzar": return this.error("«lanzar» no es un valor", e.pos);
      case "quizas": {
        const t = this.expr(e.obj);
        if (t.c === "nulo") return this.error("Esto siempre es nulo", e.pos);
        if (t.c !== "nulable" && t.c !== "cualquiera") this.error("Esto nunca es nulo, así que basta con un punto", e.pos);
        e.hueco.es = sinNulo(t);
        // Como «según», se traduce a una función aparte, que se pausa si lo hace algo de lo que sigue.
        const info = e.info = crearInfo("?."), ctx = this.ctx;
        this.infos.push(info);
        ctx.info.llamadas.add(info);
        this.ctx = { ...ctx, info };
        const r = this.expr(e.resto, esperado);
        this.ctx = ctx;
        return r.c === "nada" || r.c === "cualquiera" ? r : nulable(r);
      }
      case "indice": {
        const t = this.expr(e.obj);
        if (t.c === "lista" || t.c === "texto") { this.valor(e.indice, NUMERO, "la posición"); return t.c === "lista" ? t.de : TEXTO; }
        if (t.c === "mapa") { this.valor(e.indice, TEXTO, "la clave"); return t.de; }
        if (t.c === "tupla") {
          this.valor(e.indice, NUMERO, "la posición");
          if (!esLiteral(e.indice)) return this.error("La posición en una tupla tiene que ser un número escrito", e.indice.pos, "Cada valor puede ser de un tipo distinto. Si son todos iguales, usa una lista");
          return (e.indice.k === "numero" ? t.partes[Number(e.indice.valor)] : undefined) ?? this.error(`La tupla tiene ${t.partes.length} valores, de 0 a ${t.partes.length - 1}`, e.indice.pos);
        }
        this.valor(e.indice, undefined, "el índice");
        if (t.c === "cualquiera") return CUALQUIERA;
        return this.error(`No se puede usar [ ] con un valor de tipo ${describir(t)}`, e.pos, t.c === "nulable" ? "Puede ser nulo: compruébalo antes" : undefined);
      }
      case "funcion": return this.lambda(e, esperado);
      case "llamada": return this.llamada(e, esperado);
    }
  }

  private lambda(e: Funcion, esperado?: Tipo): Tipo {
    const f = esperado?.c === "funcion" ? esperado : undefined, unico = f?.params.length === 1 ? f.params[0] : undefined;
    if (unico?.c === "tupla" && e.params.length > 1 && unico.partes.length === e.params.length && !e.params.some((p) => p.tipo || p.defecto)) {
      // pasos.mapear((nota, dura) => …) recibe cada tupla ya separada.
      const n = { nombre: "$p", original: "$p", pos: e.pos };
      e.cuerpo = [{ k: "separar", pos: e.pos, constante: false, valor: { k: "nombre", ...n }, destino: { k: "tupla", pos: e.pos, partes: e.params.map((p) => ({ k: "nombre", pos: p.pos, a: { nombre: p.nombre, original: p.original, pos: p.pos } })) } }, ...e.cuerpo!];
      e.params = [n];
    }
    const info = this.firma(e);
    if (f) e.params.forEach((p, i) => { if (!p.tipo && f.params[i]) info.params[i].tipo = cerrar(f.params[i]); });
    const ignora = f?.retorno.c === "nada";
    const declarado = e.retorno ? info.retorno : f && !ignora && !tieneLibres(f.retorno) ? f.retorno : undefined;
    if (ignora && !e.retorno) info.retorno = NADA;
    this.cuerpo(e, info, this.ctx.este, declarado, ignora);
    return this.tipoFuncion(info);
  }

  private operar(e: Extract<Expr, { k: "binario" }>, a: Tipo, b: Tipo): Tipo {
    const { op, izq, der } = e;
    if (a.c === "nada" || b.c === "nada") return this.error("Esto no devuelve ningún valor", (a.c === "nada" ? izq : der).pos);
    // Un número escrito a mano se adapta a Decimal sin perder exactitud: precio * 1.21
    if (a.c === "decimal" && b.c === "numero" && esLiteral(der)) { der.conv = { c: "decimal" }; b = DECIMAL; }
    if (b.c === "decimal" && a.c === "numero" && esLiteral(izq)) { izq.conv = { c: "decimal" }; a = DECIMAL; }
    // Una lista vacía es de lo que sea la otra: notas + []
    if (a.c === "lista" && b.c === "lista") {
      if (der.k === "lista" && !der.elementos.length) der.tipo = b = a;
      else if (izq.k === "lista" && !izq.elementos.length) izq.tipo = a = b;
    }
    const dinamico = a.c === "cualquiera" || b.c === "cualquiera";

    if (op === "==" || op === "!=") {
      if (!dinamico && asignable(a, b) === "no" && asignable(b, a) === "no" && !iguales(sinNulo(a), sinNulo(b))) {
        this.error(`Nunca serán iguales: uno es ${describir(a)} y el otro ${describir(b)}`, e.pos, mezcla(a, b));
      }
      return LOGICO;
    }
    const comparar = op === "<" || op === ">" || op === "<=" || op === ">=";
    if (comparar && a.c === "estructura" && iguales(a, b) && a.def.operadores.some((o) => o.simbolo === "<")) return LOGICO;
    if (nativo(op, a, b)) return comparar ? LOGICO : dinamico ? CUALQUIERA : a;
    const propio = this.operarPropio(e, a, b, der);
    if (propio) return propio;
    const verbo: Record<string, string> = { "+": "sumar", "-": "restar", "*": "multiplicar", "/": "dividir", "%": "calcular el resto de", "**": "elevar" };
    const pista = a.c === "nulable" || b.c === "nulable" ? "Puede ser nulo: compruébalo antes, o da una alternativa con ??"
      : !comparar && ("args" in a || "args" in b) ? `Puedes definirlo en ${describir(a)}: operador ${op}(otro: ${describir(b)}) { … }` : comparar && a.c === "estructura" && iguales(a, b) ? `Puedes definirlo en ${describir(a)}: operador <(otro: ${describir(b)}): Lógico { … }` : mezcla(a, b);
    return this.error(`No se puede ${comparar ? "comparar" : verbo[op]} ${describir(a)} ${comparar ? "con" : "y"} ${describir(b)}`, e.pos, pista);
  }

  private miembro(e: Extract<Expr, { k: "miembro" }>, esperado?: Tipo): Tipo {
    const def = this.enumeracionDe(e.obj);
    if (def) {
      const c = this.casoDe(def, e);
      if (c?.campos.length) this.error(`«${c.original}» necesita sus datos`, e.pos, `Escribe ${def.nombre}.${c.original}(${c.campos.map((x) => x.original).join(", ")})`);
      if (esperado?.c === "enumeracion" && esperado.def === def && !tieneLibres(esperado)) return esperado;
      return { c: "enumeracion", def, args: def.genericos.map(() => ({ c: "cualquiera", sinDeducir: true })) };
    }
    if (this.esMarca(e.nombre)) {
      const suya = this.estructuraDe(e.obj);
      if (suya) { this.ayuda.sugerir?.(suya.desde ? [deFuncion("desde", suya.desde, "metodo")] : []); return CUALQUIERA; }
    }
    const t = this.expr(e.obj);
    if (this.esMarca(e.nombre)) this.sugerirMiembros(t);
    if (t.c === "cualquiera") return CUALQUIERA;
    if (t.c === "modulo") {
      const s = t.exporta.get(e.nombre);
      if (!s) return this.error(`El módulo "${t.nombre}" no tiene «${e.original}»`, e.pos, this.quiza(e.nombre, t.exporta.keys()));
      if (tipoDe(s)) return this.error(`«${e.original}» es un tipo, no un valor`, e.pos);
      e.sim = s;
      return s.info ? this.tipoFuncion(s.info) : s.tipo;
    }
    if (this.ampliacionDe(t, e.nombre, e.pos)) return this.error(`Para llamar a «${e.original}» faltan los paréntesis`, e.pos, `Escribe .${e.original}()`);
    if (t.c === "nulable") return this.error(`Esto puede ser nulo, y nulo no tiene «${e.original}»`, e.pos, `Compruébalo antes con «si … != nulo», o escribe ?.${e.original} para que, si lo es, el resultado también lo sea`);
    if (t.c === "estructura" || t.c === "interfaz") {
      const c = t.def.campos.find((x) => x.nombre === e.nombre);
      if (c) {
        const suyo = sustituir(c.tipo, genericosDe(t));
        this.anotar(e, () => `${c.original}: ${describir(suyo)}`, c.lugar);
        return suyo;
      }
      if (t.def.metodos.has(e.nombre)) return this.error(`Para llamar a «${e.original}» faltan los paréntesis`, e.pos, `Escribe .${e.original}()`);
      return this.error(`«${t.def.nombre}» no tiene «${e.original}»`, e.pos, this.quiza(e.nombre, [...t.def.campos.map((x) => x.nombre), ...t.def.metodos.keys(), ...this.nombresAmpliados(t)]));
    }
    if (metodosDe(t)?.has(e.nombre)) return this.error(`Para llamar a «${e.original}» faltan los paréntesis`, e.pos, `Escribe .${e.original}()`);
    return this.error(`${describir(t)} no tiene «${e.original}»`, e.pos, t.c === "mapa" ? `Para leer una clave: mapa["${e.original}"]` : t.c === "secuencia" && metodosDe(lista(t.de))!.has(e.nombre) ? "Solo lo tienen las listas: conviértela antes con a_lista()" : t.c === "tupla" ? "Los valores de una tupla se leen por su posición, tupla[0], o separándola: constante (a, b) = tupla" : this.quiza(e.nombre, [...(metodosDe(t)?.keys() ?? []), ...this.nombresAmpliados(t)]));
  }

  /** Anota que la función actual llama a `info`. */
  private llama(info: InfoFuncion) { const { produce, dentro, llamadas } = this.ctx.info; (produce ? dentro! : llamadas).add(info); }
  /** No se sabe a quién se llama, así que podría pausarse; dentro de una secuencia se comprueba al ejecutar. */
  private llamaDesconocida() { if (!this.ctx.info.produce) this.ctx.info.suspende = true; }

  // ── Llamadas ─────────────────────────────────────────────────

  private llamada(e: Llamada, esperado?: Tipo): Tipo {
    const { fn } = e;
    if (fn.k === "nombre" && this.esMarca(fn.nombre)) this.sugerirAmbito();
    if (fn.k === "nombre") {
      const s = this.ambito.buscar(fn.nombre);
      if (!s && Object.hasOwn(SIMPLES, fn.nombre)) return this.convertir(e, SIMPLES[fn.nombre]);
      if (!s) {
        this.sueltos(e);
        return this.error(`No existe la función «${fn.original}»`, fn.pos, this.quiza(fn.nombre, this.ambito.nombres()));
      }
      if (s.def) { fn.sim = s; this.anotarSimbolo(fn, s); return this.construir(e, s.def, esperado); }
    }
    if (fn.k === "miembro") {
      const def = this.enumeracionDe(fn.obj);
      if (def) {
        const c = this.casoDe(def, fn), tipo: Tipo = { c: "enumeracion", def, args: def.genericos.map((nombre) => ({ c: "generico", nombre })) };
        if (!c) { this.sueltos(e); return CUALQUIERA; }
        if (!c.campos.length) { this.sueltos(e); this.error(`«${c.original}» no lleva datos`, fn.pos, "Quita los paréntesis"); return CUALQUIERA; }
        const r = this.conFirma(e, { ...crearInfo(c.original), genericos: def.genericos, params: c.campos, retorno: tipo }, undefined, esperado);
        e.plan = { c: "caso", fn, args: r.args };
        return r.tipo;
      }
      const tipo = fn.nombre === "desde" ? this.estructuraDe(fn.obj) : undefined;
      if (tipo) {
        if (!tipo.desde) { this.sueltos(e); return this.error(`«${tipo.nombre}» no tiene «desde»`, fn.pos, "Se define dentro de la estructura: desde(texto: Texto) { … }"); }
        const { desde } = tipo;
        this.anotarFuncion(fn, desde);
        const r = this.conFirma(e, tipo.desde);
        fn.nombre = "$desde";
        this.llama(tipo.desde);
        e.plan = { c: "funcion", info: tipo.desde, args: r.args };
        return r.tipo;
      }
      const t = this.expr(fn.obj);
      if (t.c === "modulo" && t.exporta.get(fn.nombre)?.def) { fn.sim = t.exporta.get(fn.nombre); this.anotarSimbolo(fn, fn.sim!); return this.construir(e, fn.sim!.def!, esperado); }
      if ((t.c === "estructura" || t.c === "interfaz") && t.def.metodos.has(fn.nombre)) {
        const info = t.def.metodos.get(fn.nombre)!;
        this.anotarFuncion(fn, info);
        const r = this.conFirma(e, info, genericosDe(t));
        this.llama(info);
        e.plan = { c: "metodo", info, obj: fn.obj, nombre: fn.nombre, args: r.args };
        return r.tipo;
      }
      const propio = metodosDe(t)?.get(fn.nombre);
      if (propio && t.c !== "cualquiera") this.anotarFuncion(fn, propio);
      if (propio && t.c !== "cualquiera") return this.metodoPropio(e, fn, t, propio);
      const ampliado = t.c === "cualquiera" || t.c === "modulo" || tieneMiembro(t, fn.nombre) ? undefined : this.ampliacionDe(t, fn.nombre, fn.pos);
      if (ampliado) {
        const { info, js } = ampliado.a;
        this.anotarFuncion(fn, info);
        const r = this.conFirma(e, info, ampliado.tipos);
        this.llama(info);
        e.plan = { c: "ampliado", info, js, obj: fn.obj, args: r.args };
        return r.tipo;
      }
    }
    const t = this.expr(fn);
    const info = fn.k === "nombre" || fn.k === "miembro" ? fn.sim?.info : fn.k === "funcion" ? fn.info : undefined;
    if (info) {
      const r = this.conFirma(e, info);
      this.llama(info);
      e.plan = { c: "funcion", info, args: r.args };
      return r.tipo;
    }
    // No se sabe a quién se llama, así que podría pausarse.
    this.llamaDesconocida();
    const nombrado = e.args.find((a) => a.nombre);
    if (nombrado) this.error("Aquí no se pueden usar argumentos con nombre", nombrado.pos, "No se sabe qué función es hasta ejecutar el programa");
    if (t.c === "funcion") {
      if (e.args.length < t.params.length) this.error(`Faltan argumentos: necesita ${t.params.length}`, e.pos);
      e.args.forEach((a, i) => t.params[i] ? this.valor(a.valor, t.params[i], "este argumento") : this.error("Sobra este argumento", a.pos));
    } else {
      this.sueltos(e);
      if (t.c !== "cualquiera") this.error(`Esto no es una función: es ${describir(t)}`, fn.pos, t.c === "nulable" ? "Puede ser nulo: compruébalo antes" : undefined);
    }
    e.plan = { c: "dinamica", args: e.args.map((a) => a.valor) };
    return t.c === "funcion" ? t.retorno : CUALQUIERA;
  }
  private sueltos(e: Llamada) { for (const a of e.args) this.valor(a.valor, undefined, "un argumento"); }

  private convertir(e: Llamada, a: Tipo): Tipo {
    this.sueltos(e);
    if (a.c !== "numero" && a.c !== "texto" && a.c !== "decimal" && a.c !== "logico") return this.error(`No se puede convertir a ${describir(a)}`, e.pos);
    if (e.args.length !== 1) return this.error(`${describir(a)}(…) necesita un valor`, e.pos);
    const v = e.args[0].valor;
    if (a.c === "decimal" && esLiteral(v)) v.conv = { c: "decimal" };
    e.plan = { c: "convertir", a, args: [v] };
    return a;
  }

  private construir(e: Llamada, def: DefEstructura, esperado?: Tipo): Tipo {
    if (def.nativa) { this.sueltos(e); return this.error(`«${def.nombre}» no se puede crear directamente`, e.pos); }
    const retorno: Tipo = { c: "estructura", def, args: def.genericos.map((nombre) => ({ c: "generico", nombre })) };
    const r = this.conFirma(e, { ...crearInfo(def.nombre), genericos: def.genericos, params: def.campos, retorno }, undefined, esperado);
    e.plan = { c: "construir", fn: e.fn, args: r.args };
    return r.tipo;
  }

  private metodoPropio(e: Llamada, fn: Extract<Expr, { k: "miembro" }>, t: Tipo, info: InfoFuncion): Tipo {
    const T: Tipo = t.c === "lista" || t.c === "mapa" || t.c === "secuencia" ? t.de : CUALQUIERA;
    const r = this.conFirma(e, info, new Map([["T", T]]));
    const i = info.params.findIndex((p) => p.tipo.c === "funcion");
    let llama: InfoFuncion | "desconocida" | undefined;
    if (i >= 0 && r.args[i]) {
      const a = r.args[i]!;
      llama = (a.k === "funcion" ? a.info : a.k === "nombre" || a.k === "miembro" ? a.sim?.info : undefined) ?? "desconocida";
      if (t.c === "secuencia") {
        if (llama !== "desconocida") this.inmediatas.push({ info: llama, pos: a.pos });
        llama = undefined;
      } else if (llama === "desconocida") this.llamaDesconocida();
      else this.llama(llama);
    }
    if (fn.nombre === "sumar" && T.c !== "numero" && T.c !== "decimal" && T.c !== "cualquiera") this.error(`No se puede sumar una ${describir(t)}`, e.pos, "Elige antes qué sumar: lista.mapear(x => x.total).sumar()");
    e.plan = { c: "propio", de: t.c, obj: fn.obj, nombre: fn.nombre, llama, args: r.args, ceroDecimal: fn.nombre === "sumar" && T.c === "decimal" };
    return r.tipo;
  }

  /**
   * Coloca cada argumento en su parámetro y deduce los tipos genéricos. Con `esperado`,
   * empieza por lo que pide quien llama: en `c: Caja<Decimal> = Caja(1.5)`, 1.5 es Decimal.
   */
  private conFirma(e: Llamada, info: InfoFuncion, tipos = new Map<string, Tipo>(), esperado?: Tipo): { args: (Expr | undefined)[]; tipo: Tipo } {
    const id = ++this.frescos;
    const abrir = new Map(tipos);
    for (const g of info.genericos) abrir.set(g, { c: "generico", nombre: `${g}#${id}`, libre: true });
    const ps = info.params.map((p) => ({ ...p, tipo: sustituir(p.tipo, abrir) }));
    const puestos: (Argumento | undefined)[] = [], resto: Argumento[] = [];
    let mal = false;
    e.args.forEach((a, n) => {
      let i = a.esBloque ? ps.length - 1 : a.nombre ? ps.findIndex((p) => p.nombre === a.nombre) : n;
      if (a.esBloque && ps[i]?.tipo.c !== "funcion") { mal = true; this.error(`«${info.nombre}» no acepta un bloque`, a.pos); return; }
      if (a.nombre && i < 0) { mal = true; this.error(`«${info.nombre}» no tiene un parámetro «${a.nombre}»`, a.pos, this.quiza(a.nombre, ps.map((p) => p.nombre))); this.expr(a.valor); return; }
      if (ps.at(-1)?.resto && i >= ps.length - 1) { resto.push(a); return; }
      if (i >= ps.length) { mal = true; this.error(ps.length ? `«${info.nombre}» solo acepta ${numeral(ps.length, "valor", "valores")}` : `«${info.nombre}» no acepta ningún valor`, a.pos); this.expr(a.valor); return; }
      if (puestos[i]) { mal = true; this.error(`«${ps[i].original}» está repetido`, a.pos); return; }
      puestos[i] = a;
    });
    const faltan = ps.filter((p, i) => !puestos[i] && !p.opcional && !p.resto);
    if (faltan.length && !mal) this.error(`A «${info.nombre}» le falta ${faltan.map((p) => `«${p.original}» (${describir(p.tipo)})`).join(" y ")}`, e.pos);

    const m = new Map<string, Tipo>();
    if (esperado && "args" in esperado) {
      const r = sustituir(info.retorno!, abrir);
      const suyos = "args" in r && r.def === esperado.def ? r.args : esperado.c === "interfaz" ? argsDeInterfaz(r, esperado.def) : undefined;
      suyos?.forEach((x, i) => { const y = esperado.args[i]; if (y.c !== "cualquiera" && !tieneLibres(y)) deducir(x, y, m); });
    }
    const { marca } = this.ayuda;
    const revisar = (a: Argumento, p: { nombre: string; original: string; tipo: Tipo }) => {
      if (marca && a.valor.k === "texto" && a.valor.partes.some((x) => typeof x === "string" && x.includes(marca))) this.ayuda.enTexto?.(info.nombre, p.nombre);
      const meta = sustituir(p.tipo, m);
      const t = this.expr(a.valor, meta);
      deducir(p.tipo, t, m);
      this.encajar(a.valor, t, sustituir(p.tipo, m), `«${p.original}»`);
    };
    ps.forEach((p, i) => { if (puestos[i]) revisar(puestos[i]!, p); });
    for (const a of resto) revisar(a, ps.at(-1)!);
    const args: (Expr | undefined)[] = ps.filter((p) => !p.resto).map((_, i) => puestos[i]?.valor);
    if (resto.length) args.push(...resto.map((a) => a.valor));
    else while (args.length && !args.at(-1)) args.pop();
    return { args, tipo: cerrar(sustituir(sustituir(this.retornoDe(info), abrir), m)) };
  }
}

type TipoDefinido = Extract<Tipo, { args: Tipo[] }>;
/** El tipo que nombra un símbolo, si nombra uno. Sin sus genéricos: para eso está `conArgs`. */
function tipoDe(s: Simbolo | undefined): TipoDefinido | undefined {
  if (s?.def) return { c: "estructura", def: s.def, args: [] };
  if (s?.interfaz) return { c: "interfaz", def: s.interfaz, args: [] };
  return s?.enumeracion && { c: "enumeracion", def: s.enumeracion, args: [] };
}

/** Una función se pausa si llama a otra que se pausa. Hay que mirar todos los módulos a la vez. */
export function propagar(comprobadores: Comprobador[]): void {
  const infos = comprobadores.flatMap((c) => c.infos);
  for (let cambia = true; cambia;) {
    cambia = false;
    for (const i of infos) {
      for (const que of ["suspende", "espera"] as const) {
        if (!i[que] && [...i.llamadas].some((l) => l[que])) { i[que] = true; cambia = true; }
      }
    }
  }
  for (const c of comprobadores) c.revisarDefectos();
}

/** ¿Sabe el lenguaje hacer `a op b`, o `-a`, sin ayuda? */
function nativo(op: string, a: Tipo, b?: Tipo): boolean {
  const comparar = op === "<" || op === ">" || op === "<=" || op === ">=";
  const vale = (t: Tipo) => t.c === "cualquiera" || t.c === "numero" || t.c === "decimal" || (!!b && t.c === "texto" && (comparar || op === "+")) || (!!b && t.c === "lista" && op === "+");
  return vale(a) && (!b || (vale(b) && (a.c === "cualquiera" || b.c === "cualquiera" || iguales(a, b))));
}
/**
 * Si algo definido para `tipo` (con `genericos`) sirve para un valor de tipo `t`, qué son ahí esos genéricos.
 * Gana el más concreto: Lista<Número> antes que Lista<T>, y una estructura antes que su interfaz.
 */
function encaja(tipo: Tipo, genericos: string[], t: Tipo): { m: Map<string, Tipo>; abrir: Map<string, Tipo>; puntos: number } | undefined {
  const abrir = new Map<string, Tipo>(genericos.map((g) => [g, { c: "generico", nombre: g, libre: true }])), m = new Map<string, Tipo>();
  const abierto = sustituir(tipo, abrir);
  deducir(abierto, t, m);
  const suyo = sustituir(abierto, m);
  if (asignable(t, suyo) !== "si") return undefined;
  return { m, abrir, puntos: (iguales(cerrar(suyo), t) ? 2 : 0) + (genericos.length ? 0 : 1) };
}

/** ¿Hay un `producir` en este cuerpo, sin contar las funciones que tenga dentro? */
function produce(nodo: unknown): boolean {
  if (Array.isArray(nodo)) return nodo.some(produce);
  if (!nodo || typeof nodo !== "object") return false;
  const { k } = nodo as { k?: string };
  return k === "producir" || (k !== "funcion" && Object.values(nodo).some(produce));
}

/** ¿Aparece el genérico `g` en `t`? */
function menciona(t: Tipo, g: string): boolean {
  if (t.c === "generico") return t.nombre === g;
  if ("de" in t) return menciona(t.de, g);
  if ("args" in t) return t.args.some((x) => menciona(x, g));
  if (t.c === "tupla") return t.partes.some((x) => menciona(x, g));
  return t.c === "funcion" && (t.params.some((p) => menciona(p, g)) || menciona(t.retorno, g));
}
/** Lo que un tipo trae de por sí, sin contar lo añadido con `ampliar`. */
function tieneMiembro(t: Tipo, n: string): boolean {
  if (t.c === "estructura" || t.c === "interfaz") return t.def.metodos.has(n) || t.def.campos.some((c) => c.nombre === n);
  return !!metodosDe(t)?.has(n);
}

const sinNulo = (t: Tipo): Tipo => (t.c === "nulable" ? t.de : t);

function mezcla(a: Tipo, b: Tipo): string | undefined {
  const hay = (c: string) => a.c === c || b.c === c;
  if (hay("decimal") && hay("numero")) return "Convierte el número con Decimal(…)";
  if (hay("texto")) return 'Para juntar texto y valores: "Total: {total}"';
  return undefined;
}

export function esLiteral(e: Expr): boolean {
  return e.k === "numero" || (e.k === "unario" && e.op === "-" && e.expr.k === "numero");
}

function siempreSale(ss: Sent[]): boolean {
  return ss.some((s) => {
    switch (s.k) {
      case "devolver": case "lanzar": case "romper": case "continuar": return true;
      case "si": return !!s.siNo && siempreSale(s.siSi) && siempreSale(s.siNo);
      case "segun": return !!s.completo && [...s.ramas, ...(s.sino ? [s.sino] : [])].every((r) => siempreSale(r.cuerpo!));
      case "intentar": return (!!s.finalmente && siempreSale(s.finalmente)) || (siempreSale(s.cuerpo) && (!s.captura || siempreSale(s.captura)));
      case "mientras": return s.cond.k === "logico" && s.cond.valor && !rompe(s.cuerpo);
      default: return false;
    }
  });
}
function rompe(ss: Sent[]): boolean {
  return ss.some((s) => s.k === "romper" || (s.k === "segun" && [...s.ramas, s.sino].some((r) => rompe(r?.cuerpo ?? []))) || (s.k === "si" && (rompe(s.siSi) || rompe(s.siNo ?? []))) ||
    (s.k === "intentar" && (rompe(s.cuerpo) || rompe(s.captura ?? []) || rompe(s.finalmente ?? []))));
}

const ANOTACIONES = new Set(["propio", "tipo", "conv", "sim", "info", "def", "plan", "suma", "pos"]);
/** ¿Se le da otro valor a `nombre` en algún punto de este trozo de árbol? */
function asigna(nodo: unknown, nombre: string): boolean {
  if (Array.isArray(nodo)) return nodo.some((n) => asigna(n, nombre));
  if (!nodo || typeof nodo !== "object") return false;
  const n = nodo as { k?: string; destino?: Expr; destinos?: { nombre: string }[] };
  if (n.k === "asignar_varias" && n.destinos!.some((d) => d.nombre === nombre)) return true;
  if (n.k === "asignar" && n.destino!.k === "nombre" && n.destino!.nombre === nombre) return true;
  return Object.entries(nodo).some(([k, v]) => !ANOTACIONES.has(k) && asigna(v, nombre));
}

let globalesListos: Exportados | undefined;
export function globales(): Exportados {
  if (!globalesListos) {
    globalesListos = new Comprobador("global", true).declararFirmas(FIRMAS_GLOBALES);
    for (const s of globalesListos.values()) s.js = `$.${s.nombre}`;
  }
  return globalesListos;
}

const metodosListos = new Map<string, Map<string, InfoFuncion>>();
function metodosDe(t: Tipo): Map<string, InfoFuncion> | undefined {
  if (!Object.hasOwn(FIRMAS_METODOS, t.c)) return undefined;
  let m = metodosListos.get(t.c);
  if (!m) {
    const exp = new Comprobador(t.c, true).declararFirmas(FIRMAS_METODOS[t.c], ["T"]);
    m = new Map([...exp].map(([n, s]) => [n, s.info!]));
    metodosListos.set(t.c, m);
  }
  return m;
}

