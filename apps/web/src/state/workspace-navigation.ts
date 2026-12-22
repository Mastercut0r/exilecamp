import type { BuildPlan } from "@poe2-planner/domain";

export const WORKSPACE_TABS = [
  "profile",
  "macro",
  "combos",
  "supports",
  "tree",
] as const;

export type WorkspaceTab = (typeof WORKSPACE_TABS)[number];

export const DEFAULT_WORKSPACE_TAB: WorkspaceTab = "macro";

const HASH_TO_TAB: Readonly<Record<string, WorkspaceTab>> = {
  profile: "profile",
  macro: "macro",
  combos: "combos",
  supports: "supports",
  tree: "tree",
};

const NUMBER_KEY_TO_TAB: Readonly<Record<string, WorkspaceTab>> = {
  "1": "profile",
  "2": "macro",
  "3": "combos",
  "4": "supports",
  "5": "tree",
};

export function parseWorkspaceTabFromHash(hash: string): WorkspaceTab | null {
  const normalized = hash.replace(/^#\/?/, "").trim().toLowerCase();
  if (normalized.length === 0) return null;
  return HASH_TO_TAB[normalized] ?? null;
}

export function formatWorkspaceTabHash(tab: WorkspaceTab): string {
  return `#${tab}`;
}

export function resolveInitialWorkspaceTab(
  hash: string,
  hasBuilds: boolean,
): WorkspaceTab {
  if (!hasBuilds) {
    return DEFAULT_WORKSPACE_TAB;
  }
  return parseWorkspaceTabFromHash(hash) ?? DEFAULT_WORKSPACE_TAB;
}

export function mapNumberKeyToWorkspaceTab(key: string): WorkspaceTab | null {
  return NUMBER_KEY_TO_TAB[key] ?? null;
}

export function isShortcutTargetEditable(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as {
    readonly tagName?: string;
    readonly isContentEditable?: boolean;
  };
  if (element.isContentEditable) return true;
  const tagName = element.tagName?.toUpperCase();
  return (
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    tagName === "OPTION"
  );
}

/**
 * Resolves which skill slot should be shown when opening the Support Lab tab:
 * 1. Keeps the remembered slot if it still exists on the active build and has a valid skill.
 * 2. Otherwise falls back to the first slot on the build with a valid skill.
 * 3. Returns null if no valid skill is assigned yet.
 */
export function resolveSupportLabSlotId(
  build: BuildPlan,
  rememberedSlotId: string | null,
  validSkillIds: ReadonlySet<string>,
): string | null {
  if (rememberedSlotId !== null) {
    const remembered = build.skillSlots.find(
      (slot) => slot.id === rememberedSlotId,
    );
    if (remembered?.skillId && validSkillIds.has(remembered.skillId)) {
      return remembered.id;
    }
  }

  for (const slot of build.skillSlots) {
    if (slot.skillId && validSkillIds.has(slot.skillId)) {
      return slot.id;
    }
  }

  return null;
}
