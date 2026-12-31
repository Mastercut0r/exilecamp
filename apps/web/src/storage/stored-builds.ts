import {
  BUILD_PLAN_SCHEMA_VERSION,
  validateBuildPlan,
  type BuildPlan,
} from "@poe2-planner/domain";
import type { PersistedBuildsState } from "./build-storage";

type StoredRecord = Record<string, unknown>;
type Migrations = Readonly<
  Record<number, (stored: StoredRecord) => StoredRecord>
>;

/**
 * The place for migrations: the entry `n` turns a stored state of version `n`
 * (envelope and the builds in it) into version `n + 1`. Raising
 * `BUILD_PLAN_SCHEMA_VERSION` needs an entry for the previous version.
 */
const MIGRATIONS: Migrations = {};

export interface StoredBuildsReading {
  readonly state: PersistedBuildsState;
  /** False if replacing the stored text with `state` would lose builds. */
  readonly complete: boolean;
}

const UNREADABLE: StoredBuildsReading = {
  state: { builds: [], activeBuildId: null },
  complete: false,
};

/** Returns null for versions this planner does not know, e.g. newer ones. */
export function migrateStoredBuilds(
  stored: StoredRecord,
  migrations: Migrations = MIGRATIONS,
  targetVersion: number = BUILD_PLAN_SCHEMA_VERSION,
): StoredRecord | null {
  // Without a version on the envelope, the version of each build decides.
  if (stored.schemaVersion === undefined) return stored;

  let current = stored;
  while (current.schemaVersion !== targetVersion) {
    const version = current.schemaVersion;
    const step = typeof version === "number" ? migrations[version] : undefined;
    if (typeof version !== "number" || !step) return null;
    current = { ...step(current), schemaVersion: version + 1 };
  }
  return current;
}

function readBuild(entry: unknown): BuildPlan | null {
  try {
    const result = validateBuildPlan(entry);
    return result.ok ? result.buildPlan : null;
  } catch {
    // Data the validation does not expect counts as unreadable, too.
    return null;
  }
}

/** Reads the stored text. Never throws and never changes the storage. */
export function readStoredBuilds(raw: string): StoredBuildsReading {
  let stored: StoredRecord | null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return UNREADABLE;
    stored = migrateStoredBuilds(parsed as StoredRecord);
  } catch {
    return UNREADABLE;
  }
  if (!stored || !Array.isArray(stored.builds)) return UNREADABLE;

  const buildsById = new Map<string, BuildPlan>();
  let complete = true;
  for (const entry of stored.builds as readonly unknown[]) {
    const build = readBuild(entry);
    if (!build) {
      complete = false;
      continue;
    }
    const sameId = buildsById.get(build.id);
    if (!sameId) {
      buildsById.set(build.id, build);
    } else if (JSON.stringify(sameId) !== JSON.stringify(build)) {
      complete = false;
    }
  }

  const builds = [...buildsById.values()];
  const { activeBuildId } = stored;
  return {
    state: {
      builds,
      activeBuildId:
        typeof activeBuildId === "string" && buildsById.has(activeBuildId)
          ? activeBuildId
          : (builds[0]?.id ?? null),
    },
    complete,
  };
}
