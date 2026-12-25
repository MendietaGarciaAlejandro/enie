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

da("precedencia y números", `mostrar(1 + 2 * 3, 2 ** 3 ** 2, -2 ** 2, 7 % 4, 10 / 4)`, ["7 512 -4 3 2.5"]);
da("lógica y comparación", `mostrar(no 1 == 2 y 3 > 2 o falso)`, ["verdadero"]);
da("«y» y «o» también son nombres", `variable y = 2\nvariable o = 3\ny = y + o\nmostrar(y, y > 1 y o > 1)`, ["5 verdadero"]);
da("las tildes no distinguen nombres, la ñ sí", `constante año = 1\nconstante ano = 2\nvariable número = año\nnumero += ano\nmostrar(número)`, ["3"]);
da("nombres reservados de JavaScript", `variable class = 1\nfunción new(var: Número) { devolver var + class }\nmostrar(new(2))`, ["3"]);
da("sombras sin confusión", `constante x = 1\nsi verdadero {\n constante x = x + 1\n mostrar(x)\n}\nmostrar(x)`, ["2", "1"]);
da("textos", `constante n = "Ñ"\nmostrar("<{n.repetido(2)}> \\{no\\} {"dentro {1 + 1}"}")\nmostrar("""a\n"b\\"""")`, ['<ÑÑ> {no} dentro 2', 'a\n"b"']);
da("bucles", `para i en 1..3 { si i == 2 { continuar }\n mostrar(i) }\npara i en 0..<2 { mostrar(i) }\nrepetir 2 veces { mostrar("r") }\nvariable n = 0\nmientras verdadero { n += 1\n si n > 3 { romper } }\nmostrar(n)`, ["1", "3", "0", "1", "r", "r", "4"]);
da("cada vuelta tiene su variable", `variable fs: Lista<() => Número> = []\npara i en 1..3 { fs.agregar(() => i) }\npara f en fs { mostrar(f()) }`, ["1", "2", "3"]);
da("listas", `variable l = [3, 1, 2]\nl.agregar(0)\nl[0] += 10\nmostrar(l, l.ordenada(x => x), l.ordenada(x => -x).primero(), l.filtrar(x => x > 1).mapear(x => x * 2).sumar())\npara i, x en ["a", "b"] { mostrar(i, x) }`, ["[13, 1, 2, 0] [0, 1, 2, 13] 13 30", "0 a", "1 b"]);
da("una alternativa de otro tipo, si se pide Cualquiera", `función f(x: Número?): Cualquiera { devolver x ?? "nada" }\nmostrar(f(1), f(nulo))`, ["1 nada"]);
da("sumar una lista vacía", `mostrar(([1] + [])[0] + 1, ([] + ["a"])[0].longitud())`, ["2 1"]);
da("mapas", `variable m: Mapa<Número> = { uno: 1, "dos palabras": 2 }\nm["tres"] = 3\nmostrar(m.obtener("x") ?? 0, m.claves(), m)\nm.quitar("uno")\nmostrar(m.tiene("uno"), m.longitud())`, ['0 ["uno", "dos palabras", "tres"] { uno: 1, "dos palabras": 2, tres: 3 }', "falso 2"]);
da("igualdad por contenido", `estructura P { x: Número }\nmostrar([1, 2] == [1, 2], P(1) == P(1), P(1) != P(2), { a: 1 } == { a: 1 })`, ["verdadero verdadero verdadero verdadero"]);
da("estructuras", `estructura Punto {\n x: Número\n y: Número = 0\n función mover(dx: Número) { este.x += dx }\n función lejos(): Lógico { devolver este.x > 5 }\n}\nconstante p = Punto(y: 2, x: 1)\np.mover(5)\np.y *= 3\nmostrar(p, p.lejos())`, ["Punto(x: 6, y: 6) verdadero"]);
da("campos con nombres delicados", `estructura Obra { constructor: Texto\n función prototype(): Texto { devolver este.constructor } }\nmostrar(Obra("Ana").prototype())`, ["Ana"]);
da("Decimal exacto", `constante a: Decimal = 0.1\nmostrar(a + 0.2 == 0.3, 0.1 + 0.2 == 0.3)\nconstante p: Decimal = 19.99\nmostrar((p * 1.21).redondear(2), Decimal("2.5").redondear(), (-p).fijo(1), Decimal(10) / 4, Decimal(1) / 3)\nvariable t: Decimal = 0\nt += 1.10\nmostrar(t)`, ["verdadero falso", "24.19 3 -20.0 2.5 0.33333333333333333333", "1.10"]);
da("sumar una lista vacía de Decimal", `constante l: Lista<Decimal> = []\nmostrar(l.sumar() + 1.5)`, ["1.5"]);
da("redondeo de números", `mostrar((1.005).redondear(2), (2.5).redondear(), (-2.5).redondear())`, ["1.01 3 -3"]);
da("funciones", `función sumar(a: Número, b: Número = 10): Número { devolver a + b }\nmostrar(sumar(1), sumar(b: 1, a: 1))\nconstante doble = (x: Número) => x * 2\nmostrar(doble(4))\nfunción aplicar<T>(x: T, f: (T) => T): T { devolver f(x) }\nmostrar(aplicar(3, doble) + 1)`, ["11 2", "8", "7"]);
da("usar antes de definir", `mostrar(a(), P(1).x)\nfunción a() { devolver b() }\nfunción b() { devolver "b" }\nestructura P { x: Número }`, ["b 1"]);
da("nulos", `función f(n: Texto?): Número {\n si n == nulo { devolver 0 }\n devolver n.longitud()\n}\nmostrar(f(nulo), f("hola"))\nconstante x: Número? = nulo\nmostrar(x ?? 5, x != nulo y x > 1)`, ["0 4", "5 falso"]);
da("errores que se capturan", `función f() { lanzar "uy" }\nintentar { f() } capturar e { mostrar(e.mensaje, e) } finalmente { mostrar("fin") }\nintentar { mostrar([1][3]) } capturar e { mostrar(e.mensaje) }\nintentar { mostrar(1 / 0) } capturar e { mostrar(e.mensaje) }`, ["uy uy", "fin", "No existe la posición 3: hay 1 y se cuentan desde 0 (de 0 a 0)", "No se puede dividir entre cero"]);
da("pausas sin escribir nada especial", `usar "ñ/tiempo"\nfunción lento(x: Número) { dormir(0.005)\n devolver x * 2 }\nmostrar([1, 2].mapear(x => lento(x)), [3, 1].ordenada(lento))\nhilo { mostrar("a")\n dormir(0.02)\n mostrar("c") }\nmostrar("b")\ndormir(0.06)`, ["[2, 4] [1, 3]", "a", "b", "c"]);
da("este dentro de funciones que se pausan", `usar "ñ/tiempo"\nestructura C { n: Número\n función sube() { [1, 2].mapear(x => { dormir(0.001)\n este.n += x\n devolver 0 }) } }\nconstante c = C(1)\nc.sube()\nmostrar(c.n)`, ["4"]);
da("JavaScript", `usar "js" como js\nmostrar(js.Math.max(1, 5), js.JSON.parse("[1, 2]").mapear(x => x + 1))\nmostrar(js.Promise.resolve(7))\nconstante d = nuevo(js.Date, 0)\nmostrar(d.getTime())\njs.Array.from([1, 2]).forEach((x) => { mostrar(x) })`, ["5 [2, 3]", "7", "0", "1", "2"]);
da("datos de fuera convertidos a estructuras", `usar "js" como js\nestructura P { año: Número\n precio: Decimal\n nota: Texto? }\nconstante ps: Lista<P> = js.JSON.parse("[\\{\\"año\\": 2026, \\"precio\\": 1.10\\}]")\nmostrar(ps[0])\nconstante mal: P = js.JSON.parse("\\{\\"año\\": \\"x\\"\\}")`, ["P(año: 2026, precio: 1.1, nota: nulo)", '! 7: En «año» de P: Esperaba Número, pero el valor es Texto ("x")']);
da("módulos propios", `usar "./formas"\nusar PI2 de "./formas2"\nusar "./formas" como f\nmostrar(Circulo(2).area() > 12, PI2, f.doble(4), f.Circulo(1))`, ["verdadero 6 8 Círculo(radio: 1)"], {
  "./formas": `usar PI de "ñ/matemáticas"\nexportar estructura Círculo { radio: Número\n función área(): Número { devolver PI * este.radio ** 2 } }\nexportar función doble(x: Número) { devolver x * 2 }`,
  "./formas2": `exportar constante PI2 = 6`,
});
da("base de datos", `usar "ñ/datos"\nconstante bd = abrir(":memoria:")\nbd.ejecutar("CREATE TABLE t (n TEXT, v INTEGER)")\nconstante malo = "x'); DROP TABLE t; --"\nbd.ejecutar("INSERT INTO t VALUES ({malo}, {verdadero})")\nintentar { bd.transaccion() { bd.ejecutar("DELETE FROM t")\n lanzar "no" } } capturar e { mostrar(e) }\nestructura F { n: Texto\n v: Lógico }\nconstante fs: Lista<F> = bd.consultar("SELECT * FROM t")\nmostrar(fs)`, ["no", `[F(n: "x'); DROP TABLE t; --", v: verdadero)]`]);
da("línea de los errores al ejecutar", `función f(l: Lista<Número>) {\n  devolver l[9]\n}\n\nmostrar(f([1]))`, ["! 2: No existe la posición 9: hay 1 y se cuentan desde 0 (de 0 a 0)"]);
da("recursión sin fin", `función f(n: Número): Número { devolver f(n) + 1 }\nmostrar(f(1))`, ["! 1: Demasiadas llamadas anidadas: ¿una función se llama a sí misma sin parar?"]);
da("varias líneas en una expresión", `constante l = [1, 2, 3]\n  .mapear(x => x + 1)\n  .filtrar(x => x > 2)\nconstante s = (1\n + 2)\nmostrar(l, s)`, ["[3, 4] 3"]);
test("los bucles sin pausa no cuelgan el editor", async () => {
  assert.match((await correr("variable n = 0\nmientras verdadero { n += 1 }", {}, true))[0], /^! 2: Este bucle lleva demasiado tiempo/);
});

