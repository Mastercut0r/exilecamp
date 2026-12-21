import { createEmptyBuildPlan } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import {
  BUILDS_STORAGE_KEY,
  appendImportedBuild,
  buildExportFilename,
  loadPersistedBuilds,
  savePersistedBuilds,
  type StorageLike,
} from "./build-storage";

function createMemoryStorage(): StorageLike & {
  readonly data: Map<string, string>;
} {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key: string): string | null {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
  };
}

describe("build-storage", () => {
  it("persists and reloads multiple builds along with the activeBuildId", () => {
    const storage = createMemoryStorage();
    const druid = createEmptyBuildPlan({
      id: "build-1",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold", "Melee"],
    });
    const warrior = createEmptyBuildPlan({
      id: "build-2",
      name: "Molten Slam",
      className: "Warrior",
      focusTags: ["Fire", "Slam"],
    });

    const saved = savePersistedBuilds(
      { builds: [druid, warrior], activeBuildId: "build-2" },
      storage,
    );
    expect(saved).toBe(true);

    const loaded = loadPersistedBuilds(storage);
    expect(loaded.builds).toEqual([druid, warrior]);
    expect(loaded.activeBuildId).toBe("build-2");
  });

  it("recovers safely from corrupt JSON or partially invalid build entries", () => {
    const storage = createMemoryStorage();
    storage.setItem(BUILDS_STORAGE_KEY, "{ broken json");
    expect(loadPersistedBuilds(storage)).toEqual({
      builds: [],
      activeBuildId: null,
    });

    const validBuild = createEmptyBuildPlan({
      id: "valid-1",
      name: "Valid Build",
      className: "Druid",
    });

    storage.setItem(
      BUILDS_STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 1,
        activeBuildId: "missing-id",
        builds: [
          { schemaVersion: 99, id: "invalid" },
          validBuild,
          validBuild, // duplicate ID should be skipped
        ],
      }),
    );

    const loaded = loadPersistedBuilds(storage);
    expect(loaded.builds).toEqual([validBuild]);
    expect(loaded.activeBuildId).toBe("valid-1");
  });

  it("handles storage write errors gracefully", () => {
    const failingStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };

    const ok = savePersistedBuilds(
      { builds: [], activeBuildId: null },
      failingStorage,
    );
    expect(ok).toBe(false);
  });

  it("assigns a fresh ID when importing a build whose ID already exists", () => {
    const existing = createEmptyBuildPlan({
      id: "same-id",
      name: "Original",
      className: "Druid",
    });
    const imported = createEmptyBuildPlan({
      id: "same-id",
      name: "Imported Copy",
      className: "Druid",
      focusTags: ["Cold"],
    });

    const result = appendImportedBuild(
      [existing],
      imported,
      () => "fresh-generated-id",
    );
    expect(result.builds).toHaveLength(2);
    expect(result.insertedBuild.id).toBe("fresh-generated-id");
    expect(result.builds[0]?.id).toBe("same-id");
    expect(result.builds[1]?.id).toBe("fresh-generated-id");
  });

  it("formats clean export filenames from build names", () => {
    const plan = createEmptyBuildPlan({
      id: "b1",
      name: "Frost Wolf / Shaman (v1)!",
      className: "Druid",
    });
    expect(buildExportFilename(plan)).toBe("poe2-build-frost-wolf-shaman-v1.json");
  });
});
