#!/usr/bin/env node
import { orden } from "./orden.ts";
import esto from "./package.json" with { type: "json" };

/** La orden «enie» con el lenguaje y nada más. La de la carpeta del proyecto lleva también la música y el estudio. */
await orden(esto.version);
