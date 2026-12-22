import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import * as vscode from "vscode";
import { analizar, buscar, completar, explicar, type Analisis } from "../../src/nucleo/asistente.ts";
import type { Sugerencia } from "../../src/nucleo/comprobador.ts";
import type { Entorno } from "../../src/nucleo/compilador.ts";
import type { ErrorEnie } from "../../src/nucleo/errores.ts";
import { formatear } from "../../src/nucleo/formateador.ts";
import { BIBLIOTECAS } from "../../src/terminal.ts";
import { actualizar, posterior, traerNueva } from "./actualizar.ts";
import { guardarBloque, ponerBloque } from "./bloques.ts";
import { EnVivo } from "./musica.ts";

/** La extensión usa el propio compilador de Ñ: lo que enseña es exactamente lo que dirá al ejecutar. */

const ESPERA_MS = 200;
const firmas = Object.fromEntries(Object.entries(BIBLIOTECAS).map(([n, b]) => [n, b.firmas]));

/** Un archivo se identifica por su ruta; uno sin guardar, por su dirección en VS Code. */
const idDe = (d: vscode.TextDocument) => (d.uri.scheme === "file" ? d.uri.fsPath : d.uri.toString());
const abiertos = () => vscode.workspace.textDocuments.filter((d) => d.languageId === "enie" && !d.isClosed);
const leer = (id: string) => {
  // Lo que hay en el editor cuenta más que lo que hay en el disco.
  const abierto = vscode.workspace.textDocuments.find((d) => idDe(d) === id);
  return abierto ? abierto.getText() : existsSync(id) ? readFileSync(id, "utf8") : undefined;
};
const entorno: Entorno = {
  leer, firmas,
  resolver(desde, ruta) {
    const r = resolve(dirname(desde), ruta);
    return r.endsWith(".enie") || existsSync(r) ? r : `${r}.enie`;
  },
};

const CLASES: Record<Sugerencia["clase"], vscode.CompletionItemKind> = {
  funcion: vscode.CompletionItemKind.Function, metodo: vscode.CompletionItemKind.Method, campo: vscode.CompletionItemKind.Field,
  variable: vscode.CompletionItemKind.Variable, constante: vscode.CompletionItemKind.Constant, tipo: vscode.CompletionItemKind.Class,
  caso: vscode.CompletionItemKind.EnumMember, modulo: vscode.CompletionItemKind.Module, clave: vscode.CompletionItemKind.Keyword, texto: vscode.CompletionItemKind.Value,
};

/**
 * Un terminal que ejecuta la orden «enie» con el Node que lleva VS Code dentro, así que no hace falta
 * tenerlo instalado. El proceso se lanza aquí porque los terminales de VS Code borran ELECTRON_RUN_AS_NODE.
 */
