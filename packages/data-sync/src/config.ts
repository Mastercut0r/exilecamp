import path from "node:path";
import { fileURLToPath } from "node:url";

export interface SyncConfig {
  readonly sourceRepo: string;
  readonly sourceRef: string;
  readonly repoeRepo: string;
  readonly repoeRef: string;
  readonly treeVersion: string;
  readonly cacheDir: string;
  readonly curatedDir: string;
  readonly outputDir: string;
  readonly passiveIconsDir: string;
  readonly offline: boolean;
  readonly refresh: boolean;
}

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(THIS_DIR, "../../..");

export function resolveSyncConfig(argv: readonly string[]): SyncConfig {
  const getArg = (flag: string): string | undefined => {
    const idx = argv.indexOf(flag);
    if (idx !== -1 && idx + 1 < argv.length) {
      return argv[idx + 1];
    }
    const prefix = `${flag}=`;
    const inline = argv.find((a) => a.startsWith(prefix));
    return inline ? inline.slice(prefix.length) : undefined;
  };

  return {
    sourceRepo:
      getArg("--repo") ??
      process.env["POB2_REPO"] ??
      "PathOfBuildingCommunity/PathOfBuilding-PoE2",
    sourceRef: getArg("--ref") ?? process.env["POB2_REF"] ?? "dev",
    repoeRepo:
      getArg("--repoe-repo") ??
      process.env["REPOE_POE2_REPO"] ??
      "repoe-fork/poe2",
    repoeRef:
      getArg("--repoe-ref") ?? process.env["REPOE_POE2_REF"] ?? "master",
    treeVersion:
      getArg("--tree-version") ?? process.env["POB2_TREE_VERSION"] ?? "1_0",
    cacheDir: path.resolve(
      getArg("--cache-dir") ??
        process.env["POB2_CACHE_DIR"] ??
        path.join(REPO_ROOT, "packages", "data-sync", ".cache"),
    ),
    curatedDir: path.resolve(
      getArg("--curated-dir") ?? path.join(REPO_ROOT, "data", "curated"),
    ),
    outputDir: path.resolve(
      getArg("--output-dir") ?? path.join(REPO_ROOT, "data", "generated"),
    ),
    passiveIconsDir: path.resolve(
      getArg("--passive-icons-dir") ??
        path.join(REPO_ROOT, "apps", "web", "public", "passive-icons"),
    ),
    offline: argv.includes("--offline"),
    refresh: argv.includes("--refresh"),
  };
}

export function getPob2SourceFiles(treeVersion: string): readonly string[] {
  return [
    "src/Data/Global.lua",
    "src/Data/Gems.lua",
    "src/Data/ModCache.lua",
    "src/Data/Skills/act_str.lua",
    "src/Data/Skills/act_dex.lua",
    "src/Data/Skills/act_int.lua",
    "src/Data/Skills/sup_str.lua",
    "src/Data/Skills/sup_dex.lua",
    "src/Data/Skills/sup_int.lua",
    "src/Data/Skills/other.lua",
    `src/TreeData/${treeVersion}/tree.json`,
  ] as const;
}

export const GENERIC_STAT_TRANSLATION_SCOPES = [
  "skill_stat_descriptions",
  "active_skill_gem_stat_descriptions",
  "gem_stat_descriptions",
  "meta_gem_stat_descriptions",
  "stat_descriptions",
] as const;

/** Files with the texts of passives in both languages. The first one that knows a line counts. */
export const PASSIVE_STAT_TRANSLATION_SCOPES = [
  "passive_skill_stat_descriptions",
  "stat_descriptions",
] as const;

export function getRepoeSourceFiles(): readonly string[] {
  const scopes = [
    ...new Set([...GENERIC_STAT_TRANSLATION_SCOPES, ...PASSIVE_STAT_TRANSLATION_SCOPES]),
  ];
  return [
    "data/skill_gems.json",
    "data/base_items.json",
    "data/keywords.json",
    "data/German/keywords.json",
    "data/stat_value_handlers.json",
    "data/German/skill_gems.json",
    "data/skills.json",
    "data/German/skills.json",
    "data/German/passive_skill_trees/Default.json",
    ...scopes.map((scope) => `data/stat_translations/${scope}.json`),
    ...scopes.map((scope) => `data/German/stat_translations/${scope}.json`),
  ] as const;
}
