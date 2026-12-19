# Hoja de ruta de Ñ

**Meta:** un lenguaje en español para aprender a programar y acabar creando aplicaciones reales. La primera es Ñ en vivo, una app para hacer música en directo con el propio lenguaje.

**Estado:** versión 0.1, diciembre de 2026. El lenguaje, el editor musical y la app de Windows funcionan. Faltan Android, las apps de Mac y Linux, y escribir la interfaz en Ñ.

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
- [x] `ñ/datos`: SQLite con transacciones y consultas protegidas contra inyección

### Ñ en vivo
- [x] Bucles sincronizados que se cambian sin parar la música; si la versión nueva falla al sonar, vuelve la anterior
- [x] Seis sintetizadores, nueve percusiones, siete efectos y sonidos propios
- [x] Versión web y app de escritorio con estilo Aero
- [x] Windows en tres formatos: instalador, portable y un solo `.exe`

### Proyecto
- [x] 71 pruebas automáticas del lenguaje, la música y los ejemplos
- [x] Guía del lenguaje en el [README](README.md)

## Por comprobar

Está hecho o configurado, pero nadie lo ha probado todavía:

- [ ] Ejecutar el instalador de Windows y abrir un `.enie` con doble clic
- [ ] Crear y probar el `.dmg` en un Mac
- [ ] Crear y probar el `.AppImage` en Linux
- [ ] Usar PostgreSQL o MySQL con sus librerías de npm

## Fase 1: una base fiable

- [ ] Pruebas automáticas en GitHub con cada cambio, en Windows, Mac y Linux
- [ ] Crear allí las apps de los tres sistemas y publicarlas en *Releases*
- [ ] Guardar en el proyecto las pruebas de la app de escritorio, que hasta ahora se han hecho aparte
- [ ] Elegir una licencia antes de hacer público el repositorio

**Hecho cuando** cada versión se publica sola, probada en los tres sistemas.

## Fase 2: Android

- [ ] Llevar la versión web a Android con Capacitor
- [ ] Adaptar el editor al teclado táctil, con accesos a `{ }`, `" "` y `( )`
- [ ] Medir el retraso del sonido en móviles reales
- [ ] Abrir, guardar y compartir archivos `.enie`

**Hecho cuando** se puede escribir y tocar una canción entera desde el móvil.

## Fase 3: un instrumento para tocar en directo

- [ ] Entrada y salida MIDI
- [ ] Grabar lo que suena en un archivo de audio
- [ ] Ajustar un sonido al tempo sin cambiar su tono
- [ ] Controlar el ataque, la caída y el filtro de cada sintetizador
- [ ] Autocompletado y ayuda dentro del editor
- [ ] Un tutorial musical que enseñe Ñ desde cero

**Hecho cuando** alguien que no conoce Ñ completa el tutorial y toca su propia pieza.

## Fase 4: completar el lenguaje

- [ ] Enumeraciones y una instrucción para elegir entre varios casos
- [ ] Interfaces: lo que comparten varias estructuras
- [ ] Genéricos también en las estructuras
- [ ] Fechas y horas
- [ ] Pruebas escritas en Ñ
- [ ] Extensión de VS Code: colores, errores y autocompletado
- [ ] Formateador de código

**Hecho cuando** un programa de miles de líneas en Ñ se puede mantener con comodidad.

## Fase 5: aplicaciones en Ñ

- [ ] `ñ/web`: interfaces y servidor
- [ ] `ñ/datos` con PostgreSQL y MySQL
- [ ] Compilar un proyecto de Ñ como página web y como app
- [ ] Reescribir la interfaz de Ñ en vivo con el propio lenguaje
- [ ] Un pequeño programa de gestión de ejemplo: clientes, facturas y PDF

**Hecho cuando** la interfaz de Ñ en vivo está escrita en Ñ. Ese es el objetivo original del proyecto.

## Fase 6: comunidad

- [ ] Web del lenguaje, con el editor para probarlo sin instalar nada
- [ ] Documentación completa y ejemplos comentados
- [ ] Forma de compartir canciones y bibliotecas
- [ ] Pedir que GitHub reconozca Ñ; exige que lo usen cientos de repositorios de personas distintas

**Hecho cuando** hay gente que usa Ñ sin conocer a su autor.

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
| Las tildes no distinguen nombres; la ñ, sí | Evita errores al escribir sin confundir `año` y `ano` |
| Electron en lugar de Tauri | El mismo motor de audio en los tres sistemas, y Node para las bases de datos |
| Extensión `.enie` | La `ñ` da problemas en algunas herramientas |
