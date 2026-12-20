import { readFileSync } from "node:fs";

/** En GitHub, pone las pruebas que fallan como aviso de la ejecución: los registros solo los ve quien ha entrado. */
const salida = readFileSync(process.argv[2], "utf8"), i = salida.indexOf("failing tests:");
const escapar = (s: string) => s.replaceAll("%", "%25").replaceAll("\r", "").replaceAll("\n", "%0A");
// Cada prueba en el suyo, porque GitHub los recorta.
for (const x of (i < 0 ? [salida.slice(-3000)] : salida.slice(i).split(/\n(?=test at )/).slice(1)).slice(0, 8)) console.log(`::error title=Prueba que falla::${escapar(x.trim().slice(0, 3500))}`);
