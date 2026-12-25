import { execFile } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Programa } from "../nucleo/compilador.ts";
import type { Paquete } from "../paquete.ts";
import { crearSitio } from "../sitio.ts";
import { iconoDe, llano, tituloDe, type OpcionesApp } from "./crear.ts";

/** «enie app --android»: una página escrita en Ñ como app de Android, con las herramientas del SDK y sin nada más. */

const aqui = fileURLToPath(new URL(".", import.meta.url)), lanzar = promisify(execFile), exe = process.platform === "win32" ? ".exe" : "";
/** La versión para la que está pensada la app, y la más antigua en la que funciona: Android 8. */
const PENSADA = 36, MINIMA = 26, JAVA = 17;

async function correr(que: string, args: string[]): Promise<string> {
  try { return (await lanzar(que, args, { maxBuffer: 1e8 })).stdout; } catch (e) {
    const { stdout = "", stderr = "", message } = e as { stdout?: string; stderr?: string; message: string };
    throw new Error(`no se ha podido crear la app de Android:\n${(`${stdout}${stderr}`.trim() || message).split("\n").slice(-15).join("\n")}`);
  }
}
/** La última versión que haya en una carpeta del SDK: «36.0.0» va detrás de «9.0.0». */
const ultima = (carpeta: string, tiene: string) =>
  (existsSync(carpeta) ? readdirSync(carpeta) : []).filter((v) => existsSync(join(carpeta, v, tiene))).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);

/** Dónde están las herramientas de Android, si están. */
export function buscarSdk(): { herramientas: string; android: string } | undefined {
  const casa = homedir(), sitios = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Android/Sdk"), join(casa, "Library/Android/sdk"), join(casa, "Android/Sdk")];
  for (const s of sitios) {
    if (!s) continue;
    const h = ultima(join(s, "build-tools"), "lib/d8.jar"), a = ultima(join(s, "platforms"), "android.jar");
    if (h && a) return { herramientas: join(s, "build-tools", h), android: join(s, "platforms", a, "android.jar") };
  }
  return undefined;
}
/** La primera instalación de Java que valga; la del sistema puede ser demasiado antigua. */
async function buscarJava(): Promise<(n: string) => string> {
  const suyas = Object.entries(process.env).filter(([n]) => /^JAVA_HOME_\d+/.test(n)).map(([, r]) => r);
  for (const casa of [process.env.JAVA_HOME, "", ...suyas]) {
    if (casa === undefined) continue;
    const cual = (n: string) => (casa ? join(casa, "bin", `${n}${exe}`) : n);
    const version = await lanzar(cual("javac"), ["-version"]).then((r) => Number(/javac (\d+)/.exec(`${r.stdout}${r.stderr}`)?.[1]), () => 0);
    if (version >= JAVA) return cual;
  }
  throw new Error(`para crear apps de Android hace falta Java ${JAVA} o posterior (el JDK), en el PATH o en JAVA_HOME`);
}

