import { createHash } from "node:crypto";
import * as vscode from "vscode";
import { leerFicha, ORIGEN } from "./firma.ts";

/** La extensión no está en la tienda de VS Code, así que se actualiza sola desde GitHub. */

const CADA_MS = 12 * 3600_000, ULTIMA_VEZ = "actualizar.ultimaVez", MAX_BYTES = 50 * 2 ** 20;

/** Algo no es lo que se ha publicado. No es como quedarse sin internet: se dice siempre. */
class NoEsDeFiar extends Error {}

/** Si `a` es posterior a `b`. */
export function posterior(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

async function pedir(direccion: string, max: number): Promise<Buffer> {
  const r = await fetch(direccion, { signal: AbortSignal.timeout(60_000) }), trozos: Uint8Array[] = [];
  if (!r.ok || !r.body) throw new Error(`GitHub ha contestado ${r.status}`);
  let van = 0;
  for await (const t of r.body) {
    if ((van += t.length) > max) throw new NoEsDeFiar("La descarga es mucho más grande de lo que debería");
    trozos.push(t);
  }
  return Buffer.concat(trozos);
}

/** Descarga la última extensión si es posterior a esta, está firmada y es exactamente la que se firmó. Devuelve su versión y dónde está. */
export async function traerNueva(actual: string, carpeta: vscode.Uri, { ficha, descargas, clave } = ORIGEN): Promise<{ version: string; archivo: vscode.Uri } | undefined> {
  const f = leerFicha((await pedir(ficha, 10_000)).toString("utf8"), clave);
  if (!f) throw new NoEsDeFiar("La última versión no lleva la firma de Ñ");
  if (!posterior(f.version, actual)) return undefined;
  const datos = await pedir(`${descargas}/v${f.version}/enie-vscode.vsix`, MAX_BYTES);
  if (createHash("sha256").update(datos).digest("hex") !== f.sha256) throw new NoEsDeFiar("Lo descargado no es lo que se firmó");
  await vscode.workspace.fs.createDirectory(carpeta);
  // La carpeta de una extensión tiene una dirección propia de VS Code, y para instalar solo vale la de un archivo.
  const archivo = vscode.Uri.file(vscode.Uri.joinPath(carpeta, `enie-${f.version}.vsix`).fsPath);
  await vscode.workspace.fs.writeFile(archivo, datos);
  return { version: f.version, archivo };
}

/** Con `pedido`, lo ha pedido alguien: se dice también si no hay nada nuevo o si falla. */
export async function actualizar(contexto: vscode.ExtensionContext, pedido = false): Promise<void> {
  if (!pedido) {
    if (contexto.extensionMode !== vscode.ExtensionMode.Production || !vscode.workspace.getConfiguration("enie").get<boolean>("actualizarSola", true)) return;
    if (Date.now() - contexto.globalState.get<number>(ULTIMA_VEZ, 0) < CADA_MS) return;
  }
  await contexto.globalState.update(ULTIMA_VEZ, Date.now());
  try {
    const nueva = await traerNueva(contexto.extension.packageJSON.version, contexto.globalStorageUri);
    if (!nueva) { if (pedido) void vscode.window.showInformationMessage("Ya tienes la última versión de Ñ."); return; }
    await vscode.commands.executeCommand("workbench.extensions.installExtension", nueva.archivo);
    await vscode.workspace.fs.delete(nueva.archivo);
    if (await vscode.window.showInformationMessage(`Ñ se ha actualizado a la ${nueva.version}. Se usará al recargar la ventana.`, "Recargar ahora")) await vscode.commands.executeCommand("workbench.action.reloadWindow");
  } catch (e) {
    // Sin internet no pasa nada: se vuelve a mirar más tarde.
    console.warn("No se ha podido actualizar Ñ", e);
    if (pedido || e instanceof NoEsDeFiar) void vscode.window.showErrorMessage(`No se ha actualizado Ñ: ${(e as Error).message}`);
  }
}
