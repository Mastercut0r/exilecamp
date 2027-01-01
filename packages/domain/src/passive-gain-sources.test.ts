import { describe, expect, it } from "vitest";
import rawSkillLevels from "../../../data/generated/skill-levels.json";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import rawTree from "../../../data/generated/tree.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type { BuildPlan, PassiveMarkPriority } from "./build-plan-types.js";
import type {
  GeneratedSkillLevelsDataset,
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  collectPlannedNotableIds,
  collectPlannedPassiveBonuses,
  collectPlannedPassiveBonusesInSteps,
  isSupportRelevantNotable,
  type PlannedPassiveBonuses,
  type PlannedRouteCache,
} from "./passive-gain-sources.js";
import { buildSkillLevelIndex } from "./skill-levels.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { evaluateSupportVariant } from "./variant-comparison.js";

const dataset = rawTree as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const supportsByName = new Map(supports.map((entry) => [entry.name, entry]));
const catalog = { skills, supports };
const skillLevels = buildSkillLevelIndex(
  rawSkillLevels as unknown as GeneratedSkillLevelsDataset,
);

const FROZEN_CLAW = 20289;
const MOLTEN_CLAW = 36100;
const ELECTRIFIED_CLAW = 30546;
const BOND_OF_THE_OWL = 52568;
const CLAWS_AND_OWL = [FROZEN_CLAW, MOLTEN_CLAW, ELECTRIFIED_CLAW, BOND_OF_THE_OWL];

interface PlanOptions {
  readonly skillId?: string;
  readonly priority?: PassiveMarkPriority;
  readonly pointLimit?: number;
  /** Owned passives need no route, so any of them can be tested. */
  readonly isOwned?: boolean;
}

function planWith(
  nodeIds: readonly number[],
  { skillId = "WolfLunarBlessing", priority = "must", pointLimit, isOwned }: PlanOptions = {},
): BuildPlan {
  return {
    ...REFERENCE_WOLF_BUILD,
    meta: { ...REFERENCE_WOLF_BUILD.meta, importedNodeIds: isOwned ? nodeIds : [] },
    skillSlots: [{ id: "slot", role: "payoff", skillId, variants: [] }],
    passivePlan: {
      marks: [...nodeIds].sort((a, b) => a - b).map((nodeId) => ({ nodeId, priority })),
      ...(pointLimit !== undefined ? { pointLimit } : {}),
    },
  };
}

const collect = (nodeIds: readonly number[], options?: PlanOptions) =>
  collectPlannedPassiveBonuses(tree, planWith(nodeIds, options), catalog);

function findGain(
  skillId: string,
  supportName: string,
  passives: PlannedPassiveBonuses | undefined,
) {
  return exploreCompatibleSupports(
    skills.find(({ id }) => id === skillId)!,
    "payoff",
    [supportsByName.get(supportName)!],
    {
      lineage: "include",
      skillLevels,
      buildContext: { plan: planWith([], { skillId }), currentSlotId: "slot", passives },
    },
  )
    .groups.flatMap((group) => group.variants)
    .find(({ support }) => support.name === supportName)!.gain.areas.find(
    ({ area }) => area === "damage",
  )!;
}

const compare = (
  skillId: string,
  supportName: string,
  passives: PlannedPassiveBonuses | undefined,
) =>
  evaluateSupportVariant(
    {
      id: "v",
      name: "v",
      supportIds: [supports.find(({ name }) => name === supportName)!.id],
    },
    supports,
    {
      skill: skills.find(({ id }) => id === skillId)!,
      skillLevels,
      buildContext: { plan: planWith([], { skillId }), currentSlotId: "slot", passives },
    },
  ).damage;

const NOTHING: PlannedPassiveBonuses = {
  gains: [],
  attackIncrease: 0,
  uptime: [],
  mechanicUses: [],
};