falla("nombre mal escrito", `constante cliente = 1\nmostrar(clinte)`, /2: No existe «clinte» \| ¿Querías decir «cliente»\?/);
falla("tipos que no encajan", `variable n: Número = "a"\nn = verdadero`, /1: .*Número, pero es Texto/, /2: .*Número, pero es Lógico/);
falla("sumar texto y número", `mostrar("a" + 1)`, /No se puede sumar Texto y Número \| .*\{total\}/);
falla("Decimal con Número", `función f(d: Decimal, n: Número) { devolver d * n }`, /multiplicar Decimal y Número \| Convierte el número con Decimal/);
falla("valor que puede ser nulo", `función f(n: Texto?) { devolver n.longitud() }`, /puede ser nulo/);
falla("la variable vuelve a poder ser nula", `función f(v: Texto?) {\n variable n = v\n si n != nulo { n = nulo\n mostrar(n.longitud()) }\n}`, /4: Esto puede ser nulo/);
falla("consulta sin proteger", `usar "ñ/datos"\nfunción f(q: Texto) { abrir("x").ejecutar(q) }`, /SQL, pero es Texto \| .*valores viajan seguros/);
falla("falta un argumento", `función f(a: Número, b: Texto) { }\nf(1)`, /2: A «f» le falta «b» \(Texto\)/);
falla("no siempre devuelve", `función f(a: Número): Número { si a > 1 { devolver 1 } }`, /caminos que no devuelven nada/);
falla("cambiar una constante", `constante a = 1\na = 2`, /es una constante y no se puede cambiar/);
falla("= en lugar de ==", `variable a = 1\nsi a = 1 { }`, /Para comparar se usa ==/);
falla("llave sin cerrar", `si verdadero {\n mostrar(1)`, /1: Falta cerrar el «si»/);
falla("símbolos de otros lenguajes", `si 1 > 0 && 2 > 1 { }`, /no existe && \| Usa «y»/);
falla("comparar cosas distintas", `mostrar(1 == "1")`, /Nunca serán iguales/);
falla("función sin valor", `función f() { }\nconstante x = f()`, /no devuelve ningún valor/);
falla("pausa en un valor por defecto", `usar "ñ/tiempo"\nfunción g(): Número { dormir(1)\n devolver 1 }\nfunción f(a: Número = g()) { }`, /4: Un valor por defecto no puede esperar/);
falla("palabra reservada", `variable para = 1`, /«para» es una palabra de Ñ/);
falla("módulo desconocido", `usar "ñ/muscia"`, /No existe el módulo/);
test("error: módulos que se usan entre sí", () => {
  assert.match(errores(`usar "./a"`, { "./a": `usar "./b"`, "./b": `usar "./a"` })[0], /no pueden usarse el uno al otro/);
});

