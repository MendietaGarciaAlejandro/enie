import assert from "node:assert/strict";
import { test } from "node:test";
import { situar, tramosDe } from "../sonido/luces.ts";
import { escenario } from "./ayuda.ts";

/** Lo que se ilumina con cada sonido: `segundo bucle: trozo | trozo`. */
async function luces(codigo: string, hasta: number): Promise<string[]> {
  const e = escenario();
  e.evaluar(codigo);
  await e.hasta(hasta);
  assert.deepEqual(e.fallos, []);
  return e.sonados.map((s) => `${+(s.cuando - 0.1).toFixed(3)} ${s.bucle}: ${tramosDe(s).map(([a, b]) => s.fuente!.slice(a, b)).join(" | ")}`);
}

test("cada nota y cada golpe sabe qué llamada lo hace sonar", async () => {
  assert.deepEqual(await luces(`nota(Do4)
función redoble() { tocar(caja, 0.5) }
en_vivo "a" {
  tocar(bombo)
  nota([Do4, Mi4].turno(), 0.5, sinte: "bajo").cambiar(volumen: 0.2)
  redoble()
  esperar(1)
}`, 0.1), ["0 : nota(Do4)", "0 a: tocar(bombo)", '0 a: nota([Do4, Mi4].turno(), 0.5, sinte: "bajo")', "0 a: tocar(caja, 0.5)"]);
});
test("los silencios no se anuncian, y los acordes, una vez por tono", async () => {
  assert.deepEqual(await luces("nota(nulo)\ntocar(caja, volumen: 0)\nnota([Do4, Mi4])", 0.1), ["0 : nota([Do4, Mi4])", "0 : nota([Do4, Mi4])"]);
});
test("en la notación se ilumina cada palabra, también la de los ajustes", async () => {
  const usar = 'usar "ñ/patrones"\n';
  assert.deepEqual(await luces(usar + 'sonar("a", golpes("bombo [caja aro]").volumen("0.5 0.9").sinte("bajo"))', 1.8), ["0 a: bombo | 0.5", "1 a: caja | 0.9", "1.5 a: aro | 0.9"]);
  // El mismo texto en dos bucles: cada uno ilumina el suyo.
  const e = escenario();
  e.evaluar(usar + 'sonar("a", notas("do4 mi4"))\nsonar("b", notas("do4 mi4").al_revés().cada(2, p => p.rápido(2)))');
  await e.hasta(0.1);
  const sitios = e.sonados.map((s) => tramosDe(s)[0][0]);
  assert.equal(new Set(sitios).size, 2);
  // Si el texto está en una constante, se busca fuera del bucle.
  assert.deepEqual(await luces(usar + 'constante ritmo = "bombo ~"\nsonar("a", golpes(ritmo).troceado(2))', 0.6), ["0 a: bombo", "0.5 a: bombo"]);
  assert.deepEqual(await luces(usar + 'sonar("a", acordes("<la3:menor do4>"))', 0.1), ["0 a: la3:menor", "0 a: la3:menor", "0 a: la3:menor"]);
  assert.deepEqual(await luces(usar + 'en_vivo "a" { golpes("bombo").tocar(2) }', 0.1), ["0 a: bombo"]);
  // Con una lista no hay texto que iluminar.
  assert.deepEqual(await luces(usar + 'sonar("a", notas([Do4]))', 0.1), ["0 a: "]);
});
test("un bucle cambiado ilumina el programa nuevo en cuanto suena", async () => {
  const e = escenario();
  e.evaluar('en_vivo "a" { tocar(bombo)\n esperar(4) }');
  await e.hasta(0.2);
  e.evaluar('// algo más\nen_vivo "a" { tocar(caja)\n esperar(4) }');
  await e.hasta(2.2);
  assert.deepEqual(e.sonados.map((s) => s.fuente!.slice(...s.tramo!)), ["tocar(bombo)", "tocar(caja)"]);
});
test("los tramos siguen a su código mientras se escribe en otra parte", () => {
  const antes = "uno dos tres", f = (ahora: string) => situar(antes, ahora);
  assert.deepEqual(f(antes)([4, 7]), [4, 7]);
  assert.deepEqual(f("y uno dos tres")([4, 7]), [6, 9]);
  assert.deepEqual(f("uno dos treinta")([4, 7]), [4, 7]);
  assert.equal(f("uno doce tres")([4, 7]), undefined);
  assert.deepEqual(f("uno doce tres")([8, 12]), [9, 13]);
  assert.equal(f("")([4, 7]), undefined);
});
