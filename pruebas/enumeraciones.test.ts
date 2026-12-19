import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores, escenario } from "./ayuda.ts";

const PAGO = `enumeración Pago { Efectivo\n Tarjeta(número: Texto)\n Plazos(meses: Numero, interés: Decimal) }\n`;
const COLOR = `enumeracion Color { Rojo, Verde, Azul }\n`;
const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("casos, igualdad y texto", `${PAGO}constante t = Pago.Tarjeta("12")
mostrar(Pago.Efectivo, t, Pago.Plazos(interés: 1.5, meses: 3))
mostrar(t == Pago.Tarjeta("12"), t == Pago.Tarjeta("1"), t != Pago.Efectivo, [t].contiene(Pago.Tarjeta("12")))`,
["Efectivo Tarjeta(número: \"12\") Plazos(meses: 3, interés: 1.5)", "verdadero falso verdadero verdadero"]);

da("según como valor", `${PAGO}función ver(p: Pago) { devolver según p {
  Efectivo => "nada"
  Tarjeta(n) => "t{n}"
  Plazos(_, i) si i == 0 => "gratis"
  Plazos(m, _) => "{m} meses"
} }
mostrar(ver(Pago.Efectivo), ver(Pago.Tarjeta("7")), ver(Pago.Plazos(2, 0)), ver(Pago.Plazos(2, 1)))`, ["nada t7 gratis 2 meses"]);

da("según como instrucción dentro de un bucle", `${COLOR}para c en [Color.Rojo, Color.Verde, Color.Azul, Color.Rojo] {
  según c {
    Rojo => mostrar("r")
    Verde => continuar
    Azul => { mostrar("a")
      romper }
  }
  mostrar("-")
}`, ["r", "-", "a"]);

da("números, textos, rangos y constantes", `constante TOPE = 100
función f(n: Numero) { devolver según n { 0 => "cero"\n -1, -2 => "negativo"\n 1..<10 => "cifra"\n TOPE => "tope"\n _ si n > 1000 => "enorme"\n sino => "otro" } }
mostrar(f(0), f(-2), f(9), f(10), f(100), f(5000))
constante d: Decimal = 2.50
mostrar(según d { 2.5 => "igual"\n sino => "no" }, según d { 0..1 => "a"\n 1..3 => "b"\n sino => "c" })
según "hola" { "adiós" => mostrar(1)\n "hola" => mostrar(2) }`, ["cero negativo cifra otro tope enorme", "igual b", "2"]);

da("lógicos y nulos", `${COLOR}función f(c: Color?) { devolver según c { nulo => "sin"\n Rojo => "{c}!"\n sino => "{c}" } }
mostrar(f(nulo), f(Color.Rojo), f(Color.Azul))
función g(t: Texto?): Numero { según t { nulo => devolver 0\n sino => devolver t.longitud() } }
mostrar(g(nulo), g("abc"), según 1 > 0 { verdadero => "sí"\n falso => "no" })`, ["sin Rojo! Azul", "0 3 sí"]);

da("según anidados, y con funciones que se pausan", `usar "ñ/tiempo"
${COLOR}estructura S { n: Numero\n función f(c: Color): Numero { devolver según c {
  Rojo => según este.n { 1 => lento(10)\n sino => 0 }
  sino => este.n } } }
función lento(x: Numero) { dormir(0.002)\n devolver x }
mostrar(S(1).f(Color.Rojo), S(2).f(Color.Rojo), S(3).f(Color.Azul))`, ["10 0 3"]);

da("el valor se calcula una sola vez", `variable n = 0
función f() { n += 1\n devolver n }
mostrar(según f() { 5 => "a"\n 6 => "b"\n 1 => "c"\n sino => "d" }, n)`, ["c 1"]);

da("la palabra si dentro de una rama", `mostrar(según 3 { 3 => si 1 > 2 entonces "a" sino "b"\n sino => "c" })
variable x = 0
según 3 { 3 => x = 4\n sino => si x > 1 { x = 5 } sino { x = 6 } }
mostrar(x)`, ["b", "4"]);

da("entre módulos", `usar "./a"\nusar "./a" como m\nmostrar(según Color.Rojo { Rojo => 1\n Verde => 2 }, m.Color.Verde == Color.Verde, m.Forma.Punto(3))\nvariable c: Color = claro()\nc = Color.Verde\nmostrar(c)`,
  ["1 verdadero Punto(x: 3)", "Verde"],
  { "./a": `exportar enumeración Color { Rojo, Verde }\nexportar enumeración Forma { Punto(x: Numero) }\nexportar función claro(): Color { devolver Color.Rojo }` });

