import { ipcRenderer } from "electron";

/** El marco de cristal: botones de la ventana y menús propios. En Mac se usan los del sistema. */

export interface EntradaMenu { etiqueta: string; atajo: string; separador: boolean }
export interface MenuPropio { etiqueta: string; entradas: EntradaMenu[] }

const BOTONES: [accion: string, nombre: string, dibujo: string][] = [
  ["minimizar", "Minimizar", "M1 9h10"],
  ["maximizar", "Maximizar", "M1.500 2h9v8h-9z"],
  ["cerrar", "Cerrar", "M2 2l8 8M10 2l-8 8"],
];

export async function ponerMarco(): Promise<void> {
  const { body } = document;
  body.classList.add("escritorio");
  addEventListener("blur", () => body.classList.add("inactiva"));
  addEventListener("focus", () => body.classList.remove("inactiva"));
  if (process.platform === "darwin") { body.classList.add("mac"); return; }

  const botones = document.createElement("div");
  botones.className = "botones";
  for (const [accion, nombre, dibujo] of BOTONES) {
    const b = document.createElement("button");
    b.className = accion;
    b.title = nombre;
    b.setAttribute("aria-label", nombre);
    b.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${dibujo}"/></svg>`;
    b.onclick = () => ipcRenderer.send("ventana", accion);
    botones.append(b);
  }
  document.querySelector(".marco")!.append(botones);
  const maximizar = botones.querySelector<HTMLElement>(".maximizar")!;
  ipcRenderer.on("maximizada", (_, si: boolean) => {
    maximizar.title = si ? "Restaurar" : "Maximizar";
    maximizar.setAttribute("aria-label", maximizar.title);
  });
  ponerMenus(await ipcRenderer.invoke("menus"));
}

function ponerMenus(menus: MenuPropio[]) {
  const barra = document.getElementById("menus")!;
  /** Donde estaba el cursor: «Copiar» o «Pegar» tienen que actuar allí. */
  let anterior: HTMLElement | null = null, abierto = -1;
  const partes = menus.map(({ etiqueta, entradas }, i) => {
    const caja = document.createElement("div"), boton = document.createElement("button"), lista = document.createElement("div");
    caja.className = "menu";
    boton.textContent = etiqueta;
    boton.setAttribute("aria-haspopup", "menu");
    boton.setAttribute("aria-expanded", "false");
    lista.setAttribute("role", "menu");
    lista.setAttribute("aria-label", etiqueta);
    lista.hidden = true;
    entradas.forEach((e, j) => {
      if (e.separador) { lista.append(document.createElement("hr")); return; }
      const b = document.createElement("button"), atajo = document.createElement("span");
      b.setAttribute("role", "menuitem");
      b.tabIndex = -1;
      atajo.textContent = e.atajo;
      b.append(e.etiqueta, atajo);
      b.onclick = () => { cerrar(); ipcRenderer.send("menu", i, j); };
      b.onpointerenter = () => b.focus();
      lista.append(b);
    });
    boton.onclick = () => (abierto === i ? cerrar() : abrir(i));
    boton.onpointerenter = () => { if (abierto >= 0 && abierto !== i) abrir(i); };
    caja.append(boton, lista);
    barra.append(caja);
    return { boton, lista };
  });

  barra.addEventListener("focusin", (e) => { if (!barra.contains(e.relatedTarget as Node | null)) anterior = e.relatedTarget as HTMLElement | null; });
  const items = (i: number) => [...partes[i].lista.querySelectorAll<HTMLElement>("[role=menuitem]")];
  function plegar() {
    if (abierto < 0) return;
    partes[abierto].lista.hidden = true;
    partes[abierto].boton.setAttribute("aria-expanded", "false");
    abierto = -1;
  }
  function abrir(i: number, enfocar = false) {
    plegar();
    abierto = i;
    partes[i].lista.hidden = false;
    partes[i].boton.setAttribute("aria-expanded", "true");
    (enfocar ? items(i)[0] : partes[i].boton).focus();
  }
  function cerrar() { plegar(); anterior?.focus(); }

  addEventListener("pointerdown", (e) => { if (!barra.contains(e.target as Node)) plegar(); });
  addEventListener("blur", plegar);
  barra.addEventListener("keydown", (e) => {
    const n = menus.length, foco = document.activeElement as HTMLElement;
    const i = abierto >= 0 ? abierto : partes.findIndex((p) => p.boton === foco);
    const lista = items(i), j = lista.indexOf(foco);
    const lado = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? n - 1 : 0;
    if (lado) { const k = (i + lado) % n; if (abierto >= 0) abrir(k, j >= 0); else partes[k].boton.focus(); }
    else if (e.key === "ArrowDown") { if (abierto < 0) abrir(i, true); else lista[(j + 1) % lista.length].focus(); }
    else if (e.key === "ArrowUp" && abierto >= 0) lista[(j <= 0 ? lista.length : j) - 1].focus();
    else if (e.key === "Escape") cerrar();
    else return;
    e.preventDefault();
  });
}
