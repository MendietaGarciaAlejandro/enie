import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import { compilar, type Entorno } from "@enie/lenguaje/nucleo/compilador.ts";
import { ErroresCompilacion } from "@enie/lenguaje/nucleo/errores.ts";
import { normalizar } from "@enie/lenguaje/nucleo/lexico.ts";
import { SE_ILUMINAN, situar, type Tramo } from "@enie/musica/sonido/luces.ts";
import type { AlPanel, DelPanel, Estado } from "./mensajes.ts";

/** La música desde VS Code: aquí se compila, porque aquí están los archivos, y suena en el panel «Ñ en vivo». */

const SUENAN = ["ñ/matematicas", "ñ/tiempo", "ñ/red", "ñ/motor", "ñ/motor_midi", "ñ/pruebas"];
const EN_TERMINAL = "Para usarlo, ejecuta el programa en la terminal, con «Ñ: Ejecutar el programa»", EN_LA_APP = "Con la música, solo funciona en la app Ñ en vivo";
const AUSENTES = { "ñ/archivos": EN_TERMINAL, "ñ/datos": EN_TERMINAL, "ñ/servidor": EN_TERMINAL, "ñ/usuarios": EN_TERMINAL, "ñ/web": EN_TERMINAL, "ñ/enie": EN_TERMINAL, "ñ/osc": EN_LA_APP };
/** Cuántas versiones de un programa se recuerdan: al cambiarlo, lo anterior aún suena hasta que acaba su compás. */
const RECUERDA = 8;
const CALLADO: Estado = { sonando: false, pulso: null, compas: 4, bucles: [], dormido: false };

export class EnVivo implements vscode.WebviewViewProvider, vscode.Disposable {
  estado: Estado = CALLADO;
  /** Lo que está iluminado ahora, para las pruebas. */
  iluminado = new Map<string, vscode.Range[]>();
  private contexto: vscode.ExtensionContext;
  private entorno: Entorno;
  private idDe: (d: vscode.TextDocument) => string;
  private vista?: vscode.WebviewView;
  private lista = false;
  private pendiente?: AlPanel;
  private versiones = new Map<number, { id: string; codigo: string }>();
  private ultima = 0;
  /** Los programas con JavaScript que se ha dicho que se toquen, hasta cerrar la ventana. */
  private deFiar = new Set<string>();
  private fallos = vscode.languages.createDiagnosticCollection("enie-musica");
  private barra = vscode.window.createStatusBarItem("enie.musica", vscode.StatusBarAlignment.Left, 10);
  private luz = vscode.window.createTextEditorDecorationType({
    borderRadius: "3px", rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed, overviewRulerLane: vscode.OverviewRulerLane.Center,
    light: { backgroundColor: "#ffc24799", overviewRulerColor: "#d08a00" }, dark: { backgroundColor: "#ffc24766", overviewRulerColor: "#ffc247" },
  });

  constructor(contexto: vscode.ExtensionContext, entorno: Entorno, idDe: (d: vscode.TextDocument) => string) {
    this.contexto = contexto;
    this.idDe = idDe;
    this.entorno = { ...entorno, firmas: Object.fromEntries(SUENAN.map((n) => [n, entorno.firmas[n]])), ausentes: AUSENTES };
    this.barra.name = "Ñ en vivo";
    this.barra.command = "enie.parar";
    this.barra.tooltip = "Parar la música";
  }
  dispose(): void { this.fallos.dispose(); this.barra.dispose(); this.luz.dispose(); }

  /** VS Code deja a los paneles leer lo que se ha copiado, y con JavaScript se puede llegar a ello. Lo cambian las pruebas. */
  preguntar = async (): Promise<boolean> => await vscode.window.showWarningMessage("Este programa usa JavaScript. ¿Te fías de quien lo ha escrito?", {
    modal: true, detail: "Mientras suena puede hacer lo mismo que una página web y, además, leer lo que hayas copiado, como una contraseña, y mandarlo por internet.",
  }, "Tocar") === "Tocar";

