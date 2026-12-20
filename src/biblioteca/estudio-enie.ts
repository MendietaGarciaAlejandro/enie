/** La biblioteca ñ/estudio, escrita en Ñ: canciones hechas con bloques, que son funciones normales puestas en pistas. */
export const ESTUDIO = String.raw`
exportar usar "ñ/música"

// Una función que suena, desde un compás y durante unos cuantos. Si dura menos, se repite.
exportar estructura Bloque {
    suena: () => Nada
    compás: Número
    dura: Número
}
exportar estructura Pista {
    nombre: Texto
    bloques: Lista<Bloque>
}

exportar función bloque(suena: () => Nada, compás: Número = 1, dura: Número = 4): Bloque {
    si compás < 1 o no compás.es_entero() { lanzar "Un bloque empieza en un compás entero, y el primero es el 1" }
    si dura < 1 o no dura.es_entero() { lanzar "Un bloque dura compases enteros, y al menos uno" }
    devolver Bloque(suena, compás, dura)
}
exportar función pista(nombre: Texto, bloques: Lista<Bloque>): Pista { devolver Pista(nombre, bloques) }

// Toca las pistas a la vez y, al llegar al final, vuelve a empezar. Los cambios entran al repetirse cada bloque.
exportar función canción(pistas: Lista<Pista>) {
    variable total = 0
    constante nombres: Lista<Texto> = []
    para p en pistas {
        si nombres.contiene(p.nombre) { lanzar "Hay dos pistas que se llaman «{p.nombre}»" }
        nombres.agregar(p.nombre)
        para b en p.bloques { si b.compás + b.dura - 1 > total { total = b.compás + b.dura - 1 } }
    }
    si total == 0 { devolver }
    constante compases = total
    para p en pistas { en_vivo(p.nombre) { seguir(p.bloques, compases) } }
}

// Lo que toque en el compás en que está, hasta que empiece otro.
función seguir(bloques: Lista<Bloque>, total: Número) {
    constante antes = pulso()
    constante lugar = (antes / 4 + 0.001).piso() % total + 1
    constante b = bloques.buscar(b => lugar >= b.compás y lugar < b.compás + b.dura)
    si b != nulo {
        constante suena = b.suena
        suena()
    }
    // Se repite mientras quepa otra vez en el compás; si no cabe, espera al siguiente para no descolocarse.
    constante ha_durado = pulso() - antes
    constante falta = 4 - pulso() % 4
    si ha_durado < 0.001 o (falta > 0.001 y falta < 3.999 y ha_durado > falta + 0.001) { esperar(falta) }
}
`;
