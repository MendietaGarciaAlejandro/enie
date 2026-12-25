import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { loFirmado, ORIGEN, type Ficha } from "./src/firma.ts";

/**
 * Firma la extensión que ya está en Releases. Las instaladas solo se actualizan a una versión firmada.
 *
 *   npm run vscode:firmar          la descarga, comprueba que es la que sale de este código y la firma, en vscode/publicada.json
 *   node vscode/firmar.ts clave    crea la clave, y dice qué poner en src/firma.ts
 *
 * La clave está en la carpeta personal de quien publica, nunca en el repositorio: con ella se puede instalar lo que sea en los equipos que tienen la extensión.
 * Si se pierde, las instaladas dejan de actualizarse, y hay que instalar a mano una versión con otra clave.
 */
const CLAVE = join(homedir(), ".enie", "firma-extension.pem");
const publica = (k: KeyObject) => createPublicKey(k).export({ type: "spki", format: "der" }).toString("base64");
function rendirse(m: string): never { console.error(m); process.exit(1); }

/** Lo que hay dentro de un .vsix, que es un ZIP. */
function contenido(zip: Buffer): Map<string, Buffer> {
  const r = new Map<string, Buffer>(), fin = zip.lastIndexOf("PK\x05\x06");
  for (let n = zip.readUInt16LE(fin + 10), i = zip.readUInt32LE(fin + 16); n > 0; n--) {
    const largo = zip.readUInt16LE(i + 28), donde = zip.readUInt32LE(i + 42), empieza = donde + 30 + zip.readUInt16LE(donde + 26) + zip.readUInt16LE(donde + 28);
    const datos = zip.subarray(empieza, empieza + zip.readUInt32LE(i + 20)), nombre = zip.toString("utf8", i + 46, i + 46 + largo);
    r.set(nombre, zip.readUInt16LE(i + 10) ? inflateRawSync(datos) : datos);
    i += 46 + largo + zip.readUInt16LE(i + 30) + zip.readUInt16LE(i + 32);
  }
  return r;
}

if (process.argv[2] === "clave") {
  if (existsSync(CLAVE)) rendirse(`Ya hay una clave en ${CLAVE}`);
  mkdirSync(dirname(CLAVE), { recursive: true });
  const { privateKey } = generateKeyPairSync("ed25519");
  writeFileSync(CLAVE, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600, flag: "wx" });
  console.log(`Clave creada en ${CLAVE}. Guarda una copia fuera de este equipo.\nEn vscode/src/firma.ts, la que se puede enseñar: ${publica(privateKey)}`);
} else {
  if (!existsSync(CLAVE)) rendirse(`No está la clave, en ${CLAVE}. Si es la primera vez: node vscode/firmar.ts clave`);
  const privada = createPrivateKey(readFileSync(CLAVE));
  if (publica(privada) !== ORIGEN.clave) rendirse(`La clave de ${CLAVE} no es la que comprueba la extensión`);
  const { version } = JSON.parse(readFileSync(`${import.meta.dirname}/package.json`, "utf8")) as { version: string };
  const r = await fetch(`${ORIGEN.descargas}/v${version}/enie-vscode.vsix`);
  if (!r.ok) rendirse(`La ${version} no está en Releases: GitHub ha contestado ${r.status}`);
  const publicada = Buffer.from(await r.arrayBuffer()), suyo = contenido(publicada), mio = contenido(readFileSync(`${import.meta.dirname}/../instaladores/enie-vscode.vsix`));
  const distintos = [...new Set([...suyo.keys(), ...mio.keys()])].filter((n) => !suyo.get(n) || !mio.get(n)?.equals(suyo.get(n)!));
  if (distintos.length) rendirse(`Lo que ha creado GitHub no es lo que sale de este código, y no se firma. Cambia: ${distintos.join(", ")}`);
  const sha256 = createHash("sha256").update(publicada).digest("hex");
  writeFileSync(`${import.meta.dirname}/publicada.json`, `${JSON.stringify({ version, sha256, firma: sign(null, loFirmado(version, sha256), privada).toString("base64") } satisfies Ficha, null, 2)}\n`);
  console.log(`Firmada la ${version}. Las instaladas se actualizarán cuando vscode/publicada.json esté en «main».`);
}
