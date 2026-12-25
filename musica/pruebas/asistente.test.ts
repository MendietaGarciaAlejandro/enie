import assert from "node:assert/strict";
import { test } from "node:test";
import { completar } from "@enie/lenguaje/nucleo/asistente.ts";
import { nativasDe } from "@enie/lenguaje/paquete.ts";
import { crearAyuda, donde, sinExplicar } from "@enie/lenguaje/pruebas/ayuda-asistente.ts";
import { musica } from "../paquete.ts";

const { entorno, sugiere, explica, cuenta } = crearAyuda([musica]);
const M = `usar "ñ/música"\n`, P = `usar "ñ/patrones"\n`;

sugiere("lo que tiene un módulo", `usar "ñ/musica" como m\nm.|`, ["nota", "Do4", "en_vivo"], ["raiz"]);
sugiere("las bibliotecas de música, pero no lo que tienen por dentro", `usar "ñ/|"`, ["ñ/música", "ñ/patrones", "ñ/midi", "ñ/osc", "ñ/fechas"], ["ñ/motor", "ñ/motor_midi"]);
sugiere("los instrumentos", `${M}nota(Do4, sinte: "pi|")`, ["piano", "triángulo", "órgano"], ["bombo", "mostrar", "si"]);
sugiere("los efectos, con todo por cerrar", `${M}en_vivo "a" {\n  con_efecto("|\n}`, ["eco", "reverberación"], ["piano"]);
sugiere("las escalas y los acordes, por su sitio", `${M}constante e = [escala(Do4, "|")]`, ["pentatónica", "flamenca"], ["mayor7"]);
sugiere("lo que suena en un patrón", `${P}sonar("a", golpes("bombo ca|"))`, ["caja", "charles"], ["piano"]);
sugiere("los instrumentos de un patrón, sin cerrar", `${P}sonar("a", notas("do4").sinte("|`, ["campana"], ["bombo"]);
sugiere("dentro de un bloque sin cerrar", `${M}si verdadero {\n    en_|`, ["en_vivo", "Do4"]);
test("los sonidos propios salen los primeros", () => {
  const { fuente, linea, columna } = donde(`${M}tocar("|")`);
  assert.equal(completar("p", entorno(fuente), linea, columna, { "tocar.muestra": ["mi_voz"] })[0].nombre, "mi_voz");
});

explica("una biblioteca en JavaScript, sin lugar", `usar "ñ/musica"\nno|ta(Do4)`, 'función nota(tono: Cualquiera, duración: Número = …, volumen: Número = …, sinte: Texto = …, ataque: Número? = …, caída: Número? = …, sostén: Número? = …, relajación: Número? = …, corte: Número? = …, resonancia: Número = …, lado: Número = …, vibrato: Número = …, barrido: Número = …): Sonando');
cuenta("una función de biblioteca", `${M}espe|rar(1)`, /^función esperar/, /Deja pasar esos pulsos/);
cuenta("una biblioteca escrita en Ñ", `${M}mostrar(uno_de_|cada(3))`, /^función uno_de_cada/, /una de cada tantas veces/);

test("todo lo que se puede llamar está explicado", () => {
  assert.deepEqual(sinExplicar(Object.fromEntries(Object.entries(nativasDe(musica)).map(([n, b]) => [n, b.firmas]))), []);
});
