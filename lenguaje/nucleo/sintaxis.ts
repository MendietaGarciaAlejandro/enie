import { analizarLexico, type Token } from "./lexico.ts";
import { ErrorEnie } from "./errores.ts";
import type { Argumento, Caso, Destino, Expr, Funcion, Llamada, Nombre, Parametro, Patron, Rama, Segun, Sent, TipoEscrito, Hueco } from "./arbol.ts";

const PRECEDENCIA: Record<string, number> = {
  o: 1, y: 2, "==": 4, "!=": 4, "<": 5, ">": 5, "<=": 5, ">=": 5, "??": 6, "..": 7, "..<": 7,
  "+": 8, "-": 8, "*": 9, "/": 9, "%": 9, "**": 11,
};

/** Convierte el código en un árbol. Con `nativo`, admite funciones sin cuerpo (firmas de bibliotecas). */
export function analizarSintaxis(fuente: string, nativo = false): Sent[] {
  return new Analizador(analizarLexico(fuente), nativo).programa();
}

/** Los tokens de un programa correcto, con el papel que hace cada uno. */
export function tokensConPapel(fuente: string): Token[] {
  const a = new Analizador(analizarLexico(fuente), false);
  a.programa();
  return a.tokens;
}

class Analizador {
  tokens: Token[];
  nativo: boolean;
  i = 0;
  /** Dentro de paréntesis, los saltos de línea no terminan la expresión. */
  parentesis = 0;
  /** En `si f(x) {`, la llave abre el cuerpo del `si`, no un bloque para `f`. */
  sinBloque = false;
  /** En `caso si a => …`, la flecha termina la condición; no crea una función. */
  sinFlecha = false;

  constructor(tokens: Token[], nativo: boolean) { this.tokens = tokens; this.nativo = nativo; }

  get t(): Token { return this.tokens[this.i]; }
  get sig(): Token { return this.tokens[Math.min(this.i + 1, this.tokens.length - 1)]; }
  es(v: string, t = this.t): boolean { return (t.tipo === "simbolo" || t.tipo === "clave") && t.valor === v; }
  /** Palabras como `y`, `como` o `de`, que también pueden ser nombres de variables. */
  esPalabra(v: string, t = this.t): boolean { return t.tipo === "nombre" && t.valor === v; }
  tomar(): Token { const t = this.t; if (t.tipo !== "fin") this.i++; return t; }
  /** Anota el papel del token actual, para el formateador. */
  papel(p: Token["papel"]): this { this.t.papel = p; return this; }
  si(v: string): boolean { if (this.es(v)) { this.i++; return true; } return false; }
  describir(t = this.t): string { return t.tipo === "fin" || t.tipo === "texto" ? t.original : `«${t.original}»`; }
  pedir(v: string, donde: string, pista?: string): Token {
    if (!this.es(v)) throw new ErrorEnie(`Esperaba «${v}» ${donde}, pero encontré ${this.describir()}`, this.t.pos, pista);
    return this.tomar();
  }
  nombre(que: string): Nombre {
    const t = this.t;
    if (t.tipo === "clave") throw new ErrorEnie(`«${t.original}» es una palabra de Ñ y no puede ser ${que}`, t.pos, "Elige otro nombre");
    if (t.tipo !== "nombre") throw new ErrorEnie(`Esperaba ${que}, pero encontré ${this.describir()}`, t.pos);
    this.tomar();
    return { nombre: t.valor, original: t.original, pos: t.pos };
  }
  aislado<T>(parentesis: number, f: () => T): T {
    const p = this.parentesis, s = this.sinBloque, fl = this.sinFlecha;
    this.parentesis = parentesis; this.sinBloque = false; this.sinFlecha = false;
    try { return f(); } finally { this.parentesis = p; this.sinBloque = s; this.sinFlecha = fl; }
  }
  cabecera(): Expr {
    const s = this.sinBloque;
    this.sinBloque = true;
    try { return this.expr(); } finally { this.sinBloque = s; }
  }

  programa(): Sent[] {
    const r: Sent[] = [];
    while (this.si(";"));
    while (this.t.tipo !== "fin") {
      if (this.es("}")) throw new ErrorEnie("Sobra esta llave", this.t.pos);
      r.push(this.sentencia(true));
      this.finSentencia();
    }
    return r;
  }
  finSentencia() {
    if (this.si(";")) { while (this.si(";")); return; }
    if (this.t.tipo === "fin" || this.es("}") || this.t.salto) return;
    throw new ErrorEnie(`No esperaba ${this.describir()} aquí`, this.t.pos, "Cada instrucción va en su propia línea");
  }
  bloque(de: string, alAbrir?: () => void): Sent[] {
    const abre = this.pedir("{", `para empezar ${de}`);
    return this.aislado(0, () => {
      const r: Sent[] = [];
      alAbrir?.();
      while (this.si(";"));
      while (!this.es("}")) {
        if (this.t.tipo === "fin") throw new ErrorEnie(`Falta cerrar ${de}`, abre.pos, "Añade una } al final");
        r.push(this.sentencia(false));
        this.finSentencia();
      }
      this.tomar();
      return r;
    });
  }

