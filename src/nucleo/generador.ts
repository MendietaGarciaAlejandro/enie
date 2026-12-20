import type { Destino, Expr, Funcion, Llamada, Patron, Rama, Segun, Sent } from "./arbol.ts";
import type { InfoFuncion, Operador, Tipo } from "./tipos.ts";

export interface Opciones {
  /** Corta los bucles que bloquean el programa (para el editor en vivo). */
  vigilar?: boolean;
  /** Anota de qué parte del código sale cada sonido, para iluminarla. */
  origen?: boolean;
}
export interface CodigoModulo {
  codigo: string;
  /** Línea de Ñ de cada línea de JavaScript (la primera es la 0). */
  lineas: number[];
}

/**
 * Escribe el JavaScript de un módulo ya comprobado: el cuerpo de una función generadora
 * que recibe `$` (el runtime) y `$m` (para obtener otros módulos).
 *
 * Las funciones que se pausan son generadoras; las demás, funciones normales.
 */
export function generar(programa: Sent[], opciones: Opciones = {}): CodigoModulo {
  const g = new Generador(opciones);
  let s = g.sentencias(programa);
  const exporta: string[] = [];
  for (const x of programa) if ("exportar" in x && x.exportar) exporta.push(...(x.k === "ampliar" ? x.js! : [x.k === "usar" ? x.js! : x.sim!.js]));
  s += `return { ${exporta.join(", ")} };\n`;
  // En la misma línea que lo primero, para no mover las demás.
  s = [...(g.usaResultado ? ["let $r; "] : []), ...[...g.decimales].map(([v, n]) => `const ${n} = $.dec(${txt(v)}); `)].join("") + s;

  const lineas: number[] = [];
  let actual = 1;
  const codigo = s.split("\n").map((l) => {
    const limpia = l.replace(/\u0001(\d+)\u0001/g, (_, n) => { actual = Number(n); return ""; });
    lineas.push(actual);
    return limpia;
  }).join("\n");
  return { codigo, lineas };
}

const COMPARACIONES = new Set(["==", "!=", "<", ">", "<=", ">="]);
const PRIMITIVOS = new Set(["numero", "texto", "logico"]);
const OPERACIONES: Record<string, string> = { "+": "sumar", "-": "restar", "*": "multiplicar", "/": "dividir", "%": "resto", "**": "elevar" };
/** Lo que suena, y lo que pone en marcha un bucle. */
const SUENAN = new Set(["nota", "tocar", "midi", "en_vivo", "sonar"]);
const txt = (s: string) => JSON.stringify(s);
/** `constructor` es una palabra normal en español, pero no en una clase de JavaScript. */
export const nombreMetodo = (n: string) => (n === "constructor" ? "constructor$" : n);

class Generador {
  opciones: Opciones;
  private segunes = 0;
  private separados = 0;
  /** Los Decimal escritos en el programa, que no cambian: se crean una sola vez. */
  decimales = new Map<string, string>();
  /** Hace falta `$r`, donde se deja lo que da una función mientras se mira si hay que esperarla. */
  usaResultado = false;
  /** Se está escribiendo el cuerpo de una secuencia: ahí `yield` produce valores, no espera. */
  private enSecuencia = false;
  constructor(opciones: Opciones) { this.opciones = opciones; }

  sentencias(ss: Sent[]): string {
    // Las clases de JavaScript no se pueden usar antes de definirlas.
    const orden = (s: Sent) => (s.k === "usar" ? 0 : s.k === "enumeracion" || s.k === "interfaz" ? 1 : s.k === "estructura" ? 2 : 3);
    return ss.toSorted((a, b) => orden(a) - orden(b)).map((s) => `\u0001${s.pos.linea}\u0001${this.sentencia(s)}\n`).join("");
  }
  bloque(ss: Sent[], antes = ""): string { return `{\n${antes}${this.sentencias(ss)}}`; }
  bucle(ss: Sent[], antes = ""): string { return this.bloque(ss, (this.opciones.vigilar ? "$.pulso();\n" : "") + antes); }

