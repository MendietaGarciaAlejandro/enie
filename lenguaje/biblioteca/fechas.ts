/** La biblioteca ñ/fechas, escrita en Ñ. No entiende de husos horarios: usa la hora del equipo. */
export const FECHAS = String.raw`
usar "ñ/tiempo" como sistema

constante MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
constante DÍAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
constante UN_DÍA = 86400

función dos(n: Número): Texto { devolver si n < 10 entonces "0{n}" sino "{n}" }
función entero(texto: Texto, que: Texto): Número {
    constante n = intentar_número(texto)
    si n == nulo { lanzar que }
    devolver n
}
función intentar_número(texto: Texto): Número? {
    si texto == "" { devolver nulo }
    para c en texto { si no "0123456789".contiene(c) { devolver nulo } }
    devolver Número(texto)
}

// Días desde el 1 de enero de 1970, con el calendario de siempre.
función contar_días(año: Número, mes: Número, día: Número): Número {
    constante a = si mes <= 2 entonces año - 1 sino año
    constante era = (a / 400).piso()
    constante de_era = a - era * 400
    constante desde_marzo = si mes > 2 entonces mes - 3 sino mes + 9
    constante de_año = ((153 * desde_marzo + 2) / 5).piso() + día - 1
    devolver era * 146097 + de_era * 365 + (de_era / 4).piso() - (de_era / 100).piso() + de_año - 719468
}
función separar_días(días: Número): (Número, Número, Número) {
    constante z = días + 719468
    constante era = (z / 146097).piso()
    constante d = z - era * 146097
    constante a = ((d - (d / 1460).piso() + (d / 36524).piso() - (d / 146096).piso()) / 365).piso()
    constante de_año = d - (365 * a + (a / 4).piso() - (a / 100).piso())
    constante m = ((5 * de_año + 2) / 153).piso()
    constante mes = si m < 10 entonces m + 3 sino m - 9
    devolver (a + era * 400 + (si mes <= 2 entonces 1 sino 0), mes, de_año - ((153 * m + 2) / 5).piso() + 1)
}

exportar función es_bisiesto(año: Número): Lógico { devolver año % 4 == 0 y (año % 100 != 0 o año % 400 == 0) }
exportar función días_del_mes(año: Número, mes: Número): Número {
    devolver según mes {
        2 => si es_bisiesto(año) entonces 29 sino 28
        4, 6, 9, 11 => 30
        sino => 31
    }
}

// ── Fecha ──────────────────────────────────────────

exportar estructura Fecha {
    // Días desde 1970. Para crear una fecha, usa fecha(2026, 12, 31).
    días: Número

    desde(texto: Texto): Fecha {
        constante mal = "«{texto}» no es una fecha como 2026-12-31"
        constante ps = texto.dividir("-")
        si ps.longitud() != 3 o ps[0].longitud() != 4 { lanzar mal }
        devolver fecha(entero(ps[0], mal), entero(ps[1], mal), entero(ps[2], mal))
    }
    función a_texto(): Texto { devolver este.formato("AAAA-MM-DD") }

    función año(): Número { devolver separar_días(este.días)[0] }
    función mes(): Número { devolver separar_días(este.días)[1] }
    función día(): Número { devolver separar_días(este.días)[2] }
    // 1 es lunes y 7, domingo.
    función día_semana(): Número { devolver ((este.días + 3) % 7 + 7) % 7 + 1 }
    función nombre_día(): Texto { devolver DÍAS[este.día_semana() - 1] }
    función nombre_mes(): Texto { devolver MESES[este.mes() - 1] }

    operador +(días: Número): Fecha { devolver Fecha(este.días + días) }
    operador -(días: Número): Fecha { devolver Fecha(este.días - días) }
    // Los días que hay entre las dos.
    operador -(otra: Fecha): Número { devolver este.días - otra.días }
    operador <(otra: Fecha): Lógico { devolver este.días < otra.días }

    // Si el mes no tiene ese día, usa el último: 31 de enero + 1 mes es 28 o 29 de febrero.
    función más_meses(meses: Número): Fecha {
        constante (año, mes, día) = separar_días(este.días)
        constante total = año * 12 + mes - 1 + meses
        constante a = (total / 12).piso()
        constante m = total - a * 12 + 1
        constante último = días_del_mes(a, m)
        devolver fecha(a, m, si día > último entonces último sino día)
    }
    función más_años(años: Número): Fecha { devolver este.más_meses(años * 12) }
    función principio_de_mes(): Fecha { devolver este - (este.día() - 1) }
    función fin_de_mes(): Fecha { devolver este.más_meses(1).principio_de_mes() - 1 }
    // Todos los días hasta la otra fecha, incluida.
    función hasta(fin: Fecha): Secuencia<Fecha> {
        para d en este.días..fin.días { producir Fecha(d) }
    }

    función a_las(hora: Hora): Momento { devolver Momento(este.días * UN_DÍA + hora.segundos) }
    // 19 de diciembre de 2026
    función escrita(): Texto { devolver "{este.día()} de {este.nombre_mes()} de {este.año()}" }
    // AAAA, AA, MM, DD: formato("DD/MM/AAAA")
    función formato(patrón: Texto): Texto {
        constante (año, mes, día) = separar_días(este.días)
        constante a = "{año}"
        constante largo = "0".repetido(si a.longitud() < 4 entonces 4 - a.longitud() sino 0) + a
        devolver patrón.reemplazar("AAAA", largo).reemplazar("AA", largo.parte(-2)).reemplazar("MM", dos(mes)).reemplazar("DD", dos(día))
    }
}

exportar función fecha(año: Número, mes: Número, día: Número): Fecha {
    si no año.es_entero() o no mes.es_entero() o mes < 1 o mes > 12 { lanzar "No existe el mes {mes} de {año}" }
    si no día.es_entero() o día < 1 o día > días_del_mes(año, mes) { lanzar "No existe el {día} de {MESES[mes - 1]} de {año}" }
    devolver Fecha(contar_días(año, mes, día))
}
exportar función hoy(): Fecha { devolver este_momento().fecha() }

// ── Hora ───────────────────────────────────────────

exportar estructura Hora {
    // Desde medianoche. Para crear una hora, usa hora(9, 30).
    segundos: Número

    desde(texto: Texto): Hora {
        constante mal = "«{texto}» no es una hora como 09:30"
        constante ps = texto.dividir(":")
        si ps.longitud() < 2 o ps.longitud() > 3 { lanzar mal }
        devolver hora(entero(ps[0], mal), entero(ps[1], mal), si ps.longitud() == 3 entonces entero(ps[2], mal) sino 0)
    }
    función a_texto(): Texto {
        constante s = este.segundo()
        devolver "{dos(este.hora())}:{dos(este.minuto())}" + (si s > 0 entonces ":{dos(s)}" sino "")
    }
    función hora(): Número { devolver (este.segundos / 3600).piso() }
    función minuto(): Número { devolver (este.segundos / 60).piso() % 60 }
    función segundo(): Número { devolver este.segundos.piso() % 60 }

    // Al pasar de medianoche vuelve a empezar.
    operador +(segundos: Número): Hora { devolver Hora(((este.segundos + segundos) % UN_DÍA + UN_DÍA) % UN_DÍA) }
    operador -(segundos: Número): Hora { devolver este + -segundos }
    operador -(otra: Hora): Número { devolver este.segundos - otra.segundos }
    operador <(otra: Hora): Lógico { devolver este.segundos < otra.segundos }
}

exportar función hora(hora: Número, minuto: Número, segundo: Número = 0): Hora {
    si hora < 0 o hora > 23 o minuto < 0 o minuto > 59 o segundo < 0 o segundo >= 60 { lanzar "No existe la hora {hora}:{dos(minuto)}" }
    devolver Hora(hora * 3600 + minuto * 60 + segundo)
}
exportar función minutos(n: Número): Número { devolver n * 60 }
exportar función horas(n: Número): Número { devolver n * 3600 }

// ── Momento: una fecha con su hora ─────────────────

exportar estructura Momento {
    // Desde el principio de 1970. Para crear un momento, usa fecha(2026, 12, 31).a_las(hora(9, 30)).
    segundos: Número

    desde(texto: Texto): Momento {
        constante ps = texto.reemplazar("T", " ").dividir(" ")
        si ps.longitud() != 2 { lanzar "«{texto}» no es un momento como 2026-12-31 09:30" }
        devolver Fecha.desde(ps[0]).a_las(Hora.desde(ps[1]))
    }
    función a_texto(): Texto { devolver "{este.fecha()} {este.hora()}" }
    función fecha(): Fecha { devolver Fecha((este.segundos / UN_DÍA).piso()) }
    función hora(): Hora { devolver Hora(este.segundos - (este.segundos / UN_DÍA).piso() * UN_DÍA) }

    operador +(segundos: Número): Momento { devolver Momento(este.segundos + segundos) }
    operador -(segundos: Número): Momento { devolver Momento(este.segundos - segundos) }
    // Los segundos que hay entre los dos.
    operador -(otro: Momento): Número { devolver este.segundos - otro.segundos }
    operador <(otro: Momento): Lógico { devolver este.segundos < otro.segundos }
}
exportar función este_momento(): Momento {
    constante (año, mes, día, h, m, s) = sistema.reloj()
    devolver fecha(año, mes, día).a_las(hora(h, m, s))
}
`;
