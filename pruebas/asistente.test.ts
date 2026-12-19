import assert from "node:assert/strict";
import { test } from "node:test";
import { analizar, buscar, completar, explicar } from "../src/nucleo/asistente.ts";
import { FIRMAS_GLOBALES, FIRMAS_METODOS } from "../src/nucleo/firmas.ts";
import { filtrar, plantilla } from "../web/ayudante.ts";
import type { Entorno } from "../src/nucleo/compilador.ts";
import { BIBLIOTECAS } from "../src/terminal.ts";

const M = `exportar estructura Punto { x: Número }\nexportar función doble(n: Número): Número { devolver n * 2 }\nexportar ampliar Texto { función eco() { devolver este + este } }\nexportar enumeración Color { Rojo, Verde(tono: Número) }`;
const entorno = (fuente: string): Entorno => ({
  leer: (id) => ({ p: fuente, "./m": M })[id], resolver: (_, r) => r,
  firmas: Object.fromEntries(Object.entries(BIBLIOTECAS).map(([n, b]) => [n, b.firmas])),
});
/** Quita la marca | de la fuente y dice en qué línea y columna estaba. */
function donde(conMarca: string) {
  const antes = conMarca.slice(0, conMarca.indexOf("|")).split("\n");
  return { fuente: conMarca.replace("|", ""), linea: antes.length, columna: antes.at(-1)!.length + 1 };
}
const sugiere = (nombre: string, conMarca: string, hay: string[], falta: string[] = []) => test(`sugiere ${nombre}`, () => {
  const { fuente, linea, columna } = donde(conMarca), r = completar("p", entorno(fuente), linea, columna).map((s) => s.nombre);
  for (const n of hay) assert.ok(r.includes(n), `falta ${n} en ${r.slice(0, 40).join(", ")}`);
  for (const n of falta) assert.ok(!r.includes(n), `sobra ${n}`);
  assert.equal(new Set(r).size, r.length, "hay repetidos");
});
const explica = (nombre: string, conMarca: string, texto: string | undefined, lugar?: string) => test(`explica ${nombre}`, () => {
  const { fuente, linea, columna } = donde(conMarca), a = buscar(analizar("p", entorno(fuente)), linea, columna);
  assert.equal(a?.texto(), texto);
  assert.equal(a?.lugar && `${a.lugar.modulo}:${a.lugar.pos.linea}:${a.lugar.pos.columna}`, lugar);
});

const E = `usar "./m"\nestructura Cliente { nombre: Texto\n saldo: Decimal = 0\n función debe(): Lógico { devolver este.saldo < 0 } }\nconstante c = Cliente("Ana")\n`;

sugiere("lo que hay a la vista", `${E}función f(uno: Número) { variable dos = 1\n  mos| }`, ["uno", "dos", "c", "Cliente", "doble", "mostrar", "devolver", "Número"], ["nombre", "Rojo", "marca_del_cursor"]);
sugiere("campos y métodos", `${E}mostrar(c.|)`, ["nombre", "saldo", "debe"], ["mostrar", "si"]);
sugiere("métodos a medio escribir, con la línea sin acabar", `${E}c.nombre.ma|\nmostrar(1)`, ["mayúsculas", "eco", "longitud"], ["saldo"]);
sugiere("métodos de listas según su tipo", `constante l = [1]\nl.mapear(x => x.|)`, ["redondear"], ["longitud"]);
sugiere("lo que tiene un módulo", `usar "ñ/musica" como m\nm.|`, ["nota", "Do4", "en_vivo"], ["raiz"]);
sugiere("casos de una enumeración", `${E}constante x = Color.|`, ["Rojo", "Verde"], ["c"]);
sugiere("casos en un según sin terminar", `${E}función f(x: Color) { según x {\n  Ro|\n} }`, ["Rojo", "Verde"], ["mostrar", "devolver"]);
sugiere("tipos", `${E}función f<T>(x: Cl|) { }`, ["Cliente", "Punto", "Número", "Lista", "T"], ["mostrar", "c"]);
sugiere("tras una condición sin cuerpo", `${E}si c.| `, ["saldo"], ["mostrar"]);
sugiere("módulos", `usar "ñ/|"`, ["ñ/música", "ñ/fechas", "ñ/datos"], ["mostrar"]);
sugiere("cómo leer una estructura", `usar "ñ/fechas"\nFecha.|`, ["desde"], ["dias"]);
sugiere("algo aunque el resto esté roto", `constante precio = 1\nfunción ( {\n pre|`, ["precio", "función"]);
sugiere("nada en un número", `constante x = 1.|`, [], ["mostrar", "redondear"]);
sugiere("nada al inventar un nombre", `variable x| = 1`, [], ["mostrar"]);

