# Hoja de ruta de Ñ

**Meta:** un lenguaje en español para aprender a programar y acabar creando aplicaciones reales. La primera es Ñ en vivo, una app para hacer música en directo con el propio lenguaje.

**Estado:** versión 0.7, diciembre de 2026. El lenguaje, los dos editores, en la web y en apps para Windows, Mac y Linux, y la extensión de VS Code funcionan. La app de Android también, pero todavía no se publica.

Las fases van en orden de prioridad y no llevan fechas. Cada una termina cuando se cumple su «Hecho cuando».

## Logrado

### Lenguaje
- [x] Compilador a JavaScript con tipos deducidos y errores en español con pistas
- [x] Funciones, estructuras con métodos, listas, mapas, nulos seguros y genéricos en funciones
- [x] `Decimal` exacto para dinero
- [x] Pausas automáticas: nadie tiene que marcar las funciones que esperan
- [x] Módulos propios, de JavaScript y de npm
- [x] Orden `enie` para ejecutar, revisar y compilar a un archivo que funciona con Node

### Bibliotecas
- [x] `ñ/musica`, `ñ/matematicas`, `ñ/tiempo`, `ñ/archivos`
- [x] `ñ/fechas`, la primera escrita en Ñ, y `ñ/pruebas`
- [x] `ñ/datos`: SQLite con transacciones y consultas protegidas contra inyección

### Ñ en vivo
- [x] Bucles sincronizados que se cambian sin parar la música; si la versión nueva falla al sonar, vuelve la anterior
- [x] 22 sintetizadores, 13 percusiones, 18 efectos y sonidos propios
- [x] Versión web y app de escritorio con estilo Aero
- [x] Windows en tres formatos: instalador, portable y un solo `.exe`

### Proyecto
- [x] Pruebas automáticas del lenguaje, la música, la app y todos los ejemplos de la referencia
- [x] [Guía](GUIA.md) del lenguaje

## Por comprobar

Está hecho o configurado, pero nadie lo ha probado todavía:

- [ ] Ejecutar el instalador de Windows y abrir un `.enie` con doble clic
- [ ] Crear y probar el `.dmg` en un Mac
- [ ] Crear y probar el `.AppImage` en Linux
- [x] Usar PostgreSQL o MySQL con sus librerías de npm

## Fase 1: el lenguaje

Las bibliotecas se apoyan en él, así que va primero. Todo lo previsto está hecho, y los patrones musicales ya están escritos enteros en Ñ.

### Tipos
- [x] Enumeraciones con datos y `según` para elegir entre casos
- [x] Interfaces: lo que comparten varias estructuras
- [x] Genéricos en estructuras, interfaces y enumeraciones

### Expresividad
- [x] Añadir métodos a tipos que ya existen, para encadenar: `patrón.rápido(2).al_revés()`
- [x] Operadores propios
- [x] Secuencias que se calculan sobre la marcha, incluso infinitas
- [x] Tuplas, y separar listas y estructuras en variables
- [x] Fechas y horas

### Herramientas
- [x] Pruebas escritas en Ñ
- [x] Formateador de código
- [x] Extensión de VS Code: colores, errores y autocompletado
- [x] [Referencia](REFERENCIA.md) completa del lenguaje

**Hecho cuando** una biblioteca grande, como la de música, se puede escribir entera en Ñ.

## Fase 2: la biblioteca de música

Es la prioridad actual. Tan completa como Sonic Pi y Strudel, con las dos formas de hacer música: bucles paso a paso y patrones que se transforman.

### Lo que hace grande a Sonic Pi
- [x] Muchos más sintetizadores y efectos
- [x] Moldear cada nota: ataque, caída, filtro, lado y vibrato
- [x] Ajustes propios de cada efecto
- [x] Cambiar un sonido o un efecto mientras suena
- [x] Bucles que se avisan y se esperan entre sí
- [x] Azar repetible: la misma semilla da la misma música
- [x] Listas circulares y ritmos euclidianos
- [x] Cortar, estirar y ajustar muestras al tempo sin cambiar su tono

### Lo que hace grande a Strudel
- [x] Una notación breve para escribir ritmos y melodías en un texto
- [x] Patrones por ciclos que se combinan: acelerar, invertir, desplazar, apilar, alternar
- [x] Señales continuas para mover cualquier parámetro
- [x] Bancos de sonidos e instrumentos: SoundFont y grabaciones propias
- [x] Ver la música: notas, ondas y qué parte del código suena

