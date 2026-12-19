import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores, escenario } from "./ayuda.ts";

const N = `función desde(n: Numero): Secuencia<Numero> { mientras verdadero { producir n\n n += 1 } }\n`;
const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("solo se calcula lo que se pide", `función s() { mostrar("a")\n producir 1\n mostrar("b")\n producir 2\n mostrar("c") }
constante x = s()
mostrar("antes")
para n en x { mostrar(n)\n romper }`, ["antes", "a", "1"]);

da("infinitas, y cada recorrido empieza de nuevo", `${N}constante s = desde(3)
mostrar(s.tomar(3).a_lista(), s.primero(), s.tomar(2).a_lista())
para i, n en s { si i == 2 { romper }\n mostrar(i, n) }`, ["[3, 4, 5] 3 [3, 4]", "0 3", "1 4"]);

da("métodos que se encadenan", `${N}mostrar(desde(1).filtrar(n => n % 2 == 0).mapear(n => n * n).saltar(1).tomar(3).a_lista())
mostrar(desde(1).acumular(0, (t, n) => t + n).tomar_mientras(t => t < 20).a_lista(), desde(1).tomar(4).reducir(1, (a, b) => a * b))
mostrar(desde(1).combinar(["a", "b"], (n, t) => "{n}{t}").a_lista(), [1].secuencia().unida([2]).repetida().tomar(5).a_lista())
mostrar(desde(5).buscar(n => n % 4 == 0), desde(1).tomar(0).primero(), desde(1).tomar(2))`,
["[16, 36, 64]", "[1, 3, 6, 10, 15] 24", '["1a", "2b"] [1, 2, 1, 2, 1]', "8 nulo Secuencia"]);

da("una lista vale como secuencia", `función primeros<T>(s: Secuencia<T>): Lista<T> { devolver s.tomar(2).a_lista() }
mostrar(primeros([1, 2, 3])[0] + 1, primeros([1, 2].secuencia()), [3, 4].secuencia().mapear(x => x).a_lista())`, ["2 [1, 2] [3, 4]"]);

da("recursivas, en métodos y con genéricos", `estructura Arbol<T> { valor: T\n ramas: Lista<Arbol<T>> = []
 función recorrer(): Secuencia<T> { producir este.valor\n para r en este.ramas { para v en r.recorrer() { producir v } } } }
mostrar(Arbol(1, [Arbol(2, [Arbol(3)]), Arbol(4)]).recorrer().a_lista())`, ["[1, 2, 3, 4]"]);

da("se deduce lo que producen, y pueden acabar antes", `función s(n: Numero) { producir n\n si n > 1 { devolver }\n producir n + 1 }
para x en s(1) { mostrar(x + 1) }
mostrar(s(2).a_lista())
constante f = (t: Texto) => { producir t\n producir t }
mostrar(f("a").a_lista()[1].longitud())
constante ds: Secuencia<Decimal> = [0.1, 0.2]
mostrar(ds.reducir(Decimal(0), (a, b) => a + b))`, ["2", "3", "[2]", "1", "0.3"]);

da("el lector da un valor cada vez", `constante l = [1, 2].secuencia().lector()\nmostrar(l(), l(), l(), l())`, ["1 2 nulo nulo"]);

da("llaman a funciones que reciben", `${N}función m(s: Secuencia<Numero>, f: (Numero) => Numero): Secuencia<Numero> { para x en s { producir f(x) } }
función d(x: Numero) { devolver x * 2 }
mostrar(m(desde(1), d).tomar(2).a_lista(), m(desde(1), x => x + 1).tomar(2).a_lista())
función l(f: (Numero) => Numero) { producir [1, 2].mapear(x => f(x))\n producir según f(1) { 2 => [f(5)]\n sino => [] } }
mostrar(l(d).a_lista())`, ["[2, 4] [2, 3]", "[[2, 4], [10]]"]);

da("recorrerla sí puede pausarse", `usar "ñ/tiempo"\n${N}para n en desde(1).tomar(2) { dormir(0.002)\n mostrar(n) }
función e(x: Numero): Numero { dormir(0.002)\n devolver x }
función p(f: (Numero) => Numero) { producir f(1) }
mostrar(p(e).a_lista())`, ["1", "2", "! 8: Una secuencia no puede esperar mientras calcula sus valores"]);

da("errores dentro, y limpieza al dejarla a medias", `función s() { intentar { producir 1\n producir 2 } finalmente { mostrar("fin") } }
mostrar(s().primero())
función m() { producir 1\n lanzar "uy" }
intentar { mostrar(m().a_lista()) } capturar e { mostrar(e) }`, ["fin", "1", "uy"]);

da("una interfaz con una secuencia y otra que se pausa", `usar "ñ/tiempo"
interfaz F { función dar(): Secuencia<Numero> }
estructura A: F { función dar() { producir 1 } }
estructura B: F { función dar() { dormir(0.002)\n devolver [2] } }
para f en [A(), B()] { mostrar(f.dar().a_lista()) }`, ["[1]", "[2]"]);

test("el editor corta una secuencia que no acaba", async () => {
  assert.match((await correr(`${N}mostrar(desde(1).filtrar(n => n < 0).primero())`, {}, true))[0], /Este bucle lleva demasiado tiempo/);
});

test("una melodía infinita en un en_vivo", async () => {
  const e = escenario();
  e.evaluar(`constante sig = [Do4, Re4, Mi4].secuencia().repetida().lector()\nen_vivo "a" { nota(sig())\n esperar(0.5) }`);
  assert.deepEqual(await e.hasta(0.8), ["0 60", "0.25 62", "0.5 64", "0.75 60"]);
  assert.deepEqual(e.fallos, []);
});

falla("esperar dentro", `usar "ñ/tiempo"\nfunción lento() { dormir(1) }\nfunción s() { producir 1\n lento() }\nfunción t() { [1].secuencia().mapear(x => { dormir(1)\n devolver x }) }`,
  /3: «s» produce una secuencia y no puede esperar, pero llama a «lento» \| .*al recorrerla/, /5: Las funciones de una secuencia no pueden esperar/);
falla("devolver un valor", `función s() { producir 1\n devolver 2 }`, /no devuelve un valor \| .*escribe solo «devolver»/);
falla("otro tipo", `función s(): Numero { producir 1 }\nfunción t(): Secuencia<Numero> { producir "a" }`, /«s» usa «producir», así que devuelve una Secuencia, no Numero/, /lo que se produce tiene que ser Numero/i);
falla("fuera de una función", `producir 1`, /«producir» solo se usa dentro de una función/);
falla("no es una lista", `${N}mostrar(desde(1).longitud())\nmostrar(desde(1)[0])\nconstante l: Lista<Numero> = desde(1)`, /no tiene «longitud» \| .*a_lista\(\)/, /No se puede usar \[ \]/, /Lista<Numero>, pero es Secuencia<Numero>/);