  sentencia(raiz: boolean): Sent {
    const t = this.t, pos = t.pos;
    if (t.tipo === "clave") {
      switch (t.valor) {
        case "exportar": {
          this.tomar();
          if (!raiz) throw new ErrorEnie("Solo se puede exportar desde el nivel principal del archivo", pos);
          const s = this.sentencia(true);
          if (s.k === "definir" || s.k === "estructura" || s.k === "enumeracion" || s.k === "interfaz" || s.k === "ampliar" || (s.k === "declarar" && s.constante)) s.exportar = true;
          else if (s.k === "usar") {
            // Ofrece como suyo lo que usa de otro módulo.
            if (s.alias || s.modulo === "js" || s.modulo.startsWith("js:")) throw new ErrorEnie("Para exportar lo de otro módulo, úsalo sin darle nombre", pos, `Escribe: exportar usar "${s.modulo}"`);
            s.exportar = true;
          } else if (s.k === "separar") throw new ErrorEnie("Para exportar, escribe cada constante por separado", pos);
          else throw new ErrorEnie("Solo se pueden exportar funciones, constantes y tipos", pos);
          return s;
        }
        case "variable": case "constante": {
          this.tomar();
          if (this.abreDestino()) {
            const destino = this.destino();
            this.pedir("=", "para dar los valores", "Por ejemplo: constante (a, b) = par");
            return { k: "separar", pos, constante: t.valor === "constante", destino, valor: this.expr() };
          }
          const n = this.nombre("un nombre");
          const tipo = this.si(":") ? this.tipo() : undefined;
          if (this.nativo) return { k: "declarar", ...n, constante: true, tipo, valor: { k: "nulo", pos }, exportar: true };
          this.pedir("=", `para dar valor a «${n.original}»`, `Por ejemplo: ${t.original} ${n.original} = 0`);
          return { k: "declarar", ...n, constante: t.valor === "constante", tipo, valor: this.expr(), exportar: false };
        }
        case "funcion":
          if (this.es("(", this.sig)) break;
          return { k: "definir", pos, fn: this.funcion(true), exportar: this.nativo };
        case "estructura": return this.estructura(raiz);
        case "ampliar": return this.ampliar(raiz);
        case "interfaz": return this.interfaz(raiz);
        case "enumeracion": return this.enumeracion(raiz);
        case "segun": this.tomar(); return { k: "segun", ...this.segun(pos, true) };
        case "usar": return this.usar(raiz);
        case "si":
          if (this.esValorCondicional()) break;
          return this.condicional();
        case "mientras": this.tomar(); return { k: "mientras", pos, cond: this.cabecera(), cuerpo: this.bloque("el bucle") };
        case "repetir": {
          this.tomar();
          const veces = this.cabecera();
          if (this.esPalabra("veces")) this.papel("palabra").tomar();
          return { k: "repetir", pos, veces, cuerpo: this.bloque("el bucle") };
        }
        case "para": {
          this.tomar();
          const vars: Nombre[] = [], separar: Sent[] = [];
          do {
            if (!this.abreDestino()) { vars.push(this.nombre("una variable")); continue; }
            // `para (a, b) en xs` separa el valor al empezar cada vuelta.
            const p = this.t.pos, n = `$p${vars.length}`;
            vars.push({ nombre: n, original: n, pos: p });
            separar.push({ k: "separar", pos: p, constante: true, destino: this.destino(), valor: { k: "nombre", pos: p, nombre: n, original: n } });
          } while (vars.length < 2 && this.si(","));
          this.pedir("en", "en el «para»", "Por ejemplo: para x en lista { … }");
          return { k: "para", pos, vars, en: this.cabecera(), cuerpo: [...separar, ...this.bloque("el bucle")] };
        }
        case "devolver": {
          this.tomar();
          const vacio = this.t.salto || this.es("}") || this.es(";") || this.t.tipo === "fin";
          return { k: "devolver", pos, valor: vacio ? undefined : this.expr() };
        }
        case "romper": case "continuar": this.tomar(); return { k: t.valor, pos };
        case "producir": this.tomar(); return { k: "producir", pos, valor: this.expr() };
        case "lanzar": this.tomar(); return { k: "lanzar", pos, valor: this.expr() };
        case "intentar": {
          this.tomar();
          const cuerpo = this.bloque("el «intentar»");
          let error: Nombre | undefined, captura: Sent[] | undefined, finalmente: Sent[] | undefined;
          if (this.si("capturar")) {
            if (!this.es("{")) error = this.nombre("un nombre para el error");
            captura = this.bloque("el «capturar»");
          }
          if (this.si("finalmente")) finalmente = this.bloque("el «finalmente»");
          if (!captura && !finalmente) throw new ErrorEnie("A este «intentar» le falta un «capturar»", pos);
          return { k: "intentar", pos, cuerpo, error, captura, finalmente };
        }
        case "sino": throw new ErrorEnie("Este «sino» no tiene un «si» delante", pos);
      }
    }
    if (this.nativo && this.esPalabra("suspende")) {
      this.tomar();
      const fn = this.funcion(true);
      fn.suspende = true;
      return { k: "definir", pos, fn, exportar: true };
    }
    if (this.es("{")) throw new ErrorEnie("No esperaba una llave aquí", pos, "Un bloque necesita algo delante, como «si» o «repetir»");
    const e = this.expr();
    const op = this.t;
    if (["=", "+=", "-=", "*=", "/="].some((o) => this.es(o))) {
      if (e.k === "tupla" && op.valor === "=") {
        const destinos = e.partes.map((x) => { if (x.k !== "nombre") throw new ErrorEnie("Aquí solo pueden ir variables", x.pos); return x; });
        this.tomar();
        return { k: "asignar_varias", pos: e.pos, destinos, valor: this.expr() };
      }
      if (e.k !== "nombre" && e.k !== "miembro" && e.k !== "indice") throw new ErrorEnie("No se puede guardar un valor aquí", e.pos, e.k === "quizas" ? "Compruébalo antes con «si … != nulo»" : undefined);
      this.tomar();
      return { k: "asignar", pos: e.pos, op: op.valor, destino: e, valor: this.expr() };
    }
    return { k: "expresion", pos, expr: e };
  }

