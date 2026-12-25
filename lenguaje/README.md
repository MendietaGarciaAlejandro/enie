# El lenguaje

Todo lo que hace falta para escribir programas en Ñ, menos la música. Funciona solo:

```
node lenguaje/enie.ts ejemplos/hola.enie
```

| Dónde | Qué hay |
|---|---|
| `nucleo/` | El compilador, por este orden: léxico, sintaxis, comprobador de tipos y generador de JavaScript. También el formateador, y `asistente.ts`, que es lo que saben los editores de tu código |
| `ejecucion/` | Lo que necesita un programa en marcha: hilos, `Decimal` y operaciones |
| `biblioteca/` | `ñ/web`, `ñ/servidor`, `ñ/datos` y las demás. Sus firmas se escriben en Ñ y su código, en TypeScript. `ñ/fechas` y `ñ/usuarios` están escritas en Ñ |
| `app/` | Las apps de escritorio y de Android que crea `enie app` |
| `rendimiento/` | Los mismos programas en Ñ y en JavaScript, para comparar: `node lenguaje/rendimiento/medir.ts` |
| `orden.ts` | La orden `enie` |
| `terminal.ts`, `navegador.ts` | Lo que va dentro de un programa compilado y de una página |
| `paquete.ts` | Cómo se añaden más bibliotecas. El lenguaje no sabe cuáles hay: se las da quien lo usa |

Las funciones que pueden pausarse se traducen a generadores. Las demás, a funciones normales, que son más rápidas.