  sentencia(s: Sent): string {
    switch (s.k) {
      case "usar": return `const ${s.js} = $m(${txt(s.id!)});`;
      case "declarar": return `${s.constante ? "const" : "let"} ${s.sim!.js} = ${this.expr(s.valor)};`;
      case "expresion": return `${this.expr(s.expr)};`;
      case "definir": return this.funcion(s.fn, s.sim!.js);
      case "estructura": return this.estructura(s);
      case "ampliar": return [...s.metodos, ...s.operadores].map((m, i) => `\u0001${m.pos.linea}\u0001${this.funcion(m, s.js![i], false, ["$este"])}`).join("\n");
      case "interfaz": return `const ${s.sim!.js} = $.interfaz(${txt(s.def!.id)}, ${txt(s.original)}, class {\n${this.metodos(s.metodos.filter((m) => m.cuerpo))}});`;
      case "enumeracion": {
        const casos = [...s.enumeracion!.casos].map(([n, c]) => `[${txt(n)}, ${txt(c.original)}, [${c.campos.map((p) => `[${txt(p.nombre)}, ${txt(p.original)}, ${this.forma(p.tipo, s.enumeracion!.genericos)}]`).join(", ")}]]`);
        return `const ${s.sim!.js} = $.enumeracion(${txt(s.enumeracion!.id)}, ${txt(s.original)}, [${casos.join(", ")}]);`;
      }
      case "segun": return this.segun(s, (r) => this.sentencias(r.cuerpo!));
      case "si": return `if (${this.expr(s.cond)}) ${this.bloque(s.siSi)}${s.siNo ? ` else ${this.bloque(s.siNo)}` : ""}`;
      case "mientras": return `while (${this.expr(s.cond)}) ${this.bucle(s.cuerpo)}`;
      case "repetir": return `for (let $i = 0, $n = ${this.expr(s.veces)}; $i < $n; $i++) ${this.bucle(s.cuerpo)}`;
      case "para": {
        const v = s.vars.map((x) => x.sim!.js);
        if (v.length === 2) return `for (const [${v.join(", ")}] of $.pares(${this.expr(s.en)})) ${this.bucle(s.cuerpo)}`;
        if (s.en.k === "rango" && !s.en.conv) {
          return `for (let ${v[0]} = ${this.expr(s.en.desde)}, $h = ${this.expr(s.en.hasta)}; ${v[0]} ${s.en.excluye ? "<" : "<="} $h; ${v[0]}++) ${this.bucle(s.cuerpo)}`;
        }
        return `for (const ${v[0]} of $.recorrer(${this.expr(s.en)})) ${this.bucle(s.cuerpo)}`;
      }
      // Sin una función de por medio, que es lo que hace falta cuando «según» va dentro de otra cosa.
      case "devolver": if (s.valor?.k === "segun" && !s.valor.conv) return this.segun(s.valor, (r) => `return ${this.expr(r.valor!)};\n`);
        return s.valor ? `return ${this.expr(s.valor)};` : "return null;";
      case "romper": return "break;";
      case "continuar": return "continue;";
      case "producir": return `yield ${this.expr(s.valor)};`;
      case "lanzar": return `throw $.error(${this.expr(s.valor)});`;
      case "intentar": {
        let r = `try ${this.bloque(s.cuerpo)}`;
        if (s.captura) r += ` catch ($e) ${this.bloque(s.captura, s.error ? `const ${s.error.sim!.js} = $.capturar($e);\n` : "")}`;
        if (s.finalmente) r += ` finally ${this.bloque(s.finalmente)}`;
        return r;
      }
      case "separar": {
        const v = `$d${++this.separados}`;
        return [`const ${v} = ${this.expr(s.valor)};`, ...this.separar(s.destino, v, s.constante ? "const" : "let")].join(" ");
      }
      case "asignar_varias": return `[${s.destinos.map((d) => d.sim!.js).join(", ")}] = ${this.expr(s.valor)};`;
      case "asignar": return this.asignar(s);
    }
  }

  /** Una declaración por cada nombre; `v` es cómo se llega al valor. */
  separar(d: Destino, v: string, clase: string): string[] {
    if (d.k === "nombre") return d.a.sim ? [`${clase} ${d.a.sim.js} = ${v};`] : [];
    if (d.k === "campos") return d.partes.flatMap(({ campo, a }) => this.separar(a, d.tipo!.c === "cualquiera" ? `$.miembro(${v}, ${this.claves(campo)})` : `${v}.${campo.nombre}`, clase));
    const r = d.partes.flatMap((p, i) => this.separar(p, `$.indice(${v}, ${i})`, clase));
    if (d.k === "lista" && d.resto) r.push(...this.separar(d.resto, `$.metodos.lista.parte(${v}, ${d.partes.length})`, clase));
    return r;
  }

