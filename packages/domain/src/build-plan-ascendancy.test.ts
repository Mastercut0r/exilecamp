import { describe, expect, it } from "vitest";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import {
  moveAscendancyPick,
  parseBuildPlanJson,
  removeAscendancyPicks,
  serializeBuildPlanJson,
  setAscendancyPick,
  updateBuildPlanMeta,
  validateBuildPlan,
} from "./build-plan.js";

const PLANNED = setAscendancyPick(
  setAscendancyPick(setAscendancyPick(REFERENCE_WOLF_BUILD, 300), 20, 7),
  100,
);
const PICKS = [{ nodeId: 300 }, { nodeId: 20, choiceId: 7 }, { nodeId: 100 }];

describe("ascendancy picks", () => {
  it("keeps the order in which nodes were planned", () => {
    expect(PLANNED.ascendancyPlan).toEqual({ picks: PICKS });
    expect(REFERENCE_WOLF_BUILD.ascendancyPlan).toBeUndefined();
  });

  it("changes, keeps and removes the option in place", () => {
    expect(setAscendancyPick(PLANNED, 20, 8).ascendancyPlan?.picks[1]).toEqual({
      nodeId: 20,
      choiceId: 8,
    });
    expect(setAscendancyPick(PLANNED, 20)).toBe(PLANNED);
    expect(setAscendancyPick(PLANNED, 20, 7)).toBe(PLANNED);
    expect(setAscendancyPick(PLANNED, 20, null).ascendancyPlan?.picks[1]).toEqual({
      nodeId: 20,
    });
    expect(setAscendancyPick(PLANNED, 300, null)).toBe(PLANNED);
  });

  it("moves and removes nodes", () => {
    const order = (plan: typeof PLANNED) =>
      plan.ascendancyPlan?.picks.map(({ nodeId }) => nodeId);
    expect(order(moveAscendancyPick(PLANNED, 100, 0))).toEqual([100, 300, 20]);
    expect(order(moveAscendancyPick(PLANNED, 300, 1))).toEqual([20, 300, 100]);
    expect(order(moveAscendancyPick(PLANNED, 300, 99))).toEqual([20, 100, 300]);
    expect(moveAscendancyPick(PLANNED, 300, 0)).toBe(PLANNED);
    expect(moveAscendancyPick(PLANNED, 999, 0)).toBe(PLANNED);
    expect(order(removeAscendancyPicks(PLANNED, [300, 100]))).toEqual([20]);
    expect(removeAscendancyPicks(PLANNED, [999])).toBe(PLANNED);
    expect("ascendancyPlan" in removeAscendancyPicks(PLANNED, [300, 20, 100])).toBe(false);
  });

  it("ignores invalid IDs", () => {
    expect(setAscendancyPick(PLANNED, -1)).toBe(PLANNED);
    expect(setAscendancyPick(PLANNED, 1.5)).toBe(PLANNED);
    expect(setAscendancyPick(PLANNED, 1, -1)).toBe(PLANNED);
  });

  it("survives a change of class and ascendancy", () => {
    const changed = updateBuildPlanMeta(PLANNED, {
      className: "Ranger",
      ascendancyName: null,
    });
    expect(changed.ascendancyPlan).toEqual(PLANNED.ascendancyPlan);
  });
});

describe("ascendancyPlan persistence", () => {
  it("round-trips the order and leaves plans without the field unchanged", () => {
    for (const plan of [PLANNED, REFERENCE_WOLF_BUILD]) {
      expect(parseBuildPlanJson(serializeBuildPlanJson(plan))).toEqual({
        ok: true,
        buildPlan: plan,
      });
    }
  });

  it("omits an empty plan", () => {
    const empty = validateBuildPlan({ ...PLANNED, ascendancyPlan: { picks: [] } });
    expect(empty.ok && "ascendancyPlan" in empty.buildPlan).toBe(false);
  });

  it.each([
    ["ascendancyPlan", null],
    ["ascendancyPlan", {}],
    ["ascendancyPlan.picks[0]", { picks: [null] }],
    ["ascendancyPlan.picks[0]", { picks: [{ nodeId: "1" }] }],
    ["ascendancyPlan.picks[0]", { picks: [{ nodeId: 1, choiceId: null }] }],
    ["ascendancyPlan.picks[1].nodeId", { picks: [{ nodeId: 1 }, { nodeId: 1, choiceId: 2 }] }],
  ])("reports INVALID_ASCENDANCY_PLAN at %s for %j", (path, ascendancyPlan) => {
    const result = validateBuildPlan({ ...REFERENCE_WOLF_BUILD, ascendancyPlan });
    if (result.ok) throw new Error("Expected validation to fail");
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({ code: "INVALID_ASCENDANCY_PLAN", path });
  });
});