explica("una función de otro módulo", `${E}do|ble(1)`, "función doble(n: Número): Número", "./m:2:18");
explica("una variable, donde se usa", `${E}mostrar(|c)`, "constante c: Cliente", "p:5:11");
explica("una variable, donde se declara", `variable to|tal = 1.5`, "variable total: Número", "p:1:10");
explica("lo que se sabe tras comprobarlo", `función f(t: Texto?) { si t != nulo { mostrar(|t) } }`, "variable t: Texto", "p:1:11");
explica("un campo", `${E}mostrar(c.sal|do)`, "saldo: Decimal", "p:3:2");
explica("un método propio", `${E}c.de|be()`, "función debe(): Lógico", "p:4:10");
explica("un método del lenguaje", `[1].ma|pear(x => x)`, "función mapear<U>(función_: (T) => U): Lista<U>");
explica("un método añadido", `${E}"a".ec|o()`, "función eco(): Texto", "./m:3:34");
explica("una estructura al crearla", `${E}Clie|nte("x")`, "estructura Cliente(nombre: Texto, saldo: Decimal = …)", "p:2:12");
explica("un tipo", `${E}variable x: Clie|nte = c`, "estructura Cliente(nombre: Texto, saldo: Decimal = …)", "p:2:12");
explica("un caso con datos", `${E}mostrar(Color.Ver|de(1))`, "Color.Verde(tono: Número)", "./m:4:36");
explica("una biblioteca en JavaScript, sin lugar", `usar "ñ/musica"\nno|ta(Do4)`, 'función nota(tono: Cualquiera, duración: Número = …, volumen: Número = …, sinte: Texto = …, ataque: Número? = …, caída: Número? = …, sostén: Número? = …, relajación: Número? = …, corte: Número? = …, resonancia: Número = …, lado: Número = …, vibrato: Número = …, barrido: Número = …): Sonando');
explica("nada en un hueco", `mostrar(1) | `, undefined);

test("los errores no impiden explicar el resto, y llevan su módulo", () => {
  const a = analizar("p", entorno(`${E}mostrar(noexiste)\nmostrar(c)`));
  assert.deepEqual(a.errores.map((e) => `${e.modulo}:${e.posicion.linea} ${e.message}`), ["p:6 No existe «noexiste»"]);
  assert.equal(buscar(a, 7, 9)?.texto(), "constante c: Cliente");
  const roto = analizar("p", entorno("si {"));
  assert.equal(roto.errores.length, 1);
  assert.equal(analizar("p", entorno(`usar "./nada"`)).errores[0].message, 'No encuentro el archivo "./nada"');
});

sugiere("tras ?., lo que tiene si no es nulo", `${E}constante d: Cliente? = c\nmostrar(d?.|)`, ["nombre", "saldo", "debe"], ["mostrar"]);

// ── Dentro de los textos ──

const M1 = `usar "ñ/música"\n`, P1 = `usar "ñ/patrones"\n`;
sugiere("los instrumentos", `${M1}nota(Do4, sinte: "pi|")`, ["piano", "triángulo", "órgano"], ["bombo", "mostrar", "si"]);
sugiere("los efectos, con todo por cerrar", `${M1}en_vivo "a" {\n  con_efecto("|\n}`, ["eco", "reverberación"], ["piano"]);
sugiere("las escalas y los acordes, por su sitio", `${M1}constante e = [escala(Do4, "|")]`, ["pentatónica", "flamenca"], ["mayor7"]);
sugiere("lo que suena en un patrón", `${P1}sonar("a", golpes("bombo ca|"))`, ["caja", "charles"], ["piano"]);
sugiere("los instrumentos de un patrón, sin cerrar", `${P1}sonar("a", notas("do4").sinte("|`, ["campana"], ["bombo"]);
sugiere("nada en un texto cualquiera", `mostrar("ho|")`, [], ["mostrar", "piano", "si"]);
sugiere("nombres en lo que va entre llaves", `constante precio = 1\nmostrar("son {pre|}")`, ["precio"], ["piano"]);
sugiere("nada en un comentario", `mostrar(1) // ho|`, [], ["mostrar", "si"]);
test("los sonidos propios salen los primeros", () => {
  const { fuente, linea, columna } = donde(`${M1}tocar("|")`);
  assert.equal(completar("p", entorno(fuente), linea, columna, { "tocar.muestra": ["mi_voz"] })[0].nombre, "mi_voz");
});

// ── Qué hace cada cosa ──

