/** Lo que existe en todo programa sin usar ningún módulo. Su código está en ejecucion/runtime.ts. */
export const FIRMAS_GLOBALES = `
función mostrar(...valores: Cualquiera)
función nuevo(clase: Cualquiera, ...argumentos: Cualquiera): Cualquiera
estructura Error { mensaje: Texto }
`;

/** Métodos de los tipos del lenguaje. En Lista y Mapa, T es el tipo de los elementos. */
export const FIRMAS_METODOS: Record<string, string> = {
  texto: `
función longitud(): Número
función mayusculas(): Texto
función minusculas(): Texto
función recortar(): Texto
función dividir(separador: Texto): Lista<Texto>
función contiene(texto: Texto): Lógico
función empieza_con(texto: Texto): Lógico
función termina_con(texto: Texto): Lógico
función posicion(texto: Texto): Número?
función reemplazar(buscar: Texto, por: Texto): Texto
función parte(desde: Número, hasta: Número = 0): Texto
función repetido(veces: Número): Texto
función rellenar(ancho: Número, con: Texto = " "): Texto
`,
  numero: `
función redondear(decimales: Número = 0): Número
función absoluto(): Número
función piso(): Número
función techo(): Número
función es_entero(): Lógico
`,
  decimal: `
función redondear(decimales: Número = 0): Decimal
función absoluto(): Decimal
función fijo(decimales: Número): Texto
`,
  lista: `
función longitud(): Número
función esta_vacia(): Lógico
función agregar(valor: T)
función insertar(posicion: Número, valor: T)
función quitar(posicion: Número): T
función vaciar()
función contiene(valor: T): Lógico
función posicion(valor: T): Número?
función primero(): T?
función ultimo(): T?
función parte(desde: Número, hasta: Número = 0): Lista<T>
función unida(otra: Lista<T>): Lista<T>
función unir(separador: Texto = ", "): Texto
función invertida(): Lista<T>
función sumar(): T
función mapear<U>(funcion_: (T) => U): Lista<U>
función filtrar(condicion: (T) => Lógico): Lista<T>
función buscar(condicion: (T) => Lógico): T?
función alguno(condicion: (T) => Lógico): Lógico
función todos(condicion: (T) => Lógico): Lógico
función reducir<U>(inicial: U, funcion_: (U, T) => U): U
función ordenada(clave: (T) => Cualquiera): Lista<T>
función secuencia(): Secuencia<T>
función emparejar<U>(otra: Lista<U>): Lista<(T, U)>
`,
  secuencia: `
función tomar(cuantos: Número): Secuencia<T>
función saltar(cuantos: Número): Secuencia<T>
función tomar_mientras(condicion: (T) => Lógico): Secuencia<T>
función mapear<U>(funcion_: (T) => U): Secuencia<U>
función filtrar(condicion: (T) => Lógico): Secuencia<T>
función acumular<U>(inicial: U, funcion_: (U, T) => U): Secuencia<U>
función combinar<U, V>(otra: Secuencia<U>, funcion_: (T, U) => V): Secuencia<V>
función unida(otra: Secuencia<T>): Secuencia<T>
función emparejar<U>(otra: Secuencia<U>): Secuencia<(T, U)>
función repetida(): Secuencia<T>
función primero(): T?
función buscar(condicion: (T) => Lógico): T?
función reducir<U>(inicial: U, funcion_: (U, T) => U): U
función a_lista(): Lista<T>
/* Una función que da el siguiente valor cada vez que se llama, o nulo al acabar. */
función lector(): () => T?
`,
  mapa: `
función longitud(): Número
función tiene(clave: Texto): Lógico
función obtener(clave: Texto): T?
función quitar(clave: Texto)
función claves(): Lista<Texto>
función valores(): Lista<T>
función pares(): Lista<(Texto, T)>
`,
};
