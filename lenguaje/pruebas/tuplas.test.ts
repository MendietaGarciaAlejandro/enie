import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores } from "./ayuda.ts";

const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("crear, leer, comparar y mostrar", `constante t = (1, "a", (verdadero, nulo))
mostrar(t, t[0] + 1, t[1].longitud(), t[2][0], t == (1, "a", (verdadero, nulo)), (1, 2) == (1, 3), ((4)) + 1)
función f(): (Número, Texto) { devolver (1, "x") }
mostrar(f()[1].mayusculas())`, ['(1, "a", (verdadero, nulo)) 2 1 verdadero verdadero falso 5', "X"]);

da("el tipo pedido llega a cada parte", `constante t: (Decimal, Número?) = (0.1, nulo)
mostrar(t[0] + 0.2 == 0.3)
constante l: Lista<(Texto, Decimal)> = [("a", 1.10), ("b", 2)]
mostrar(l.mapear(x => x[1]).sumar())
función g<A, B>(t: (A, B)): (B, A) { devolver (t[1], t[0]) }
mostrar(g((1, "a"))[0].longitud(), g(g((2, "b")))[0] + 1)`, ["verdadero", "3.10", "1 3"]);

da("separar tuplas, listas y estructuras", `estructura P { x: Número\n y: (Texto, Número) = ("y", 2) }
constante (a, (b, _)) = (1, ("b", 3))
variable [c, d, ...r] = [1, 2, 3, 4]
constante {x, y: (n, m)} = P(7)
c += 10
r.agregar(5)
mostrar(a, b, c, d, r, x, n, m)
constante [solo] = ["s"]
mostrar(solo)`, ['1 b 11 2 [3, 4, 5] 7 y 2', "s"]);

da("intercambiar, calculando antes todos los valores", `variable a = 1\nvariable b = 2\nvariable c = 3\n(a, b, c) = (b, c, a + b)\nmostrar(a, b, c)
función fib() { variable x = 0\n variable y = 1\n mientras verdadero { producir x\n (x, y) = (y, x + y) } }
mostrar(fib().tomar(8).a_lista())`, ["2 3 3", "[0, 1, 1, 2, 3, 5, 8, 13]"]);

da("en bucles y en funciones", `constante ps = [(1, "a"), (2, "b")]
para (n, t) en ps { mostrar(n + 1, t) }
para i, (n, _) en ps { mostrar(i, n) }
mostrar(ps.mapear((n, t) => "{n}{t}"), ps.filtrar((n, _) => n > 1), ps.mapear(p => p[0]))
para (k, v) en { x: 1, y: 2 }.pares() { mostrar(k, v + 1) }
para [p, ...q] en [[1, 2, 3], [4]] { mostrar(p, q) }`,
["2 a", "3 b", "0 1", "1 2", '["1a", "2b"] [(2, "b")] [1, 2]', "x 2", "y 3", "1 [2, 3]", "4 []"]);

da("emparejar", `constante s = ["a", "b"].secuencia().repetida()
mostrar([1, 2, 3].emparejar(["x", "y"]), [1, 2, 3].secuencia().emparejar(s).mapear((n, t) => t.repetido(n)).a_lista())`, ['[(1, "x"), (2, "y")] ["a", "bb", "aaa"]']);

da("con esperas dentro", `usar "ñ/tiempo"
función l(x: Número) { dormir(0.002)\n devolver x }
mostrar([(1, 2)].mapear((a, b) => l(a) + l(b)))
constante (p, q) = (l(1), l(2))
mostrar(p, q)`, ["[3]", "1 2"]);

da("valores de fuera", `usar "js" como js
constante t: (Número, Decimal) = js.JSON.parse("[1, 2.5]")
mostrar(t, t[1] + 1, js.JSON.stringify(t))
constante (a, b) = js.JSON.parse("[1, 2]")
constante {nombre, edad: e} = js.JSON.parse("\\{\\"nombre\\": \\"Ana\\", \\"edad\\": 3\\}")
mostrar(a, b, nombre, e)
constante m: (Número, Número) = js.JSON.parse("[1]")`, ["(1, 2.5) 3.5 [1,\"2.5\"]", "1 2 Ana 3", "! 7: Esperaba una tupla de 2 valores, pero el valor es de 1"]);