test("un bloque puede recibir valores", async () => {
  const f = `función dos(bloque: (Número, Texto) => Nada) { bloque(3, "a") }\n`;
  assert.deepEqual(await correr(f + `dos { n, t => mostrar(n + 1, t) }
dos { (n, t) =>
  mostrar(n)
  mostrar(t)
}
dos { n => mostrar(n * 2) }
dos() { mostrar("sin") }
dos { n => }`), ["4 a", "3", "a", "6", "sin"]);
  assert.match(errores(f + "dos { a, b, c => mostrar(a) }")[0], /^2: /);
  assert.match(errores(f + "dos { n => n.volar() }")[0], /volar/);
  // Una función que empieza el bloque sigue siendo una función.
  assert.deepEqual(await correr(f + "dos {\n  constante g = x => x + 1\n  mostrar(g(1))\n}"), ["2"]);
});

test("una salida de «si … entonces» o de «según» puede ser nula si se espera algo que puede serlo", async () => {
  assert.deepEqual(await correr(`función f(x: Número): Número? { devolver si x > 0 entonces x sino nulo }
función g(x: Número): Decimal? { devolver según x { 1 => 1.5, 2 => nulo, sino => si x > 5 entonces nulo sino 2 } }
función h(x: Número?): Texto { devolver si x == nulo entonces "nada" sino "{x + 1}" }
constante z: Número? = si verdadero entonces f(-1) sino 3
mostrar(f(2), f(-2), g(1), g(2), g(3), g(9), z, h(si falso entonces 1 sino nulo), h(si verdadero entonces 1 sino nulo))`), ["2 nulo 1.5 nulo 2 nulo nulo nada 2"]);
  assert.match(errores("función f(x: Número): Número { devolver si x > 0 entonces x sino nulo }")[0], /nulo/);
  assert.match(errores('función f(x: Número): Número? { devolver si x > 0 entonces "a" sino nulo }')[0], /tiene que ser Número, pero es Texto/);
  assert.match(errores("constante a: Número? = si verdadero entonces 1 sino nulo\nconstante b: Número = a")[0], /^2: /);
});

