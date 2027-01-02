import { createEmptyBuildPlan, setPassiveMark, type BuildPlan } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { POE2_PASSIVES } from "virtual:poe2-classes";
import { getChargePlan } from "./charge-plan";

const ascendancyPlan = { picks: [{ nodeId: 37336 }] };
const build = (importedNodeIds: number[]): BuildPlan => {
  const plan = createEmptyBuildPlan({ id: "b", name: "B", className: "Ranger" });
  return { ...plan, ascendancyPlan, meta: { ...plan.meta, importedNodeIds } };
};

describe("getChargePlan", () => {
  it.each([
    ["Conduit", 33979],
    ["Resonance", 25520],
  ])("returns the ascendancy plan with %s", (_, nodeId) => {
    expect(getChargePlan(build([nodeId]), POE2_PASSIVES)).toBe(ascendancyPlan);
  });

  it("returns nothing without the keystones, so that a new pick rates nothing again", () => {
    expect(getChargePlan(build([]), POE2_PASSIVES)).toBeUndefined();
    // Only planned, not allocated.
    expect(getChargePlan(setPassiveMark(build([]), 33979, "must"), POE2_PASSIVES)).toBeUndefined();
  });
});