describe("planned notables (#287)", () => {
  it("counts must-have notables that the route reaches within the point limit", () => {
    expect(collectPlannedNotableIds(tree, planWith(CLAWS_AND_OWL), catalog)).toEqual(
      [...CLAWS_AND_OWL].sort((a, b) => a - b),
    );
    const limited = collectPlannedNotableIds(
      tree,
      planWith(CLAWS_AND_OWL, { pointLimit: 40 }),
      catalog,
    );
    expect(limited).toEqual([FROZEN_CLAW, ELECTRIFIED_CLAW, MOLTEN_CLAW]);
    expect(
      collectPlannedNotableIds(tree, planWith(CLAWS_AND_OWL, { pointLimit: 1 }), catalog),
    ).toEqual([]);
  });

  it("only calculates the route again when something it depends on changes (#423)", () => {
    const cache: PlannedRouteCache = {};
    const calculate = (plan: BuildPlan) => {
      const steps = collectPlannedPassiveBonusesInSteps(tree, plan, catalog, cache);
      let step = steps.next();
      while (!step.done) step = steps.next();
      expect(step.value).toEqual(collectPlannedPassiveBonuses(tree, plan, catalog));
      return cache.last!.route;
    };
    const plan = planWith(CLAWS_AND_OWL);
    const route = calculate(plan);
    const [slot] = plan.skillSlots;
    const withSupports: BuildPlan = {
      ...plan,
      skillSlots: [
        { ...slot!, variants: [{ id: "v", name: "v", supportIds: ["SupportRapidAttacks"] }] },
      ],
    };
    for (const same of [
      { ...plan },
      withSupports,
      planWith(CLAWS_AND_OWL, { pointLimit: 1 }),
      { ...plan, passivePlan: { marks: [...plan.passivePlan!.marks].reverse() } },
    ]) {
      expect(calculate(same)).toBe(route);
    }
    for (const changed of [
      planWith(CLAWS_AND_OWL.slice(1)),
      planWith(CLAWS_AND_OWL, { priority: "must", skillId: "FireballPlayer" }),
      { ...plan, meta: { ...plan.meta, className: "Ranger" } },
      { ...plan, meta: { ...plan.meta, importedNodeIds: [BOND_OF_THE_OWL] } },
    ]) {
      const last = cache.last!.route;
      expect(calculate(changed)).not.toBe(last);
    }
  });

  it("counts allocated notables without a mark and only once with one (#366)", () => {
    const withMark = planWith([FROZEN_CLAW], { isOwned: true });
    const { passivePlan: _none, ...withoutMark } = withMark;
    const expected = collect([FROZEN_CLAW]);
    expect(expected.gains).toHaveLength(1);
    for (const plan of [
      withMark,
      withoutMark,
      planWith([FROZEN_CLAW], { isOwned: true, priority: "nice" }),
    ]) {
      expect(collectPlannedNotableIds(tree, plan, catalog)).toEqual([FROZEN_CLAW]);
      expect(collectPlannedPassiveBonuses(tree, plan, catalog)).toEqual(expected);
    }

    const both = {
      ...planWith([MOLTEN_CLAW]),
      meta: { ...withMark.meta, importedNodeIds: [FROZEN_CLAW] },
    };
    expect(collectPlannedNotableIds(tree, both, catalog)).toEqual([FROZEN_CLAW, MOLTEN_CLAW]);
  });

  it("leaves out nice-to-have marks", () => {
    expect(collect(CLAWS_AND_OWL, { priority: "nice" })).toEqual(NOTHING);
  });

  it("reads the notables of the example without the bonus for companions", () => {
    const { gains } = collect(CLAWS_AND_OWL);
    expect(gains.map(({ percent, gainedType, forms }) => [percent, gainedType, forms])).toEqual([
      [8, "Cold", ["Shapeshift"]],
      [8, "Lightning", ["Shapeshift"]],
      [8, "Fire", ["Shapeshift"]],
      [6, "Cold", []],
    ]);
  });

  it("leaves out every condition but the form, on all notables", () => {
    const notables = dataset.nodes.filter(({ kind }) => kind === "notable");
    const idsWith = (pattern: RegExp) =>
      notables.filter(({ stats }) => stats.some((stat) => pattern.test(stat))).map(({ id }) => id);
    const conditional = idsWith(
      /\bas extra\b.*\bdamage (?:while (?!shapeshifted)|if|against)|^(?:skills|companions|minions|empowered).*\bas extra\b/i,
    );
    expect(conditional.length).toBeGreaterThan(20);
    // Both also have a line of their own without a condition.
    const plain = idsWith(/^Gain \d+% of (?:\w+ )?damage as extra \w+ damage$/i);
    const conditionalOnly = conditional.filter((entry) => !plain.includes(entry));
    expect(conditionalOnly.length).toBeGreaterThan(20);
    expect(collect(conditionalOnly, { isOwned: true }).gains).toEqual([]);
  });

  it("knows without a build which notables matter", () => {
    const isRelevant = (id: number) =>
      isSupportRelevantNotable(tree.getNodeById(id)!, dataset.statEffects);
    expect(CLAWS_AND_OWL.every(isRelevant)).toBe(true);
    const others = dataset.nodes.filter(({ kind, id }) => kind === "notable" && !isRelevant(id));
    expect(others.length).toBeGreaterThan(500);
    const ids = others.map(({ id }) => id);
    expect(collect(ids, { isOwned: true })).toEqual(NOTHING);
  });
});

