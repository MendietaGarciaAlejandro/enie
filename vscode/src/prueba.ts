import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as vscode from "vscode";
import type { posterior, traerNueva } from "./actualizar.ts";
import { ORIGEN } from "./firma.ts";
import type { EnVivo } from "./musica.ts";

/** Se ejecuta dentro de un VS Code de verdad: lo lanza vscode/probar.ts. */

const carpeta = process.env.ENIE_CARPETA!;
interface Suyo { vivo: EnVivo; traerNueva: typeof traerNueva; posterior: typeof posterior }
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

/** El sonido no sale por los altavoces, pero el reloj de la música corre igual. */
async function musica() {
  const { vivo } = vscode.extensions.getExtension<Suyo>("enie.enie")!.exports;
  const cambiar = async (d: vscode.TextDocument, de: string, a: string) => {
    const e = new vscode.WorkspaceEdit(), i = d.getText().indexOf(de);
    assert.ok(i >= 0, `No está ${de}`);
    e.replace(d.uri, new vscode.Range(d.positionAt(i), d.positionAt(i + de.length)), a);
    await vscode.workspace.applyEdit(e);
  };
  const luces = (d: vscode.TextDocument) => [...vivo.iluminado.values()].flat().map((r) => d.getText(r));
  const avisos = (d: vscode.TextDocument) => vscode.languages.getDiagnostics(d.uri).map((x) => `${x.range.start.line + 1}: ${x.message}`);
  writeFileSync(join(carpeta, "golpes.enie"), 'usar "ñ/música"\nexportar función golpe() { tocar("caja") }\n');
  const d = await abrir("canción.enie", 'usar "ñ/música"\r\nusar "./golpes"\r\n// Suena sin guardarla.\r\ntempo(240)\r\nen_vivo "ritmo" {\r\n    tocar("bombo")\r\n    golpe()\r\n    esperar(4)\r\n}\r\n');

  await paso("toca en el panel sin salir del editor", async () => {
    await vscode.commands.executeCommand("enie.tocar");
    // VS Code no deja sonar hasta que se pulsa en el panel: lo hace vscode/probar.ts.
    await hasta(() => vivo.estado.dormido, "que pida pulsar");
    assert.ok(!vivo.estado.sonando);
    await hasta(() => (vivo.estado.pulso ?? 0) >= 2, "que avance");
    assert.deepEqual(vivo.estado.bucles, ["ritmo"]);
    assert.equal(vscode.window.activeTextEditor?.document, d);
  });
  await paso("ilumina lo que suena, también tras escribir encima", async () => {
    await hasta(() => luces(d).includes('tocar("bombo")'), "que se ilumine");
    await cambiar(d, "// Suena sin guardarla.", "// Suena\r\n// sin guardarla, y con más líneas.");
    await hasta(() => !luces(d).length, "que se apague");
    await hasta(() => luces(d).includes('tocar("bombo")'), "que se ilumine en su sitio nuevo");
  });
  await paso("cambia la música sin pararla, y un error no la corta", async () => {
    const antes = vivo.estado.pulso!;
    await cambiar(d, 'tocar("bombo")', 'tocar("palmas")');
    await cambiar(d, "esperar(4)\r\n}", 'esperar(4)\r\n}\r\nen_vivo "otro" { esperar(1) }');
    await vscode.commands.executeCommand("enie.tocar");
    await hasta(() => vivo.estado.bucles.length === 2 && luces(d).includes('tocar("palmas")'), "que entre el cambio");
    assert.ok(vivo.estado.pulso! > antes, "ha vuelto a empezar");
    await cambiar(d, 'tocar("palmas")', 'tocr("palmas")');
    await vscode.commands.executeCommand("enie.tocar");
    await hasta(() => avisos(d).some((x) => x.includes("tocr")), "que se señale");
    const p = vivo.estado.pulso!;
    await hasta(() => vivo.estado.pulso! > p + 4, "que siga sonando");
    assert.equal(avisos(d).filter((x) => x.includes("tocr")).length, 1);
    await cambiar(d, 'tocr("palmas")', 'tocar("palmas", constante_lista[9])');
    await cambiar(d, "tempo(240)", "tempo(240)\r\nconstante constante_lista = [1]");
    await vscode.commands.executeCommand("enie.tocar");
    await hasta(() => avisos(d).some((x) => /^8: En «ritmo»/.test(x)), "que se señale la línea que falla al sonar");
  });
  await paso("para la música, y explica lo que ahí no se puede usar", async () => {
    await vscode.commands.executeCommand("enie.parar");
    await hasta(() => !vivo.estado.sonando, "que pare");
    await hasta(() => !luces(d).length, "que se apague todo");
    await cambiar(d, 'usar "ñ/música"', 'usar "ñ/música"\r\nusar "ñ/archivos"');
    await vscode.commands.executeCommand("enie.tocar");
    await hasta(() => avisos(d).some((x) => /^2: .*no está disponible aquí\nPara usarlo, ejecuta/.test(x)), "que lo explique");
    await d.save();
  });
  await paso("pregunta antes de tocar un programa con JavaScript, y solo una vez", async () => {
    const js = await abrir("ajena.enie", 'usar "ñ/música"\nusar "js" como js\ntempo(240)\nen_vivo "ajeno" { esperar(js.Math.max(1, 0)) }\n'), preguntar = vivo.preguntar;
    let veces = 0, dice = false;
    vivo.preguntar = async () => { veces++; return dice; };
    try {
      await vscode.commands.executeCommand("enie.tocar");
      await new Promise((r) => setTimeout(r, 1000));
      assert.deepEqual([veces, vivo.estado.sonando], [1, false]);
      dice = true;
      for (let i = 0; i < 2; i++) await vscode.commands.executeCommand("enie.tocar");
      await hasta(() => vivo.estado.bucles.includes("ajeno"), "que suene");
      assert.equal(veces, 2);
    } finally { vivo.preguntar = preguntar; }
    await vscode.commands.executeCommand("enie.parar");
    await hasta(() => !vivo.estado.sonando, "que pare");
    await js.save();
  });
}

