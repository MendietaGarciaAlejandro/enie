import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as vscode from "vscode";

/** Se ejecuta dentro de un VS Code de verdad: lo lanza vscode/probar.ts. */

const carpeta = process.env.ENIE_CARPETA!;
// Las ventanas de VS Code no escriben en la terminal: el resultado va a un archivo, paso a paso.
const anotar = (s: string) => appendFileSync(join(carpeta, "resultado.txt"), `${s}\n`);

async function hasta<T>(f: () => T | Promise<T>, que: string): Promise<NonNullable<T>> {
  for (const t = Date.now(); Date.now() - t < 20_000;) {
    const v = await f();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`No ha llegado a pasar: ${que}`);
}
async function abrir(nombre: string, texto: string) {
  const ruta = join(carpeta, nombre);
  writeFileSync(ruta, texto);
  const d = await vscode.workspace.openTextDocument(ruta);
  await vscode.window.showTextDocument(d);
  return d;
}
const en = (d: vscode.TextDocument, texto: string, mas = 0) => d.positionAt(d.getText().indexOf(texto) + mas);
async function paso(nombre: string, f: () => Promise<void>) {
  try { await f(); } catch (e) { anotar(`✖ ${nombre}\n${(e as Error).stack}`); throw e; }
  anotar(`✔ ${nombre}`);
}

async function todo() {
  writeFileSync(join(carpeta, "util.enie"), "exportar función doble(n: Número): Número {\n    devolver n * 2\n}\n");
  const d = await abrir("programa ñ.enie", `usar "./util"\nusar "ñ/archivos"\nconstante total = doble(2)\nconstante l = [total]\nmostrar(tota)\nescribir("sale.txt", "{total}")\n`);

  await paso("señala los errores mientras se escribe", async () => {
    const ps = await hasta(() => { const x = vscode.languages.getDiagnostics(d.uri); return x.length ? x : undefined; }, "que aparezca el error");
    assert.equal(ps.length, 1);
    assert.equal(ps[0].message, "No existe «tota»\n¿Querías decir «total»?");
    assert.equal(d.getText(ps[0].range), "tota");
    const e = new vscode.WorkspaceEdit();
    e.replace(d.uri, ps[0].range, "total");
    await vscode.workspace.applyEdit(e);
    await hasta(() => vscode.languages.getDiagnostics(d.uri).length === 0, "que desaparezca al corregirlo");
  });

  await paso("sugiere, explica y lleva a la definición", async () => {
    const e = new vscode.WorkspaceEdit();
    e.insert(d.uri, en(d, "escribir("), "l.\n");
    await vscode.workspace.applyEdit(e);
    const s = await vscode.commands.executeCommand<vscode.CompletionList>("vscode.executeCompletionItemProvider", d.uri, en(d, "l.\n", 2), ".");
    const nombres = s.items.map((i) => (typeof i.label === "string" ? i.label : i.label.label));
    assert.ok(nombres.includes("mapear") && !nombres.includes("total"), nombres.join(", "));
    const deshacer = new vscode.WorkspaceEdit();
    deshacer.delete(d.uri, d.lineAt(en(d, "l.\n").line).rangeIncludingLineBreak);
    await vscode.workspace.applyEdit(deshacer);

    const [h] = await vscode.commands.executeCommand<vscode.Hover[]>("vscode.executeHoverProvider", d.uri, en(d, "doble", 2));
    assert.match((h.contents[0] as vscode.MarkdownString).value, /función doble\(n: Número\): Número/);
    const [l] = await vscode.commands.executeCommand<vscode.Location[]>("vscode.executeDefinitionProvider", d.uri, en(d, "doble", 2));
    assert.ok(l.uri.fsPath.endsWith("util.enie"));
    assert.equal(l.range.start.line, 0);
    assert.equal(l.range.start.character, 17);
  });

  await paso("ejecuta el programa con el Node de VS Code", async () => {
    const fines: (number | undefined)[] = [];
    let empieza = false;
    const inicio = vscode.tasks.onDidStartTask(() => { empieza = true; });
    const s = vscode.tasks.onDidEndTaskProcess((e) => { fines.push(e.exitCode); });
    vscode.commands.executeCommand("enie.ejecutar").then(undefined, (e) => anotar(`Al ejecutar: ${e}`));
    await hasta(() => empieza, "que la tarea empiece");
    await hasta(() => existsSync(join(carpeta, "sale.txt")), "que el programa escriba su archivo");
    await hasta(() => fines.length > 0, "que el programa termine");
    inicio.dispose();
    s.dispose();
    assert.equal(fines[0], 0);
    assert.ok(existsSync(join(carpeta, "sale.txt")));
    assert.equal(readFileSync(join(carpeta, "sale.txt"), "utf8"), "4");
  });

  await paso("da formato", async () => {
    const f = await abrir("formato.enie", "si verdadero{\r\nmostrar( 1 )\r\n}\r\n");
    await vscode.commands.executeCommand("editor.action.formatDocument");
    await hasta(() => f.getText() === "si verdadero {\r\n    mostrar(1)\r\n}\r\n", "que ordene el código");
    await f.save();
  });

  await paso("colorea cada cosa", async () => {
    const c = await abrir("colores.enie", `// nota\nfunción eco(y: Número) { devolver "a {y + 1}\\n" }\nsi x y no z { en_vivo "b" { nota(Do4, 0.5) } }\nconstante funcion_x = m.si\nusar eco de "./x"\n`);
    const ts = await vscode.commands.executeCommand<{ c: string; t: string }[]>("_workbench.captureSyntaxTokens", c.uri);
    const tipo = (texto: string, n = 0) => ts.filter((t) => t.c.trim() === texto)[n]?.t ?? "(no está)";
    const espera: [string, RegExp, number?][] = [
      ["// nota", /comment/], ["función", /storage\.type\.function/], ["eco", /entity\.name\.function/], ["Número", /support\.type/], ["devolver", /keyword\.control/],
      ["\"a", /string\.quoted/], ["y", /embedded.*variable\.other/, 1], ["1", /embedded.*constant\.numeric/], ["\\n", /constant\.character\.escape/],
      ["y", /keyword\.operator\.logical/, 2], ["no", /keyword\.operator\.logical/], ["en_vivo", /entity\.name\.function/], ["Do4", /constant\.other\.note/], ["0.5", /constant\.numeric/],
      ["funcion_x", /variable\.other/], ["si", /variable\.other\.property/, 1], ["de", /keyword\.control/],
    ];
    for (const [texto, patron, n] of espera) assert.match(tipo(texto, n), patron, `«${texto}» en ${JSON.stringify(ts.map((t) => [t.c, t.t.split(" ").at(-1)]))}`);
  });
}

export async function run(): Promise<void> {
  anotar("VS Code " + vscode.version);
  await todo();
  anotar("Todo bien");
}