describe("tree in the support ranking (#287)", () => {
  const passives = collect(CLAWS_AND_OWL);

  it("adds to the skill's own buff on Moonbeam", () => {
    const attunement = findGain("WolfLunarBlessing", "Cold Attunement", passives);
    // 25% of 189%, less half of the 16% Fire and Lightning that the tree adds.
    expect(attunement.percent).toBeCloseTo((25 - 16 / 2) / 1.89, 2);
    expect(attunement.reducedBy?.map(({ origin, gainedType }) => [origin, gainedType])).toEqual([
      ["ownBuff", "cold"],
      ["passiveTree", "cold"],
      ["passiveTree", "lightning"],
      ["passiveTree", "fire"],
    ]);
    const focus = findGain("WolfLunarBlessing", "Elemental Focus", passives);
    expect(focus.percent).toBe(25);
    expect(focus).not.toHaveProperty("reducedBy");
  });

  it("only counts the claws for skills of an animal form", () => {
    expect(findGain("LunarAssault", "Cold Attunement", passives).percent).toBeCloseTo(
      (25 - 16 / 2) / 1.3,
      2,
    );
    expect(findGain("Comet", "Cold Attunement", passives).percent).toBeCloseTo(25 / 1.06, 2);
  });

  it("says when the tree raises a gain", () => {
    // Shred itself deals physical damage, so only the extra damage is elemental.
    const damage = compare("WolfShred", "Elemental Focus", passives);
    expect(damage.hitPercentDelta).toBeCloseTo((25 * 0.3) / 1.3, 1);
    expect(damage.raisedBy).toHaveLength(3);
    expect(damage).not.toHaveProperty("reducedBy");
  });

  it("only counts bonuses for spells or attacks where they apply", () => {
    // Night's Bite and Left Hand of Darkness
    const spells = collect([56466], { isOwned: true });
    expect(findGain("Comet", "Cold Attunement", spells).percent).toBeCloseTo(25 / 1.12, 2);
    expect(findGain("LunarAssault", "Cold Attunement", spells).percent).toBe(25);
    const attacks = collect([19644], { isOwned: true });
    expect(findGain("Comet", "Cold Attunement", attacks).percent).toBe(25);
    expect(findGain("LunarAssault", "Cold Attunement", attacks).percent).toBeCloseTo(25 / 1.05, 2);
  });

  it("splits a random element evenly", () => {
    const random = {
      ...NOTHING,
      gains: [{ percent: 30, gainedType: "Elemental", reach: "all", forms: [] }],
    } as const;
    const { reducedBy } = findGain("LunarAssault", "Cold Attunement", random);
    expect(reducedBy).toMatchObject([
      { percent: 10, gainedType: "fire" },
      { percent: 10, gainedType: "cold" },
      { percent: 10, gainedType: "lightning" },
    ]);
  });

  it.each(["WolfLunarBlessing", "LunarAssault", "Comet"])(
    "agrees with the variant comparison for %s",
    (skillId) => {
      for (const name of ["Cold Attunement", "Elemental Focus"]) {
        const listed = findGain(skillId, name, passives);
        const compared = compare(skillId, name, passives);
        expect(compared.hitPercentDelta).toBeCloseTo(listed.percent!, 1);
        expect(compared.reducedBy).toEqual(listed.reducedBy);
        expect(compared.raisedBy).toEqual(listed.raisedBy);
      }
    },
  );

  it("changes nothing without a bonus from the tree", () => {
    const rank = (bonuses: PlannedPassiveBonuses | undefined) =>
      exploreCompatibleSupports(
        skills.find(({ id }) => id === "LunarAssault")!,
        "payoff",
        supports,
        {
          skillLevels,
          buildContext: {
            plan: planWith([], { skillId: "LunarAssault" }),
            currentSlotId: "slot",
            passives: bonuses,
          },
        },
      );
    expect(rank(NOTHING)).toEqual(rank(undefined));
  });
});

describe("increased damage from the tree (#287)", () => {
  const increaseOf = (...stats: readonly string[]) => {
    for (const stat of stats) expect(dataset.statEffects, stat).toHaveProperty([stat]);
    const nodes = dataset.nodes.map((node) =>
      node.id === FROZEN_CLAW ? { ...node, stats } : node,
    );
    return collectPlannedPassiveBonuses(
      buildPassiveTreeIndex({ ...dataset, nodes }),
      planWith([FROZEN_CLAW], { isOwned: true }),
      catalog,
    ).attackIncrease;
  };
  /** A buff for all attacks, so the supported skill itself does not matter. */
  const gainOf = (supportName: string, attackIncrease: number) =>
    findGain("Archmage", supportName, { ...NOTHING, attackIncrease });

  it("only counts what every attack has at any time", () => {
    expect(increaseOf("30% increased Damage", "15% increased Attack Damage")).toBe(45);
    expect(increaseOf("30% increased Damage", "30% reduced Damage")).toBe(0);
    expect(
      increaseOf(
        "30% increased Spell Damage",
        "25% increased Melee Damage",
        "20% increased Chaos Damage",
        "25% increased Damage with Two Handed Weapons",
        "25% increased Damage if you've Killed Recently",
        "Minions deal 30% increased Damage",
        "Channelling Skills deal 25% increased Damage",
      ),
    ).toBe(0);
  });

  it("keeps the flat share while the tree gives less than it stands for", () => {
    expect(gainOf("Direstrike II", 0).percent).toBeCloseTo(70 * 0.4 * 0.4, 2);
    expect(gainOf("Direstrike II", 150)).toEqual(gainOf("Direstrike II", 0));
  });

  it("replaces the flat share where the tree alone gives more", () => {
    expect(gainOf("Direstrike II", 200)).toMatchObject({
      percent: 9.333,
      reducedByTreeIncrease: true,
    });
  });

  it("does not touch the damage of minions", () => {
    expect(gainOf("Upwelling II", 400)).toEqual(gainOf("Upwelling II", 0));
  });
});
