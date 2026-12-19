import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores } from "./ayuda.ts";

const V = `estructura V { x: Numero\n operador +(o: V) { devolver V(este.x + o.x) }\n operador *(o: V): Numero { devolver este.x * o.x }\n operador *(n: Numero): V { devolver V(este.x * n) }\n operador -() { devolver V(-este.x) } }\n`;
const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("se elige por el tipo del otro valor, con la precedencia de siempre", `${V}variable v = V(1) + V(2) * 3
v += V(1)
v *= 2
mostrar(v, V(2) * V(5) + 1, -V(3) + V(1), -(V(3) + V(1)))`, ["V(x: 16) 11 V(x: -2) V(x: -4)"]);

da("a los dos lados, y con los tipos del lenguaje", `${V}ampliar Numero { operador *(v: V) { devolver v * este } }
ampliar Texto { operador *(n: Numero) { devolver este.repetido(n) }\n operador -(o: Texto) { devolver este.reemplazar(o, "") } }
ampliar Lista<Numero> { operador +(n: Numero) { devolver este.mapear(x => x + n) } }
mostrar(2 * V(3), "ab" * 2 - "a", [1, 2] + 10, [1] + [2], 2 * 3)`, ["V(x: 6) bb [11, 12] [1, 2] 6"]);

da("genéricos, interfaces y enumeraciones", `estructura P<T> { xs: Lista<T>\n operador +(o: P<T>) { devolver P(este.xs + o.xs) }\n operador +(x: T) { devolver P(este.xs + [x]) } }
constante p = P([1]) + P([2]) + 3
mostrar(p, p.xs[0] + 1)
interfaz F { función area(): Numero }
estructura A: F { función area() { devolver 2 } }
estructura B: F { función area() { devolver 3 } }
ampliar F { operador +(o: F): Numero { devolver este.area() + o.area() } }
mostrar(A() + B())
enumeración N { Do, Re }
ampliar N { operador -() { devolver según este { Do => N.Re\n Re => N.Do } } }
mostrar(-N.Do)`, ["P(xs: [1, 2, 3]) 2", "5", "Re"]);

da("Decimal escrito a mano, y valores de tipo Cualquiera", `usar "js" como js
estructura D { c: Decimal\n operador *(n: Decimal) { devolver D(este.c * n) } }
mostrar(D(0.1) * 3, D(10) * js.JSON.parse("1.5"))`, ["D(c: 0.3) D(c: 15.0)"]);

da("el objetivo de += se calcula una sola vez", `${V}estructura C { v: V }
variable n = 0
constante cs = [C(V(1)), C(V(2))]
función cual() { n += 1\n devolver 1 }
cs[cual()].v += V(5)
variable vs = [V(1)]
vs[0] *= 4
mostrar(cs, vs, n)`, ["[C(v: V(x: 1)), C(v: V(x: 7))] [V(x: 4)] 1"]);

da("pueden pausarse", `usar "ñ/tiempo"
estructura L { n: Numero\n operador +(o: L) { dormir(0.002)\n devolver L(este.n + o.n) } }
mostrar([L(1), L(2), L(3)].reducir(L(0), (a, b) => a + b))`, ["L(n: 6)"]);

da("los de una estructura van con ella; los de ampliar, con su módulo", `usar dos de "./a"
mostrar(dos() + dos())
usar "./b"
mostrar("a" * 3)`, ["V(x: 4)", "aaa"],
  { "./a": `exportar ${V}exportar función dos() { devolver V(2) }`, "./b": `exportar ampliar Texto { operador *(n: Numero) { devolver este.repetido(n) } }` });

da("operador sigue siendo un nombre normal", `estructura S { operador: Texto }\nconstante operador = S("a")\nmostrar(operador.operador)`, ["a"]);

falla("sin definir", `estructura S { }\nestructura T { }\nmostrar(S() + T())\nmostrar(-S())`, /sumar S y T \| .*operador \+\(otro: T\)/, /cambiar el signo de S \| .*operador -\(\)/);
falla("con un tipo que no toca", `${V}mostrar(V(1) + 1)`, /No se puede sumar V y Numero/);
falla("no se cambian los del lenguaje", `ampliar Numero { operador +(o: Numero) { devolver 1 }\n operador -() { devolver 1 } }\nampliar Texto { operador +(o: Texto) { devolver "" } }`,
  /Numero ya tiene este operador/, /Numero ya tiene este operador/, /Texto ya tiene este operador/);
falla("mal definidos", `estructura S {
 operador +(a: S, b: S) { devolver este }
 operador *(a) { devolver este }
 operador /(a: S) { }
 operador %() { devolver este }
 operador **(a: S) { devolver este }
 operador **(b: S) { devolver este }
}`, /2: El operador \+ recibe un solo valor/, /3: Indica el tipo de «a»/, /5: El operador % recibe un solo valor/, /7: El operador \*\* está repetido/, /4: El operador \/ tiene que devolver/);
falla("los que no se pueden definir", `estructura S { operador ==(a: S) { devolver falso } }`, /No se puede definir el operador == \| Se pueden definir/);
falla("en una interfaz", `interfaz I { operador +(a: I): I }`, /Las interfaces no pueden llevar operadores/);
falla("empate", `interfaz A { }\ninterfaz B { }\nestructura S: A, B { }\nampliar A { operador +(n: Numero) { devolver 1 } }\nampliar B { operador +(n: Numero) { devolver 2 } }\nmostrar(S() + 1)`, /Hay varios operadores \+ que sirven aquí/);
