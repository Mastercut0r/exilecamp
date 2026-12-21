import { describe, expect, it } from "vitest";
import {
  BUILD_PLAN_SCHEMA_VERSION,
  FOCUS_TAG_CATALOG,
  FOCUS_TAG_CATEGORIES,
  MAX_SUPPORT_VARIANTS,
  SKILL_ROLES,
  addSkillSlot,
  assignSkillToSlot,
  clearSkillSlot,
  createEmptyBuildPlan,
  createSlotVariant,
  deleteSlotVariant,
  duplicateSlotVariant,
  ensureDefaultRoleSlots,
  getActiveSupportVariant,
  getFocusTagDefinition,
  getFocusTagLabel,
  getFocusTagsByCategory,
  getSkillRoleLabel,
  getSkillRoleMeta,
  parseBuildPlanJson,
  removeSkillSlot,
  renameSlotVariant,
  serializeBuildPlanJson,
  setSlotActiveSupports,
  setSlotActiveVariant,
  setSlotVariantSupports,
  toggleFocusTag,
  updateBuildPlanMeta,
  updateSkillSlotRole,
  validateBuildPlan,
} from "./index.js";

describe("toggleFocusTag & updateBuildPlanMeta", () => {
  it("adds and removes focus tags immutably", () => {
    const initial = createEmptyBuildPlan({
      id: "b1",
      name: "Frost Wolf",
      className: "Druid",
    });

    const withShapeshift = toggleFocusTag(initial, "Shapeshift");
    const withCold = toggleFocusTag(withShapeshift, "Cold");
    expect(withCold.focusTags).toEqual(["Shapeshift", "Cold"]);
    expect(initial.focusTags).toEqual([]);

    const withoutShapeshift = toggleFocusTag(withCold, "Shapeshift");
    expect(withoutShapeshift.focusTags).toEqual(["Cold"]);

    // Blank tags are ignored
    expect(toggleFocusTag(withoutShapeshift, "   ")).toBe(withoutShapeshift);
  });

  it("updates metadata and supports clearing optional ascendancy", () => {
    const initial = createEmptyBuildPlan({
      id: "b1",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
    });

    const renamed = updateBuildPlanMeta(initial, {
      name: "  Cold Bear  ",
      ascendancyName: "Oracle",
    });
    expect(renamed.meta.name).toBe("Cold Bear");
    expect(renamed.meta.ascendancyName).toBe("Oracle");

    const cleared = updateBuildPlanMeta(renamed, {
      className: "Warrior",
      ascendancyName: null,
    });
    expect(cleared.meta.className).toBe("Warrior");
    expect(cleared.meta.ascendancyName).toBeUndefined();
  });
});

describe("serializeBuildPlanJson & parseBuildPlanJson", () => {
  it("round-trips a valid BuildPlan with schemaVersion 1 and skill slots", () => {
    const plan = createEmptyBuildPlan({
      id: "build-druid-1",
      name: "Cold Wolf Druid",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold", "Melee", "CustomImportedTag"],
      skillSlots: [
        {
          id: "slot-1",
          role: "payoff",
          skillId: "LunarAssault",
          activeVariantId: "v1",
          variants: [
            {
              id: "v1",
              name: "Boss",
              supportIds: ["SupportColdPenetration"],
            },
          ],
        },
      ],
    });

    const json = serializeBuildPlanJson(plan);
    const result = parseBuildPlanJson(json);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.buildPlan).toEqual(plan);
    expect(result.buildPlan.schemaVersion).toBe(BUILD_PLAN_SCHEMA_VERSION);
  });

  it("rejects empty input and invalid JSON syntax with clear issues", () => {
    const empty = parseBuildPlanJson("   ");
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.issues[0]?.code).toBe("INVALID_JSON");
      expect(empty.issues[0]?.message.en).toBeTruthy();
      expect(empty.issues[0]?.message.de).toBeTruthy();
    }

    const malformed = parseBuildPlanJson("{ not valid json");
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.issues[0]?.code).toBe("INVALID_JSON");
    }
  });

  it("rejects non-object JSON payloads", () => {
    const arrayResult = validateBuildPlan([1, 2, 3]);
    expect(arrayResult.ok).toBe(false);
    if (!arrayResult.ok) {
      expect(arrayResult.issues[0]?.code).toBe("NOT_AN_OBJECT");
    }
  });

  it("rejects missing or unsupported schemaVersion", () => {
    const futurePlan = {
      schemaVersion: 99,
      id: "b1",
      meta: { name: "Test", className: "Druid", importedNodeIds: [] },
      focusTags: [],
      skillSlots: [],
    };
    const result = validateBuildPlan(futurePlan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toContain(
        "UNSUPPORTED_SCHEMA_VERSION",
      );
    }
  });

  it("collects detailed errors for missing required fields and malformed slots", () => {
    const invalid = {
      schemaVersion: 1,
      id: "",
      meta: {
        name: "   ",
        className: "",
        level: 999,
        importedNodeIds: ["not-a-number"],
      },
      focusTags: [123],
      skillSlots: [
        {
          id: "slot-1",
          role: "not-a-role",
          variants: [],
        },
      ],
    };

    const result = validateBuildPlan(invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const codes = new Set(result.issues.map((issue) => issue.code));
      expect(codes.has("INVALID_ID")).toBe(true);
      expect(codes.has("INVALID_NAME")).toBe(true);
      expect(codes.has("INVALID_CLASS_NAME")).toBe(true);
      expect(codes.has("INVALID_LEVEL")).toBe(true);
      expect(codes.has("INVALID_IMPORTED_NODE_IDS")).toBe(true);
      expect(codes.has("INVALID_FOCUS_TAGS")).toBe(true);
      expect(codes.has("INVALID_SKILL_SLOTS")).toBe(true);
    }
  });

  it("deduplicates and trims focusTags during validation", () => {
    const valid = {
      schemaVersion: 1,
      id: "b1",
      meta: {
        name: "  My Build ",
        className: "Druid",
        ascendancyName: "  ",
        importedNodeIds: [61525],
      },
      focusTags: ["Cold", " Cold ", "Melee"],
      skillSlots: [],
    };

    const result = validateBuildPlan(valid);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.buildPlan.meta.name).toBe("My Build");
    expect(result.buildPlan.meta.ascendancyName).toBeUndefined();
    expect(result.buildPlan.focusTags).toEqual(["Cold", "Melee"]);
  });
});