const enXml = (s: string) => s.replace(/[\\'"@?]/g, "\\$&").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function crearAppAndroid(p: Programa, paquetes: readonly Paquete[], salida: string, { nombre, version = "1.0.0", depurar = false }: Pick<OpcionesApp, "nombre" | "version"> & { depurar?: boolean }): Promise<string> {
  const numeros = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(version)?.slice(1).map(Number);
  if (!numeros) throw new Error("la versión de una app de Android son tres números, como 1.2.0");
  const sdk = buscarSdk();
  if (!sdk) throw new Error("para crear apps de Android hacen falta sus herramientas: instala Android Studio o indica en ANDROID_HOME dónde están");
  const java = await buscarJava(), { herramientas, android } = sdk, deAndroid = (n: string) => join(herramientas, `${n}${exe}`);
  const titulo = tituloDe(p, nombre), id = llano(titulo), suyo = id.replaceAll("-", ""), paquete = `es.enie.app.${/^\d/.test(suyo) ? "a" : ""}${suyo}`;

  const obra = mkdtempSync(join(tmpdir(), "enie-android-")), en = (...r: string[]) => join(obra, ...r);
  try {
    for (const c of ["res/drawable", "res/mipmap-anydpi-v26", "clases", "dentro/assets"]) mkdirSync(en(c), { recursive: true });
    await crearSitio(p, paquetes, en("dentro/assets/sitio"), false, true);
    cpSync(iconoDe(p), en("res/drawable/icono.png"));
    writeFileSync(en("res/mipmap-anydpi-v26/icono.xml"), `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@android:color/white"/>
  <foreground><inset android:drawable="@drawable/icono" android:inset="20%"/></foreground>
</adaptive-icon>
`);
    writeFileSync(en("AndroidManifest.xml"), `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${paquete}" android:versionCode="${numeros[0] * 1e6 + numeros[1] * 1e3 + numeros[2] || 1}" android:versionName="${version}">
  <uses-sdk android:minSdkVersion="${MINIMA}" android:targetSdkVersion="${PENSADA}"/>
  <uses-permission android:name="android.permission.INTERNET"/>
  <application${depurar ? ' android:debuggable="true"' : ""} android:label="${enXml(titulo)}" android:icon="@mipmap/icono" android:allowBackup="true" android:enableOnBackInvokedCallback="false" android:theme="@android:style/Theme.Material.NoActionBar">
    <activity android:name="es.enie.Principal" android:exported="true" android:launchMode="singleTask" android:taskAffinity="" android:windowSoftInputMode="adjustResize"
      android:configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboard|keyboardHidden|navigation|uiMode|density|fontScale|layoutDirection|locale">
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
    </activity>
  </application>
</manifest>
`);
    await Promise.all([
      correr(deAndroid("aapt2"), ["compile", "--dir", en("res"), "-o", en("res.zip")])
        .then(() => correr(deAndroid("aapt2"), ["link", "-I", android, "--manifest", en("AndroidManifest.xml"), "-o", en("app.apk"), en("res.zip")])),
      correr(java("javac"), ["-encoding", "UTF-8", "--release", "11", "-Xlint:-options", "-cp", android, "-d", en("clases"), join(aqui, "android/Principal.java")])
        .then(() => correr(java("java"), ["-cp", join(herramientas, "lib/d8.jar"), "com.android.tools.r8.D8", "--release", "--lib", android, "--min-api", String(MINIMA), "--output", en("dentro"), ...readdirSync(en("clases/es/enie")).map((c) => en("clases/es/enie", c))])),
    ]);
    // Los nombres de los archivos de la página pueden llevar tildes, y aapt2 no siempre las respeta: los mete Java.
    await correr(java("jar"), ["--update", "--file", en("app.apk"), "--no-manifest", "-C", en("dentro"), "classes.dex", "-C", en("dentro"), "assets"]);
    await correr(deAndroid("zipalign"), ["-f", "4", en("app.apk"), en("lista.apk")]);

    // La clave de pruebas de Android, la misma que usa Android Studio: vale para instalarla a mano, pero no para Google Play.
    const clave = join(homedir(), ".android", "debug.keystore");
    if (!existsSync(clave)) {
      mkdirSync(dirname(clave), { recursive: true });
      await correr(java("keytool"), ["-genkeypair", "-keystore", clave, "-storetype", "PKCS12", "-storepass", "android", "-keypass", "android", "-alias", "androiddebugkey", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10950", "-dname", "CN=Android Debug,O=Android,C=US"]);
    }
    await correr(java("java"), ["-jar", join(herramientas, "lib/apksigner.jar"), "sign", "--ks", clave, "--ks-pass", "pass:android", "--key-pass", "pass:android", "--ks-key-alias", "androiddebugkey", en("lista.apk")]);

    mkdirSync(salida, { recursive: true });
    const final = join(salida, `${id}-${version}.apk`);
    copyFileSync(en("lista.apk"), final);
    return final;
  } finally { rmSync(obra, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
}
