import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const VIRTUAL_CLASSES_ID = "virtual:poe2-classes";
const RESOLVED_VIRTUAL_CLASSES_ID = `\0${VIRTUAL_CLASSES_ID}`;
const VIRTUAL_SKILLS_ID = "virtual:poe2-skills";
const RESOLVED_VIRTUAL_SKILLS_ID = `\0${VIRTUAL_SKILLS_ID}`;
const VIRTUAL_SUPPORT_LABELS_ID = "virtual:poe2-support-labels";
const RESOLVED_VIRTUAL_SUPPORT_LABELS_ID = `\0${VIRTUAL_SUPPORT_LABELS_ID}`;

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const TREE_JSON_PATH = resolve(CURRENT_DIR, "../../data/generated/tree.json");
const SKILLS_JSON_PATH = resolve(
  CURRENT_DIR,
  "../../data/generated/skills.json",
);
const SUPPORTS_JSON_PATH = resolve(
  CURRENT_DIR,
  "../../data/generated/supports.json",
);

function poe2DataVirtualModulesPlugin(): Plugin {
  return {
    name: "poe2-data-virtual-modules",
    resolveId(id) {
      if (id === VIRTUAL_CLASSES_ID) {
        return RESOLVED_VIRTUAL_CLASSES_ID;
      }
      if (id === VIRTUAL_SKILLS_ID) {
        return RESOLVED_VIRTUAL_SKILLS_ID;
      }
      if (id === VIRTUAL_SUPPORT_LABELS_ID) {
        return RESOLVED_VIRTUAL_SUPPORT_LABELS_ID;
      }
      return undefined;
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_CLASSES_ID) {
        const raw = readFileSync(TREE_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as { classes: unknown };
        return `export const POE2_CLASSES = ${JSON.stringify(parsed.classes)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_SKILLS_ID) {
        const raw = readFileSync(SKILLS_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as { skills: unknown };
        return `export const POE2_SKILLS = ${JSON.stringify(parsed.skills)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_SUPPORT_LABELS_ID) {
        const raw = readFileSync(SUPPORTS_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as {
          supports: Array<{
            id: string;
            name: string;
            localizedName: unknown;
          }>;
        };
        const compact = parsed.supports.map((support) => ({
          id: support.id,
          name: support.name,
          localizedName: support.localizedName,
        }));
        return `export const POE2_SUPPORT_LABELS = ${JSON.stringify(compact)};\n`;
      }
      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), poe2DataVirtualModulesPlugin()],
});
