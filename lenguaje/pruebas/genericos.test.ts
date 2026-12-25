import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores } from "./ayuda.ts";

const CAJA = `estructura Caja<T> { valor: T\n función con<U>(f: (T) => U): Caja<U> { devolver Caja(f(este.valor)) }\n función dar(): T { devolver este.valor } }\n`;
const OPCION = `enumeración Opción<T> { Algo(valor: T)\n Nada }\n`;
const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("los tipos se deducen al crear y al llamar", `${CAJA}constante c = Caja(2)
mostrar(c.valor + 1, c.con(x => "{x}!").valor.longitud(), c.con(x => x * 2).dar() + 1)
función abrir<T>(c: Caja<T>): T { devolver c.valor }
mostrar(abrir(Caja("a")).mayusculas(), abrir(abrir(Caja(Caja(3)))) + 1)`, ["3 2 5", "A 4"]);

da("el tipo pedido decide", `${CAJA}${OPCION}constante d: Caja<Decimal> = Caja(0.1)
mostrar(d.valor + 0.2 == 0.3)
constante o: Opción<Decimal> = Opción.Algo(1.10)
según o { Algo(v) => mostrar(v + 1.1)\n Nada => mostrar("nada") }
función f(): Caja<Lista<Número>> { devolver Caja([]) }
constante l = f()
l.valor.agregar(1)
mostrar(l)`, ["verdadero", "2.20", "Caja(valor: [1])"]);

da("un caso sin datos vale para cualquier tipo", `${OPCION}función buscar(n: Número): Opción<Número> { si n > 0 { devolver Opción.Algo(n) }\n devolver Opción.Nada }
función ver(o: Opción<Número>) { devolver según o { Algo(v) => v + 1\n Nada => 0 } }
mostrar(ver(buscar(1)), ver(buscar(-1)), ver(Opción.Nada))
constante os = [Opción.Nada, Opción.Algo(4), Opción.Nada]
mostrar(os.mapear(o => ver(o)).sumar(), Opción.Algo(1) == Opción.Algo(1), buscar(0) == Opción.Nada)`, ["2 0 0", "5 verdadero verdadero"]);

da("interfaces genéricas", `interfaz Fuente<T> { función leer(): T\n función dos(): Lista<T> { devolver [este.leer(), este.leer()] } }
estructura Fija<T>: Fuente<T> { x: T\n función leer() { devolver este.x } }
estructura Cuenta: Fuente<Número> { n: Número = 0\n función leer() { este.n += 1\n devolver este.n } }
función suma(f: Fuente<Número>) { devolver f.dos().sumar() }
mostrar(suma(Fija(5)), suma(Cuenta()), Fija("a").dos()[0].mayusculas())
función primera<T>(fs: Lista<Fuente<T>>): T { devolver fs[0].leer() }
mostrar(primera([Fija(1), Cuenta()]) + 1)
función ver(f: Fuente<Número>) { devolver según f { Fija(x) => x + 1\n sino => f.leer() } }
mostrar(ver(Fija(1)), ver(Cuenta()))`, ["10 3 A", "2", "2 1"]);

da("varios tipos, y una T dentro de otra T", `estructura Par<A, B> { a: A\n b: B\n función girar(): Par<B, A> { devolver Par(este.b, este.a) } }
constante p = Par(1, "x").girar()
mostrar(p.a.longitud() + p.b, p)
${CAJA}función f<T>(x: T): Caja<Caja<T>> { devolver Caja(Caja(x)) }
mostrar(f(2).valor.valor + 1)`, ["2 Par(a: \"x\", b: 1)", "3"]);

da("estructuras que se contienen a sí mismas", `estructura Nodo<T> { valor: T\n siguiente: Nodo<T>? = nulo }
constante l = Nodo(1, Nodo(2))
constante s = l.siguiente
si s != nulo { mostrar(s.valor + 1) }`, ["3"]);

da("los valores de fuera se comprueban con su tipo", `usar "js" como js\n${CAJA}${OPCION}
constante a: Caja<Decimal> = js.JSON.parse("\\{\\"valor\\": 1.5\\}")
mostrar(a.valor + 1.5)
constante b: Lista<Opción<Caja<Decimal>>> = js.JSON.parse("[\\"Nada\\", \\{\\"caso\\": \\"Algo\\", \\"valor\\": \\{\\"valor\\": 2\\}\\}]")
mostrar(b)
constante c: Caja<Número> = js.JSON.parse("\\{\\"valor\\": \\"x\\"\\}")`,
["3.0", "[Nada, Algo(valor: Caja(valor: 2))]", '! 12: En «valor» de Caja: Esperaba Número, pero el valor es Texto ("x")']);

da("entre módulos", `usar "./c" como c\nconstante x: c.Caja<Número> = c.nueva(4)\nmostrar(x.dar() + 1, c.Caja("a").dar())`, ["5 a"],
  { "./c": `exportar ${CAJA}exportar función nueva<T>(x: T): Caja<T> { devolver Caja(x) }` });

falla("no se mezclan tipos", `${CAJA}constante c: Caja<Texto> = Caja(1)\nfunción f(c: Caja<Número>) { }\nf(Caja("a"))`,
  /4: «valor» tiene que ser Texto, pero es Número/, /6: .*(Número, pero es Texto|Caja<Número>, pero es Caja<Texto>)/);
falla("lo que sale conserva su tipo", `${CAJA}mostrar(Caja("a").valor + 1)\nmostrar(Caja(1).con(x => "{x}").valor * 2)`, /sumar Texto y Número/, /multiplicar Texto y Número/);
falla("no es lo mismo una caja que puede tener nulos", `${CAJA}función f(c: Caja<Número?>) { }\nconstante c = Caja(1)\nf(c)`, /Caja<Número\?>, pero es Caja<Número>/);
falla("de T no se sabe nada", `estructura S<T> { x: T\n función f() { devolver este.x + 1 } }`, /sumar T y Número/);
falla("número de tipos", `${CAJA}estructura P { }\nfunción f(a: Caja<Número, Texto>, b: P<Número>) { }`, /«Caja» lleva 1 tipo entre < >, no 2/, /«P» no lleva tipos/);
falla("T solo existe dentro", `${CAJA}constante x: T = 1`, /No conozco el tipo «T»/);
falla("cumplir una interfaz con otro tipo", `interfaz F<T> { función leer(): T }\nestructura A: F<Número> { función leer() { devolver "a" } }\nestructura B: F<Texto> { }`,
  /3: .*le falta, para cumplir «F»: función leer\(\): Texto/, /2: .*«leer» devuelve Número, no Texto/);
falla("usar una fuente de otro tipo", `interfaz F<T> { función leer(): T }\nestructura A: F<Número> { función leer() { devolver 1 } }\nconstante f: F<Texto> = A()`, /F<Texto>, pero es A/);
falla("genérico repetido", `estructura A<T, T> { }`, /«T» está repetido/);
