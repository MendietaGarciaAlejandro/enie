export const EJEMPLOS: Record<string, string> = {
  "Primer ritmo": `usar "ñ/música"

tempo(120)

// Cambia algo y vuelve a ejecutarlo (Ctrl + Intro) sin parar la música.
// ¿Es tu primera vez? Pulsa «Aprender», aquí arriba.
en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    esperar(1)
}

en_vivo "charles" {
    esperar(0.5)
    tocar(charles)
    esperar(0.5)
}

en_vivo "melodía" {
    nota(elegir([Do4, Mi4, Sol4, La4]), duración: 0.5)
    esperar(0.5)
}
`,
  "Noche en Granada": `usar "ñ/música"
usar "ñ/matemáticas"

tempo(96)

constante modo = escala(Mi3, "flamenca", octavas: 2)
constante bajos = [La2, Sol2, Fa2, Mi2]

en_vivo "palmas" {
    para golpe en [1, 0.4, 0.7, 0.4] {
        tocar(palmas, golpe * 0.5)
        esperar(0.5)
    }
}

en_vivo "bajo" {
    constante raíz = bajos[vuelta() % 4]
    nota(raíz, 1.5, sinte: "bajo")
    esperar(1.5)
    nota(raíz + 12, 0.5, 0.5, "bajo")
    esperar(2.5)
}

// La melodía pasea por la escala, subiendo o bajando un poco cada vez.
variable paso = 7
en_vivo "melodía" {
    paso = máximo(0, mínimo(modo.longitud() - 1, paso + azar_entero(-2, 2)))
    nota(modo[paso], 0.8, sinte: "campana")
    esperar(elegir([0.5, 0.5, 0.25, 1]))
}
`,
  "Efectos": `usar "ñ/música"

tempo(110)

// Los bloques con_efecto se pueden poner uno dentro de otro,
// dentro de un bucle o alrededor de él.
con_efecto("reverberación", 0.6) {
    en_vivo "campanas" {
        con_efecto("eco", pulsos: 0.75) {
            nota(elegir(escala(La4, "pentatónica_menor")), 0.5, sinte: "campana")
            esperar(elegir([0.5, 1, 1.5]))
        }
    }
}

// El filtro se abre un poco en cada vuelta.
en_vivo "bajo" {
    constante cierre = [0.8, 0.65, 0.5, 0.35][vuelta() % 4]
    con_efecto("paso_bajo", cierre) {
        para n en [La2, La2, Do3, Sol2] {
            nota(n, 0.5, sinte: "sierra")
            esperar(0.5)
        }
    }
}

// Una muestra a otra velocidad cambia de tono, y en negativo va al revés.
en_vivo "ritmo" {
    tocar(bombo)
    esperar(1)
    tocar(caja, velocidad: 0.8)
    tocar(platillo, 0.3, velocidad: -2)
    esperar(1)
}

// La puerta corta un acorde largo a ritmo, y cada efecto tiene sus propios ajustes.
con_efecto("ping", 0.5, pulsos: 0.75, corte: 2500) {
    en_vivo "acorde" {
        con_efecto("puerta", 1, pulsos: 0.5, ancho: 0.35) {
            nota(acorde(La3, "menor7"), 3.5, 0.3, "supersierra")
            esperar(4)
        }
    }
}
`,
  "Banda": `// Una banda que se escucha: la batería marca los cambios y los demás la siguen.
usar "ñ/música"

tempo(112)

// Cambia este número para oír otra versión. Con el mismo, suena siempre igual.
semilla(7)

constante acordes = [
    acorde(La3, "menor"),
    acorde(Fa3),
    acorde(Do4),
    acorde(Sol3),
]

en_vivo "batería" {
    // Cada cuatro pulsos avisa de qué acorde toca.
    avisar("cambio", vuelta() % acordes.longitud())
    para golpe en repartir(5, 8) {
        si golpe { tocar(bombo, 0.8) } sino { tocar(charles, 0.5) }
        esperar(0.5)
    }
}

en_vivo "piano" {
    constante cuál: Número = esperar_a("cambio")
    nota(acordes[cuál], 3.5, 0.4)
}

en_vivo "arpegio" {
    constante cuál: Número = esperar_a("cambio")
    para n en acordes[cuál].espejo().estirada(2).barajada().parte(0, 8) {
        nota(n + 12, 0.4, sinte: "campana")
        esperar(0.4)
    }
}

en_vivo "bajo" {
    // Cada turno da la nota siguiente, y al acabar vuelve a empezar.
    nota([La2, Fa2, Do2, Sol2].turno(), 1.5, sinte: "bajo")
    esperar(4)
}
`,
  "Patrones": `// Música con patrones: en vez de decir cuándo suena cada nota, se describe el conjunto
// y se transforma. Cambia algo y vuelve a ejecutarlo (Ctrl + Intro) sin parar.
usar "ñ/patrones"

tempo(124)

// Una lista se reparte en un ciclo de cuatro pulsos. Una lista dentro de otra comparte su hueco.
sonar("batería", apilar([
    golpes([bombo, caja, [bombo, bombo], caja]),
    golpes(charles).rápido(8).volumen([0.5, 0.25]).aclarado(0.2),
    golpes(aro).euclides(3, 8, 2).volumen(0.4),
]))

constante frase = notas([La3, [Do4, Mi4], nulo, Sol4])

// Cada cuatro ciclos, la frase suena al revés. Una copia más aguda la sigue de cerca.
sonar("melodía", frase
    .cada(4, p => p.al_revés())
    .desfasado(0.125, p => p.subir(12).volumen(0.25))
    .sinte("campana")
    .efecto("eco", 0.4))

// El volumen sube y baja con una onda que tarda cuatro ciclos en dar la vuelta.
sonar("bajo", notas([La2, La2, Fa2, Sol2])
    .euclides(5, 8)
    .largo(0.6)
    .sinte("bajo")
    .volumen(onda_seno.lento(4).en_rango(0.3, 0.8)))
`,
  "Notación breve": `// La notación breve: un ritmo o una melodía en un texto.
//   [a b]  comparten un hueco      ~ o -   silencio         a*2    dos veces más rápido
//   <a b>  uno en cada ciclo       a _     dura el doble    a!2    se repite
//   a, b   suenan a la vez         a?      a veces          a(3,8) ritmo euclidiano
usar "ñ/patrones"

tempo(118)

sonar("batería", golpes("bombo caja [bombo bombo] caja, charles*8, ~ ~ ~ palmas?"))

// Los acordes cambian en cada ciclo.
sonar("acordes", acordes("<la3:menor fa3 do4 sol3>")
    .volumen(0.35)
    .efecto("reverberación", 0.5))

// Los grados de una escala: 0 es la primera nota, y 7, la primera de la octava siguiente.
sonar("melodía", grados("0 [2 4] <7 6 5 4> ~", escala(La4, "menor"))
    .cada(4, p => p.rápido(2))
    .sinte("campana")
    .efecto("eco", 0.4))

sonar("bajo", notas("<la2 fa2 do3 sol2>(5,8)")
    .largo(0.6)
    .sinte("bajo"))
`,
  "Sonidos": `// Cada nota se puede moldear: cómo entra, cómo se apaga, cuánto brilla y por qué lado suena.
usar "ñ/patrones"

tempo(112)

sonar("batería", golpes("bombo_grave ~ [~ bombo_grave] ~, ~ palmas ~ palmas, maraca*8")
    .lado("0 0.4 0 -0.4"))

// El corte sube y baja poco a poco: abre y cierra el sonido.
sonar("ácido", notas("la1 [la1 la2] <do2 mi2> [sol1 la1]")
    .rápido(2)
    .sinte("ácido")
    .volumen(0.5)
    .resonancia(0.6)
    .corte(onda_seno.lento(8).en_rango(250, 2500)))

sonar("colchón", acordes("<la3:menor fa3 do4 sol3>")
    .sinte("colchón")
    .volumen(0.3)
    .efecto("fase", 0.6))

// El original por la izquierda y, por la derecha, una octava más arriba.
sonar("piano", grados("0 ~ [4 2] ~ 7 [~ 5] 4 ~", escala(La4, "menor"))
    .a_los_lados(p => p.subir(12))
    .sinte("eléctrico")
    .volumen(0.4)
    .efecto("eco", 0.4))
`,
  "Cambios en vivo": `// Lo que ya suena se puede cambiar: una nota que se desliza, un filtro que se abre…
usar "ñ/música"

tempo(110)

// Una sola nota larga que va cambiando de tono, sin volver a empezar.
en_vivo "sirena" {
    constante n = nota(La2, 8, 0.5, "supersierra", corte: 400)
    esperar(2)
    n.cambiar(tono: Mi3, corte: 3000, durante: 2)
    esperar(4)
    n.cambiar(tono: La1, volumen: 0.2, durante: 1.5)
    esperar(2)
}

// El bloque recibe su efecto, y otro bucle lo mueve.
con_efecto("paso_bajo", corte: 300, resonancia: 0.6) { filtro =>
    en_vivo "arpegio" {
        nota(acorde(La3, "menor7").turno(), 0.4, sinte: "pulso")
        esperar(0.25)
    }
    en_vivo "mano" {
        filtro.cambiar(corte: 5000, durante: 8)
        esperar(8)
        filtro.cambiar(corte: 300, durante: 8)
        esperar(8)
    }
}

en_vivo "batería" {
    tocar(bombo_grave)
    esperar(1)
    tocar(palmas, 0.6)
    esperar(0.5)
    // El platillo se frena, como un disco que se para.
    si uno_de_cada(4) { tocar(platillo, 0.4).cambiar(velocidad: 0.2, durante: 1) }
    esperar(0.5)
}
`,
  "Muestras": `// Una muestra se puede cortar, reordenar y estirar. Con un sonido tuyo, cambia "bateria_120" por su nombre.
usar "ñ/patrones"

// El tempo no es el de la muestra: encajado() la ajusta sin cambiar su tono.
tempo(98)

// Cortada en ocho trozos y en otro orden. De vez en cuando, alguno se repite.
sonar("batería", trozos("bateria_120", 8, "0 1 <2 [2 2]> 3 4 <5 0> 6 [7 7]?0.3")
    .encajado())

// La misma, al doble de lenta, una octava más grave y muy al fondo.
sonar("fondo", golpes("bateria_120")
    .lento(2)
    .encajado()
    .subir(-12)
    .corte(600)
    .volumen(0.5)
    .efecto("reverberación", 0.7))

sonar("bajo", notas("<la1 fa1>(3,8)")
    .sinte("sub"))

sonar("acordes", acordes("<la3:menor7 fa3:mayor7>")
    .sinte("eléctrico")
    .volumen(0.35)
    .efecto("coro"))
`,
  "MIDI": `// MIDI: toca otros aparatos y programas, o usa tu teclado para tocar aquí.
usar "ñ/midi"

tempo(100)
mostrar("Salidas: {salidas_midi()}")
mostrar("Entradas: {entradas_midi()}")

// Tu teclado: cada tecla suena mientras la tienes pulsada. El mando 74 abre el filtro.
teclado { tono, fuerza =>
    nota(tono, volumen: fuerza, sinte: "supersierra", corte: 400 + control(74, 0.4) * 6000)
}

// Esto no suena en Ñ: va a la primera salida, si hay algún aparato o programa conectado.
si no salidas_midi().está_vacía() {
    sonar("piano", notas("<[la3,do4,mi4] [fa3,la3,do4]>(3,8)")
        .por_midi(1))
    sonar("percusión", golpes("bombo palmas [~ bombo] palmas, charles*8")
        .volumen(0.5)
        .por_midi(10))
}

sonar("bajo", notas("<la1 fa1>*2")
    .sinte("sub"))
`,
  "Pieza: Marea": `// Marea: una pieza entera con bucles, que dura casi minuto y medio y vuelve a empezar.
// Un bucle dirige, y los demás se apuntan según la parte en que está la canción.
usar "ñ/música"

tempo(104)
semilla(21)

enumeración Parte { Calma, Sube, Arriba, Baja }

constante CANCIÓN = [(Parte.Calma, 8), (Parte.Sube, 8), (Parte.Arriba, 16), (Parte.Baja, 4)]
constante ACORDES = [
    acorde(Re3, "menor9"),
    acorde(La2, "menor7", 1),
    acorde(Si2b, "mayor9"),
    acorde(Do3, "sus2", 1),
]

// ── Quien dirige: en cada compás dice el acorde y la parte ──
variable parte = Parte.Calma

en_vivo "director" {
    para (cuál, compases) en CANCIÓN {
        parte = cuál
        repetir compases veces {
            avisar("compás", ACORDES.turno())
            esperar(4)
        }
    }
}

función hay_ritmo(): Lógico { devolver parte == Parte.Arriba o parte == Parte.Sube }

// ── El mar ──
con_efecto("paso_bajo", corte: 400) { olas =>
    en_vivo "mar" {
        nota(Do5, 16, 0.25, "ruido", ataque: 4, relajación: 6)
        olas.cambiar(corte: 2200, durante: 7)
        esperar(8)
        olas.cambiar(corte: 350, durante: 7)
        esperar(8)
    }
}

// ── Los acordes, que se abren cuando la canción sube ──
con_efecto("reverberación", 0.8, corte: 5000) {
    en_vivo "acordes" {
        constante a: Lista<Número> = esperar_a("compás")
        constante brillo = según parte {
            Calma => 600
            Sube => 1400
            Arriba => 3500
            Baja => 900
        }
        constante suena = nota(a, 4, 0.22, "supersierra", ataque: 0.6, relajación: 1.5, corte: brillo)
        si parte == Parte.Sube { suena.cambiar(corte: brillo * 2.5, durante: 4) }
    }
}

// ── La melodía: frases cortas al azar, siempre las mismas con la misma semilla ──
constante ESCALA = escala(Re4, "pentatónica_menor", octavas: 2)
con_efecto("ping", 0.55, pulsos: 0.75, corte: 3500) {
    en_vivo "melodía" {
        esperar_a("compás")
        si parte == Parte.Baja o uno_de_cada(4) { devolver }
        constante inicio = elegir(0..5)
        constante frase = [0, 2, 1, 3, 4].barajada().mapear(i => ESCALA.circular(inicio + i))
        melodía(frase, [0.5, 0.25, 0.25, 0.5, 1], volumen: 0.45, sinte: "marimba")
    }
}

en_vivo "bajo" {
    constante a: Lista<Número> = esperar_a("compás")
    si parte == Parte.Calma { devolver }
    constante raíz = a[0] - 12
    para golpe en repartir(5, 16, girar: 2) {
        si golpe { nota(raíz, 0.3, 0.6, "ácido", corte: 220, resonancia: 0.35, barrido: 2.5, caída: 0.18) }
        esperar(0.2475)
    }
}

// ── La percusión ──
en_vivo "bombo" {
    si parte == Parte.Arriba { tocar(bombo_grave, 0.9) }
    esperar(1)
}
en_vivo "palmas" {
    esperar(1)
    si hay_ritmo() { tocar(palmas, 0.5, lado: 0.2) }
    esperar(1)
}
en_vivo "charles" {
    // Cada vez más fuerte mientras sube.
    para v en línea(0.1, 0.45, 8) {
        si parte == Parte.Sube { tocar(charles, v) }
        si parte == Parte.Arriba { tocar(elegir([charles, charles, charles_abierto]), 0.3, lado: elegir([-0.4, 0.4])) }
        esperar(0.5)
    }
}
`,
  "Pieza: Tranvía": `// Tranvía: una pieza entera con patrones. Primero se describe cada instrumento, y al final,
// cuándo entra cada uno.
usar "ñ/patrones"

tempo(126)

constante bombos = golpes("bombo_grave*4")
constante palmadas = golpes("~ palmas ~ palmas").volumen(0.6)
constante platos = golpes("charles*16")
    .volumen("0.5 0.2 0.35 0.2")
    .lado(onda_suave.rápido(2).en_rango(-0.5, 0.5))
    .aclarado(0.15)
constante batería = trozos("bateria_120", 8, "0 1 2 3 4 5 6 7")
    .encajado()
    .por_partes(4, p => p.redoblado(2))
    .volumen(0.5)

// El bajo: cada nota abre el filtro y lo cierra, y la mano lo va moviendo.
constante bajo = notas("<[la1 ~ la1 la2] [fa1 ~ fa1 fa2] [do2 ~ do2 do3] [sol1 ~ sol1 sol2]>")
    .rápido(2)
    .sinte("ácido")
    .largo(0.7)
    .corte(onda_seno.lento(8).en_rango(200, 900))
    .resonancia(0.5)
    .barrido(2)
    .caída(0.15)
    .volumen(0.55)

constante armonía = acordes("<la3:menor7 fa3:mayor7 do3:mayor9:1 sol3:sus2>")

// Con el sonido «bombeado»: baja con cada bombo y vuelve a subir.
constante colchón = armonía
    .sinte("colchón")
    .volumen(0.3)
    .efecto("trémolo", 0.8, pulsos: 1, onda: "sierra")

// El mismo acorde, nota a nota.
constante arpegio = armonía
    .subir(12)
    .arpegiado("0 2 1 3 2 4 3 1")
    .rápido(2)
    .sinte("pulso")
    .largo(0.5)
    .volumen("0.35 0.2 0.28 0.2")
    .cada(4, p => p.al_revés())
    .a_los_lados(p => p.desplazado(0.0625))
    .efecto("ping", 0.5, pulsos: 0.75)

constante canto = grados("<[7 ~ 9 8] [~ 5 7 ~] [4 5 7 [9 11]] ~>", escala(La4, "menor"))
    .sinte("voz")
    .vibrato(0.15)
    .relajación(0.6)
    .desfasado(0.125, p => p.volumen(0.2).subir(12))
    .efecto("reverberación", 0.7)

// ── El arreglo: cuántos ciclos dura cada parte y qué suena ──
sonar("tranvía", arreglo([
    (4, apilar([colchón, platos])),
    (4, apilar([colchón, platos, bajo, palmadas])),
    (8, apilar([bombos, palmadas, platos, bajo, arpegio, colchón])),
    (4, apilar([colchón, canto, batería])),
    (8, apilar([bombos, batería, bajo, arpegio, canto, colchón])),
    (2, apilar([arpegio, colchón])),
]))
`,
  "Solo lenguaje": `// Ñ también sirve para todo lo demás.
estructura Producto {
    nombre: Texto
    precio: Decimal
    unidades: Número = 1

    función total(): Decimal {
        devolver este.precio * Decimal(este.unidades)
    }
}

constante carrito = [
    Producto("Piña", 2.35, 2),
    Producto("Cuaderno", 0.1, 3),
    Producto("Micrófono", 89.90),
]

para p en carrito.ordenada(p => p.nombre) {
    mostrar("{p.nombre.rellenar(12)} {p.total()} €")
}

constante suma = carrito.mapear(p => p.total()).sumar()
mostrar("Total con IVA: {(suma * 1.21).redondear(2)} €")
`,
};