  abreDestino(): boolean { return this.es("(") || this.es("[") || this.es("{"); }
  destino(): Destino {
    const pos = this.t.pos;
    return this.aislado(1, (): Destino => {
      if (this.si("(")) {
        const partes: Destino[] = [];
        do partes.push(this.destino()); while (this.si(",") && !this.es(")"));
        this.pedir(")", "después de los nombres");
        if (partes.length < 2) throw new ErrorEnie("Una tupla tiene al menos dos valores", pos, "Para un solo valor, quita los paréntesis");
        return { k: "tupla", pos, partes };
      }
      if (this.si("[")) {
        const partes: Destino[] = [];
        let resto: Destino | undefined;
        while (!this.es("]")) {
          if (resto) throw new ErrorEnie("«...» solo puede ir en el último nombre", resto.pos);
          if (this.si("...")) resto = { k: "nombre", pos: this.t.pos, a: this.nombre("un nombre para el resto") };
          else partes.push(this.destino());
          if (!this.si(",")) break;
        }
        this.pedir("]", "después de los nombres");
        return { k: "lista", pos, partes, resto };
      }
      if (this.si("{")) {
        const partes: { campo: Nombre; a: Destino }[] = [];
        while (!this.es("}")) {
          const campo = this.nombre("un campo");
          partes.push({ campo, a: this.si(":") ? this.destino() : { k: "nombre", pos: campo.pos, a: { ...campo } } });
          if (!this.si(",")) break;
        }
        this.pedir("}", "después de los campos");
        return { k: "campos", pos, partes };
      }
      return { k: "nombre", pos, a: this.nombre("un nombre") };
    });
  }

  condicional(): Sent {
    const pos = this.tomar().pos;
    const cond = this.cabecera();
    if (this.es("=")) throw new ErrorEnie("Para comparar se usa ==, no =", this.t.pos);
    const siSi = this.bloque("el «si»");
    let siNo: Sent[] | undefined;
    // En un «según», `sino =>` es su última rama, y no lo contrario de este «si».
    if (this.es("sino") && !this.es("=>", this.sig) && this.si("sino")) siNo = this.es("si") ? [this.condicional()] : this.bloque("el «sino»");
    return { k: "si", pos, cond, siSi, siNo };
  }
  /** Distingue `si x entonces a sino b` (un valor) de `si x { … }` (una instrucción). */
  esValorCondicional(): boolean {
    for (let j = this.i + 1, nivel = 0; j < this.tokens.length; j++) {
      const t = this.tokens[j];
      if (nivel === 0 && this.esPalabra("entonces", t)) return true;
      if (nivel === 0 && (this.es("{", t) || t.salto)) return false;
      if (this.es("(", t) || this.es("[", t)) nivel++;
      if (this.es(")", t) || this.es("]", t)) nivel--;
    }
    return false;
  }