### Conexión con el exterior
- [x] MIDI, de entrada y de salida
- [x] OSC, de entrada y de salida
- [x] Grabar lo que suena en un archivo de audio
- [x] Sincronizar el tempo con otros programas por reloj MIDI

**Hecho cuando** una pieza real de Sonic Pi y otra de Strudel se pueden reescribir en Ñ sin perder nada.

De los dos proyectos se toman ideas, no código.

## Fase 3: el resto de bibliotecas

- [x] `ñ/web`: páginas con botones, campos y listas, escritas enteras en Ñ
- [x] Música dentro de las páginas
- [x] Servidores y peticiones a otros servicios
- [x] Usuarios y contraseñas en los servidores
- [x] `ñ/datos` con PostgreSQL, MySQL y MariaDB
- [x] Compilar un proyecto de Ñ como página web
- [x] Compilarlo como app de escritorio, también los servidores con su página
- [x] Reescribir la interfaz de Ñ en vivo con el propio lenguaje
  - [x] Escribir, ejecutar, ver las notas, la salida y los ejemplos
  - [x] Tus sonidos y grabar
  - [x] La app de escritorio, que ya usa la interfaz nueva
  - [x] La web, que sustituye a la anterior
- [x] Un pequeño programa de gestión de ejemplo
  - [x] Clientes, borradores, facturas con IVA, cobros y vencimientos
  - [x] Los datos de quien factura, y la factura en PDF

**Hecho cuando** la interfaz de Ñ en vivo está escrita en Ñ. Ese era el objetivo original del proyecto, y está cumplido.

## Fase 4: llegar a más gente

### Publicación
- [x] Pruebas automáticas en GitHub con cada cambio, en Windows, Mac y Linux
- [x] Pruebas de la app de escritorio dentro del proyecto
- [x] Crear allí las apps de los tres sistemas y publicarlas en *Releases*
- [x] Licencia: GNU AGPL 3.0, con una excepción para los programas hechos con Ñ

### Android
- [x] Crear apps de Android con las páginas de Ñ, sin más herramientas que las de Android
- [x] Probar Ñ en vivo en un móvil real
- [ ] Publicar su `.apk` con cada versión, firmado con una clave propia
- [x] Adaptar el editor al teclado táctil, con accesos a `{ }`, `" "` y `( )`
- [x] Mirar el retraso del sonido: un Xiaomi 23108RN04Y declara unos 250 ms, sin cortes; pidiendo el mínimo, unos 180
- [ ] Medir ese retraso con un micrófono, y en móviles que Android marque como de baja latencia

### Comunidad
- [x] Autocompletado y ayuda dentro del editor
- [x] Un tutorial musical que enseñe Ñ desde cero, dentro del editor
- [x] Un README que dé ganas de probarlo, con capturas, y la guía aparte
- [x] Web del lenguaje, con el editor para probarlo sin instalar nada
- [x] Compartir canciones con un enlace que las lleva dentro
- [ ] Forma de compartir bibliotecas, y los sonidos propios de una canción
- [ ] Pedir que GitHub reconozca Ñ; exige que lo usen cientos de repositorios de personas distintas

**Hecho cuando** hay gente que usa Ñ sin conocer a su autor.

## Fase 5: rápido y seguro

Lo que hace falta para pasar de proyecto de aficionado a uno en el que se pueda confiar.

### Rendimiento
- [x] Medir cuánto tarda un programa de Ñ frente al mismo escrito en JavaScript, y vigilarlo en las pruebas
- [x] Arreglar lo que más pesaba: los `Decimal`, las funciones que reciben funciones, las listas de listas y `según`
- [ ] Repartir la orden `enie` ya compilada, para que arranque antes: ahora tarda unos 130 ms más que Node solo
- [ ] Medir en el móvil

### Seguridad de Ñ
- [x] Revisar el compilador y el editor: qué puede hacer un programa de otra persona, y qué se le avisa a quien lo abre
- [x] Revisar las apps, que pueden llegar a los archivos del equipo: permisos de la ventana, enlaces y archivos que se abren
- [x] Revisar las librerías de las que depende Ñ, y que GitHub avise cuando una tenga un fallo conocido
- [x] Revisar la extensión de VS Code, y que solo se actualice a versiones firmadas
- [x] Decir en un `SECURITY.md` cómo contar un fallo en privado
- [ ] Firmar las apps, para que se sepa que no las ha cambiado nadie

