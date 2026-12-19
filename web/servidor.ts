import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { construir, SITIO } from "./construir.ts";

const ARCHIVOS: Record<string, [string, string]> = {
  "/": ["index.html", "text/html"], "/estilo.css": ["estilo.css", "text/css"], "/app.js": ["app.js", "text/javascript"],
};
const puerto = Number(process.env.PORT ?? 4321);

createServer(async (pet, res) => {
  const a = ARCHIVOS[new URL(pet.url!, "http://localhost").pathname];
  if (!a) { res.writeHead(404).end(); return; }
  try {
    if (a[0] === "index.html") await construir();
    res.writeHead(200, { "content-type": `${a[1]}; charset=utf-8`, "cache-control": "no-store" }).end(await readFile(SITIO + a[0]));
  } catch (e) { res.writeHead(500, { "content-type": "text/plain; charset=utf-8" }).end(String(e)); }
}).listen(puerto, "127.0.0.1", () => console.log(`Ñ en vivo: http://localhost:${puerto}`));
