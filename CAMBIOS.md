# Cambios

## Sin publicar

**De Ñ Studio a otros programas**
- Una canción se puede descargar como DAWproject, para seguirla en Studio Pro, Bitwig o Cubase, o como MIDI, que abren casi todos. Van las notas, los bloques, la mezcla y el tempo; los instrumentos los pones allí.
- Una pista puede sonar en otro programa o aparato por MIDI. En código, `pista(…, midi: 2)`, y fuera de Ñ Studio, `con_midi(canal: 2) { … }`.

## 0.7.0

Arregla un fallo de seguridad de Ñ Studio, y aprende a convertir una grabación en una canción.

**Seguridad: si usas la app, actualízala**
- En la app de escritorio, una canción de otra persona podía leer cualquier archivo del equipo al tocarla en Ñ Studio, y mandarlo por internet. Pasa en la 0.5.0 y la 0.6.0. Hasta que actualices, no toques ahí canciones que no sean tuyas. La web y Android no tenían este fallo.
- Las canciones de Ñ Studio ya no pueden usar JavaScript, ni en la app ni en la web. Con él podían borrar las demás.
- La primera vez que lo abras en la app actualizada, Ñ Studio no recordará en qué canción estabas. Tus canciones, tus bloques y tus sonidos siguen ahí.

