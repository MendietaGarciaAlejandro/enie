# Ñ para VS Code

Soporte para Ñ, el lenguaje de programación en español, en los archivos `.enie`:

- **Colores** para el código, también dentro de los textos: `"Hola, {nombre}"`.
- **Errores mientras escribes**, con la misma explicación que da Ñ al ejecutar.
- **Sugerencias** de nombres, campos, métodos, tipos y casos de una enumeración.
- **Ayuda al pasar el ratón**, e ir a la definición con F12.
- **Formato** con `Mayús + Alt + F`.
- **Ejecutar y pasar las pruebas** con los botones de arriba a la derecha. No hace falta instalar nada más.

## Música

En un programa que usa `ñ/música`:

- **Ctrl + Intro** lo toca, sin guardarlo. Si ya suena, el cambio entra en el siguiente compás, sin parar.
- **Ctrl + .** para la música. También se puede con los botones de arriba a la derecha, o en la barra de abajo.
- **Se ilumina lo que suena** en el propio código.
- **Los bloques de Ñ Studio:** con el botón derecho se guarda una función como bloque, o se pone uno guardado. Están en la carpeta `Ñ Studio` de tu carpeta personal, la misma que usa la app.
- Si un bucle falla, se señala su línea y sigue sonando la versión anterior.

En Mac es Cmd en lugar de Ctrl. El sonido sale del panel «Ñ en vivo», que se abre solo. La primera vez que tocas en cada ventana hay que pulsar un botón en él, porque VS Code no deja sonar a una extensión sin permiso.

Si el programa usa JavaScript, antes de tocarlo pregunta si te fías de quien lo ha escrito: podría leer lo que tengas copiado.

Ahí no se pueden usar archivos, bases de datos ni OSC, ni los sonidos que hayas añadido a Ñ en vivo. «Ejecutar el programa» sí abre archivos y bases de datos, pero escribe las notas en la terminal en lugar de tocarlas.

## Seguridad

Ñ no hace nada en una carpeta de la que no te fías, en el modo restringido de VS Code. «Ejecutar el programa» le da los mismos permisos que tienes tú, como con Python o Node: no ejecutes los de alguien en quien no confíes. Abrir un archivo, o verlo en el editor, no lo ejecuta.

## Actualizaciones

Mira dos veces al día en GitHub si hay una versión nueva y la instala; se usa al recargar la ventana. Solo instala las que llevan la firma de Ñ, y si encuentra una que no la lleva, avisa. Se puede quitar en los ajustes, con `enie.actualizarSola`, o pedir en el momento con «Ñ: Buscar una versión nueva».
