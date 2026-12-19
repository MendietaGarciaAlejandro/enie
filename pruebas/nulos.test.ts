import assert from "node:assert/strict";
import { test } from "node:test";
import { formatear } from "../src/nucleo/formateador.ts";
import { correr, errores } from "./ayuda.ts";

const da = (nombre: string, fuente: string, sale: string[]) => test(nombre, async () => assert.deepEqual(await correr(fuente), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) => test(`error: ${nombre}`, () => {
  const e = errores(fuente);
  assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
  patrones.forEach((p, i) => assert.match(e[i], p));
});

const F = `estructura Cliente { nombre: Texto
    jefe: Cliente? = nulo
    función saludo(a: Texto): Texto { devolver "{a}, {este.nombre}" }
    función avisar() { mostrar("aviso a", este.nombre) }
}
constante ana: Cliente? = Cliente("Ana", Cliente("Luis"))
constante nadie: Cliente? = nulo
`;

// ── ?. ──

da("?. lee un campo, o da nulo", `${F}mostrar(ana?.nombre, nadie?.nombre, nadie?.nombre ?? "nadie")`, ["Ana nulo nadie"]);
da("?. llama a métodos: propios, del lenguaje y ampliados", `${F}ampliar Cliente { función letras() { devolver este.nombre.longitud() } }
mostrar(ana?.saludo("Hola"), nadie?.saludo("Hola"), ana?.letras(), nadie?.letras())
constante t: Texto? = " a "
mostrar(t?.recortar() == "a")`, ["Hola, Ana nulo 3 nulo", "verdadero"]);
da("si es nulo, lo que sigue no se calcula", `${F}función caro(): Texto { mostrar("caro")\n devolver "x" }
mostrar(nadie?.saludo(caro()).longitud().absoluto(), ana?.saludo(caro()).longitud())`, ["caro", "nulo 6"]);
da("varios ?. seguidos", `${F}mostrar(ana?.jefe?.nombre, ana?.jefe?.jefe?.nombre, nadie?.jefe?.nombre.longitud())
constante b = Cliente("Eva")
mostrar(b.jefe?.saludo(nadie?.nombre ?? ana?.nombre ?? "?"), ana?.saludo(ana?.jefe?.nombre ?? "?"))`, ["Luis nulo nulo", "nulo Luis, Ana"]);
da("?. sin usar lo que da", `${F}ana?.avisar()\nnadie?.avisar()`, ["aviso a Ana"]);
da("lo de delante se calcula una sola vez", `${F}variable n = 0\nfunción uno(): Cliente? { n += 1\n devolver ana }\nmostrar(uno()?.nombre, n)`, ["Ana 1"]);
da("?. con bloques, funciones y en la línea siguiente", `constante l: Lista<Número>? = [3, 1]
mostrar(l?.mapear(x => x * 2).sumar() ?? 0)
mostrar(l
    ?.ordenada { x => devolver x }
    .unir("-"))`, ["8", "1-3"]);
da("?. sobre Cualquiera", `constante m: Mapa<Cualquiera> = { a: "hola", b: nulo }\nmostrar(m["a"]?.longitud(), m["b"]?.longitud())`, ["4 nulo"]);
da("?. puede esperar, y también dentro de una secuencia sin esperar", `usar "ñ/tiempo"
estructura R { n: Número\n función lento(): Número { dormir(0.01)\n devolver este.n } }
constante r: R? = R(7)\nconstante s: R? = nulo
mostrar(r?.lento(), s?.lento())
función números() { para x en [r, s] { producir x?.n ?? 0 } }
mostrar(números().a_lista())
estructura C { r: R?\n función doble(): Número { devolver (este.r?.lento() ?? 1) * 2 } }
mostrar(C(r).doble(), C(nulo).doble())`, ["7 nulo", "[7, 0]", "14 2"]);
da("?. en textos, y con Decimal", `estructura P { precio: Decimal }\nconstante p: P? = P(1.10)\nconstante total: Decimal? = p?.precio\nmostrar("{p?.precio} {(total ?? 0) + 0.20}")`, ["1.10 1.30"]);

falla("?. donde no puede ser nulo", `constante t = "a"\nmostrar(t?.longitud())`, /nunca es nulo, así que basta con un punto/);
falla("un ?. de más, porque el primero ya corta", `constante l: Lista<Número>? = [1]\nmostrar(l?.invertida()?.sumar())`, /basta con un punto/);
falla("lo que da ?. puede ser nulo", `${F}constante n: Texto = ana?.nombre`, /tiene que ser Texto, pero es Texto\?/);
falla("?. con algo que no existe", `${F}mostrar(ana?.apellido)`, /no tiene «apellido»/);
falla("no se guarda a través de ?.", `${F}ana?.nombre = "x"`, /No se puede guardar un valor aquí/);
falla("sin ?., se dice que existe", `${F}mostrar(ana.nombre)`, /puede ser nulo, y nulo no tiene «nombre»/);

// ── lanzar como valor ──

da("?? lanzar", `función busca(n: Número): Texto { devolver ["a", "b"].buscar(x => x == "{n}") ?? lanzar "No está el {n}" }
constante m: Mapa<Número> = { uno: 1 }
constante v = m.obtener("uno") ?? lanzar "Falta"
mostrar(v + 1)
intentar { busca(3) } capturar e { mostrar(e.mensaje) }`, ["2", "No está el 3"]);
da("lanzar en las salidas de si y de según", `función f(n: Número): Texto { devolver si n > 0 entonces "bien" sino lanzar "Mal: {n}" }
función g(n: Número): Número { devolver según n { 1 => 10\n 2 => lanzar "Dos no"\n sino => 30 } }
mostrar(f(1), g(1) + g(3))
intentar { f(-1) } capturar e { mostrar(e.mensaje) }
intentar { g(2) } capturar e { mostrar(e.mensaje) }`, ["bien 40", "Mal: -1", "Dos no"]);
da("una función corta que lanza, y relanzar", `constante no_vale: (Número) => Número = n => lanzar "No vale {n}"
constante tampoco: (Número) => Texto = n => { lanzar "Ni {n}" }
intentar { tampoco(4) } capturar e { mostrar(e.mensaje) }
intentar { no_vale(3) } capturar e { mostrar(e.mensaje) }
intentar { intentar { lanzar "uno" } capturar e { mostrar(si e.mensaje == "dos" entonces 1 sino lanzar e) } } capturar e { mostrar("otra vez", e.mensaje) }`, ["Ni 4", "No vale 3", "otra vez uno"]);
da("con ?. y lanzar juntos", `${F}función jefe(c: Cliente?): Texto { devolver c?.jefe?.nombre ?? lanzar "Sin jefe" }
mostrar(jefe(ana))\nintentar { jefe(nadie) } capturar e { mostrar(e.mensaje) }`, ["Luis", "Sin jefe"]);

falla("lanzar suelto como valor", `constante x = lanzar "a"`, /Esperaba un valor, pero encontré «lanzar»/);
falla("lanzar algo que no es un error", `constante a: Número? = 1\nmostrar(a ?? lanzar 3)`, /No se puede lanzar un valor de tipo Número/);
falla("?? lanzar donde no puede ser nulo", `mostrar(1 ?? lanzar "a")`, /nunca es nulo/);

test("el formato de ?. y lanzar", () => {
  const bien = `mostrar(a?.b.c(1)?.d ?? lanzar "no")\nconstante x = l\n    ?.mapear(y => y)\n    .unir()\n`;
  assert.equal(formatear(`mostrar( a ?. b . c( 1 )?.d??lanzar   "no" )\nconstante x=l\n?.mapear( y=>y )\n.unir()`), bien);
  assert.equal(formatear(bien), bien);
});