**De un audio a una canción, en Ñ Studio**
- Escucha una grabación, o lo que suena por el micrófono, y la escribe con bloques: tempo, compás, batería, bajo, melodía y acordes. Es aproximado, y sirve para empezar desde ahí.
- En la app se pueden separar antes los instrumentos, y así el bajo y los acordes salen mejor. Lo hace [Demucs](https://github.com/facebookresearch/demucs), un modelo que se descarga aparte, 166 MB, y solo si lo pides.
- El audio no sale del equipo.

**La extensión de VS Code**
- Se actualiza sola, y solo a versiones firmadas. Hay que instalar esta a mano una última vez.
- Si un programa que vas a tocar usa JavaScript, pregunta antes si te fías de quien lo ha escrito, porque podría leer lo que tengas copiado.

**Lo demás**
- En una app hecha con `enie app`, `pedir` solo llega a los archivos que van dentro de ella, no a los del equipo.
- `usar "./golpes"` encuentra `golpes.enie` aunque al lado haya una carpeta que se llame `golpes`.
- Las herramientas con las que se crean las apps ya no tienen avisos de seguridad graves. No afectaban a lo que se reparte.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.7.0/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.7.0-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.7.0-portable.zip` |
| Windows, un solo archivo | `enie-0.7.0-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |
| VS Code | `enie-vscode.vsix`: se instala desde el menú de las extensiones, con «Instalar desde VSIX…» |
| Móvil | nada: abre [el editor](https://mendietagarciaalejandro.github.io/enie/editor/) en el navegador |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. En el editor de la app, un programa de Ñ tiene los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.6.0

Ñ Studio aprende a tocar más o menos fuerte, y a contar hasta tres.

**Ñ Studio, en pruebas**
- Cada nota de una melodía tiene su fuerza: se arrastra su barra, debajo del teclado. En el código es un cuarto valor, `(Do4, 0, 1, 0.5)`, y las melodías de antes valen igual.
- Compases de 2 a 8 pulsos. Se elige en el menú de la canción, y los bloques dibujados se adaptan. En el código es `canción([…], pulsos: 3)`.
- En el móvil sigue costando un poco.

**El lenguaje**
- `pulsos_por_compás(3)` sirve para cualquier música: los cambios entran al empezar un compás, y un vals ya no se descoloca al tocarlo en directo. Ñ en vivo y la extensión de VS Code cuentan igual.
- A una tupla le pueden faltar los últimos valores si admiten `nulo`: `(1, 2)` vale donde se espera `(Número, Número, Número?)`.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.6.0/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.6.0-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.6.0-portable.zip` |
| Windows, un solo archivo | `enie-0.6.0-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |
| VS Code | `enie-vscode.vsix`: se instala desde el menú de las extensiones, con «Instalar desde VSIX…» |
| Móvil | nada: abre [el editor](https://mendietagarciaalejandro.github.io/enie/editor/) en el navegador |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. En el editor de la app, un programa de Ñ tiene los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.5.0

Canciones que se montan con el ratón, y música desde VS Code.

**Ñ Studio, en pruebas**
- Los ritmos se marcan en una rejilla y las melodías se dibujan sobre un teclado. Cada uno es un bloque, y los bloques se colocan en una línea de tiempo.
- Cada pista tiene su volumen, su lado, su eco y su reverberación.
- Todo es código de Ñ, y está a la vista: si cambias uno, cambia el otro.
- En la app está en el menú Ver, y guarda cada canción y cada bloque en un archivo. También está [en la web](https://mendietagarciaalejandro.github.io/enie/estudio/), donde se quedan en el navegador.
- Está en pruebas: puede cambiar, los compases son siempre de 4 pulsos y en el móvil cuesta un poco.

**La extensión de VS Code**
- Toca música. `Ctrl + Intro` toca el programa o cambia lo que suena sin pararlo, y `Ctrl + .` lo para. Mientras, se ilumina el código que se oye.
- Guarda funciones como bloques y pone los que ya tengas, que son los mismos de la app de Ñ Studio.
- Ahora se descarga aquí. Antes había que crearla desde el código.

**El lenguaje**
- `durante(4) { … }` ejecuta un bloque y lo corta a los 4 pulsos.
- `mezclar("batería", volumen: 0.5, lado: -0.3)` cambia al momento todo lo que suena en un `en_vivo`.
- La biblioteca [`ñ/estudio`](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.5.0/REFERENCIA.md#ñestudio), que es la que usa Ñ Studio.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.5.0/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.5.0-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.5.0-portable.zip` |
| Windows, un solo archivo | `enie-0.5.0-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |
| VS Code | `enie-vscode.vsix`: se instala desde el menú de las extensiones, con «Instalar desde VSIX…» |
| Móvil | nada: abre [el editor](https://mendietagarciaalejandro.github.io/enie/editor/) en el navegador |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. En el editor de la app, un programa de Ñ tiene los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.4.2

Arregla más fallos de seguridad, esta vez en los programas compartidos y en las apps.

**Si has hecho una app con `enie app`, sobre todo si lleva un servidor dentro, actualiza y vuelve a crearla.** La web ya está arreglada: no hay que hacer nada.

**Seguridad**
- Un programa que no usa `"js"` ya no puede llegar a JavaScript por otro camino. En la web, uno que viniera en un enlace podía hacerlo sin que saltase el aviso, si se le daba a ejecutar.
- Las apps hechas con un servidor dentro solo atienden a su propia ventana. Antes podía pedirles datos cualquier otro programa del equipo.
- Las apps solo ejecutan lo que llevan dentro, y nadie puede usarlas para ejecutar otra cosa en su nombre.
- En Windows y Mac, Ñ en vivo pregunta antes de ejecutar por primera vez un programa que se ha descargado de internet.

**Documentación**
- [Cómo contar un fallo de seguridad](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.4.2/SECURITY.md) en privado.
- [Cómo publicar un programa sin sustos](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.4.2/GUIA.md#publicar-un-programa-sin-sustos): HTTPS, claves, copias de seguridad y datos personales.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.4.2/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.4.2-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.4.2-portable.zip` |
| Windows, un solo archivo | `enie-0.4.2-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |
| Móvil | nada: abre [el editor](https://mendietagarciaalejandro.github.io/enie/editor/) en el navegador |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. Un programa de Ñ tiene en la app los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.4.1

Arregla fallos de seguridad y va más rápido.

**Si tienes en internet un servidor o una página hechos con Ñ, actualiza y vuelve a crearlos.** Si solo usas el editor, estos fallos no te afectan.

**Seguridad**
- Con `antes_de_atender`, una dirección escrita de cierta forma podía esquivar una comprobación hecha con el principio de `p.ruta`. El programa de gestión de ejemplo compara rutas enteras, y ahí no pasaba.
- En Windows, `servir_carpeta` podía enseñar un archivo oculto por su nombre corto. Tampoco sigue ya los enlaces que lleven fuera de la carpeta.
- `enlace` no reconocía todas las formas de escribir una dirección que ejecuta código. Ahora lo comprueba también `atributo`.
- Mandar nombres enormes o muchos intentos de entrar ya no llena la memoria ni deja fuera a los demás. Un número con millones de cifras tampoco para el programa.
- Con una sesión abierta no se puede probar la contraseña sin parar.
- Las páginas de `servir_página` solo ejecutan su propio programa, y otra web no puede enseñarlas dentro de la suya. **Si la tuya carga código de otro sitio, dejará de hacerlo.**

**Velocidad**
- Las cuentas con `Decimal` van unas nueve veces más rápido; las funciones que reciben otras funciones, unas seis; y las listas dentro de listas, más del doble. Los resultados son los mismos.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.4.1/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.4.1-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.4.1-portable.zip` |
| Windows, un solo archivo | `enie-0.4.1-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |
| Móvil | nada: abre [el editor](https://mendietagarciaalejandro.github.io/enie/editor/) en el navegador |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. Un programa de Ñ tiene en la app los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.4.0

Ñ se puede probar sin instalar nada: https://mendietagarciaalejandro.github.io/enie/

**Si usas la app en Windows, actualiza.** La 0.3 podía no guardar los cambios pendientes cuando otro programa, como un antivirus, tenía abierto ese archivo en aquel momento. Si después se cerraba de golpe, esos cambios se perdían.

**El editor**
- «Compartir» hace un enlace con el programa dentro. No se sube a ningún sitio, y quien lo abre no pierde el programa que tuviera. Los sonidos propios no caben en él.
- Funciona en el móvil. Con el teclado abierto quedan a la vista el código, los errores y una fila de teclas con `{ }`, `( )`, `" "`, las flechas y deshacer.

**Hacer apps**
- `enie app` convierte una página o un servidor escritos en Ñ en una app para Windows, Mac o Linux, la del sistema en que se haga.
- `enie app --android` hace un `.apk` con una página. Necesita las herramientas de Android.
- `enie compilar` incluye las páginas que sirva el programa.

**Bases de datos**
- `ñ/datos` y `ñ/usuarios` funcionan también con PostgreSQL, MySQL y MariaDB: `abrir("postgres://…")`.

**La extensión de VS Code**
- Una vez instalada no podía ejecutar programas. Ya puede.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.4.0/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.4.0-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.4.0-portable.zip` |
| Windows, un solo archivo | `enie-0.4.0-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |
| Móvil | nada: abre [el editor](https://mendietagarciaalejandro.github.io/enie/editor/) en el navegador |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. Un programa de Ñ tiene en la app los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.3.0

Para quien empieza: Ñ en vivo ahora enseña Ñ, y ayuda mientras escribes.

**Ñ en vivo**
- Un tutorial de 17 lecciones cortas, con música, que enseña Ñ desde cero. Se abre con el botón «Aprender», y no toca el programa que tengas.
- Sugerencias al escribir: lo que vale en cada sitio, también los instrumentos, los efectos, las escalas y tus propios sonidos.
- Qué hace cada cosa, al dejar el ratón encima o con F1. De tus funciones cuenta el comentario que tengan encima.

**La extensión de VS Code**
- Esas mismas explicaciones, y sugerencias dentro de los textos.

**Servidores**
- `enie contraseña datos.db` pone otra contraseña a quien la haya olvidado, también a quien administra.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.3.0/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.3.0-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.3.0-portable.zip` |
| Windows, un solo archivo | `enie-0.3.0-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. Un programa de Ñ tiene en la app los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.2.0

Ñ ya sirve para hacer un programa de gestión completo, y lo lleva de ejemplo.

**El lenguaje**
- `a?.b` lee algo que puede ser nulo: si `a` lo es, el resultado también.
- `lanzar` sirve como valor: `buscar(id) ?? lanzar "No existe"`.
- Una función que solo lanza un error vale donde se espera cualquier otra.

**Páginas y servidores**
- `ñ/usuarios`: cuentas con contraseña y sesiones, y `antes_de_atender` para cerrar el paso a quien no haya entrado.
- Páginas con varias pantallas, cada una con su dirección: `al_cambiar_ruta` y `cambiar_ruta`. También `confirmar` e `imprimir`.

**Ejemplos**
- Un [programa de gestión](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.2.0/ejemplos/gestion/servidor.enie) con usuarios, clientes, facturas con IVA, cobros y PDF. Es una muestra: no cumple lo que la ley pide a los programas de facturación.

**Licencia:** GNU AGPL 3.0, con una [excepción](https://github.com/MendietaGarciaAlejandro/enie/blob/v0.2.0/EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.2.0-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.2.0-portable.zip` |
| Windows, un solo archivo | `enie-0.2.0-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. Un programa de Ñ tiene en la app los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.

## 0.1.0

Primera versión de Ñ, un lenguaje de programación de propósito general con sintaxis en español, y de Ñ en vivo, la app para hacer música en directo con él.

**El lenguaje**
- Tipos que se deducen solos, con errores en español que dicen qué línea falla y dan pistas.
- Estructuras, interfaces, enumeraciones, genéricos, tuplas, secuencias y operadores propios.
- `Decimal` exacto para el dinero, y funciones que esperan sin escribir nada especial.
- Órdenes para ejecutar, revisar, formatear, probar y compilar, y extensión para VS Code.

**Ñ en vivo**
- Bucles que se cambian sin parar la música, y patrones con una notación breve.
- 22 sintetizadores, 18 efectos, percusión, sonidos propios y bancos SoundFont.
- Ilumina el código que suena, dibuja las notas y graba en WAV.
- MIDI y OSC, de entrada y de salida.
- Su interfaz está escrita en Ñ.

**Páginas y servidores**
- `ñ/web` para hacer páginas, también con música; `ñ/servidor` y `ñ/datos` para lo que hay detrás.

**Licencia:** GNU AGPL 3.0, con una [excepción](EXCEPCION.md) para que los programas hechos con Ñ sean de quien los hace.

**Qué archivo descargar**

| Sistema | Archivo |
|---|---|
| Windows, para instalar | `enie-0.1.0-instalador.exe` |
| Windows, para llevar en un USB | `enie-0.1.0-portable.zip` |
| Windows, un solo archivo | `enie-0.1.0-unico.exe` |
| Mac | el `.dmg`: `arm64` para los Apple Silicon y `x64` para los Intel |
| Linux | el `.AppImage` |

Las apps no están firmadas, así que Windows y Mac avisan al abrirlas la primera vez. Un programa de Ñ tiene en la app los mismos permisos que tú: no ejecutes los de alguien en quien no confíes.