  /** Un bloque con etiqueta: la primera rama que sirve se ejecuta y sale de él. */
  segun(s: Segun, cuerpo: (r: Rama) => string): string {
    const n = ++this.segunes, v = `$s${n}`, salir = `break $f${n};\n`;
    let r = `$f${n}: {\nconst ${v} = ${this.expr(s.valor)};\n`;
    for (const rama of s.ramas) {
      const datos = rama.patrones.flatMap((p) => (p.k !== "caso" ? [] : (p.vars ?? [])
        .map((x, i) => (x.sim ? `const ${x.sim.js} = ${v}.${p.estructura ? p.estructura.def!.campos[i].nombre : `valores[${i}]`};\n` : "")))).join("");
      const dentro = `${cuerpo(rama)}${salir}`;
      r += `\u0001${rama.pos.linea}\u0001if (${rama.patrones.map((p) => this.patron(p, v)).join(" || ")}) {\n${datos}`;
      r += rama.guarda ? `if (${this.expr(rama.guarda)}) {\n${dentro}}\n}\n` : `${dentro}}\n`;
    }
    return `${r}${s.sino ? cuerpo(s.sino) : ""}}`;
  }
  patron(p: Patron, v: string): string {
    if (p.k === "rango") return `($.comparar(${v}, ${this.expr(p.desde)}) >= 0 && $.comparar(${v}, ${this.expr(p.hasta)}) ${p.excluye ? "<" : "<="} 0)`;
    if (p.k === "caso" && p.nombre === "_") return "true";
    if (p.k === "caso" && p.estructura) return `${v} instanceof ${p.estructura.js}`;
    if (p.k === "caso" && !p.valor) return `${v}?.caso === ${txt(p.nombre)}`;
    return `$.igual(${v}, ${this.expr(p.valor!)})`;
  }

  asignar(s: Extract<Sent, { k: "asignar" }>): string {
    const d = s.destino;
    if (d.k === "nombre") return `${d.sim!.js} = ${this.expr(s.suma ?? s.valor)};`;
    if (d.k !== "miembro" && d.k !== "indice") throw new Error("destino no válido");
    // El objeto se calcula una sola vez, aunque se lea y se escriba.
    const obj: Expr = { k: "nombre", pos: d.pos, nombre: "$o", original: "$o", tipo: d.obj.tipo, sim: { js: "$o" } as never };
    const antes = `const $o = ${this.expr(d.obj)}`;
    if (d.k === "miembro") {
      if (s.suma?.k === "binario") s.suma.izq = { ...d, obj };
      const v = this.expr(s.suma ?? s.valor);
      return `{ ${antes}; ${d.obj.tipo!.c === "cualquiera" ? `$.ponerMiembro($o, ${this.claves(d)}, ${v})` : `$o.${d.nombre} = ${v}`}; }`;
    }
    const indice: Expr = { k: "nombre", pos: d.pos, nombre: "$x", original: "$x", tipo: d.indice.tipo, sim: { js: "$x" } as never };
    if (s.suma?.k === "binario") s.suma.izq = { ...d, obj, indice };
    return `{ ${antes}, $x = ${this.expr(d.indice)}; $.${d.obj.tipo!.c === "lista" ? "ponerEn" : "poner"}($o, $x, ${this.expr(s.suma ?? s.valor)}); }`;
  }

