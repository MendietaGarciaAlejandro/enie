/** Lo que OSC necesita de la red. Aparte, porque en la app de escritorio va en otro proceso (escritorio/red.ts). */
export interface Udp {
  enviar(datos: Uint8Array, puerto: number, equipo: string): void;
  /** Devuelve cómo dejar de escuchar. */
  escuchar(puerto: number, red: boolean, recibir: (datos: Uint8Array) => void, fallar: (e: { code?: string; message: string }) => void): () => void;
}

export function crearUdp(): Udp {
  const emisores = new Map<boolean, import("node:dgram").Socket>();
  const dgram = () => process.getBuiltinModule("node:dgram");
  /** Para hablar con este equipo, el socket se abre solo en él: abierto a la red, Windows pondría en marcha su cortafuegos. */
  const emisor = (equipo: string) => {
    const local = /^(localhost$|127\.)/i.test(equipo);
    let s = emisores.get(local);
    if (!s) {
      emisores.set(local, s = dgram().createSocket("udp4"));
      // Si nadie escucha no pasa nada: en UDP es lo normal.
      s.on("error", () => {});
      s.bind(0, local ? "127.0.0.1" : undefined);
      s.unref();
    }
    return s;
  };
  return {
    enviar(datos, puerto, equipo) { emisor(equipo).send(datos, puerto, equipo, () => {}); },
    escuchar(puerto, red, recibir, fallar) {
      const s = dgram().createSocket("udp4");
      s.on("message", recibir);
      s.on("error", fallar);
      s.bind(puerto, red ? undefined : "127.0.0.1");
      return () => { try { s.close(); } catch { /* ya estaba cerrado */ } };
    },
  };
}
