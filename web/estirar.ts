/**
 * Alarga o acorta un sonido sin cambiar su tono (WSOLA): lo reconstruye con trozos que se solapan,
 * y elige cada trozo, cerca de donde tocaría, para que su onda siga a la del anterior.
 */
const VENTANA = 2048, PASO = VENTANA / 2, BUSCA = 512;

export function estirar(canales: Float32Array[], factor: number): Float32Array<ArrayBuffer>[] {
  const largo = canales[0].length, total = Math.max(1, Math.round(largo * factor)), salida = canales.map(() => new Float32Array(total));
  const mezcla = canales.length === 1 ? canales[0] : canales[0].map((_, i) => canales.reduce((s, c) => s + c[i], 0));
  const ventana = Float32Array.from({ length: VENTANA }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / VENTANA));
  /** Cuánto se parece lo que hay en `a` a lo que hay en `b`, mirando una de cada `salto` muestras. */
  const parecido = (a: number, b: number, salto: number): number => {
    let s = 0, e = 1e-9;
    for (let i = 0, n = Math.min(PASO, largo - a, largo - b); i < n; i += salto) { const y = mezcla[b + i]; s += mezcla[a + i] * y; e += y * y; }
    return s / Math.sqrt(e);
  };
  let desde = 0;
  for (let k = 0; k * PASO < total; k++) {
    if (k) {
      const sigue = desde + PASO, ideal = Math.round((k * PASO) / factor);
      let mejor = -Infinity;
      desde = Math.min(ideal, largo);
      const probar = (x: number, salto: number) => {
        if (x < 0 || x >= largo) return;
        const p = parecido(sigue, x, salto);
        if (p > mejor) { mejor = p; desde = x; }
      };
      if (sigue < largo) {
        for (let d = -BUSCA; d <= BUSCA; d += 8) probar(ideal + d, 4);
        const cerca = desde;
        mejor = -Infinity;
        for (let d = -8; d <= 8; d++) probar(cerca + d, 1);
      }
    }
    for (let i = 0, en = k * PASO; i < VENTANA && en + i < total && desde + i < largo; i++) {
      const v = k === 0 && i < PASO ? 1 : ventana[i];
      for (let c = 0; c < canales.length; c++) salida[c][en + i] += canales[c][desde + i] * v;
    }
  }
  return salida;
}
