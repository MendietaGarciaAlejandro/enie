import { createHash } from "node:crypto";
import * as vscode from "vscode";

/** La extensión no está en la tienda de VS Code, así que se actualiza sola desde Releases. */

const PUBLICADAS = "https://github.com/MendietaGarciaAlejandro/enie/releases";
const CADA_MS = 12 * 3600_000, ULTIMA_VEZ = "actualizar.ultimaVez", MAX_BYTES = 50 * 2 ** 20;

/** Lo que se publica junto a cada extensión, en enie-vscode.json. */
export interface Ficha { version: string; sha256: string }

/** Si `a` es posterior a `b`. */
export function posterior(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/** Descarga la última extensión si es posterior a esta y su contenido es el que dice su ficha. Devuelve su versión y dónde está. */
export async function traerNueva(actual: string, carpeta: vscode.Uri, publicadas = PUBLICADAS): Promise<{ version: string; archivo: vscode.Uri } | undefined> {
  const pedir = async (ruta: string) => {
    const r = await fetch(`${publicadas}/${ruta}`, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`GitHub ha contestado ${r.status}`);
    return r;
  };
  const { version, sha256 } = await (await pedir("latest/download/enie-vscode.json")).json() as Ficha;
  // Va dentro de una dirección y de una ruta: solo puede ser una versión.
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version) || !posterior(version, actual)) return undefined;
  const datos = new Uint8Array(await (await pedir(`download/v${version}/enie-vscode.vsix`)).arrayBuffer());
  if (datos.length > MAX_BYTES || createHash("sha256").update(datos).digest("hex") !== sha256) throw new Error("La descarga no ha llegado bien");
  await vscode.workspace.fs.createDirectory(carpeta);
  // La carpeta de una extensión tiene una dirección propia de VS Code, y para instalar solo vale la de un archivo.
  const archivo = vscode.Uri.file(vscode.Uri.joinPath(carpeta, `enie-${version}.vsix`).fsPath);
  await vscode.workspace.fs.writeFile(archivo, datos);
  return { version, archivo };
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
    if (pedido) void vscode.window.showErrorMessage(`No se ha podido actualizar Ñ: ${(e as Error).message}`);
  }
}
