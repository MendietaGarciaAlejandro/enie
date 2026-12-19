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
    // De qué textos sale: cada uno, y desde dónde hasta dónde.
    marcas: Lista<(Texto, Número, Número)> = []

    función empieza(): Lógico { devolver no este.continuo y este.inicio == este.desde }
    función con_valor<U>(valor: U): Evento<U> {
        devolver Evento(valor, este.inicio, este.fin, este.desde, este.hasta, este.continuo, este.marcas)
    }
    función mover(f: (Número) => Número): Evento<T> {
        devolver Evento(este.valor, f(este.inicio), f(este.fin), f(este.desde), f(este.hasta), este.continuo, este.marcas)
    }
    función marcado(más: Lista<(Texto, Número, Número)>): Evento<T> {
        si más.está_vacía() { devolver este }
        devolver Evento(este.valor, este.inicio, este.fin, este.desde, este.hasta, este.continuo, este.marcas + más)
    }
}

exportar estructura Patrón<T> {
    consultar: (Número, Número) => Lista<Evento<T>>

    función empezados(ciclo: Número): Lista<Evento<T>> {
        constante a = ciclo * CICLO
        devolver este.consultar(a, a + CICLO).filtrar(e => e.empieza()).ordenada(e => e.inicio)
    }
    // Lo que empieza en un ciclo: cuándo, cuánto dura y su valor. Los tiempos, en ciclos.
    función eventos(ciclo: Número = 0): Lista<(Número, Número, T)> {
        constante a = ciclo * CICLO
        devolver este.empezados(ciclo).mapear(e => ((e.inicio - a) / CICLO, (e.fin - e.inicio) / CICLO, e.valor))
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
                para o en otro.consultar(t, t + 1) {
                    // Un ajuste que vale siempre lo mismo no dice nada nuevo en cada nota.
                    constante cambian = o.marcas.filtrar((texto, x, y) => y - x < texto.longitud())
                    r.agregar(e.con_valor(f(e.valor, o.valor)).marcado(cambian))
                }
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
                    r.agregar(Evento(e.valor, eje - e.fin, eje - e.inicio, eje - e.hasta, eje - e.desde, e.continuo, e.marcas))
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
    // Divide el ciclo en partes y transforma una distinta cada vez.
    función por_partes(partes: Número, f: (Patrón<T>) => Patrón<T>): Patrón<T> {
        constante otro = f(este)
        constante toca = según_ciclo(c => pasos_de((0..<partes).mapear(i => i == ((c % partes) + partes) % partes)))
        devolver apilar([este.enmascarado(toca.con(x => no x)), otro.enmascarado(toca)])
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
                    si x < e.hasta y y > e.desde { r.agregar(Evento(e.valor, x, y, mayor(x, e.desde), menor(y, e.hasta), falso, e.marcas)) }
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
// Una canción entera: cuántos ciclos dura cada parte y qué suena en ella. Al acabar, vuelve a empezar.
exportar función arreglo<T>(partes: Lista<(Número, Patrón<T>)>): Patrón<T> {
    constante total = partes.mapear((ciclos, _) => ciclos).sumar()
    si no partes.todos((ciclos, _) => ciclos >= 0 y ciclos.es_entero()) o total == 0 { lanzar "Cada parte de un arreglo tiene que durar un número entero de ciclos" }
    devolver según_ciclo(c => {
        variable dentro = ((c % total) + total) % total
        para (ciclos, p) en partes {
            // Cada parte empieza por su primer ciclo.
            si dentro < ciclos { devolver p.desplazado(c - dentro) }
            dentro -= ciclos
        }
        devolver silencio()
    })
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
// Al azar, pero sin saltos: cada ciclo va hacia un valor nuevo.
exportar constante onda_suave: Patrón<Número> = señal(t => {
    constante a = azar_en(t.piso() * CICLO, 3)
    constante b = azar_en((t.piso() + 1) * CICLO, 3)
    constante x = t - t.piso()
    devolver a + (b - a) * x * x * (3 - 2 * x)
})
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
    // Del de fuera al de dentro: cada uno ejecuta un bloque con su efecto puesto.
    efectos: Lista<(() => Nada) => Nada> = []
    ataque: Número? = nulo
    caída: Número? = nulo
    sostén: Número? = nulo
    relajación: Número? = nulo
    corte: Número? = nulo
    resonancia: Número = 0
    lado: Número = 0
    vibrato: Número = 0
    barrido: Número = 0
    // De una muestra: el trozo que suena, cuánto sube y si se estira para llenar su hueco.
    principio: Número = 0
    final: Número = 1
    semitonos: Número = 0
    encajado: Lógico = falso
    // Si está, se encarga de que suene en otro sitio: recibe el sonido y los pulsos que dura.
    por: ((Sonido, Número) => Nada)? = nulo

    función copia(): Sonido {
        devolver Sonido(
            este.tono, este.muestra, este.sinte, este.volumen, este.largo, este.velocidad, este.efectos,
            este.ataque, este.caída, este.sostén, este.relajación, este.corte, este.resonancia, este.lado, este.vibrato, este.barrido,
            este.principio, este.final, este.semitonos, este.encajado, este.por
        )
    }
    función sonar(pulsos: Número, puestos: Número = 0) {
        constante por = este.por
        si por != nulo {
            por(este, pulsos)
            devolver
        }
        si puestos < este.efectos.longitud() {
            constante con_este = este.efectos[puestos]
            con_este(() => { este.sonar(pulsos, puestos + 1) })
            devolver
        }
        constante muestra = este.muestra
        si muestra != nulo {
            tocar(
                muestra, este.volumen, este.velocidad, este.principio, este.final,
                pulsos: si este.encajado entonces pulsos * este.largo sino nulo,
                lado: este.lado, corte: este.corte, resonancia: este.resonancia,
                semitonos: este.semitonos, mantener_tono: este.encajado
            )
        }
        sino {
            nota(
                este.tono, pulsos * este.largo, este.volumen, este.sinte,
                este.ataque, este.caída, este.sostén, este.relajación, este.corte, este.resonancia, este.lado, este.vibrato, este.barrido
            )
        }
    }
}

// ── La notación breve ──────────────────────────────

// Lo que separa una palabra de la siguiente. «_», «-» y «~» no están: solo son especiales si van solos.
constante SIGNOS = " \n\t[]<>(),*/!@?"

función como_texto(x: Cualquiera): Texto? {
    intentar {
        constante t: Texto = x
        devolver t
    } capturar { devolver nulo }
}
función como_número(t: Texto): Número? {
    intentar { devolver Número(t) } capturar { devolver nulo }
}
función valor_de(palabra: Texto): Cualquiera { devolver como_número(palabra) ?? palabra }

// Pasos con su peso: a@3 b ocupa tres cuartos y uno.
función en_sucesión(pasos: Lista<(Número, Patrón<Cualquiera>)>): Patrón<Cualquiera> {
    si pasos.todos((peso, _) => peso == 1) { devolver seguidos(pasos.mapear((_, p) => p)) }
    constante total = pasos.mapear((peso, _) => peso).sumar()
    constante r: Lista<Patrón<Cualquiera>> = []
    variable x = 0
    para (peso, p) en pasos {
        r.agregar(p.comprimido(x / total, menor(1, (x + peso) / total)))
        x += peso
    }
    devolver apilar(r)
}
función por_turnos(pasos: Lista<(Número, Patrón<Cualquiera>)>): Patrón<Cualquiera> {
    constante r: Lista<Patrón<Cualquiera>> = []
    para (peso, p) en pasos {
        repetir peso veces { r.agregar(p) }
    }
    devolver alternar(r)
}

// Un valor que recuerda en qué parte del texto está.
función escrito(valor: Cualquiera, marcas: Lista<(Texto, Número, Número)>): Patrón<Cualquiera> {
    constante p: Patrón<Cualquiera> = puro(valor)
    devolver Patrón((a, b) => p.consultar(a, b).mapear(e => e.marcado(marcas)))
}

estructura Lector {
    texto: Texto
    i: Número = 0

    función queda(): Lógico { devolver este.i < este.texto.longitud() }
    función mira(): Texto { devolver si este.queda() entonces este.texto[este.i] sino "" }
    función toma(signo: Texto): Lógico {
        si este.mira() != signo { devolver falso }
        este.i += 1
        devolver verdadero
    }
    función blancos() {
        mientras este.queda() y " \n\t".contiene(este.mira()) { este.i += 1 }
    }
    función mal(motivo: Texto): Texto { devolver "En «{este.texto}», {motivo}" }
    función exige(signo: Texto) {
        este.blancos()
        si no este.toma(signo) { lanzar este.mal("falta cerrar con «{signo}»") }
    }
    función palabra(): Texto {
        constante desde = este.i
        mientras este.queda() y no SIGNOS.contiene(este.mira()) { este.i += 1 }
        devolver si este.i == desde entonces "" sino este.texto.parte(desde, este.i)
    }
    función número(si_falta: Número? = nulo): Número {
        constante p = este.palabra()
        si p == "" y si_falta != nulo { devolver si_falta }
        constante n = como_número(p)
        si p == "" o n == nulo { lanzar este.mal("esperaba un número en lugar de «{si p == "" entonces este.mira() sino p}»") }
        devolver n
    }

    // a b, c d: varias sucesiones a la vez.
    función capas(junta: (Lista<(Número, Patrón<Cualquiera>)>) => Patrón<Cualquiera>): Patrón<Cualquiera> {
        constante r = [junta(este.pasos())]
        mientras este.toma(",") { r.agregar(junta(este.pasos())) }
        devolver si r.longitud() == 1 entonces r[0] sino apilar(r)
    }
    función pasos(): Lista<(Número, Patrón<Cualquiera>)> {
        constante r: Lista<(Número, Patrón<Cualquiera>)> = []
        mientras verdadero {
            este.blancos()
            si no este.queda() o "]>),".contiene(este.mira()) { romper }
            variable p: Patrón<Cualquiera> = silencio()
            si este.toma("[") {
                p = este.capas(en_sucesión)
                este.exige("]")
            } sino si este.toma("<") {
                p = este.capas(por_turnos)
                este.exige(">")
            } sino {
                constante desde = este.i
                constante palabra = este.palabra()
                según palabra {
                    "" => lanzar este.mal("no hay nada delante de «{este.mira()}»")
                    "~", "-", "·" => {}
                    "_" => {
                        si r.está_vacía() { lanzar este.mal("no hay nada que alargar con «_»") }
                        constante (peso, último) = r.quitar(r.longitud() - 1)
                        r.agregar((peso + 1, último))
                        continuar
                    }
                    sino => p = escrito(valor_de(palabra), [(este.texto, desde, este.i)])
                }
            }
            variable peso = 1
            variable veces = 1
            mientras verdadero {
                constante aquí = este.i
                si este.toma("*") { p = p.rápido(este.número()) }
                sino si este.toma("/") { p = p.lento(este.número()) }
                sino si este.toma("!") { veces = este.número(2) }
                sino si este.toma("@") { peso = este.número() }
                // Con la posición como variante, cada «?» tiene su propio azar.
                sino si este.toma("?") { p = p.aclarado(este.número(0.5), aquí) }
                sino si este.toma("(") { p = este.euclides(p) }
                sino { romper }
            }
            repetir veces { r.agregar((peso, p)) }
        }
        devolver r
    }
    función euclides(p: Patrón<Cualquiera>): Patrón<Cualquiera> {
        constante ns: Lista<Número> = []
        repetir 3 veces {
            este.blancos()
            ns.agregar(este.número())
            este.blancos()
            si no este.toma(",") { romper }
        }
        si ns.longitud() < 2 { lanzar este.mal("un ritmo se escribe (golpes,pasos) o (golpes,pasos,girar)") }
        este.exige(")")
        devolver p.euclides(ns[0], ns[1], si ns.longitud() > 2 entonces ns[2] sino 0)
    }
}

// Lee un patrón escrito en un texto: "bombo [caja caja] ~ <aro palmas>"
exportar función notación(texto: Texto): Patrón<Cualquiera> {
    constante l = Lector(texto)
    constante p = l.capas(en_sucesión)
    si l.queda() { lanzar l.mal("sobra «{l.mira()}»") }
    devolver p
}

// ── Notas por su nombre ────────────────────────────

constante GRADOS: Lista<(Texto, Número)> = [("do", 0), ("re", 2), ("mi", 4), ("fa", 5), ("sol", 7), ("la", 9), ("si", 11)]

// "do4" es Do4. Sin número, la octava es la 4. «s» o «#» es sostenido y «b», bemol.
exportar función nota_de(nombre: Texto): Número {
    constante t = nombre.minúsculas()
    constante mal = "«{nombre}» no es una nota como do4, fa4s o si3b"
    para (grado, semitonos) en GRADOS {
        si no t.empieza_con(grado) { continuar }
        variable n = semitonos
        variable octava = 4
        para signo en t.parte(grado.longitud()) {
            según signo {
                "s", "#" => n += 1
                "b" => n -= 1
                sino => octava = como_número(signo) ?? -1
            }
            si octava < 0 { lanzar mal }
        }
        devolver (octava + 1) * 12 + n
    }
    lanzar mal
}
función tono_de(x: Cualquiera): Número {
    constante t = como_texto(x)
    si t != nulo { devolver como_número(t) ?? nota_de(t) }
    constante n: Número = x
    devolver n
}

// Convierte en patrón un valor, una lista (que puede tener otras dentro) o un texto con la notación breve.
// Un patrón lo deja como está, y un nulo es un hueco.
exportar función a_patrón(x: Cualquiera): Patrón<Cualquiera> {
    según x {
        nulo => devolver silencio()
        Patrón => devolver x
        sino => {
            constante texto = como_texto(x)
            si texto != nulo { devolver notación(texto) }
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
    devolver a_patrón(tonos).con(t => Sonido(tono: tono_de(t)))
}
// Acordes: "la3:menor do4 fa3:mayor7:1". Los tipos son los de acorde(), y el último número, la inversión.
exportar función acordes(nombres: Cualquiera): Patrón<Sonido> {
    constante p = a_patrón(nombres)
    devolver Patrón((a, b) => {
        constante r: Lista<Evento<Sonido>> = []
        para e en p.consultar(a, b) {
            constante partes = Texto(e.valor).dividir(":")
            constante tipo = si partes.longitud() > 1 entonces partes[1] sino "mayor"
            constante inversión = si partes.longitud() > 2 entonces Número(partes[2]) sino 0
            para n en acorde(tono_de(partes[0]), tipo, inversión) { r.agregar(e.con_valor(Sonido(tono: n))) }
        }
        devolver r
    })
}
// Los grados de una escala: 0 es su primera nota. Al pasarse por arriba o por abajo, cambia de octava.
exportar función grados(números: Cualquiera, escala: Lista<Número>): Patrón<Sonido> {
    constante n = escala.longitud() - 1
    constante salto = escala[n] - escala[0]
    devolver a_patrón(números).con(x => {
        constante grado: Número = x
        devolver Sonido(tono: escala.circular(grado - n * (grado / n).piso()) + salto * (grado / n).piso())
    })
}
exportar función golpes(muestras: Cualquiera): Patrón<Sonido> {
    devolver a_patrón(muestras).con(m => Sonido(muestra: Texto(m)))
}
// La muestra, cortada en trozos iguales que suenan en el orden que se diga. El primero es el 0.
exportar función trozos(muestra: Texto, cuántos: Número, orden: Cualquiera = nulo): Patrón<Sonido> {
    si cuántos < 1 o no cuántos.es_entero() { lanzar "Hay que cortar en uno o más trozos" }
    constante p: Patrón<Cualquiera> = si orden == nulo entonces a_patrón(0..<cuántos) sino a_patrón(orden)
    devolver p.con(v => {
        constante x: Número = v
        constante i = ((x.piso() % cuántos) + cuántos) % cuántos
        devolver Sonido(muestra: muestra, principio: i / cuántos, final: (i + 1) / cuántos)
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
    función ataque(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.ataque = v }) }
    función caída(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.caída = v }) }
    función sostén(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.sostén = v }) }
    función relajación(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.relajación = v }) }
    función corte(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.corte = v }) }
    función resonancia(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.resonancia = v }) }
    función lado(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.lado = v }) }
    función vibrato(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.vibrato = v }) }
    // Cuántas octavas por encima del corte empieza el filtro en cada nota, antes de bajar a él.
    función barrido(x: Cualquiera): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.barrido = v }) }
    // Las notas de cada acorde, de una en una y en el orden que se diga: 0 es la más grave. Al pasarse, sigue una octava más arriba.
    función arpegiado(orden: Cualquiera): Patrón<Sonido> {
        constante índices = a_patrón(orden)
        devolver Patrón((a, b) => {
            constante r: Lista<Evento<Sonido>> = []
            para o en índices.consultar(a, b) {
                constante suenan = este.consultar(o.inicio, o.inicio + 1).ordenada(e => e.valor.tono ?? 0)
                constante n = suenan.longitud()
                si n == 0 { continuar }
                constante i: Número = o.valor
                constante e = suenan.circular(i)
                constante s = e.valor.copia()
                constante tono = s.tono
                si tono != nulo { s.tono = tono + 12 * (i / n).piso() }
                r.agregar(o.con_valor(s).marcado(e.marcas))
            }
            devolver r
        })
    }
    // El original por la izquierda y, por la derecha, una copia transformada.
    función a_los_lados(f: (Patrón<Sonido>) => Patrón<Sonido>): Patrón<Sonido> {
        devolver apilar([este.lado(-0.8), f(este).lado(0.8)])
    }
    // Estira o encoge cada muestra para que llene su hueco, sin cambiar su tono.
    función encajado(x: Cualquiera = verdadero): Patrón<Sonido> { devolver cambiar(este, x, (s, v) => { s.encajado = v }) }
    // Cada muestra, en trozos seguidos que se reparten su hueco. Con al_revés() o a_veces() después, se desordenan.
    función troceado(cuántos: Número): Patrón<Sonido> {
        devolver Patrón((a, b) => {
            constante r: Lista<Evento<Sonido>> = []
            para e en este.consultar(a, b) {
                constante largo = e.fin - e.inicio
                para i en 0..<cuántos {
                    constante x = e.inicio + entero(largo * i / cuántos)
                    constante y = e.inicio + entero(largo * (i + 1) / cuántos)
                    si x < e.hasta y y > e.desde {
                        constante s = e.valor.copia()
                        constante parte = (s.final - s.principio) / cuántos
                        s.final = s.principio + parte * (i + 1)
                        s.principio += parte * i
                        r.agregar(Evento(s, x, y, mayor(x, e.desde), menor(y, e.hasta), falso, e.marcas))
                    }
                }
            }
            devolver r
        })
    }
    función subir(x: Cualquiera): Patrón<Sonido> {
        devolver cambiar(este, x, (s, v) => {
            constante semitonos: Número = v
            constante tono = s.tono
            si tono != nulo { s.tono = tono + semitonos }
            sino { s.semitonos += semitonos }
        })
    }
    // La cantidad puede ser un patrón; lo demás, como en con_efecto.
    función efecto(
        nombre: Texto, cantidad: Cualquiera = 0.5, mezcla: Número? = nulo, pulsos: Número = 0.75, corte: Número? = nulo, resonancia: Número? = nulo,
        frecuencia: Número? = nulo, retardo: Número? = nulo, realimentación: Número? = nulo, ancho: Número? = nulo, onda: Texto? = nulo
    ): Patrón<Sonido> {
        devolver cambiar(este, cantidad, (s, v) => {
            constante c: Número = v
            constante este_efecto = (bloque: () => Nada) => {
                con_efecto(nombre, c, mezcla, pulsos, corte, resonancia, frecuencia, retardo, realimentación, ancho, onda) { bloque() }
            }
            s.efectos = [este_efecto] + s.efectos
        })
    }

    // Toca un ciclo, el que corresponde al pulso actual. Así todos los bucles van a la vez.
    función tocar(pulsos: Número = 4) {
        constante ciclo = (pulso() / pulsos - 0.001).techo()
        constante falta = ciclo * pulsos - pulso()
        si falta >= 0.01 { esperar(falta) }
        variable ahora = 0
        para e en este.empezados(ciclo) {
            constante cuándo = e.inicio / CICLO - ciclo
            si cuándo * pulsos - ahora >= 0.01 {
                esperar(cuándo * pulsos - ahora)
                ahora = cuándo * pulsos
            }
            marcar_origen(e.marcas)
            e.valor.sonar((e.fin - e.inicio) / CICLO * pulsos)
        }
        esperar(mayor(0.01, pulsos - ahora))
    }
}

// Un en_vivo que repite un patrón.
exportar función sonar(nombre: Texto, patrón: Patrón<Sonido>, pulsos: Número = 4) {
    en_vivo(nombre) { patrón.tocar(pulsos) }
}
`;