describe("FOCUS_TAG_CATALOG", () => {
  it("has unique tag IDs across all categories with localized labels", () => {
    const ids = FOCUS_TAG_CATALOG.map((tag) => tag.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const category of FOCUS_TAG_CATEGORIES) {
      expect(getFocusTagsByCategory(category).length).toBeGreaterThan(0);
    }

    expect(getFocusTagDefinition("Shapeshift")?.category).toBe("archetype");
    expect(getFocusTagLabel("Shapeshift", "en")).toBe("Shapeshift");
    expect(getFocusTagLabel("Shapeshift", "de")).toBe("Gestaltwandeln");
    // Falls back gracefully for custom/unknown tags
    expect(getFocusTagLabel("CustomLegacyTag", "de")).toBe("CustomLegacyTag");
  });
});

describe("Macro skill slot operations & role metadata", () => {
  it("provides localized metadata for all 5 standard roles", () => {
    expect(SKILL_ROLES).toEqual([
      "clear",
      "setup",
      "payoff",
      "utility",
      "spirit",
    ]);
    for (const role of SKILL_ROLES) {
      const meta = getSkillRoleMeta(role);
      expect(meta.label.en).toBeTruthy();
      expect(meta.description.en).toBeTruthy();
      expect(meta.description.de).toBeTruthy();
    }
    expect(getSkillRoleLabel("clear", "de")).toBe("Clear / Allrounder");
    expect(getSkillRoleLabel("payoff", "en")).toBe("Boss / Payoff");
  });

  it("creates standard role slots idempotently via ensureDefaultRoleSlots", () => {
    const empty = createEmptyBuildPlan({
      id: "b1",
      name: "Frost Wolf",
      className: "Druid",
    });

    const withDefaults = ensureDefaultRoleSlots(empty, (role) => `slot-${role}`);
    expect(withDefaults.skillSlots).toHaveLength(5);
    expect(withDefaults.skillSlots.map((slot) => slot.role)).toEqual([
      "clear",
      "setup",
      "payoff",
      "utility",
      "spirit",
    ]);

    // Running again does not duplicate already present roles
    const secondPass = ensureDefaultRoleSlots(
      withDefaults,
      (role) => `slot-dup-${role}`,
    );
    expect(secondPass).toBe(withDefaults);
  });

  it("adds, assigns, re-roles, clears, and removes skill slots immutably", () => {
    const initial = createEmptyBuildPlan({
      id: "b1",
      name: "Frost Wolf",
      className: "Druid",
    });

    const withSlot = addSkillSlot(initial, {
      id: "s1",
      role: "setup",
    });
    expect(withSlot.skillSlots).toHaveLength(1);
    expect(withSlot.skillSlots[0]?.skillId).toBeUndefined();

    // Duplicate ID is ignored
    expect(addSkillSlot(withSlot, { id: "s1", role: "clear" })).toBe(withSlot);

    // Assign a skill
    const assigned = assignSkillToSlot(withSlot, "s1", "LunarAssault");
    expect(assigned.skillSlots[0]?.skillId).toBe("LunarAssault");

    // Simulate configured support variant on that slot
    const withVariants = {
      ...assigned,
      skillSlots: assigned.skillSlots.map((slot) => ({
        ...slot,
        activeVariantId: "v1",
        variants: [{ id: "v1", name: "Main", supportIds: ["SupA"] }],
      })),
    };

    // Changing role preserves assigned skill & variants
    const rerolled = updateSkillSlotRole(withVariants, "s1", "payoff");
    expect(rerolled.skillSlots[0]?.role).toBe("payoff");
    expect(rerolled.skillSlots[0]?.variants).toHaveLength(1);

    // Assigning a different skill clears stale variants
    const swapped = assignSkillToSlot(rerolled, "s1", "Maul");
    expect(swapped.skillSlots[0]?.skillId).toBe("Maul");
    expect(swapped.skillSlots[0]?.variants).toEqual([]);
    expect(swapped.skillSlots[0]?.activeVariantId).toBeUndefined();

    // Clearing slot keeps the slot in place without skill/variants
    const cleared = clearSkillSlot(swapped, "s1");
    expect(cleared.skillSlots).toHaveLength(1);
    expect(cleared.skillSlots[0]?.skillId).toBeUndefined();

    // Removing slot deletes it completely
    const removed = removeSkillSlot(cleared, "s1");
    expect(removed.skillSlots).toHaveLength(0);
  });
});

