import assert from "node:assert/strict";
import { test } from "node:test";
import { Decimal } from "../src/ejecucion/decimal.ts";
import { correr } from "./ayuda.ts";

/** Los atajos que hacen rápido el código generado no pueden cambiar lo que da un programa. */

const da = (nombre: string, fuente: string, espera: string[]) => test(nombre, async () => {
  assert.deepEqual(await correr(fuente), espera);
  // En el editor se genera algo distinto, y tiene que dar lo mismo.
  assert.deepEqual(await correr(fuente, {}, true), espera);
});
/** Cada expresión por separado: lo que da, o el error. */
const cada = (nombre: string, antes: string, casos: [string, string][]) => da(nombre, `${antes}\n${casos.map(([x]) => `intentar { mostrar(${x}) } capturar e { mostrar("✗ {e.mensaje}") }`).join("\n")}`, casos.map(([, x]) => x));

cada("leer de una lista, un texto y una tupla", `constante l = [10, 20, 30]\nconstante n = -1\nconstante vacía: Lista<Número> = []\nconstante huecos: Lista<Número?> = [nulo, 1]\nconstante t = ("a", 2)`, [
  ["l[0]", "10"], ["l[2]", "30"], ["\"añb\"[1]", "ñ"], ["t[1]", "2"], ["huecos[0]", "nulo"], ["[[1, 2], [3]][0][1]", "2"],
  ["l[3]", "✗ No existe la posición 3: hay 3 y se cuentan desde 0 (de 0 a 2)"], ["l[n]", "✗ No existe la posición -1: hay 3 y se cuentan desde 0 (de 0 a 2)"],
  ["l[0.5]", "✗ No existe la posición 0.5: hay 3 y se cuentan desde 0 (de 0 a 2)"], ["l[1 / 3]", `✗ No existe la posición ${1 / 3}: hay 3 y se cuentan desde 0 (de 0 a 2)`],
  ["vacía[0]", "✗ No existe la posición 0: no hay ningún elemento"], ["\"ab\"[2]", "✗ No existe la posición 2: hay 2 y se cuentan desde 0 (de 0 a 1)"],
]);
da("escribir en una lista", `constante l = [1, 2, 3]\nl[1] = 20\nl[2] += 5\nmostrar(l)\npara i en [3, -1, 0.5] { intentar { l[i] = 0 } capturar e { mostrar(e.mensaje) } }\nmostrar(l, l.longitud())\nconstante m = { a: 1 }\nm["b"] = 2\nm["a"] += 1\nmostrar(m)`, [
  "[1, 20, 8]", ...["3", "-1", "0.5"].map((i) => `No existe la posición ${i}: hay 3 y se cuentan desde 0 (de 0 a 2)`), "[1, 20, 8] 3", "{ a: 2, b: 2 }",
]);
cada("restos y divisiones", `constante cero = 0\nconstante siete = 7`, [
  ["siete % 3", "1"], ["-siete % 3", "-1"], ["siete / 2", "3.5"], ["siete % siete", "0"], ["siete % 0", "✗ No se puede dividir entre cero"], ["siete / 0", "✗ No se puede dividir entre cero"],
  ["siete % cero", "✗ No se puede dividir entre cero"], ["siete / cero", "✗ No se puede dividir entre cero"], ["siete / 0.5", "14"],
]);
cada("números dentro de un texto", `constante a = 1\nconstante b = 2\nconstante q: Cualquiera = 3\nconstante d: Decimal = 1.50`, [
  [`"{a}{b}"`, "12"], [`"{a}{b}{a + b}"`, "123"], [`"{-0}"`, "0"], [`"{a / 3}"`, String(1 / 3)], [`"{q}{a}"`, "31"], [`"{d}{a}"`, "1.501"], [`"{a}".longitud()`, "1"], [`"{1e21}"`, "1e+21"],
]);

