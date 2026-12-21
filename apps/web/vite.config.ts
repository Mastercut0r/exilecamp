import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const VIRTUAL_CLASSES_ID = "virtual:poe2-classes";
const RESOLVED_VIRTUAL_CLASSES_ID = `\0${VIRTUAL_CLASSES_ID}`;
const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const TREE_JSON_PATH = resolve(CURRENT_DIR, "../../data/generated/tree.json");

function poe2ClassesPlugin(): Plugin {
  return {
    name: "poe2-classes-virtual-module",
    resolveId(id) {
      if (id === VIRTUAL_CLASSES_ID) {
        return RESOLVED_VIRTUAL_CLASSES_ID;
      }
      return undefined;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_CLASSES_ID) {
        return undefined;
      }
      const raw = readFileSync(TREE_JSON_PATH, "utf8");
      const parsed = JSON.parse(raw) as { classes: unknown };
      return `export const POE2_CLASSES = ${JSON.stringify(parsed.classes)};\n`;
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), poe2ClassesPlugin()],
});
