/**
 * La biblioteca ñ/música. Lo que necesita un reloj o hacer sonido está en JavaScript (ñ/motor, en
 * musica.ts); todo lo demás se escribe aquí, en Ñ.
 */
export const MUSICA = String.raw`
exportar usar "ñ/motor"

exportar ampliar<T> Lista<T> {
    // La lista como un círculo: tras el último viene otra vez el primero, y antes del primero, el último.
    función circular(posición: Número): T {
        constante n = este.longitud()
        si n == 0 { lanzar "La lista está vacía" }
        devolver este[((posición.piso() % n) + n) % n]
    }
    // Cada vez que se llama da el siguiente. Con un nombre, lleva una cuenta aparte.
    función turno(cuenta: Texto = ""): T { devolver este.circular(contador(cuenta)) }

    // [1, 2, 3] girada una vez es [2, 3, 1].
    función girada(pasos: Número = 1): Lista<T> {
        devolver (0..<este.longitud()).mapear(i => este.circular(i + pasos))
    }
    // [1, 2, 3] → [1, 2, 3, 2, 1]
    función espejo(): Lista<T> { devolver este + este.parte(0, -1).invertida() }
    // [1, 2] estirada 3 veces es [1, 1, 1, 2, 2, 2].
    función estirada(veces: Número): Lista<T> {
        devolver (0..<este.longitud() * veces).mapear(i => este[(i / veces).piso()])
    }
    función barajada(): Lista<T> {
        constante r = este + []
        variable i = r.longitud() - 1
        mientras i > 0 {
            constante j = elegir(0..i)
            constante x = r[i]
            r[i] = r[j]
            r[j] = x
            i -= 1
        }
        devolver r
    }
}

// Golpes repartidos lo más separados posible: repartir(3, 8) es x··x··x·
exportar función repartir(golpes: Número, pasos: Número, girar: Número = 0): Lista<Lógico> {
    si golpes < 0 o pasos < 1 o golpes > pasos { lanzar "No se pueden repartir {golpes} golpes en {pasos} pasos" }
    devolver (0..<pasos).mapear(i => (i * golpes) % pasos < golpes).girada(girar)
}

// Cierto una de cada tantas veces, al azar.
exportar función uno_de_cada(veces: Número): Lógico { devolver elegir(1..veces) == 1 }

// Pasos iguales de un valor a otro, los dos incluidos: línea(0, 1, 5) es [0, 0.25, 0.5, 0.75, 1].
exportar función línea(desde_: Número, hasta: Número, pasos: Número): Lista<Número> {
    si pasos < 2 { lanzar "Una línea necesita al menos 2 pasos" }
    devolver (0..<pasos).mapear(i => desde_ + (hasta - desde_) * i / (pasos - 1))
}

// Toca las notas una detrás de otra y espera al final. Si hay menos tiempos que notas, se repiten; un nulo es un silencio.
exportar función melodía(
    tonos: Lista<Cualquiera>, tiempos: Lista<Número> = [1], volumen: Número = 0.7, sinte: Texto = "triángulo", largo: Número = 1
) {
    variable i = 0
    para t en tonos {
        constante dura = tiempos.circular(i)
        nota(t, dura * largo, volumen, sinte)
        esperar(dura)
        i += 1
    }
}
`;
