import { describe, expect, it } from "vitest";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import {
  addSkillSlot,
  assignSkillToSlot,
  createSlotVariant,
  parseBuildPlanJson,
  removeSkillSlot,
  resetPassivePlan,
  serializeBuildPlanJson,
  setPassiveMark,
  setPassivePointLimit,
  updateBuildPlanMeta,
  updateBuildProfile,
  updateSkillSlotRole,
  updateSkillSlotSocketLimit,
  validateBuildPlan,
  type BuildPlan,
} from "./build-plan.js";

const MARKED = setPassivePointLimit(
  setPassiveMark(setPassiveMark(REFERENCE_WOLF_BUILD, 300, "nice"), 20, "must"),
  40,
);

describe("setPassiveMark & setPassivePointLimit", () => {
  it("keeps marks sorted and unique without mutating the plan", () => {
    expect(MARKED.passivePlan).toEqual({
      marks: [
        { nodeId: 20, priority: "must" },
        { nodeId: 300, priority: "nice" },
      ],
      pointLimit: 40,
    });
    expect(REFERENCE_WOLF_BUILD.passivePlan).toBeUndefined();
    expect(setPassiveMark(MARKED, 20, "nice").passivePlan?.marks[0]).toEqual({
      nodeId: 20,
      priority: "nice",
    });
  });

  it("drops the field once it is empty and keeps a lone limit", () => {
    const onlyLimit = setPassiveMark(setPassiveMark(MARKED, 20, null), 300, null);
    expect(onlyLimit.passivePlan).toEqual({ marks: [], pointLimit: 40 });
    expect("passivePlan" in setPassivePointLimit(onlyLimit, null)).toBe(false);
  });

  it("ignores no-ops and invalid input and clamps the limit", () => {
    expect(setPassiveMark(MARKED, 20, "must")).toBe(MARKED);
    expect(setPassiveMark(MARKED, 999, null)).toBe(MARKED);
    expect(setPassiveMark(MARKED, -1, "must")).toBe(MARKED);
    expect(setPassiveMark(MARKED, 1.5, "must")).toBe(MARKED);
    expect(setPassivePointLimit(MARKED, 40)).toBe(MARKED);
    expect(setPassivePointLimit(MARKED, Number.NaN)).toBe(MARKED);
    expect(setPassivePointLimit(MARKED, 0).passivePlan?.pointLimit).toBe(1);
    expect(setPassivePointLimit(MARKED, 999).passivePlan?.pointLimit).toBe(200);
  });
});

describe("resetPassivePlan", () => {
  it("removes marks and limit but keeps imported and ascendancy nodes", () => {
    const plan: BuildPlan = {
      ...MARKED,
      meta: { ...MARKED.meta, importedNodeIds: [1, 2] },
      ascendancyPlan: { picks: [{ nodeId: 5 }] },
    };
    const { passivePlan: _removed, ...rest } = plan;
    expect(resetPassivePlan(plan)).toEqual(rest);
    expect("passivePlan" in resetPassivePlan(plan)).toBe(false);
    expect(plan.passivePlan?.marks).toHaveLength(2);
  });

  it("returns the original plan when there is nothing to remove", () => {
    expect(resetPassivePlan(REFERENCE_WOLF_BUILD)).toBe(REFERENCE_WOLF_BUILD);
  });
});

describe("passivePlan persistence", () => {
  it("round-trips the field and leaves plans without it unchanged", () => {
    for (const plan of [MARKED, REFERENCE_WOLF_BUILD]) {
      expect(parseBuildPlanJson(serializeBuildPlanJson(plan))).toEqual({
        ok: true,
        buildPlan: plan,
      });
    }
  });

  it("sorts imported marks and omits an empty plan", () => {
    const unsorted = validateBuildPlan({
      ...MARKED,
      passivePlan: { marks: [...MARKED.passivePlan!.marks].reverse() },
    });
    expect(unsorted.ok && unsorted.buildPlan.passivePlan).toEqual({
      marks: MARKED.passivePlan!.marks,
    });
    const empty = validateBuildPlan({ ...MARKED, passivePlan: { marks: [] } });
    expect(empty.ok && "passivePlan" in empty.buildPlan).toBe(false);
  });

  it.each([
    ["passivePlan", []],
    ["passivePlan", null],
    ["passivePlan.marks", { pointLimit: 20 }],
    ["passivePlan.marks[0]", { marks: [null] }],
    ["passivePlan.marks[0]", { marks: [{ nodeId: -1, priority: "must" }] }],
    ["passivePlan.marks[0]", { marks: [{ nodeId: 1, priority: "maybe" }] }],
    [
      "passivePlan.marks[1].nodeId",
      {
        marks: [
          { nodeId: 1, priority: "must" },
          { nodeId: 1, priority: "nice" },
        ],
      },
    ],
    ["passivePlan.pointLimit", { marks: [], pointLimit: 0 }],
    ["passivePlan.pointLimit", { marks: [], pointLimit: 201 }],
    ["passivePlan.pointLimit", { marks: [], pointLimit: 12.5 }],
    ["passivePlan.pointLimit", { marks: [], pointLimit: "20" }],
  ])("reports INVALID_PASSIVE_PLAN at %s for %j", (path, passivePlan) => {
    const result = validateBuildPlan({ ...REFERENCE_WOLF_BUILD, passivePlan });
    if (result.ok) throw new Error("Expected validation to fail");
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      code: "INVALID_PASSIVE_PLAN",
      path,
      message: { en: expect.any(String), de: expect.any(String) },
    });
  });

  it("survives every other plan function", () => {
    const slotId = MARKED.skillSlots[0]!.id;
    const updates: readonly ((plan: BuildPlan) => BuildPlan)[] = [
      (p) => updateBuildPlanMeta(p, { className: "Ranger", ascendancyName: null }),
      (p) => updateBuildProfile(p, { clearAllTags: true }),
      (p) => addSkillSlot(p, { id: "new-slot" }),
      (p) => removeSkillSlot(p, slotId),
      (p) => updateSkillSlotRole(p, slotId, "clear"),
      (p) => updateSkillSlotSocketLimit(p, slotId, 3),
      (p) => assignSkillToSlot(p, slotId, "WolfPounce"),
      (p) => createSlotVariant(p, slotId, { name: "Variant" }),
    ];
    for (const update of updates) {
      const next = update(MARKED);
      expect(next).not.toBe(MARKED);
      expect(next.passivePlan).toEqual(MARKED.passivePlan);
    }
  });
});
