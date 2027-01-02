import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isSupportRelevantNotable } from "../../packages/domain/src/passive-gain-sources";
import { selectProfilePassives } from "../../packages/domain/src/profile-resources";
import type { Plugin } from "vite";

const VIRTUAL_CLASSES_ID = "virtual:poe2-classes";
const RESOLVED_VIRTUAL_CLASSES_ID = `\0${VIRTUAL_CLASSES_ID}`;
export const VIRTUAL_TREE_ID = "virtual:poe2-tree";
const RESOLVED_VIRTUAL_TREE_ID = `\0${VIRTUAL_TREE_ID}`;
const VIRTUAL_SKILLS_ID = "virtual:poe2-skills";
const RESOLVED_VIRTUAL_SKILLS_ID = `\0${VIRTUAL_SKILLS_ID}`;
export const VIRTUAL_GERMAN_SKILL_TEXTS_ID = "virtual:poe2-german-skill-texts";
const RESOLVED_VIRTUAL_GERMAN_SKILL_TEXTS_ID = `\0${VIRTUAL_GERMAN_SKILL_TEXTS_ID}`;
const VIRTUAL_SKILL_LEVELS_ID = "virtual:poe2-skill-levels";
const RESOLVED_VIRTUAL_SKILL_LEVELS_ID = `\0${VIRTUAL_SKILL_LEVELS_ID}`;
const VIRTUAL_SUPPORTS_ID = "virtual:poe2-supports";
const RESOLVED_VIRTUAL_SUPPORTS_ID = `\0${VIRTUAL_SUPPORTS_ID}`;
const VIRTUAL_SCALING_GLOSSARY_ID = "virtual:poe2-scaling-glossary";
const RESOLVED_VIRTUAL_SCALING_GLOSSARY_ID = `\0${VIRTUAL_SCALING_GLOSSARY_ID}`;
const VIRTUAL_KEYWORDS_ID = "virtual:poe2-keywords";
const RESOLVED_VIRTUAL_KEYWORDS_ID = `\0${VIRTUAL_KEYWORDS_ID}`;

const VIRTUAL_RULES_ID = "virtual:poe2-profile-rules";
const RESOLVED_VIRTUAL_RULES_ID = `\0${VIRTUAL_RULES_ID}`;

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const TREE_JSON_PATH = resolve(CURRENT_DIR, "../../data/generated/tree.json");
const SKILLS_JSON_PATH = resolve(
  CURRENT_DIR,
  "../../data/generated/skills.json",
);
const SKILL_LEVELS_JSON_PATH = resolve(
  CURRENT_DIR,
  "../../data/generated/skill-levels.json",
);
const SUPPORTS_JSON_PATH = resolve(
  CURRENT_DIR,
  "../../data/generated/supports.json",
);
const SCALING_GLOSSARY_JSON_PATH = resolve(
  CURRENT_DIR,
  "../../data/generated/scaling-glossary.json",
);
const KEYWORDS_JSON_PATH = resolve(
  CURRENT_DIR,
  "../../data/generated/keywords.json",
);

// Parsing JSON strings is much faster than parsing multi-megabyte JS object literals in Vite, Rollup, and V8.
function serializeJsonExport(value: unknown): string {
  return `JSON.parse(${JSON.stringify(JSON.stringify(value))})`;
}

