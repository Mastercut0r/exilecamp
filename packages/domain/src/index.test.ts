import { describe, expect, it } from "vitest";
import {
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
  getDisplayName,
  matchesLocalizedQuery,
  resolveLocalizedText,
} from "./index.js";

describe("createEmptyBuildPlan", () => {
  it("creates a versioned empty build plan for a chosen class", () => {
    const plan = createEmptyBuildPlan({
      id: "build-1",
      name: "Shapeshift Druid",
      className: "Druid",
      ascendancyName: "Shaman",
    });

    expect(plan.schemaVersion).toBe(BUILD_PLAN_SCHEMA_VERSION);
    expect(plan.meta.className).toBe("Druid");
    expect(plan.meta.ascendancyName).toBe("Shaman");
    expect(plan.meta.importedNodeIds).toEqual([]);
    expect(plan.focusTags).toEqual([]);
  });
});

describe("resolveLocalizedText", () => {
  it("returns English by default and German when requested and present", () => {
    const text = { en: "Snappier attacks", de: "Flüssigere Angriffe" };
    expect(resolveLocalizedText(text)).toBe("Snappier attacks");
    expect(resolveLocalizedText(text, "en")).toBe("Snappier attacks");
    expect(resolveLocalizedText(text, "de")).toBe("Flüssigere Angriffe");
  });

  it("falls back to English when German translation is missing or blank", () => {
    expect(resolveLocalizedText({ en: "English only" }, "de")).toBe(
      "English only",
    );
    expect(resolveLocalizedText({ en: "English fallback", de: "   " }, "de")).toBe(
      "English fallback",
    );
    expect(resolveLocalizedText(undefined, "de")).toBeUndefined();
  });
});

describe("getDisplayName & matchesLocalizedQuery", () => {
  const iceNova = {
    name: "Ice Nova",
    localizedName: { en: "Ice Nova", de: "Eisnova" },
  };

  it("resolves display name per locale with English fallback", () => {
    expect(getDisplayName(iceNova, "en")).toBe("Ice Nova");
    expect(getDisplayName(iceNova, "de")).toBe("Eisnova");
    expect(getDisplayName({ name: "Maul" }, "de")).toBe("Maul");
  });

  it("matches search queries across both English and German names", () => {
    expect(matchesLocalizedQuery(iceNova, "ice")).toBe(true);
    expect(matchesLocalizedQuery(iceNova, "Eisnova")).toBe(true);
    expect(matchesLocalizedQuery(iceNova, "eis")).toBe(true);
    expect(matchesLocalizedQuery(iceNova, "fireball")).toBe(false);
    expect(matchesLocalizedQuery(iceNova, "  ")).toBe(true);
  });
});
