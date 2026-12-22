import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import type { Ficha } from "./src/actualizar.ts";

/** Deja junto a la extensión empaquetada su versión y su huella. Con eso, las que ya están instaladas saben si hay una nueva. */
const instaladores = `${import.meta.dirname}/../instaladores`, { version } = JSON.parse(readFileSync(`${import.meta.dirname}/package.json`, "utf8"));
writeFileSync(`${instaladores}/enie-vscode.json`, `${JSON.stringify({ version, sha256: createHash("sha256").update(readFileSync(`${instaladores}/enie-vscode.vsix`)).digest("hex") } satisfies Ficha)}\n`);
