import assert from "node:assert/strict";
import { test } from "node:test";
import { analizar, buscar } from "../nucleo/asistente.ts";
import { FIRMAS_GLOBALES, FIRMAS_METODOS } from "../nucleo/firmas.ts";
import { BIBLIOTECAS } from "../terminal.ts";
import { crearAyuda, sinExplicar } from "./ayuda-asistente.ts";

const M = `exportar estructura Punto { x: Número }\nexportar función doble(n: Número): Número { devolver n * 2 }\nexportar ampliar Texto { función eco() { devolver este + este } }\nexportar enumeración Color { Rojo, Verde(tono: Número) }`;
const { entorno, sugiere, explica, cuenta } = crearAyuda([], { "./m": M });

const E = `usar "./m"\nestructura Cliente { nombre: Texto\n saldo: Decimal = 0\n función debe(): Lógico { devolver este.saldo < 0 } }\nconstante c = Cliente("Ana")\n`;

sugiere("lo que hay a la vista", `${E}función f(uno: Número) { variable dos = 1\n  mos| }`, ["uno", "dos", "c", "Cliente", "doble", "mostrar", "devolver", "Número"], ["nombre", "Rojo", "marca_del_cursor"]);
sugiere("campos y métodos", `${E}mostrar(c.|)`, ["nombre", "saldo", "debe"], ["mostrar", "si"]);
sugiere("métodos a medio escribir, con la línea sin acabar", `${E}c.nombre.ma|\nmostrar(1)`, ["mayúsculas", "eco", "longitud"], ["saldo"]);
sugiere("métodos de listas según su tipo", `constante l = [1]\nl.mapear(x => x.|)`, ["redondear"], ["longitud"]);
sugiere("lo que tiene un módulo", `usar "ñ/matematicas" como m\nm.|`, ["raíz", "PI"], ["dormir"]);
sugiere("casos de una enumeración", `${E}constante x = Color.|`, ["Rojo", "Verde"], ["c"]);
sugiere("casos en un según sin terminar", `${E}función f(x: Color) { según x {\n  Ro|\n} }`, ["Rojo", "Verde"], ["mostrar", "devolver"]);
sugiere("tipos", `${E}función f<T>(x: Cl|) { }`, ["Cliente", "Punto", "Número", "Lista", "T"], ["mostrar", "c"]);
sugiere("tras una condición sin cuerpo", `${E}si c.| `, ["saldo"], ["mostrar"]);
sugiere("módulos", `usar "ñ/|"`, ["ñ/matemáticas", "ñ/fechas", "ñ/datos", "ñ/usuarios"], ["mostrar", "ñ/motor_usuarios"]);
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
explica("una biblioteca en JavaScript, sin lugar", `usar "ñ/tiempo"\ndor|mir(1)`, "función dormir(segundos: Número)");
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

sugiere("nada en un texto cualquiera", `mostrar("ho|")`, [], ["mostrar", "piano", "si"]);
sugiere("nombres en lo que va entre llaves", `constante precio = 1\nmostrar("son {pre|}")`, ["precio"], ["piano"]);
sugiere("nada en un comentario", `mostrar(1) // ho|`, [], ["mostrar", "si"]);

// ── Qué hace cada cosa ──

cuenta("una función de biblioteca", `usar "ñ/tiempo"\ndor|mir(1)`, /^función dormir/, /^Espera$/);
cuenta("un método", `mostrar([1].inver|tida())`, /invertida\(\)/, /al revés/);
cuenta("una biblioteca escrita en Ñ", `usar "ñ/fechas"\nmostrar(hoy().más_|meses(1))`, /^función más_meses/, /^Si el mes no tiene ese día/);
cuenta("una función propia, con el comentario que tiene encima", `// Suma dos\n// números.\nfunción suma(a: Número, b: Número) { devolver a + b }\nmostrar(su|ma(1, 2))`, /^función suma/, /^Suma dos números\.$/);
cuenta("una estructura propia y lo que tiene", `// Alguien.\nestructura P {\n  n: Número\n  /* Uno\n   * más. */\n  función más() { devolver este.n + 1 }\n}\nmostrar(P(1).m|ás())`, /^función más/, /^Uno más\.$/);
cuenta("una función sin comentario", `función f() {}\n\n// Otra cosa.\n\nfunción g() {}\n|g()`, /^función g/);
cuenta("una palabra del lenguaje, aunque falte la tilde", `constante n = 1\nmostrar(seg|un n { 1 => "a"\n sino => "b" })`, /^según n/, /varios casos/);
cuenta("nada en un texto ni en un comentario", `mostrar("si| acaso")`, undefined);

test("todo lo que se puede llamar en las bibliotecas está explicado", () => {
  // Lo de ñ/motor_usuarios no se usa directamente, así que no hace falta contarlo.
  const { "ñ/motor_usuarios": _, ...suyas } = BIBLIOTECAS;
  assert.deepEqual(sinExplicar({ "sin módulo": FIRMAS_GLOBALES, ...FIRMAS_METODOS, ...Object.fromEntries(Object.entries(suyas).map(([n, b]) => [n, b.firmas])) }), []);
});

// ── Con cosas por cerrar, que es como se escribe ──

sugiere("dentro de un bloque sin cerrar", `usar "ñ/tiempo"\nsi verdadero {\n    dor|`, ["dormir", "mostrar"]);
sugiere("métodos dentro de un paréntesis sin cerrar, con más líneas debajo", `constante l = [1]\nmostrar(l.|\nmostrar(2)`, ["longitud", "sumar"], ["mostrar"]);
sugiere("lo de varios bloques sin cerrar", `función f(dato: Número) {\n  repetir 2 veces {\n    si verdadero { mostrar([da|`, ["dato", "f"]);
sugiere("con una llave de más en un texto", `mostrar("\\{")\nconstante pez = 1\nsi verdadero {\n pe|`, ["pez"]);