  estructura(raiz: boolean): Sent {
    const pos = this.tomar().pos;
    if (!raiz) throw new ErrorEnie("Las estructuras van en el nivel principal del archivo", pos);
    const n = this.nombre("un nombre de estructura"), genericos = this.genericos();
    const cumple: TipoEscrito[] = [];
    if (this.si(":")) do cumple.push(this.tipo()); while (this.si(","));
    const abre = this.pedir("{", "para empezar la estructura");
    const campos: Parametro[] = [], metodos: Funcion[] = [], operadores: Funcion[] = [];
    let desde: Funcion | undefined;
    this.aislado(0, () => {
      while (!this.si("}")) {
        if (this.t.tipo === "fin") throw new ErrorEnie("Falta cerrar la estructura", abre.pos, "Añade una } al final");
        const suspende = this.nativo && this.esPalabra("suspende");
        if (suspende) this.tomar();
        if (this.es("funcion")) metodos.push(Object.assign(this.funcion(true), { suspende }));
        else if (this.esOperador()) operadores.push(this.operador(true));
        else if (this.esPalabra("desde") && this.es("(", this.sig)) {
          const t = this.tomar();
          if (desde) throw new ErrorEnie("«desde» está repetido", t.pos);
          const params = this.parametros(), retorno = this.si(":") ? this.tipo() : undefined;
          desde = { k: "funcion", pos: t.pos, nombre: "desde", original: "desde", genericos: [], params, retorno, cuerpo: this.bloque("el «desde»") };
        } else {
          const c = this.nombre("un campo");
          this.pedir(":", `después del campo «${c.original}»`, `Indica su tipo: ${c.original}: Texto`);
          const tipo = this.tipo();
          campos.push({ ...c, tipo, defecto: this.si("=") ? this.expr() : undefined });
        }
        if (!this.si(",")) this.finSentencia();
      }
    });
    return { k: "estructura", ...n, genericos, campos, metodos, operadores, desde, cumple, exportar: this.nativo };
  }
  /** `operador` solo es especial delante de un símbolo: también puede ser el nombre de un campo. */
  esOperador(): boolean { return this.esPalabra("operador") && this.sig.tipo === "simbolo" && ![":", "(", ".", "="].includes(this.sig.valor); }
  operador(enEstructura = false): Funcion {
    this.papel("palabra").tomar();
    const t = this.papel("definido").tomar(), pos = t.pos;
    if (t.valor === "<" && !enEstructura) throw new ErrorEnie("El operador < solo se define dentro de la estructura", pos);
    if (!["+", "-", "*", "/", "%", "**", "<"].includes(t.valor)) {
      throw new ErrorEnie(`No se puede definir el operador ${t.valor}`, pos, [">", "<=", ">="].includes(t.valor) ? "Define solo <, y los demás salen de él" : "Se pueden definir +, -, *, /, %, ** y <");
    }
    const params = this.parametros(), n = `operador ${t.valor}`;
    const retorno = this.si(":") ? this.tipo() : undefined;
    return { k: "funcion", pos, nombre: n, original: n, genericos: [], params, retorno, cuerpo: this.bloque("el operador") };
  }
  /** Lo que una estructura promete tener. Los métodos con cuerpo se heredan si no se escriben. */
  interfaz(raiz: boolean): Sent {
    const pos = this.tomar().pos;
    if (!raiz) throw new ErrorEnie("Las interfaces van en el nivel principal del archivo", pos);
    const n = this.nombre("un nombre de interfaz"), genericos = this.genericos();
    const abre = this.pedir("{", "para empezar la interfaz");
    const campos: Parametro[] = [], metodos: Funcion[] = [];
    this.aislado(0, () => {
      while (!this.si("}")) {
        if (this.t.tipo === "fin") throw new ErrorEnie("Falta cerrar la interfaz", abre.pos, "Añade una } al final");
        if (this.esOperador()) throw new ErrorEnie("Las interfaces no pueden llevar operadores", this.t.pos, "Defínelo aparte: ampliar MiInterfaz { operador … }");
        if (this.es("funcion")) metodos.push(this.funcion(true, true));
        else {
          const c = this.nombre("un campo");
          this.pedir(":", `después del campo «${c.original}»`, `Indica su tipo: ${c.original}: Texto`);
          campos.push({ ...c, tipo: this.tipo() });
          if (this.es("=")) throw new ErrorEnie("Los campos de una interfaz no llevan valor", this.t.pos, "El valor lo pone cada estructura");
        }
        if (!this.si(",")) this.finSentencia();
      }
    });
    return { k: "interfaz", ...n, genericos, campos, metodos, exportar: false };
  }