  estructura(s: Extract<Sent, { k: "estructura" }>): string {
    const def = s.def!;
    const campos = def.campos.map((c) => `[${txt(c.nombre)}, ${txt(c.original)}, ${this.forma(c.tipo, def.genericos)}, ${c.opcional}]`);
    const params = s.campos.map((c, i) => `$${i}${c.defecto ? ` = ${this.expr(c.defecto)}` : ""}`);
    return `class ${s.sim!.js} {
static $nombre = ${txt(s.original)};
static $campos = [${campos.join(", ")}];
constructor(${params.join(", ")}) {
${s.campos.map((c, i) => `this.${c.nombre} = $${i};\n`).join("")}}
${this.metodos(s.metodos)}${s.operadores.map((f, i) => `${this.funcion(f, def.operadores[i].js, true)}\n`).join("")}${s.desde ? `static ${this.funcion(s.desde, "$desde", true)}\ntoJSON() { return $.aTexto(this); }\n` : ""}}
$.registrar(${txt(def.id)}, ${s.sim!.js}, [${s.interfaces!.map((i) => i.js).join(", ")}]);`;
  }
  metodos(ms: Funcion[]): string { return ms.map((m) => `${this.funcion(m, nombreMetodo(m.nombre!), true)}\n`).join(""); }

  funcion(f: Funcion, nombre: string, metodo = false, antes: string[] = []): string {
    const params = [...antes, ...f.params.map((p) => `${p.sim!.js}${p.defecto ? ` = ${this.expr(p.defecto)}` : ""}`)].join(", ");
    const pausa = f.info!.suspende;
    const este = metodo ? "const $este = this;\n" : "";
    const cuerpo = this.dentroDe(!!f.info!.produce, () => {
      if (!f.info!.produce) return this.bloque(f.cuerpo!, este);
      // Cada recorrido empieza de nuevo, con los parámetros tal como llegaron.
      const ps = f.params.map((p) => p.sim!.js).join(", ");
      return `{\n${este}return $.secuencia(function* (${ps}) ${this.bloque(f.cuerpo!)}, [${ps}]);\n}`;
    });
    if (metodo) return `${pausa ? "*" : ""}${nombre}(${params}) ${cuerpo}`;
    if (!nombre && !pausa) return `((${params}) => ${cuerpo})`;
    return nombre ? `function${pausa ? "*" : ""} ${nombre}(${params}) ${cuerpo}` : `(function* (${params}) ${cuerpo})`;
  }

  /** Descripción de un tipo para comprobar valores al ejecutar. `propios`: los genéricos de lo que se define. */
  forma(t: Tipo, propios: string[] = []): string {
    const con = (marca: string) => {
      const { def, args } = t as Extract<Tipo, { args: Tipo[] }>;
      return args.length ? `["tipo", ${txt(marca + def.id)}, [${args.map((x) => this.forma(x, propios)).join(", ")}]]` : txt(marca + def.id);
    };
    switch (t.c) {
      case "generico": { const i = propios.indexOf(t.nombre); return i < 0 ? "null" : `["generico", ${i}]`; }
      case "numero": case "texto": case "logico": case "decimal": case "nulo": return txt(t.c);
      case "lista": case "mapa": case "nulable": return `[${txt(t.c)}, ${this.forma(t.de, propios)}]`;
      case "tupla": return `["tupla", [${t.partes.map((x) => this.forma(x, propios)).join(", ")}]]`;
      case "estructura": return t.def.nativa ? "null" : con("#");
      case "interfaz": return con("&");
      case "enumeracion": return con("@");
      default: return "null";
    }
  }

  // ── Expresiones ──────────────────────────────────────────────

  expr(e: Expr): string {
    if (e.conv?.c === "decimal") return this.decimal(e.k === "unario" && e.expr.k === "numero" ? `-${e.expr.valor}` : (e as { valor: string }).valor);
    if (e.conv?.c === "sql" && e.k === "texto") {
      const textos: string[] = [""], valores: string[] = [];
      for (const p of e.partes) {
        if (typeof p === "string") textos[textos.length - 1] += p;
        else { valores.push(this.expr(p)); textos.push(""); }
      }
      return `$.sql([${textos.map(txt).join(", ")}], [${valores.join(", ")}])`;
    }
    const s = this.base(e);
    return e.conv?.c === "comprobar" ? `$.a(${s}, ${this.forma(e.conv.a)})` : s;
  }

  decimal(v: string): string {
    if (!this.decimales.has(v)) this.decimales.set(v, `$k${this.decimales.size + 1}`);
    return this.decimales.get(v)!;
  }
  claves(e: { nombre: string; original: string }): string { return `${txt(e.nombre)}, ${txt(e.original)}`; }

