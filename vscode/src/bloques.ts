import * as vscode from "vscode";
import { CARPETA, Estanteria } from "@enie/estudio/estanteria.ts";
import { funcionesDe, meterFuncion } from "@enie/estudio/canciones/cancion.ts";
import { normalizar } from "@enie/lenguaje/nucleo/lexico.ts";

/** Los bloques guardados, que son los mismos que en la app de Ñ Studio: están en su carpeta. */

/** Se abre cada vez: entre una y otra, la app puede haber cambiado algo. */
function estantes(): Estanteria {
  const otra = vscode.workspace.getConfiguration("enie").get<string>("carpetaDeEstudio")?.trim();
  return new Estanteria(otra || CARPETA, (m) => void vscode.window.showErrorMessage(m));
}
const enEditor = () => { const e = vscode.window.activeTextEditor; return e?.document.languageId === "enie" ? e : undefined; };

export async function ponerBloque(): Promise<void> {
  const e = enEditor();
  if (!e) return;
  const s = estantes(), hay = s.leer("bloques");
  if (!hay.length) {
    void vscode.window.showInformationMessage("No tienes bloques guardados. Pon el cursor en una función que no reciba nada y usa «Ñ: Guardar como bloque», o guárdalos en la app Ñ Studio.");
    return;
  }
  const elegido = await vscode.window.showQuickPick(hay.map((b) => ({ label: b.nombre.replaceAll("_", " "), detail: b.codigo.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3).join("  "), b })), { title: "Poner un bloque guardado", placeHolder: "Se añade como una función más del programa", matchOnDetail: true });
  if (!elegido) return;
  const d = e.document, con = meterFuncion(d.getText(), elegido.b.codigo);
  if (!con) { void vscode.window.showErrorMessage(`«${elegido.label}» no es una función que no reciba nada, así que no puede ser un bloque.`); return; }
  // Los que se dibujan en Ñ Studio necesitan su biblioteca.
  const falta = /(^|[^\p{L}\p{N}_])(rejilla|notas)\s*\(/u.test(elegido.b.codigo) && !/^[ \t]*(exportar\s+)?usar\s+"ñ\/estudio"/m.test(con.codigo);
  const nuevo = `${falta ? 'usar "ñ/estudio"\n' : ""}${con.codigo}`;
  await e.edit((x) => x.replace(new vscode.Range(0, 0, d.lineCount, 0), nuevo));
  const f = funcionesDe(nuevo).find((x) => x.nombre === con.nombre);
  if (f) {
    // Con el nombre a la vista, para escribir dónde suena.
    const antes = nuevo.slice(0, f.sitio.inicio + f.suNombre.inicio).split("\n"), p = new vscode.Position(antes.length - 1, antes.at(-1)!.length);
    e.selection = new vscode.Selection(p, p.translate(0, con.nombre.length));
    e.revealRange(e.selection, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }
}

export async function guardarBloque(): Promise<void> {
  const e = enEditor();
  if (!e) return;
  const d = e.document, aqui = normalizar(d.getText(new vscode.Range(new vscode.Position(0, 0), e.selection.active))).length;
  const f = funcionesDe(d.getText()).find((x) => aqui >= x.sitio.inicio && aqui <= x.sitio.fin);
  if (!f) { void vscode.window.showInformationMessage("Pon el cursor dentro de una función que no reciba nada: eso es un bloque."); return; }
  const s = estantes(), ya = s.leer("bloques").find((b) => b.nombre === f.nombre);
  if (ya && ya.codigo.trim() !== f.codigo.trim() && (await vscode.window.showWarningMessage(`Ya hay otro bloque guardado que se llama «${f.nombre}».`, { modal: true }, "Cambiarlo por este")) === undefined) return;
  s.guardar("bloques", f.nombre, f.codigo);
  s.cerrar();
  vscode.window.setStatusBarMessage(`$(check) Bloque «${f.nombre}» guardado`, 4000);
}