  /** Añade métodos a un tipo que ya existe: `ampliar<T> Lista<T> { … }`. */
  ampliar(raiz: boolean): Sent {
    const pos = this.tomar().pos;
    if (!raiz) throw new ErrorEnie("«ampliar» va en el nivel principal del archivo", pos);
    const genericos = this.genericos(), tipo = this.tipo();
    const abre = this.pedir("{", "para empezar los métodos");
    const metodos: Funcion[] = [], operadores: Funcion[] = [];
    this.aislado(0, () => {
      while (!this.si("}")) {
        if (this.t.tipo === "fin") throw new ErrorEnie("Falta cerrar el «ampliar»", abre.pos, "Añade una } al final");
        if (this.esOperador()) operadores.push(this.operador());
        else if (this.es("funcion")) metodos.push(this.funcion(true));
        else throw new ErrorEnie(`Esperaba un método, pero encontré ${this.describir()}`, this.t.pos, "«ampliar» solo puede añadir funciones y operadores");
        this.finSentencia();
      }
    });
    return { k: "ampliar", pos, tipo, genericos, metodos, operadores, exportar: false };
  }

  enumeracion(raiz: boolean): Sent {
    const pos = this.tomar().pos;
    if (!raiz) throw new ErrorEnie("Las enumeraciones van en el nivel principal del archivo", pos);
    const n = this.nombre("un nombre de enumeración"), genericos = this.genericos();
    const abre = this.pedir("{", "para empezar la enumeración");
    const casos: Caso[] = [];
    this.aislado(0, () => {
      while (!this.si("}")) {
        if (this.t.tipo === "fin") throw new ErrorEnie("Falta cerrar la enumeración", abre.pos, "Añade una } al final");
        const c = this.nombre("un caso");
        casos.push({ ...c, campos: this.es("(") ? this.parametros() : [] });
        if (!this.si(",")) this.finSentencia();
      }
    });
    return { k: "enumeracion", ...n, genericos, casos, exportar: false };
  }

  /** Como instrucción, cada rama ejecuta algo; como valor, cada rama da un valor. */
  segun(pos: Token["pos"], instruccion: boolean): Segun {
    const valor = this.cabecera();
    const abre = this.pedir("{", "para empezar el «según»");
    return this.aislado(0, () => {
      const ramas: Rama[] = [];
      let sino: Rama | undefined;
      while (!this.si("}")) {
        const t = this.t;
        if (t.tipo === "fin") throw new ErrorEnie("Falta cerrar el «según»", abre.pos, "Añade una } al final");
        if (sino) throw new ErrorEnie("«sino» tiene que ser el último caso", sino.pos);
        const rama: Rama = { pos: t.pos, patrones: [] };
        if (this.si("sino")) sino = rama;
        else {
          do rama.patrones.push(this.patron()); while (this.si(","));
          if (this.si("si")) {
            this.sinFlecha = true;
            rama.guarda = this.expr();
            this.sinFlecha = false;
          }
          ramas.push(rama);
        }
        this.pedir("=>", "después del caso", "Por ejemplo: Pendiente => mostrar(\"…\")");
        if (!instruccion) rama.valor = this.salida();
        else rama.cuerpo = this.es("{") ? this.bloque("el caso") : [this.sentencia(false)];
        if (!this.si(",")) this.finSentencia();
      }
      return { pos, valor, ramas, sino };
    });
  }
  patron(): Patron {
    const t = this.t, pos = t.pos;
    if (t.tipo === "nombre") {
      const n = this.nombre("un caso");
      if (this.es(".")) throw new ErrorEnie("Aquí basta con el nombre del caso", pos, "Por ejemplo, Pagada en lugar de Estado.Pagada");
      if (!this.si("(")) return { k: "caso", ...n };
      const vars: Nombre[] = [];
      while (!this.es(")")) { vars.push(this.nombre("un nombre para el dato")); if (!this.si(",")) break; }
      this.pedir(")", "después de los datos del caso");
      return { k: "caso", ...n, vars };
    }
    const literal = (): Expr => {
      const p = this.t.pos;
      if (this.es("-")) {
        this.papel("signo").tomar();
        if (this.t.tipo !== "numero") throw new ErrorEnie(`Esperaba un número, pero encontré ${this.describir()}`, this.t.pos);
        return { k: "unario", pos: p, op: "-", expr: this.primaria() };
      }
      const vale = this.t.tipo === "numero" || this.t.tipo === "texto" || ["verdadero", "falso", "nulo"].some((x) => this.es(x));
      if (!vale) throw new ErrorEnie(`Esperaba un caso, pero encontré ${this.describir()}`, p, "Un caso es un nombre, un valor escrito, un rango como 1..5 o «sino»");
      return this.primaria();
    };
    const desde = literal();
    const excluye = this.es("..<");
    if (!excluye && !this.es("..")) return { k: "valor", pos, valor: desde };
    this.tomar();
    return { k: "rango", pos, desde, hasta: literal(), excluye };
  }

