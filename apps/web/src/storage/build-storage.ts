import {
  BUILD_PLAN_SCHEMA_VERSION,
  validateBuildPlan,
  type BuildPlan,
} from "@poe2-planner/domain";

export const BUILDS_STORAGE_KEY = "poe2-planner:builds:v1";
export const SUPPORT_LAB_SLOTS_STORAGE_KEY =
  "poe2-planner:support-lab-slots:v1";

export type RememberedSupportSlotsByBuildId = Readonly<Record<string, string>>;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PersistedBuildsState {
  readonly builds: readonly BuildPlan[];
  readonly activeBuildId: string | null;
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
 * Loads builds from localStorage safely.
 * Corrupt JSON or invalid individual build entries are skipped rather than crashing the app.
 */
export function loadPersistedBuilds(
  storage: StorageLike | null = getDefaultStorage(),
): PersistedBuildsState {
  if (!storage) {
    return { builds: [], activeBuildId: null };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(BUILDS_STORAGE_KEY);
  } catch {
    return { builds: [], activeBuildId: null };
  }

  if (!raw) {
    return { builds: [], activeBuildId: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { builds: [], activeBuildId: null };
  }

  if (typeof parsed !== "object" || parsed === null) {
    return { builds: [], activeBuildId: null };
  }

  const record = parsed as Record<string, unknown>;
  const rawBuilds = Array.isArray(record.builds) ? record.builds : [];
  const validBuilds: BuildPlan[] = [];
  const seenIds = new Set<string>();

  for (const entry of rawBuilds) {
    const result = validateBuildPlan(entry);
    if (!result.ok) continue;
    if (seenIds.has(result.buildPlan.id)) continue;
    seenIds.add(result.buildPlan.id);
    validBuilds.push(result.buildPlan);
  }

  const rawActiveId =
    typeof record.activeBuildId === "string" ? record.activeBuildId : null;
  const activeBuildId =
    rawActiveId !== null && seenIds.has(rawActiveId)
      ? rawActiveId
      : (validBuilds[0]?.id ?? null);

  return {
    builds: validBuilds,
    activeBuildId,
  };
}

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
    storage.setItem(BUILDS_STORAGE_KEY, JSON.stringify(envelope));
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

export function buildExportFilename(plan: BuildPlan): string {
  const slug = plan.meta.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `poe2-build-${slug || "plan"}.json`;
}