function terminalDe(enie: string, orden: string, programa: string): vscode.Pseudoterminal {
  const escribir = new vscode.EventEmitter<string>(), cerrar = new vscode.EventEmitter<number>();
  let p: ChildProcess | undefined;
  return {
    onDidWrite: escribir.event, onDidClose: cerrar.event,
    open() {
      p = spawn(process.execPath, [enie, orden, programa], { cwd: dirname(programa), env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", NODE_NO_WARNINGS: "1" }, windowsHide: true });
      for (const s of [p.stdout!, p.stderr!]) s.setEncoding("utf8").on("data", (t: string) => escribir.fire(t.replace(/\r?\n/g, "\r\n")));
      p.on("error", (e) => { escribir.fire(`No se pudo ejecutar: ${e.message}\r\n`); cerrar.fire(1); });
      p.on("close", (codigo) => cerrar.fire(codigo ?? 1));
    },
    close: () => { p?.kill(); },
    // Ctrl + C detiene el programa.
    handleInput: (t) => { if (t === "\x03") p?.kill(); },
  };
}

/** Lo que devuelve solo lo usan las pruebas. */
export function activate(contexto: vscode.ExtensionContext): { vivo: EnVivo; traerNueva: typeof traerNueva; posterior: typeof posterior } {
  const vivo = new EnVivo(contexto, entorno, idDe);
  const problemas = vscode.languages.createDiagnosticCollection("enie");
  const analisis = new Map<string, { version: number; analisis: Analisis }>();
  const relojes = new Map<string, ReturnType<typeof setTimeout>>();

  function revisar(d: vscode.TextDocument): Analisis {
    const a = analizar(idDe(d), entorno);
    analisis.set(idDe(d), { version: d.version, analisis: a });
    if (vscode.window.activeTextEditor?.document === d) mirarSiSuena(a);
    problemas.set(d.uri, a.errores.map((e) => problema(d, e)));
    return a;
  }
  /** Los botones de la música solo salen en los programas que la usan. */
  function mirarSiSuena(a: Analisis) { void vscode.commands.executeCommand("setContext", "enie.suena", a.bibliotecas.has("ñ/motor")); }
  function problema(d: vscode.TextDocument, e: ErrorEnie): vscode.Diagnostic {
    const aqui = e.modulo === idDe(d);
    const pos = d.validatePosition(aqui ? new vscode.Position(e.posicion.linea - 1, e.posicion.columna - 1) : new vscode.Position(0, 0));
    const rango = d.getWordRangeAtPosition(pos) ?? new vscode.Range(pos, pos.translate(0, 1));
    const texto = `${aqui ? "" : `En ${e.modulo.split(/[\\/]/).at(-1)}, línea ${e.posicion.linea}: `}${e.message}${e.pista ? `\n${e.pista}` : ""}`;
    const p = new vscode.Diagnostic(rango, texto, vscode.DiagnosticSeverity.Error);
    p.source = "Ñ";
    return p;
  }
  function pronto(d: vscode.TextDocument) {
    if (d.languageId !== "enie") return;
    const id = idDe(d);
    clearTimeout(relojes.get(id));
    relojes.set(id, setTimeout(() => {
      relojes.delete(id);
      // Un cambio en un archivo puede afectar a los que lo usan.
      for (const x of abiertos()) revisar(x);
    }, ESPERA_MS));
  }
  const alDia = (d: vscode.TextDocument) => {
    const a = analisis.get(idDe(d));
    return a?.version === d.version ? a.analisis : revisar(d);
  };
  const en = (d: vscode.TextDocument, p: vscode.Position) => buscar(alDia(d), p.line + 1, p.character + 1);

  async function correr(orden: "ejecutar" | "probar") {
    const d = vscode.window.activeTextEditor?.document;
    if (d?.languageId !== "enie") return;
    if (d.uri.scheme !== "file") { vscode.window.showInformationMessage("Guarda el programa antes de ejecutarlo."); return; }
    await d.save();
    const proceso = new vscode.CustomExecution(async () => terminalDe(contexto.asAbsolutePath("dist/enie.mjs"), orden, d.uri.fsPath));
    const tarea = new vscode.Task({ type: "enie", orden }, vscode.TaskScope.Global, orden === "ejecutar" ? "Ejecutar" : "Pruebas", "Ñ", proceso);
    tarea.presentationOptions = { clear: true, echo: false, focus: false, panel: vscode.TaskPanelKind.Dedicated, reveal: vscode.TaskRevealKind.Always, showReuseMessage: false };
    await vscode.tasks.executeTask(tarea);
  }

  async function tocar() {
    const d = vscode.window.activeTextEditor?.document;
    if (d?.languageId !== "enie") return;
    // Primero se señalan sus errores, para que los de la música sean solo los que faltan.
    alDia(d);
    await vivo.tocar(d);
  }

  contexto.subscriptions.push(
    problemas, vivo,
    // Oculto, sigue sonando.
    vscode.window.registerWebviewViewProvider("enie.vivo", vivo, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.onDidChangeActiveTextEditor((e) => { if (e?.document.languageId === "enie") mirarSiSuena(alDia(e.document)); }),
    vscode.commands.registerCommand("enie.tocar", tocar),
    vscode.commands.registerCommand("enie.parar", () => vivo.parar()),
    vscode.commands.registerCommand("enie.ponerBloque", ponerBloque),
    vscode.commands.registerCommand("enie.guardarBloque", guardarBloque),
    vscode.commands.registerCommand("enie.actualizar", () => actualizar(contexto, true)),
    vscode.workspace.onDidOpenTextDocument(pronto),
    vscode.workspace.onDidChangeTextDocument((e) => { if (e.contentChanges.length) vivo.cambiado(e.document); pronto(e.document); }),
    vscode.workspace.onDidSaveTextDocument(pronto),
    vscode.workspace.onDidCloseTextDocument((d) => { problemas.delete(d.uri); analisis.delete(idDe(d)); }),

    vscode.languages.registerCompletionItemProvider("enie", {
      provideCompletionItems: (d, p) => completar(idDe(d), entorno, p.line + 1, p.character + 1).map((s) => {
        const i = new vscode.CompletionItem(s.nombre, CLASES[s.clase]);
        i.detail = s.detalle;
        if (s.doc) i.documentation = s.doc;
        // Los campos y métodos del valor van antes que nada; las palabras del lenguaje, al final.
        i.sortText = `${s.clase === "clave" ? 2 : s.clase === "constante" || s.clase === "tipo" ? 1 : 0}${s.nombre}`;
        if (s.recibe !== undefined && !/^[\p{L}\p{N}_]*\s*\(/u.test(d.lineAt(p.line).text.slice(p.character))) i.insertText = new vscode.SnippetString(`${s.nombre}(${s.recibe ? "$0" : ""})`);
        return i;
      }),
    }, ".", "\"", "/"),

    vscode.languages.registerHoverProvider("enie", {
      provideHover(d, p) {
        const a = explicar(idDe(d), entorno, p.line + 1, p.character + 1);
        return a && new vscode.Hover(new vscode.MarkdownString().appendCodeblock(a.texto, "enie").appendText(a.doc ?? ""), d.getWordRangeAtPosition(p));
      },
    }),
    vscode.languages.registerDefinitionProvider("enie", {
      provideDefinition(d, p) {
        const l = en(d, p)?.lugar;
        // Las bibliotecas de Ñ no son un archivo que se pueda abrir.
        if (!l || l.modulo.startsWith("ñ/")) return undefined;
        const uri = l.modulo === idDe(d) ? d.uri : vscode.Uri.file(l.modulo);
        return new vscode.Location(uri, new vscode.Position(l.pos.linea - 1, l.pos.columna - 1));
      },
    }),
    vscode.languages.registerDocumentFormattingEditProvider("enie", {
      provideDocumentFormattingEdits(d) {
        const antes = d.getText();
        let despues: string;
        // Con un error de sintaxis no hay nada que ordenar, y el error ya está señalado.
        try { despues = formatear(antes); } catch { return []; }
        return [vscode.TextEdit.replace(new vscode.Range(d.positionAt(0), d.positionAt(antes.length)), despues)];
      },
    }),
    vscode.commands.registerCommand("enie.ejecutar", () => correr("ejecutar")),
    vscode.commands.registerCommand("enie.probar", () => correr("probar")),
  );
  for (const d of abiertos()) revisar(d);
  void actualizar(contexto);
  return { vivo, traerNueva, posterior };
}