  usar(raiz: boolean): Sent {
    const pos = this.tomar().pos;
    if (!raiz) throw new ErrorEnie("«usar» va en el nivel principal del archivo", pos);
    const nombres: Nombre[] = [];
    if (this.t.tipo === "nombre") {
      do nombres.push(this.nombre("un nombre")); while (this.si(","));
      if (!this.esPalabra("de")) throw new ErrorEnie(`Esperaba «de» y el módulo, pero encontré ${this.describir()}`, this.t.pos, 'Por ejemplo: usar nota de "ñ/musica"');
      this.papel("palabra").tomar();
    }
    const m = this.t;
    if (m.tipo !== "texto" || !m.valor) throw new ErrorEnie("Esperaba el nombre de un módulo entre comillas", m.pos, 'Por ejemplo: usar "ñ/musica"');
    this.tomar();
    let alias: Nombre | undefined;
    if (!nombres.length && this.esPalabra("como") && !this.t.salto) { this.papel("palabra").tomar(); alias = this.nombre("un nombre"); }
    return { k: "usar", pos: m.pos, modulo: m.valor, alias, nombres: nombres.length ? nombres : undefined };
  }

  tipo(): TipoEscrito {
    const pos = this.t.pos;
    if (this.si("(")) {
      const params: TipoEscrito[] = [];
      while (!this.es(")")) { params.push(this.tipo()); if (!this.si(",")) break; }
      this.pedir(")", "en el tipo");
      if (!this.es("=>") && params.length === 1) return this.si("?") ? { ...params[0], nulable: true } : params[0];
      if (!this.es("=>") && params.length) return { pos, nombre: "", original: "", args: [], tupla: params, nulable: this.si("?") };
      this.pedir("=>", "en el tipo de la función", "Por ejemplo: (Número) => Texto");
      return { pos, nombre: "", original: "", args: [], nulable: false, params, retorno: this.tipo() };
    }
    let n = this.nombre("un tipo"), modulo: Nombre | undefined;
    if (this.si(".")) { modulo = n; n = this.nombre("un tipo"); }
    const r: TipoEscrito = { ...n, args: [], nulable: false, modulo };
    if (this.es("<")) {
      this.papel("angulo").tomar();
      do r.args.push(this.tipo()); while (this.si(","));
      this.papel("angulo").pedir(">", "al final del tipo");
    }
    if (this.si("?")) r.nulable = true;
    return r;
  }

  funcion(conNombre: boolean, cuerpoOpcional = false): Funcion {
    const pos = this.pedir("funcion", "aquí").pos;
    const n = conNombre ? this.nombre("un nombre de función") : undefined;
    const genericos = this.genericos();
    const params = this.parametros();
    const retorno = this.si(":") ? this.tipo() : undefined;
    const cuerpo = this.nativo || (cuerpoOpcional && !this.es("{")) ? undefined : this.bloque("la función");
    return { k: "funcion", pos: n?.pos ?? pos, nombre: n?.nombre, original: n?.original, genericos, params, retorno, cuerpo };
  }
  /** `<T, U>`: tipos que se deciden al usar lo que se está definiendo. */
  genericos(): string[] {
    const r: string[] = [];
    if (!this.es("<")) return r;
    this.papel("angulo").tomar();
    do {
      const n = this.nombre("un tipo genérico");
      if (r.includes(n.nombre)) throw new ErrorEnie(`«${n.original}» está repetido`, n.pos);
      r.push(n.nombre);
    } while (this.si(","));
    this.papel("angulo").pedir(">", "después de los tipos genéricos");
    return r;
  }
  parametros(): Parametro[] {
    this.pedir("(", "para los parámetros");
    return this.aislado(1, () => {
      const r: Parametro[] = [];
      while (!this.es(")")) {
        const resto = this.nativo && this.si("...");
        const n = this.nombre("un parámetro");
        const tipo = this.si(":") ? this.tipo() : undefined;
        r.push({ ...n, tipo, defecto: this.si("=") ? this.expr() : undefined, resto });
        if (!this.si(",")) break;
      }
      this.pedir(")", "después de los parámetros");
      return r;
    });
  }

  // ── Expresiones ──────────────────────────────────────────────

  expr(): Expr { return this.binaria(0); }

  binaria(min: number): Expr {
    let izq = this.prefijo();
    for (;;) {
      const t = this.t;
      const palabra = t.tipo === "nombre" && (t.valor === "y" || t.valor === "o");
      if (t.tipo !== "simbolo" && !palabra) return izq;
      const p = PRECEDENCIA[t.valor];
      if (p === undefined || p < min) return izq;
      if (t.salto && !this.parentesis && t.valor !== "??") return izq;
      if (palabra) this.papel("operador");
      this.tomar();
      const der = t.valor === "??" && this.es("lanzar") ? this.salida() : this.binaria(t.valor === "**" ? p : p + 1);
      izq = t.valor === ".." || t.valor === "..<"
        ? { k: "rango", pos: izq.pos, desde: izq, hasta: der, excluye: t.valor === "..<" }
        : { k: "binario", pos: t.pos, op: t.valor, izq, der };
    }
  }
  /** Un valor, o `lanzar` en su lugar. */
  salida(): Expr {
    const { pos } = this.t;
    return this.si("lanzar") ? { k: "lanzar", pos, valor: this.expr() } : this.expr();
  }
  prefijo(): Expr {
    const pos = this.t.pos;
    if (this.si("no")) return { k: "unario", pos, op: "no", expr: this.binaria(3) };
    if (this.es("-")) { this.papel("signo").tomar(); return { k: "unario", pos, op: "-", expr: this.binaria(10) }; }
    const { inicio } = this.t;
    return this.sufijos(this.primaria(), inicio);
  }

