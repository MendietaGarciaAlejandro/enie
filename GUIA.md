# Guía de Ñ

Cómo se usa todo lo que hay. Si aún no sabes qué es Ñ, empieza por el [README](README.md).

```
usar "ñ/música"

en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    esperar(1)
}
```

**¿Es tu primera vez?** Abre Ñ en vivo y pulsa «Aprender»: son 17 lecciones cortas, con música, que empiezan por tocar una nota y acaban en una canción. No hace falta haber programado antes.

**Al escribir**, el editor sugiere lo que vale en cada sitio, también dentro de los textos: los instrumentos en `sinte: "…"`, los efectos, las escalas y tus propios sonidos.

| Tecla | Qué hace |
|---|---|
| Flechas, y tabulador o Intro | Elegir una sugerencia y ponerla |
| Ctrl + espacio | Pedir sugerencias |
| F1, o dejar el ratón encima | Qué es y qué hace lo que hay ahí |
| Escape | Quitarlas |

De tus funciones cuenta lo que diga el comentario que tengan justo encima.

Todo el lenguaje está en la [referencia](REFERENCIA.md). Lo hecho y lo que viene, en la [hoja de ruta](HOJA_DE_RUTA.md).

## Empezar

Necesitas Node 24 o posterior.

```
npm install
npm run web                                   editor musical en http://localhost:4321
node enie.ts ejemplos/hola.enie               ejecutar un programa
node enie.ts revisar ejemplos/hola.enie       buscar errores sin ejecutar
node enie.ts probar ejemplos                  pasar las pruebas que haya en una carpeta
node enie.ts formatear ejemplos               ordenar el código; con --comprobar no cambia nada
node enie.ts compilar ejemplos/hola.enie      crear un .mjs que funciona con Node, sin Ñ
node enie.ts app ejemplos/tareas.enie         hacer una app de escritorio con una página o un servidor
node enie.ts contraseña gestion.db            poner otra contraseña a quien la haya olvidado
node enie.ts web ejemplos/tareas.enie         ver una página hecha en Ñ; con una carpeta detrás, crearla para publicarla
npm run escritorio                            app de escritorio
npm run escritorio:instalador                 la app para este sistema, en instaladores/
npm run vscode                                extensión de VS Code, en instaladores/
npm run web:construir                         la web, con la portada, el editor y Ñ Studio, en sitio/
npm run pruebas                               lenguaje, música y ejemplos
npm run pruebas:escritorio                    maneja la app y páginas de verdad, y mide cada sonido: abre ventanas unos segundos
npm run pruebas:vscode                        prueba la extensión en el VS Code instalado
```

En la terminal, la música se escribe en lugar de sonar.

## App de escritorio

Es el mismo editor, con archivos `.enie` y todos los módulos. Las rutas de un programa se cuentan desde su carpeta. Si se cierra de golpe, recupera lo que no habías guardado.

En Windows se crean tres formatos:

| Archivo | Para qué | Dónde guarda sus datos |
|---|---|---|
| `enie-…-instalador.exe` | instalarla y abrir los `.enie` con doble clic | en la carpeta del usuario |
| `enie-…-portable.zip` | descomprimirla y llevarla en un USB | en `datos`, junto al programa |
| `enie-…-unico.exe` | un solo archivo, como un AppImage; tarda más en abrirse | en la carpeta del usuario |

En Mac se crea un `.dmg` y en Linux un `.AppImage`. Cada formato se crea en su propio sistema. No están firmados, así que Windows y Mac avisan al abrirlos.

Un programa de Ñ tiene en la app los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## Ñ Studio

Está en pruebas, y puede cambiar. Sirve para montar canciones con bloques: los ritmos se marcan en una rejilla, las melodías se dibujan sobre un teclado, y todo se coloca en una línea de tiempo. Debajo está el programa, que cambia a la vez.

- **En la app:** menú Ver → Ñ Studio. Cada canción y cada bloque es un archivo `.enie` de la carpeta `Ñ Studio`, que está en tu carpeta personal; en la versión portable, en `datos`. Se puede tener la misma canción abierta en otro editor: al guardarla allí, cambia aquí.
- **En la web:** <https://mendietagarciaalejandro.github.io/enie/estudio/>. Las canciones se quedan en el navegador. Si borras sus datos se pierden, así que descarga las que te importen.

### De un audio a una canción

Con «Desde un audio» eliges una grabación, la sueltas en la ventana o dejas que Ñ la oiga por el micrófono, y sale una canción con su tempo, su batería, su bajo, su melodía y sus acordes. Los compases que se repiten son el mismo bloque, así que se puede cambiar y mover como cualquier otra.

Es una aproximación. Lo que mejor saca es el tempo, los acordes y la batería. El bajo falla más. Una melodía clara sale bien, pero **una voz dentro de una mezcla cargada no se distingue**: entonces no se la inventa, te lo dice y la pones tú. Va mejor con un ritmo constante, y si la grabación es estéreo aprovecha que los acordes suelen ir a los lados. No entiende letras, no reconoce qué canción es, y solo mira los primeros 6 minutos. El audio no sale del equipo.