  /** Toca el programa tal como está en el editor, sin guardarlo. Si ya suena, el cambio entra en el siguiente compás. */
  async tocar(d: vscode.TextDocument): Promise<void> {
    const id = this.idDe(d), codigo = normalizar(d.getText());
    this.fallos.clear();
    try {
      const programa = compilar(id, this.entorno, { vigilar: true, origen: SE_ILUMINAN });
      if (programa.externos.length && !this.deFiar.has(id)) {
        if (!(await this.preguntar())) return;
        this.deFiar.add(id);
      }
      const version = ++this.ultima;
      this.versiones.set(version, { id, codigo });
      this.versiones.delete(version - RECUERDA);
      await this.mandar({ que: "tocar", version, programa, codigo });
    } catch (e) {
      if (!(e instanceof ErroresCompilacion)) throw e;
      // Los del programa ya se señalan al escribir, pero no los de usar algo que aquí no hay.
      const [x] = e.errores, donde = x.modulo === id ? "Línea" : `${x.modulo.split(/[\\/]/).at(-1)}, línea`;
      this.senalar(x.modulo, x.posicion.linea, `${x.message}${x.pista ? `\n${x.pista}` : ""}`);
      await this.mandar({ que: "decir", texto: `${donde} ${x.posicion.linea}: ${x.message}${x.pista ? `\n${x.pista}` : ""}${this.estado.sonando ? "\nSigue sonando lo de antes" : ""}` });
    }
  }
  parar(): void {
    this.pendiente = undefined;
    void this.vista?.webview.postMessage({ que: "parar" } satisfies AlPanel);
  }

  private async mandar(m: AlPanel) {
    // El panel se abre solo, pero se sigue escribiendo donde se estaba.
    if (!this.vista) { this.pendiente = m; await vscode.commands.executeCommand("enie.vivo.focus", { preserveFocus: true }); return; }
    if (!this.lista) { this.pendiente = m; return; }
    await this.vista.webview.postMessage(m);
  }

