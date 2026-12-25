# Ñ en vivo y Ñ Studio

Los dos editores de música. Sus pantallas están escritas en Ñ. Para verlas mientras las cambias:

```
node enie.ts web estudio/paginas/editor/principal.enie
node enie.ts web estudio/paginas/estudio/estudio.enie
```

| Dónde | Qué hay |
|---|---|
| `paginas/` | Las pantallas: `editor` es Ñ en vivo; `estudio`, Ñ Studio, y `portada`, la de la web |
| `canciones/` | Leer una canción de su código, cambiarla sin tocar lo demás, sacarla de una grabación y llevarla a otros programas |
| `editor/` | El campo donde se escribe, las sugerencias, las lecciones y los ejemplos |
| `biblioteca/` | Lo que ofrecen `ñ/estudio`, con la que se montan las canciones, y `ñ/enie`, con la que están hechas las pantallas |
| `navegador.ts` | Lo que hay detrás de `ñ/enie`: el compilador, el sonido y los archivos |
| `estanteria.ts` | La carpeta «Ñ Studio», donde guardan las canciones y los bloques la app y la extensión de VS Code |