  base(e: Expr): string {
    switch (e.k) {
      case "numero": return String(Number(e.valor));
      case "logico": return String(e.valor);
      case "nulo": return "null";
      case "este": return "$este";
      case "nombre": return e.sim!.js;
      case "texto": {
        const p = e.partes.map((x) => (typeof x === "string" ? txt(x) : x.tipo!.c === "texto" ? this.expr(x) : x.tipo!.c === "numero" && !x.conv ? `("" + ${this.expr(x)})` : `$.aTexto(${this.expr(x)})`));
        return p.length === 1 ? p[0] : `(${p.join(" + ")})`;
      }
      case "lista": return `[${e.elementos.map((x) => this.expr(x)).join(", ")}]`;
      case "tupla": return `$.tupla(${e.partes.map((x) => this.expr(x)).join(", ")})`;
      case "mapa": return `$.mapa([${e.pares.map((p) => `[${txt(p.clave)}, ${this.expr(p.valor)}]`).join(", ")}])`;
      case "unario":
        if (e.op === "no") return `(!${this.expr(e.expr)})`;
        if (e.propio) return this.operador(e.propio, this.expr(e.expr));
        return e.expr.tipo!.c === "numero" ? `(-${this.expr(e.expr)})` : `$.negar(${this.expr(e.expr)})`;
      case "binario": return this.binario(e);
      case "rango": return `$.rango(${this.expr(e.desde)}, ${this.expr(e.hasta)}, ${e.excluye})`;
      case "elegir": return `(${this.expr(e.cond)} ? ${this.expr(e.siSi)} : ${this.expr(e.siNo)})`;
      case "segun": {
        const s = this.dentroDe(false, () => `{\n${this.segun(e, (r) => `return ${this.expr(r.valor!)};\n`)}\n}`);
        return e.info!.suspende ? this.esperar(`(function* () ${s})()`) : `(() => ${s})()`;
      }
      case "miembro": {
        // `Estado.Pagada`: el objeto es la enumeración, que no tiene tipo propio.
        if (!e.obj.tipo || (e.obj.k === "miembro" && e.obj.sim?.enumeracion)) return `${(e.obj as { sim: { js: string } }).sim.js}.${e.nombre}`;
        const t = e.obj.tipo;
        if (t.c === "modulo") return e.sim!.js;
        if (t.c === "cualquiera") return `$.miembro(${this.expr(e.obj)}, ${this.claves(e)})`;
        return `${this.expr(e.obj)}.${e.nombre}`;
      }
      case "hueco": return "$q";
      case "lanzar": return `$.lanzar(${this.expr(e.valor)})`;
      case "quizas": {
        const s = this.dentroDe(false, () => `{ return $q == null ? null : ${this.expr(e.resto)}; }`), obj = this.expr(e.obj);
        return e.info!.suspende ? this.esperar(`(function* ($q) ${s})(${obj})`) : `(($q) => ${s})(${obj})`;
      }
      case "indice": return `$.${!e.obj.conv && ["lista", "tupla", "texto"].includes(e.obj.tipo!.c) ? "elemento" : "indice"}(${this.expr(e.obj)}, ${this.expr(e.indice)})`;
      case "funcion": return this.funcion(e, "");
      case "llamada": return this.llamada(e);
    }
  }

