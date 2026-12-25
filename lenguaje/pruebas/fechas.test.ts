import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, errores } from "./ayuda.ts";

const F = `usar "ñ/fechas"\n`;
const VER = `estructura V { a: Número\n b: Número
 operador <(o: V) { devolver este.a < o.a o (este.a == o.a y este.b < o.b) }
 función a_texto() { devolver "{este.a}.{este.b}" }
 desde(t: Texto) { constante [a, b] = t.dividir(".")\n devolver V(Número(a), Número(b)) } }\n`;
const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await correr(fuente, otros), sale));
const falla = (nombre: string, fuente: string, ...patrones: RegExp[]) =>
  test(`error: ${nombre}`, () => {
    const e = errores(fuente);
    assert.equal(e.length, patrones.length, `errores: ${JSON.stringify(e)}`);
    patrones.forEach((p, i) => assert.match(e[i], p));
  });

da("comparar y ordenar estructuras", `${VER}mostrar(V(1, 2) < V(1, 10), V(1, 2) > V(1, 2), V(1, 2) >= V(1, 2), V(2, 0) <= V(1, 9))
mostrar([V(2, 0), V(1, 10), V(1, 9)].ordenada(v => v), [(V(2, 0), "b"), (V(1, 0), "a")].ordenada((v, _) => v)[0][1])`, ["verdadero falso verdadero falso", "[1.9, 1.10, 2.0] a"]);

da("escribirse y leerse como texto", `usar "js" como js\nusar "ñ/datos"\nusar "./m" como m
${VER}estructura C { v: V }
mostrar(V(1, 2), "{V(3, 4)}", Texto(V(5, 6)), V.desde("7.8").b, m.W.desde("x"))
constante t: Texto = js.JSON.stringify([C(V(1, 2))])
constante cs: Lista<C> = js.JSON.parse(t)
mostrar(t, cs[0].v.b + 1)
constante bd = abrir(":memoria:")
bd.ejecutar("CREATE TABLE t (v TEXT)")
bd.ejecutar("INSERT INTO t VALUES ({V(9, 1)})")
constante fs: Lista<C> = bd.consultar("SELECT v FROM t")
mostrar(fs[0].v.a)`, ["1.2 3.4 5.6 8 <x>", '[{"v":"1.2"}] 3', "9"],
{ "./m": `exportar estructura W { t: Texto\n función a_texto() { devolver "<{este.t}>" }\n desde(t: Texto) { devolver W(t) } }` });

test("el calendario coincide con el de JavaScript en cuatro siglos", async () => {
  // Un día de cada 37 entre 1800 y 2200: año, mes, día, día de la semana y vuelta atrás.
  const [sale] = await correr(`${F}usar "js" como js
constante mal: Lista<Texto> = []
variable d = fecha(1800, 1, 1)
mientras d < fecha(2200, 1, 1) {
  constante j = nuevo(js.Date, d.dias * 86400000)
  constante iso: Texto = j.toISOString()
  constante semana: Número = j.getUTCDay()
  si "{d}" != iso.parte(0, 10) o d.dia_semana() % 7 != semana o Fecha.desde("{d}") != d o fecha(d.año(), d.mes(), d.dia()) != d { mal.agregar("{d}") }
  d += 37
}
mostrar(mal.longitud(), d)`);
  assert.match(sale, /^0 2200-/);
});

da("operar con fechas", `${F}constante f = fecha(2024, 1, 31)
mostrar(f + 1, f - 31, fecha(2024, 3, 1) - fecha(2024, 2, 1), f.mas_meses(1), f.mas_meses(-2), f.mas_años(1).mas_meses(1), f.mas_meses(13))
mostrar(f.fin_de_mes(), fecha(2023, 2, 10).fin_de_mes(), f.principio_de_mes(), f.nombre_dia(), f.escrita(), f.formato("DD/MM/AA"))
mostrar(fecha(2024, 2, 28).hasta(fecha(2024, 3, 1)).a_lista(), es_bisiesto(1900), es_bisiesto(2000), fecha(33, 4, 3))`,
["2024-02-01 2023-12-31 29 2024-02-29 2023-11-30 2025-02-28 2025-02-28", "2024-01-31 2023-02-28 2024-01-01 miércoles 31 de enero de 2024 31/01/24", "[2024-02-28, 2024-02-29, 2024-03-01] falso verdadero 0033-04-03"]);

