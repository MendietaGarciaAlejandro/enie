/**
 * La biblioteca ñ/patrones, escrita en Ñ. La idea viene de TidalCycles y Strudel: un patrón es una
 * función que, para un trozo de tiempo, dice qué suena. Transformarlo es crear otra función, así
 * que nada se calcula hasta que le toca sonar. El código es propio: de esos proyectos no hay nada copiado.
 */
export const PATRONES = String.raw`
exportar usar "ñ/música"
usar "ñ/matemáticas" como mate

// El tiempo se cuenta en partes enteras de un ciclo, para que dividirlo entre 2, 3, 5, 7 u 11 sea exacto.
constante CICLO = 26611200

función entero(t: Número): Número { devolver (t + 0.5).piso() }
función mayor(a: Número, b: Número): Número { devolver si a > b entonces a sino b }
función menor(a: Número, b: Número): Número { devolver si a < b entonces a sino b }
// Siempre el mismo número entre 0 y 1 para el mismo momento.
función azar_en(t: Número, variante: Número): Número {
    constante x = mate.seno(t / CICLO * 12.9898 + variante * 78.233 + 1) * 43758.5453
    devolver x - x.piso()
}
// Separa un trozo de tiempo donde cambia de ciclo.
función por_ciclos(desde: Número, hasta: Número): Lista<(Número, Número)> {
    constante r: Lista<(Número, Número)> = []
    variable a = desde
    mientras a < hasta {
        constante b = menor(hasta, ((a / CICLO).piso() + 1) * CICLO)
        r.agregar((a, b))
        a = b
    }
    devolver r
}

// Algo que ocurre entre inicio y fin. De ello, la consulta solo abarca lo que va de desde a hasta.
exportar estructura Evento<T> {
    valor: T
    inicio: Número
    fin: Número
    desde: Número
    hasta: Número
    // Una señal continua no empieza en ningún momento: solo tiene un valor en cada uno.
    continuo: Lógico = falso

    función empieza(): Lógico { devolver no este.continuo y este.inicio == este.desde }
    función con_valor<U>(valor: U): Evento<U> {
        devolver Evento(valor, este.inicio, este.fin, este.desde, este.hasta, este.continuo)
    }
    función mover(f: (Número) => Número): Evento<T> {
        devolver Evento(este.valor, f(este.inicio), f(este.fin), f(este.desde), f(este.hasta), este.continuo)
    }
}

exportar estructura Patrón<T> {
    consultar: (Número, Número) => Lista<Evento<T>>

    // Lo que empieza en un ciclo: cuándo, cuánto dura y su valor. Los tiempos, en ciclos.
    función eventos(ciclo: Número = 0): Lista<(Número, Número, T)> {
        constante a = ciclo * CICLO
        devolver este.consultar(a, a + CICLO)
            .filtrar(e => e.empieza())
            .ordenada(e => e.inicio)
            .mapear(e => ((e.inicio - a) / CICLO, (e.fin - e.inicio) / CICLO, e.valor))
    }

    // ── Los valores ──

    función con<U>(f: (T) => U): Patrón<U> {
        devolver Patrón((a, b) => este.consultar(a, b).mapear(e => e.con_valor(f(e.valor))))
    }
    función filtrar(f: (T) => Lógico): Patrón<T> {
        devolver Patrón((a, b) => este.consultar(a, b).filtrar(e => f(e.valor)))
    }
    // El ritmo es el de este patrón; del otro se toma lo que vale cuando empieza cada evento.
    función combinar<U, V>(otro: Patrón<U>, f: (T, U) => V): Patrón<V> {
        devolver Patrón((a, b) => {
            constante r: Lista<Evento<V>> = []
            para e en este.consultar(a, b) {
                constante t = si e.continuo entonces e.desde sino e.inicio
                para o en otro.consultar(t, t + 1) { r.agregar(e.con_valor(f(e.valor, o.valor))) }
            }
            devolver r
        })
    }

    // ── El tiempo ──

    función con_tiempo(ida: (Número) => Número, vuelta: (Número) => Número): Patrón<T> {
        devolver Patrón((a, b) => este.consultar(ida(a), ida(b)).mapear(e => e.mover(vuelta)).filtrar(e => e.desde < e.hasta))
    }
    función rápido(veces: Número): Patrón<T> {
        si veces <= 0 { lanzar "La velocidad de un patrón tiene que ser mayor que 0" }
        devolver este.con_tiempo(t => entero(t * veces), t => entero(t / veces))
    }
    función lento(veces: Número): Patrón<T> {
        si veces <= 0 { lanzar "La velocidad de un patrón tiene que ser mayor que 0" }
        devolver este.con_tiempo(t => entero(t / veces), t => entero(t * veces))
    }
    // Más tarde; con un número negativo, antes.
    función desplazado(ciclos: Número): Patrón<T> {
        constante d = entero(ciclos * CICLO)
        devolver este.con_tiempo(t => t - d, t => t + d)
    }
    función al_revés(): Patrón<T> {
        devolver Patrón((a, b) => {
            constante r: Lista<Evento<T>> = []
            para (desde, hasta) en por_ciclos(a, b) {
                // Dar la vuelta a un ciclo: lo que está a x del principio pasa a estar a x del final.
                constante eje = (2 * (desde / CICLO).piso() + 1) * CICLO
                para e en este.consultar(eje - hasta, eje - desde) {
                    r.agregar(Evento(e.valor, eje - e.fin, eje - e.inicio, eje - e.hasta, eje - e.desde, e.continuo))
                }
            }
            devolver r
        })
    }
    // Todo el ciclo dentro de un trozo: comprimido(0, 0.5) lo toca en la primera mitad y calla en la otra.
    función comprimido(principio: Número, final: Número): Patrón<T> {
        si principio < 0 o final > 1 o principio >= final { lanzar "El trozo tiene que estar entre 0 y 1" }
        constante p = entero(principio * CICLO)
        constante parte = final - principio
        devolver Patrón((a, b) => {
            constante r: Lista<Evento<T>> = []
            para (desde, hasta) en por_ciclos(a, b) {
                constante c = (desde / CICLO).piso() * CICLO
                constante x = mayor(c, entero((desde - c - p) / parte) + c)
                constante y = menor(c + CICLO, entero((hasta - c - p) / parte) + c)
                si x < y {
                    para e en este.consultar(x, y) { r.agregar(e.mover(t => c + p + entero((t - c) * parte))) }
                }
            }
            devolver r
        })
    }

    // ── Cambiar según el ciclo ──

    // Uno de cada tantos ciclos, transformado.
    función cada(ciclos: Número, f: (Patrón<T>) => Patrón<T>): Patrón<T> {
        constante otro = f(este)
        devolver según_ciclo(c => si c % ciclos == 0 entonces otro sino este)
    }
    // Un ciclo del derecho y otro del revés.
    función palíndromo(): Patrón<T> {
        constante otro = este.al_revés()
        devolver según_ciclo(c => si c % 2 == 0 entonces este sino otro)
    }
    // En cada ciclo empieza un trozo más adelante.
    función iterado(trozos: Número): Patrón<T> {
        devolver según_ciclo(c => este.desplazado(-(c % trozos) / trozos))
    }

    // ── El ritmo ──

    // Suena donde el ritmo dice verdadero.
    función con_ritmo(ritmo: Patrón<Lógico>): Patrón<T> {
        devolver ritmo.filtrar(x => x).combinar(este, (_, v) => v)
    }
    función euclides(golpes: Número, pasos: Número, girar: Número = 0): Patrón<T> {
        devolver este.con_ritmo(pasos_de(repartir(golpes, pasos, girar)))
    }
    // Deja sonar lo que empieza mientras la máscara dice verdadero.
    función enmascarado(máscara: Patrón<Lógico>): Patrón<T> {
        devolver este.combinar(máscara, (v, pasa) => (v, pasa)).filtrar((_, pasa) => pasa).con((v, _) => v)
    }
    // Cada evento, varias veces en el mismo hueco.
    función redoblado(veces: Número): Patrón<T> {
        devolver Patrón((a, b) => {
            constante r: Lista<Evento<T>> = []
            para e en este.consultar(a, b) {
                constante largo = e.fin - e.inicio
                para i en 0..<veces {
                    constante x = e.inicio + entero(largo * i / veces)
                    constante y = e.inicio + entero(largo * (i + 1) / veces)
                    si x < e.hasta y y > e.desde { r.agregar(Evento(e.valor, x, y, mayor(x, e.desde), menor(y, e.hasta))) }
                }
            }
            devolver r
        })
    }
    // Una señal continua, convertida en pasos.
    función segmentado(pasos: Número): Patrón<T> { devolver este.con_ritmo(puro(verdadero).rápido(pasos)) }

    // ── Juntar y el azar ──

    función junto_a(otro: Patrón<T>): Patrón<T> { devolver apilar([este, otro]) }
    // El original y, un poco después, una copia transformada.
    función desfasado(ciclos: Número, f: (Patrón<T>) => Patrón<T>): Patrón<T> {
        devolver apilar([este, f(este.desplazado(ciclos))])
    }
    función sorteado(probabilidad: Número, dentro: Lógico, variante: Número): Patrón<T> {
        devolver Patrón((a, b) => este.consultar(a, b).filtrar(e => (azar_en(e.inicio, variante) < probabilidad) == dentro))
    }
    // Quita eventos al azar, siempre los mismos.
    función aclarado(probabilidad: Número = 0.5, variante: Número = 0): Patrón<T> {
        devolver este.sorteado(probabilidad, falso, variante)
    }
    // Transforma solo algunos eventos, al azar.
    función a_veces(f: (Patrón<T>) => Patrón<T>, probabilidad: Número = 0.5, variante: Número = 1): Patrón<T> {
        devolver apilar([este.sorteado(probabilidad, falso, variante), f(este.sorteado(probabilidad, verdadero, variante))])
    }
}

// ── Crear patrones ─────────────────────────────────

exportar función silencio<T>(): Patrón<T> { devolver Patrón((_, _2) => []) }

// Los valores de la lista, repartidos en un ciclo.
exportar función pasos_de<T>(valores: Lista<T>): Patrón<T> {
    constante n = valores.longitud()
    devolver Patrón((a, b) => {
        constante r: Lista<Evento<T>> = []
        para (desde, hasta) en por_ciclos(a, b) {
            constante c = (desde / CICLO).piso() * CICLO
            constante primero = ((desde - c) * n / CICLO).piso()
            para i en mayor(0, primero - 1)..<n {
                constante x = c + entero(i * CICLO / n)
                constante y = c + entero((i + 1) * CICLO / n)
                si x >= hasta { romper }
                si y > desde { r.agregar(Evento(valores[i], x, y, mayor(x, desde), menor(y, hasta))) }
            }
        }
        devolver r
    })
}
// Un valor por ciclo.
exportar función puro<T>(valor: T): Patrón<T> { devolver pasos_de([valor]) }

// Un patrón distinto según el número de ciclo.
exportar función según_ciclo<T>(elegir_patrón: (Número) => Patrón<T>): Patrón<T> {
    devolver Patrón((a, b) => {
        constante r: Lista<Evento<T>> = []
        para (desde, hasta) en por_ciclos(a, b) {
            para e en elegir_patrón((desde / CICLO).piso()).consultar(desde, hasta) { r.agregar(e) }
        }
        devolver r
    })
}
// Todos a la vez.
exportar función apilar<T>(patrones: Lista<Patrón<T>>): Patrón<T> {
    devolver Patrón((a, b) => {
        constante r: Lista<Evento<T>> = []
        para p en patrones {
            para e en p.consultar(a, b) { r.agregar(e) }
        }
        devolver r
    })
}
// Un ciclo de cada uno, por turnos.
exportar función alternar<T>(patrones: Lista<Patrón<T>>): Patrón<T> {
    constante n = patrones.longitud()
    si n == 0 { devolver silencio() }
    // Cada patrón avanza un ciclo cuando le toca, sin saltarse los demás.
    devolver según_ciclo(c => patrones.circular(c).desplazado(c - (c / n).piso()))
}
// Uno detrás de otro, todos en el mismo ciclo.
exportar función seguidos<T>(patrones: Lista<Patrón<T>>): Patrón<T> {
    si patrones.está_vacía() { devolver silencio() }
    devolver alternar(patrones).rápido(patrones.longitud())
}

// ── Señales: valores que cambian sin parar ─────────

// La función recibe el tiempo en ciclos.
exportar función señal<T>(f: (Número) => T): Patrón<T> {
    devolver Patrón((a, b) => [Evento(f(a / CICLO), a, b, a, b, verdadero)])
}
// Todas van de 0 a 1 y dan una vuelta por ciclo.
exportar constante onda_seno: Patrón<Número> = señal(t => 0.5 + mate.seno(t * 2 * mate.PI) / 2)
exportar constante onda_sierra: Patrón<Número> = señal(t => t - t.piso())
exportar constante onda_triángulo: Patrón<Número> = señal(t => 1 - (2 * (t - t.piso()) - 1).absoluto())
exportar constante onda_azar: Patrón<Número> = señal(t => azar_en(t * CICLO, 2))

exportar ampliar Patrón<Número> {
    función en_rango(mínimo: Número, máximo: Número): Patrón<Número> { devolver este.con(x => mínimo + x * (máximo - mínimo)) }
    operador +(n: Número): Patrón<Número> { devolver este.con(x => x + n) }
    operador +(otro: Patrón<Número>): Patrón<Número> { devolver este.combinar(otro, (x, y) => x + y) }
    operador -(n: Número): Patrón<Número> { devolver este.con(x => x - n) }
    operador *(n: Número): Patrón<Número> { devolver este.con(x => x * n) }
    operador *(otro: Patrón<Número>): Patrón<Número> { devolver este.combinar(otro, (x, y) => x * y) }
}

// ── Patrones que suenan ────────────────────────────

exportar estructura Sonido {
    tono: Número? = nulo
    muestra: Texto? = nulo
    sinte: Texto = "triangulo"
    volumen: Número = 0.7
    // Qué parte de su hueco ocupa: 0.5 es la mitad.
    largo: Número = 1
    velocidad: Número = 1
    efectos: Lista<(Texto, Número)> = []

    función copia(): Sonido {
        devolver Sonido(este.tono, este.muestra, este.sinte, este.volumen, este.largo, este.velocidad, este.efectos)
    }
    función sonar(pulsos: Número, puestos: Número = 0) {
        si puestos < este.efectos.longitud() {
            constante (nombre, cantidad) = este.efectos[puestos]
            con_efecto(nombre, cantidad) { este.sonar(pulsos, puestos + 1) }
            devolver
        }
        constante muestra = este.muestra
        si muestra != nulo { tocar(muestra, este.volumen, este.velocidad) }
        sino { nota(este.tono, pulsos * este.largo, este.volumen, este.sinte) }
    }
}

// Convierte en patrón un valor, una lista (que puede tener otras dentro) o deja uno como está. Un nulo es un hueco.
exportar función a_patrón(x: Cualquiera): Patrón<Cualquiera> {
    según x {
        nulo => devolver silencio()
        Patrón => devolver x
        sino => {
            variable dentro: Lista<Cualquiera>? = nulo
            intentar {
                constante l: Lista<Cualquiera> = x
                dentro = l
            } capturar {}
            devolver si dentro == nulo entonces puro(x) sino seguidos(dentro.mapear(a_patrón))
        }
    }
}
exportar función notas(tonos: Cualquiera): Patrón<Sonido> {
    devolver a_patrón(tonos).con(t => {
        constante tono: Número = t
        devolver Sonido(tono: tono)
    })
}
exportar función golpes(muestras: Cualquiera): Patrón<Sonido> {
    devolver a_patrón(muestras).con(m => {
        constante muestra: Texto = m
        devolver Sonido(muestra: muestra)
    })
}

función cambiar(p: Patrón<Sonido>, x: Cualquiera, f: (Sonido, Cualquiera) => Nada): Patrón<Sonido> {
    devolver p.combinar(a_patrón(x), (s, v) => {
        constante c = s.copia()
        f(c, v)
        devolver c
    })
}

// En todos, el valor puede ser uno fijo, una lista o un patrón.
exportar ampliar Patrón<Sonido> {
    función sinte(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.sinte = v }) }
    función volumen(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.volumen = v }) }
    función largo(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.largo = v }) }
    función velocidad(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.velocidad = v }) }
    función subir(x: Cualquiera): Patrón<Sonido> {
        devolver cambiar(este, x, (s, v) => {
            constante semitonos: Número = v
            constante tono = s.tono
            si tono != nulo { s.tono = tono + semitonos }
        })
    }
    función efecto(nombre: Texto, cantidad: Cualquiera = 0.5): Patrón<Sonido> {
        devolver cambiar(este, cantidad, (s, v) => {
            constante c: Número = v
            s.efectos = [(nombre, c)] + s.efectos
        })
    }

    // Toca un ciclo, el que corresponde al pulso actual. Así todos los bucles van a la vez.
    función tocar(pulsos: Número = 4) {
        constante ciclo = (pulso() / pulsos - 0.001).techo()
        constante falta = ciclo * pulsos - pulso()
        si falta >= 0.01 { esperar(falta) }
        variable ahora = 0
        para (cuándo, dura, sonido) en este.eventos(ciclo) {
            si cuándo * pulsos - ahora >= 0.01 {
                esperar(cuándo * pulsos - ahora)
                ahora = cuándo * pulsos
            }
            sonido.sonar(dura * pulsos)
        }
        esperar(mayor(0.01, pulsos - ahora))
    }
}

// Un en_vivo que repite un patrón.
exportar función sonar(nombre: Texto, patrón: Patrón<Sonido>, pulsos: Número = 4) {
    en_vivo(nombre) { patrón.tocar(pulsos) }
}
`;