async function bloques() {
  await paso("guarda un bloque y lo pone en otro programa", async () => {
    const estudio = join(carpeta, "estudio"), guardado = join(estudio, "bloques", "mi_ritmo.enie");
    await vscode.workspace.getConfiguration("enie").update("carpetaDeEstudio", estudio, vscode.ConfigurationTarget.Global);
    const a = await abrir("uno.enie", 'usar "ñ/estudio"\r\n\r\n// Con su comentario.\r\nfunción mi_ritmo() {\r\n    rejilla({ bombo: "x..." })\r\n}\r\n'), p = en(a, "rejilla");
    vscode.window.activeTextEditor!.selection = new vscode.Selection(p, p);
    await vscode.commands.executeCommand("enie.guardarBloque");
    assert.equal(readFileSync(guardado, "utf8"), '// Con su comentario.\nfunción mi_ritmo() {\n    rejilla({ bombo: "x..." })\n}');
    const b = await abrir("dos.enie", 'usar "ñ/música"\r\nmostrar("hola")\r\n');
    const puesto = vscode.commands.executeCommand("enie.ponerBloque");
    // La lista tarda un momento en salir: se acepta hasta que se cierra.
    const reloj = setInterval(() => void vscode.commands.executeCommand("workbench.action.acceptSelectedQuickOpenItem"), 200);
    try { await hasta(() => b.getText().includes("mi_ritmo"), "que lo ponga"); await puesto; } finally { clearInterval(reloj); }
    assert.equal(b.getText(), 'usar "ñ/estudio"\r\nusar "ñ/música"\r\nmostrar("hola")\r\n\r\n// Con su comentario.\r\nfunción mi_ritmo() {\r\n    rejilla({ bombo: "x..." })\r\n}\r\n\r\n');
    assert.equal(b.getText(vscode.window.activeTextEditor!.selection), "mi_ritmo");
    await b.save();
  });
}

async function actualizaciones() {
  const { traerNueva, posterior } = vscode.extensions.getExtension<Suyo>("enie.enie")!.exports, donde = vscode.Uri.file(join(carpeta, "descargas")).with({ scheme: "vscode-userdata" });
  const de = (cual: string) => { const base = `${process.env.ENIE_PUBLICADAS}/${cual}`; return { ficha: `${base}/ficha.json`, descargas: base, clave: process.env.ENIE_CLAVE! }; };
  await paso("busca la versión nueva y la descarga", async () => {
    assert.deepEqual([["0.10.0", "0.9.9"], ["1.0.0", "0.9.9"], ["0.6.0", "0.6.0"], ["0.5.9", "0.6.0"]].map(([a, b]) => posterior(a, b)), [true, true, false, false]);
    const nueva = await traerNueva("0.6.0", donde, de("buena"));
    assert.equal(nueva?.version, "9.0.0");
    // Con otra clase de dirección, VS Code la descarga pero no la instala.
    assert.equal(nueva!.archivo.scheme, "file");
    assert.equal(readFileSync(nueva!.archivo.fsPath, "utf8"), "una extensión");
    assert.equal(await traerNueva("9.0.0", donde, de("buena")), undefined);
  });
  await paso("no instala nada que no lleve la firma de Ñ", async () => {
    await vscode.workspace.fs.delete(donde.with({ scheme: "file" }), { recursive: true });
    for (const cual of ["sin_firma", "de_otro", "otra_huella", "otra_version", "fuera"]) await assert.rejects(() => traerNueva("0.6.0", donde, de(cual)), /no lleva la firma de Ñ/, cual);
    await assert.rejects(() => traerNueva("0.6.0", donde, de("cambiada")), /no es lo que se firmó/);
    for (const cual of ["larga", "enorme"]) await assert.rejects(() => traerNueva("0.6.0", donde, de(cual)), /mucho más grande/, cual);
    assert.ok(!existsSync(join(carpeta, "descargas")), "ha guardado algo");
    // La de verdad tiene su propia clave, que no es la de esta prueba.
    await assert.rejects(() => traerNueva("0.6.0", donde, { ...de("buena"), clave: ORIGEN.clave }), /no lleva la firma de Ñ/);
  });
}

export async function run(): Promise<void> {
  anotar("VS Code " + vscode.version);
  await todo();
  await musica();
  await bloques();
  await actualizaciones();
  anotar("Todo bien");
}