da("horas y momentos", `${F}constante h = hora(23, 30)
mostrar(h, h + minutos(45), h - horas(1), hora(9, 5, 7), h > hora(9, 0), h - hora(23, 0))
constante m = fecha(2026, 12, 31).a_las(h)
mostrar(m, m + horas(1), (m + horas(1)).fecha(), m.hora(), m - fecha(2026, 12, 31).a_las(hora(0, 0)))
mostrar(Momento.desde("2026-01-02T03:04:05"), Hora.desde("7:30"), fecha(1969, 12, 31).a_las(hora(1, 0)))`,
["23:30 00:15 22:30 09:05:07 verdadero 1800", "2026-12-31 23:30 2027-01-01 00:30 2027-01-01 23:30 84600", "2026-01-02 03:04:05 07:30 1969-12-31 01:00"]);

test("hoy es hoy", async () => {
  const dia = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
  const antes = dia(), [sale] = await correr(`${F}estructura S { f: Fecha = hoy() }\nmostrar(S().f)`);
  assert.ok([antes, dia()].includes(sale), sale);
});

da("fechas que no existen: el error señala tu línea", `${F}para t en ["2026-02-30", "2026-13-01", "ayer", "2026-1x-01"] { intentar { mostrar(Fecha.desde(t)) } capturar e { mostrar(e) } }
intentar { hora(25, 0) } capturar e { mostrar(e) }
función f() {
  devolver fecha(2026, 4, 31)
}
f()`, ["No existe el 30 de febrero de 2026", "No existe el mes 13 de 2026", "«ayer» no es una fecha como 2026-12-31", "«2026-1x-01» no es una fecha como 2026-12-31", "No existe la hora 25:00", "! 5: No existe el 31 de abril de 2026"]);

falla("no se mezclan", `${F}mostrar(hoy() + hoy())\nmostrar(hoy() < hora(1, 2))\nmostrar(hoy() == "2026-01-01")`, /sumar Fecha y Fecha/, /comparar Fecha con Hora/, /Nunca serán iguales/);
falla("comparar sin definirlo", `estructura S { x: Número }\nmostrar(S(1) < S(2))`, /comparar S con S \| .*operador <\(otro: S\): Lógico/);
falla("operador < mal definido", `estructura S { x: Número\n operador <(o: Número) { devolver verdadero } }\nestructura T { operador <(o: T) { devolver 1 } }`, /compara con S, no con Número/, /tiene que devolver Lógico/);
falla("los demás salen de <", `estructura S { operador >(o: S) { devolver falso } }`, /\| Define solo </);
falla("< solo dentro", `ampliar Texto { operador <(o: Texto) { devolver falso } }`, /solo se define dentro de la estructura/);
falla("a_texto y desde mal definidos", `estructura A { función a_texto() { devolver 1 } }\nestructura B { desde(t: Texto) { devolver B() } }\nestructura C { función a_texto() { devolver "" }\n desde(n: Número) { devolver 3 } }\nmostrar(A.desde("x"))`,
  /2: .*hace falta también «a_texto»/, /4: «desde» recibe un solo valor/, /5: «A» no tiene «desde»/, /1: «a_texto» no recibe nada y devuelve Texto/);
falla("no pueden esperar", `usar "ñ/tiempo"\nestructura A { operador <(o: A) { dormir(1)\n devolver falso }\n función a_texto() { dormir(1)\n devolver "" } }`, /El operador < no puede esperar/, /«a_texto» no puede esperar/);
