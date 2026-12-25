# La app de escritorio

Las pantallas de [estudio](../estudio/README.md) en una app de Windows, Mac o Linux, hecha con Electron.

```
npm run escritorio
```

El editor puede usar los archivos, las bases de datos y la red del equipo, como la orden `enie`. Ñ Studio va aparte y solo llega a su carpeta, para que se pueda abrir la canción de otra persona sin miedo.

| Dónde | Qué hay |
|---|---|
| `principal.ts` | Las ventanas, los menús y los diálogos |
| `pantalla.ts`, `biblioteca.ts` | El editor, y lo que le pide al sistema |
| `estudio.ts`, `puente.ts` | La ventana de Ñ Studio, y lo poco que puede pedir |
| `separador.ts`, `separar.ts` | Descargar el modelo que separa los instrumentos de un audio, y usarlo |
| `red.ts` | Los mensajes de OSC |
| `construir.ts` | Lo junta todo en la carpeta `construido` |
| `instalador.json` | Cómo son los instaladores de cada sistema |
