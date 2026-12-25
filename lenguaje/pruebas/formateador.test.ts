import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { FECHAS } from "../src/biblioteca/fechas.ts";
import { MUSICA } from "../src/biblioteca/musica-enie.ts";
import { PATRONES } from "../src/biblioteca/patrones.ts";
import { formatear } from "../src/nucleo/formateador.ts";
import { EJEMPLOS } from "../web/ejemplos.ts";

const raiz = join(import.meta.dirname, "..");
const da = (nombre: string, antes: string, despues: string) => test(nombre, () => {
  assert.equal(formatear(antes), despues);
  assert.equal(formatear(despues), despues);
});

da("espacios", `variable x=1+2*-3
mostrar( x ,-x , - x -1,[ 1,2 ][ 0 ],x>0 y no(x<1) o verdadero )
x+=f (2) ( 3 )
para i en 0 ..< x-1{mostrar(i)}
constante (a , _)=(1,{b:2,"c d":3})
constante g=y=>y ** 2`, `variable x = 1 + 2 * -3
mostrar(x, -x, -x - 1, [1, 2][0], x > 0 y no (x < 1) o verdadero)
x += f(2)(3)
para i en 0..<x - 1 { mostrar(i) }
constante (a, _) = (1, { b: 2, "c d": 3 })
constante g = y => y ** 2
`);

da("tipos, genéricos y operadores propios", `funcion f < T,U > ( a:Lista< T >?,b : (T)=>U=x=>x ) : Mapa<Lista<U>> { }
ampliar< T >Lista<T>{operador + (n:Numero){devolver este}
operador -(){devolver este}}
estructura P<T>:I<T>,m.J{x:Logico=falso
desde (t:Texto){devolver P()}}
enumeracion E{A,B(x:Numero)}
repetir 3veces{}`.replace("3veces", "3 veces"), `función f<T, U>(a: Lista<T>?, b: (T) => U = x => x): Mapa<Lista<U>> {}
ampliar<T> Lista<T> { operador +(n: Número) { devolver este }
    operador -() { devolver este } }
estructura P<T>: I<T>, m.J { x: Lógico = falso
    desde(t: Texto) { devolver P() } }
enumeración E { A, B(x: Número) }
repetir 3 veces {}
`);

da("sangría", `si a {
b()
      } sino si c{
  segun d{
1..3=>e()
A(x) si x>1 => {
f([
1,
2,
],{
g:1
})
}
sino=>h()
}
}
constante l=[1]
.mapear(x=>{
devolver x
})
.filtrar(x=>x>
0)
constante s=1+
2
en_vivo "a"{
con_efecto("eco"){
nota(1)
}}`, `si a {
    b()
} sino si c {
    según d {
        1..3 => e()
        A(x) si x > 1 => {
            f([
                1,
                2,
            ], {
                g: 1
            })
        }
        sino => h()
    }
}
constante l = [1]
    .mapear(x => {
        devolver x
    })
    .filtrar(x => x >
        0)
constante s = 1 +
    2
en_vivo "a" {
    con_efecto("eco") {
        nota(1)
} }
`);

da("encadenar dentro de una llamada", `f("a", b
.c(x=>{
d()
})
.e())
f(
g,
h
.i()
)`, `f("a", b
    .c(x => {
        d()
    })
    .e())
f(
    g,
    h
        .i()
)
`);

da("líneas en blanco y comentarios", `

// uno



a()   // al lado, en su sitio
si b {

  // dentro
  c() /* en medio */ ; d()


  // al final

}
e()
  // va con lo de abajo
  .f()
/* varias
   líneas */`, `// uno

a()   // al lado, en su sitio
si b {
    // dentro
    c() /* en medio */; d()

    // al final
}
e()
    // va con lo de abajo
    .f()
/* varias
   líneas */
`);

da("los textos y los nombres no se tocan", `mostrar("a  {x+1 }  b",m.funcion,{funcion:1,Numero:2})
variable numero="""
  x   {y}
"""
variable Segun=1`, `mostrar("a  {x+1 }  b", m.funcion, { funcion: 1, Numero: 2 })
variable numero = """
  x   {y}
"""
variable Segun = 1
`);

da("vacío", "\n\n", "");
test("con un error de sintaxis no hace nada", () => assert.throws(() => formatear("si a {"), /Falta cerrar el «si»/));

test("los ejemplos y las bibliotecas en Ñ están en orden", () => {
  const todos: [string, string][] = [["ñ/fechas", FECHAS.trimStart()], ["ñ/música", MUSICA.trimStart()], ["ñ/patrones", PATRONES.trimStart()], ...Object.entries(EJEMPLOS),
    ...readdirSync(join(raiz, "interfaz")).filter((f) => f.endsWith(".enie")).map((f): [string, string] => [f, readFileSync(join(raiz, "interfaz", f), "utf8").replaceAll("\r\n", "\n")]),
    ...readdirSync(join(raiz, "ejemplos"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".enie")).map((f): [string, string] => [f, readFileSync(join(raiz, "ejemplos", f), "utf8").replaceAll("\r\n", "\n")])];
  for (const [nombre, codigo] of todos) assert.equal(formatear(codigo), codigo, nombre);
});

test("enie formatear conserva los saltos de línea, y --comprobar no escribe", () => {
  const dir = mkdtempSync(join(tmpdir(), "enie-")), cli = join(raiz, "src/cli.ts"), a = join(dir, "a.enie"), b = join(dir, "b.enie"), c = join(dir, "c.enie");
  try {
    writeFileSync(a, "si a{\r\nb()\r\n}\r\n");
    writeFileSync(b, "b()\n");
    const ver = spawnSync(process.execPath, [cli, "formatear", "--comprobar"], { cwd: dir, encoding: "utf8" });
    assert.equal(ver.status, 1);
    assert.equal(ver.stdout, "a.enie\nFalta dar formato a 1 archivo\n");
    assert.equal(readFileSync(a, "utf8"), "si a{\r\nb()\r\n}\r\n");
    assert.match(execFileSync(process.execPath, [cli, "formatear", a], { encoding: "utf8" }), /He dado formato a 1 archivo/);
    assert.equal(readFileSync(a, "utf8"), "si a {\r\n    b()\r\n}\r\n");
    writeFileSync(c, Buffer.from([0x22, 0xf1, 0x22]));
    const mal = spawnSync(process.execPath, [cli, "formatear", dir], { encoding: "utf8" });
    assert.equal(mal.status, 1);
    assert.match(mal.stderr, /no está en UTF-8/);
    assert.equal(readFileSync(c).length, 3);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});