da("llamar a una función que se recibe, se pause o no", `usar "ñ/tiempo"
función dos(f: (Número) => Número): Número { devolver f(f(1)) + f(10) }
función lenta(x: Número): Número { dormir(0.001)\n devolver x + 1 }
mostrar(dos(x => x * 3), dos(lenta), dos(x => lenta(x) + lenta(x)))
función compón(f: (Número) => Número, g: (Número) => Número): (Número) => Número { devolver x => f(g(x)) }
mostrar(compón(lenta, x => x * 2)(5), compón(x => x * 2, lenta)(5), compón(lenta, compón(lenta, lenta))(0))
función prueba(f: (Número) => Cualquiera) { mostrar(f(1), f(2)) }
prueba(x => si x == 1 entonces nulo sino [x])
prueba(x => (x, [x]))
función nada(f: () => Nada) { f()\n mostrar("sigue") }
nada(() => {})
nada(() => { dormir(0.001) })`, ["39 14 32", "11 12 3", "nulo [2]", "(1, [1]) (2, [2])", "sigue", "sigue"]);
da("las listas con una función que se recibe", `usar "ñ/tiempo"
función todo(f: (Número) => Número) {
  constante l = [3, 1, 2]
  mostrar(l.mapear(f), l.filtrar(x => f(x) > 2), l.ordenada(f), l.buscar(x => f(x) == 2), l.alguno(x => f(x) > 5), l.todos(x => f(x) > 0), l.reducir(0, (a, x) => a + f(x)))
}
todo(x => x)
todo(x => { dormir(0.001)\n devolver x })
todo(x => -x)`, ["[3, 1, 2] [3] [1, 2, 3] 2 falso verdadero 6", "[3, 1, 2] [3] [1, 2, 3] 2 falso verdadero 6", "[-3, -1, -2] [] [3, 2, 1] nulo falso falso -6"]);
da("los errores de una función que se recibe señalan su línea", `función llama(f: (Número) => Número): Número {\n  devolver f(1)\n}\nintentar { llama(x => lanzar "no") } capturar e { mostrar(e.mensaje) }\nconstante vacía: Lista<Número> = []\nllama(x => vacía[x])`, ["no", "! 6: No existe la posición 1: no hay ningún elemento"]);
da("JavaScript llama a una función de Ñ, y al revés", `usar "js" como js\nusar "ñ/tiempo"\nfunción llama(f: (Número) => Cualquiera) { mostrar(f(2)) }\nllama(js.Math.sqrt)\nllama(x => js.Promise.resolve(x * 2))\nconstante o = js.JSON.parse("\\{\\}")\no.doble = (x) => { dormir(0.001)\n devolver x * 2 }\nmostrar(o.doble(4))\nconstante f: (Número) => Cualquiera = o.doble\nmostrar(f(5))`, [String(Math.SQRT2), "4", "8", "10"]);

da("devolver un según", `usar "ñ/tiempo"
enumeración Forma { Círculo(radio: Número)\n Cuadrado(lado: Número)\n Nada }
función área(f: Forma): Número { devolver según f { Círculo(r) si r > 10 => -1, Círculo(r) => 3 * r, Cuadrado(l) => l * l, Nada => 0 } }
función qué(n: Número): Texto {
  para i en 1..3 { si i == n { devolver según i { 1 => "uno", 2..3 => según i { 2 => "dos", sino => "tres" }, sino => "?" } } }
  devolver según n { 0 => "cero", sino => "muchos" }
}
función lento(n: Número): Número { dormir(0.001)\n devolver según n { 1 => 5, sino => n } }
mostrar([1, 2].mapear(lento))
mostrar([Forma.Círculo(2), Forma.Círculo(11), Forma.Cuadrado(3), Forma.Nada].mapear(área))
mostrar([0, 1, 2, 3, 4].mapear(qué))`, ["[5, 2]", "[6, -1, 9, 0]", `["cero", "uno", "dos", "tres", "muchos"]`]);

da("los Decimal escritos en el programa no se mezclan", `función iva(base: Decimal, tipo: Decimal = 0.21): Decimal { devolver (base * tipo).redondear(2) }
variable total: Decimal = 0
total += 1.10
total += 1.10
constante otro: Decimal = 1.10
mostrar(total, otro, iva(100), iva(10, 0.10), iva(-0.5), [1.5, 2.5].mapear(x => Decimal(x).redondear(0)), Decimal(3) == 3)
constante nada: Lista<Decimal> = []
mostrar(nada.sumar() + 0.50, Decimal("2.50"), Decimal(-7), Decimal(1 / 4))`, ["2.20 1.10 21.00 1.00 -0.11 [2, 3] verdadero", "0.50 2.50 -7 0.25"]);

test("Decimal: dividir, redondear y comparar, con miles de números al azar", () => {
  // La cuenta escrita de la forma más directa, para comparar.
  const abs = (n: bigint) => (n < 0n ? -n : n), redondo = (a: bigint, b: bigint) => { const q = abs(a) / abs(b), n = (abs(a) % abs(b)) * 2n >= abs(b) ? q + 1n : q; return (a < 0n) !== (b < 0n) ? -n : n; };
  let s = 12345;
  const azar = (n: number) => (s = (s * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 20_000; i++) {
    const a = new Decimal(BigInt(azar(200_001) - 100_000), azar(5)), b = new Decimal(BigInt(azar(2001) - 1000), azar(4)), d = azar(4);
    if (d < a.escala) assert.equal(a.redondear(d).n, redondo(a.n, 10n ** BigInt(a.escala - d)), `${a} con ${d}`);
    const x = a.n * 10n ** BigInt(6 - a.escala), y = b.n * 10n ** BigInt(6 - b.escala);
    assert.equal(a.comparar(b), x < y ? -1 : x > y ? 1 : 0, `${a} y ${b}`);
    if (b.n) assert.equal(a.entre(b).comparar(new Decimal(redondo(a.n * 10n ** BigInt(20 + b.escala - a.escala), b.n), 20)), 0, `${a} entre ${b}`);
  }
});
