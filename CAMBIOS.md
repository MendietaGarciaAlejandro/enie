# Cambios

## Sin publicar

- Ñ tiene web, con el editor para probarlo sin instalar nada: https://mendietagarciaalejandro.github.io/enie/
- «Compartir» copia un enlace con el programa dentro. Al abrirlo, el programa que tuvieras sigue guardado.
- `enie app --android` hace una app de Android con una página escrita en Ñ.
- El editor se adapta a los móviles: al salir el teclado quedan el código, los errores y una fila de teclas con `{ }`, `( )`, `" "`, las flechas y deshacer.
- `enie app` hace una app de escritorio con una página o un servidor escritos en Ñ, para Windows, Mac o Linux.
- `enie compilar` incluye las páginas que sirva el programa.
- Arreglado: en Windows, si otro programa tenía abierto un momento el archivo donde la app guarda lo que no has guardado tú, esos cambios no se recuperaban tras un cierre brusco.
- Arreglado: la extensión de VS Code, instalada, no podía ejecutar programas.
- `ñ/datos` y `ñ/usuarios` con PostgreSQL, MySQL y MariaDB, además de SQLite: `abrir("postgres://…")`.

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
