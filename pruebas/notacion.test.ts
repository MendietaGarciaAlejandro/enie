import assert from "node:assert/strict";
import { test } from "node:test";
import { correr, escenario } from "./ayuda.ts";

const VER = `usar "ñ/patrones"
función ver(t: Texto, ciclo: Número = 0) { mostrar(notación(t).eventos(ciclo).mapear((c, _, v) => "{c.redondear(3)}:{v}").unir(" ")) }
función largos(t: Texto) { mostrar(notación(t).eventos().mapear((_, d, v) => "{v}:{d.redondear(3)}").unir(" ")) }
`;
const da = (nombre: string, fuente: string, ...sale: string[]) =>
  test(nombre, async () => assert.deepEqual(await correr(VER + fuente), sale));

da("pasos, grupos y silencios", `ver("a b c d")\nver("a [b c] ~ [d - [e f]]")\nver("  a\\n  b ")\nver("")\nver("~")\nver("a")`,
  "0:a 0.25:b 0.5:c 0.75:d", "0:a 0.25:b 0.375:c 0.75:d 0.917:e 0.958:f", "0:a 0.5:b", "", "", "0:a");
da("a la vez", `ver("a b, c")\nver("x [a, b c]")`, "0:a 0:c 0.5:b", "0:x 0.5:a 0.5:b 0.75:c");
da("por turnos", `para i en 0..3 { ver("<a b c>", i) }\nver("x <a [b c]>", 1)\nver("<a b>*2", 0)\nver("<a, b c>", 1)\nver("<a!2 b>", 1)`,
  "0:a", "0:b", "0:c", "0:a", "0:x 0.5:b 0.75:c", "0:a 0.5:b", "0:a 0:c", "0:a");
da("más rápido y más lento", `ver("a*2 b")\nver("[a b]*2")\nver("[a b]/2")\nver("[a b]/2", 1)\nver("a*1.5", 1)`,
  "0:a 0.25:a 0.5:b", "0:a 0.25:b 0.5:a 0.75:b", "0:a", "0:b", "0.333:a");
da("repetir y alargar", `ver("a!3 b")\nver("a! b")\nlargos("a@3 b")\nlargos("a _ _ b")\nlargos("a _ b@2")\nlargos("[a _ b] c")`,
  "0:a 0.25:a 0.5:a 0.75:b", "0:a 0.333:a 0.667:b", "a:0.75 b:0.25", "a:0.75 b:0.25", "a:0.5 b:0.5", "a:0.333 b:0.167 c:0.5");
da("euclides, solo y combinado", `ver("a(3,8)")\nver("a(3,8,2)")\nver("a(3, 8) b")\nver("<a b>(2,4)", 1)`,
  "0:a 0.375:a 0.75:a", "0.125:a 0.5:a 0.75:a", "0:a 0.188:a 0.375:a 0.5:b", "0:b 0.5:b");
da("a veces: se repite, y cada uno tiene su azar", `función cuántos(t: Texto) { devolver (0..199).mapear(c => notación(t).eventos(c).longitud()) }
constante a = cuántos("a?")
mostrar(a.sumar() > 70 y a.sumar() < 130, a == cuántos("a?"), cuántos("a?0.1").sumar() > 160)
constante dos = (0..199).mapear(c => notación("a? b?").eventos(c).mapear((_, _2, v) => v).unir(""))
mostrar(["", "a", "b", "ab"].todos(x => dos.contiene(x)))`, "verdadero verdadero verdadero", "verdadero");
da("los números son números, y se pueden meter valores", `mostrar(notación("1 -2 0.5 mi_loop_1").eventos().mapear((_, _2, v) => v))\nconstante n = 3\nver("{n} {n + 1}")\nver("a:1 b")`,
  '[1, -2, 0.5, "mi_loop_1"]', "0:3 0.5:4", "0:a:1 0.5:b");

da("notas por su nombre", `mostrar(["do", "Do4", "la3", "fa4s", "fa#4", "sib", "sol5", "sols", "si4b", "mi0"].mapear(nota_de))
mostrar(Do4, La3, Fa4s, Si4b)
mostrar(notas("do [mi sol5] ~ 60").eventos().mapear((_, _2, s) => s.tono))
mostrar(notas([Do4, "mi4 sol4"]).eventos().mapear((t, _, s) => (t, s.tono)))`,
  "[60, 60, 57, 66, 66, 70, 79, 68, 70, 16]", "60 57 66 70", "[60, 64, 79, 60]", "[(0, 60), (0.5, 64), (0.75, 67)]");
da("acordes y grados", `mostrar(acordes("la3:menor do4").eventos().mapear((t, _, s) => (t, s.tono)))
mostrar(grados("0 2 7 8 -1", escala(Do4)).eventos().mapear((_, _2, s) => s.tono))
mostrar(grados([0, 14, -7], escala(Do4, octavas: 2)).eventos().mapear((_, _2, s) => s.tono))`,
  "[(0, 57), (0, 60), (0, 64), (0.5, 60), (0.5, 64), (0.5, 67)]", "[60, 64, 72, 74, 59]", "[60, 84, 48]");
da("en los demás ajustes", `constante s = notas("do mi").sinte("bajo campana").volumen("0.1 [0.2 0.3]").subir("<0 12>").eventos(1)
mostrar(s.mapear((_, _2, x) => (x.tono, x.sinte, x.volumen)))`, '[(72, "bajo", 0.1), (76, "campana", 0.2)]');

da("los errores dicen qué texto y qué falla", `función mal(t: Texto) { intentar { ver(t) } capturar e { mostrar(e) } }
mal("a [b c")\nmal("a b]")\nmal("a*x")\nmal("a(3)")\nmal("*2")\nmal("<a")\nmal("_ a")\nmal("a*0")
intentar { mostrar(notas("do xi").eventos()) } capturar e { mostrar(e) }
intentar { mostrar(acordes("do:raro").eventos()) } capturar e { mostrar(e.mensaje.parte(0, 26)) }`,
  "En «a [b c», falta cerrar con «]»", "En «a b]», sobra «]»", "En «a*x», esperaba un número en lugar de «x»", "En «a(3)», un ritmo se escribe (golpes,pasos) o (golpes,pasos,girar)", "En «*2», no hay nada delante de «*»", "En «<a», falta cerrar con «>»", "En «_ a», no hay nada que alargar con «_»", "La velocidad de un patrón tiene que ser mayor que 0",
  "«xi» no es una nota como do4, fa4s o si3b", "No existe el acorde «raro»");

test("suena, y golpes admite varias voces", async () => {
  const e = escenario();
  e.evaluar(`usar "ñ/patrones"\nsonar("a", golpes("bombo [~ caja], charles*2"))\nsonar("b", notas("<do3 mi3>"))`);
  assert.deepEqual((await e.hasta(2.05)).sort(), ["0 48", "0 bombo", "0 charles", "1 charles", "1.5 caja", "2 52", "2 bombo", "2 charles"]);
  assert.deepEqual(e.fallos, []);
});
