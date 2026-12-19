import type { Biblioteca } from "../ejecucion/ejecutor.ts";
import { ErrorEjecucion } from "../ejecucion/errores.ts";

/** ñ/enie: escribir y ejecutar programas de Ñ desde una página. Con ella está hecha la interfaz de Ñ en vivo. */
export const FIRMAS_ENIE = `
/* Algo que ha fallado en un programa, y dónde. */
estructura Fallo {
  mensaje: Texto
  linea: Número?
  columna: Número?
  pista: Texto?
}
/* Una nota o un golpe. Los tiempos, en segundos del reloj de segundo(). */
estructura Sonado {
  cuando: Número
  duracion: Número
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
estructura Leccion {
  titulo: Texto
  explicacion: Lista<Texto>
  codigo: Texto
  reto: Texto
  solucion: Texto
}
función sonidos_propios(): Lista<SonidoPropio>
/* Añade archivos de audio o bancos .sf2, y los recuerda para la próxima vez. Dice cómo se usa cada uno. */
suspende función añadir_sonidos(archivos: Lista<Cualquiera>, al_mostrar: (Texto) => Nada, al_fallar: (Fallo) => Nada)
función quitar_sonido(sonido: SonidoPropio)
función oir_sonido(sonido: SonidoPropio, instrumento: Texto? = nulo)
/* Graba lo que suena hasta terminar_grabación(), y lo guarda en un WAV. Devuelve su nombre, vacío si se cancela, o nulo si no ha sonado nada. */
suspende función grabar(): Texto?
función terminar_grabacion()
/* Los segundos que lleva la grabación; nulo si no se está grabando. */
función grabando(): Número?
/* Ejecuta un programa. Si ya sonaba otro, lo cambia sin parar la música. */
suspende función ejecutar(codigo: Texto, al_mostrar: (Texto) => Nada, al_fallar: (Fallo) => Nada)
función detener_programa()
/* El código ordenado. Si tiene un error, lo cuenta y lo devuelve como estaba. */
función dar_formato(codigo: Texto, al_fallar: (Fallo) => Nada): Texto
función ejemplos(): Lista<Texto>
función ejemplo(nombre: Texto): Texto
/* El tutorial que enseña Ñ desde cero. */
función lecciones(): Lista<Leccion>
/* Los en_vivo que suenan. */
función bucles(): Lista<Texto>
/* El pulso que se está oyendo, sin decimales; nulo si no suena nada. */
función pulso_que_suena(): Número?
/* El segundo que se está oyendo. */
función segundo(): Número
función pulso_en(segundo: Número): Número
función segundo_de(pulso: Número): Número
/* Lo que ha sonado en los últimos segundos y lo que está a punto de sonar. */
función sonados(): Lista<Sonado>
/* La onda que sale por los altavoces, de -1 a 1. */
función onda(puntos: Número = 256): Lista<Número>
/* Un editor con colores. Ilumina lo que suena y marca las líneas que se indiquen. Si cambia «documento», es otro texto: se empieza por el principio y no se puede deshacer hasta el anterior. */
función campo_de_codigo(nombre: Texto, valor: Texto, lineas_mal: Lista<Número> = [], documento: Número = 0, bloque: (Texto) => Nada)
/* Pone el cursor en un sitio del editor. */
función ir_a(linea: Número, columna: Número = 1)
`;

/** Fuera de una página solo sirve para comprobar los programas que la usan. */
export const enie: Biblioteca = {
  firmas: FIRMAS_ENIE,
  crear: () => { throw new ErrorEjecucion("Este programa es una página: se abre con «enie web»"); },
};