  sufijos(e: Expr, inicio: number): Expr {
    for (;;) {
      const t = this.t;
      if (this.es(".") || this.es("?.")) {
        const quizas = this.tomar().valor === "?.";
        // Tras un punto vale cualquier palabra, también las de Ñ.
        if (this.t.tipo !== "nombre" && this.t.tipo !== "clave") throw new ErrorEnie(`Esperaba un nombre después del punto, pero encontré ${this.describir()}`, this.t.pos);
        const n = this.tomar();
        const hueco: Hueco = { k: "hueco", pos: e.pos }, obj = e;
        e = { k: "miembro", pos: n.pos, obj: quizas ? hueco : obj, nombre: n.valor, original: n.original };
        if (this.es("{") && !this.sinBloque && !this.t.salto) e = this.bloqueFinal({ k: "llamada", pos: e.pos, inicio, fn: e, args: [] });
        // Si es nulo, tampoco se calcula lo que viene detrás.
        if (quizas) return { k: "quizas", pos: t.pos, obj, hueco, resto: this.sufijos(e, inicio) };
      } else if (t.salto) return e;
      else if (this.es("(")) e = this.bloqueFinal({ k: "llamada", pos: e.pos, inicio, fn: e, args: this.argumentos() });
      else if (this.es("[")) {
        this.tomar();
        const indice = this.aislado(1, () => this.expr());
        this.pedir("]", "para cerrar el índice");
        e = { k: "indice", pos: t.pos, obj: e, indice };
      } else return e;
    }
  }
  argumentos(): Argumento[] {
    this.tomar();
    return this.aislado(1, () => {
      const r: Argumento[] = [];
      while (!this.es(")")) {
        const pos = this.t.pos;
        let nombre: string | undefined;
        if (this.t.tipo === "nombre" && this.es(":", this.sig)) { nombre = this.tomar().valor; this.tomar(); }
        else if (r.at(-1)?.nombre) throw new ErrorEnie("Después de un argumento con nombre, los demás también lo necesitan", pos);
        r.push({ nombre, pos, valor: this.expr() });
        if (!this.si(",")) break;
      }
      this.pedir(")", "para cerrar los argumentos", "Separa los argumentos con comas");
      return r;
    });
  }
  /** `f(x) { … }` pasa el bloque a `f` como último argumento. Puede recibir valores: `f(x) { a, b => … }`. */
  bloqueFinal(e: Llamada): Expr {
    e.fin = this.tokens[this.i - 1].fin;
    if (this.sinBloque || !this.es("{") || this.t.salto) return e;
    const pos = this.t.pos;
    let params: Parametro[] = [];
    const cuerpo = this.bloque("el bloque", () => {
      if (this.es("(") && this.esFlecha()) params = this.parametros();
      else if (this.recibe()) do { const { pos, valor, original } = this.tomar(); params.push({ nombre: valor, original, pos }); } while (this.si(","));
      else return;
      this.pedir("=>", "en el bloque");
    });
    e.args.push({ pos, esBloque: true, valor: { k: "funcion", pos, genericos: [], params, cuerpo } });
    e.fin = this.tokens[this.i - 1].fin;
    return e;
  }
  /** Si lo que viene es `a =>` o `a, b =>`. */
  private recibe(): boolean {
    for (let j = this.i; this.tokens[j]?.tipo === "nombre"; j += 2) {
      if (this.es("=>", this.tokens[j + 1])) return true;
      if (!this.es(",", this.tokens[j + 1])) return false;
    }
    return false;
  }

  texto(t: Token): Expr {
    return {
      k: "texto", pos: t.pos,
      partes: t.partes!.map((p) => {
        if (typeof p === "string") return p;
        const a = new Analizador(p, false);
        a.parentesis = 1;
        const e = a.expr();
        if (a.t.tipo !== "fin") throw new ErrorEnie(`No esperaba ${a.describir()} dentro del texto`, a.t.pos);
        return e;
      }),
    };
  }

