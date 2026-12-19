/** La biblioteca ñ/midi. Lo que habla con los aparatos está en JavaScript (ñ/motor_midi, en midi.ts). */
export const MIDI = String.raw`
exportar usar "ñ/patrones"
exportar usar "ñ/motor_midi"

función falta_golpe(muestra: Texto): Número { lanzar "«{muestra}» no tiene una nota MIDI" }
// Qué nota es cada percusión en casi todos los aparatos, que suelen tocarlas en el canal 10.
exportar función nota_de_golpe(muestra: Texto): Número {
    constante n: Número? = según muestra {
        "bombo", "bombo_grave" => 36
        "aro" => 37
        "caja" => 38
        "palmas" => 39
        "charles" => 42
        "tom" => 45
        "charles_abierto" => 46
        "platillo" => 49
        "cencerro" => 56
        "conga" => 63
        "maraca" => 70
        "claves" => 75
        sino => nulo
    }
    devolver n ?? falta_golpe(muestra)
}

// Marca el tempo a otro aparato o programa: 24 avisos por pulso.
exportar función mandar_reloj(salida: Texto? = nulo) {
    en_vivo "reloj MIDI" {
        si vuelta() == 0 { mandar_midi([250], salida) }
        repetir 24 veces {
            mandar_midi([248], salida)
            esperar(1 / 24)
        }
    }
}

exportar ampliar Patrón<Sonido> {
    // En vez de sonar aquí, se toca en un aparato o en otro programa.
    función por_midi(canal: Número = 1, salida: Texto? = nulo): Patrón<Sonido> {
        devolver este.con(s => {
            constante c = s.copia()
            c.por = (x, pulsos) => {
                constante muestra = x.muestra
                constante tono = si muestra == nulo entonces x.tono sino nota_de_golpe(muestra)
                midi(tono, pulsos * x.largo, x.volumen, canal, salida)
            }
            devolver c
        })
    }
}
`;
