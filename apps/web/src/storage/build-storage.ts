import { BUILD_PLAN_SCHEMA_VERSION, type BuildPlan } from "@poe2-planner/domain";
import { addBackup, readBackups, removeBackups } from "./builds-backup";
import { readStoredBuilds } from "./stored-builds";

export const BUILDS_STORAGE_KEY = "poe2-planner:builds:v1";
export const SUPPORT_LAB_SLOTS_STORAGE_KEY =
  "poe2-planner:support-lab-slots:v1";

export type RememberedSupportSlotsByBuildId = Readonly<Record<string, string>>;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistedBuildsState {
  readonly builds: readonly BuildPlan[];
  readonly activeBuildId: string | null;
}

export interface UnreadableBuilds {
  /** The original texts from the storage, oldest first. */
  readonly rawTexts: readonly string[];
  /** False while the backup failed. The stored builds are not overwritten then. */
  readonly secured: boolean;
}

interface StoredEnvelope {
  readonly schemaVersion: typeof BUILD_PLAN_SCHEMA_VERSION;
  readonly activeBuildId: string | null;
  readonly builds: readonly BuildPlan[];
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function generateBuildId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `build-${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `build-${Date.now().toString(36)}-${randomPart}`;
}

export function generateSlotId(rolePrefix = "slot"): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `slot-${rolePrefix}-${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `slot-${rolePrefix}-${Date.now().toString(36)}-${randomPart}`;
}

export function generateVariantId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `var-${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `var-${Date.now().toString(36)}-${randomPart}`;
}

/**
 * The last completely readable text this tab has read or written. Any other
 * text comes from another tab. It may always be replaced, which also saves
 * checking it again on every change.
 */
let knownRaw: string | null = null;

/** States that match the storage and need no saving. */
const storedStates = new WeakSet<PersistedBuildsState>();

export function markAsStored(state: PersistedBuildsState): void {
  storedStates.add(state);
}

export function isStored(state: PersistedBuildsState): boolean {
  return storedStates.has(state);
}

function canBeReplaced(raw: string): boolean {
  return raw === knownRaw || readStoredBuilds(raw).complete;
}

/**
 * Loads the readable builds from localStorage without changing it. Builds that
 * cannot be read are backed up by `savePersistedBuilds` before it overwrites them.
 */
export function loadPersistedBuilds(
  storage: StorageLike | null = getDefaultStorage(),
): PersistedBuildsState {
  const empty: PersistedBuildsState = { builds: [], activeBuildId: null };
  knownRaw = null;
  if (!storage) return empty;

  let raw: string | null;
  try {
    raw = storage.getItem(BUILDS_STORAGE_KEY);
  } catch {
    // Same as an empty storage. Saving fails as well while it cannot be read.
    return empty;
  }
  const { state, complete } = raw
    ? readStoredBuilds(raw)
    : { state: empty, complete: true };
  if (complete) {
    knownRaw = raw;
    markAsStored(state);
  }
  return state;
}

/**
 * Returns the builds another tab has stored since this tab last read or wrote
 * them, `"removed"` if the entry is gone and `"unreadable"` if it cannot be
 * read completely. Returns null if there is nothing new or no access.
 */
export function readBuildsFromOtherTab(
  storage: StorageLike | null = getDefaultStorage(),
): readonly BuildPlan[] | "removed" | "unreadable" | null {
  try {
    const raw = storage?.getItem(BUILDS_STORAGE_KEY) ?? null;
    if (raw === knownRaw) return null;
    if (!raw) {
      knownRaw = null;
      return "removed";
    }
    const { state, complete } = readStoredBuilds(raw);
    if (!complete) return "unreadable";
    knownRaw = raw;
    return state.builds;
  } catch {
    return null;
  }
}

/**
 * Saves the builds. If the storage holds builds that cannot be read, they are
 * backed up first. Without a backup nothing is overwritten.
 */
export function savePersistedBuilds(
  state: PersistedBuildsState,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;

  const envelope: StoredEnvelope = {
    schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
    activeBuildId: state.activeBuildId,
    builds: state.builds,
  };

  try {
    const current = storage.getItem(BUILDS_STORAGE_KEY);
    if (current && !canBeReplaced(current) && !addBackup(storage, current)) {
      return false;
    }
    const next = JSON.stringify(envelope);
    storage.setItem(BUILDS_STORAGE_KEY, next);
    knownRaw = next;
    markAsStored(state);
    return true;
  } catch {
    return false;
  }
}

/** Returns the backed up builds and those that still need a backup. */
export function getUnreadableBuilds(
  storage: StorageLike | null = getDefaultStorage(),
): UnreadableBuilds | null {
  if (!storage) return null;
  try {
    const backups = readBackups(storage);
    const current = storage.getItem(BUILDS_STORAGE_KEY);
    if (current && !backups.includes(current) && !canBeReplaced(current)) {
      return { rawTexts: [...backups, current], secured: false };
    }
    return backups.length > 0 ? { rawTexts: backups, secured: true } : null;
  } catch {
    return null;
  }
}

/**
 * Deletes exactly this data, from the backup and, if it could not be backed
 * up, from the stored state. Only for an explicit choice of the user. Readable
 * builds in that state have to be saved again afterwards.
 */
export function discardUnreadableBuilds(
  unreadable: UnreadableBuilds,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    removeBackups(storage, unreadable.rawTexts);
    const current = storage.getItem(BUILDS_STORAGE_KEY);
    if (current && unreadable.rawTexts.includes(current)) {
      storage.removeItem(BUILDS_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the last selected Support Lab skill slot ID per build from localStorage safely.
 * Corrupt JSON or invalid entries are skipped rather than crashing the app.
 */
export function loadRememberedSupportSlots(
  storage: StorageLike | null = getDefaultStorage(),
): RememberedSupportSlotsByBuildId {
  if (!storage) {
    return {};
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(SUPPORT_LAB_SLOTS_STORAGE_KEY);
  } catch {
    return {};
  }

  if (!raw) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {};
  }

  const result: Record<string, string> = {};
  for (const [buildId, slotId] of Object.entries(
    parsed as Record<string, unknown>,
  )) {
    if (
      buildId.trim().length > 0 &&
      typeof slotId === "string" &&
      slotId.trim().length > 0
    ) {
      result[buildId] = slotId;
    }
  }

  return result;
}

export function saveRememberedSupportSlots(
  slotsByBuildId: RememberedSupportSlotsByBuildId,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;

  try {
    storage.setItem(
      SUPPORT_LAB_SLOTS_STORAGE_KEY,
      JSON.stringify(slotsByBuildId),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Inserts an imported build into the existing list without clobbering an existing build ID.
 */
export function appendImportedBuild(
  existingBuilds: readonly BuildPlan[],
  importedPlan: BuildPlan,
  idFactory: () => string = generateBuildId,
): { readonly builds: readonly BuildPlan[]; readonly insertedBuild: BuildPlan } {
  const existingIds = new Set(existingBuilds.map((build) => build.id));
  const finalPlan: BuildPlan = existingIds.has(importedPlan.id)
    ? { ...importedPlan, id: idFactory() }
    : importedPlan;

  return {
    builds: [...existingBuilds, finalPlan],
    insertedBuild: finalPlan,
  };
}

/**
 * Inserts several imported builds like single ones and selects the one with
 * `activeBuildId`. If that one is not among them, an existing build with this
 * ID is selected. With null the selection stays as it is.
 */
export function importBuilds(
  state: PersistedBuildsState,
  imported: readonly BuildPlan[],
  activeBuildId: string | null,
): PersistedBuildsState {
  let { builds } = state;
  let insertedActiveId: string | null = null;
  for (const plan of imported) {
    const result = appendImportedBuild(builds, plan);
    builds = result.builds;
    if (plan.id === activeBuildId) insertedActiveId ??= result.insertedBuild.id;
  }
  const existingActiveId = builds.find(({ id }) => id === activeBuildId)?.id;
  return {
    builds,
    activeBuildId: insertedActiveId ?? existingActiveId ?? state.activeBuildId,
  };
}

export function buildExportFilename(plan: BuildPlan): string {
  const slug = plan.meta.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `poe2-build-${slug || "plan"}.json`;
}
