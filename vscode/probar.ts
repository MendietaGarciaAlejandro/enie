import { execFileSync, spawn } from "node:child_process";
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { loFirmado, type Ficha } from "./src/firma.ts";

/**
 * Prueba la extensión en el VS Code instalado, con un perfil vacío: no toca el tuyo.
 * Si no lo encuentra, indica dónde está su ejecutable con ENIE_VSCODE.
 */

function encontrar(): string {
  if (process.env.ENIE_VSCODE) return process.env.ENIE_VSCODE;
  const donde = execFileSync(process.platform === "win32" ? "where" : "which", ["code"], { encoding: "utf8" }).split(/\r?\n/)[0];
  const exe = process.platform === "win32" ? join(dirname(donde), "..", "Code.exe") : donde;
  if (!existsSync(exe)) throw new Error("No encuentro VS Code: indica su ejecutable en ENIE_VSCODE");
  return exe;
}

const dir = mkdtempSync(join(tmpdir(), "enie-vscode-")), carpeta = join(dir, "programas");
mkdirSync(carpeta);
// Las librerías de PostgreSQL y MySQL van dentro de la orden. En el puerto 9 no hay nadie, así que si cargan, no conectan.
const bases = join(dir, "bases.enie");
writeFileSync(bases, 'usar "ñ/datos"\npara s en ["postgres", "mysql"] {\n    intentar { abrir("{s}://x:x@127.0.0.1:9/t") } capturar e { mostrar(e.mensaje) }\n}\n');
// Como quedará instalada, lejos de las librerías de este proyecto.
const instalada = join(dir, "instalada");
mkdirSync(join(instalada, "dist"), { recursive: true });
cpSync(join(import.meta.dirname, "package.json"), join(instalada, "package.json"));
cpSync(join(import.meta.dirname, "dist", "enie.mjs"), join(instalada, "dist", "enie.mjs"));
const dicho = execFileSync(process.execPath, [join(instalada, "dist", "enie.mjs"), bases], { encoding: "utf8" });
if (dicho.split("No se puede conectar").length !== 3) throw new Error(`Las bases de datos no funcionan dentro de la extensión: ${dicho}`);
// Unas versiones publicadas de mentira: una buena, y las que intentaría colar alguien que pudiera cambiar lo que hay en GitHub.
const suya = generateKeyPairSync("ed25519"), otra = generateKeyPairSync("ed25519");
const paquete = Buffer.from("una extensión"), malo = Buffer.from("otra cosa"), huella = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const firmada = (version: string, sha256: string, k: KeyObject): Ficha => ({ version, sha256, firma: sign(null, loFirmado(version, sha256), k).toString("base64") });
const buena = firmada("9.0.0", huella(paquete), suya.privateKey);
const FICHAS: Record<string, unknown> = {
  buena, cambiada: buena, enorme: buena,
  sin_firma: { version: "9.0.0", sha256: huella(malo) },
  de_otro: firmada("9.0.0", huella(malo), otra.privateKey),
  otra_huella: { ...buena, sha256: huella(malo) },
  otra_version: { ...firmada("0.1.0", huella(paquete), suya.privateKey), version: "9.0.0" },
  fuera: firmada("9.0.0/../../x", huella(paquete), suya.privateKey),
  larga: { ...buena, relleno: "x".repeat(20_000) },
};
const publicadas = createServer((p, r) => {
  const [, cual, que] = /^\/(\w+)\/(.*)$/.exec(p.url!) ?? [];
  if (que === "ficha.json" && FICHAS[cual]) r.end(JSON.stringify(FICHAS[cual]));
  else if (que !== "v9.0.0/enie-vscode.vsix") r.writeHead(404).end();
  else if (cual !== "enorme") r.end(cual === "cambiada" ? malo : paquete);
  else { const mas = () => { while (!r.destroyed && r.write(Buffer.alloc(2 ** 20))); }; r.on("drain", mas); mas(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => publicadas.once("listening", r));
// Si esto se lanza desde VS Code, sus variables harían que el nuevo se comportara como Node.
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^(VSCODE_|ELECTRON_)/.test(n))), ENIE_CARPETA: carpeta, ENIE_PUBLICADAS: `http://127.0.0.1:${(publicadas.address() as AddressInfo).port}`, ENIE_CLAVE: suya.publicKey.export({ type: "spki", format: "der" }).toString("base64") };
const p = spawn(encontrar(), [
  `--user-data-dir=${join(dir, "perfil")}`, `--extensions-dir=${join(dir, "extensiones")}`,
  `--extensionDevelopmentPath=${import.meta.dirname}`, `--extensionTestsPath=${join(import.meta.dirname, "dist-prueba", "prueba.cjs")}`,
  "--disable-workspace-trust", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--disable-telemetry", "--disable-audio-output", "--remote-debugging-port=0", carpeta,
], { env, stdio: "ignore" });

/** VS Code no deja sonar a un panel hasta que alguien lo pulsa. Aquí se pulsa su botón, cuando aparece, como si fuera una persona. */
async function pulsar(): Promise<boolean> {
  const puerto = readFileSync(join(dir, "perfil", "DevToolsActivePort"), "utf8").split("\n")[0];
  const vistas = await (await fetch(`http://127.0.0.1:${puerto}/json/list`)).json() as { url: string; webSocketDebuggerUrl: string }[];
  for (const v of vistas.filter((x) => x.url.startsWith("vscode-webview:"))) {
    const ws = new WebSocket(v.webSocketDebuggerUrl);
    try {
      await new Promise((bien, mal) => { ws.onopen = bien; ws.onerror = mal; });
      const boton = '(document.querySelector("iframe")?.contentDocument ?? document).getElementById("despertar")';
      const evaluar = async (expression: string, userGesture: boolean) => {
        const dicho = new Promise<string>((r) => { ws.onmessage = (m) => r(String(m.data)); });
        ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, userGesture, returnByValue: true } }));
        return JSON.parse(await dicho).result?.result?.value;
      };
      if (await evaluar(`${boton}?.hidden`, false) !== false) continue;
      await evaluar(`${boton}.click()`, true);
      return true;
    } finally { ws.close(); }
  }
  return false;
}
const mirar = setInterval(() => { pulsar().then((ya) => { if (ya) clearInterval(mirar); }, () => {}); }, 250);

const limite = setTimeout(() => p.kill("SIGKILL"), 120_000);
const codigo = await new Promise<number | null>((r) => p.on("exit", r));
clearTimeout(limite);
clearInterval(mirar);
publicadas.close();
const resultado = join(carpeta, "resultado.txt");
console.log(existsSync(resultado) ? readFileSync(resultado, "utf8") : `VS Code ha terminado con el código ${codigo} sin dar un resultado`);
if (!existsSync(resultado) || !readFileSync(resultado, "utf8").includes("Todo bien")) {
  process.exitCode = 1;
  console.log(`Código de salida: ${codigo}`);
}
rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
