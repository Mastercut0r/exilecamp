import { describe, expect, it } from "vitest";
import {
  BUILD_PLAN_SCHEMA_VERSION,
  FOCUS_TAG_CATALOG,
  FOCUS_TAG_CATEGORIES,
  createEmptyBuildPlan,
  getFocusTagDefinition,
  getFocusTagLabel,
  getFocusTagsByCategory,
  parseBuildPlanJson,
  serializeBuildPlanJson,
  toggleFocusTag,
  updateBuildPlanMeta,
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
