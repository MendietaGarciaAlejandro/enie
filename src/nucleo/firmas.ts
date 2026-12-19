/** Lo que existe en todo programa sin usar ningún módulo. Su código está en ejecucion/runtime.ts. */
export const FIRMAS_GLOBALES = `
/* Escribe uno o varios valores en la salida */
función mostrar(...valores: Cualquiera)
/* Crea un objeto de una clase de JavaScript */
función nuevo(clase: Cualquiera, ...argumentos: Cualquiera): Cualquiera
estructura Error { mensaje: Texto }
`;

/** Métodos de los tipos del lenguaje. En Lista y Mapa, T es el tipo de los elementos. */
export const FIRMAS_METODOS: Record<string, string> = {
  texto: `
/* Cuántas letras tiene */
función longitud(): Número
/* El texto en mayúsculas */
función mayúsculas(): Texto
/* El texto en minúsculas */
función minúsculas(): Texto
/* Sin espacios al principio ni al final */
función recortar(): Texto
/* Una lista con los trozos */
función dividir(separador: Texto): Lista<Texto>
/* Si lo lleva dentro */
función contiene(texto: Texto): Lógico
/* Si empieza así */
función empieza_con(texto: Texto): Lógico
/* Si termina así */
función termina_con(texto: Texto): Lógico
/* Dónde aparece, o nulo */
función posición(texto: Texto): Número?
/* Con todas las apariciones cambiadas */
función reemplazar(buscar: Texto, por: Texto): Texto
/* Un trozo, sin incluir «hasta». Con números negativos o 0 cuenta desde el final */
función parte(desde: Número, hasta: Número = 0): Texto
/* El texto varias veces seguidas */
función repetido(veces: Número): Texto
/* Alargado por el final hasta ese ancho */
función rellenar(ancho: Número, con: Texto = " "): Texto
`,
  numero: `
/* Redondeado; la mitad va hacia fuera: 2,5 es 3 */
función redondear(decimales: Número = 0): Número
/* Sin signo */
función absoluto(): Número
/* El entero de debajo: 2.7 es 2 */
función piso(): Número
/* El entero de encima: 2.1 es 3 */
función techo(): Número
/* Si no tiene decimales */
función es_entero(): Lógico
`,
  decimal: `
/* Redondeado, como en una factura */
función redondear(decimales: Número = 0): Decimal
/* Sin signo */
función absoluto(): Decimal
/* Un texto con justo esos decimales: "1.50" */
función fijo(decimales: Número): Texto
`,
  lista: `
/* Cuántos hay */
función longitud(): Número
/* Si no hay ninguno */
función está_vacía(): Lógico
/* Lo pone al final */
función agregar(valor: T)
/* Lo pone en esa posición */
función insertar(posición: Número, valor: T)
/* Lo quita y lo devuelve */
función quitar(posición: Número): T
/* La deja sin nada */
función vaciar()
/* Si ese valor está */
función contiene(valor: T): Lógico
/* En qué posición está, o nulo si no está */
función posición(valor: T): Número?
/* El primero, o nulo si está vacía */
función primero(): T?
/* El último, o nulo si está vacía */
función último(): T?
/* Un trozo, sin incluir «hasta». Con números negativos o 0 cuenta desde el final */
función parte(desde: Número, hasta: Número = 0): Lista<T>
/* Los valores de las dos, unos detrás de otros */
función unida(otra: Lista<T>): Lista<T>
/* Un texto con todos, separados por lo que digas */
función unir(separador: Texto = ", "): Texto
/* Los mismos valores, al revés */
función invertida(): Lista<T>
/* La suma, si son Número o Decimal */
función sumar(): T
/* Otra lista, con lo que dé la función para cada valor: [1, 2].mapear(x => x * 10) es [10, 20] */
función mapear<U>(función_: (T) => U): Lista<U>
/* Otra lista, solo con los que cumplen la condición */
función filtrar(condición: (T) => Lógico): Lista<T>
/* El primero que cumple la condición, o nulo */
función buscar(condición: (T) => Lógico): T?
/* Si alguno cumple la condición */
función alguno(condición: (T) => Lógico): Lógico
/* Si todos cumplen la condición */
función todos(condición: (T) => Lógico): Lógico
/* Los junta de uno en uno: f(acumulado, valor) */
función reducir<U>(inicial: U, función_: (U, T) => U): U
/* Otra lista, de menor a mayor según lo que dé la función: l.ordenada(x => x) */
función ordenada(clave: (T) => Cualquiera): Lista<T>
/* Una secuencia con sus valores */
función secuencia(): Secuencia<T>
/* Tuplas con uno de cada lista */
función emparejar<U>(otra: Lista<U>): Lista<(T, U)>
`,
  secuencia: `
/* Solo los primeros */
función tomar(cuántos: Número): Secuencia<T>
/* Todos menos los primeros */
función saltar(cuántos: Número): Secuencia<T>
/* Hasta el primero que no cumpla la condición */
función tomar_mientras(condición: (T) => Lógico): Secuencia<T>
/* Lo que dé la función para cada valor */
función mapear<U>(función_: (T) => U): Secuencia<U>
/* Solo los que cumplen la condición */
función filtrar(condición: (T) => Lógico): Secuencia<T>
/* Cada paso de un reducir */
función acumular<U>(inicial: U, función_: (U, T) => U): Secuencia<U>
/* Lo que dé la función con un valor de cada secuencia */
función combinar<U, V>(otra: Secuencia<U>, función_: (T, U) => V): Secuencia<V>
/* Una detrás de otra */
función unida(otra: Secuencia<T>): Secuencia<T>
/* Tuplas con uno de cada secuencia */
función emparejar<U>(otra: Secuencia<U>): Secuencia<(T, U)>
/* Vuelta a empezar, para siempre */
función repetida(): Secuencia<T>
/* El primero, o nulo si no hay ninguno */
función primero(): T?
/* El primero que cumple la condición, o nulo */
función buscar(condición: (T) => Lógico): T?
/* Los junta de uno en uno: función(acumulado, valor) */
función reducir<U>(inicial: U, función_: (U, T) => U): U
/* Una lista con todos. No puede ser infinita */
función a_lista(): Lista<T>
/* Una función que da el siguiente valor cada vez que se llama, o nulo al acabar. */
función lector(): () => T?
`,
  mapa: `
/* Cuántas claves tiene */
función longitud(): Número
/* Si existe esa clave */
función tiene(clave: Texto): Lógico
/* Su valor, o nulo */
función obtener(clave: Texto): T?
/* La quita */
función quitar(clave: Texto)
/* Una lista con las claves */
función claves(): Lista<Texto>
/* Una lista con los valores */
función valores(): Lista<T>
/* Una lista de tuplas (clave, valor) */
función pares(): Lista<(Texto, T)>
`,
};
