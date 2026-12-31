import {
  SKILL_ROLES,
  addSkillSlot,
  assignSkillToSlot,
  createEmptyBuildPlan,
  parseBuildPlanJson,
  removeSkillSlot,
  serializeBuildPlanJson,
  updateSkillSlotRole,
  updateSkillSlotSocketLimit,
  updateBuildProfile,
} from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import {
  BUILDS_STORAGE_KEY,
  SUPPORT_LAB_SLOTS_STORAGE_KEY,
  appendImportedBuild,
  buildExportFilename,
  generateSlotId,
  loadPersistedBuilds,
  loadRememberedSupportSlots,
  savePersistedBuilds,
  saveRememberedSupportSlots,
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
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

describe("build-storage", () => {
  it("round-trips explicit priorities and keeps legacy imports independent (#83)", () => {
    const storage = createMemoryStorage();
    let legacy = createEmptyBuildPlan({
      id: "legacy",
      name: "Wolf",
      className: "Druid",
      focusTags: ["Shapeshift", "Wolf", "Physical", "Cold", "Custom83"],
    });
    for (const role of SKILL_ROLES) {
      legacy = addSkillSlot(legacy, { id: `slot-${role}`, role });
    }
    const parsed = parseBuildPlanJson(serializeBuildPlanJson(legacy));
    if (!parsed.ok) throw new Error("Expected a valid v1 build");
    expect(parsed.buildPlan.profilePriorities).toBeUndefined();
    const original = updateBuildProfile(parsed.buildPlan, {
      priorities: { primaryIdentity: "Wolf", primaryDamage: "Cold" },
    });
    const copy = updateBuildProfile(
      { ...original, id: "copy" },
      {
        clearSections: ["damage"],
      },
    );
    savePersistedBuilds(
      { builds: [original, copy], activeBuildId: copy.id },
      storage,
    );
    const loaded = loadPersistedBuilds(storage);
    expect(loaded.activeBuildId).toBe(copy.id);
    expect(loaded.builds[0]).toEqual(original);
    expect(loaded.builds[1]?.profilePriorities).toEqual({
      primaryIdentity: "Wolf",
    });
    expect(loaded.builds[1]?.focusTags).toEqual([
      "Shapeshift",
      "Wolf",
      "Custom83",
    ]);
    expect(loaded.builds[1]?.skillSlots).toEqual(legacy.skillSlots);
    expect(
      parseBuildPlanJson(serializeBuildPlanJson(loaded.builds[0]!)),
    ).toMatchObject({
      ok: true,
      buildPlan: {
        profilePriorities: { primaryIdentity: "Wolf", primaryDamage: "Cold" },
      },
    });
  });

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
      removeItem: () => {},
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
    expect(buildExportFilename(plan)).toBe(
      "poe2-build-frost-wolf-shaman-v1.json",
    );
  });

  it("persists and round-trips macro skill slots through localStorage and JSON export/import", () => {
    const storage = createMemoryStorage();
    let plan = createEmptyBuildPlan({
      id: "build-wolf-1",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
    });

    for (const role of SKILL_ROLES) {
      plan = addSkillSlot(plan, { id: generateSlotId(role), role });
    }
    expect(plan.skillSlots).toHaveLength(5);

    const clearSlot = plan.skillSlots.find((slot) => slot.role === "clear");
    const utilitySlot = plan.skillSlots.find((slot) => slot.role === "utility");
    expect(clearSlot).toBeDefined();
    expect(utilitySlot).toBeDefined();
    if (!clearSlot || !utilitySlot) return;

    plan = assignSkillToSlot(plan, clearSlot.id, "LunarAssault");
    plan = updateSkillSlotRole(plan, clearSlot.id, "payoff");
    plan = updateSkillSlotSocketLimit(plan, clearSlot.id, 3);
    plan = removeSkillSlot(plan, utilitySlot.id);

    expect(
      savePersistedBuilds({ builds: [plan], activeBuildId: plan.id }, storage),
    ).toBe(true);

    const reloaded = loadPersistedBuilds(storage);
    expect(reloaded.builds).toHaveLength(1);
    expect(reloaded.builds[0]?.skillSlots).toHaveLength(4);
    expect(
      reloaded.builds[0]?.skillSlots.find((slot) => slot.id === clearSlot.id),
    ).toEqual({
      id: clearSlot.id,
      role: "payoff",
      skillId: "LunarAssault",
      socketLimit: 3,
      variants: [],
    });

    const exportedJson = serializeBuildPlanJson(reloaded.builds[0]!);
    const reimported = parseBuildPlanJson(exportedJson);
    expect(reimported.ok).toBe(true);
    if (reimported.ok) {
      expect(reimported.buildPlan).toEqual(reloaded.builds[0]);
    }
  });

  it("persists and reloads remembered Support Lab skill slots per build and recovers from corrupt storage", () => {
    const storage = createMemoryStorage();
    expect(loadRememberedSupportSlots(storage)).toEqual({});

    const saved = saveRememberedSupportSlots(
      { "build-1": "slot-2", "build-2": "slot-5" },
      storage,
    );
    expect(saved).toBe(true);
    expect(loadRememberedSupportSlots(storage)).toEqual({
      "build-1": "slot-2",
      "build-2": "slot-5",
    });

    // Corrupt JSON
    storage.setItem(SUPPORT_LAB_SLOTS_STORAGE_KEY, "{ not valid json");
    expect(loadRememberedSupportSlots(storage)).toEqual({});

    // Non-object JSON or invalid values are ignored cleanly
    storage.setItem(SUPPORT_LAB_SLOTS_STORAGE_KEY, JSON.stringify(["slot-1"]));
    expect(loadRememberedSupportSlots(storage)).toEqual({});

    storage.setItem(
      SUPPORT_LAB_SLOTS_STORAGE_KEY,
      JSON.stringify({
        "build-1": "slot-valid",
        "build-2": 42,
        "build-3": "",
        "": "slot-empty-key",
      }),
    );
    expect(loadRememberedSupportSlots(storage)).toEqual({
      "build-1": "slot-valid",
    });
  });
});
