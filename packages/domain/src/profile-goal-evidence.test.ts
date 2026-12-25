import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import {
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfileGoalEvidence,
  removeSkillSlot,
  setSlotActiveVariant,
  type BuildSkillSlot,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
} from "./index.js";

const data = {
  skills: (rawSkills as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupports as unknown as GeneratedSupportsDataset).supports,
};
const catalog = createProfilePlausibilityCatalogIndex(data);
function slot(skillId: string, id = skillId): BuildSkillSlot {
  return { id, skillId, role: "clear", variants: [] };
}
function plan(focusTags: string[], ...skillSlots: BuildSkillSlot[]) {
  return createEmptyBuildPlan({
    id: "p",
    name: "Test",
    className: "Druid",
    focusTags,
    skillSlots,
  });
}
function evaluate(buildPlan: ReturnType<typeof plan>) {
  return evaluateBuildProfileGoalEvidence({ buildPlan, catalog });
}

describe("evaluateBuildProfileGoalEvidence", () => {
  it("reports no ratio or inferred goals even with occupied slots", () => {
    for (const build of [plan([]), plan([], slot("Arc"))]) {
      expect(evaluate(build)).toMatchObject({ goals: [], summary: null });
    }
  });

  it("keeps catalog matches and variants on empty slots out of the evidence", () => {
    const build = plan(["Wolf", "Cold", "Shock", "Rage"], {
      id: "empty",
      role: "setup",
      variants: [
        { id: "a", name: "A", supportIds: ["ShockConductionSupportTwo"] },
      ],
    });
    expect(evaluate(build).goals.map((g) => g.reason)).toEqual(
      Array(4).fill("noSource"),
    );
  });

  it("preserves order and explicit priorities, counts goals once and respects conversion", () => {
    const build = {
      ...plan(
        ["Cold", "Wolf", "Physical", "Melee", "Freeze", "Fire"],
        slot("LunarAssault", "attack"),
        slot("FrostBomb"),
      ),
      profilePriorities: {
        primaryIdentity: "Melee",
        primaryDamage: "Physical",
      },
    };
    const before = structuredClone(build);
    const result = evaluate(build);
    expect(result.goals.map((g) => g.tagId)).toEqual(build.focusTags);
    expect(result.goals.filter((g) => g.primary).map((g) => g.tagId)).toEqual([
      "Physical",
      "Melee",
    ]);
    expect(result.summary).toEqual({ evidenced: 5, assessable: 6, unknown: 0 });
    expect(result.goals[0]?.sources).toMatchObject([
      { slotId: "attack", skillId: "LunarAssault" },
      { slotId: "FrostBomb" },
    ]);
    expect(result.goals[1]).toMatchObject({
      reason: "skillMatch",
      sources: [{ kind: "skill", condition: null }],
    });
    expect(result.goals[4]).toMatchObject({
      reason: "conditionalSource",
      sources: [{ mechanic: "Freeze", condition: "application" }],
    });
    expect(result.goals[5]?.status).toBe("open");
    expect(build).toEqual(before);
    expect(evaluate(removeSkillSlot(build, "attack")).summary?.evidenced).toBe(
      1,
    );
  });

  it("distinguishes Lightning from Shock and follows only the active variant", () => {
    const build = plan(["Spell", "Lightning", "Shock"], {
      ...slot("Arc", "caster"),
      variants: [
        { id: "base", name: "Base", supportIds: [] },
        {
          id: "shock",
          name: "Shock",
          supportIds: ["ShockConductionSupportTwo"],
        },
      ],
    });
    expect(evaluate(build).goals.map((g) => [g.primary, g.status])).toEqual([
      [true, "evidenced"],
      [true, "evidenced"],
      [false, "open"],
    ]);
    const active = setSlotActiveVariant(build, "caster", "shock");
    expect(evaluate(active).goals[2]).toMatchObject({
      reason: "conditionalSource",
      sources: [
        {
          kind: "support",
          supportId: "ShockConductionSupportTwo",
          mechanic: "Shock",
          triggerMechanics: ["Shock"],
          slotId: "caster",
          skillId: "Arc",
          activeVariantId: "shock",
        },
      ],
    });
    expect(evaluate(setSlotActiveVariant(active, "caster", "base"))).toEqual(
      evaluate(build),
    );
  });

  it("tracks socketed skills, never consumers, and groups charge types", () => {
    const build = plan(
      ["Freeze", "Spell", "Charges"],
      slot("WolfShred"),
      slot("Boneshatter"),
      {
        ...slot("WolfPounce"),
        variants: [
          { id: "a", name: "A", supportIds: [], socketedSkillIds: ["Arc"] },
        ],
      },
    );
    expect(evaluate(build).goals).toMatchObject([
      { status: "open" },
      {
        sources: [
          {
            kind: "socketedSkill",
            skillId: "Arc",
            activeVariantId: "a",
            condition: "trigger",
          },
        ],
      },
      { sources: [{ mechanic: "EnduranceCharge" }] },
    ]);
  });

  it("retains known evidence and excludes unknown goals from the denominator", () => {
    const result = evaluate(
      plan(["Spell", "Wolf", "Life", "custom"], slot("Arc"), slot("missing")),
    );
    expect(result.goals.map((g) => g.reason)).toEqual([
      "skillMatch",
      "missingData",
      "unmodeledDefense",
      "customTag",
    ]);
    expect(result.unresolved).toMatchObject([
      { slotId: "missing", skillId: "missing" },
    ]);
    expect(result.summary).toEqual({ evidenced: 1, assessable: 1, unknown: 3 });
  });

  it("limits missing supports to mechanics and ignores inactive data gaps", () => {
    const build = plan(["Wolf", "Poison"], {
      ...slot("Arc"),
      variants: [
        { id: "a", name: "A", supportIds: ["missing"] },
        { id: "b", name: "B", supportIds: [], socketedSkillIds: ["lost"] },
      ],
    });
    expect(evaluate(build).goals.map((g) => g.status)).toEqual([
      "open",
      "unknown",
    ]);
    const changed = evaluate(setSlotActiveVariant(build, "Arc", "b"));
    expect(changed.unresolved).toMatchObject([
      { socketedSkillId: "lost", activeVariantId: "b" },
    ]);
    expect(changed.goals[0]?.status).toBe("unknown");
  });

  it("requires imported, recognized resource nodes and keeps their trigger visible", () => {
    const build = plan(["Rage", "Cold"], slot("LunarAssault"));
    const passives = [
      {
        id: 589,
        name: "Rage on Melee Hit",
        stats: ["Gain 1 Rage on Melee Hit"],
      },
      { id: 2, name: "Maximum", stats: ["+5 to Maximum Rage"] },
    ];
    function withNodes(...importedNodeIds: number[]) {
      return evaluateBuildProfileGoalEvidence({
        catalog: { ...data, passives },
        buildPlan: { ...build, meta: { ...build.meta, importedNodeIds } },
      });
    }
    expect(withNodes().goals[0]?.status).toBe("open");
    expect(withNodes(2).goals[0]?.status).toBe("open");
    expect(withNodes(999)).toMatchObject({
      unresolvedNodeIds: [999],
      goals: [{ status: "unknown" }, { status: "evidenced" }],
    });
    expect(withNodes(589, 589, 999).goals[0]).toMatchObject({
      reason: "conditionalSource",
      sources: [{ kind: "passive", nodeId: 589, condition: "melee" }],
    });
  });
});