const cuenta = (nombre: string, conMarca: string, texto: RegExp | undefined, doc?: RegExp) => test(`cuenta ${nombre}`, () => {
  const { fuente, linea, columna } = donde(conMarca), x = explicar("p", entorno(fuente), linea, columna);
  if (!texto) { assert.equal(x, undefined); return; }
  assert.match(x?.texto ?? "", texto);
  if (doc) assert.match(x?.doc ?? "", doc); else assert.equal(x?.doc, undefined);
});
cuenta("una función de biblioteca", `${M1}espe|rar(1)`, /^función esperar/, /Deja pasar esos pulsos/);
cuenta("un método", `mostrar([1].inver|tida())`, /invertida\(\)/, /al revés/);
cuenta("una biblioteca escrita en Ñ", `${M1}mostrar(uno_de_|cada(3))`, /^función uno_de_cada/, /una de cada tantas veces/);
cuenta("una función propia, con el comentario que tiene encima", `// Suma dos\n// números.\nfunción suma(a: Número, b: Número) { devolver a + b }\nmostrar(su|ma(1, 2))`, /^función suma/, /^Suma dos números\.$/);
cuenta("una estructura propia y lo que tiene", `// Alguien.\nestructura P {\n  n: Número\n  /* Uno\n   * más. */\n  función más() { devolver este.n + 1 }\n}\nmostrar(P(1).m|ás())`, /^función más/, /^Uno más\.$/);
cuenta("una función sin comentario", `función f() {}\n\n// Otra cosa.\n\nfunción g() {}\n|g()`, /^función g/);
cuenta("una palabra del lenguaje, aunque falte la tilde", `constante n = 1\nmostrar(seg|un n { 1 => "a"\n sino => "b" })`, /^según n/, /varios casos/);
cuenta("nada en un texto ni en un comentario", `mostrar("si| acaso")`, undefined);

test("todo lo que se puede llamar en las bibliotecas está explicado", () => {
  const faltan: string[] = [];
  for (const [n, f] of [["sin módulo", FIRMAS_GLOBALES], ...Object.entries(FIRMAS_METODOS), ...Object.entries(BIBLIOTECAS).map(([n, b]): [string, string] => [n, b.firmas])]) {
    // Lo que no se usa directamente no hace falta contarlo.
    if (n === "ñ/motor_usuarios") continue;
    const ls = f.split("\n");
    ls.forEach((l, i) => { const m = /^\s*(?:suspende )?función ([\p{L}_]+)/u.exec(l); if (m && !ls[i - 1]?.trim().endsWith("*/")) faltan.push(`${n} ${m[1]}`); });
  }
  assert.deepEqual(faltan, []);
});

test("se ordenan por cuánto se parecen, y al elegir se escribe lo que hace falta", () => {
  const s = (nombre: string, mas = {}) => ({ nombre, clase: "funcion" as const, detalle: "", ...mas });
  assert.deepEqual(filtrar([s("con_nota"), s("no", { clase: "clave" }), s("nota"), s("acorde"), s("Número")], "no").map((x) => x.nombre), ["nota", "no", "con_nota"]);
  assert.deepEqual(filtrar([s("mayúsculas"), s("máximo")], "max").map((x) => x.nombre), ["máximo"]);
  const en_vivo = s("en_vivo", { recibe: true, bloque: true, detalle: "función en_vivo(nombre: Texto, bloque: () => Nada)" }), hilo = s("hilo", { recibe: true, bloque: true, detalle: "función hilo(bloque: () => Nada)" });
  assert.equal(plantilla(en_vivo, "", "  "), 'en_vivo "\0" {\n      \n  }');
  assert.equal(plantilla(hilo, "", ""), "hilo {\n    \0\n}");
  assert.equal(plantilla(en_vivo, " // x", ""), "en_vivo(\0)");
  assert.deepEqual([plantilla(s("nota", { recibe: true }), "", ""), plantilla(s("vuelta", { recibe: false }), "", ""), plantilla(s("nota", { recibe: true }), "(Do4)", ""), plantilla(s("Do4", {}), "", "")], ["nota(\0)", "vuelta()\0", "nota\0", "Do4\0"]);
});

// ── Con cosas por cerrar, que es como se escribe ──

sugiere("dentro de un bloque sin cerrar", `${M1}si verdadero {\n    en_|`, ["en_vivo", "Do4"]);
sugiere("métodos dentro de un paréntesis sin cerrar, con más líneas debajo", `constante l = [1]\nmostrar(l.|\nmostrar(2)`, ["longitud", "sumar"], ["mostrar"]);
sugiere("lo de varios bloques sin cerrar", `función f(dato: Número) {\n  repetir 2 veces {\n    si verdadero { mostrar([da|`, ["dato", "f"]);
sugiere("con una llave de más en un texto", `mostrar("\\{")\nconstante pez = 1\nsi verdadero {\n pe|`, ["pez"]);
