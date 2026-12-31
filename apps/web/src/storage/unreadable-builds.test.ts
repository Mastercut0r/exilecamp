import {
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
} from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import {
  BUILDS_STORAGE_KEY,
  discardUnreadableBuilds,
  getUnreadableBuilds,
  loadPersistedBuilds,
  savePersistedBuilds,
  type StorageLike,
} from "./build-storage";
import { BUILDS_BACKUP_STORAGE_KEY } from "./builds-backup";
import { migrateStoredBuilds } from "./stored-builds";

const good = createEmptyBuildPlan({
  id: "good",
  name: "Good",
  className: "Druid",
});
const badRole = {
  ...good,
  id: "bad",
  skillSlots: [{ id: "slot", role: "futureRole", variants: [] }],
};

function envelope(builds: readonly unknown[], schemaVersion: unknown = 1) {
  return JSON.stringify({ schemaVersion, activeBuildId: "good", builds });
}

function createStorage(raw: string) {
  const data = new Map([[BUILDS_STORAGE_KEY, raw]]);
  const full = { backup: false };
  const storage: StorageLike = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (full.backup && key === BUILDS_BACKUP_STORAGE_KEY) {
        throw new Error("QuotaExceededError");
      }
      data.set(key, value);
    },
    removeItem: (key) => void data.delete(key),
  };
  return { data, full, storage };
}

/** What the app does on start: load, then save the loaded state. */
function start(storage: StorageLike) {
  const state = loadPersistedBuilds(storage);
  const saved = savePersistedBuilds(state, storage);
  return { state, saved, unreadable: getUnreadableBuilds(storage) };
}

describe("builds that cannot be read (#346)", () => {
  it.each([
    ["one invalid build next to a valid one", envelope([good, badRole]), 1],
    ["a build the validation does not expect", envelope([good, null]), 1],
    ["a single build of a newer version", envelope([good, { ...good, id: "n", schemaVersion: 2 }]), 1],
    ["two different builds with the same id", envelope([good, { ...good, focusTags: ["Cold"] }]), 1],
    ["damaged JSON", envelope([good]).slice(0, -5), 0],
    ["a newer version", envelope([good], BUILD_PLAN_SCHEMA_VERSION + 1), 0],
    ["an unknown version", envelope([good], "next"), 0],
    ["JSON without builds", '{"schemaVersion":1}', 0],
  ])("backs up %s before saving", (_label, raw, readableCount) => {
    const { storage } = createStorage(raw);
    const { state, saved, unreadable } = start(storage);
    expect(state.builds).toHaveLength(readableCount);
    expect(saved).toBe(true);
    expect(unreadable).toEqual({ rawTexts: [raw], secured: true });
    expect(loadPersistedBuilds(storage)).toEqual(state);
  });

  it("makes no backup if all builds can be read", () => {
    const { data, storage } = createStorage(envelope([good, good]));
    expect(start(storage).unreadable).toBeNull();
    expect(data.has(BUILDS_BACKUP_STORAGE_KEY)).toBe(false);
  });

  it("keeps earlier backups on later starts", () => {
    const first = envelope([good, badRole, { ...badRole, id: "bad-2" }]);
    const { storage } = createStorage(first);
    start(storage);
    expect(start(storage).unreadable?.rawTexts).toEqual([first]);

    storage.setItem(BUILDS_STORAGE_KEY, "{");
    expect(start(storage).unreadable?.rawTexts).toEqual([first, "{"]);
    storage.setItem(BUILDS_STORAGE_KEY, first);
    expect(start(storage).unreadable?.rawTexts).toEqual([first, "{"]);
  });

  it("keeps a damaged backup when it adds another one", () => {
    const { storage } = createStorage("{");
    storage.setItem(BUILDS_BACKUP_STORAGE_KEY, '["cut off');
    expect(start(storage).unreadable?.rawTexts).toEqual(['["cut off', "{"]);
  });

  it("does not overwrite the original if the backup fails", () => {
    const raw = envelope([good, badRole]);
    const { data, full, storage } = createStorage(raw);
    full.backup = true;
    const { state, saved, unreadable } = start(storage);
    expect(state.builds).toEqual([good]);
    expect(saved).toBe(false);
    expect(unreadable).toEqual({ rawTexts: [raw], secured: false });
    expect(data.get(BUILDS_STORAGE_KEY)).toBe(raw);

    // As soon as there is room again, the next change is backed up and saved.
    full.backup = false;
    expect(savePersistedBuilds(state, storage)).toBe(true);
    expect(getUnreadableBuilds(storage)).toEqual({
      rawTexts: [raw],
      secured: true,
    });
  });

  it("does not overwrite anything if the storage cannot be read", () => {
    let written = false;
    const storage: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        written = true;
      },
      removeItem: () => {},
    };
    expect(start(storage).saved).toBe(false);
    expect(written).toBe(false);
  });

  it("deletes only the data the user has seen", () => {
    const { data, full, storage } = createStorage("{");
    const first = start(storage).unreadable!;
    storage.setItem(BUILDS_STORAGE_KEY, "[");
    expect(discardUnreadableBuilds(first, storage)).toBe(true);
    expect(data.has(BUILDS_BACKUP_STORAGE_KEY)).toBe(false);
    expect(data.get(BUILDS_STORAGE_KEY)).toBe("[");

    full.backup = true;
    const second = start(storage).unreadable!;
    expect(second.secured).toBe(false);
    expect(discardUnreadableBuilds(second, storage)).toBe(true);
    expect(start(storage)).toMatchObject({ saved: true, unreadable: null });
  });

  it("runs migrations step by step and rejects versions without one", () => {
    const migrations = {
      1: (stored: Record<string, unknown>) => ({ ...stored, one: true }),
      2: (stored: Record<string, unknown>) => ({ ...stored, two: stored.one }),
    };
    expect(
      migrateStoredBuilds({ schemaVersion: 1, builds: [] }, migrations, 3),
    ).toEqual({ schemaVersion: 3, builds: [], one: true, two: true });
    expect(migrateStoredBuilds({ schemaVersion: 4 }, migrations, 3)).toBeNull();
    expect(migrateStoredBuilds({ schemaVersion: 0 }, migrations, 3)).toBeNull();
  });
});
