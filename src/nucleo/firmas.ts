/** Lo que existe en todo programa sin usar ningún módulo. Su código está en ejecucion/runtime.ts. */
export const FIRMAS_GLOBALES = `
función mostrar(...valores: Cualquiera)
función nuevo(clase: Cualquiera, ...argumentos: Cualquiera): Cualquiera
estructura Error { mensaje: Texto }
`;

/** Métodos de los tipos del lenguaje. En Lista y Mapa, T es el tipo de los elementos. */
export const FIRMAS_METODOS: Record<string, string> = {
  texto: `
función longitud(): Numero
función mayusculas(): Texto
función minusculas(): Texto
función recortar(): Texto
función dividir(separador: Texto): Lista<Texto>
función contiene(texto: Texto): Logico
función empieza_con(texto: Texto): Logico
función termina_con(texto: Texto): Logico
función posicion(texto: Texto): Numero?
función reemplazar(buscar: Texto, por: Texto): Texto
función parte(desde: Numero, hasta: Numero = 0): Texto
función repetido(veces: Numero): Texto
función rellenar(ancho: Numero, con: Texto = " "): Texto
`,
  numero: `
función redondear(decimales: Numero = 0): Numero
función absoluto(): Numero
función piso(): Numero
función techo(): Numero
función es_entero(): Logico
`,
  decimal: `
función redondear(decimales: Numero = 0): Decimal
función absoluto(): Decimal
función fijo(decimales: Numero): Texto
`,
  lista: `
función longitud(): Numero
función esta_vacia(): Logico
función agregar(valor: T)
función insertar(posicion: Numero, valor: T)
función quitar(posicion: Numero): T
función vaciar()
función contiene(valor: T): Logico
función posicion(valor: T): Numero?
función primero(): T?
función ultimo(): T?
función parte(desde: Numero, hasta: Numero = 0): Lista<T>
función unida(otra: Lista<T>): Lista<T>
función unir(separador: Texto = ", "): Texto
función invertida(): Lista<T>
función sumar(): T
función mapear<U>(funcion_: (T) => U): Lista<U>
función filtrar(condicion: (T) => Logico): Lista<T>
función buscar(condicion: (T) => Logico): T?
función alguno(condicion: (T) => Logico): Logico
función todos(condicion: (T) => Logico): Logico
función reducir<U>(inicial: U, funcion_: (U, T) => U): U
función ordenada(clave: (T) => Cualquiera): Lista<T>
función secuencia(): Secuencia<T>
función emparejar<U>(otra: Lista<U>): Lista<(T, U)>
`,
  secuencia: `
función tomar(cuantos: Numero): Secuencia<T>
función saltar(cuantos: Numero): Secuencia<T>
función tomar_mientras(condicion: (T) => Logico): Secuencia<T>
función mapear<U>(funcion_: (T) => U): Secuencia<U>
función filtrar(condicion: (T) => Logico): Secuencia<T>
función acumular<U>(inicial: U, funcion_: (U, T) => U): Secuencia<U>
función combinar<U, V>(otra: Secuencia<U>, funcion_: (T, U) => V): Secuencia<V>
función unida(otra: Secuencia<T>): Secuencia<T>
función emparejar<U>(otra: Secuencia<U>): Secuencia<(T, U)>
función repetida(): Secuencia<T>
función primero(): T?
función buscar(condicion: (T) => Logico): T?
función reducir<U>(inicial: U, funcion_: (U, T) => U): U
función a_lista(): Lista<T>
/* Una función que da el siguiente valor cada vez que se llama, o nulo al acabar. */
función lector(): () => T?
`,
  mapa: `
función longitud(): Numero
función tiene(clave: Texto): Logico
función obtener(clave: Texto): T?
función quitar(clave: Texto)
función claves(): Lista<Texto>
función valores(): Lista<T>
función pares(): Lista<(Texto, T)>
`,
};
