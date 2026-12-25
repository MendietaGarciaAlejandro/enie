/** ñ/enie: escribir y ejecutar programas de Ñ desde una página. Con ella está hecha la interfaz de Ñ en vivo. */
export const FIRMAS_ENIE = `
/* Algo que ha fallado en un programa, y dónde. */
estructura Fallo {
  mensaje: Texto
  línea: Número?
  columna: Número?
  pista: Texto?
}
/* Una nota o un golpe. Los tiempos, en segundos del reloj de segundo(). */
estructura Sonado {
  cuando: Número
  duración: Número
  volumen: Número
  tono: Número?
  muestra: Texto?
  bucle: Texto
}
/* Un sonido añadido por quien usa la página. Un banco tiene muchos instrumentos dentro. */
estructura SonidoPropio {
  nombre: Texto
  es_banco: Lógico
  instrumentos: Lista<Texto>
}
/* Un paso del tutorial. En los textos, lo que va entre acentos graves es código. */
estructura Lección {
  título: Texto
  explicación: Lista<Texto>
  código: Texto
  reto: Texto
  solución: Texto
}
/* Un bloque puesto en la canción de un programa: qué función suena, desde qué compás y cuántos dura. */
estructura BloquePuesto {
  nombre: Texto
  compás: Número
  dura: Número
}
estructura PistaPuesta {
  nombre: Texto
  bloques: Lista<BloquePuesto>
  volumen: Número
  lado: Número
  eco: Número
  reverberación: Número
  callada: Lógico
  /* El canal MIDI por el que sale hacia otro programa, de 1 a 16, o 0 si suena aquí */
  midi: Número
  /* Por qué salida; vacío, la primera que haya */
  salida: Texto
}
/* Una fila de un ritmo dibujado. En «pasos», un signo por paso: x es un golpe, o uno suave, y un punto, nada. */
estructura FilaDeRitmo {
  muestra: Texto
  pasos: Texto
}
/* Una nota de una melodía dibujada, con los pulsos contados desde 0 */
estructura NotaPuesta {
  tono: Número
  pulso: Número
  dura: Número
  /* 1 es lo normal */
  fuerza: Número
}
/* Un bloque que se puede dibujar. La clase es "ritmo", que usa las filas y el paso, o "melodía", que usa lo demás. */
estructura BloqueVisual {
  clase: Texto
  filas: Lista<FilaDeRitmo>
  paso: Número
  notas: Lista<NotaPuesta>
  dura: Número
  sinte: Texto
  volumen: Número
}
/* Cómo se dibuja una función de un programa. Nulo si hace algo más que una rejilla({…}) o unas notas([…]). */
función bloque_visual(código: Texto, nombre: Texto): BloqueVisual?
/* El programa con esa función dibujada de otra forma */
función cambiar_bloque(código: Texto, nombre: Texto, nuevo: BloqueVisual): Texto
/* El código de un bloque de un compás para empezar, "ritmo" o "melodía" */
función bloque_nuevo(clase: Texto, pulsos: Número = 4): Texto
/* Cuántos pulsos tiene cada compás de la canción de un programa */
función compás_de(código: Texto): Número
/* El programa con la canción en compases de otros pulsos */
función cambiar_compás(código: Texto, pulsos: Número): Texto
/* Una fila, para añadirla a un ritmo */
función fila_de_ritmo(muestra: Texto, pasos: Texto): FilaDeRitmo
/* Una nota, para añadirla a una melodía */
función nota_puesta(tono: Número, pulso: Número, dura: Número, fuerza: Número = 1): NotaPuesta
/* El programa con otro nombre para una de sus funciones, en todos los sitios. Nulo si el nombre no vale o ya se usa. */
función llamar_función(código: Texto, nombre: Texto, nuevo: Texto): Texto?
/* 60 es Do4 */
función nombre_de_nota(tono: Número): Texto
/* Los golpes que trae Ñ */
función percusiones(): Lista<Texto>
/* Los sintetizadores que trae Ñ */
función instrumentos(): Lista<Texto>
/* Una canción o un bloque de la carpeta de Ñ Studio */
estructura MúsicaGuardada {
  nombre: Texto
  código: Texto
}
/* Dónde guarda Ñ Studio sus archivos en la app. En un navegador no hay carpeta, y es nulo. */
función carpeta_de_música(): Texto?
/* Lo que hay en un estante de esa carpeta: "canciones" o "bloques". Sin carpeta, nada. */
suspende función leer_música(estante: Texto): Lista<MúsicaGuardada>
/* Guarda algo en un estante de la carpeta de Ñ Studio */
función guardar_música(estante: Texto, nombre: Texto, código: Texto)
/* Cambia el nombre de algo que hay en la carpeta de Ñ Studio */
función renombrar_música(estante: Texto, nombre: Texto, nuevo: Texto)
/* Borra algo de la carpeta de Ñ Studio. No va a la papelera. */
función borrar_música(estante: Texto, nombre: Texto)
/* Enseña la carpeta de Ñ Studio en el equipo */
función abrir_carpeta_de_música()
/* Ejecuta el bloque cuando otro programa cambia algo en la carpeta, y «falla» si no se puede guardar. */
función al_cambiar_música(falla: (Texto) => Nada, bloque: () => Nada)
/* Una canción de Ñ Studio sacada de una grabación */
estructura CanciónOída {
  /* El del archivo, sin su extensión */
  nombre: Texto
  código: Texto
  tempo: Número
  /* Los de cada compás */
  pulsos: Número
  compases: Número
  /* Cuántos bloques distintos tiene */
  bloques: Número
  /* Si hay una voz o una melodía que no se distingue: entonces no se apunta */
  sin_melodía: Lógico
}
/* Escucha un archivo de audio y lo convierte en una canción: tempo, batería, bajo, melodía y acordes. Es aproximado, y todo se hace aquí, sin mandar nada. «al_avanzar» recibe por dónde va, de 0 a 1. */
suspende función canción_de_audio(archivo: Cualquiera, al_avanzar: (Número) => Nada, separar: Lógico = falso): CanciónOída
/* Lo mismo con lo que se oye por el micrófono, hasta que se llama a dejar_de_oír. Es nulo si se ha cancelado. */
suspende función canción_del_micrófono(al_avanzar: (Número) => Nada, separar: Lógico = falso): CanciónOída?
/* Lo que separa los instrumentos de un audio antes de convertirlo: «listo», «falta» si hay que descargarlo, o nulo donde no se puede, como en un navegador */
suspende función separador(): Texto?
/* Descarga lo que separa los instrumentos. Pesa 166 MB y es de otros, con su propia licencia. */
suspende función descargar_separador(al_avanzar: (Número) => Nada)
/* Deja el micrófono, para convertir lo oído o para olvidarlo. */
función dejar_de_oír(convertir: Lógico = verdadero)
/* Los segundos que lleva oyendo el micrófono, o nulo. */
función oyendo(): Número?
/* Una función de un programa, con su código. */
estructura FunciónEscrita {
  nombre: Texto
  código: Texto
}
/* Las pistas de la canción([…]) de un programa, hecha con ñ/estudio. Nulo si está escrita de una forma que no se puede mover, como con cuentas. */
función pistas_de(código: Texto): Lista<PistaPuesta>?
/* El programa con un bloque más en esa pista, que se cuenta desde 0 */
función poner_bloque(código: Texto, pista: Número, función_: Texto, compás: Número, dura: Número = 4): Texto
/* El programa con un bloque en otro sitio. «a_pista» es la pista a la que va */
función mover_bloque(código: Texto, pista: Número, bloque: Número, a_pista: Número, compás: Número, dura: Número): Texto
/* El programa sin ese bloque */
función quitar_bloque(código: Texto, pista: Número, bloque: Número): Texto
/* El programa con una pista más, vacía */
función poner_pista(código: Texto, nombre: Texto): Texto
/* El programa con el nombre y los ajustes de esa pista como los de «nueva». Sus bloques no cambian. */
función cambiar_pista(código: Texto, pista: Número, nueva: PistaPuesta): Texto
/* El programa, con todas las pistas calladas menos una */
función solo_pista(código: Texto, pista: Número): Texto
/* Cambia al momento el volumen y el lado de una pista que suena, sin tocar el programa. */
función mezclar_pista(nombre: Texto, volumen: Número, lado: Número)
/* Descarga la canción de un programa para abrirla en otro: "mid" es un archivo MIDI, que abren casi todos, y "dawproject", para Studio Pro, Bitwig o Cubase, lleva también los bloques y la mezcla. Van las notas, no el sonido. Devuelve los golpes que no tienen su nota en una batería MIDI. */
suspende función llevar_canción(código: Texto, nombre: Texto, formato: Texto): Lista<Texto>
/* Los programas y aparatos a los que se puede mandar una pista por MIDI. La primera vez, el navegador pide permiso. */
suspende función aparatos_midi(): Lista<Texto>
/* El programa sin esa pista ni sus bloques */
función quitar_pista(código: Texto, pista: Número): Texto
/* Las funciones de un programa que pueden ser un bloque: las que no reciben nada. */
función funciones_de(código: Texto): Lista<FunciónEscrita>
/* Mete una función en un programa. Da el programa, y el nombre con que ha quedado, que cambia si ya había otra igual. */
función meter_función(código: Texto, función_: Texto): FunciónEscrita
/* El programa, pero en lugar de la canción suena solo una de sus funciones. */
función solo_función(código: Texto, nombre: Texto): Texto
/* Los añadidos, como lista de SonidoPropio */
función sonidos_propios(): Lista<SonidoPropio>
/* Añade archivos de audio o bancos .sf2, y los recuerda para la próxima vez. Dice cómo se usa cada uno. */
suspende función añadir_sonidos(archivos: Lista<Cualquiera>, al_mostrar: (Texto) => Nada, al_fallar: (Fallo) => Nada)
/* Los añadidos, como lista de SonidoPropio */
función quitar_sonido(sonido: SonidoPropio)
/* Los añadidos, como lista de SonidoPropio */
función oír_sonido(sonido: SonidoPropio, instrumento: Texto? = nulo)
/* Graba lo que suena hasta terminar_grabación(), y lo guarda en un WAV. Devuelve su nombre, vacío si se cancela, o nulo si no ha sonado nada. */
suspende función grabar(): Texto?
/* grabar espera hasta que se termina, guarda un WAV y devuelve su nombre */
función terminar_grabación()
/* Los segundos que lleva la grabación; nulo si no se está grabando. */
función grabando(): Número?
/* Ejecuta un programa. Si ya sonaba otro, lo cambia sin parar la música. Sin con_javascript, el que lo usa no llega a empezar: así se puede tocar el de otra persona. */
suspende función ejecutar(código: Texto, al_mostrar: (Texto) => Nada, al_fallar: (Fallo) => Nada, con_javascript: Lógico = verdadero)
/* Para el programa y calla todo lo que suene */
función detener_programa()
/* El código ordenado. Si tiene un error, lo cuenta y lo devuelve como estaba. */
función dar_formato(código: Texto, al_fallar: (Fallo) => Nada): Texto
/* Los programas de ejemplo */
función ejemplos(): Lista<Texto>
/* Los programas de ejemplo */
función ejemplo(nombre: Texto): Texto
/* Un enlace que lleva el programa dentro: quien lo abra lo tendrá tal como está ahora. «página» es dónde está el editor, contando desde esta. */
suspende función enlace_de(código: Texto, página: Texto = ""): Texto
/* El programa que lleva un enlace, dada su ruta(); nulo si no lleva ninguno o ha llegado cortado. */
suspende función programa_de_enlace(ruta: Texto): Texto?
/* Si un programa usa JavaScript, con el que podría hacer cualquier cosa en la página. */
función usa_javascript(código: Texto): Lógico
/* El tutorial que enseña Ñ desde cero. */
función lecciones(): Lista<Lección>
/* Los en_vivo que suenan. */
función bucles(): Lista<Texto>
/* El pulso que se está oyendo, sin decimales; nulo si no suena nada. */
función pulso_que_suena(): Número?
/* Cuántos pulsos tiene el compás de lo que suena. */
función compás_que_suena(): Número
/* El segundo que se está oyendo. */
función segundo(): Número
/* El reloj de lo que se oye */
función pulso_en(segundo: Número): Número
/* El reloj de lo que se oye */
función segundo_de(pulso: Número): Número
/* Lo que ha sonado en los últimos segundos y lo que está a punto de sonar. */
función sonados(): Lista<Sonado>
/* La onda que sale por los altavoces, de -1 a 1. */
función onda(puntos: Número = 256): Lista<Número>
/* Un editor con colores. Ilumina lo que suena y marca las líneas que se indiquen. Si cambia «documento», es otro texto: se empieza por el principio y no se puede deshacer hasta el anterior. */
función campo_de_código(nombre: Texto, valor: Texto, líneas_mal: Lista<Número> = [], documento: Número = 0, bloque: (Texto) => Nada)
/* Escribe en el editor, donde está el cursor, que se queda entre los dos textos. Si hay algo seleccionado, lo rodea. */
función teclear(antes: Texto, después: Texto = "")
/* Mueve el cursor del editor unas letras: hacia atrás, con un número negativo. */
función mover_cursor(letras: Número)
/* Deshace lo último que se ha escrito en el editor. */
función deshacer()
/* Si se está escribiendo con el teclado de la pantalla, como en un móvil. */
función teclado_a_la_vista(): Lógico
/* Pone el cursor en un sitio del editor. */
función ir_a(línea: Número, columna: Número = 1)
`;
