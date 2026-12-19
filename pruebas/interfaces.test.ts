import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores } from "./ayuda.ts";

const ANIMAL = `interfaz Animal {
  nombre: Texto
  función sonido(): Texto
  función hablar(veces: Número = 1): Texto { devolver "{este.nombre}: {este.sonido().repetido(veces)}" }
}
estructura Gato: Animal { nombre: Texto\n función sonido() { devolver "miau" } }
estructura Perro: Animal { nombre: Texto\n raza: Texto = "mil leches"\n función sonido() { devolver "guau" }\n función hablar(veces: Número = 1) { devolver "{este.nombre} ladra {veces}" } }
`;
const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("métodos propios, heredados y cambiados", `${ANIMAL}función f(a: Animal) { devolver a.hablar(veces: 2) }
mostrar(f(Gato("Misi")), f(Perro("Tor")), Gato("Luna").hablar())`, ["Misi: miaumiau Tor ladra 2 Luna: miau"]);

da("una lista de estructuras distintas comparte la interfaz", `${ANIMAL}variable as = [Gato("a"), Perro("b")]
as.agregar(Gato("c"))
mostrar(as.mapear(x => x.nombre), as.ordenada(x => x.sonido()).primero()?? Gato("z"))
as[0].nombre = "nuevo"
mostrar(as[0])`, ['["a", "b", "c"] Perro(nombre: "b", raza: "mil leches")', 'Gato(nombre: "nuevo")']);

da("según distingue la estructura y usa sus campos", `${ANIMAL}función f(a: Animal?) { devolver según a {
  nulo => "nadie"
  Perro(n, raza) si raza == "galgo" => "{n} corre"
  Perro => a.raza
  sino => a.nombre } }
mostrar(f(nulo), f(Perro("x", "galgo")), f(Perro("y")), f(Gato("g")))
usar "js" como js
constante z = js.Object.assign(Gato("q"))
según z { Gato(n) => mostrar(n)\n sino => mostrar("?") }`, ["nadie x corre mil leches g", "q"]);

da("si una se pausa, todas pueden llamarse igual", `usar "ñ/tiempo"
interfaz Fuente { función leer(): Número\n función doble() { devolver este.leer() * 2 } }
estructura Lenta: Fuente { función leer() { dormir(0.002)\n devolver 1 } }
estructura Fija: Fuente { función leer() { devolver 5 } }
para f en [Lenta(), Fija()] { mostrar(f.leer(), f.doble()) }
mostrar(Fija().leer(), [Fija()].mapear(x => x.doble()))`, ["1 2", "5 10", "5 [10]"]);

da("varias interfaces, de otros módulos y con su nombre", `usar "./i" como i
estructura T: i.ConNombre, i.ConPrecio { nombre: Texto\n precio: Decimal }
función cuesta(x: i.ConPrecio): Decimal { devolver x.con_iva() }
constante t: i.ConNombre = T("a", 10)
mostrar(cuesta(T("a", 10)), t.nombre, i.lee(T("b", 1)))`, ["12.10 a b!"],
  { "./i": `usar "ñ/tiempo"
exportar interfaz ConNombre { nombre: Texto }
exportar interfaz ConPrecio { precio: Decimal\n función con_iva(): Decimal { devolver este.precio * 1.21 } }
exportar función lee(x: ConNombre) { devolver "{x.nombre}!" }` });

da("una implementación de otro módulo que se pausa", `usar "./i"\nusar "ñ/tiempo"
estructura L: Fuente { función leer() { dormir(0.002)\n devolver 7 } }
mostrar(suma([L(), L()]))`, ["14"],
  { "./i": `exportar interfaz Fuente { función leer(): Número }
exportar función suma(fs: Lista<Fuente>) { variable t = 0\n para f en fs { t += f.leer() }\n devolver t }` });

da("un valor de fuera se comprueba", `usar "js" como js\n${ANIMAL}constante a: Animal = js.JSON.parse("\\{\\}")`, ["! 13: Esperaba Animal, pero el valor es un Mapa"]);

falla("falta lo prometido", `${ANIMAL}estructura Pez: Animal { edad: Número }`, /12: A «Pez» le falta, para cumplir «Animal»: nombre: Texto; función sonido\(\): Texto/);
falla("campo de otro tipo", `${ANIMAL}estructura Pez: Animal { nombre: Número\n función sonido() { devolver "" } }`, /«nombre» es Texto, no Número/);
falla("método que no encaja", `interfaz I { función f(a: Número): Texto }
estructura A: I { función f(a: Texto) { devolver "" } }
estructura B: I { función f(a: Número) { devolver 1 } }
estructura C: I { función f() { devolver "" } }
estructura D: I { función f(a: Número, b: Número) { devolver "" } }`,
  /2: En «I», «f» recibe Número, no Texto/, /3: En «I», «f» devuelve Texto, no Número/, /4: En «I», «f» también recibe «a»/, /5: En «I», «f» no recibe «b» \| Quítalo/);
falla("una estructura que no cumple", `${ANIMAL}estructura Pez { nombre: Texto }\nconstante a: Animal = Pez("x")`, /tiene que ser Animal, pero es Pez/);
falla("usar lo que la interfaz no promete", `${ANIMAL}función f(a: Animal) { devolver a.raza }`, /«Animal» no tiene «raza»/);
falla("dos métodos heredados iguales", `interfaz A { función f() { devolver 1 } }\ninterfaz B { función f() { devolver 2 } }\nestructura S: A, B { }`, /«f» viene de «A» y de «B» \| Escríbelo en «S»/);
falla("una interfaz no se crea", `${ANIMAL}mostrar(Animal)\nmostrar(Animal("x"))`, /es una interfaz, no un valor/, /es una interfaz, no un valor/);
falla("cumplir algo que no es interfaz", `${ANIMAL}estructura Pez: Gato { }`, /«Gato» no es una interfaz/);
falla("un caso imposible", `${ANIMAL}estructura Pez { nombre: Texto }\nfunción f(a: Animal) { según a { Pez => mostrar(1) } }`, /«Pez» no cumple «Animal»/);
falla("según sobre una interfaz necesita sino", `${ANIMAL}función f(a: Animal) { devolver según a { Gato => 1\n Perro => 2 } }`, /puede quedarse sin valor/);
falla("campo con valor en la interfaz", `interfaz I { a: Número = 1 }`, /no llevan valor/);
falla("tipo de un módulo que no existe", `usar "ñ/datos" como d\nfunción f(c: d.Conexio) { }`, /no tiene el tipo «Conexio» \| ¿Querías decir «Conexion»\?/);
