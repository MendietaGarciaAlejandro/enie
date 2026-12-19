import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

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
// Si esto se lanza desde VS Code, sus variables harían que el nuevo se comportara como Node.
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^(VSCODE_|ELECTRON_)/.test(n))), ENIE_CARPETA: carpeta };
const p = spawn(encontrar(), [
  `--user-data-dir=${join(dir, "perfil")}`, `--extensions-dir=${join(dir, "extensiones")}`,
  `--extensionDevelopmentPath=${import.meta.dirname}`, `--extensionTestsPath=${join(import.meta.dirname, "dist-prueba", "prueba.cjs")}`,
  "--disable-workspace-trust", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--disable-telemetry", carpeta,
], { env, stdio: "ignore" });
const limite = setTimeout(() => p.kill("SIGKILL"), 120_000);
const codigo = await new Promise<number | null>((r) => p.on("exit", r));
clearTimeout(limite);
const resultado = join(carpeta, "resultado.txt");
console.log(existsSync(resultado) ? readFileSync(resultado, "utf8") : `VS Code ha terminado con el código ${codigo} sin dar un resultado`);
if (!existsSync(resultado) || !readFileSync(resultado, "utf8").includes("Todo bien")) {
  process.exitCode = 1;
  console.log(`Código de salida: ${codigo}`);
}
rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