da("desde y hacia JSON y la base de datos", `usar "js" como js\nusar "ñ/datos"
${PAGO}estructura P { pago: Pago }
constante texto: Texto = js.JSON.stringify([P(Pago.Efectivo), P(Pago.Plazos(2, 1.5))])
mostrar(texto)
constante ps: Lista<P> = js.JSON.parse(texto)
mostrar(ps)
constante bd = abrir(":memoria:")
bd.ejecutar("CREATE TABLE t (pago TEXT)")
bd.ejecutar("INSERT INTO t VALUES ({Pago.Efectivo})")
constante fs: Lista<P> = bd.consultar("SELECT pago FROM t")
mostrar(fs)
constante mal: P = js.JSON.parse("\\{\\"pago\\": \\"Cheque\\"\\}")`,
[`[{"pago":"Efectivo"},{"pago":{"caso":"Plazos","meses":2,"interés":"1.5"}}]`, "[P(pago: Efectivo), P(pago: Plazos(meses: 2, interés: 1.5))]", "[P(pago: Efectivo)]",
  `! 16: En «pago» de P: Esperaba Pago, pero el valor es Texto ("Cheque")`]);

test("según con pausas lleva el ritmo en un en_vivo", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { según vuelta() % 2 { 0 => { nota(Do4)\n esperar(1) }\n sino => { nota(Re4)\n esperar(0.5) } } }`);
  assert.deepEqual(await e.hasta(0.8), ["0 60", "0.5 62", "0.75 60"]);
  assert.deepEqual(e.fallos, []);
});

falla("falta un caso", `${COLOR}según Color.Rojo { Rojo => mostrar(1)\n Verde => mostrar(2) }`, /2: Este «según» no trata «Azul» \| Añade esos casos/);
falla("una condición no basta para cubrir un caso", `${COLOR}constante x = según Color.Rojo { Rojo si 1 > 2 => 1\n Verde, Azul => 2 }`, /no trata «Rojo»/);
falla("falta el nulo", `${COLOR}función f(c: Color?) { según c { Rojo, Verde, Azul => mostrar(1) } }`, /no trata nulo/);
falla("un valor que puede faltar", `constante x = según 3 { 1 => 2 }`, /puede quedarse sin valor \| Añade un caso «sino»/);
falla("caso mal escrito", `${COLOR}mostrar(Color.Berde)\nsegún Color.Rojo { Roj => mostrar(1)\n sino => mostrar(2) }`, /«Color» no tiene el caso «Berde» \| .*«Verde»/, /no tiene el caso «Roj» \| .*«Rojo»/);
falla("caso repetido", `${COLOR}según Color.Rojo { Rojo => mostrar(1)\n Rojo => mostrar(2)\n sino => mostrar(3) }`, /3: El caso «Rojo» ya está tratado/);
falla("datos de más o de menos", `${PAGO}según Pago.Efectivo { Efectivo(x) => mostrar(1)\n Plazos(m) => mostrar(m)\n sino => mostrar(2) }`, /«Efectivo» no lleva datos/, /«Plazos» lleva 2 datos: meses, interés \| Usa _/);
falla("crear mal un caso", `${PAGO}mostrar(Pago.Tarjeta)\nmostrar(Pago.Efectivo())\nmostrar(Pago.Tarjeta(3))\nmostrar(Pago)`,
  /necesita sus datos \| Escribe Pago.Tarjeta\(número\)/, /no lleva datos/, /«número» tiene que ser Texto/, /es una enumeración \| .*Pago.Efectivo/);
falla("datos con varios casos juntos", `${PAGO}según Pago.Efectivo { Tarjeta(a), Plazos(a, _) => mostrar(1)\n sino => mostrar(2) }`, /no se pueden usar sus datos/, /no se pueden usar sus datos/);
falla("tipos que no encajan", `según 3 { "a" => mostrar(1)\n 1..2 => mostrar(2) }\nsegún "x" { 1..2 => mostrar(1) }`, /tiene que ser Numero, pero es Texto/, /Un rango no sirve para Texto/);
falla("una variable no es un caso", `variable v = 1\nsegún 3 { v => mostrar(1) }`, /«v» no es una constante \| .*_ si/);
falla("sino tiene que ir al final", `según 3 { sino => mostrar(1)\n 3 => mostrar(2) }`, /«sino» tiene que ser el último/);
falla("sin condición, _ es sino", `según 3 { _ => mostrar(1) }`, /usa «sino»/i);
falla("nombre completo en una rama", `${COLOR}según Color.Rojo { Color.Rojo => mostrar(1) }`, /basta con el nombre del caso/);
falla("según exhaustivo cuenta como devolver", `${COLOR}función f(c: Color): Numero { según c { Rojo => devolver 1\n Verde, Azul => mostrar(2) } }`, /caminos que no devuelven nada/);
