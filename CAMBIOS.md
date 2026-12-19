# Cambios

## Sin publicar

- `a?.b`, para leer algo que puede ser nulo, y `lanzar` como valor: `buscar(id) ?? lanzar "No existe"`.
- Un programa de gestión de ejemplo, con usuarios, clientes y facturas que se guardan en PDF.
- `ñ/usuarios`: contraseñas y sesiones para los servidores, y `antes_de_atender` para cerrar el paso.
- En las páginas, `al_cambiar_ruta`, `cambiar_ruta`, `confirmar` e `imprimir`, para programas con varias pantallas.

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
