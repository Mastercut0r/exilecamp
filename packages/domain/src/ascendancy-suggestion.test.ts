import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import { planAscendancyPoints } from "./ascendancy-points.js";
import {
  assessAscendancies,
  assessAscendancy,
  hasDamageSkill,
  type AscendancySuggestion,
} from "./ascendancy-suggestion.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};

const assess = (buildPlan: BuildPlan) => assessAscendancies({ tree, buildPlan, catalog });

const makePlan = (
  base: BuildPlan,
  {
    ascendancyName,
    className = base.meta.className,
    ...rest
  }: Partial<BuildPlan> & { className?: string; ascendancyName?: string } = {},
): BuildPlan => {
  const { ascendancyName: _own, ...meta } = base.meta;
  return {
    ...base,
    ...rest,
    meta: { ...meta, className, ...(ascendancyName ? { ascendancyName } : {}) },
  };
};
const slots = (...skillIds: readonly string[]): BuildPlan["skillSlots"] =>
  skillIds.map((skillId) => ({ id: skillId, role: "payoff", skillId, variants: [] }));

function expectSuggested(
  suggestion: AscendancySuggestion,
): asserts suggestion is Extract<AscendancySuggestion, { kind: "suggested" }> {
  expect(suggestion.kind).toBe("suggested");
}

const WOLF = makePlan(REFERENCE_WOLF_BUILD);

