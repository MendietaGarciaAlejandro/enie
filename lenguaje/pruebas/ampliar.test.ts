import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores, escenario } from "./ayuda.ts";

const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("añade métodos a los tipos del lenguaje", `ampliar Texto { función gritar(veces: Número = 1): Texto { devolver este.mayusculas() + "!".repetido(veces) } }
ampliar Número { función doble() { devolver este * 2 } }
ampliar Decimal { función con_iva() { devolver este * 1.21 } }
ampliar Mapa<Número> { función total() { devolver este.valores().sumar() } }
constante precio: Decimal = 10
mostrar("a".gritar(), "b".gritar(veces: 3).gritar(), (4).doble().doble(), precio.con_iva(), { a: 1, b: 2 }.total())`, ["A! B!!!! 16 12.10 3"]);

da("genéricos, y métodos con su propio genérico", `ampliar<T> Lista<T> {
  función segundo(): T { devolver este[1] }
  función pares<U>(otra: Lista<U>): Lista<Texto> { devolver (0..<este.longitud()).mapear(i => "{este[i]}{otra[i]}") }
}
mostrar([1, 2].segundo() + 1, ["a", "bc"].segundo().longitud(), [1, 2].pares(["x", "y"]))`, ['3 2 ["1x", "2y"]']);

da("estructuras, interfaces, enumeraciones y funciones", `interfaz F { función area(): Número }
estructura C<T>: F { x: T\n función area() { devolver 2 } }
enumeracion E { A, B }
ampliar F { función doble() { devolver este.area() * 2 } }
ampliar<T> C<T> { función sacar(): T { devolver este.x } }
ampliar E { función otro() { devolver según este { A => E.B\n B => E.A } } }
ampliar (Número) => Número { función luego(g: (Número) => Número): (Número) => Número { devolver x => g(este(x)) } }
función mas(x: Número): Número { devolver x + 1 }
mostrar(C(1).doble(), C("a").sacar().longitud(), E.A.otro(), mas.luego(x => x * 10)(2))`, ["4 1 B 30"]);

da("gana el más concreto", `ampliar<T> Lista<T> { función que(): Texto { devolver "lista" } }
ampliar Lista<Número> { función que(): Texto { devolver "números" } }
mostrar([1].que(), ["a"].que())
función f<T>(l: Lista<T>) { devolver l.que() }
mostrar(f([1]))`, ["números lista", "lista"]);

da("sobre un valor que puede ser nulo", `ampliar Texto? { función largo(): Número { devolver si este == nulo entonces 0 sino este.longitud() } }
constante n: Texto? = nulo
mostrar(n.largo(), "abc".largo())
ampliar Número? { función o(otro: Número): Número { devolver según este { nulo => otro\n sino => este + 1 } } }
constante x: Número? = nulo
mostrar(x.o(5), (1).o(5))`, ["0 3", "5 2"]);

da("se pausan, modifican y se usan antes de definirse", `usar "ñ/tiempo"
[1, 2].lento()
estructura P { x: Número }
constante p = P(1)
p.subir(4)
mostrar(p)
ampliar P { función subir(n: Número) { [1].mapear(_ => { este.x += n\n devolver 0 }) } }
ampliar Lista<Número> { función lento() { para n en este { dormir(0.002)\n mostrar(n) } } }`, ["1", "2", "P(x: 5)"]);

const MODULO = { "./m": `exportar ampliar Texto { función eco() { devolver este + este } }\nampliar Texto { función privado() { devolver 1 } }\nexportar constante X = "a".eco()` };
da("llegan con el módulo, se use como se use", `usar "./m"\nusar "./m" como m\nmostrar("b".eco(), m.X)`, ["bb aa"], MODULO);
da("también al usar solo un nombre", `usar X de "./m"\nmostrar(X.eco())`, ["aaaa"], MODULO);
da("los de tu archivo ganan a los que llegan", `usar "./m"\nampliar Texto { función eco() { devolver "mío" } }\nmostrar("b".eco())`, ["mío"], MODULO);
da("exportar lo de otro módulo", `usar "./n"\nmostrar(X, "a".eco(), Y)`, ["aa aa 2"], { ...MODULO, "./n": `exportar usar "./m"\nexportar constante Y = X.longitud()` });
falla("exportar un módulo con nombre", `exportar usar "ñ/tiempo" como t`, /úsalo sin darle nombre/);

test("error: los métodos sin exportar no salen del módulo", () => {
  assert.match(errores(`usar "./m"\nmostrar("b".privado())`, MODULO)[0], /Texto no tiene «privado»/);
});

test("encadenar transformaciones de una melodía", async () => {
  const e = escenario();
  e.evaluar(`en_vivo "a" { [Do4, Mi4].subir(1).sonar() }
ampliar Lista<Número> { función subir(n: Número) { devolver este.mapear(x => x + n) }
 función sonar() { para n en este { nota(n)\n esperar(1) } } }`);
  assert.deepEqual(await e.hasta(1.05), ["0 61", "0.5 65", "1 61"]);
  assert.deepEqual(e.fallos, []);
});

falla("solo vale para su tipo", `ampliar Lista<Número> { función media() { devolver 1 } }\nmostrar(["a"].media())`, /Lista<Texto> no tiene «media»/);
falla("no cambia lo que ya existe", `ampliar Texto { función longitud() { devolver 1 } }\nestructura S { x: Número }\nampliar S { función x() { devolver 1 } }`, /Texto ya tiene «longitud»/, /S ya tiene «x»/);
falla("mal escrito", `ampliar Texto { función gritar() { devolver 1 } }\nmostrar("a".gitar(), "a".gritar)`, /no tiene «gitar» \| ¿Querías decir «gritar»/, /faltan los paréntesis/);
falla("tipos de los argumentos", `ampliar Texto { función f(n: Número) { devolver n } }\nmostrar("a".f("b"))`, /«n» tiene que ser Número/);
falla("genérico sin declarar o sin usar", `ampliar Lista<T> { }\nampliar<T> Texto { }\nampliar<T> T { }`, /No conozco el tipo «T» \| .*ampliar<T>/, /«T» no aparece en Texto/, /No se puede ampliar T/);
falla("dos iguales", `ampliar Texto { función f() { devolver 1 } }\nampliar Texto { función f() { devolver 2 } }\nmostrar("a".f())`, /Hay varios métodos «f» para Texto/);
falla("solo funciones", `ampliar Texto { x: Número }`, /Esperaba un método/);
