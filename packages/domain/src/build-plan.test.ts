import { describe, expect, it } from "vitest";
import {
  BUILD_PLAN_SCHEMA_VERSION,
  FOCUS_TAG_CATALOG,
  FOCUS_TAG_CATEGORIES,
  MAX_SUPPORT_VARIANTS,
  SKILL_ROLES,
  addSkillSlot,
  assignSkillToSlot,
  createEmptyBuildPlan,
  createSlotVariant,
  deleteSlotVariant,
  duplicateSlotVariant,
  getActiveSupportVariant,
  getFocusTagDefinition,
  getFocusTagLabel,
  getFocusTagsByCategory,
  getResolvedBuildProfilePriorities,
  getSkillRoleLabel,
  parseBuildPlanJson,
  removeSkillSlot,
  renameSlotVariant,
  resolveSlotSocketLimit,
  serializeBuildPlanJson,
  setSlotActiveVariant,
  setSlotVariantSupports,
  updateBuildPlanMeta,
  updateBuildProfile,
  updateSkillSlotRole,
  updateSkillSlotSocketLimit,
  validateBuildPlan,
} from "./index.js";

describe("updateBuildProfile & updateBuildPlanMeta", () => {
  it("adds and removes focus tags immutably via toggleTags", () => {
    const initial = createEmptyBuildPlan({
      id: "b1",
      name: "Frost Wolf",
      className: "Druid",
    });

    const withShapeshift = updateBuildProfile(initial, {
      toggleTags: ["Shapeshift"],
    });
    const withCold = updateBuildProfile(withShapeshift, {
      toggleTags: ["Cold"],
    });
    expect(withCold.focusTags).toEqual(["Shapeshift", "Cold"]);
    expect(initial.focusTags).toEqual([]);

    const withoutShapeshift = updateBuildProfile(withCold, {
      toggleTags: ["Shapeshift"],
    });
    expect(withoutShapeshift.focusTags).toEqual(["Cold"]);

    // Blank tags are ignored
    expect(
      updateBuildProfile(withoutShapeshift, { toggleTags: ["   "] }),
    ).toBe(withoutShapeshift);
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

  it("round-trips Schema v1 BuildPlans with explicit profilePriorities and unknown custom tags", () => {
    const plan = createEmptyBuildPlan({
      id: "build-priorities-1",
      name: "Cold Wolf",
      className: "Druid",
      focusTags: ["Cold", "Physical", "Shapeshift", "Wolf", "CustomImportedTag"],
      profilePriorities: {
        primaryIdentity: "Wolf",
        primaryDamage: "Cold",
      },
    });

    const json = serializeBuildPlanJson(plan);
    const parsed = parseBuildPlanJson(json);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.buildPlan).toEqual(plan);
    expect(parsed.buildPlan.focusTags).toEqual([
      "Cold",
      "Physical",
      "Shapeshift",
      "Wolf",
      "CustomImportedTag",
    ]);
    expect(parsed.buildPlan.profilePriorities).toEqual({
      primaryIdentity: "Wolf",
      primaryDamage: "Cold",
    });
  });

  it("accepts legacy Schema v1 plans without profilePriorities and derives defaults deterministically", () => {
    const legacyJson = JSON.stringify({
      schemaVersion: 1,
      id: "legacy-v1",
      meta: { name: "Old Cold Wolf", className: "Druid", importedNodeIds: [] },
      focusTags: ["Shapeshift", "Wolf", "Cold", "Physical"],
      skillSlots: [],
    });

    const parsed = parseBuildPlanJson(legacyJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.buildPlan.profilePriorities).toBeUndefined();
    expect(parsed.buildPlan.focusTags).toEqual([
      "Shapeshift",
      "Wolf",
      "Cold",
      "Physical",
    ]);

    const resolved = getResolvedBuildProfilePriorities(parsed.buildPlan);
    expect(resolved.primaryIdentity.value).toBe("Wolf");
    expect(resolved.primaryIdentity.source).toBe("derived");
    expect(resolved.primaryIdentity.explicit).toBeUndefined();
    expect(resolved.primaryDamage.value).toBe("Physical");
    expect(resolved.primaryDamage.source).toBe("derived");
  });

  it("cleans stale, unselected, or wrong-group priorities on import while rejecting structurally malformed priorities", () => {
    const stalePayload = {
      schemaVersion: 1,
      id: "stale-priorities",
      meta: { name: "Imported", className: "Druid", importedNodeIds: [] },
      focusTags: ["Wolf", "Cold", "Freeze", "CustomTag"],
      profilePriorities: {
        primaryIdentity: "Bear", // unselected
        primaryDamage: "Freeze", // wrong group
      },
      skillSlots: [],
    };
    const cleaned = validateBuildPlan(stalePayload);
    expect(cleaned.ok).toBe(true);
    if (cleaned.ok) {
      expect(cleaned.buildPlan.profilePriorities).toBeUndefined();
      expect(cleaned.buildPlan.focusTags).toEqual([
        "Wolf",
        "Cold",
        "Freeze",
        "CustomTag",
      ]);
    }

    const partiallyValidPayload = {
      schemaVersion: 1,
      id: "partial-priorities",
      meta: { name: "Imported", className: "Druid", importedNodeIds: [] },
      focusTags: ["Wolf", "Cold", "Ranged"],
      profilePriorities: {
        primaryIdentity: "  Ranged ",
        primaryDamage: "Fire", // unselected -> stripped
      },
      skillSlots: [],
    };
    const partiallyCleaned = validateBuildPlan(partiallyValidPayload);
    expect(partiallyCleaned.ok).toBe(true);
    if (partiallyCleaned.ok) {
      expect(partiallyCleaned.buildPlan.profilePriorities).toEqual({
        primaryIdentity: "Ranged",
      });
    }

    const structurallyInvalid = validateBuildPlan({
      schemaVersion: 1,
      id: "bad-priorities",
      meta: { name: "Bad", className: "Druid", importedNodeIds: [] },
      focusTags: ["Wolf", "Cold"],
      profilePriorities: { primaryIdentity: 42 },
      skillSlots: [],
    });
    expect(structurallyInvalid.ok).toBe(false);
    if (!structurallyInvalid.ok) {
      expect(structurallyInvalid.issues.map((i) => i.code)).toContain(
        "INVALID_PROFILE_PRIORITIES",
      );
    }

    const nonObjectPriorities = validateBuildPlan({
      schemaVersion: 1,
      id: "bad-priorities-2",
      meta: { name: "Bad", className: "Druid", importedNodeIds: [] },
      focusTags: ["Wolf", "Cold"],
      profilePriorities: ["Wolf"],
      skillSlots: [],
    });
    expect(nonObjectPriorities.ok).toBe(false);
    if (!nonObjectPriorities.ok) {
      expect(nonObjectPriorities.issues.map((i) => i.code)).toContain(
        "INVALID_PROFILE_PRIORITIES",
      );
    }
  });
});

describe("updateBuildProfile (atomic profile & priority updates)", () => {
  it("applies tag and priority updates atomically without mutating meta, skillSlots, or focusTags order", () => {
    const initial = createEmptyBuildPlan({
      id: "atomic-1",
      name: "Frost Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Cold", "Shapeshift", "Wolf", "CustomImportedTag"],
      skillSlots: [
        {
          id: "slot-1",
          role: "payoff",
          skillId: "LunarAssault",
          variants: [{ id: "v1", name: "Main", supportIds: ["SupA"] }],
        },
      ],
    });

    const updated = updateBuildProfile(initial, {
      addTags: ["Physical", "Melee"],
      priorities: {
        primaryIdentity: "Melee",
        primaryDamage: "Cold",
      },
    });

    // Original plan is untouched
    expect(initial.focusTags).toEqual([
      "Cold",
      "Shapeshift",
      "Wolf",
      "CustomImportedTag",
    ]);
    expect(initial.profilePriorities).toBeUndefined();

    // Unrelated sections keep exact references (no mutation)
    expect(updated.meta).toBe(initial.meta);
    expect(updated.skillSlots).toBe(initial.skillSlots);

    // focusTags order is preserved and custom tag stays intact
    expect(updated.focusTags).toEqual([
      "Cold",
      "Shapeshift",
      "Wolf",
      "CustomImportedTag",
      "Physical",
      "Melee",
    ]);
    expect(updated.profilePriorities).toEqual({
      primaryIdentity: "Melee",
      primaryDamage: "Cold",
    });

    // No-op returns exact same reference
    expect(
      updateBuildProfile(updated, {
        priorities: { primaryIdentity: "Melee" },
      }),
    ).toBe(updated);
  });

  it("cleans only affected priorities on tag removal, toggleTags, section reset, and full clear", () => {
    const initial = createEmptyBuildPlan({
      id: "atomic-cleanup",
      name: "Frost Wolf",
      className: "Druid",
      focusTags: [
        "Shapeshift",
        "Wolf",
        "Melee",
        "Cold",
        "Physical",
        "Freeze",
        "Armour",
        "CustomImportedTag",
      ],
      profilePriorities: {
        primaryIdentity: "Wolf",
        primaryDamage: "Cold",
      },
    });

    // Removing Cold via toggleTags cleans only primaryDamage, keeping primaryIdentity
    const toggledColdOff = updateBuildProfile(initial, {
      toggleTags: ["Cold"],
    });
    expect(toggledColdOff.focusTags).not.toContain("Cold");
    expect(toggledColdOff.profilePriorities).toEqual({
      primaryIdentity: "Wolf",
    });

    // Resetting the damage section removes only damage tags, clears primaryDamage, preserves custom tag & primaryIdentity
    const resetDamage = updateBuildProfile(initial, {
      clearSections: ["damage"],
    });
    expect(resetDamage.focusTags).toEqual([
      "Shapeshift",
      "Wolf",
      "Melee",
      "Freeze",
      "Armour",
      "CustomImportedTag",
    ]);
    expect(resetDamage.profilePriorities).toEqual({
      primaryIdentity: "Wolf",
    });

    // Resetting the identity section removes archetypes + Melee/Ranged/Spell and clears primaryIdentity only
    const resetIdentity = updateBuildProfile(initial, {
      clearSections: ["identity"],
    });
    expect(resetIdentity.focusTags).toEqual([
      "Cold",
      "Physical",
      "Freeze",
      "Armour",
      "CustomImportedTag",
    ]);
    expect(resetIdentity.profilePriorities).toEqual({
      primaryDamage: "Cold",
    });

    // Clearing explicit priority back to derived with `null` preserves selected tags
    const clearedExplicitDamage = updateBuildProfile(initial, {
      priorities: { primaryDamage: null },
    });
    expect(clearedExplicitDamage.focusTags).toEqual(initial.focusTags);
    expect(clearedExplicitDamage.profilePriorities).toEqual({
      primaryIdentity: "Wolf",
    });

    // Rejects invalid/unselected priorities cleanly without storing them
    const invalidPriorityUpdate = updateBuildProfile(initial, {
      priorities: {
        primaryIdentity: "Freeze",
        primaryDamage: "Fire",
      },
    });
    expect(invalidPriorityUpdate.profilePriorities).toBeUndefined();

    // Full clear removes all tags including custom tags and omits profilePriorities
    const clearedAll = updateBuildProfile(initial, { clearAllTags: true });
    expect(clearedAll.focusTags).toEqual([]);
    expect(clearedAll.profilePriorities).toBeUndefined();
    expect(clearedAll.meta).toBe(initial.meta);
    expect(clearedAll.skillSlots).toBe(initial.skillSlots);
  });

  it("supports atomic tag swap + priority retargeting in a single call (coach proposal contract)", () => {
    const initial = createEmptyBuildPlan({
      id: "coach-swap",
      name: "Fire Ranged Wolf",
      className: "Druid",
      focusTags: ["Wolf", "Shapeshift", "Ranged", "Fire", "Shock", "CustomTag"],
      profilePriorities: {
        primaryIdentity: "Ranged",
        primaryDamage: "Fire",
      },
    });

    const swapped = updateBuildProfile(initial, {
      removeTags: ["Ranged", "Fire"],
      addTags: ["Melee", "Cold"],
      priorities: {
        primaryIdentity: "Wolf",
        primaryDamage: "Cold",
      },
    });

    expect(swapped.focusTags).toEqual([
      "Wolf",
      "Shapeshift",
      "Shock",
      "CustomTag",
      "Melee",
      "Cold",
    ]);
    expect(swapped.profilePriorities).toEqual({
      primaryIdentity: "Wolf",
      primaryDamage: "Cold",
    });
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

describe("Macro skill slot operations & role labels", () => {
  it("provides localized labels for all 5 standard roles", () => {
    expect(SKILL_ROLES).toEqual([
      "clear",
      "setup",
      "payoff",
      "utility",
      "spirit",
    ]);
    for (const role of SKILL_ROLES) {
      expect(getSkillRoleLabel(role, "en")).toBeTruthy();
      expect(getSkillRoleLabel(role, "de")).toBeTruthy();
    }
    expect(getSkillRoleLabel("clear", "de")).toBe("Clear / Allrounder");
    expect(getSkillRoleLabel("payoff", "en")).toBe("Boss / Payoff");
  });

  it("adds, assigns, re-roles, and removes skill slots immutably", () => {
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

    // Removing slot deletes it completely
    const removed = removeSkillSlot(swapped, "s1");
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

    // setSlotVariantSupports with undefined variantId updates the active variant
    const updatedActive = setSlotVariantSupports(
      deletedActive,
      "slot-clear",
      undefined,
      ["SupX"],
    );
    expect(
      getActiveSupportVariant(updatedActive.skillSlots[0]!)?.supportIds,
    ).toEqual(["SupX"]);
  });

  it("updates, resolves, validates, and round-trips per-slot socketLimit (2–5)", () => {
    const initial = addSkillSlot(
      createEmptyBuildPlan({
        id: "b-sockets",
        name: "Socket Limit Plan",
        className: "Druid",
      }),
      { id: "slot-1", role: "clear", skillId: "LunarAssault" },
    );

    expect(resolveSlotSocketLimit(initial.skillSlots[0]!)).toBe(5);

    const limitedTo3 = updateSkillSlotSocketLimit(initial, "slot-1", 3);
    expect(limitedTo3.skillSlots[0]?.socketLimit).toBe(3);
    expect(resolveSlotSocketLimit(limitedTo3.skillSlots[0]!)).toBe(3);

    // No-op when setting the same value or non-finite input
    expect(updateSkillSlotSocketLimit(limitedTo3, "slot-1", 3)).toBe(limitedTo3);
    expect(updateSkillSlotSocketLimit(limitedTo3, "slot-1", Number.NaN)).toBe(
      limitedTo3,
    );

    // Clamps values outside 2–5
    expect(
      updateSkillSlotSocketLimit(limitedTo3, "slot-1", 1).skillSlots[0]
        ?.socketLimit,
    ).toBe(2);
    expect(
      updateSkillSlotSocketLimit(limitedTo3, "slot-1", 9).skillSlots[0]
        ?.socketLimit,
    ).toBe(5);

    // Round-trips cleanly through JSON serialization/parsing
    const parsed = parseBuildPlanJson(serializeBuildPlanJson(limitedTo3));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.buildPlan.skillSlots[0]?.socketLimit).toBe(3);
    }

    // Rejects invalid socketLimit values during validation
    for (const invalidLimit of [1, 6, 3.5, "3"]) {
      const invalidResult = validateBuildPlan({
        ...limitedTo3,
        skillSlots: [
          {
            ...limitedTo3.skillSlots[0],
            socketLimit: invalidLimit,
          },
        ],
      });
      expect(invalidResult.ok).toBe(false);
    }
  });
});
