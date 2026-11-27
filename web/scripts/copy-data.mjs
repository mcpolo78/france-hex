// Copie les sorties du pipeline (data/out) dans public/data pour le site.
import { cpSync, mkdirSync } from "node:fs";
mkdirSync("public/data", { recursive: true });
cpSync("../data/out", "public/data", { recursive: true });
console.log("données copiées dans public/data");
