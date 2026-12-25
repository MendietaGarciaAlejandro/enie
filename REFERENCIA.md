# Referencia de Ñ

Todo lo que tiene el lenguaje. Para empezar es mejor la [guía](GUIA.md).

En los ejemplos, `// →` indica lo que escribe esa línea y `// ✗`, el error que da el compilador. Las pruebas del proyecto ejecutan todos los ejemplos y comprueban que es cierto.

- [Lo básico](#lo-básico): [valores](#valores-y-tipos), [variables](#variables), [operadores](#operadores), [textos](#textos), [nulos](#nulos)
- [Control](#control): [condiciones](#condiciones), [según](#según), [bucles](#bucles), [errores](#errores)
- [Funciones](#funciones): [parámetros](#parámetros), [como valores](#funciones-como-valores), [bloques](#bloques), [pausas](#pausas)
- [Colecciones](#colecciones): [listas](#listas), [mapas](#mapas), [tuplas](#tuplas), [secuencias](#secuencias), [separar valores](#separar-valores)
- [Tipos propios](#tipos-propios): [estructuras](#estructuras), [interfaces](#interfaces), [enumeraciones](#enumeraciones), [genéricos](#genéricos), [ampliar](#ampliar), [operadores propios](#operadores-propios)
- [Módulos](#módulos): [archivos](#archivos-propios), [JavaScript](#javascript), [Cualquiera](#cualquiera)
- [Métodos de los tipos](#métodos-de-los-tipos)
- [Bibliotecas](#bibliotecas)
- [Palabras del lenguaje](#palabras-del-lenguaje)

## Lo básico

Un programa es un archivo `.enie`. Se ejecuta de arriba abajo, con una instrucción por línea. Para poner dos en la misma, se separan con `;`.

```enie
// Un comentario hasta el final de la línea.
/* Un comentario
   de varias líneas. */
mostrar("Hola"); mostrar("Ñ") // → Hola
// → Ñ
```

Una expresión puede seguir en la línea siguiente si está entre paréntesis, corchetes o llaves, si la línea acaba en un operador o si la siguiente empieza por un punto.

**Nombres.** Pueden llevar cualquier letra, números y `_`, pero no empezar por un número. Las tildes no los distinguen: `número` y `numero` son el mismo nombre. La ñ sí: `año` y `ano` son distintos. Las mayúsculas también cuentan.

```enie
constante número = 3
mostrar(numero) // → 3
```

### Valores y tipos

| Tipo | Ejemplos | Qué es |
|---|---|---|
| `Número` | `42`, `3.14`, `1_000_000`, `2e3` | Entero o con decimales |
| `Decimal` | `constante p: Decimal = 0.1` | Decimal exacto, para dinero |
| `Texto` | `"Hola"` | |
| `Lógico` | `verdadero`, `falso` | |
| `Lista<T>` | `[1, 2, 3]` | Varios valores en orden |
| `Mapa<T>` | `{ Ana: 31 }` | Valores con una clave de texto |
| `(A, B)` | `(1, "uno")` | Tupla: valores que van juntos |
| `Secuencia<T>` | | Valores que se calculan al recorrerlos |
| `(A) => B` | `x => x + 1` | Función |
| `T?` | `nulo` | Un `T` o nada |
| `Cualquiera` | | Sin comprobar hasta ejecutar |
| `Nada` | | Lo que devuelve una función que no devuelve nada |

Los tipos se deducen. Se pueden escribir con `:` detrás del nombre.

Para convertir un valor se usa el nombre del tipo como función. Si no se puede, falla.

```enie
mostrar(Número("12") + 1, Texto(5) + "!", Decimal("1.10") + 1) // → 13 5! 2.10
mostrar(Lógico("verdadero")) // → verdadero
```

**`Número` o `Decimal`.** `Número` es rápido, pero no puede representar 0,1 con exactitud. `Decimal` sí, y por eso es el tipo para dinero. No se mezclan sin convertir, salvo que el número esté escrito en el código.

```enie
mostrar(0.1 + 0.2) // → 0.30000000000000004
constante precio: Decimal = 0.1
mostrar(precio + 0.2) // → 0.3
constante unidades = 3
mostrar(precio * Decimal(unidades)) // → 0.3
```

```enie
constante precio: Decimal = 0.1
constante unidades = 3
mostrar(precio * unidades) // ✗ No se puede multiplicar Decimal y Número
```

### Variables

```enie
variable puntos = 0         // se puede cambiar
constante NOMBRE = "Ñ"      // no se puede cambiar
constante media: Número = 7.5
puntos += 10                // también -=, *= y /=
mostrar(puntos, NOMBRE, media) // → 10 Ñ 7.5
```

Una variable existe desde su línea hasta el final del bloque `{ }` en que se crea. Dentro de otro bloque se puede crear una con el mismo nombre, que tapa a la de fuera.

Una constante no puede pasar a ser otro valor, pero si es una lista o una estructura, su contenido sí puede cambiar.

### Operadores

De los que se aplican antes a los que se aplican después:

| Operadores | Qué hacen |
|---|---|
| `f(x)` `a.b` `a?.b` `a[i]` | Llamar, leer un campo (con `?.`, si no es nulo), leer una posición |
| `**` | Elevar. `2 ** 3 ** 2` es `2 ** 9` |
| `-x` | Cambiar el signo. `-2 ** 2` es `-4` |
| `*` `/` `%` | Multiplicar, dividir, resto |
| `+` `-` | Sumar y restar. `+` también junta textos y listas |
| `..` `..<` | Rango con el final incluido o sin él |
| `??` | El primero o, si es nulo, el segundo |
| `<` `>` `<=` `>=` | Comparar números, `Decimal`, textos o estructuras con `operador <` |
| `==` `!=` | Igual o distinto, por contenido |
| `no` | Lo contrario |
| `y` | Las dos cosas. Si la primera es falsa, no mira la segunda |
| `o` | Alguna de las dos. Si la primera es cierta, no mira la segunda |

```enie
mostrar(7 / 2, 7 % 2, 2 ** 10) // → 3.5 1 1024
mostrar([1, 2] + [3], [1, 2] == [1, 2]) // → [1, 2, 3] verdadero
mostrar(1 < 2 y no (3 < 2)) // → verdadero
mostrar("ñu" < "oso") // → verdadero
```

Dividir entre cero es un error. `y` y `o` también pueden ser nombres de variables: Ñ los distingue por el sitio.

### Textos

Van entre comillas dobles. Entre llaves se puede poner cualquier expresión.

```enie
constante nombre = "Ana"
mostrar("Hola, {nombre}. 2 + 2 son {2 + 2}.") // → Hola, Ana. 2 + 2 son 4.
mostrar("Comillas \" y llaves \{ \}") // → Comillas " y llaves { }
mostrar("""Con tres comillas
caben varias líneas y "comillas".""") // → Con tres comillas
// → caben varias líneas y "comillas".
```

| Se escribe | Es |
|---|---|
| `\n` | Salto de línea |
| `\t` | Tabulador |
| `\"` `\\` `\{` `\}` | El propio carácter |

Los textos no se modifican: sus [métodos](#texto) devuelven otro nuevo. `texto[0]` es la primera letra.

### Nulos

`nulo` significa que no hay valor. Solo lo admite un tipo con `?`, y hay que comprobarlo antes de usarlo.

```enie
función largo(t: Texto?): Número {
    si t == nulo { devolver 0 }
    devolver t.longitud()    // aquí ya se sabe que no es nulo
}
mostrar(largo(nulo), largo("hola")) // → 0 4

constante edades: Mapa<Número> = { Ana: 31 }
mostrar(edades.obtener("Luis") ?? 18) // → 18
```

Con `?.` se lee un campo o se llama a un método de algo que puede ser nulo. Si lo es, el resultado también, y lo que sigue no se calcula. Con `?? lanzar`, que falte es un error.

```enie
estructura Persona { nombre: Texto, jefe: Persona? = nulo }
constante luis = Persona("Luis")
constante ana = Persona("Ana", luis)
mostrar(ana.jefe?.nombre, luis.jefe?.nombre.longitud()) // → Luis nulo

función jefe_de(p: Persona): Persona { devolver p.jefe ?? lanzar "{p.nombre} no tiene jefe" }
intentar { jefe_de(luis) } capturar e { mostrar(e.mensaje) } // → Luis no tiene jefe
```

```enie
función largo(t: Texto?): Número { devolver t.longitud() } // ✗ Esto puede ser nulo
```

## Control

### Condiciones

```enie
constante nota_final = 7
si nota_final >= 9 {
    mostrar("Sobresaliente")
} sino si nota_final >= 5 {
    mostrar("Aprobado") // → Aprobado
} sino {
    mostrar("Suspenso")
}

// Como valor
mostrar(si nota_final >= 5 entonces "bien" sino "mal") // → bien
```

La condición tiene que ser `Lógico`. No vale un número ni una lista: hay que compararlos.

### Según

Elige el primer caso que sirva. Puede ser una instrucción o un valor.

```enie
función describir(n: Número): Texto {
    devolver según n {
        0 => "cero"
        1, 2, 3 => "pocos"
        4..<10 => "una cifra"
        _ si n < 0 => "negativo"
        sino => "muchos"
    }
}
mostrar(describir(2), describir(7), describir(-5), describir(80)) // → pocos una cifra negativo muchos
```

A la izquierda de `=>` puede ir:

| Caso | Sirve cuando |
|---|---|
| `5`, `"a"`, `verdadero`, `nulo` | Es igual |
| `1..5`, `1..<5` | Está en el rango |
| `MÁXIMO` | Es igual a esa constante |
| `Pagada` | Es ese caso de una [enumeración](#enumeraciones) |
| `Tarjeta(número, _)` | Es ese caso, y da nombre a sus datos. `_` los ignora |
| `Círculo(radio)` | Es esa estructura, si el valor es de una [interfaz](#interfaces) |
| `a, b` | Sirve alguno de los dos |
| `caso si condición` | Sirve el caso y además se cumple la condición |
| `_ si condición` | Se cumple la condición |
| `sino` | No ha servido ninguno. Siempre va al final |

Con una enumeración tienen que estar todos los casos, o un `sino`.

### Bucles

```enie
para i en 1..3 { mostrar(i) } // → 1
// → 2
// → 3
para fruta en ["pera", "kiwi"] { mostrar(fruta) } // → pera
// → kiwi
para i, fruta en ["pera", "kiwi"] { mostrar(i, fruta) } // → 0 pera
// → 1 kiwi
para clave, valor en { a: 1 } { mostrar(clave, valor) } // → a 1
repetir 2 veces { mostrar("eco") } // → eco
// → eco

variable n = 10
mientras n > 0 {
    n -= 3
    si n == 4 { continuar }    // pasa a la siguiente vuelta
    si n < 2 { romper }        // sale del bucle
}
mostrar(n) // → 1
```

`para` recorre rangos, listas, textos, mapas y secuencias. Con dos nombres, el primero es la posición o la clave.

### Errores

`lanzar` detiene lo que se está haciendo. `capturar` lo recoge y `finalmente` se ejecuta siempre. También puede ir en lugar de un valor: tras `??`, en las salidas de `si … entonces … sino` y de `según`, y en `x => lanzar …`.

```enie
función retirar(saldo: Número, cantidad: Número): Número {
    si cantidad > saldo { lanzar "No hay saldo: faltan {cantidad - saldo}" }
    devolver saldo - cantidad
}
intentar {
    mostrar(retirar(10, 4)) // → 6
    mostrar(retirar(10, 25))
} capturar e {
    mostrar(e.mensaje) // → No hay saldo: faltan 15
} finalmente {
    mostrar("Fin") // → Fin
}
```

El error capturado es una estructura `Error`, con un campo `mensaje`. `lanzar e` lo vuelve a lanzar. También se capturan los errores del propio Ñ, como una posición que no existe.

## Funciones

```enie
función área(ancho: Número, alto: Número): Número {
    devolver ancho * alto
}
función saludar(nombre: Texto) { mostrar("Hola, {nombre}") }

mostrar(área(2, 3)) // → 6
saludar("Íñigo") // → Hola, Íñigo
```

El tipo que devuelve se deduce si no se escribe. Las funciones se pueden usar antes de la línea en que se definen.

### Parámetros

```enie
función crear(nombre: Texto, edad: Número = 18, activo: Lógico = verdadero): Texto {
    devolver "{nombre}, {edad}, {activo}"
}
mostrar(crear("Ana")) // → Ana, 18, verdadero
mostrar(crear("Luis", activo: falso)) // → Luis, 18, falso
```

Un parámetro sin tipo es de tipo `Cualquiera`.

### Funciones como valores

```enie
constante doble = (x: Número) => x * 2
constante despedir = (nombre: Texto) => {
    constante texto = "Adiós, {nombre}"
    devolver texto
}
función aplicar(x: Número, f: (Número) => Número): Número { devolver f(x) }

mostrar(doble(4), despedir("Ana"), aplicar(5, doble), aplicar(5, x => x - 1)) // → 8 Adiós, Ana 10 4
```

Al pasar una función, sus parámetros no necesitan tipo: se deduce. También se puede escribir `función(x: Número) { … }` sin nombre.

### Bloques

Si el último parámetro es una función, se puede pasar como un bloque detrás de la llamada. Con un solo texto delante, o sin nada, sobran los paréntesis.

```enie
función con_título(título: Texto, bloque: () => Nada) {
    mostrar("== {título} ==")
    bloque()
}
con_título("Uno") { mostrar("a") } // → == Uno ==
// → a
con_título "Dos" { mostrar("b") } // → == Dos ==
// → b
```

El bloque puede recibir valores: sus nombres van al principio, antes de `=>`. Si no los necesita, se dejan fuera.

```enie
función con_cuenta(bloque: (Número) => Nada) {
    para i en 1..2 { bloque(i) }
}
con_cuenta { i => mostrar("Vuelta {i}") } // → Vuelta 1
// → Vuelta 2
```

Así están hechos `en_vivo`, `con_efecto`, `prueba` o `hilo`: no son palabras del lenguaje.

### Pausas

Algunas funciones esperan: `dormir`, `esperar`, o una promesa de JavaScript. No hay que escribir nada especial: Ñ deduce qué funciones se pausan, y mientras tanto otros hilos pueden avanzar.

```enie
usar "ñ/tiempo"

función lento(x: Número): Número {
    dormir(0.01)
    devolver x * 2
}
hilo { mostrar("otro hilo") } // → otro hilo
mostrar([1, 2].mapear(lento)) // → [2, 4]
```

Nunca se ejecutan dos hilos a la vez: uno solo cede el paso cuando espera.

No pueden esperar los valores por defecto, las funciones que usan `producir`, `a_texto`, `desde` ni `operador <`.

## Colecciones

### Listas

Se cuentan desde 0. Leer o escribir una posición que no existe es un error.

```enie
constante l = [3, 1, 2]
l[0] = 10
l.agregar(5)
mostrar(l, l[1], l.longitud()) // → [10, 1, 2, 5] 1 4
mostrar(l.filtrar(x => x > 1).mapear(x => x * 2).sumar()) // → 34

constante vacía: Lista<Texto> = []    // una lista vacía necesita su tipo
mostrar(vacía.está_vacía()) // → verdadero
```

Dos variables pueden ser la misma lista: lo que se cambia en una se ve en la otra. Los métodos que transforman (`mapear`, `ordenada`, `parte`…) devuelven una nueva.

### Mapas

Las claves son textos. Si no llevan espacios ni signos, pueden ir sin comillas.

```enie
constante m: Mapa<Número> = { uno: 1, "dos palabras": 2 }
m["tres"] = 3
mostrar(m["uno"], m.obtener("cien"), m.tiene("tres")) // → 1 nulo verdadero
m.quitar("uno")
mostrar(m) // → { "dos palabras": 2, tres: 3 }
```

`m["clave"]` falla si no existe; `m.obtener("clave")` devuelve `nulo`.

### Tuplas

Dos o más valores que van juntos y no cambian. Cada uno puede ser de un tipo.

```enie
función extremos(l: Lista<Número>): (Número, Número) {
    constante o = l.ordenada(x => x)
    devolver (o[0], o[o.longitud() - 1])
}
constante t = extremos([4, 9, 2])
mostrar(t, t[1]) // → (2, 9) 9
```

Los últimos valores se pueden dejar sin poner si su tipo admite `nulo`:

```enie
función ver(punto: (Número, Número, Número?)) { mostrar(punto) }
ver((1, 2)) // → (1, 2, nulo)
ver((1, 2, 3)) // → (1, 2, 3)
```

Si una función recibe una tupla, al pasarla se puede escribir con un nombre para cada parte:

```enie
constante pasos = [("Do", 1), ("Mi", 2)]
mostrar(pasos.mapear((nota, dura) => "{nota} {dura}")) // → ["Do 1", "Mi 2"]
```

### Secuencias

Una función con `producir` devuelve una `Secuencia`. Sus valores se calculan al recorrerla, uno a uno, así que puede ser infinita.

```enie
función contar(desde: Número): Secuencia<Número> {
    variable n = desde
    mientras verdadero {
        producir n
        n += 1
    }
}
mostrar(contar(5).tomar(3).a_lista()) // → [5, 6, 7]
mostrar(contar(1).filtrar(n => n % 7 == 0).primero()) // → 7

constante siguiente = contar(1).lector()
mostrar(siguiente(), siguiente()) // → 1 2
```

Cada vez que se recorre, empieza desde el principio. `devolver`, sin valor, la termina. Una lista vale donde se pide una secuencia.

### Separar valores

```enie
estructura Punto { x: Número, y: Número }

constante (a, b) = (1, 2)
constante [primero, ...resto] = [1, 2, 3]
constante { x, y: altura } = Punto(5, 6)
constante (c, [d, _]) = ("c", ["d", "e"])
mostrar(a, b, primero, resto, x, altura, c, d) // → 1 2 1 [2, 3] 5 6 c d

para (nombre, edad) en [("Ana", 31)] { mostrar(nombre, edad) } // → Ana 31

variable p = 1
variable q = 2
(p, q) = (q, p)    // intercambia
mostrar(p, q) // → 2 1
```

## Tipos propios

### Estructuras

```enie
estructura Factura {
    cliente: Texto
    base: Decimal
    pagada: Lógico = falso

    función total(): Decimal { devolver (este.base * 1.21).redondear(2) }
    función pagar() { este.pagada = verdadero }
}
constante f = Factura("Ana", 19.99)
f.pagar()
mostrar(f.total(), f) // → 24.19 Factura(cliente: "Ana", base: 19.99, pagada: verdadero)
mostrar(Factura(base: 1, cliente: "Luis").pagada) // → falso
```

`este` es la estructura sobre la que se llama el método. Dos estructuras son iguales si lo son sus campos.

**Escribir, leer y ordenar.** Hay tres piezas que Ñ usa por su cuenta si existen:

| En la estructura | Sirve para |
|---|---|
| `función a_texto(): Texto` | `mostrar`, `"{valor}"` y `Texto(valor)` |
| `desde(texto: Texto)` | Crearla con `Versión.desde("1.10")`, y guardarla como texto en JSON y en la base de datos. Necesita `a_texto` |
| `operador <(otra)` | `<`, `>`, `<=`, `>=` y `ordenada` |

```enie
estructura Versión {
    mayor: Número
    menor: Número
    operador <(otra: Versión) { devolver (este.mayor * 1000 + este.menor) < (otra.mayor * 1000 + otra.menor) }
    función a_texto() { devolver "{este.mayor}.{este.menor}" }
    desde(texto: Texto) {
        constante [a, b] = texto.dividir(".")
        devolver Versión(Número(a), Número(b))
    }
}
constante v = Versión.desde("1.10")
mostrar(v, v > Versión(1, 9)) // → 1.10 verdadero
mostrar([v, Versión(1, 2)].ordenada(x => x)) // → [1.2, 1.10]
```

### Interfaces

Lo que varias estructuras prometen tener. Un método con cuerpo se hereda si la estructura no escribe el suyo.

```enie
interfaz Figura {
    nombre: Texto
    función área(): Número
    función describir(): Texto { devolver "{este.nombre}: {este.área()}" }
}
estructura Cuadrado: Figura {
    nombre: Texto
    lado: Número
    función área() { devolver este.lado ** 2 }
}
estructura Punto: Figura {
    nombre: Texto
    función área() { devolver 0 }
    función describir() { devolver "un punto" }
}
constante figuras: Lista<Figura> = [Cuadrado("c", 3), Punto("p")]
para f en figuras { mostrar(f.describir()) } // → c: 9
// → un punto

mostrar(según figuras[0] {
    Cuadrado(_, lado) => lado
    sino => 0
}) // → 3
```

Una estructura puede cumplir varias: `estructura A: B, C`. Una interfaz no puede ampliar otra, y las enumeraciones no las cumplen.

### Enumeraciones

Un valor que solo puede ser uno de varios casos. Cada caso puede llevar datos.

```enie
enumeración Pago {
    Efectivo
    Tarjeta(número: Texto)
}
función describir(p: Pago): Texto {
    devolver según p {
        Efectivo => "en efectivo"
        Tarjeta(número) => "con la tarjeta {número}"
    }
}
constante p = Pago.Tarjeta("1234")
mostrar(describir(p), p == Pago.Tarjeta("1234"), p) // → con la tarjeta 1234 verdadero Tarjeta(número: "1234")
```

```enie
enumeración Estado { Pendiente, Pagada, Anulada }
función f(e: Estado) {
    según e { // ✗ Este «según» no trata «Anulada»
        Pendiente => mostrar("falta")
        Pagada => mostrar("listo")
    }
}
```

En JSON, un caso sin datos es un texto (`"Efectivo"`) y uno con datos, `{"caso": "Tarjeta", "número": "1234"}`.

### Genéricos

Tipos que se deciden al usar lo que se define. Valen en funciones, estructuras, interfaces, enumeraciones y `ampliar`.

```enie
estructura Caja<T> {
    valor: T
    función cambiar<U>(f: (T) => U): Caja<U> { devolver Caja(f(este.valor)) }
}
función repetir_valor<T>(x: T, veces: Número): Lista<T> {
    devolver (1..veces).mapear(_ => x)
}
constante c = Caja(20)                      // Caja<Número>
constante d: Caja<Decimal> = Caja(0.1)      // el tipo pedido decide
mostrar(c.cambiar(n => "{n} €").valor, d.valor + 0.2) // → 20 € 0.3
mostrar(repetir_valor("a", 3)) // → ["a", "a", "a"]
```

Dentro de la definición no se sabe nada de `T`: se puede guardar, pasar, comparar con `==` y mostrar, pero no sumar.

### Ampliar

Añade métodos y operadores a un tipo que ya existe, también a los del lenguaje.

```enie
ampliar Texto {
    función gritar(): Texto { devolver este.mayúsculas() + "!" }
}
ampliar<T> Lista<T> {
    función espejo(): Lista<T> { devolver este + este.invertida() }
}
ampliar Lista<Número> {
    función media(): Número { devolver este.sumar() / este.longitud() }
}
mostrar("hola".gritar(), [1, 2].espejo(), [1, 2].espejo().media()) // → HOLA! [1, 2, 2, 1] 1.5
```

- No se puede cambiar un método que el tipo ya tiene.
- Si sirven varios, gana el de tu archivo al que llega de otro módulo, y después el más concreto: `Lista<Número>` antes que `Lista<T>`.
- No funcionan sobre valores de tipo `Cualquiera`.

### Operadores propios

Se pueden definir `+`, `-`, `*`, `/`, `%` y `**`, y el signo `-` si no reciben nada. `operador <` solo va dentro de la estructura.

```enie
estructura Vector {
    x: Número
    y: Número
    operador +(otro: Vector) { devolver Vector(este.x + otro.x, este.y + otro.y) }
    operador *(n: Número) { devolver Vector(este.x * n, este.y * n) }
    operador *(otro: Vector) { devolver este.x * otro.x + este.y * otro.y }
    operador -() { devolver este * -1 }
}
ampliar Número {
    operador *(v: Vector) { devolver v * este }
}
variable v = Vector(1, 2) + 2 * Vector(3, 4)
v *= 10
mostrar(v, -v, Vector(1, 2) * Vector(3, 4)) // → Vector(x: 70, y: 100) Vector(x: -70, y: -100) 11
```

Se elige por el tipo del otro valor. `==` no se puede definir: siempre compara el contenido.

## Módulos

```
usar "ñ/musica"                  // todo lo que ofrece
usar "ñ/musica" como m           // con un nombre delante: m.nota(…), m.Do4
usar nota, Do4 de "ñ/musica"     // solo eso
```

### Archivos propios

`usar "./clientes"` usa el archivo `clientes.enie` de la misma carpeta. Solo se ve lo marcado con `exportar`: funciones, constantes, tipos y `ampliar`.

```
// clientes.enie
exportar estructura Cliente { nombre: Texto }
exportar función buscar(nombre: Texto): Cliente? { … }
función interna() { … }          // no se ve desde fuera
```

`exportar usar "./otro"` ofrece como propio lo que exporta otro archivo.

Cada archivo se ejecuta una sola vez, aunque lo usen varios. Dos archivos no pueden usarse el uno al otro.

### JavaScript

```enie
usar "js" como js                // lo que hay en JavaScript: js.Math, js.document…
usar "js:node:path" como path    // un módulo de Node o de npm

mostrar(js.Math.max(3, 8)) // → 8
constante fecha = nuevo(js.Date, 0)    // new Date(0)
mostrar(fecha.getTime()) // → 0
constante espera: Texto = js.Promise.resolve("listo")    // las promesas se esperan solas
mostrar(espera) // → listo
```

En el navegador solo está `"js"`.

### Cualquiera

Lo que viene de JavaScript, de JSON o de una base de datos es de tipo `Cualquiera`: Ñ no lo comprueba hasta ejecutar. Al pasarlo a un tipo concreto, se comprueba y se convierte.

```enie
usar "js" como js

estructura Producto {
    nombre: Texto
    precio: Decimal
    nota: Texto?
}
constante ps: Lista<Producto> = js.JSON.parse("[\{\"nombre\": \"Pan\", \"precio\": 1.10\}]")
mostrar(ps[0].precio + 1, ps[0].nota) // → 2.1 nulo

intentar {
    constante mal: Producto = js.JSON.parse("\{\"nombre\": 5\}")
} capturar e {
    mostrar(e.mensaje) // → En «nombre» de Producto: Esperaba Texto, pero el valor es Número (5)
}
```

Conviene dar el tipo cuanto antes, y trabajar ya con valores comprobados.

## Métodos de los tipos

### Texto

| Método | Qué da |
|---|---|
| `longitud()` | Cuántas letras tiene |
| `mayúsculas()`, `minúsculas()` | El texto en mayúsculas o en minúsculas |
| `recortar()` | Sin espacios al principio ni al final |
| `dividir(separador)` | Una lista con los trozos |
| `contiene(texto)`, `empieza_con(texto)`, `termina_con(texto)` | Si lo contiene, empieza o termina así |
| `posición(texto)` | Dónde aparece, o `nulo` |
| `reemplazar(buscar, por)` | Con todas las apariciones cambiadas |
| `parte(desde, hasta = 0)` | Un trozo, sin incluir `hasta`. Con números negativos o 0 cuenta desde el final |
| `repetido(veces)` | El texto varias veces seguidas |
| `rellenar(ancho, con = " ")` | Alargado por el final hasta ese ancho |

```enie
mostrar("a-b-c".dividir("-"), "cabaña".parte(0, 2), "cabaña".parte(-3)) // → ["a", "b", "c"] ca aña
```

### Número

| Método | Qué da |
|---|---|
| `redondear(decimales = 0)` | Redondeado; la mitad va hacia fuera: 2,5 es 3 |
| `piso()`, `techo()` | El entero de debajo o el de encima |
| `absoluto()` | Sin signo |
| `es_entero()` | Si no tiene decimales |

### Decimal

| Método | Qué da |
|---|---|
| `redondear(decimales = 0)` | Redondeado, como en una factura |
| `fijo(decimales)` | Un texto con justo esos decimales: `"1.50"` |
| `absoluto()` | Sin signo |

### Lista

Cambian la lista:

| Método | Qué hace |
|---|---|
| `agregar(valor)` | Lo pone al final |
| `insertar(posición, valor)` | Lo pone en esa posición |
| `quitar(posición)` | Lo quita y lo devuelve |
| `vaciar()` | La deja sin nada |

No la cambian:

| Método | Qué da |
|---|---|
| `longitud()`, `está_vacía()` | Cuántos hay, y si no hay ninguno |
| `primero()`, `último()` | El primero o el último, o `nulo` |
| `contiene(valor)`, `posición(valor)` | Si está, y dónde (o `nulo`) |
| `parte(desde, hasta = 0)` | Un trozo, como en los textos |
| `unida(otra)`, `invertida()` | Las dos seguidas; al revés |
| `unir(separador = ", ")` | Un texto con todos |
| `sumar()` | La suma, si son `Número` o `Decimal` |
| `mapear(f)` | El resultado de `f` para cada uno |
| `filtrar(f)` | Los que cumplen `f` |
| `buscar(f)` | El primero que cumple `f`, o `nulo` |
| `alguno(f)`, `todos(f)` | Si alguno o todos cumplen `f` |
| `reducir(inicial, f)` | Los junta de uno en uno: `f(acumulado, valor)` |
| `ordenada(f)` | De menor a mayor según `f` |
| `emparejar(otra)` | Tuplas con uno de cada lista |
| `secuencia()` | Una secuencia con sus valores |

```enie
constante l = ["pera", "kiwi", "uva"]
mostrar(l.ordenada(x => x.longitud()).unir(" < ")) // → uva < pera < kiwi
mostrar([1, 2, 3].reducir(10, (total, x) => total + x)) // → 16
```

### Mapa

| Método | Qué da o hace |
|---|---|
| `longitud()` | Cuántas claves tiene |
| `tiene(clave)` | Si existe esa clave |
| `obtener(clave)` | Su valor, o `nulo` |
| `quitar(clave)` | La quita |
| `claves()`, `valores()` | Listas con las claves o los valores |
| `pares()` | Una lista de tuplas `(clave, valor)` |

### Secuencia

Dan otra secuencia, sin calcular nada todavía:

| Método | Qué da |
|---|---|
| `tomar(n)`, `saltar(n)` | Solo los `n` primeros, o todos menos esos |
| `tomar_mientras(f)` | Hasta el primero que no cumple `f` |
| `mapear(f)`, `filtrar(f)` | Como en las listas |
| `acumular(inicial, f)` | Cada paso de un `reducir` |
| `combinar(otra, f)` | `f` con uno de cada secuencia |
| `emparejar(otra)` | Tuplas con uno de cada secuencia |
| `unida(otra)` | Una detrás de otra |
| `repetida()` | Vuelta a empezar, para siempre |

La recorren:

| Método | Qué da |
|---|---|
| `a_lista()` | Una lista con todos. No puede ser infinita |
| `primero()`, `buscar(f)` | El primero, o el primero que cumple `f` |
| `reducir(inicial, f)` | Como en las listas |
| `lector()` | Una función que da el siguiente en cada llamada, y `nulo` al acabar |

## Bibliotecas

Sin usar ningún módulo están `mostrar(…)`, que escribe uno o varios valores, y `nuevo(Clase, …)`, para crear objetos de JavaScript.

### ñ/matemáticas

`PI`, `raíz(n)`, `seno(n)`, `coseno(n)`, `tangente(n)`, `logaritmo(n)`, `mínimo(a, b)`, `máximo(a, b)`, `azar(desde = 0, hasta = 1)` y `azar_entero(desde, hasta)`, que incluye los dos extremos. Tras `semilla(n)`, el azar es siempre el mismo. Los ángulos van en radianes.

### ñ/tiempo

| Función | Qué hace |
|---|---|
| `dormir(segundos)` | Espera |
| `ahora()` | Segundos desde 1970 |
| `reloj()` | Tupla con año, mes, día, hora, minuto y segundo |
| `hilo { … }` | Ejecuta el bloque a la vez que el resto |

### ñ/fechas

| Función | Qué da |
|---|---|
| `fecha(año, mes, día)`, `hoy()` | Una `Fecha` |
| `hora(hora, minuto, segundo = 0)` | Una `Hora` |
| `fecha(…).a_las(hora(…))`, `este_momento()` | Un `Momento`: fecha y hora |
| `minutos(n)`, `horas(n)` | Los segundos que son, para sumarlos |
| `es_bisiesto(año)`, `días_del_mes(año, mes)` | |

- **`Fecha`**: `año()`, `mes()`, `día()`, `día_semana()` (1 es lunes), `nombre_día()`, `nombre_mes()`, `más_meses(n)`, `más_años(n)`, `principio_de_mes()`, `fin_de_mes()`, `hasta(fecha)`, `escrita()`, `formato("DD/MM/AAAA")`. Sumar o restar un número son días, y restar dos fechas da los días entre ellas.
- **`Hora`**: `hora()`, `minuto()`, `segundo()`. Se suman segundos.
- **`Momento`**: `fecha()`, `hora()`. Se suman segundos, y restar dos da los segundos entre ellos.

Las tres se comparan, se ordenan y se leen de un texto: `Fecha.desde("2026-12-31")`, `Hora.desde("09:30")`, `Momento.desde("2026-12-31 09:30")`.

```enie
usar "ñ/fechas"

constante f = fecha(2026, 1, 31)
mostrar(f.más_meses(1), f + 1, fecha(2026, 12, 25) - f) // → 2026-02-28 2026-02-01 328
mostrar(f.escrita(), f.nombre_día()) // → 31 de enero de 2026 sábado
```

### ñ/datos

Bases de datos: SQLite, en un archivo, y PostgreSQL, MySQL o MariaDB, en un servidor. No funciona en el navegador.

| Función | Qué hace |
|---|---|
| `abrir(ruta)` | Abre o crea el archivo de SQLite. Con `":memoria:"` no se guarda. Para un servidor, `postgres://usuario:contraseña@servidor/base` o `mysql://…` |
| `bd.ejecutar("…")` | Cambia datos y devuelve cuántas filas |
| `bd.consultar("…")` | Devuelve las filas |
| `bd.transacción { … }` | O se guardan todos los cambios del bloque, o ninguno |
| `bd.cerrar()` | Un programa termina aunque no se cierre |
| `bd.motor` | `"sqlite"`, `"postgresql"` o `"mysql"` (también MariaDB), por si una consulta se escribe distinta en cada una |

```enie
usar "ñ/datos"

estructura Cliente { nombre: Texto, alta: Lógico }

constante bd = abrir(":memoria:")
bd.ejecutar("CREATE TABLE clientes (nombre TEXT, alta INTEGER)")
constante nombre = "O'Hara"
bd.ejecutar("INSERT INTO clientes VALUES ({nombre}, {verdadero})")
constante cs: Lista<Cliente> = bd.consultar("SELECT * FROM clientes WHERE nombre = {nombre}")
mostrar(cs) // → [Cliente(nombre: "O'Hara", alta: verdadero)]
```

La consulta se escribe siempre en el sitio, entre comillas. Los valores entre llaves viajan aparte, así que no se pueden confundir con SQL. En SQLite, un `Decimal` se guarda bien en una columna `TEXT`.

**En un servidor** se usa todo igual, con lo que cambia de una base de datos a otra:

- Cada una tiene su SQL. En PostgreSQL, un id que se pone solo es `GENERATED ALWAYS AS IDENTITY`; en MySQL, `AUTO_INCREMENT`, y no tiene `RETURNING`.
- Los `Decimal` van en columnas `DECIMAL`, los `Lógico` en `BOOLEAN`, las `Fecha` en `DATE`, y los `Momento` en `TIMESTAMP` (PostgreSQL) o `DATETIME` (MySQL).
- Mientras una consulta espera, el resto del programa sigue. Una transacción es de quien la empieza: a lo demás no le afecta hasta que termina.
- En MySQL, crear o cambiar una tabla dentro de una transacción la da por terminada.

La contraseña no conviene escribirla en el programa. Se puede leer de una variable del sistema:

```
usar "js" como js
constante bd = abrir(js.process.env.BASE_DE_DATOS)
```

### ñ/archivos

`leer(ruta)`, `escribir(ruta, contenido)` y `existe(ruta)`, para archivos de texto. No funciona en el navegador.

### ñ/pruebas

| Función | Qué hace |
|---|---|
| `prueba "nombre" { … }` | Define una prueba |
| `comprobar(condición, mensaje = "")` | Falla si no se cumple. Si es una comparación, enseña los dos valores |
| `comprobar_error(texto = "") { … }` | Falla si el bloque no da un error, o si el error no contiene ese texto |

```enie
usar "ñ/pruebas"

prueba "sumar" {
    comprobar(1 + 1 == 2)
    comprobar([1, 2].sumar() > 2, "la suma")    // el texto se añade al mensaje si falla
    comprobar_error("posición") { [1][5] }
}
```

`prueba` solo anota el bloque: lo ejecuta `enie probar`, o el editor.

### ñ/música

Está explicada en la [guía](GUIA.md#música). Estas son sus funciones:

| Función | Qué hace |
|---|---|
| `en_vivo "nombre" { … }` | Repite el bloque para siempre; al volver a ejecutar, se cambia sin parar |
| `con_midi(canal = 1, salida = nulo) { … }` | Lo que suene dentro se toca por MIDI en otro aparato o programa, y no aquí. Cada golpe va con su nota de batería |
| `durante(pulsos) { … }` | Ejecuta el bloque, pero a los tantos pulsos lo corta, con las notas que aún sonaran. Los golpes acaban de sonar. Si el bloque acaba antes, sigue sin esperar |
| `mezclar(nombre, volumen = 1, lado = 0)` | El volumen (de 0 a 2) y el lado (de -1 a 1) de todo lo que suena en un `en_vivo`. Se oye al momento, sin esperar a su vuelta. La primera vez, dilo antes del `en_vivo`: si va después, entra en la siguiente vuelta |
| `detener(nombre)` | Termina un `en_vivo` al acabar su vuelta |
| `callar()` | Para todos los `en_vivo` y calla en el momento |
| `al_oírse { … }` | Ejecuta el bloque cuando se oye el pulso actual. El programa va un poco por delante del sonido, y así lo que se ve va a la vez |
| `cargar_sonido(nombre, dirección)` | En una página, trae un sonido o un banco `.sf2` |
| `vuelta()`, `pulso()` | En qué vuelta y en qué pulso está |
| `tempo(pulsos_por_minuto)` | 120 si no se indica |
| `pulsos_por_compás(pulsos)` | 4 si no se indica. Los cambios y los bucles nuevos entran al empezar un compás, así que un vals necesita `pulsos_por_compás(3)` para no descolocarse |
| `esperar(pulsos)` | Avanza en el tiempo |
| `nota(tono, duración = 1, volumen = 0.7, sinte = "triángulo", …)` | El tono es una nota, una lista o `nulo`. `sinte` es un sintetizador o un [instrumento grabado](GUIA.md#instrumentos-grabados). Además: `ataque`, `caida`, `sosten`, `relajacion`, `corte`, `resonancia`, `lado`, `vibrato` y `barrido` |
| `tocar(muestra, volumen = 1, velocidad = 1, desde = 0, hasta = 1, pulsos = nulo, …)` | Toca una percusión o un sonido propio. Además: `lado`, `corte`, `resonancia`, `trozo` y `de`, `semitonos` (sin cambiar la duración) y `mantener_tono` (al cambiar la duración) |
| `pulsos_de(muestra)` | Lo que dura |
| `con_efecto(efecto, cantidad = 0.5, mezcla, pulsos = 0.75, …) { … }` | Aplica el efecto a lo que suena dentro. Cada uno tiene [sus ajustes](GUIA.md#efectos): `corte`, `resonancia`, `frecuencia`, `retardo`, `realimentacion`, `ancho` y `onda`. El bloque puede recibirlo: `{ filtro => … }` |
| `Sonando` | Lo que devuelven `nota` y `tocar`. `cambiar(tono, volumen, corte, resonancia, lado, velocidad, durante = 0)` lo modifica mientras suena; lo que no se indica no cambia |
| `EfectoActivo` | Lo que recibe el bloque de `con_efecto`. `cambiar(cantidad, mezcla, pulsos, corte, resonancia, durante = 0, …)` |
| `elegir(lista)` | Uno al azar |
| `uno_de_cada(veces)` | Cierto una de cada tantas veces, al azar |
| `semilla(n)` | Elige qué azar suena |
| `avisar(aviso, valor = nulo)` | Da un aviso a los demás bucles |
| `esperar_a(aviso)` | Espera al próximo aviso y devuelve su valor |
| `contador(nombre = "")` | 0, 1, 2… Una cuenta distinta en cada bucle |
| `repartir(golpes, pasos, girar = 0)` | Un ritmo: lista de `Lógico` con los golpes lo más separados posible |
| `acorde(raíz, tipo = "mayor", inversión = 0)` | `mayor`, `menor`, `disminuido`, `aumentado`, `quinta`, `sus2`, `sus4`, `mayor6`, `menor6`, `septima`, `mayor7`, `menor7`, `menor_mayor7`, `disminuido7`, `semidisminuido`, `novena`, `mayor9`, `menor9`, `anadida9` |
| `escala(raíz, tipo = "mayor", octavas = 1)` | `mayor`, `menor`, `pentatonica`, `pentatonica_menor`, `blues`, `dorica`, `frigia`, `lidia`, `mixolidia`, `locria`, `menor_armonica`, `menor_melodica`, `flamenca`, `hungara`, `japonesa`, `tonos_enteros`, `disminuida`, `cromatica` |
| `melodía(tonos, tiempos = [1], volumen = 0.7, sinte = "triángulo", largo = 1)` | Toca las notas una tras otra. Si hay menos tiempos, se repiten |
| `línea(desde, hasta, pasos)` | Pasos iguales: `línea(0, 1, 5)` es `[0, 0.25, 0.5, 0.75, 1]` |

Y añade estos métodos a las listas:

| Método | Qué da |
|---|---|
| `circular(posición)` | El de esa posición; al pasarse del final, vuelve a empezar |
| `turno(cuenta = "")` | El siguiente cada vez, en círculo |
| `girada(pasos = 1)` | `[2, 3, 1]` de `[1, 2, 3]` |
| `espejo()` | `[1, 2, 3, 2, 1]` de `[1, 2, 3]` |
| `estirada(veces)` | Cada valor repetido esas veces |
| `barajada()` | En otro orden, al azar |

### ñ/patrones

Incluye todo lo de `ñ/música`. Un `Patrón<T>` dice qué valores hay en cada momento de un ciclo. Transformarlo da otro patrón, y nada se calcula hasta que suena.

**Crearlos**

| Función | Qué da |
|---|---|
| `notas(x)`, `golpes(x)` | Un `Patrón<Sonido>` con notas o con muestras |
| `acordes(x)` | Con acordes: `"la3:menor do4 fa3:mayor7:1"`; el último número es la inversión |
| `grados(x, escala)` | Con los grados de una escala: 0 es su primera nota |
| `notación(texto)` | Lo que diga el texto, con la [notación breve](#la-notación-breve) |
| `pasos_de(lista)` | Los valores de la lista, repartidos en un ciclo |
| `puro(valor)` | Un valor por ciclo |
| `silencio()` | Nada |
| `a_patrón(x)` | Convierte un valor, un texto con la notación breve o una lista, que puede tener otras dentro. `nulo` es un hueco |
| `apilar(lista)` | Varios patrones a la vez |
| `seguidos(lista)` | Varios, uno detrás de otro, en un ciclo |
| `alternar(lista)` | Varios, uno en cada ciclo |
| `arreglo([(ciclos, patrón), …])` | Una canción por partes; al acabar, vuelve a empezar |
| `según_ciclo(f)` | El que diga `f` para cada número de ciclo |
| `señal(f)` | Un valor que cambia sin parar; `f` recibe el tiempo en ciclos |
| `onda_seno`, `onda_sierra`, `onda_triángulo`, `onda_azar`, `onda_suave` | Señales de 0 a 1; la suave también es al azar, pero sin saltos |

`notas`, `golpes`, `acordes`, `grados` y los ajustes de un sonido aceptan lo mismo que `a_patrón`.

#### La notación breve

| Se escribe | Qué significa |
|---|---|
| `a b c` | Pasos iguales, repartidos en el ciclo |
| `[a b]` | Comparten un hueco |
| `~` o `-` | Silencio |
| `a, b` | A la vez |
| `<a b c>` | Uno en cada ciclo |
| `a*2`, `a/2` | Más rápido, más lento |
| `a!3` | Repetido en tres pasos. `a!` son dos |
| `a@3`, `a _ _` | Ocupa tres pasos |
| `a?`, `a?0.2` | A veces no suena: la mitad, o dos de cada diez |
| `a(3,8)`, `a(3,8,2)` | Ritmo euclidiano: golpes, pasos y cuánto girarlo |

Las notas se escriben por su nombre, como `do4`, `fa4s` o `si3b`; sin número, la octava es la 4. `nota_de("fa4s")` da su número. Con llaves se puede meter cualquier valor: `"{Do4} mi4"`.

```enie
usar "ñ/patrones"

función ver(texto: Texto, ciclo: Número = 0) {
    mostrar(notación(texto).eventos(ciclo).mapear((cuándo, _, valor) => "{cuándo}:{valor}").unir(" "))
}
ver("a [b c]") // → 0:a 0.5:b 0.75:c
ver("a*2 <x y>", 1) // → 0:a 0.25:a 0.5:y
ver("a _ _ b") // → 0:a 0.75:b
ver("a(3,8)") // → 0:a 0.375:a 0.75:a
mostrar(notas("do4 fa4s").eventos().mapear((_, _2, s) => s.tono)) // → [60, 66]
```

**Transformarlos**

| Método | Qué hace |
|---|---|
| `rápido(veces)`, `lento(veces)` | Más rápido o más lento |
| `desplazado(ciclos)` | Más tarde, o antes si es negativo |
| `al_revés()`, `palíndromo()` | Cada ciclo al revés, o uno sí y otro no |
| `comprimido(principio, final)` | Todo el ciclo dentro de ese trozo, de 0 a 1 |
| `cada(ciclos, f)` | Aplica `f` en uno de cada tantos ciclos |
| `por_partes(partes, f)` | Divide el ciclo y aplica `f` a una parte distinta cada vez |
| `iterado(trozos)` | Cada ciclo empieza un trozo más adelante |
| `euclides(golpes, pasos, girar = 0)` | Con ese ritmo, como `repartir` |
| `con_ritmo(patrón)` | Con el ritmo de un `Patrón<Lógico>` |
| `enmascarado(patrón)` | Solo lo que empieza donde el otro es `verdadero` |
| `redoblado(veces)` | Cada evento, varias veces en su hueco |
| `junto_a(otro)` | Los dos a la vez |
| `desfasado(ciclos, f)` | Añade una copia más tarde, transformada por `f` |
| `aclarado(probabilidad = 0.5, variante = 0)` | Quita eventos al azar |
| `a_veces(f, probabilidad = 0.5, variante = 1)` | Aplica `f` a algunos eventos |
| `con(f)`, `filtrar(f)` | Cambia cada valor, o deja solo los que cumplen `f` |
| `combinar(otro, f)` | `f` con los valores de los dos y el ritmo del primero |
| `eventos(ciclo = 0)` | Lo que empieza en ese ciclo: tuplas con cuándo, cuánto dura y el valor |

El azar es siempre el mismo. Para otro, cambia `variante`.

Un `Patrón<Número>` tiene además `+`, `-` y `*`, con un número o con otro patrón, `en_rango(mínimo, máximo)`, para dar otros límites a una señal, y `segmentado(pasos)`, que la convierte en pasos.

```enie
usar "ñ/patrones"

constante p = pasos_de(["a", "b"])
mostrar(p.eventos()) // → [(0, 0.5, "a"), (0.5, 0.5, "b")]
mostrar(p.rápido(2).al_revés().eventos().mapear((_, _2, v) => v)) // → ["b", "a", "b", "a"]
mostrar((pasos_de([1, 2]) * 10 + onda_sierra).eventos()) // → [(0, 0.5, 10), (0.5, 0.5, 20.5)]
```

**Que suenen**

| Función o método de `Patrón<Sonido>` | Qué hace |
|---|---|
| `sonar(nombre, patrón, pulsos = 4)` | Lo repite en un `en_vivo`; un ciclo dura esos pulsos |
| `tocar(pulsos = 4)` | Toca un ciclo, dentro de un `en_vivo` |
| `sinte(x)`, `volumen(x)`, `velocidad(x)` | Como en `nota` y `tocar` |
| `corte(x)`, `resonancia(x)`, `lado(x)` | Igual |
| `ataque(x)`, `caída(x)`, `sostén(x)`, `relajación(x)`, `vibrato(x)` | Igual, solo para notas |
| `a_los_lados(f)` | El patrón por la izquierda y, por la derecha, una copia transformada |
| `largo(x)` | Qué parte de su hueco ocupa cada nota |
| `subir(x)` | Semitonos más agudo |
| `arpegiado(orden)` | Las notas de cada acorde, de una en una: `.arpegiado("0 2 1 2")` |
| `barrido(x)` | Octavas por encima del corte en que empieza el filtro |
| `trozos(muestra, cuántos, orden)` | La muestra cortada, en otro orden: `trozos("bateria_120", 8, "0 1 [2 2] 3")` |
| `troceado(cuántos)` | Cada muestra, en trozos seguidos |
| `encajado()` | Estira cada muestra para llenar su hueco, sin cambiar su tono |
| `efecto(nombre, x = 0.5, …)` | Le pone un efecto, con los mismos ajustes que `con_efecto` |

En todos, `x` puede ser un valor, una lista o un patrón: `.volumen([0.8, 0.4])`, `.volumen(onda_seno)`.

**Por dentro.** `Patrón` tiene un solo campo, `consultar`: una función que recibe un trozo de tiempo y devuelve una lista de `Evento`. Con ella se pueden escribir transformaciones nuevas en un `ampliar`; las de la biblioteca están en [patrones.ts](musica/biblioteca/patrones.ts).

### ñ/estudio

Incluye todo lo de `ñ/música`. Es una prueba de cómo podría ser Ñ Studio, y puede cambiar.

Una canción se monta con bloques. Cada bloque es una función normal, que suena desde un compás y durante unos cuantos; si dura menos, se repite, y si dura más, se corta. Los compases son de 4 pulsos si no se dice otra cosa, y el primero es el 1.

```
canción([
    pista("Ritmo", [bloque(batería, compás: 1, dura: 8)]),
    pista("Melodía", [bloque(estribillo, compás: 5, dura: 4)]),
])
```

| Función | Qué hace |
|---|---|
| `canción(pistas, pulsos = 4)` | Toca las pistas a la vez, y al final vuelve a empezar. `pulsos` son los que tiene cada compás: 3 para un vals. Los cambios entran al repetirse cada bloque |
| `pista(nombre, bloques, volumen = 1, lado = 0, eco = 0, reverberación = 0, callada = falso, midi = 0, salida = "")` | Una `Pista`. Suena un bloque cada vez. El volumen va de 0 a 2; el lado, de -1 (izquierda) a 1 (derecha); el eco y la reverberación, de 0 a 1. Con `midi`, un canal de 1 a 16, suena en otro programa o aparato, por la `salida` que se diga o por la primera |
| `rejilla(filas, paso = 0.25)` | Un ritmo dibujado: `rejilla({ bombo: "x...x...", caja: "..x...xo" })`. En cada paso, `x` es un golpe, `o` uno suave, y un punto, nada |
| `notas(lista, dura = 4, sinte = "triángulo", volumen = 0.7)` | Una melodía dibujada. De cada nota, su altura, en qué pulso empieza, cuántos dura y, si se quiere, su fuerza, donde 1 es lo normal: `notas([(Do4, 0, 1), (Mi4, 1, 2, 0.5)])`. El primer pulso es el 0, y `dura` es lo que ocupa todo |
| `bloque(suena, compás = 1, dura = 4)` | Un `Bloque`, con la función que `suena`, el `compás` en que empieza y los que `dura` |

### ñ/midi

Incluye todo lo de `ñ/patrones`. Está explicada en la [guía](GUIA.md#midi). Los canales van de 1 a 16.

| Función | Qué hace |
|---|---|
| `midi(tono, duración = 1, volumen = 0.7, canal = 1, salida = nulo)` | Manda una nota o una lista de notas |
| `patrón.por_midi(canal = 1, salida = nulo)` | El patrón entero suena en el otro aparato |
| `nota_de_golpe(muestra)` | Qué nota MIDI es cada percusión: `"bombo"` es 36 |
| `mandar_control(control, valor, canal = 1, salida = nulo)` | Mueve un mando; el valor va de 0 a 1 |
| `control(control, si_falta = 0)` | Dónde está un mando de tu teclado, de 0 a 1 |
| `teclado(entrada = nulo, canal = nulo) { tono, fuerza => … }` | Se ejecuta con cada tecla. Las notas sin duración acaban al soltarla |
| `salidas_midi()`, `entradas_midi()` | Los nombres de lo que hay conectado |
| `mandar_reloj(salida = nulo)` | Marca el tempo a otro programa |
| `seguir_reloj(entrada = nulo)` | El tempo lo marca otro, y `tempo` no cuenta |
| `mandar_midi(datos, salida = nulo)` | Un mensaje cualquiera: `mandar_midi([192, 5])` cambia de instrumento |

### ñ/osc

Incluye todo lo de `ñ/patrones`. No está en la web. Se explica en la [guía](GUIA.md#osc).

| Función | Qué hace |
|---|---|
| `osc(ruta, valores = [], puerto = 57120, equipo = "127.0.0.1")` | Manda un mensaje: números, textos, lógicos y nulos |
| `escuchar_osc(puerto, red = falso) { ruta, valores => … }` | Se ejecuta con cada mensaje que llega. Con `red`, también de otros equipos |
| `patrón.por_osc(ruta, puerto = 57120, equipo = "127.0.0.1")` | Cada nota o golpe es un mensaje con qué suena, su volumen y sus pulsos |

### ñ/web

Páginas escritas en Ñ. Se abren con `enie web programa.enie`, y con `enie app` se hace una [app de escritorio](GUIA.md#apps-de-escritorio); se explica en la [guía](GUIA.md#páginas). Junto a ella se pueden usar `ñ/música`, `ñ/patrones`, `ñ/midi`, `ñ/red`, `ñ/matemáticas`, `ñ/tiempo`, `ñ/fechas`, tus archivos y JavaScript.

| Función | Qué hace |
|---|---|
| `página(título) { … }` | Lo que se ve. El bloque se repite cuando algo cambia, así que no puede esperar |
| `título(contenido, nivel = 1)`, `párrafo(contenido)`, `texto(contenido)` | Textos; `texto` va dentro de una línea |
| `botón(contenido) { … }` | Al pulsarlo se ejecuta el bloque, que sí puede esperar |
| `enlace(contenido, dirección)`, `imagen(dirección, descripción)` | |
| `grupo { … }`, `fila { … }`, `columna { … }` | Agrupan lo que tienen dentro |
| `campo(nombre, valor) { x => … }` | Para escribir. Enseña siempre `valor`, y el bloque recibe lo escrito |
| `campo_de_número(nombre, valor) { x => … }`, `campo_largo(nombre, valor) { x => … }` | Con números, `nulo` si está vacío; con varias líneas |
| `casilla(nombre, marcada) { x => … }` | Sí o no |
| `opciones(nombre, lista, elegida) { x => … }` | Elegir uno de una lista de cualquier tipo |
| `deslizador(nombre, valor, desde = 0, hasta = 100, paso = 1) { x => … }` | Un número entre dos |
| `elemento(etiqueta, contenido = nulo)`, `elemento(etiqueta) { … }` | Cualquier etiqueta de HTML, y los dibujos de `svg` |
| `lienzo { p => … }` | Un dibujo que se mueve: el bloque se repite en cada imagen, con un `Pincel` |
| `hoja_de_estilo(dirección)` | Un archivo de CSS de la carpeta `publico`. Si se usa, la página no lleva los estilos de fábrica |
| `atajo("ctrl+intro") { … }` | Qué hacer al pulsar unas teclas a la vez, con `ctrl`, `alt` y `mayús` |
| `cambiar_título(título)` | Lo que se lee en la pestaña |
| `volver_al_campo()` | Devuelve el cursor al último campo en que se escribió |
| `estilos(selector, propiedades, pantalla = "")` | CSS: `estilos(".aviso", { color: "red", font_weight: 600 })`. Con `pantalla`, solo si se cumple: `"(max-width: 600px)"`, o `"print"` para el papel |
| `ruta()` | Lo que va tras `#` en la dirección, para tener varias pantallas |
| `cambiar_ruta(ruta)` | Va a otra, como si se pulsara un enlace |
| `al_cambiar_ruta { ruta => … }` | Se ejecuta al momento y cada vez que cambia, para preparar lo que enseña cada pantalla. Sí puede esperar |
| `copiar(contenido)` | Copia un texto al portapapeles |
| `compartir(título, dirección)` | Abre el menú de compartir del móvil o, en un ordenador, copia la dirección; entonces da `verdadero` |
| `confirmar(pregunta)` | Pregunta, y da `verdadero` si se acepta |
| `imprimir()` | Abre la ventana de imprimir, donde también se puede guardar en PDF. El archivo se llama como la pestaña |
| `guardar(nombre, valor)`, `guardado(nombre)` | Recuerda algo en ese navegador; si no está, `nulo` |
| `pedir_archivos(tipos = "")` | Deja elegir archivos y espera: `pedir_archivos(".txt,image/*")`. Si se cancela, la lista está vacía |
| `al_soltar { archivos => … }`, `soltando()` | Qué hacer con los archivos que se sueltan en la página, y si hay alguno encima |
| `descargar(nombre, contenido)` | Guarda un archivo de texto en el equipo |

Un `Archivo` tiene `nombre`, `tamaño` en bytes y `texto()`, que espera a leerlo.

Todo lo que se pone en la página es un `Elemento`, con estos métodos, que se encadenan:

| Método | Qué hace |
|---|---|
| `clase(nombre, cuando = verdadero)`, `estilo(propiedad, valor)` | Su aspecto |
| `desactivado(cuando = verdadero)`, `ayuda(texto)`, `atributo(nombre, valor = verdadero)` | |
| `al_intro { … }` | Al pulsar Intro en un campo |
| `al(suceso) { s => … }` | Cualquier suceso del navegador. El `Suceso` tiene `tecla`, `x`, `y`, `valor` y `evitar()`, para que el navegador no haga lo suyo |
| `enfocado(cuando = verdadero)` | Cuando pasa a ser cierto, recibe el foco |
| `al_pulsar_fuera { … }` | Al pulsar en cualquier otro sitio, para cerrar un menú |
| `clave(valor)` | En una lista que cambia de orden, dice cuál es cuál |
| `al_final()` | Si tiene barra de desplazamiento, al añadir algo se ve lo último |

El `Pincel` tiene `ancho` y `alto`, y estos métodos:

| Método | Qué hace |
|---|---|
| `color(valor)`, `opacidad(valor)`, `brillo(cuánto)` | Cómo será lo que se dibuje después |
| `rectángulo(x, y, ancho, alto, redondeo = 0)`, `círculo(x, y, radio)` | |
| `línea(puntos, grosor = 1)` | Une los puntos: `p.línea([(0, 0), (10, 5)])` |
| `escribir(contenido, x, y, tamaño = 14)` | |

### ñ/enie

Escribe y ejecuta programas de Ñ desde una página: con ella está hecha la [interfaz de Ñ en vivo](estudio/paginas/editor/principal.enie). Solo funciona con `ñ/web`.

| Función | Qué hace |
|---|---|
| `campo_de_código(nombre, valor, líneas_mal = [], documento = 0) { x => … }` | Un editor con colores, que ilumina lo que suena y marca esas líneas. Al cambiar `documento`, empieza otro texto, deshacer no vuelve al anterior y el cursor va allí |
| `ir_a(línea, columna = 1)` | Pone allí el cursor |
| `teclear(antes, después = "")` | Escribe donde está el cursor, que se queda entre los dos textos; si hay algo seleccionado, lo rodea. `teclear("(", ")")` |
| `mover_cursor(letras)`, `deshacer()` | Lo que en un móvil no tiene tecla |
| `teclado_a_la_vista()` | Si se está escribiendo con el teclado de la pantalla |
| `ejecutar(código, al_mostrar, al_fallar, con_javascript = verdadero)` | Ejecuta un programa. Si ya sonaba otro, lo cambia sin parar la música. Con `con_javascript: falso`, uno que use `"js"` falla en lugar de ejecutarse: es lo que conviene si puede ser de otra persona |
| `detener_programa()` | |
| `dar_formato(código, al_fallar)` | El código ordenado |
| `pistas_de(código)` | Las pistas de la canción de un programa hecha con [`ñ/estudio`](#ñestudio), como lista de `PistaPuesta`. `nulo` si está escrita de una forma que no se puede mover |
| `poner_bloque(código, pista, función_, compás, dura = 4)`, `mover_bloque(código, pista, bloque, a_pista, compás, dura)`, `quitar_bloque(código, pista, bloque)`, `poner_pista(código, nombre)`, `cambiar_pista(código, pista, nueva)`, `quitar_pista(código, pista)` | El programa con ese cambio en su canción. Las pistas y los bloques se cuentan desde 0 |
| `llevar_canción(código, nombre, formato)` | Descarga la canción para abrirla en otro programa, como `"mid"` o como `"dawproject"`. Devuelve los golpes que no tienen nota en una batería MIDI |
| `aparatos_midi()` | Los programas y aparatos a los que se puede mandar una pista. La primera vez, el navegador pide permiso |
| `solo_pista(código, pista)`, `mezclar_pista(nombre, volumen, lado)` | El programa con las demás pistas calladas; y cambiar al momento una que suena, sin tocar el programa |
| `funciones_de(código)`, `meter_función(código, función_)`, `solo_función(código, nombre)` | Las funciones que pueden ser un bloque, como lista de `FunciónEscrita`; el programa con una más; y el programa tocando solo una |
| `bloque_visual(código, nombre)`, `cambiar_bloque(código, nombre, nuevo)`, `bloque_nuevo(clase, pulsos = 4)` | Cómo se dibuja una función hecha con `rejilla` o con `notas`, o `nulo` si hace algo más; el programa con otro dibujo; y el código de una para empezar, `"ritmo"` o `"melodía"` |
| `fila_de_ritmo(muestra, pasos)`, `nota_puesta(tono, pulso, dura, fuerza = 1)` | Para añadirlas a un `BloqueVisual` |
| `compás_de(código)`, `cambiar_compás(código, pulsos)` | Cuántos pulsos tiene cada compás de la canción; y el programa con otros |
| `llamar_función(código, nombre, nuevo)` | El programa con otro nombre para esa función, o `nulo` si no vale o ya se usa |
| `nombre_de_nota(tono)`, `percusiones()`, `instrumentos()` | `"Do4"` para 60, y lo que trae Ñ para tocar |
| `canción_de_audio(archivo, al_avanzar, separar = falso)` | Escucha un archivo de audio y lo convierte en una `CanciónOída`: tempo, batería, bajo, melodía y acordes, en bloques. Es aproximado. `al_avanzar` recibe por dónde va, de 0 a 1 |
| `separador()`, `descargar_separador(al_avanzar)` | En la app, si está `"listo"` o `"falta"` lo que separa los instrumentos antes de convertir; en un navegador, `nulo`. Y descargarlo |
| `canción_del_micrófono(al_avanzar, separar = falso)`, `dejar_de_oír(convertir = verdadero)`, `oyendo()` | Lo mismo con lo que se oye. Espera hasta que se llama a `dejar_de_oír`; con `falso` se olvida, y el resultado es `nulo`. `oyendo` da los segundos que lleva |
| `carpeta_de_música()`, `abrir_carpeta_de_música()` | Dónde guarda Ñ Studio sus archivos en la app, o `nulo` en un navegador; y enseñarla |
| `leer_música(estante)`, `guardar_música(estante, nombre, código)`, `renombrar_música(estante, nombre, nuevo)`, `borrar_música(estante, nombre)` | Lo que hay en ella, como lista de `MúsicaGuardada`. El estante es `"canciones"` o `"bloques"` |
| `al_cambiar_música(falla) { … }` | Cuando otro programa cambia algo en esa carpeta. `falla` recibe un texto si algo no se puede guardar |
| `ejemplos()`, `ejemplo(nombre)` | Los programas de ejemplo |
| `enlace_de(código, página = "")` | Un enlace que lleva el programa dentro, sin pasar por ningún servidor. `página` dice dónde está el editor, contando desde esta |
| `programa_de_enlace(ruta)` | El programa que lleva, dada su `ruta()`, o `nulo` |
| `usa_javascript(código)` | Si usa `"js"`: con él, un programa de otra persona podría hacer cualquier cosa en la página |
| `lecciones()` | El tutorial, como lista de `Lección` |
| `añadir_sonidos(archivos, al_mostrar, al_fallar)` | Añade archivos de audio o bancos `.sf2`, y los recuerda |
| `sonidos_propios()`, `quitar_sonido(sonido)`, `oír_sonido(sonido, instrumento = nulo)` | Los añadidos, como lista de `SonidoPropio` |
| `grabar()`, `terminar_grabación()` | `grabar` espera hasta que se termina, guarda un WAV y devuelve su nombre |
| `grabando()` | Los segundos que lleva, o `nulo` |
| `bucles()`, `pulso_que_suena()`, `compás_que_suena()` | Los `en_vivo` que suenan, el pulso que se oye y cuántos pulsos tiene su compás |
| `sonados()`, `onda(puntos = 256)` | Lo que ha sonado hace poco, como lista de `Sonado`, y la onda de los altavoces |
| `segundo()`, `pulso_en(segundo)`, `segundo_de(pulso)` | El reloj de lo que se oye |

Un `Fallo` tiene `mensaje`, `línea`, `columna` y `pista`. Un `Sonado`, `cuando`, `duración`, `volumen`, `tono`, `muestra` y `bucle`. Un `SonidoPropio`, `nombre`, `es_banco` e `instrumentos`. Una `PistaPuesta`, `nombre`, `bloques`, `volumen`, `lado`, `eco`, `reverberación`, `callada`, `midi` y `salida`; un `BloquePuesto`, `nombre`, `compás` y `dura`; una `FunciónEscrita` y una `MúsicaGuardada`, `nombre` y `código`; una `CanciónOída`, `nombre`, `código`, `tempo`, `pulsos`, `compases`, `bloques` y `sin_melodía`. Un `BloqueVisual`, `clase`, `filas`, `paso`, `notas`, `dura`, `sinte` y `volumen`; una `FilaDeRitmo`, `muestra` y `pasos`; una `NotaPuesta`, `tono`, `pulso`, `dura` y `fuerza`. Una `Lección`, `título`, `explicación`, `código`, `reto` y `solución`.

### ñ/red

| Función | Qué hace |
|---|---|
| `pedir(dirección, método = "GET", datos = nulo, cabeceras = nulo)` | Pide algo a un servidor y espera su respuesta. El JSON llega como listas, mapas y números, que se adaptan al tipo que se ponga; lo demás, como texto. Si el servidor contesta con un error, falla con su motivo |

Funciona en las páginas, en la terminal y en el editor.

### ñ/servidor

No está en las páginas ni en el editor. Se explica en la [guía](GUIA.md#servidores).

| Función | Qué hace |
|---|---|
| `atender("GET /ruta/:nombre") { p => … }` | Qué hacer con una petición `GET`, `POST`, `PUT`, `PATCH` o `DELETE`. Se contesta lo que devuelva el bloque: un texto tal cual, lo demás en JSON |
| `antes_de_atender { p => … }` | Se ejecuta antes de cualquier petición, exista la ruta o no. Si devuelve una respuesta, es la que se da; con `nulo`, se sigue |
| `responder(contenido, estado = 200, tipo = nulo, cabeceras = nulo)` | Una `Respuesta` a medida |
| `rechazar(estado, motivo)` | Contesta con un error: `devolver rechazar(404, "No existe")` |
| `redirigir(dirección)` | Manda a otra dirección |
| `servir_página(ruta, programa)` | Una página hecha con `ñ/web`. Solo puede ejecutar su propio programa: no carga código de otros sitios. En un programa compilado o en una app, la página va ya hecha dentro |
| `servir_carpeta(ruta, carpeta)` | Los archivos de una carpeta, menos los que empiezan por un punto y los enlaces que lleven fuera de ella |
| `escuchar(puerto = 8080, red = falso)` | Empieza a atender. Con `red`, también a otros equipos |

La `Petición` tiene `método`, `ruta`, `consulta` (lo que va tras `?`), `cabeceras`, `cuerpo` y `equipo` (desde dónde llega), y estos métodos: `parte(nombre)`, el trozo de la ruta que se llama así, y `datos()`, lo que se ha mandado en JSON. Las rutas de los archivos se cuentan desde la carpeta del programa.

### ñ/usuarios

Quién puede usar un servidor, con su contraseña. Se explica en la [guía](GUIA.md#usuarios).

| Función | Qué hace |
|---|---|
| `abrir_cuentas(bd, días = 30)` | Las `Cuentas` guardadas en esa base de datos. `días` es lo que dura una sesión |
| `cuentas.quién(petición)` | El `Usuario` que la hace, o `nulo` si no ha entrado |
| `cuentas.entrar(petición)` | Contesta a una petición con `nombre` y `contraseña`: si son correctos, quien la hace queda dentro. A los cinco fallos seguidos hay que esperar un cuarto de hora |
| `cuentas.salir(petición)` | Contesta cerrando su sesión |
| `cuentas.abrir_sesión(petición, usuario)` | Contesta dejándole dentro sin preguntar, por ejemplo tras crear su cuenta |
| `cuentas.crear(nombre, contraseña, administrador = falso)` | Añade a alguien |
| `cuentas.crear_primera(nombre, contraseña)` | Añade a quien administra, solo si aún no hay nadie |
| `cuentas.cambiar_contraseña(id, nueva)` | Y cierra las sesiones que tuviera abiertas |
| `cuentas.es_su_contraseña(id, contraseña)` | Para volver a preguntarla antes de algo importante |
| `cuentas.borrar(id)` | Siempre tiene que quedar alguien que administre |
| `cuentas.todas()`, `cuentas.hay_alguna()` | |
| `cuentas.buscar(nombre)` | Quien se llama así, o `nulo` |

Un `Usuario` tiene `id`, `nombre` y `administrador`. Las contraseñas tienen al menos 10 letras y se guardan cifradas con scrypt: ni el programa puede leerlas.

## Palabras del lenguaje

No pueden ser nombres de variables ni de funciones:

`ampliar` `capturar` `constante` `continuar` `devolver` `en` `enumeración` `estructura` `este` `exportar` `falso` `finalmente` `función` `intentar` `interfaz` `lanzar` `mientras` `no` `nulo` `para` `producir` `repetir` `romper` `según` `si` `sino` `usar` `variable` `verdadero`

Estas solo son especiales en su sitio, y fuera de él valen como nombres: `como`, `de`, `desde`, `entonces`, `o`, `operador`, `veces`, `y`.