  private dentroDe<T>(secuencia: boolean, f: () => T): T {
    const previo = this.enSecuencia;
    this.enSecuencia = secuencia;
    try { return f(); } finally { this.enSecuencia = previo; }
  }
  /** Espera lo que da una función que puede pausarse. En una secuencia tiene que acabar en el momento. */
  esperar(s: string): string { return this.enSecuencia ? `$.ya(${s})` : `(yield* ${s})`; }
  /** Espera el resultado solo si la función puede pausarse. */
  pausar(info: InfoFuncion, s: string): string { return !info.suspende ? s : this.esperar(info.nativa ? `$.esperar(${s})` : s); }
  operador(o: Operador, a: string, ...b: string[]): string {
    return this.pausar(o.info, o.metodo ? `${a}.${o.js}(${b.join(", ")})` : `${o.js}(${[a, ...b].join(", ")})`);
  }
  binario(e: Extract<Expr, { k: "binario" }>): string {
    const a = this.expr(e.izq), b = this.expr(e.der);
    if (e.propio) return this.operador(e.propio, a, b);
    const ta = e.izq.conv ? undefined : e.izq.tipo!.c, tb = e.der.conv ? undefined : e.der.tipo!.c;
    const iguales = ta !== undefined && ta === tb;
    switch (e.op) {
      case "y": return `(${a} && ${b})`;
      case "o": return `(${a} || ${b})`;
      case "??": return `(${a} ?? ${b})`;
      case "==": case "!=": {
        const no = e.op === "!=";
        if (ta === "nulo" || tb === "nulo") return `(${a} ${e.op} ${b})`;
        if (iguales && PRIMITIVOS.has(ta)) return `(${a} ${e.op}= ${b})`;
        return `${no ? "(!" : ""}$.igual(${a}, ${b})${no ? ")" : ""}`;
      }
      case "<": case ">": case "<=": case ">=":
        return iguales && ta === "numero" ? `(${a} ${e.op} ${b})` : `($.comparar(${a}, ${b}) ${e.op} 0)`;
    }
    const directo = iguales && ((ta === "numero" && e.op !== "/" && e.op !== "%") || (ta === "texto" && e.op === "+"));
    // Entre un número escrito que no es cero no hay nada que comprobar.
    if (!directo && iguales && ta === "numero" && !(e.der.k === "numero" && Number(e.der.valor) !== 0)) return `$.${e.op === "/" ? "dividirNumeros" : "restoNumeros"}(${a}, ${b})`;
    if (!directo && !(iguales && ta === "numero")) return `$.${OPERACIONES[e.op]}(${a}, ${b})`;
    return `(${a} ${e.op} ${b})`;
  }

  llamada(e: Llamada): string {
    const p = e.plan!, cond = p.args[0];
    if (p.c === "funcion" && p.info.comprueba && cond?.k === "binario" && COMPARACIONES.has(cond.op)) {
      return `${this.expr(e.fn)}.par(${[this.expr(cond.izq), txt(cond.op), this.expr(cond.der), ...p.args.slice(1).map((a) => this.expr(a!))].join(", ")})`;
    }
    const args = p.args.map((a) => (a ? this.expr(a) : "undefined"));
    // Va en el último argumento, que es lo último que se calcula antes de la llamada.
    if (this.opciones.origen && p.c === "funcion" && SUENAN.has(p.info.nombre) && args.length) args.push(`$.en(${e.inicio}, ${e.fin}, ${args.pop()})`);
    switch (p.c) {
      case "funcion": return this.pausar(p.info, `${this.expr(e.fn)}(${args.join(", ")})`);
      case "metodo": return this.pausar(p.info, `${this.expr(p.obj)}.${nombreMetodo(p.nombre)}(${args.join(", ")})`);
      case "ampliado": return this.pausar(p.info, `${p.js}(${[this.expr(p.obj), ...args].join(", ")})`);
      case "propio": {
        if (p.ceroDecimal) args.push(this.decimal("0"));
        const pausa = p.llama === "desconocida" || p.llama?.suspende;
        const s = `.${p.de}.${p.nombre}(${[this.expr(p.obj), ...args].join(", ")})`;
        return pausa ? this.esperar(`$.metodosPausa${s}`) : `$.metodos${s}`;
      }
      case "caso": return `${this.expr(p.fn)}(${args.join(", ")})`;
      case "construir": return `new ${this.expr(e.fn)}(${args.join(", ")})`;
      case "convertir": return p.args[0]!.conv?.c === "decimal" ? args[0] : `$.convertir(${args[0]}, ${txt(p.a.c)})`;
      case "dinamica":
        if (e.fn.k === "miembro" && e.fn.obj.tipo!.c === "cualquiera") {
          return this.esperar(`$.llamarMetodo(${[this.expr(e.fn.obj), this.claves(e.fn), ...args].join(", ")})`);
        }
        if (this.enSecuencia) return this.esperar(`$.llamar(${[this.expr(e.fn), ...args].join(", ")})`);
        // Casi ninguna se pausa: se la llama sin más, y solo se espera si hace falta.
        this.usaResultado = true;
        return `($r = $.funcion(${this.expr(e.fn)})(${args.join(", ")}), $.hayQueEsperar($r) ? yield* $.esperar($r) : $r ?? null)`;
    }
  }
}
