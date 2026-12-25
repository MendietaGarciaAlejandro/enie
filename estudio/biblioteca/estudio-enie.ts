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
    volumen: Número
    lado: Número
    eco: Número
    reverberación: Número
    callada: Lógico
    // El canal por el que sale hacia otro programa o aparato, de 1 a 16. Con 0 suena aquí.
    midi: Número
    salida: Texto
}

exportar función bloque(suena: () => Nada, compás: Número = 1, dura: Número = 4): Bloque {
    si compás < 1 o no compás.es_entero() { lanzar "Un bloque empieza en un compás entero, y el primero es el 1" }
    si dura < 1 o no dura.es_entero() { lanzar "Un bloque dura compases enteros, y al menos uno" }
    devolver Bloque(suena, compás, dura)
}
// El volumen va de 0 a 2, el lado de -1 (izquierda) a 1 (derecha), y el eco y la reverberación de 0 a 1.
// Con midi: 1 la pista suena en otro programa, por ese canal: en la primera salida MIDI que haya, o en la que tenga ese nombre.
exportar función pista(
    nombre: Texto, bloques: Lista<Bloque>, volumen: Número = 1, lado: Número = 0, eco: Número = 0, reverberación: Número = 0, callada: Lógico = falso,
    midi: Número = 0, salida: Texto = "",
): Pista {
    si eco < 0 o eco > 1 o reverberación < 0 o reverberación > 1 { lanzar "El eco y la reverberación de una pista van de 0 a 1" }
    si midi < 0 o midi > 16 o no midi.es_entero() { lanzar "El canal MIDI de una pista va de 1 a 16, y con 0 suena aquí" }
    devolver Pista(nombre, bloques, volumen, lado, eco, reverberación, callada, midi, salida)
}

// Un ritmo dibujado: una fila por sonido, y en cada paso «x» (un golpe), «o» (uno suave) o «.» (nada).
exportar función rejilla(filas: Mapa<Texto>, paso: Número = 0.25) {
    variable pasos = 0
    para muestra, fila en filas { si fila.longitud() > pasos { pasos = fila.longitud() } }
    para i en 0..<pasos {
        para muestra, fila en filas {
            constante signo = si i < fila.longitud() entonces fila[i] sino "."
            si signo != "." {
                marcar_origen([(fila, i, i + 1)])
                según signo {
                    "x" => tocar(muestra)
                    "o" => tocar(muestra, 0.4)
                    sino => lanzar "En una rejilla, «{signo}» no es nada: cada paso es x, o, o un punto"
                }
            }
        }
        esperar(paso)
    }
}

// Una melodía dibujada: de cada nota, su altura, en qué pulso empieza (el primero es el 0) y cuántos dura.
// Puede llevar también su fuerza: 1 es lo normal, 0.5 la mitad y 1.5 un acento.
exportar función notas(lista: Lista<(Número, Número, Número, Número?)>, dura: Número = 4, sinte: Texto = "triángulo", volumen: Número = 0.7) {
    variable va = 0
    para (tono, pulso, largo, fuerza) en lista.ordenada(n => n[1]) {
        si pulso < dura {
            si pulso > va {
                esperar(pulso - va)
                va = pulso
            }
            nota(tono, largo, volumen * (fuerza ?? 1), sinte: sinte)
        }
    }
    si dura > va { esperar(dura - va) }
}

// Toca las pistas a la vez y, al llegar al final, vuelve a empezar. Los cambios entran al repetirse cada bloque.
// Los compases son de 4 pulsos si no se dice otra cosa: con pulsos: 3 es un vals.
exportar función canción(pistas: Lista<Pista>, pulsos: Número = 4) {
    pulsos_por_compás(pulsos)
    variable total = 0
    constante nombres: Lista<Texto> = []
    para p en pistas {
        si nombres.contiene(p.nombre) { lanzar "Hay dos pistas que se llaman «{p.nombre}»" }
        nombres.agregar(p.nombre)
        para b en p.bloques { si b.compás + b.dura - 1 > total { total = b.compás + b.dura - 1 } }
    }
    si total == 0 { devolver }
    constante compases = total
    // Al cambiar de compás mientras suena, lo que entra espera a que empiece uno de los nuevos.
    constante sobra = pulso() % pulsos
    si sobra > 0.001 y sobra < pulsos - 0.001 { esperar(pulsos - sobra) }
    para p en pistas {
        mezclar(p.nombre, si p.callada entonces 0 sino p.volumen, p.lado)
        en_vivo(p.nombre) { donde_toque(p) { seguir(p.bloques, compases, pulsos) } }
    }
}

función donde_toque(p: Pista, bloque: () => Nada) {
    si p.midi > 0 { con_midi(p.midi, si p.salida == "" entonces nulo sino p.salida) { bloque() } }
    sino { con_sala(p, bloque) }
}
función con_sala(p: Pista, bloque: () => Nada) {
    si p.reverberación > 0 { con_efecto("reverberación", 0.5, mezcla: p.reverberación) { con_eco(p.eco, bloque) } }
    sino { con_eco(p.eco, bloque) }
}
función con_eco(cuánto: Número, bloque: () => Nada) {
    si cuánto > 0 { con_efecto("eco", 0.45, mezcla: cuánto) { bloque() } } sino { bloque() }
}

// Los compases enteros que han pasado. Las cuentas con tercios pueden dejar un pulso un poquito corto.
función lugar_de(pulso: Número, pulsos: Número): Número { devolver (pulso / pulsos + 0.001).piso() }

// Lo que toque en el compás en que está, hasta que empiece otro.
función seguir(bloques: Lista<Bloque>, total: Número, pulsos: Número) {
    constante antes = pulso()
    constante van = lugar_de(antes, pulsos)
    constante lugar = van % total + 1
    constante b = bloques.buscar(b => lugar >= b.compás y lugar < b.compás + b.dura)
    si b != nulo {
        constante suena = b.suena
        // Si el bloque dura más que su hueco, se corta al acabar.
        durante((van + b.compás + b.dura - lugar) * pulsos - antes) { suena() }
    }
    // Se repite mientras quepa otra vez en el compás; si no cabe, espera al siguiente para no descolocarse.
    constante ha_durado = pulso() - antes
    constante falta = pulsos - pulso() % pulsos
    si ha_durado < 0.001 o (falta > 0.001 y falta < pulsos - 0.001 y ha_durado > falta + 0.001) { esperar(falta) }
}
`;