da("a una tupla le pueden faltar los últimos valores, si pueden ser nulos", `usar "js" como js
función ver(t: (Número, Texto?, Número?)) { mostrar(t, t[2] ?? "nada") }
ver((1, "a", 2))
ver((1, "a"))
constante corta = (1, "b")
ver(corta)
mostrar(corta)
constante l: Lista<(Número, Número?)> = [(1, 2), (3, nulo)]
para (a, b) en l { mostrar(a, b) }
constante m: Lista<(Número, Número?)> = [1, 2].mapear(x => (x, x * 2))
mostrar(m)
constante j: (Número, Número?) = js.JSON.parse("[7]")
mostrar(j)`, ["(1, \"a\", 2) 2", "(1, \"a\", nulo) nada", "(1, \"b\", nulo) nada", "(1, \"b\")", "1 2", "3 nulo", "[(1, 2), (2, 4)]", "(7, nulo)"]);
falla("a una tupla no le puede faltar lo que no puede ser nulo", `constante a: (Número, Número) = (1, 2)
constante b: (Número, Número, Número) = a
constante c: (Número, Número?) = (1, 2, 3)
constante d: (Número, Número?, Número) = a`, /2: /, /3: /, /4: /);

da("una lista corta al separarla", `constante [a, b] = [1]`, ["! 1: No existe la posición 1: hay 1 y se cuentan desde 0 (de 0 a 0)"]);

da("funciones entre paréntesis y tipos que pueden ser nulos", `variable f: ((Número) => Número)? = nulo
f = x => x + 1
constante t: (Número, Número)? = (1, 2)
si t != nulo { constante (a, _) = t\n mostrar(a) }
si f != nulo { mostrar(f(1)) }`, ["1", "2"]);

falla("posiciones", `constante t = (1, "a")\nvariable i = 0\nmostrar(t[2])\nmostrar(t[i])\nt[0] = 2\nmostrar(t.longitud())`,
  /La tupla tiene 2 valores, de 0 a 1/, /tiene que ser un número escrito/, /no se puede modificar/, /no tiene «longitud» \| .*tupla\[0\]/);
falla("separar mal", `estructura P { x: Número }
constante (a, b) = (1, 2, 3)
constante (c, d) = [1, 2]
constante [e] = (1, 2)
constante {z} = P(1)
constante (g, h) = 1`, /2: La tupla tiene 3 valores, y aquí hay 2 nombres/, /3: .*separa como una tupla, pero es Lista<Número> \| .*\[a, b\]/, /4: .*como una lista, pero es \(Número, Número\)/, /5: «P» no tiene el campo «z»/, /6: .*pero es Número/);
falla("tipos que no encajan", `constante t: (Número, Texto) = (1, 2)\nfunción f(t: (Número, Número)) { }\nf((1, 2, 3))`, /1: Este valor tiene que ser Texto/, /3: .*\(Número, Número\), pero es \(Número, Número, Número\)/);
falla("intercambiar mal", `constante a = 1\nvariable b = 2\n(a, b) = (b, a)\n(b, b) = (1, 2)\n(b, c) = (1, 2)\nvariable d = "x"\n(b, d) = (d, b)`,
  /«a» es una constante/, /«b» está repetida/, /No existe «c»/, /7: .*Número, pero es Texto/, /7: .*Texto, pero es Número/);
falla("saber que no es nulo se pierde al cambiarla", `función f(x: Texto?) { variable a = x\n variable b = x\n si a != nulo { (a, b) = (b, a)\n mostrar(a.longitud()) } }`, /Esto puede ser nulo/);
falla("exportar y otros", `exportar constante (a, b) = (1, 2)`, /cada constante por separado/);
falla("paréntesis con un solo nombre", `constante (a) = 1`, /al menos dos valores/);
