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
const wolfAssessment = assess(WOLF);
const { curatedPassives: _noCurated, ...automaticDataset } = dataset;
const automaticTree = buildPassiveTreeIndex(automaticDataset);

type Role = BuildPlan["skillSlots"][number]["role"];
/** Only the skills count, no goals. "Sunder:setup" sets another role than "payoff". */
const planOf = (className: string, ...skills: readonly string[]): BuildPlan =>
  makePlan(REFERENCE_WOLF_BUILD, {
    className,
    focusTags: [],
    skillSlots: slots(...skills).map((slot) => {
      const [skillId = "", role] = slot.skillId!.split(":");
      return { ...slot, skillId, ...(role ? { role: role as Role } : {}) };
    }),
  });
const BOW = planOf("Ranger", "LightningArrow", "TornadoShot", "IceShot", "HeraldOfThunder:clear");

describe("assessAscendancies (#319)", () => {
  it("compares Oracle and Shaman for the reference build", () => {
    const { ascendancies, suggestion } = wolfAssessment;
    expect(ascendancies.map(({ ascendancyName }) => ascendancyName).sort()).toEqual([
      "Oracle",
      "Shaman",
    ]);
    // Rage from Furious Wellspring strengthens the attacks of the wolf (#375).
    expect(suggestion).toMatchObject({
      kind: "suggested",
      ascendancyNames: ["Shaman"],
      manyOpenNodes: [],
    });
    const shaman = ascendancies.find(({ ascendancyName }) => ascendancyName === "Shaman")!;
    expect(shaman.support.goals).toContain("Cold");
    expect(shaman.support.grantedSkillIds).toContain("Apocalypse");
    expect(shaman.support.slotIds).toContain("slot-shred");
  });

  it("does not rely on a granted skill that interrupts the animal form (#334)", () => {
    // "Moment of Vulnerability" would help to freeze, but only in human form.
    const oracle = wolfAssessment.ascendancies.find((fit) => fit.ascendancyName === "Oracle")!;
    expect(oracle.support.grantedSkillIds).toContain("AscendancyMomentOfVulnerability");
    expect(oracle.isTargeted).toBe(false);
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
    const helpful = smith.nodes.filter(({ status }) =>
      ["fits", "useful", "partial"].includes(status),
    );
    expect(helpful.length).toBeGreaterThan(smith.selection.length);
    // Smith of Kitava serves the goals Armour and Life, but does not win by its number of notables.
    expect(suggestion.ascendancyNames).toEqual(["Titan", "Smith of Kitava"]);
  });

  it("names equal ascendancies and what sets them apart", () => {
    // The notables of Lich and Abyssal Lich overlap.
    const classes = dataset.classes.map((entry) =>
      entry.name === "Witch"
        ? { ...entry, ascendancies: ["Abyssal Lich", "Lich", "Infernalist"] }
        : entry,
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
      const { suggestion } = assess({ ...BOW, skillSlots: BOW.skillSlots.slice(0, count) });
      expectSuggested(suggestion);
      return suggestion.isPreliminary;
    });
    expect(kinds).toEqual([true, false]);
    // The same skill twice is one skill.
    const { suggestion } = assess({
      ...BOW,
      skillSlots: slots("LightningArrow", "LightningArrow", "LightningArrow", "IceShot").map(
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
    expect(ascendancies).toEqual(wolfAssessment.ascendancies);
  });

  it("ignores an ascendancy of another class", () => {
    expect(assess(makePlan(WOLF, { ascendancyName: "Deadeye" }))).toEqual(wolfAssessment);
  });

  it("knows no ascendancies of an unknown class", () => {
    expect(assess(makePlan(WOLF, { className: "Nobody" }))).toEqual({
      ascendancies: [],
      suggestion: { kind: "unknownClass" },
    });
  });

  it("does not hold open notables against an ascendancy", () => {
    // The entries by hand leave nothing open.
    const oracle = assessAscendancy(
      { tree: automaticTree, buildPlan: WOLF, catalog },
      "Oracle",
    );
    expect(oracle.hasManyOpenNodes).toBe(true);
    const open = oracle.nodes.filter(({ status }) => status === "open");
    expect(open.length).toBeGreaterThan(0);
    // They add nothing and take nothing away.
    expect(oracle.score).toBeGreaterThan(0);
  });
});

describe("suggestion by skills (#334)", () => {
  const getSuggested = (plan: BuildPlan) => {
    const { suggestion } = assess(plan);
    return suggestion.kind === "suggested" ? suggestion.ascendancyNames : suggestion;
  };
  const getScore = (plan: BuildPlan, name: string) =>
    assessAscendancy({ tree, buildPlan: plan, catalog }, name).score;

  it("suggests different ascendancies for different skills of one class", () => {
    expect(getSuggested(planOf("Monk", "TempestBell", "IceStrike"))).toEqual(["Martial Artist"]);
    expect(getSuggested(planOf("Monk", "Frostbolt", "FrostDarts"))).toEqual(["Invoker"]);
    expect(getSuggested(planOf("Warrior", "Earthquake", "Sunder"))).toEqual(["Titan"]);
    expect(getSuggested(planOf("Warrior", "ResonatingShield", "InfernallCry"))).toEqual([
      "Warbringer",
    ]);
  });

  it("gives nothing for defences that help any build", () => {
    const smith = assessAscendancy(
      { tree, buildPlan: planOf("Warrior", "Fireball"), catalog },
      "Smith of Kitava",
    );
    expect(smith.score).toBe(0);
    // They still fill the points that are left.
    expect(smith.selection.length).toBeGreaterThan(0);
    expect(smith.isTargeted).toBe(false);
  });

  it("counts defences that are a goal of the profile, but does not suggest because of them", () => {
    const plan = { ...planOf("Warrior", "Fireball"), focusTags: ["Armour", "Life"] };
    expect(getScore(plan, "Smith of Kitava")).toBeGreaterThan(1);
    expect(getSuggested(plan)).toMatchObject({ reason: "nothingTargeted" });
  });

  it("does not take options for a reason if every build finds one that suits it", () => {
    // +2 to Level of all Skills with a Strength, Dexterity, or Intelligence requirement
    const gemling = assessAscendancy(
      { tree, buildPlan: planOf("Mercenary", "ExplosiveShot", "GlacialBolt"), catalog },
      "Gemling Legionnaire",
    );
    expect(gemling.score).toBeGreaterThan(0);
    expect(gemling.isTargeted).toBe(false);
  });

  it("does not count a granted spell only because the build casts spells", () => {
    // Without the entries by hand, nothing says that Time Snap or Temporal Rift help Spark.
    const { score } = assessAscendancy(
      {
        tree: automaticTree,
        buildPlan: planOf("Sorceress", "Spark"),
        catalog,
      },
      "Chronomancer",
    );
    expect(score).toBe(0);
  });

  it("weighs main skills more than side skills", () => {
    const asMain = planOf("Warrior", "Earthquake", "AncestralWarriorTotem:setup");
    const asSide = planOf("Warrior", "Earthquake:setup", "AncestralWarriorTotem");
    expect(getScore(asMain, "Titan")).toBeGreaterThan(getScore(asSide, "Titan"));
    expect(getScore(asMain, "Warbringer")).toBeLessThan(getScore(asSide, "Warbringer"));
    expect(getSuggested(asMain)).toEqual(["Titan"]);
  });

  it("makes no suggestion if a single side skill could decide between all of them", () => {
    expect(getSuggested(planOf("Witch", "Despair:utility", "Fireball"))).toMatchObject({
      kind: "notEnoughBasis",
      reason: "tooClose",
    });
    expect(getSuggested(planOf("Ranger", "PoisonBurstArrow"))).toMatchObject({
      reason: "tooClose",
    });
  });

  it("names several if too little sets them apart, but not the rest", () => {
    const { suggestion } = assess(planOf("Witch", "Despair", "Fireball"));
    expectSuggested(suggestion);
    expect(suggestion.ascendancyNames).toEqual(["Lich", "Abyssal Lich"]);
    expect(suggestion.differences).toHaveLength(2);
  });

  it("counts a skill once, even if both weapon sets use it", () => {
    const once = planOf("Warrior", "Earthquake", "AncestralWarriorTotem:setup");
    const [first] = once.skillSlots;
    const twice = { ...once, skillSlots: [...once.skillSlots, { ...first!, id: "second-set" }] };
    expect(getScore(twice, "Titan")).toBeCloseTo(getScore(once, "Titan"));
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
