#!/usr/bin/env node
import { PAQUETES } from "@enie/estudio/paquete.ts";
import { orden } from "@enie/lenguaje/orden.ts";
import esto from "./package.json" with { type: "json" };

/** La orden «enie» con todo: el lenguaje, la música y el estudio. */
await orden(esto.version, PAQUETES);
