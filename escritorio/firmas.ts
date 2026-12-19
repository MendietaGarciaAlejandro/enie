/** Lo que ofrece ñ/escritorio. Está aparte porque también lo necesita quien compila la interfaz, que no es la app. */
export const FIRMAS_ESCRITORIO = `
función en_mac(): Lógico
/* Si la ventana tiene el foco. */
función activa(): Lógico
función maximizada(): Lógico
/* "minimizar", "maximizar" o "cerrar". */
función ventana(accion: Texto)

estructura EntradaMenu {
  etiqueta: Texto
  atajo: Texto
  separador: Lógico
}
estructura Menu {
  etiqueta: Texto
  entradas: Lista<EntradaMenu>
}
/* Los menús de la app; en Mac los enseña el sistema. */
función menus(): Lista<Menu>
función pulsar_menu(menu: Número, entrada: Número)
/* Lo que se elige en los menús, con un dato si hace falta. */
función al_ordenar(bloque: (Texto, Texto?) => Nada)

/* El programa con el que se ha abierto la app. */
función programa_pedido(): Texto?
/* Cuál se está editando: los archivos que use se buscan en su carpeta. */
función programa_abierto(ruta: Texto?)
función nombre_de(ruta: Texto): Texto
función en_carpeta_personal(nombre: Texto): Texto
función existe_programa(ruta: Texto): Lógico
estructura Leido {
  texto: Texto
  /* Si las líneas acaban como en Windows, para guardarlo igual. */
  con_retorno: Lógico
}
función leer_programa(ruta: Texto): Leido
función escribir_programa(ruta: Texto, texto: Texto, con_retorno: Lógico)
/* Dónde está un archivo que se ha soltado en la ventana. */
función ruta_de(archivo: Cualquiera): Texto?

suspende función elegir_para_abrir(): Texto?
suspende función elegir_para_guardar(sugerida: Texto): Texto?
/* "guardar", "descartar" o "cancelar". */
suspende función preguntar_si_guardar(nombre: Texto): Texto
/* Para que la app pregunte antes de cerrarse. */
función avisar_de_cambios(hay: Lógico, en_archivo: Lógico)
función cerrar_ya()

/* Lo último que había abierto. Con texto, son cambios que no se guardaron. */
estructura Sesion {
  ruta: Texto?
  texto: Texto?
}
función sesion(): Sesion
función grabar_sesion(ruta: Texto?, texto: Texto?)
`;