describe("Support variant management (max 3 variants per slot)", () => {
  it("creates, duplicates, renames, edits independently, activates, and deletes variants up to MAX_SUPPORT_VARIANTS", () => {
    const initial = createEmptyBuildPlan({
      id: "b-variants",
      name: "Frost Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-clear",
          role: "clear",
          skillId: "LunarAssault",
          variants: [],
        },
      ],
    });

    // Creating first variant automatically makes it active
    const withFirst = createSlotVariant(initial, "slot-clear", {
      id: "v-clear",
      name: "Smooth Clear",
      supportIds: ["SupA", "SupB", "SupA"],
    });
    expect(withFirst.skillSlots[0]?.variants).toEqual([
      { id: "v-clear", name: "Smooth Clear", supportIds: ["SupA", "SupB"] },
    ]);
    expect(withFirst.skillSlots[0]?.activeVariantId).toBe("v-clear");

    // Duplicating keeps activeVariantId on the original variant
    const withDup = duplicateSlotVariant(withFirst, "slot-clear", "v-clear", {
      id: "v-boss",
      name: "Boss Burst",
    });
    expect(withDup.skillSlots[0]?.variants).toHaveLength(2);
    expect(withDup.skillSlots[0]?.activeVariantId).toBe("v-clear");
    expect(withDup.skillSlots[0]?.variants[1]).toEqual({
      id: "v-boss",
      name: "Boss Burst",
      supportIds: ["SupA", "SupB"],
    });

    // Editing the non-active duplicate does NOT change the active macro variant
    const editedBoss = setSlotVariantSupports(withDup, "slot-clear", "v-boss", [
      "SupC",
      "SupD",
    ]);
    expect(editedBoss.skillSlots[0]?.activeVariantId).toBe("v-clear");
    expect(getActiveSupportVariant(editedBoss.skillSlots[0]!)?.supportIds).toEqual(
      ["SupA", "SupB"],
    );
    expect(editedBoss.skillSlots[0]?.variants[1]?.supportIds).toEqual([
      "SupC",
      "SupD",
    ]);

    // Adding a 3rd variant succeeds, adding a 4th is blocked by MAX_SUPPORT_VARIANTS (3)
    const withThird = createSlotVariant(editedBoss, "slot-clear", {
      id: "v-safe",
      name: "Safe Utility",
      supportIds: ["SupE"],
    });
    expect(withThird.skillSlots[0]?.variants).toHaveLength(MAX_SUPPORT_VARIANTS);

    const blockedFourth = createSlotVariant(withThird, "slot-clear", {
      name: "Fourth Should Not Be Added",
    });
    expect(blockedFourth).toBe(withThird);

    const blockedDup = duplicateSlotVariant(withThird, "slot-clear", "v-clear");
    expect(blockedDup).toBe(withThird);

    // Renaming a variant works and ignores blank names
    const renamed = renameSlotVariant(
      withThird,
      "slot-clear",
      "v-safe",
      "  Freeze Utility  ",
    );
    expect(renamed.skillSlots[0]?.variants[2]?.name).toBe("Freeze Utility");
    expect(renameSlotVariant(renamed, "slot-clear", "v-safe", "   ")).toBe(
      renamed,
    );

    // Activating "Boss Burst" switches activeVariantId immediately
    const activatedBoss = setSlotActiveVariant(renamed, "slot-clear", "v-boss");
    expect(activatedBoss.skillSlots[0]?.activeVariantId).toBe("v-boss");
    expect(
      getActiveSupportVariant(activatedBoss.skillSlots[0]!)?.name,
    ).toBe("Boss Burst");

    // Deleting the active variant falls back cleanly to the first remaining variant
    const deletedActive = deleteSlotVariant(
      activatedBoss,
      "slot-clear",
      "v-boss",
    );
    expect(deletedActive.skillSlots[0]?.variants).toHaveLength(2);
    expect(deletedActive.skillSlots[0]?.activeVariantId).toBe("v-clear");

    // setSlotActiveSupports remains backwards-compatible and updates active variant
    const updatedActive = setSlotActiveSupports(deletedActive, "slot-clear", [
      "SupX",
    ]);
    expect(
      getActiveSupportVariant(updatedActive.skillSlots[0]!)?.supportIds,
    ).toEqual(["SupX"]);
  });
});
