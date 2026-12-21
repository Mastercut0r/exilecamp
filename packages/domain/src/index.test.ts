import { describe, expect, it } from "vitest";
import {
  BUILD_PLAN_SCHEMA_VERSION,
  createEmptyBuildPlan,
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