describe("assessAscendancies (#319)", () => {
  it("compares Oracle and Shaman for the reference build", () => {
    const { ascendancies, suggestion } = assess(WOLF);
    expect(ascendancies.map(({ ascendancyName }) => ascendancyName).sort()).toEqual([
      "Oracle",
      "Shaman",
    ]);
    expectSuggested(suggestion);
    expect(suggestion).toMatchObject({
      ascendancyNames: ["Shaman"],
      isPreliminary: false,
      differences: [],
      manyOpenNodes: ["Oracle"],
    });
    const shaman = ascendancies.find(({ ascendancyName }) => ascendancyName === "Shaman")!;
    expect(shaman.support.goals).toContain("Cold");
    expect(shaman.support.pillars).toContain("mitigation");
    expect(shaman.support.grantedSkillIds).toContain("Apocalypse");
    expect(shaman.support.slotIds).toContain("slot-shred");
  });

  it.each(dataset.classes.map(({ name }) => name))(
    "selects notables of %s that are reachable together with 8 points",
    (className) => {
      const { ascendancies } = assess(makePlan(REFERENCE_BOW_BUILD, { className }));
      expect(ascendancies.length).toBeGreaterThan(0);
      for (const { ascendancyName, selection, cost } of ascendancies) {
        const plan = planAscendancyPoints({ tree, ascendancyName, picks: selection });
        expect(plan.steps.every(({ status }) => status === "planned")).toBe(true);
        expect(plan.cost).toBe(cost);
        expect(cost).toBeLessThanOrEqual(8);
      }
    },
  );

  it("compares all three ascendancies of a class by what the points reach, not by the sum", () => {
    const { ascendancies, suggestion } = assess(
      makePlan(REFERENCE_WOLF_BUILD, {
        className: "Warrior",
        focusTags: ["Melee", "Physical", "Fire", "Armour", "Life"],
        skillSlots: slots("MoltenBlast", "Earthquake", "Sunder", "InfernallCry"),
      }),
    );
    expect(ascendancies).toHaveLength(3);
    expectSuggested(suggestion);
    const smith = ascendancies.find(({ ascendancyName }) => ascendancyName === "Smith of Kitava")!;
    const helpful = smith.nodes.filter(({ status }) => status === "fits" || status === "partial");
    expect(helpful.length).toBeGreaterThan(smith.selection.length);
    const highest = Math.max(...ascendancies.map(({ score }) => score));
    expect(suggestion.ascendancyNames).toEqual(
      ascendancies.filter(({ score }) => score === highest).map((fit) => fit.ascendancyName),
    );
  });

  it("names equal ascendancies and what sets them apart", () => {
    // Only Lich and Abyssal Lich exist, their notables overlap.
    const classes = dataset.classes.map((entry) =>
      entry.name === "Witch" ? { ...entry, ascendancies: ["Abyssal Lich", "Lich"] } : entry,
    );
    const { suggestion } = assessAscendancies({
      // The entries by hand know what sets the two apart, so there would be no tie.
      tree: buildPassiveTreeIndex({ ...dataset, classes, curatedPassives: [] }),
      catalog,
      buildPlan: makePlan(REFERENCE_WOLF_BUILD, {
        className: "Witch",
        focusTags: ["Spell", "Fire"],
        skillSlots: slots("Fireball"),
      }),
    });
    expectSuggested(suggestion);
    expect(suggestion.ascendancyNames).toEqual(["Abyssal Lich", "Lich"]);
    expect(suggestion.isPreliminary).toBe(true);
    expect(suggestion.differences.map(({ ascendancyName }) => ascendancyName)).toEqual(
      suggestion.ascendancyNames,
    );
    for (const { picks } of suggestion.differences) expect(picks.length).toBeGreaterThan(0);
  });

  it("only suggests for now with few skills", () => {
    const kinds = [3, 4].map((count) => {
      const { suggestion } = assess({ ...WOLF, skillSlots: WOLF.skillSlots.slice(0, count) });
      expectSuggested(suggestion);
      return suggestion.isPreliminary;
    });
    expect(kinds).toEqual([true, false]);
    // The same skill twice is one skill.
    const { suggestion } = assess({
      ...WOLF,
      skillSlots: slots("WolfShred", "WolfShred", "WolfShred", "WolfPounce").map(
        (slot, index) => ({ ...slot, id: `slot-${index}` }),
      ),
    });
    expect(suggestion).toMatchObject({ isPreliminary: true });
  });

  it("says what is missing without a damage skill", () => {
    expect(assess({ ...WOLF, skillSlots: [] }).suggestion).toEqual({
      kind: "needsDamageSkill",
      hasSkills: false,
    });
    const { ascendancies, suggestion } = assess({ ...WOLF, skillSlots: slots("Barrage") });
    expect(suggestion).toEqual({ kind: "needsDamageSkill", hasSkills: true });
    expect(ascendancies).toHaveLength(2);
  });

  it("makes no other suggestion once an ascendancy is chosen, but still compares", () => {
    const { ascendancies, suggestion } = assess(makePlan(WOLF, { ascendancyName: "Oracle" }));
    expect(suggestion).toEqual({ kind: "chosen", ascendancyName: "Oracle" });
    expect(ascendancies).toEqual(assess(WOLF).ascendancies);
  });

  it("ignores an ascendancy of another class", () => {
    expect(assess(makePlan(WOLF, { ascendancyName: "Deadeye" }))).toEqual(assess(WOLF));
  });

  it("knows no ascendancies of an unknown class", () => {
    expect(assess(makePlan(WOLF, { className: "Nobody" }))).toEqual({
      ascendancies: [],
      suggestion: { kind: "unknownClass" },
    });
  });

  it("does not hold open notables against an ascendancy", () => {
    const oracle = assessAscendancy({ tree, buildPlan: WOLF, catalog }, "Oracle");
    expect(oracle.hasManyOpenNodes).toBe(true);
    const value = { fits: 2, partial: 1 } as Record<string, number>;
    const allocated = oracle.selection.map(
      ({ nodeId }) => oracle.nodes.find((fit) => fit.nodeId === nodeId)!,
    );
    expect(oracle.score).toBe(
      allocated.reduce((sum, { status }) => sum + (value[status] ?? 0), 0),
    );
  });
});

describe("hasDamageSkill (#321)", () => {
  it.each([
    ["no skill", [], false],
    ["an attack", ["LunarAssault"], true],
    ["only a buff", ["OverwhelmingPresence"], false],
  ] as const)("works for %s", (_, skillIds, expected) => {
    expect(hasDamageSkill({ ...WOLF, skillSlots: slots(...skillIds) }, catalog)).toBe(expected);
  });
});
