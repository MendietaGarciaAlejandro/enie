# Seguridad

Si encuentras un fallo de seguridad en Ñ, cuéntamelo en privado, sin abrir una incidencia: en la pestaña [Security](https://github.com/MendietaGarciaAlejandro/enie/security/advisories/new) del repositorio, con «Report a vulnerability».

Ayuda mucho que digas con qué versión pasa, qué se puede conseguir con él y cómo repetirlo, aunque sea con un programa de tres líneas.

Es un proyecto personal, así que no puedo prometer plazos. Lo que sí haré es contestar, arreglarlo y contarlo en las notas de la versión, con tu nombre si quieres.

Solo se arregla la última versión publicada.

## Qué cuenta como fallo

- Que un servidor o una página hechos con Ñ dejen hacer a otra persona algo que su programa no permite.
- Que un programa abierto en la web desde un enlace ejecute JavaScript sin que salte el aviso.
- Que una canción que se toca en Ñ Studio lea archivos del equipo, use JavaScript o cambie las demás canciones.
- Que abrir un archivo en VS Code ejecute algo, o que la extensión se actualice a una versión sin la firma de Ñ.
- Que una app hecha con `enie app` deje entrar a otro programa, o ejecute algo que no lleva dentro.

## Qué no

Un programa de Ñ que se ejecuta en el editor de la app o en la terminal puede leer, cambiar y borrar tus archivos, igual que uno de Python o de Node. No es un fallo, es para lo que sirve. No ejecutes los de alguien en quien no confíes.

No lo ha revisado ningún especialista de fuera. Si vas a guardar datos delicados de otras personas, pide antes que alguien lo mire.