test("un método también puede recibir solo un bloque", async () => {
  assert.deepEqual(await correr(`ampliar Número { función veces_(b: (Número) => Nada): Número { para i en 1..este { b(i) }\n devolver este } }
2.veces_ { i => mostrar(i) }.veces_ { mostrar("x") }
estructura Caja { llena: Lógico }
constante c = Caja(verdadero)
si c.llena { mostrar("sí") }
para x en [c].filtrar(x => x.llena) { mostrar(x.llena) }`), ["1", "2", "x", "x", "sí", "verdadero"]);
});

test("donde se espera una función que devuelva cualquier cosa, vale una que no devuelve nada", async () => {
  const f = "función con(b: (Número) => Cualquiera) { mostrar(b(1)) }\n";
  assert.deepEqual(await correr(f + "con { n => mostrar(n) }\ncon { n => devolver { a: n } }\ncon { _ => }"), ["1", "nulo", "{ a: 1 }", "nulo"]);
  assert.equal(errores("función con(b: (Número) => Número) { mostrar(b(1)) }\ncon { n => mostrar(n) }").length, 1);
});

test("dentro de un según, «sino =>» no es del «si» de la rama anterior", async () => {
  const f = (x: number) => `según ${x} {
  1 => si verdadero { mostrar("uno") }
  2 => si falso { mostrar("no") } sino { mostrar("dos") }
  sino => mostrar("otro")
}`;
  assert.deepEqual([await correr(f(1)), await correr(f(2)), await correr(f(3))], [["uno"], ["dos"], ["otro"]]);
});

// ── Una base de datos puede hacer esperar, pero la de un archivo contesta en el acto ──

const BD = `usar "ñ/datos"
constante bd = abrir(":memoria:")
bd.ejecutar("CREATE TABLE t (n INTEGER)")
para i en 1..3 { bd.ejecutar("INSERT INTO t VALUES ({i})") }
`;
da("consultar dentro de una secuencia, de una función corta y de un valor", `${BD}función cuántos(menores: Número): Número { devolver bd.consultar("SELECT COUNT(*) AS c FROM t WHERE n < {menores}")[0].c }
función todos() { para f en bd.consultar("SELECT n FROM t") { producir f.n } }
mostrar([2, 4].mapear(cuántos), todos().a_lista(), (1..3).secuencia().mapear(x => cuántos(x)).a_lista())
mostrar([3, 1].ordenada(x => cuántos(x)), si cuántos(9) == 3 entonces "bien" sino "mal")`, ["[1, 3] [1, 2, 3] [0, 1, 2]", "[1, 3] bien"]);
da("una transacción a medias no deja pasar a nadie por en medio", `usar "ñ/tiempo"
${BD}función apuntar(n: Número) { bd.transacción {
  bd.ejecutar("INSERT INTO t VALUES ({n})")
  bd.ejecutar("INSERT INTO t VALUES ({n + 1})")
} }
hilo { apuntar(10) }
hilo { apuntar(20) }
dormir(0.02)
mostrar(bd.consultar("SELECT n FROM t WHERE n > 5").mapear(f => f.n))`, ["[10, 11, 20, 21]"]);
