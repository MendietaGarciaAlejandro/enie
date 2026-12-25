# Ñ

Un lenguaje de programación en español. Puedes [probarlo en el navegador](https://mendietagarciaalejandro.github.io/enie/), sin instalar nada.

![El editor de Ñ con una canción sonando](estudio/paginas/portada/publico/editor.png)

Programo en Kotlin y en C#, y a las variables y a las funciones les pongo nombres en español. El resto del código sigue en inglés, claro. Ñ empezó como un reto personal: hacer un lenguaje en el que también el resto estuviera en español.

```enie
estructura Factura {
    cliente: Texto
    importe: Decimal
    pagada: Lógico
}

constante facturas = [
    Factura("Ana", 120.50, verdadero),
    Factura("Luis", 80, falso),
    Factura("Begoña", 45.20, falso),
]

para f en facturas.filtrar(f => no f.pagada) {
    mostrar("{f.cliente} debe {f.importe} €") // → Luis debe 80 €
}
```

Tiene tipos, aunque casi nunca hay que escribirlos, y si algo no encaja te lo dice antes de ejecutar, también en español. Por debajo se traduce a JavaScript. Por eso el mismo lenguaje funciona en el navegador, en la terminal y dentro de una app.

## Hacer música

Es lo más divertido de enseñar. Ñ en vivo, el editor de la captura, toca el programa mientras lo escribes: cambias una nota, le das otra vez a ejecutar y el cambio entra a tiempo, sin parar la canción. Si conoces Sonic Pi o Strudel, la idea viene de ahí.

```enie
usar "ñ/música"

en_vivo "batería" {
    tocar(bombo)
    esperar(1)
    tocar(caja)
    esperar(1)
}

en_vivo "melodía" {
    nota(elegir([Do4, Mi4, Sol4, La4]), 0.5)
    esperar(0.5)
}
```

Si no has programado nunca, dale a «Aprender». Son 17 lecciones cortas: en la primera tocas una nota y en la última ya tienes una canción.

Cuando te guste cómo suena, «Compartir» mete el programa entero en un enlace. Quien lo abra puede tocarlo y cambiarlo.

Y si prefieres no escribir, en [Ñ Studio](https://mendietagarciaalejandro.github.io/enie/estudio/) se dibujan los ritmos y las melodías y se montan las canciones con el ratón. Todo lo que haces ahí es código de Ñ, y lo puedes ver y cambiar. Está en pruebas.

## En el móvil

<p>
  <img src="capturas/movil-sonando.png" width="270" alt="Ñ en vivo en un móvil, con tres bucles sonando">
  <img src="capturas/movil-escribiendo.png" width="270" alt="Escribiendo en el móvil, con una fila de teclas para las llaves y los paréntesis">
</p>

El editor también va en el móvil, con una fila de teclas para los signos que en esos teclados cuesta encontrar. En mi Xiaomi el sonido sale con un cuarto de segundo de retraso. Para programar una canción da igual; para tocarla con un teclado, no tanto.

## No todo es música

<img src="capturas/caja-de-ritmos.png" width="640" alt="Una caja de ritmos en una página, con cuatro pistas de dieciséis pasos">

Esta caja de ritmos es una página escrita en Ñ, [en menos de cien líneas](ejemplos/caja_de_ritmos.enie). El editor también está hecho en Ñ, y [la portada de la web](estudio/paginas/portada/portada.enie).

Además se pueden hacer servidores con su base de datos (SQLite, PostgreSQL, MySQL o MariaDB). Hay un [programa de gestión](ejemplos/gestion) de ejemplo, con usuarios, clientes y facturas. Y con `enie app` cualquiera de esos programas se convierte en una app de Windows, Mac o Linux. Las páginas, también en una de Android.

## Instalarlo

Para hacer música o probar el lenguaje basta con [la web](https://mendietagarciaalejandro.github.io/enie/editor/). La app de escritorio, que además abre y guarda archivos, está en [Releases](https://github.com/MendietaGarciaAlejandro/enie/releases/latest). No va firmada, así que Windows y Mac protestan la primera vez que la abres. Ahí está también la [extensión de VS Code](GUIA.md#vs-code), que corrige mientras escribes y toca música.

Para ejecutar tus programas desde la terminal hace falta Node 24 o posterior:

```
git clone https://github.com/MendietaGarciaAlejandro/enie
cd enie
npm install
node enie.ts ejemplos/hola.enie
```

La [guía](GUIA.md) explica todo lo que se puede hacer y la [referencia](REFERENCIA.md) tiene cada función.

## En qué punto está

Es un proyecto personal. Lo hago para mí, para enseñárselo a mis amigos y, más adelante, para mi portfolio. Funciona y tiene muchas pruebas, pero todavía cambia de una versión a otra.

Quiero que deje de ser un proyecto de aficionado: que vaya más rápido y que sirva para hacer apps de verdad. También quiero una versión 2 del editor en la que se pueda montar una canción con bloques, sin tener que escribirlo todo. Está todo en la [hoja de ruta](HOJA_DE_RUTA.md).

Si lo pruebas y algo no va, [cuéntamelo](https://github.com/MendietaGarciaAlejandro/enie/issues).

## Licencia

Copyright (C) 2026 Proyecto Ñ. Ñ es software libre, con licencia [GNU AGPL 3](LICENSE) y sin ninguna garantía. Si distribuyes una versión modificada, o la ofreces por internet, tienes que compartir también su código.

Los programas, las páginas y la música que hagas con Ñ son tuyos, con la licencia que quieras. Lo dice [esta excepción](EXCEPCION.md), que deja fuera los programas que llevan dentro el compilador, como los que usan `ñ/enie`. Los ejemplos se pueden copiar sin ninguna condición.