export function poe2DataVirtualModulesPlugin(): Plugin {
  return {
    name: "poe2-data-virtual-modules",
    resolveId(id) {
      if (id === VIRTUAL_RULES_ID) return RESOLVED_VIRTUAL_RULES_ID;
      if (id === VIRTUAL_CLASSES_ID) {
        return RESOLVED_VIRTUAL_CLASSES_ID;
      }
      if (id === VIRTUAL_TREE_ID) return RESOLVED_VIRTUAL_TREE_ID;
      if (id === VIRTUAL_SKILLS_ID) {
        return RESOLVED_VIRTUAL_SKILLS_ID;
      }
      if (id === VIRTUAL_GERMAN_SKILL_TEXTS_ID) return RESOLVED_VIRTUAL_GERMAN_SKILL_TEXTS_ID;
      if (id === VIRTUAL_SKILL_LEVELS_ID) return RESOLVED_VIRTUAL_SKILL_LEVELS_ID;
      if (id === VIRTUAL_SUPPORTS_ID) {
        return RESOLVED_VIRTUAL_SUPPORTS_ID;
      }
      if (id === VIRTUAL_SCALING_GLOSSARY_ID) {
        return RESOLVED_VIRTUAL_SCALING_GLOSSARY_ID;
      }
      if (id === VIRTUAL_KEYWORDS_ID) {
        return RESOLVED_VIRTUAL_KEYWORDS_ID;
      }
      return undefined;
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_RULES_ID) {
        const path = resolve(CURRENT_DIR, "../../data/generated/profile-rules.json");
        const { rules } = JSON.parse(readFileSync(path, "utf8"));
        return `export const POE2_PROFILE_RULES = ${JSON.stringify(rules ?? [])};\n`;
      }
      if (id === RESOLVED_VIRTUAL_CLASSES_ID) {
        const raw = readFileSync(TREE_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as import("@poe2-planner/domain").GeneratedTreeDataset;
        const passives = selectProfilePassives(parsed.nodes);
        const supportNotableIds = parsed.nodes
          .filter((node) => isSupportRelevantNotable(node, parsed.statEffects))
          .map(({ id }) => id);
        return `export const POE2_SUPPORT_NOTABLE_IDS = ${JSON.stringify(supportNotableIds)}; export const POE2_PASSIVES = ${JSON.stringify(passives)}; export const POE2_CLASSES = ${JSON.stringify(parsed.classes)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_TREE_ID) {
        // Only ever imported dynamically. Parsing JSON is faster than a huge object literal.
        const parsed = JSON.parse(readFileSync(TREE_JSON_PATH, "utf8"));
        return `export const POE2_TREE = ${serializeJsonExport(parsed)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_SKILLS_ID) {
        const raw = readFileSync(SKILLS_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as { skills: unknown; describedSkills?: unknown };
        return `export const POE2_SKILLS = ${serializeJsonExport(parsed.skills)}; export const POE2_DESCRIBED_SKILLS = ${serializeJsonExport(parsed.describedSkills ?? [])};\n`;
      }
      if (id === RESOLVED_VIRTUAL_GERMAN_SKILL_TEXTS_ID) {
        const { germanDescriptions } = JSON.parse(readFileSync(SKILLS_JSON_PATH, "utf8"));
        return `export const POE2_GERMAN_SKILL_TEXTS = ${serializeJsonExport(germanDescriptions)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_SKILL_LEVELS_ID) {
        const parsed = JSON.parse(readFileSync(SKILL_LEVELS_JSON_PATH, "utf8"));
        return `export const POE2_SKILL_LEVELS = ${serializeJsonExport(parsed)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_SUPPORTS_ID) {
        const raw = readFileSync(SUPPORTS_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as { supports: unknown };
        return `export const POE2_SUPPORTS = ${serializeJsonExport(parsed.supports)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_SCALING_GLOSSARY_ID) {
        const raw = readFileSync(SCALING_GLOSSARY_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as { entries: unknown };
        return `export const POE2_SCALING_GLOSSARY = ${JSON.stringify(parsed.entries)};\n`;
      }
      if (id === RESOLVED_VIRTUAL_KEYWORDS_ID) {
        const raw = readFileSync(KEYWORDS_JSON_PATH, "utf8");
        const parsed = JSON.parse(raw) as { entries: unknown };
        return `export const POE2_KEYWORDS = ${JSON.stringify(parsed.entries)};\n`;
      }
      return undefined;
    },
  };
}
