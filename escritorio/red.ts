import { crearUdp } from "@enie/musica/biblioteca/udp.ts";

/**
 * Proceso aparte para la red de OSC: abrir un puerto puede quedarse esperando al sistema (en Windows,
 * a su cortafuegos), y en la ventana pararía la interfaz y la música.
 */

export type Orden =
  | { que: "enviar"; datos: Uint8Array; puerto: number; equipo: string }
  | { que: "escuchar"; id: number; puerto: number; red: boolean }
  | { que: "cerrar"; id: number };
export type Aviso = { id: number; datos: Uint8Array } | { id: number; fallo: { code?: string; message: string } };

process.parentPort.on("message", ({ ports: [canal] }) => {
  const udp = crearUdp(), abiertos = new Map<number, () => void>();
  const avisar = (a: Aviso) => canal.postMessage(a);
  canal.on("message", ({ data }) => {
    const o = data as Orden;
    if (o.que === "enviar") udp.enviar(o.datos, o.puerto, o.equipo);
    else if (o.que === "cerrar") { abiertos.get(o.id)?.(); abiertos.delete(o.id); }
    else abiertos.set(o.id, udp.escuchar(o.puerto, o.red, (datos) => avisar({ id: o.id, datos: new Uint8Array(datos) }), (e) => avisar({ id: o.id, fallo: { code: e.code, message: e.message } })));
  });
  // La ventana se ha cerrado o ha vuelto a cargar.
  canal.on("close", () => { for (const cerrar of abiertos.values()) cerrar(); abiertos.clear(); });
  canal.start();
});