**En la app se pueden separar antes los instrumentos**, y entonces el bajo y los acordes salen mucho mejor. Se hace con [Demucs](https://github.com/facebookresearch/demucs), un modelo de Meta que se descarga una sola vez desde el mismo panel (166 MB). La canción se separa en tu equipo, y tarda más o menos lo que dura. Ñ no incluye ese modelo porque su licencia no está clara: el autor lo publica como MIT, pero antes había dicho que era [solo para fines científicos](https://github.com/facebookresearch/demucs/issues/327). Si lo vas a usar para algo comercial, infórmate antes.

### Seguir una canción en otro programa

En el menú de la canción, **DAWproject** descarga un archivo que abren Studio Pro, Bitwig y Cubase, con cada pista, sus bloques, su volumen, su lado y el tempo. **MIDI** descarga uno que abre casi cualquier programa de música, sin los bloques. En los dos van las notas, también las de los bloques escritos a mano, pero no el sonido ni los efectos: los instrumentos los eliges allí. Los golpes usan las notas de siempre en una batería, como el 36 para el bombo.

También se puede mandar una pista mientras suena. Con «Mandar a otro programa…», en los mandos de la pista, se elige dónde se oye y por qué canal, y deja de sonar en Ñ. En el código es `pista("Bajo", [ … ], midi: 2, salida: "loopMIDI")`. Si el otro programa está en el mismo equipo hace falta un cable virtual, como loopMIDI en Windows o el IAC de Mac.

Una canción de Ñ Studio no puede usar archivos, bases de datos, JavaScript ni nada del equipo, tampoco en la app. Así se puede abrir la de otra persona sin miedo.

## VS Code

La extensión está en [Releases](https://github.com/MendietaGarciaAlejandro/enie/releases/latest): descarga `enie-vscode.vsix` y, en VS Code, usa «Instalar desde VSIX…» en el menú de las extensiones. Solo hace falta una vez: después se actualiza sola, y solo a versiones con la firma de Ñ. Para crearla desde el código:

```
npm run vscode
code --install-extension instaladores/enie-vscode.vsix
```

Da colores, errores mientras escribes, sugerencias, ayuda al pasar el ratón, ir a la definición, formato y botones para ejecutar y pasar las pruebas. Usa el mismo compilador que la orden `enie`, así que dice siempre lo mismo.

También toca música: `Ctrl + Intro` toca el programa, o cambia lo que suena sin pararlo, y `Ctrl + .` lo para. Mientras, se ilumina en el código lo que se oye. La primera vez en cada ventana hay que pulsar un botón en el panel «Ñ en vivo», porque VS Code no deja sonar a una extensión sin permiso. Si el programa usa JavaScript, antes pregunta si te fías de quien lo ha escrito.

Los bloques son los mismos que en la app de Ñ Studio. Con el botón derecho, «Guardar como bloque» guarda la función donde está el cursor, y «Poner un bloque guardado…» la añade a otro programa.

## El lenguaje

```
// Variables y constantes. El tipo se deduce, o se escribe.
variable contador = 0
constante nombre: Texto = "Ñ"
contador += 1

// Funciones, con valores por defecto y argumentos con nombre.
función saludar(nombre: Texto, veces: Número = 1): Texto {
    devolver "¡Hola, {nombre}! ".repetido(veces)
}
mostrar(saludar("Ana", veces: 2))
constante doble = x => x * 2

// Condiciones y bucles. Los operadores lógicos son y, o, no.
si contador > 0 y no (nombre == "") { mostrar("sí") }
sino si contador == 0 { mostrar("cero") }
sino { mostrar("no") }
constante signo = si contador < 0 entonces "-" sino "+"

para i en 1..3 { mostrar(i) }              // 1, 2, 3 (con ..< se excluye el final)
para i, x en ["a", "b"] { mostrar(i, x) }  // posición y valor
repetir 2 veces { mostrar("otra") }
mientras contador < 5 { contador += 1 }    // romper, continuar

// Listas (desde 0) y mapas.
constante notas = [7, 9, 5]
mostrar(notas[0], notas.filtrar(n => n > 6).mapear(n => n + 1).sumar())
constante edades: Mapa<Número> = { Ana: 31 }
mostrar(edades["Ana"], edades.obtener("Luis") ?? 0)

// Estructuras.
estructura Factura {
    cliente: Texto
    base: Decimal
    pagada: Lógico = falso

    función total(): Decimal { devolver (este.base * 1.21).redondear(2) }
}
mostrar(Factura("Ana", 19.99).total())

// Interfaces: lo que prometen tener varias estructuras. Un método con cuerpo se hereda.
interfaz Figura {
    función área(): Número
    función describir(): Texto { devolver "Ocupa {este.área()}" }
}
estructura Cuadrado: Figura {
    lado: Número
    función área() { devolver este.lado ** 2 }
}
constante figura: Figura = Cuadrado(3)
mostrar(figura.describir())

// Enumeraciones: un valor que solo puede ser uno de varios casos, con datos o sin ellos.
enumeración Pago {
    Efectivo
    Tarjeta(número: Texto)
}
constante pago = Pago.Tarjeta("1234")

// Genéricos: la misma definición para cualquier tipo. También en funciones e interfaces.
estructura Caja<T> {
    valor: T
    función cambiar<U>(f: (T) => U): Caja<U> { devolver Caja(f(este.valor)) }
}
constante caja = Caja(20)                       // Caja<Numero>
mostrar(caja.cambiar(n => "{n} €").valor)

// Ampliar: añadir métodos a tipos que ya existen, también a los del lenguaje.
ampliar Lista<Número> {
    función media(): Número { devolver este.sumar() / este.longitud() }
}
ampliar<T> Lista<T> {
    función espejo(): Lista<T> { devolver este + este.invertida() }
}
mostrar([1, 2].espejo().media())

// Operadores propios: +, -, *, /, % y **, en una estructura o con «ampliar».
estructura Vector {
    x: Número
    y: Número
    operador +(otro: Vector) { devolver Vector(este.x + otro.x, este.y + otro.y) }
    operador *(n: Número) { devolver Vector(este.x * n, este.y * n) }
    operador -() { devolver este * -1 }
}
ampliar Número {
    operador *(v: Vector) { devolver v * este }    // para poder escribir 2 * v
}
mostrar(-(Vector(1, 2) + 2 * Vector(3, 4)))

// Secuencias: se calculan al recorrerlas, así que pueden ser infinitas.
función pares(): Secuencia<Número> {
    variable n = 0
    mientras verdadero {
        producir n
        n += 2
    }
}
para n en pares().filtrar(n => n % 3 == 0).tomar(3) { mostrar(n) }    // 0, 6, 12

// Tuplas: valores que van juntos, sin crear una estructura.
constante paso: (Texto, Número) = ("Do", 0.5)
mostrar(paso[0])

// Separar un valor en varias variables: tuplas, listas y estructuras.
constante (tono, duración) = paso
constante [primera, ...demás] = [1, 2, 3]
constante { x, y: altura } = Vector(4, 5)
para (clave, valor) en edades.pares() { mostrar(clave, valor) }
variable a = 1
variable b = 2
(a, b) = (b, a)
mostrar(tono, duración, primera, demás, x, altura, a, b)

// Una estructura puede decir cómo se ordena, cómo se escribe y cómo se lee de un texto.
// Así funciona con <, >, ordenada(), mostrar(), JSON y bases de datos.
estructura Versión {
    mayor: Número
    menor: Número
    operador <(otra: Versión) { devolver este.mayor < otra.mayor o (este.mayor == otra.mayor y este.menor < otra.menor) }
    función a_texto() { devolver "{este.mayor}.{este.menor}" }
    desde(texto: Texto) {
        constante [a, b] = texto.dividir(".")
        devolver Versión(Número(a), Número(b))
    }
}
mostrar(Versión.desde("1.10") > Versión(1, 9))

// Según: elige por el caso, y el compilador avisa si falta alguno.
mostrar(según pago {
    Efectivo => "en efectivo"
    Tarjeta(número) => "con la tarjeta {número}"
})
// También con números, textos y rangos. Cada caso puede llevar una condición.
según contador {
    0 => mostrar("cero")
    1..9 si contador % 2 == 0 => mostrar("par de una cifra")
    1..9 => mostrar("impar de una cifra")
    sino => mostrar("otro")
}

// Errores.
intentar { lanzar "No hay stock" }
capturar e { mostrar(e.mensaje) }
```

Detalles que conviene saber:

- **Tildes:** no distinguen nombres (`función` y `funcion` son lo mismo). La ñ sí: `año` y `ano` son distintos.
- **Decimal:** es exacto, para dinero. No se mezcla con `Numero` sin convertirlo, salvo que el número esté escrito en el código.
- **Nulos:** solo un tipo con `?` admite `nulo`, y hay que comprobarlo antes de usarlo.
- **Pausas:** `esperar`, `dormir` o una promesa de JavaScript detienen la función sin escribir nada especial. El compilador deduce qué funciones se pausan.
- **Bloques:** `f(x) { … }` pasa el bloque a `f` como último argumento. Así está hecho `en_vivo`.
- **`Cualquiera`:** desactiva la comprobación de tipos. Al pasar a un tipo concreto, el valor se comprueba al ejecutar.

## Módulos

La app de escritorio y la orden `enie` los tienen todos; el navegador, solo algunos.

| Módulo | Contenido | Navegador |
|---|---|---|
| `ñ/musica` | `nota`, `tocar`, `con_efecto`, `esperar`, `tempo`, `en_vivo`, `avisar`, `semilla`, `repartir`, `acorde`, `escala`… | sí |
| `ñ/patrones` | Todo lo de `ñ/musica`, y patrones que se transforman: `notas`, `golpes`, `sonar`… Escrita en Ñ | sí |
| `ñ/matematicas` | `PI`, `raiz`, `seno`, `minimo`, `maximo`, `azar`, `azar_entero`… | sí |
| `ñ/tiempo` | `dormir`, `ahora`, `hilo` | sí |
| `ñ/fechas` | `Fecha`, `Hora`, `Momento`, `hoy`, `fecha`, `hora`… Escrita en Ñ | sí |
| `ñ/pruebas` | `prueba`, `comprobar`, `comprobar_error` | sí |
| `ñ/archivos` | `leer`, `escribir`, `existe` | no |
| `ñ/datos` | SQLite, PostgreSQL y MySQL: `abrir`, `consultar`, `ejecutar`, `transacción` | no |

```
usar "ñ/musica"                  // todo
usar "ñ/musica" como m           // m.nota(…)
usar nota, Do4 de "ñ/musica"     // solo eso
usar "./clientes"                // tu archivo clientes.enie: lo marcado con «exportar», incluidos los «ampliar»
usar "js:node:os" como os        // cualquier módulo de JavaScript o de npm
usar "js" como js                // js.document, js.Date…
```

En `ñ/datos`, los valores entre llaves de una consulta viajan aparte del SQL, así que no hay inyección posible. El compilador rechaza las consultas hechas juntando textos.

## Fechas

```
usar "ñ/fechas"

constante emitida = fecha(2026, 12, 19)
constante vence = emitida + 30                 // días
mostrar(vence, vence.escrita(), vence.formato("DD/MM/AA"))
mostrar(vence - emitida, vence > emitida, emitida.más_meses(2).fin_de_mes())

constante cita = fecha(2026, 12, 21).a_las(hora(9, 30))
mostrar(cita + minutos(45), cita.fecha().nombre_día())
```

Una `Fecha` se guarda en la base de datos y en JSON como `2026-12-19`, y se lee de vuelta al pedir ese tipo. No hay husos horarios: se usa la hora del equipo.

## Pruebas

```
usar "ñ/pruebas"

función dividir(a: Número, b: Número): Número { devolver a / b }

prueba "divide" {
    comprobar(dividir(6, 3) == 2)
    comprobar_error("entre cero") { dividir(1, 0) }
}
```

Pueden ir junto al código o en otro archivo. Al ejecutar el programa no se pasan; con `enie probar` sí, y en el editor también. Si una comparación falla, se ven los dos valores: «Esperaba 2, pero es 3».

## Música

El tiempo va en pulsos. Cada `en_vivo` tiene su propio reloj, que solo avanza con `esperar`.

Al volver a ejecutar sin parar la música:

- los bucles que ya sonaban cambian al empezar su siguiente vuelta;
- los nuevos entran en el siguiente compás, que es de 4 pulsos o de los que digas con `pulsos_por_compás(3)`;
- los borrados terminan su vuelta y se van;
- si una versión nueva falla, vuelve la anterior.

En el editor se ilumina la parte del código que suena en cada momento: la llamada a `nota` o `tocar`, o cada palabra de la notación breve. Debajo pasan las notas y la percusión, con un color para cada bucle; se ocultan con **Ver notas**.

Las notas van de `Do0` a `Si8`, con `s` para sostenido y `b` para bemol (`Fa3s`, `Si4b`). Son números MIDI: `Do4 + 12` es `Do5`.

Percusión: `bombo`, `bombo_grave`, `caja`, `aro`, `palmas`, `charles`, `charles_abierto`, `platillo`, `tom`, `conga`, `claves`, `cencerro`, `maraca`. Y `bateria_120`, un compás entero a 120 pulsos por minuto, para cortar y estirar.

| Sintetizadores | |
|---|---|
| Ondas | `seno`, `triangulo`, `cuadrada`, `sierra`, `pulso`, `chip`, `supersierra`, `ruido` |
| Graves | `bajo`, `sub`, `acido` |
| Sostenidos | `organo`, `metales`, `cuerdas`, `colchon`, `flauta`, `voz` |
| Que se apagan solos | `piano`, `electrico`, `marimba`, `campana`, `guitarra` |

Cada nota se puede moldear:

```
nota(La2, 2, sinte: "sierra", corte: 800, resonancia: 0.5)     // menos agudos, y más «uau»
nota(La4, 4, sinte: "cuerdas", ataque: 1, relajación: 2)       // entra y se va poco a poco
nota(Do5, lado: -0.7, vibrato: 0.3)                            // por la izquierda, temblando
tocar(caja, lado: 0.5, corte: 2000)
```

| Ajuste | Qué es |
|---|---|
| `ataque`, `caida`, `relajacion` | segundos que tarda en entrar, en bajar hasta el sostén y en apagarse al soltarla |
| `sosten` | el volumen al que se queda, de 0 a 1 |
| `corte` | desde qué frecuencia quita agudos, de 20 a 20000 Hz |
| `resonancia` | cuánto destaca lo que está junto al corte, de 0 a 1 |
| `lado` | de -1, izquierda, a 1, derecha |
| `vibrato` | hasta 1, que es un semitono |
| `barrido` | cuántas octavas por encima del corte empieza el filtro, antes de bajar a él en lo que dura la caída |

Los cuatro primeros, `vibrato` y `barrido` son solo para `nota`. Lo que no se indica es lo propio de cada sintetizador.

### Azar que se repite

`elegir`, `barajada` o `azar` dan siempre lo mismo al volver a empezar, para que una pieza suene igual cada vez. Para oír otra versión, cambia la semilla:

```
semilla(7)
en_vivo "melodía" {
    nota(elegir(escala(La3, "menor")), 0.5)
    esperar(0.5)
}
```

Dentro de un `en_vivo`, `semilla` repite la misma frase en cada vuelta.

### Bucles que se escuchan

Un bucle puede avisar y otro esperar el aviso, con un valor si hace falta. Además, cada `en_vivo` da un aviso con su nombre al empezar cada vuelta.

```
en_vivo "batería" {
    avisar("cambio", elegir([Do3, Sol3]))
    tocar(bombo)
    esperar(4)
}
en_vivo "bajo" {
    nota(esperar_a("cambio"), 3, sinte: "bajo")
}
```

### Ritmos y vueltas

```
en_vivo "ritmo" {
    para golpe en repartir(3, 8) {                   // x··x··x·
        si golpe { tocar(caja) }
        esperar(0.25)
    }
    nota([Do4, Mi4, Sol4].turno(), 2)                // una nota distinta en cada vuelta
}
```

Las listas tienen también `espejo`, `girada`, `estirada`, `barajada` y `circular`. Están escritas en Ñ, en [musica-enie.ts](musica/biblioteca/musica-enie.ts).

### Patrones

Con `usar "ñ/patrones"` hay otra forma de hacer música: describir un ciclo entero y transformarlo. Todo lo de `ñ/música` sigue estando.

```
usar "ñ/patrones"

sonar("batería", golpes("bombo caja [bombo bombo] caja, charles*8"))
sonar("acordes", acordes("<la3:menor fa3 do4 sol3>").volumen(0.3))
sonar("melodía", notas("la3 [do4 mi4] ~ sol4")
    .cada(4, p => p.al_revés())
    .desfasado(0.125, p => p.subir(12))
    .volumen(onda_seno.lento(4).en_rango(0.3, 0.8)))
```

Los pasos se reparten en un ciclo de cuatro pulsos. Se escriben en un texto con la [notación breve](REFERENCIA.md#la-notación-breve) o en una lista, `[La3, [Do4, Mi4], nulo, Sol4]`. `sonar` crea un `en_vivo`, así que se cambia sin parar. Todas las transformaciones están en la [referencia](REFERENCIA.md#ñpatrones), y la idea es la de [Strudel](https://strudel.cc) y TidalCycles.

### Sonidos propios

Arrastra archivos de audio al editor. Se guardan en ese navegador y se tocan por su nombre: `Mi Loop.wav` es `"mi_loop"`. Si se llama como uno de fábrica, lo sustituye.

```
tocar("mi_loop")
tocar("mi_loop", velocidad: -1)            // al revés; 2 es el doble de rápido y de agudo
tocar("mi_loop", desde: 0.5, hasta: 0.75)  // solo un trozo
tocar("mi_loop", pulsos: 4)                // ajustado para durar 4 pulsos (cambia el tono)
tocar("mi_loop", pulsos: 4, mantener_tono: verdadero)  // lo mismo, sin cambiar el tono
tocar("mi_loop", semitonos: 5)             // más agudo, sin cambiar lo que dura
tocar("mi_loop", trozo: 3, de: 8)          // el cuarto de ocho trozos; el primero es el 0
esperar(pulsos_de("mi_loop"))              // lo que dura
```

### Canciones enteras

En el editor hay dos piezas completas, de las que se puede aprender: **Marea**, con bucles que se avisan entre sí, y **Tranvía**, con patrones. La estructura de la segunda es un `arreglo`:

```
sonar("canción", arreglo([
    (4, apilar([colchón, platos])),          // cuántos ciclos, y qué suena
    (8, apilar([colchón, platos, bombos, bajo])),
]))
```

### Instrumentos grabados

Un SoundFont (`.sf2`) es un archivo con muchos instrumentos grabados: pianos, guitarras, baterías. Hay miles gratuitos. Arrástralo al editor, o usa **Añadir sonidos**, y cada instrumento se usa como un sintetizador más:

```
nota(Do4, 2, sinte: "grand_piano")
sonar("piano", acordes("<do4 la3:menor>").sinte("grand_piano").efecto("reverberación"))
```

En «Tus sonidos» están sus nombres, y al pulsar uno se escucha. Si dos bancos tienen el mismo, vale el último que añadiste; con `"mi_banco:grand_piano"` eliges cuál.

También se hace un instrumento con tus grabaciones. Si los archivos acaban en su nota, como `Mi Piano Do3.wav` y `Mi Piano Do4.wav`, forman `"mi_piano"`, y cada tecla usa la más cercana. Un sonido suelto vale igual: `nota(Sol4, sinte: "mi_loop")` lo toca más agudo, contando con que el original es un Do4.

### Cambiar lo que ya suena

`nota` y `tocar` devuelven el sonido, y `cambiar` lo modifica sin volver a empezar. Con `durante`, el cambio es gradual y tarda esos pulsos:

```
constante n = nota(La2, 8, sinte: "supersierra", corte: 400)
esperar(2)
n.cambiar(tono: Mi3, corte: 3000, durante: 2)
```

Se pueden cambiar `tono`, `volumen`, `corte`, `resonancia` y `lado`; en los golpes, `velocidad` en vez de `tono`.

### Efectos

```
con_efecto("eco", 0.6, pulsos: 0.5) {
    nota(Do4)
    esperar(1)
}
```

El primer número es la cantidad, de 0 a 1. Con `mezcla` se elige cuánto se oye el efecto frente al sonido original. Cada efecto tiene además sus propios ajustes, que están en la tabla. Los bloques se pueden anidar o poner alrededor de un `en_vivo`.

Si el bloque recibe un valor, es su efecto, y se puede cambiar mientras suena, también desde otro bucle:

```
con_efecto("paso_bajo", corte: 300) { filtro =>
    en_vivo "arpegio" {
        nota([La3, Do4, Mi4].turno(), 0.4)
        esperar(0.25)
    }
    en_vivo "mano" {
        filtro.cambiar(corte: 5000, durante: 8)
        esperar(16)
    }
}
```

| Efecto | Qué cambia la cantidad | Otros ajustes |
|---|---|---|
| `eco`, `ping` | cuántas veces se repite; `ping` rebota de un lado a otro | `pulsos`: cada cuánto; `corte`: lo oscuro que vuelve |
| `reverberacion` | el tamaño de la sala | `retardo`: segundos hasta que empieza; `corte` |
| `paso_bajo`, `paso_alto` | cuántos agudos o graves quita | `corte`: dónde, en hercios; `resonancia` |
| `paso_banda` | de grave a agudo, la única zona que deja pasar | `corte`, `resonancia` |
| `wah` | cuánto se abre y se cierra un filtro | `pulsos`: cada vuelta; `corte`: el centro; `resonancia`, `onda` |
| `vocal` | la vocal: a, e, i, o, u | |
| `distorsion` | la suciedad | `corte` |
| `bits` | la suciedad, como en una consola antigua | |
| `compresor` | cuánto iguala lo flojo y lo fuerte | |
| `anillo` | lo metálico que se vuelve | `frecuencia`, en hercios |
| `coro` | la anchura | `retardo` |
| `flanger`, `fase` | lo marcado del barrido | `pulsos`: cada vuelta; `realimentacion`, `onda`; `retardo`, solo en `flanger` |
| `tremolo` | cuánto baja el volumen | `pulsos`: cada cuánto; `onda` |
| `puerta` | cuánto baja el volumen, de golpe | `pulsos`; `ancho`: qué parte está abierta |
| `vaiven` | cuánto va de un lado a otro | `pulsos`: cada vuelta; `onda` |

Las ondas son `"seno"`, `"triangulo"`, `"cuadrada"` y `"sierra"`. En un patrón se escribe igual: `.efecto("puerta", 1, ancho: 0.3, pulsos: 0.5)`.

### Grabar

El botón rojo graba lo que suena en un WAV. Empieza con el primer sonido y, al pulsarlo otra vez, lo guarda. Como máximo, una hora.

### MIDI

Con `usar "ñ/midi"`, Ñ toca otros aparatos y programas, y tu teclado toca Ñ. En la web hace falta Chrome o Edge, y dar permiso.

```
usar "ñ/midi"

midi(Do4, 2, canal: 3)                                   // a la primera salida que haya
sonar("batería", golpes("bombo caja").por_midi(10))      // un patrón entero
mandar_control(74, 0.5)                                  // mueve un mando del otro aparato

teclado { tono, fuerza =>                                // suena mientras tienes la tecla pulsada
    nota(tono, volumen: fuerza, sinte: "piano", corte: 500 + control(74) * 5000)
}
```

`salidas_midi()` y `entradas_midi()` dicen lo que hay conectado. Se elige una con parte de su nombre: `midi(Do4, salida: "yamaha")`. Para que todo lo de un bloque suene en otro sitio, notas y golpes, `con_midi(canal: 2) { … }`, que no necesita `usar "ñ/midi"`. Para mandar notas a otro programa del mismo equipo hace falta un cable virtual, como loopMIDI en Windows o el IAC de Mac.

### Ir a la vez que otros programas

Con `usar "ñ/midi"`, `mandar_reloj()` marca el tempo a otro programa o aparato, y `seguir_reloj()` hace que Ñ siga el suyo: mientras tanto, `tempo` no cuenta. Si el otro envía el aviso de empezar, coinciden también los compases.

### OSC

`usar "ñ/osc"` manda y recibe mensajes por la red, para hablar con SuperCollider, TouchOSC, Processing o Resolume. Funciona en la app de escritorio y en la terminal, no en la web.

```
usar "ñ/osc"

osc("/luz/1", [0.5, "azul"], puerto: 9000)                         // a este equipo; a otro, con equipo: "192.168.1.20"
sonar("batería", golpes("bombo caja").por_osc("/golpe", 9000))     // un mensaje por golpe

escuchar_osc(9001) { ruta, valores => mostrar(ruta, valores) }
```

Solo se escucha a los programas de este equipo. Para recibir también de otros, `escuchar_osc(9001, red: verdadero)`; hazlo en redes de confianza, porque cualquiera que esté en ella podrá mandar mensajes.

## Páginas

Con `usar "ñ/web"` se hacen páginas enteras en Ñ, sin HTML ni JavaScript:

```
usar "ñ/web"

variable nombre = ""
variable veces = 0

página("Saludos") {
    título("Hola{si nombre == "" entonces "" sino ", " + nombre}")
    campo("¿Cómo te llamas?", nombre) { x => nombre = x }
    botón("Saludar") { veces += 1 }
    si veces > 0 { párrafo("Has saludado {veces} veces") }
}
```

El bloque de `página` dice qué se ve, con los `si` y `para` de siempre. No hay que actualizar nada: cuando cambia una variable, Ñ lo repite y toca en la pantalla solo lo que es distinto.

```
node enie.ts web ejemplos/tareas.enie               la abre en http://localhost:4300 y la recarga al guardar
node enie.ts web ejemplos/tareas.enie sitio         la crea en una carpeta, para subirla a cualquier alojamiento
```

Mientras la haces, los errores se ven en la propia página, con su línea. Todos los elementos están en la [referencia](REFERENCIA.md#ñweb), y [tareas.enie](ejemplos/tareas.enie) es una aplicación completa.

La música funciona igual que en el editor: con `usar "ñ/música"`, un botón puede hacer sonar una nota, y un `en_vivo` sigue tocando mientras se usa la página. La [caja de ritmos](ejemplos/caja_de_ritmos.enie) es un ejemplo completo. Los navegadores no dejan sonar a una página hasta que alguien pulsa algo en ella.

```
botón("Do") { nota(Do4, sinte: "piano") }      // suena al momento
```

Si en `publico` hay un `cabecera.html`, al crear la página para publicarla su contenido va dentro de `<head>`: es donde los buscadores y los chats miran el título, la descripción y la imagen.

Las imágenes y los sonidos van en una carpeta `publico`, junto al programa: `publico/gato.png` es `imagen("gato.png", "Un gato")`, y `cargar_sonido("maullido", "gato.wav")` permite usar `tocar("maullido")`.

### Servidores

`usar "ñ/servidor"` hace un programa que atiende peticiones, y `usar "ñ/red"`, en una página o en la terminal, las hace con `pedir`:

```
usar "ñ/servidor"
usar "ñ/datos"

constante bd = abrir("tareas.db")

atender("GET /tareas") { _ => devolver bd.consultar("SELECT * FROM tareas") }
atender("POST /tareas") { p =>
    constante t: Tarea = p.datos()
    si t.nombre == "" { devolver rechazar(400, "Falta el nombre") }
    bd.ejecutar("INSERT INTO tareas (nombre) VALUES ({t.nombre})")
}
servir_página("/", "pagina.enie")
escuchar(8080)
```

Con `enie compilar`, las páginas van dentro del archivo, si su ruta y su programa están escritos entre comillas en la propia llamada.

Lo que devuelve el bloque es la respuesta. En la página, `constante ts: Lista<Tarea> = pedir("/tareas")` la recibe con su tipo. El servidor y la página pueden usar el mismo archivo para las estructuras que comparten, como en la [pizarra](ejemplos/pizarra/servidor.enie), que se prueba con:

```
node enie.ts ejemplos/pizarra/servidor.enie
```

El [programa de gestión](ejemplos/gestion/servidor.enie) es el ejemplo más completo: usuarios con contraseña, clientes, borradores, facturas numeradas con su IVA, cobros, vencimientos y la factura lista para imprimir o guardar en PDF. Cada cosa está en su archivo: las cuentas ([modelo.enie](ejemplos/gestion/modelo.enie)), la base de datos ([datos.enie](ejemplos/gestion/datos.enie)), lo que se ve ([pagina.enie](ejemplos/gestion/pagina.enie)) y sus [pruebas](ejemplos/gestion/pruebas.enie). Es una muestra de lo que se puede hacer, no un programa para facturar de verdad: no cumple lo que la ley pide a los programas de facturación.

```
node enie.ts ejemplos/gestion/servidor.enie
```

Solo atiende a tu equipo; a toda la red, con `escuchar(8080, red: verdadero)`.

### Usuarios

Para que solo entre quien tú digas, `usar "ñ/usuarios"`:

```
usar "ñ/servidor"
usar "ñ/datos"
usar "ñ/usuarios"

constante cuentas = abrir_cuentas(abrir("datos.db"))

antes_de_atender { p =>
    si ["/", "/app.js", "/entrar"].contiene(p.ruta) o cuentas.quién(p) != nulo { devolver nulo }
    devolver rechazar(401, "Hay que entrar")
}
atender("POST /entrar") { p => devolver cuentas.entrar(p) }
atender("POST /salir") { p => devolver cuentas.salir(p) }
```

Así todo está cerrado menos lo que se nombra, también lo que añadas después. La página entra con `pedir("/entrar", "POST", { nombre: …, "contraseña": … })`, y desde ahí el navegador se identifica solo. En la base de datos no quedan ni las contraseñas ni nada con lo que se pueda entrar.

**Si alguien olvida su contraseña**, quien administra puede ponerle otra con `cuentas.cambiar_contraseña`. Si la olvida quien administra, se cambia en el equipo donde está la base de datos, aunque el servidor esté en marcha:

```
node enie.ts contraseña datos.db
```

No pide la de antes, porque quien puede tocar ese archivo ya puede hacer lo que quiera con él: guárdalo donde solo llegues tú. Con un servidor, en vez del archivo va su dirección, entre comillas: `"postgres://usuario:contraseña@servidor/base"`.

**Lo que se manda no va cifrado.** En tu equipo da igual, pero en una red o en internet alguien podría leer la contraseña por el camino: ponle delante algo que dé `https`, como Caddy, y déjalo atendiendo solo a tu equipo.

## Apps de escritorio

Una página o un servidor hechos en Ñ pueden ser también una app, con su ventana y sin navegador:

```
node enie.ts app ejemplos/tareas.enie apps --nombre="Mis tareas"
node enie.ts app ejemplos/gestion/servidor.enie apps --nombre="Gestión" --version=1.2.0 --instalador
```

Sin `--instalador` deja la app suelta en esa carpeta, lista para abrir; con él, un instalador para Windows, un `.dmg` para Mac o un `.AppImage` para Linux. Siempre es para el sistema en que se crea, y ocupa unos 300 MB, porque lleva dentro un navegador entero.

- **Una página** (`ñ/web`) puede usar en una app también `ñ/archivos`, `ñ/datos` y librerías de npm, que en un navegador no hay. Si no los usa, va aislada del equipo como en un navegador.
- **Un servidor** (`ñ/servidor`) funciona dentro de la app y solo atiende a su ventana, que enseña la página de `servir_página("/", "pagina.enie")`. El puerto de `escuchar` no importa, salvo con `red: verdadero`.

Los archivos y las bases de datos que nombre el programa van a la carpeta de datos de la app, que es de cada persona: `abrir("notas.db")` no toca la carpeta donde esté instalada. El icono es `publico/icono.png`, de al menos 512 × 512; si no hay, el de Ñ.

No van firmadas, así que Windows y Mac avisan al abrirlas la primera vez. Los programas que hagas son tuyos, con la licencia que quieras: lo permite la [excepción](EXCEPCION.md).

## Apps de Android

Una página de Ñ puede ser también una app de Android 8 o posterior. La de Ñ en vivo, por ejemplo:

```
node enie.ts app estudio/paginas/editor/principal.enie apps --android --nombre="Ñ en vivo" --version=0.7.0
```

Deja un archivo `.apk`, que se copia al móvil y se abre allí; Android pide permiso para instalar apps que no vienen de Google Play. Hacen falta Java 17 o posterior y las herramientas de Android, que vienen con Android Studio.

- La página va dentro y funciona sin conexión. Lo que descargue va a la carpeta de descargas del móvil.
- Solo sirve para páginas (`ñ/web`), y sin `ñ/archivos` ni `ñ/datos`. Un servidor no cabe, pero la página puede pedirle datos con `ñ/red`.
- Con `--depurar`, la página se puede inspeccionar con el móvil conectado, desde `chrome://inspect` en el Chrome del ordenador. No es para repartirla.
- Va firmada con la clave de pruebas de Android de tu equipo: vale para instalarla a mano, no para Google Play.

## Publicar un programa sin sustos

Ñ hace por su cuenta bastantes cosas: las consultas viajan separadas de los datos, los textos de una página nunca se leen como HTML, las contraseñas se guardan cifradas y otra web no puede usar tu servidor en nombre de quien la visita. Lo que queda depende de ti:

- **HTTPS.** `escuchar` atiende sin cifrar. Para abrirlo a internet pon delante un servidor que lo haga, como Caddy o nginx, y que mande `X-Forwarded-Proto`: así la cookie de la sesión no viaja nunca sin cifrar. Ese servidor es también quien debe frenar a quien mande muchas peticiones, porque para Ñ todas llegan del mismo equipo.
- **Cierra por defecto.** En `antes_de_atender`, apunta lo que puede ver cualquiera y rechaza lo demás, como hace el [programa de gestión](ejemplos/gestion/servidor.enie). Al revés, lo que se te olvide queda abierto.
- **Crea tú la primera cuenta** antes de que la dirección la conozca alguien más: es la que administra.
- **Que entrar no baste.** Si cada persona solo puede ver lo suyo, compruébalo en cada petición, con `cuentas.quién(p)`. Que la página no enseñe un botón no impide pedirlo.
- **Las claves, fuera del programa.** La contraseña de la base de datos o de un servicio va en una variable del sistema, no en un archivo que acabe en GitHub: `js.process.env.MI_CLAVE`.
- **Copias de seguridad.** De un archivo de SQLite, cópialo con el programa parado. Guarda alguna en otro sitio y prueba alguna vez a recuperarla.
- **Solo los datos que necesites.** Si guardas los de otras personas, la ley te pide cuidarlos y borrarlos si te lo dicen.
- **Actualiza Ñ** y vuelve a crear el programa cuando salga una versión con arreglos de seguridad. Lo dicen las [notas](CAMBIOS.md).

Si encuentras un fallo en Ñ, en [SECURITY.md](SECURITY.md) pone cómo contarlo.

## Las ramas

- `main` es lo publicado: siempre tiene que funcionar. Al subirla, si pasa las pruebas, se actualiza la web.
- `dev` es donde se junta lo nuevo antes de llegar a `main`.
- Para trabajar se crea una rama desde `dev`: `feat/…` si es algo nuevo, `fix/…` si es un arreglo. Con las pruebas en verde se une a `dev` y se borra.
- Cuando `dev` está probada, se une a `main`, y `dev` se vuelve a sacar de `main`.

## Publicar una versión

GitHub pasa las pruebas en Windows, Mac y Linux con cada cambio que se sube. Para publicar, cambia `version` en `vscode/package.json`, y en los demás con esta orden:

```
npm version 0.8.0 --no-git-tag-version --workspaces --include-workspace-root
```

Después cuenta lo nuevo en [CAMBIOS.md](CAMBIOS.md), guarda el commit, une `dev` a `main` y sube una etiqueta con el mismo número:

```
git tag v0.8.0
git push origin v0.8.0
```

GitHub crea las apps de los tres sistemas y la extensión de VS Code, prueba las apps y, si todo va bien, las publica en *Releases*. Para crearlas sin publicar, lanza «Publicar» a mano desde la pestaña *Actions*.

Las extensiones de VS Code ya instaladas no se enteran de la versión nueva hasta que se firma. Se hace después de publicarla, en el equipo que tiene la clave:

```
npm run vscode:firmar
```

Descarga la extensión publicada, comprueba que es la misma que sale de este código y la firma en `vscode/publicada.json`. Al subir ese archivo a `main`, se actualizan. La clave está en `.enie/firma-extension.pem`, en la carpeta personal, y no se sube nunca: quien la tenga puede instalar lo que quiera a quien use la extensión. Guarda una copia, porque sin ella no se puede actualizar a nadie.

## Por dentro

Ñ está repartido en paquetes. Cada uno tiene su carpeta y un README que cuenta qué hay en ella:

| Carpeta | Qué es |
|---|---|
| [lenguaje](lenguaje/README.md) | El compilador, las bibliotecas que no son de música, las páginas, los servidores, las apps y la orden `enie`. No necesita nada de los demás |
| [musica](musica/README.md) | `ñ/música`, `ñ/patrones`, `ñ/midi` y `ñ/osc`, y cómo suenan |
| [estudio](estudio/README.md) | Ñ en vivo y Ñ Studio, con sus pantallas escritas en Ñ, y la portada de la web |
| [escritorio](escritorio/README.md) | La app de escritorio |
| [vscode](vscode/README.md) | La extensión de VS Code |

`enie.ts` es la orden con todo. Para usar el lenguaje solo, sin la música, está `node lenguaje/enie.ts`. Si al traer cambios de GitHub no encuentra `@enie/lenguaje`, falta un `npm install`: es lo que enlaza las carpetas.