  esFlecha(): boolean {
    for (let j = this.i, nivel = 0; j < this.tokens.length; j++) {
      const t = this.tokens[j];
      if (this.es("(", t)) nivel++;
      if (this.es(")", t) && --nivel === 0) return !!this.tokens[j + 1] && this.es("=>", this.tokens[j + 1]);
    }
    return false;
  }
  flecha(pos: Token["pos"], params: Parametro[]): Expr {
    this.pedir("=>", "en la función");
    if (this.es("{")) return { k: "funcion", pos, genericos: [], params, cuerpo: this.bloque("la función") };
    const valor = this.salida();
    if (valor.k === "lanzar") return { k: "funcion", pos, genericos: [], params, cuerpo: [valor] };
    return { k: "funcion", pos, genericos: [], params, cuerpo: [{ k: "devolver", pos: valor.pos, valor }] };
  }

  primaria(): Expr {
    const t = this.t, pos = t.pos;
    if (t.tipo === "numero") { this.tomar(); return { k: "numero", pos, valor: t.valor }; }
    if (t.tipo === "texto") { this.tomar(); return this.texto(t); }
    if (t.tipo === "nombre") {
      this.tomar();
      if (this.es("=>") && !this.sinFlecha) return this.flecha(pos, [{ nombre: t.valor, original: t.original, pos }]);
      const e: Expr = { k: "nombre", pos, nombre: t.valor, original: t.original };
      if (!this.sinBloque && !this.t.salto) {
        // Forma corta: `en_vivo "bajo" { … }` y `hilo { … }`.
        if (this.t.tipo === "texto" && this.es("{", this.sig) && !this.sig.salto) {
          const x = this.tomar();
          return this.bloqueFinal({ k: "llamada", pos, inicio: t.inicio, fn: e, args: [{ pos: x.pos, valor: this.texto(x) }] });
        }
        if (this.es("{")) return this.bloqueFinal({ k: "llamada", pos, inicio: t.inicio, fn: e, args: [] });
      }
      return e;
    }
    if (this.es("(")) {
      if (!this.sinFlecha && this.esFlecha()) return this.flecha(pos, this.parametros());
      this.tomar();
      return this.aislado(1, () => {
        const partes = [this.expr()];
        while (this.si(",")) partes.push(this.expr());
        this.pedir(")", "para cerrar el paréntesis");
        return partes.length === 1 ? partes[0] : { k: "tupla", pos, partes } as Expr;
      });
    }
    if (this.si("[")) {
      const elementos = this.aislado(1, () => {
        const r: Expr[] = [];
        while (!this.es("]")) { r.push(this.expr()); if (!this.si(",")) break; }
        this.pedir("]", "para cerrar la lista", "Separa los elementos con comas");
        return r;
      });
      return { k: "lista", pos, elementos };
    }
    if (this.si("{")) {
      const pares = this.aislado(1, () => {
        const r: { clave: string; valor: Expr }[] = [];
        while (!this.es("}")) {
          const c = this.tomar();
          if (c.tipo !== "nombre" && c.tipo !== "clave" && !(c.tipo === "texto" && c.partes!.length === 1 && typeof c.partes![0] === "string")) {
            throw new ErrorEnie(`Esperaba una clave, pero encontré ${this.describir(c)}`, c.pos, 'Por ejemplo: { nombre: "Ana" }');
          }
          this.pedir(":", "después de la clave");
          r.push({ clave: c.tipo === "texto" ? c.valor : c.original, valor: this.expr() });
          if (!this.si(",")) break;
        }
        this.pedir("}", "para cerrar el mapa", "Separa los pares con comas");
        return r;
      });
      return { k: "mapa", pos, pares };
    }
    if (t.tipo === "clave") {
      if (t.valor === "verdadero" || t.valor === "falso") { this.tomar(); return { k: "logico", pos, valor: t.valor === "verdadero" }; }
      if (t.valor === "nulo") { this.tomar(); return { k: "nulo", pos }; }
      if (t.valor === "este") { this.tomar(); return { k: "este", pos }; }
      if (t.valor === "funcion") return this.funcion(false);
      if (t.valor === "segun") { this.tomar(); return { k: "segun", ...this.segun(pos, false) }; }
      if (t.valor === "si") {
        this.tomar();
        const cond = this.expr();
        if (!this.esPalabra("entonces")) throw new ErrorEnie(`Esperaba «entonces», pero encontré ${this.describir()}`, this.t.pos, "Como valor se escribe: si x > 0 entonces a sino b");
        this.papel("palabra").tomar();
        const siSi = this.salida();
        this.pedir("sino", "en este «si … entonces»");
        return { k: "elegir", pos, cond, siSi, siNo: this.salida() };
      }
    }
    throw new ErrorEnie(`Esperaba un valor, pero encontré ${this.describir()}`, pos, this.es("lanzar") ? "Como valor solo se usa tras ??, o en las salidas de «si … entonces … sino» y de «según»" : undefined);
  }
}
