import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { correr, errores, probar } from "./ayuda.ts";

const P = `usar "ñ/pruebas"\n`;
const da = (nombre: string, fuente: string, sale: string[], otros?: Record<string, string>) =>
  test(nombre, async () => assert.deepEqual(await probar(P + fuente, otros), sale));

da("enseña los dos valores y la línea", `prueba "bien" { comprobar(1 + 1 == 2)\n comprobar(verdadero) }
prueba "igual" {
  comprobar([1, 2] == [1, 3])
}
prueba "texto" { comprobar("a" == "b", "el nombre") }
prueba "distinto" { comprobar(1 != 1) }
prueba "orden" { comprobar(3 < 2) }
prueba "orden 2" { comprobar(1 >= 2) }
prueba "otra" { comprobar(no (1 < 2)) }`, ["✓ bien", "✗ igual | 5: Esperaba [1, 3], pero es [1, 2]", '✗ texto | 7: el nombre. Esperaba "b", pero es "a"', "✗ distinto | 8: No esperaba 1", "✗ orden | 9: 3 no es menor que 2", "✗ orden 2 | 10: 1 es menor que 2", "✗ otra | 11: No se cumple la condición"]);

da("compara como el lenguaje", `usar "ñ/fechas"
constante d: Decimal = 1.50
constante n: Numero? = nulo
prueba "a" { comprobar(d == 1.5)\n comprobar(d > 1.4)\n comprobar(n == nulo)\n comprobar(fecha(2026, 1, 1) < fecha(2026, 1, 2))\n comprobar("ñ" < "o") }`, ["✓ a"]);

da("cada valor se calcula una vez", `variable n = 0
función f() { n += 1\n devolver n }
prueba "a" { comprobar(f() == 1)\n comprobar(n == 1) }`, ["✓ a"]);

da("errores esperados", `prueba "a" { comprobar_error { lanzar "uy" }\n comprobar_error("uy") { lanzar "uy, uy" } }
prueba "no falla" { comprobar_error { } }
prueba "otro" { comprobar_error("ay") { lanzar "uy" } }
prueba "sin capturar" { [1][4] }`, ["✓ a", "✗ no falla | 4: Esperaba un error, pero no ha fallado", '✗ otro | 5: Esperaba un error con "ay", pero fue "uy"', "✗ sin capturar | 6: No existe la posición 4: hay 1 y se cuentan desde 0 (de 0 a 0)"]);

da("pueden esperar, y van en orden y después del programa", `usar "ñ/tiempo"
prueba "a" { dormir(0.01)\n mostrar("dentro de a") }
prueba "b" { mostrar("dentro de b") }
mostrar("programa")`, ["programa", "dentro de a", "✓ a", "dentro de b", "✓ b"]);

da("no cuentan las de los módulos que se usan", `usar "./m"\nprueba "mía" { comprobar(X == 1) }`, ["✓ mía"],
  { "./m": `${P}exportar constante X = 1\nprueba "suya" { comprobar(X == 2) }` });

test("al ejecutar el programa no se pasan", async () => {
  assert.deepEqual(await correr(`${P}prueba "a" { mostrar("no") }\nmostrar("sí")`), ["sí"]);
});
test("error: comprobar necesita una condición", () => {
  assert.match(errores(`${P}comprobar(1)\ncomprobar(1 == "1")`).join("\n"), /2: .*tiene que ser Logico, pero es Numero.*\n3: Nunca serán iguales/);
});

test("enie probar recorre carpetas y avisa con su código de salida", async () => {
  const dir = mkdtempSync(join(tmpdir(), "enie (ñ) "));
  const enie = (...args: string[]) => new Promise<{ codigo: number; sale: string }>((r) => {
    execFile(process.execPath, [join(import.meta.dirname, "../src/cli.ts"), ...args], { cwd: dir }, (e, out, err) => r({ codigo: e ? Number(e.code) : 0, sale: out + err }));
  });
  try {
    mkdirSync(join(dir, "sub"));
    mkdirSync(join(dir, "node_modules"));
    writeFileSync(join(dir, "a.enie"), `${P}prueba "va bien" { comprobar(1 == 1) }\n`);
    writeFileSync(join(dir, "normal.enie"), `mostrar("no me ejecutes")\n`);
    writeFileSync(join(dir, "node_modules", "x.enie"), `${P}prueba "ajena" { }\n`);
    writeFileSync(join(dir, "sub", "b.enie"), `${P}prueba "va mal" {\n  comprobar(1 == 2)\n}\n`);
    const [todo, una, nada] = await Promise.all([enie("probar"), enie("probar", "a.enie"), enie("probar", "normal.enie")]);
    assert.equal(todo.codigo, 1);
    assert.match(todo.sale, /✓ va bien/);
    assert.match(todo.sale, /✗ va mal/);
    assert.match(todo.sale, /1 mal, 1 bien/);
    assert.match(todo.sale, /línea 3: Esperaba 2, pero es 1\n\s+3 \|   comprobar\(1 == 2\)/);
    assert.doesNotMatch(todo.sale, /ajena|no me ejecutes/);
    assert.equal(una.codigo, 0);
    assert.match(una.sale, /\n1 bien/);
    assert.match(nada.sale, /No hay ninguna prueba/);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});
