import { describe, expect, it } from "vitest";
import { BUILD_PLAN_SCHEMA_VERSION, createEmptyBuildPlan } from "./index.js";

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