### Seguridad de lo que se hace con Ñ
- [x] Revisar `ñ/usuarios`: contraseñas, sesiones y recuperación de cuentas
- [x] Revisar `ñ/servidor` y `ñ/web` con los ataques más habituales, como los de la lista de OWASP: código metido en un texto, peticiones desde otra página, archivos fuera de su carpeta o demasiadas peticiones
- [x] Revisar `ñ/datos`: que no se pueda colar una consulta en un dato, y que las contraseñas no salgan en los errores
- [ ] Que lo seguro sea lo que sale sin hacer nada, y que el compilador avise de lo que no lo es
- [x] Una parte de la guía sobre cómo publicar un programa sin sustos: HTTPS, copias de seguridad, claves y datos personales

**Hecho cuando** cada ataque de la lista tiene una prueba que lo intenta y no lo consigue. No sustituye a que lo revise alguien de fuera, que conviene antes de usar Ñ con datos delicados.

## Fase 6: Ñ Studio, la 2.0

Hacer música con Ñ de forma más intuitiva y visual, no solo escribiendo código, y con la calidad de una herramienta profesional. Serán dos programas: Ñ Studio, que crece a partir de Ñ en vivo, y la extensión de VS Code.

### Ñ Studio
- [x] Un prototipo que demuestra lo más difícil: la canción es el código, y la línea de tiempo lo lee y lo cambia
- [x] Guardar bloques de código musical, con su nombre, para usarlos en otras canciones
- [x] Reutilizarlos de forma visual: verlos, escucharlos y colocarlos en una línea de tiempo, al estilo de Suno Studio
- [x] Abrirlo desde la app y desde la web, con las canciones y los bloques en archivos cuando es la app
- [x] Crear bloques sin escribir código: una rejilla para los ritmos y un teclado para las melodías
- [x] Pistas con su volumen, su lado, su eco y su reverberación, que se cambian con mandos y no solo con código
- [x] Que lo visual y el código sean lo mismo: lo que se mueve en pantalla cambia el programa, y al revés
- [x] Notas más o menos fuertes
- [x] Compases que no sean de 4
- [x] Convertir una grabación, o lo que se oye por el micrófono, en una canción con bloques
- [ ] Que se use bien en el móvil
- [x] Separar los instrumentos antes de convertir un audio, en la app
- [ ] Probarlo con canciones cantadas, y usar la tarjeta gráfica para que tarde menos
- [ ] Mandar cada pista a otro programa por MIDI, y llevar canciones a Studio Pro y Bitwig con DAWproject
- [ ] Usar en la app los plugins de música que ya tengas: instrumentos VST3 y CLAP, y después efectos

### Extensión de VS Code
- [x] Programar música en el IDE: ejecutar, cambiarla sin pararla y detenerla
- [x] Ver lo que suena, con el código iluminado, como en Ñ en vivo
- [x] Usar los mismos bloques guardados que en Ñ Studio
- [x] Que se actualice sola
- [ ] Publicarla en la tienda de VS Code

**Hecho cuando** alguien que no programa puede montar una canción con bloques, y quien programa puede abrir esa misma canción y seguirla en código.

## Más adelante, si hace falta

- Sintetizadores propios en WebAssembly, si Web Audio se queda corto
- Otra salida del compilador, como C o WebAssembly, para programas que necesiten más velocidad
- El compilador de Ñ escrito en Ñ

## Fuera de los objetivos

Sistemas operativos, controladores y videojuegos muy exigentes. Intentar cubrirlo todo a la vez es la forma más fácil de abandonar.

## Decisiones tomadas

| Decisión | Motivo |
|---|---|
| Compilar a JavaScript, en vez de .NET, Rust o C | Un solo código para web, escritorio y móvil, con el audio ya resuelto |
| La música es una biblioteca, no parte del lenguaje | Ñ sirve igual para gestión, datos o web |
| El lenguaje, la música, el estudio y la app, en paquetes dentro del mismo repositorio | El lenguaje se puede usar solo, y un cambio que toca a varios sigue siendo un solo commit |
| Las tildes no distinguen nombres; la ñ, sí | Evita errores al escribir sin confundir `año` y `ano` |
| Electron en lugar de Tauri | El mismo motor de audio en los tres sistemas, y Node para las bases de datos |
| Extensión `.enie` | La `ñ` da problemas en algunas herramientas |
