/** La biblioteca ñ/usuarios, escrita en Ñ. Lo que cifra está en JavaScript (ñ/motor_usuarios, en usuarios.ts). */
export const USUARIOS = String.raw`
usar "ñ/datos"
usar "ñ/servidor"
usar "ñ/tiempo"
usar "ñ/motor_usuarios"

exportar estructura Usuario {
    id: Número
    nombre: Texto
    administrador: Lógico
}

estructura Entrada {
    nombre: Texto
    contraseña: Texto
}
estructura Guardado {
    id: Número
    nombre: Texto
    administrador: Lógico
    cifrada: Texto
}

constante COOKIE = "enie_sesion="
constante NO_VALE = "El nombre o la contraseña no son correctos"
// Con esta se compara cuando el usuario no existe: así se tarda lo mismo, y no se nota.
variable de_nadie: Texto? = nulo

función comprobar_que_vale(nombre: Texto, contraseña: Texto) {
    si nombre.recortar() == "" { lanzar "Falta el nombre" }
    si nombre.longitud() > 100 { lanzar "El nombre es demasiado largo" }
    si contraseña.longitud() < 10 { lanzar "La contraseña tiene que tener al menos 10 letras" }
    si contraseña.longitud() > 200 { lanzar "La contraseña es demasiado larga" }
    si unificado(contraseña).contiene(unificado(nombre)) y nombre.recortar().longitud() > 2 { lanzar "La contraseña no puede llevar el nombre" }
}
función clave_de(p: Petición): Texto? {
    para c en (p.cabeceras.obtener("cookie") ?? "").dividir(";") {
        si c.recortar().empieza_con(COOKIE) { devolver c.recortar().parte(COOKIE.longitud()) }
    }
    devolver nulo
}
función con_cookie(p: Petición, contenido: Cualquiera, clave: Texto, segundos: Número): Respuesta {
    // Si se llega por https, que no viaje nunca sin cifrar.
    constante segura = si p.cabeceras.obtener("x-forwarded-proto") == "https" entonces "; Secure" sino ""
    devolver responder(contenido, cabeceras: { "set-cookie": "{COOKIE}{clave}; Path=/; HttpOnly; SameSite=Lax; Max-Age={segundos}{segura}" })
}

// Las personas que pueden usar un servidor, guardadas en su base de datos.
exportar estructura Cuentas {
    bd: Conexión
    días: Número

    función todas(): Lista<Usuario> { devolver este.bd.consultar("SELECT id, nombre, administrador FROM enie_usuarios ORDER BY único") }
    función hay_alguna(): Lógico { devolver no este.todas().está_vacía() }

    función buscar(nombre: Texto): Usuario? {
        constante suyos: Lista<Usuario> = este.bd.consultar("SELECT id, nombre, administrador FROM enie_usuarios WHERE único = {unificado(nombre)}")
        devolver suyos.primero()
    }
    función añadir(nombre: Texto, cifrada: Texto, administrador: Lógico): Usuario {
        constante repetido = "Ya hay alguien que se llama {nombre.recortar()}"
        si este.buscar(nombre) != nulo { lanzar repetido }
        intentar {
            este.bd.ejecutar("INSERT INTO enie_usuarios (nombre, único, administrador, cifrada) VALUES ({nombre.recortar()}, {unificado(nombre)}, {administrador}, {cifrada})")
        } capturar e {
            // Puede que alguien lo haya creado justo entonces.
            lanzar si este.buscar(nombre) != nulo entonces repetido sino e.mensaje
        }
        devolver este.buscar(nombre) ?? lanzar "No se ha podido crear la cuenta"
    }
    función crear(nombre: Texto, contraseña: Texto, administrador: Lógico = falso): Usuario {
        comprobar_que_vale(nombre, contraseña)
        devolver este.añadir(nombre, cifrar(contraseña), administrador)
    }
    // Solo si no hay ninguna, aunque la pidan dos a la vez. Es la de quien administra.
    función crear_primera(nombre: Texto, contraseña: Texto): Usuario {
        comprobar_que_vale(nombre, contraseña)
        constante cifrada = cifrar(contraseña)
        si este.hay_alguna() { lanzar "Ya hay una cuenta: entra con ella" }
        devolver este.añadir(nombre, cifrada, verdadero)
    }
    función borrar(id: Número) {
        constante quedan = este.todas().filtrar(u => u.id != id)
        si no quedan.alguno(u => u.administrador) { lanzar "Tiene que quedar alguien que administre" }
        este.bd.ejecutar("DELETE FROM enie_sesiones WHERE usuario = {id}")
        si este.bd.ejecutar("DELETE FROM enie_usuarios WHERE id = {id}") == 0 { lanzar "Esa cuenta ya no existe" }
    }
    // También cierra las sesiones que tuviera abiertas, en cualquier equipo.
    función cambiar_contraseña(id: Número, nueva: Texto) {
        constante u = este.todas().buscar(u => u.id == id) ?? lanzar "Esa cuenta ya no existe"
        comprobar_que_vale(u.nombre, nueva)
        constante cifrada = cifrar(nueva)
        este.bd.ejecutar("UPDATE enie_usuarios SET cifrada = {cifrada} WHERE id = {id}")
        este.bd.ejecutar("DELETE FROM enie_sesiones WHERE usuario = {id}")
    }
    función es_su_contraseña(id: Número, contraseña: Texto): Lógico {
        constante suyos: Lista<Guardado> = este.bd.consultar("SELECT * FROM enie_usuarios WHERE id = {id}")
        constante u = suyos.primero()
        si u == nulo o contraseña.longitud() > 200 { devolver falso }
        // Quien se encuentre una sesión abierta tampoco puede probar sin parar.
        si no intento("#{id}", "") { lanzar "Demasiados intentos: espera un cuarto de hora" }
        constante es = coincide(contraseña, u.cifrada)
        si es { acierto("#{id}", "") }
        devolver es
    }

    // Quién hace la petición, o nulo si no ha entrado.
    función quién(p: Petición): Usuario? {
        constante clave = clave_de(p)
        si clave == nulo { devolver nulo }
        constante suyos: Lista<Usuario> = este.bd.consultar("SELECT u.id, u.nombre, u.administrador FROM enie_sesiones s JOIN enie_usuarios u ON u.id = s.usuario WHERE s.huella = {huella(clave)} AND s.caduca > {ahora()}")
        devolver suyos.primero()
    }
    // Contesta a una petición con { nombre, contraseña }: si son correctos, quien la hace queda dentro.
    función entrar(p: Petición): Respuesta {
        variable e: Entrada? = nulo
        intentar { e = p.datos() } capturar { devolver rechazar(400, "Faltan el nombre y la contraseña") }
        constante d = e
        si d == nulo o d.contraseña.longitud() > 200 o d.nombre.longitud() > 100 { devolver rechazar(401, NO_VALE) }
        constante quien = unificado(d.nombre)
        si no intento(quien, p.equipo) { devolver rechazar(429, "Demasiados intentos: espera un cuarto de hora") }

        constante suyos: Lista<Guardado> = este.bd.consultar("SELECT * FROM enie_usuarios WHERE único = {unificado(d.nombre)}")
        constante u = suyos.primero()
        constante modelo = de_nadie ?? cifrar(clave_al_azar())
        de_nadie = modelo
        variable es = falso
        intentar { es = coincide(d.contraseña, si u == nulo entonces modelo sino u.cifrada) } capturar x { devolver rechazar(503, x.mensaje) }
        si u == nulo o no es { devolver rechazar(401, NO_VALE) }
        acierto(quien, p.equipo)
        devolver este.abrir_sesión(p, Usuario(u.id, u.nombre, u.administrador))
    }
    // Deja dentro a quien hace la petición, sin preguntar más: por ejemplo, tras crear su cuenta.
    función abrir_sesión(p: Petición, u: Usuario): Respuesta {
        constante clave = clave_al_azar()
        constante segundos = este.días * 86400
        este.bd.ejecutar("DELETE FROM enie_sesiones WHERE caduca <= {ahora()}")
        este.bd.ejecutar("INSERT INTO enie_sesiones VALUES ({huella(clave)}, {u.id}, {ahora() + segundos})")
        devolver con_cookie(p, u, clave, segundos)
    }
    función salir(p: Petición): Respuesta {
        constante clave = clave_de(p)
        si clave != nulo { este.bd.ejecutar("DELETE FROM enie_sesiones WHERE huella = {huella(clave)}") }
        devolver con_cookie(p, nulo, "", 0)
    }
}

// «días» es lo que dura una sesión sin volver a pedir la contraseña.
exportar función abrir_cuentas(bd: Conexión, días: Número = 30): Cuentas {
    según bd.motor {
        "postgresql" => {
            bd.ejecutar("CREATE TABLE IF NOT EXISTS enie_usuarios (id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY, nombre TEXT NOT NULL, único TEXT NOT NULL UNIQUE, administrador BOOLEAN NOT NULL, cifrada TEXT NOT NULL)")
            bd.ejecutar("CREATE TABLE IF NOT EXISTS enie_sesiones (huella TEXT PRIMARY KEY, usuario INTEGER NOT NULL REFERENCES enie_usuarios, caduca DOUBLE PRECISION NOT NULL)")
        }
        // Sin «bin», MySQL diría que Peña y Pena son el mismo nombre, y no distinguiría mayúsculas en las huellas.
        "mysql" => {
            bd.ejecutar("CREATE TABLE IF NOT EXISTS enie_usuarios (id INTEGER PRIMARY KEY AUTO_INCREMENT, nombre VARCHAR(100) NOT NULL, único VARCHAR(100) NOT NULL UNIQUE, administrador BOOLEAN NOT NULL, cifrada VARCHAR(200) NOT NULL) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin")
            bd.ejecutar("CREATE TABLE IF NOT EXISTS enie_sesiones (huella VARCHAR(50) PRIMARY KEY, usuario INTEGER NOT NULL, caduca DOUBLE PRECISION NOT NULL, FOREIGN KEY (usuario) REFERENCES enie_usuarios (id)) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin")
        }
        sino => {
            bd.ejecutar("CREATE TABLE IF NOT EXISTS enie_usuarios (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, único TEXT NOT NULL UNIQUE, administrador INTEGER NOT NULL, cifrada TEXT NOT NULL)")
            bd.ejecutar("CREATE TABLE IF NOT EXISTS enie_sesiones (huella TEXT PRIMARY KEY, usuario INTEGER NOT NULL REFERENCES enie_usuarios, caduca REAL NOT NULL)")
        }
    }
    devolver Cuentas(bd, días)
}
`;
