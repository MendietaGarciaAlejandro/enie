/** Un reloj aparte, porque el navegador frena los temporizadores de las pestañas ocultas. */
export function arrancarReloj(tic: () => void): void {
  const w = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 25)"], { type: "text/javascript" })));
  w.onmessage = tic;
}