  resolveWebviewView(vista: vscode.WebviewView): void {
    const { webview } = vista, dist = vscode.Uri.joinPath(this.contexto.extensionUri, "dist"), clave = randomBytes(16).toString("hex");
    this.vista = vista;
    this.lista = false;
    webview.options = { enableScripts: true, localResourceRoots: [dist] };
    webview.onDidReceiveMessage((m: DelPanel) => this.recibir(m));
    vista.onDidDispose(() => { if (this.vista !== vista) return; this.vista = undefined; this.lista = false; this.poner(CALLADO); this.iluminar([]); });
    // El código de Ñ se ejecuta en esta vista, y para eso hace falta «eval». No puede cargar nada más de fuera que datos.
    webview.html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${clave}' 'unsafe-eval'; style-src 'nonce-${clave}'; worker-src blob:; connect-src https: http: data:;">
<title>Ñ en vivo</title>
<style nonce="${clave}">
  html, body { height: 100%; margin: 0; padding: 0; }
  body { display: flex; flex-direction: column; font: var(--vscode-font-size)/1.45 var(--vscode-font-family); }
  #mandos { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 8px 14px; }
  button { font: inherit; padding: 3px 12px; color: var(--vscode-button-foreground); background: var(--vscode-button-background); border: 1px solid var(--vscode-button-border, transparent); border-radius: 3px; cursor: pointer; }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button:disabled { opacity: .5; cursor: default; }
  button:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  #compas { min-width: 11em; font-variant-numeric: tabular-nums; }
  #bucles { color: var(--vscode-descriptionForeground); }
  #onda { flex: 1 1 120px; min-width: 80px; height: 32px; color: var(--vscode-charts-yellow, #ffc247); }
  #salida { flex: 1; min-height: 0; overflow: auto; padding: 4px 14px 10px; font-family: var(--vscode-editor-font-family); }
  #salida p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .fallo { color: var(--vscode-errorForeground); }
  [hidden] { display: none; }
</style></head><body>
<div id="mandos"><button id="parar" type="button" disabled>Parar</button><button id="despertar" type="button" hidden>Pulsa para activar el sonido</button><span id="compas">En silencio</span><span id="bucles"></span><canvas id="onda" aria-hidden="true"></canvas></div>
<div id="salida" role="log" aria-label="Lo que escribe el programa"></div>
<script nonce="${clave}" src="${webview.asWebviewUri(vscode.Uri.joinPath(dist, "panel.js"))}"></script>
</body></html>`;
  }

  private recibir(m: DelPanel): void {
    if (m.que === "listo") {
      this.lista = true;
      const p = this.pendiente;
      this.pendiente = undefined;
      if (p) void this.vista?.webview.postMessage(p);
    } else if (m.que === "estado") this.poner(m.estado);
    else if (m.que === "luces") this.iluminar(m.luces);
    else if (m.que === "fallo" && m.modulo && m.linea) this.senalar(m.modulo, m.linea, m.mensaje);
  }

  private poner(e: Estado): void {
    if (e.sonando !== this.estado.sonando) void vscode.commands.executeCommand("setContext", "enie.sonando", e.sonando);
    this.estado = e;
    if (e.dormido) {
      this.vista?.show(true);
      this.barra.text = "$(unmute) Pulsa en el panel «Ñ en vivo» para activar el sonido";
      this.barra.show();
      return;
    }
    if (e.pulso === null) { this.barra.hide(); return; }
    this.barra.text = `$(debug-stop) ♪ ${Math.floor(e.pulso / e.compas) + 1}.${(e.pulso % e.compas) + 1}`;
    this.barra.show();
  }

  /** Señala una línea hasta que se vuelva a tocar o se cambie el archivo. */
  private senalar(modulo: string, linea: number, mensaje: string): void {
    const d = this.abierto(modulo);
    if (!d || linea > d.lineCount || vscode.languages.getDiagnostics(d.uri).some((x) => x.message === mensaje)) return;
    const l = d.lineAt(linea - 1), p = new vscode.Diagnostic(new vscode.Range(l.lineNumber, l.firstNonWhitespaceCharacterIndex, l.lineNumber, l.text.length), mensaje, vscode.DiagnosticSeverity.Error);
    p.source = "Ñ, al tocar";
    this.fallos.set(d.uri, [p]);
  }
  cambiado(d: vscode.TextDocument): void { this.fallos.delete(d.uri); }
  private abierto = (id: string) => vscode.workspace.textDocuments.find((d) => !d.isClosed && this.idDe(d) === id);

  private iluminar(luces: [number, ...Tramo][]): void {
    const por = new Map<string, vscode.Range[]>();
    for (const [version, d] of this.conLuz(luces)) {
      const { id, codigo } = this.versiones.get(version)!, ahora = normalizar(d.getText()), ponerla = situar(codigo, ahora), lineas = [0];
      for (let i = ahora.indexOf("\n"); i >= 0; i = ahora.indexOf("\n", i + 1)) lineas.push(i + 1);
      const en = (i: number) => { const l = lineas.findLastIndex((x) => x <= i); return new vscode.Position(l, i - lineas[l]); };
      const suyas = por.get(id) ?? [];
      for (const [v, a, b] of luces) { const t = v === version && ponerla([a, b]); if (t) suyas.push(new vscode.Range(en(t[0]), en(t[1]))); }
      por.set(id, suyas);
    }
    this.iluminado = por;
    for (const e of vscode.window.visibleTextEditors) if (e.document.languageId === "enie") e.setDecorations(this.luz, por.get(this.idDe(e.document)) ?? []);
  }
  /** Las versiones que suenan, con el archivo del que son si sigue abierto. */
  private conLuz(luces: [number, ...Tramo][]): [number, vscode.TextDocument][] {
    return [...new Set(luces.map(([v]) => v))].flatMap((v) => { const x = this.versiones.get(v), d = x && this.abierto(x.id); return d ? [[v, d] as [number, vscode.TextDocument]] : []; });
  }
}
