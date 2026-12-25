import assert from "node:assert/strict";
import { test } from "node:test";
import { crearAyuda, sinExplicar } from "@enie/lenguaje/pruebas/ayuda-asistente.ts";
import { FIRMAS_ENIE } from "../biblioteca/enie.ts";
import { filtrar, plantilla } from "../editor/ayudante.ts";
import { PAQUETES } from "../paquete.ts";

const { sugiere } = crearAyuda(PAQUETES);
sugiere("las bibliotecas de todos los paquetes", `usar "ñ/|"`, ["ñ/estudio", "ñ/enie", "ñ/música", "ñ/fechas"]);

test("se ordenan por cuánto se parecen, y al elegir se escribe lo que hace falta", () => {
  const s = (nombre: string, mas = {}) => ({ nombre, clase: "funcion" as const, detalle: "", ...mas });
  assert.deepEqual(filtrar([s("con_nota"), s("no", { clase: "clave" }), s("nota"), s("acorde"), s("Número")], "no").map((x) => x.nombre), ["nota", "no", "con_nota"]);
  assert.deepEqual(filtrar([s("mayúsculas"), s("máximo")], "max").map((x) => x.nombre), ["máximo"]);
  const en_vivo = s("en_vivo", { recibe: true, bloque: true, detalle: "función en_vivo(nombre: Texto, bloque: () => Nada)" }), hilo = s("hilo", { recibe: true, bloque: true, detalle: "función hilo(bloque: () => Nada)" });
  assert.equal(plantilla(en_vivo, "", "  "), 'en_vivo "\0" {\n      \n  }');
  assert.equal(plantilla(hilo, "", ""), "hilo {\n    \0\n}");
  assert.equal(plantilla(en_vivo, " // x", ""), "en_vivo(\0)");
  assert.deepEqual([plantilla(s("nota", { recibe: true }), "", ""), plantilla(s("vuelta", { recibe: false }), "", ""), plantilla(s("nota", { recibe: true }), "(Do4)", ""), plantilla(s("Do4", {}), "", "")], ["nota(\0)", "vuelta()\0", "nota\0", "Do4\0"]);
});

test("todo lo que se puede llamar está explicado", () => { assert.deepEqual(sinExplicar({ "ñ/enie": FIRMAS_ENIE }), []); });
