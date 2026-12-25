/** El tutorial que enseña Ñ desde cero, con música. En las explicaciones, lo que va entre ` ` es código. */
export interface Leccion {
  titulo: string;
  /** Un párrafo por elemento. */
  explicacion: string[];
  codigo: string;
  reto: string;
  solucion: string;
}

export const LECCIONES: Leccion[] = [
  {
    titulo: "Tu primer sonido",
    explicacion: [
      "Lo que ves en el editor es un programa: una lista de órdenes que el ordenador sigue de arriba abajo.",
      'La primera línea, `usar "ñ/música"`, trae las órdenes para hacer música. La segunda toca una nota: el Do del centro del piano.',
      "Pulsa el botón redondo de abajo, o Ctrl + Intro, para ejecutarlo.",
    ],
    codigo: `usar "ñ/música"

nota(Do4)
`,
    reto: "Las notas se escriben Do, Re, Mi, Fa, Sol, La y Si, con su octava detrás: cuanto más alto el número, más aguda. Cambia la nota por un Sol de la octava 5.",
    solucion: `usar "ñ/música"

nota(Sol5)
`,
  },
  {
    titulo: "Una detrás de otra",
    explicacion: [
      "Si escribes tres notas seguidas, suenan las tres a la vez: las órdenes se siguen sin pausa entre ellas.",
      "Para que una espere a la anterior está `esperar`. El número son pulsos, como los golpes del pie al seguir una canción. `esperar(0.5)` es medio pulso.",
      "Los decimales se escriben con punto, no con coma.",
    ],
    codigo: `usar "ñ/música"

nota(Do4)
esperar(1)
nota(Mi4)
esperar(1)
nota(Sol4)
`,
    reto: "Haz que vaya el doble de rápido y que acabe en un Do más agudo.",
    solucion: `usar "ñ/música"

nota(Do4)
esperar(0.5)
nota(Mi4)
esperar(0.5)
nota(Sol4)
esperar(0.5)
nota(Do5)
`,
  },
  {
    titulo: "Cuando algo falla",
    explicacion: [
      "Equivocarse es parte de programar. Este programa tiene un error a propósito: ejecútalo y mira la salida, aquí debajo.",
      "Ñ dice en qué línea está y qué no entiende, y muchas veces adivina lo que querías. Pulsa en «Línea 4» y el cursor irá allí.",
      "Mientras haya un error no suena nada: primero se revisa el programa entero.",
    ],
    codigo: `usar "ñ/música"

nota(Re4)
espera(1)
nota(La4)
`,
    reto: "Corrige el programa para que suenen las dos notas.",
    solucion: `usar "ñ/música"

nota(Re4)
esperar(1)
nota(La4)
`,
  },
  {
    titulo: "Más sobre cada nota",
    explicacion: [
      "Entre los paréntesis van los datos de cada orden, separados por comas. El segundo dato de `nota` es cuánto dura.",
      "Los demás es más claro darlos con su nombre: `volumen`, entre 0 y 1, y `sinte`, que es el instrumento. Los textos van siempre entre comillas.",
      "Lo que va detrás de `//` es un comentario: una nota para ti, que el ordenador no lee.",
      "No hace falta saberse los nombres. Al escribir salen sugerencias: con las flechas eliges y con el tabulador la pones. Y si dejas el ratón sobre una orden, o pulsas F1, lees qué hace.",
    ],
    codigo: `usar "ñ/música"

// Una nota larga de piano, y otra corta y floja de bajo.
nota(Do4, 2, sinte: "piano")
esperar(2)
nota(Do3, 0.5, volumen: 0.4, sinte: "bajo")
`,
    reto: 'Otros instrumentos son "campana", "guitarra", "órgano" y "flauta". Añade al final una nota de campana que dure 4 pulsos.',
    solucion: `usar "ñ/música"

// Una nota larga de piano, y otra corta y floja de bajo.
nota(Do4, 2, sinte: "piano")
esperar(2)
nota(Do3, 0.5, volumen: 0.4, sinte: "bajo")
esperar(1)
nota(Do5, 4, sinte: "campana")
`,
  },
  {
    titulo: "Poner nombre a las cosas",
    explicacion: [
      "Con `constante` guardas un valor con un nombre, para usarlo después. Con `variable`, además, puedes cambiarlo: `paso += 4` le suma 4.",
      "Para Ñ las notas son números: Do4 es el 60, y sumar 1 es subir a la tecla siguiente del piano.",
      "`mostrar` escribe en la salida. Dentro de un texto, lo que va entre llaves se calcula.",
    ],
    codigo: `usar "ñ/música"

constante raíz = Do4
variable paso = 0

nota(raíz + paso)
esperar(0.5)
paso += 4
nota(raíz + paso)
esperar(0.5)
paso += 3
nota(raíz + paso)
mostrar("He subido {paso} teclas, hasta la {raíz + paso}")
`,
    reto: "Toca lo mismo empezando en Fa4. Solo tienes que cambiar una palabra: para eso sirven los nombres.",
    solucion: `usar "ñ/música"

constante raíz = Fa4
variable paso = 0

nota(raíz + paso)
esperar(0.5)
paso += 4
nota(raíz + paso)
esperar(0.5)
paso += 3
nota(raíz + paso)
mostrar("He subido {paso} teclas, hasta la {raíz + paso}")
`,
  },
  {
    titulo: "Repetir",
    explicacion: [
      "`repetir 4 veces` hace cuatro veces lo que hay entre sus llaves `{ }`. A eso se le llama un bloque, y se escribe un poco metido hacia dentro para verlo mejor.",
      "`tocar` es para la percusión: `bombo`, `caja`, `charles`, `palmas`…",
      "Si se te descoloca el código, el botón «Dar formato» lo ordena.",
    ],
    codigo: `usar "ñ/música"

repetir 4 veces {
    tocar(bombo)
    esperar(0.5)
    tocar(charles)
    esperar(0.5)
}
tocar(platillo)
`,
    reto: "Haz que, después de las cuatro vueltas y antes del platillo, suene la caja tres veces seguidas y rápidas.",
    solucion: `usar "ñ/música"

repetir 4 veces {
    tocar(bombo)
    esperar(0.5)
    tocar(charles)
    esperar(0.5)
}
repetir 3 veces {
    tocar(caja)
    esperar(0.25)
}
tocar(platillo)
`,
  },
  {
    titulo: "Listas",
    explicacion: [
      "Una lista guarda varios valores en orden, entre corchetes.",
      "`para tono en melodía` repite el bloque una vez por cada valor, y en cada vuelta `tono` es el siguiente.",
      "Con `melodía.longitud()` sabes cuántos hay. Ese punto se lee «de»: la longitud de la melodía.",
    ],
    codigo: `usar "ñ/música"

constante melodía = [Mi4, Mi4, Fa4, Sol4, Sol4, Fa4, Mi4, Re4]

mostrar("Son {melodía.longitud()} notas")
para tono en melodía {
    nota(tono, 0.5, sinte: "piano")
    esperar(0.5)
}
`,
    reto: "Haz que suene al revés. Una lista tiene `invertida()`, que da otra con los valores en el orden contrario.",
    solucion: `usar "ñ/música"

constante melodía = [Mi4, Mi4, Fa4, Sol4, Sol4, Fa4, Mi4, Re4]

mostrar("Son {melodía.longitud()} notas")
para tono en melodía.invertida() {
    nota(tono, 0.5, sinte: "piano")
    esperar(0.5)
}
`,
  },
  {
    titulo: "En vivo",
    explicacion: [
      "Aquí empieza lo bueno. `en_vivo` repite su bloque para siempre, y puedes cambiarlo mientras suena.",
      "Ejecútalo y, sin parar, cambia algo y vuelve a pulsar Ctrl + Intro: el cambio entra a tiempo, sin cortar la música. Las palabras que suenan se iluminan.",
      "Para callarlo, pulsa el botón cuadrado o Ctrl + punto.",
    ],
    codigo: `usar "ñ/música"

tempo(110)

en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    esperar(1)
}
`,
    reto: "Con la música sonando, sube el `tempo` a 130 y añade un `charles` entre el bombo y la caja. Recuerda repartir las esperas: en total tienen que seguir sumando 2.",
    solucion: `usar "ñ/música"

tempo(130)

en_vivo "batería" {
    tocar(bombo)
    esperar(0.5)
    tocar(charles)
    esperar(0.5)
    tocar(caja)
    esperar(1)
}
`,
  },
  {
    titulo: "Varios a la vez",
    explicacion: [
      "Puedes poner todos los `en_vivo` que quieras. Cada uno va por su lado, pero todos llevan el mismo pulso.",
      "Cada uno necesita un nombre distinto. Si borras uno y vuelves a ejecutar, se calla él solo.",
      "`melodía` toca una lista de notas, una detrás de otra: la segunda lista son sus tiempos, y si hay menos, se repiten.",
    ],
    codigo: `usar "ñ/música"

tempo(110)

en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    esperar(1)
}

en_vivo "bajo" {
    melodía([Do2, Do2, Sol2, Fa2], [1, 0.5, 0.5, 2], sinte: "bajo")
}
`,
    reto: 'Añade un tercer bucle, "charles", que toque el charles cada medio pulso con poco volumen. En `tocar`, el volumen es el segundo dato.',
    solucion: `usar "ñ/música"

tempo(110)

en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    esperar(1)
}

en_vivo "bajo" {
    melodía([Do2, Do2, Sol2, Fa2], [1, 0.5, 0.5, 2], sinte: "bajo")
}

en_vivo "charles" {
    tocar(charles, 0.4)
    esperar(0.5)
}
`,
  },
  {
    titulo: "Decidir",
    explicacion: [
      "`si` hace algo solo cuando se cumple una condición, y `sino`, lo que va en caso contrario. Para comparar se usan `==` (igual), `!=` (distinto), `<` y `>`.",
      "`vuelta()` dice por qué vuelta va el bucle: 0, 1, 2… El signo `%` da el resto de dividir, y sirve para contar en círculo: `vuelta() % 4` es 0, 1, 2, 3, 0, 1…",
      "Así, la cuarta vuelta de cada cuatro suena distinta. Es un remate.",
    ],
    codigo: `usar "ñ/música"

en_vivo "ritmo" {
    si vuelta() % 4 == 3 {
        repetir 4 veces {
            tocar(caja)
            esperar(0.25)
        }
    } sino {
        tocar(bombo)
        esperar(1)
    }
}
`,
    reto: "Pon un platillo al principio de cada cuatro vueltas, además del bombo.",
    solucion: `usar "ñ/música"

en_vivo "ritmo" {
    si vuelta() % 4 == 0 { tocar(platillo, 0.5) }
    si vuelta() % 4 == 3 {
        repetir 4 veces {
            tocar(caja)
            esperar(0.25)
        }
    } sino {
        tocar(bombo)
        esperar(1)
    }
}
`,
  },
  {
    titulo: "Que elija el azar",
    explicacion: [
      "`elegir` saca un valor cualquiera de una lista. Con una `escala`, que es una lista de notas que combinan bien, es difícil que suene mal.",
      "`uno_de_cada(3)` es cierto una de cada tres veces, más o menos.",
      "Cada vez suena distinto. Si algo te gusta y quieres que se repita, escribe al principio `semilla(7)`: con el mismo número, el azar es siempre el mismo.",
    ],
    codigo: `usar "ñ/música"

constante notas = escala(La3, "pentatónica_menor", octavas: 2)

en_vivo "melodía" {
    nota(elegir(notas), 0.5, sinte: "campana")
    si uno_de_cada(3) { nota(elegir(notas), 2, 0.3, "flauta") }
    esperar(0.5)
}
`,
    reto: 'Haz que la espera también salga al azar, entre 0.25, 0.5 y 1. Y prueba otra escala: "flamenca", "blues" o "japonesa".',
    solucion: `usar "ñ/música"

constante notas = escala(La3, "flamenca", octavas: 2)

en_vivo "melodía" {
    nota(elegir(notas), 0.5, sinte: "campana")
    si uno_de_cada(3) { nota(elegir(notas), 2, 0.3, "flauta") }
    esperar(elegir([0.25, 0.5, 1]))
}
`,
  },
  {
    titulo: "Acordes y efectos",
    explicacion: [
      "Un acorde son varias notas a la vez. `acorde(La3, \"menor\")` da esa lista, y `nota` acepta listas.",
      "`con_efecto` cambia el sonido de todo lo que toques dentro de su bloque. Algunos son \"reverberación\", \"eco\", \"distorsión\" y \"paso_bajo\", y el segundo dato es la cantidad.",
      "Se pueden poner unos dentro de otros.",
    ],
    codigo: `usar "ñ/música"

tempo(80)

constante canción = [
    acorde(La3, "menor"),
    acorde(Fa3, "mayor"),
    acorde(Do4, "mayor"),
    acorde(Sol3, "mayor"),
]

en_vivo "acordes" {
    con_efecto("reverberación", 0.7) {
        nota(canción[vuelta() % 4], 4, 0.4, "órgano")
    }
    esperar(4)
}
`,
    reto: "Añade otro bucle que toque, cada medio pulso y con eco, una nota al azar del acorde que suena. Como el otro tarda 4 pulsos en cada vuelta, tienes que elegir el acorde igual: una vez por vuelta, y dentro repetir 8 veces.",
    solucion: `usar "ñ/música"

tempo(80)

constante canción = [
    acorde(La3, "menor"),
    acorde(Fa3, "mayor"),
    acorde(Do4, "mayor"),
    acorde(Sol3, "mayor"),
]

en_vivo "acordes" {
    con_efecto("reverberación", 0.7) {
        nota(canción[vuelta() % 4], 4, 0.4, "órgano")
    }
    esperar(4)
}

en_vivo "arpegio" {
    constante notas = canción[vuelta() % 4]
    con_efecto("eco") {
        repetir 8 veces {
            nota(elegir(notas) + 12, 0.5, 0.5)
            esperar(0.5)
        }
    }
}
`,
  },
  {
    titulo: "Tus propias órdenes",
    explicacion: [
      "Con `función` inventas órdenes nuevas. Esta se llama `arpegio`, y cada vez que la uses tocará sus tres notas.",
      "Entre paréntesis van los datos que necesita, y después de los dos puntos, de qué tipo son: `Número`, `Texto`, `Lógico`… Si le das otra cosa, Ñ te avisa antes de empezar.",
      "Escribir algo una vez y usarlo muchas es la mitad del oficio.",
    ],
    codigo: `usar "ñ/música"

función arpegio(raíz: Número, vueltas: Número) {
    repetir vueltas veces {
        para salto en [0, 4, 7] {
            nota(raíz + salto, 0.25, sinte: "guitarra")
            esperar(0.25)
        }
    }
}

arpegio(Do4, 2)
arpegio(Fa4, 2)
arpegio(Sol4, 2)
arpegio(Do4, 1)
`,
    reto: "Un dato puede traer un valor por si no lo pones: `vueltas: Número = 2`. Cámbialo, quita los que sobren y añade un dato `sinte` que valga \"guitarra\" si no se dice nada.",
    solucion: `usar "ñ/música"

función arpegio(raíz: Número, vueltas: Número = 2, sinte: Texto = "guitarra") {
    repetir vueltas veces {
        para salto en [0, 4, 7] {
            nota(raíz + salto, 0.25, sinte: sinte)
            esperar(0.25)
        }
    }
}

arpegio(Do4)
arpegio(Fa4)
arpegio(Sol4, sinte: "piano")
arpegio(Do4, 1)
`,
  },
  {
    titulo: "Funciones que responden",
    explicacion: [
      "Una función también puede calcular algo y darlo con `devolver`. Lo que va detrás del paréntesis, `: Texto`, es el tipo de lo que devuelve.",
      "`según` compara un valor con varios casos y se queda con el primero que sirve. `sino` es para todos los demás, y `1..3` es «del 1 al 3».",
      "Fíjate en que aquí no hay música: Ñ sirve para cualquier programa.",
    ],
    codigo: `función opinar(puntos: Número): Texto {
    devolver según puntos {
        0 => "Nada todavía"
        1..4 => "Vas por buen camino"
        5 => "¡Perfecto!"
        sino => "Eso no puede ser"
    }
}

para p en [0, 3, 5, 12] {
    mostrar("{p} puntos: {opinar(p)}")
}
`,
    reto: "Escribe una función `doble` que reciba un número y devuelva el doble, y muestra el doble de 21.",
    solucion: `función opinar(puntos: Número): Texto {
    devolver según puntos {
        0 => "Nada todavía"
        1..4 => "Vas por buen camino"
        5 => "¡Perfecto!"
        sino => "Eso no puede ser"
    }
}

para p en [0, 3, 5, 12] {
    mostrar("{p} puntos: {opinar(p)}")
}

función doble(n: Número): Número { devolver n * 2 }
mostrar(doble(21))
`,
  },
  {
    titulo: "Datos que van juntos",
    explicacion: [
      "Una `estructura` junta varios datos con un nombre. Aquí, un `Golpe` sabe qué suena, cuánto se espera y con qué fuerza.",
      "Se crea escribiendo su nombre con los datos, y se leen con un punto: `g.espera`.",
      "Así el ritmo deja de ser una fila de órdenes y pasa a ser una lista que puedes recorrer, cambiar o darle la vuelta.",
    ],
    codigo: `usar "ñ/música"

estructura Golpe {
    sonido: Texto
    espera: Número
    fuerza: Número = 1
}

constante ritmo = [
    Golpe(bombo, 0.75),
    Golpe(bombo, 0.25, 0.6),
    Golpe(caja, 0.5),
    Golpe(charles, 0.5, 0.5),
]

en_vivo "ritmo" {
    para g en ritmo {
        tocar(g.sonido, g.fuerza)
        esperar(g.espera)
    }
}
`,
    reto: "Añade dos palmas al final del ritmo, de un cuarto de pulso cada una, la segunda más floja.",
    solucion: `usar "ñ/música"

estructura Golpe {
    sonido: Texto
    espera: Número
    fuerza: Número = 1
}

constante ritmo = [
    Golpe(bombo, 0.75),
    Golpe(bombo, 0.25, 0.6),
    Golpe(caja, 0.5),
    Golpe(charles, 0.5, 0.5),
    Golpe(palmas, 0.25),
    Golpe(palmas, 0.25, 0.5),
]

en_vivo "ritmo" {
    para g en ritmo {
        tocar(g.sonido, g.fuerza)
        esperar(g.espera)
    }
}
`,
  },
  {
    titulo: "Patrones",
    explicacion: [
      "Hay una forma más corta de escribir música: los patrones de `ñ/patrones`. Lo que va en el texto se reparte en un compás: `~` es un silencio, `*2` toca dos veces y `[a b]` mete dos en el sitio de uno.",
      "`sonar` hace sonar uno con un nombre, como los `en_vivo`, y también se cambia sin parar.",
      "Los patrones se transforman con un punto: `.rápido(2)` va el doble de rápido.",
    ],
    codigo: `usar "ñ/patrones"

sonar("ritmo", golpes("bombo charles caja [charles charles]"))
sonar("bajo", notas("la1 ~ do2 mi2").sinte("bajo"))
`,
    reto: 'Añade una melodía con las notas "la3 do4 mi4 sol4", el doble de rápido y con la campana.',
    solucion: `usar "ñ/patrones"

sonar("ritmo", golpes("bombo charles caja [charles charles]"))
sonar("bajo", notas("la1 ~ do2 mi2").sinte("bajo"))
sonar("melodía", notas("la3 do4 mi4 sol4").rápido(2).sinte("campana"))
`,
  },
  {
    titulo: "Tu canción",
    explicacion: [
      "Ya conoces lo principal. Aquí está casi todo junto: nombres, listas, funciones, decisiones, azar, efectos y varios bucles a la vez.",
      "Léelo despacio: lo entiendes todo. Después cámbialo hasta que sea tuyo.",
      "Para seguir, en «Ejemplo» tienes canciones enteras, y en la referencia del proyecto está todo lo que sabe hacer Ñ.",
    ],
    codigo: `usar "ñ/música"

tempo(100)

constante acordes = [acorde(Re3, "menor"), acorde(La2, "menor"), acorde(Si2b, "mayor"), acorde(Do3, "mayor")]

función acorde_actual(): Lista<Número> { devolver acordes[(pulso() / 4).piso() % 4] }

en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    si uno_de_cada(4) {
        esperar(0.75)
        tocar(bombo, 0.6)
        esperar(0.25)
    } sino { esperar(1) }
}

en_vivo "fondo" {
    con_efecto("reverberación", 0.6) { nota(acorde_actual(), 4, 0.3, "órgano") }
    esperar(4)
}

en_vivo "melodía" {
    con_efecto("eco") { nota(elegir(acorde_actual()) + 24, 0.5, 0.5, "campana") }
    esperar(elegir([0.5, 0.5, 1]))
}
`,
    reto: "Aquí no hay solución buena: ponle un bajo, cambia los acordes, quita lo que no te guste. Cuando la tengas, pulsa el botón rojo para grabarla.",
    solucion: `usar "ñ/música"

tempo(100)

constante acordes = [acorde(Re3, "menor"), acorde(La2, "menor"), acorde(Si2b, "mayor"), acorde(Do3, "mayor")]

función acorde_actual(): Lista<Número> { devolver acordes[(pulso() / 4).piso() % 4] }

en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    si uno_de_cada(4) {
        esperar(0.75)
        tocar(bombo, 0.6)
        esperar(0.25)
    } sino { esperar(1) }
}

en_vivo "fondo" {
    con_efecto("reverberación", 0.6) { nota(acorde_actual(), 4, 0.3, "órgano") }
    esperar(4)
}

en_vivo "bajo" {
    nota(acorde_actual()[0] - 12, 0.75, sinte: "bajo")
    esperar(elegir([1, 1, 0.5]))
}

en_vivo "melodía" {
    con_efecto("eco") { nota(elegir(acorde_actual()) + 24, 0.5, 0.5, "campana") }
    esperar(elegir([0.5, 0.5, 1]))
}
`,
  },
];
