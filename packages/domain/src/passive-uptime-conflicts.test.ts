import { describe, expect, it } from "vitest";
import rawSkillLevels from "../../../data/generated/skill-levels.json";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import rawTree from "../../../data/generated/tree.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type { BuildPlan, SkillRole } from "./build-plan-types.js";
import { collectBuildGainBuffs } from "./damage-gain-sources.js";
import type {
  GeneratedSkillLevelsDataset,
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  collectPlannedPassiveBonuses,
  isSupportRelevantNotable,
  type PlannedPassiveBonuses,
} from "./passive-gain-sources.js";
import { buildSkillLevelIndex } from "./skill-levels.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { PREVENTABLE_MECHANICS, analyzeSupportRankingSignals } from "./support-ranking.js";

const dataset = rawTree as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
const supportsByName = new Map(supports.map((support) => [support.name, support]));
const skillLevels = buildSkillLevelIndex(
  rawSkillLevels as unknown as GeneratedSkillLevelsDataset,
);

/** All notables are owned, so any of them can be tested without a route. */
function planWith(names: readonly string[], skillIds: readonly string[], role: SkillRole): BuildPlan {
  const nodeIds = names.map((name) => {
    const node = dataset.nodes.find((entry) => entry.name === name && entry.kind === "notable");
    expect(node, name).toBeDefined();
    return node!.id;
  });
  return {
    ...REFERENCE_WOLF_BUILD,
    focusTags: [],
    meta: { ...REFERENCE_WOLF_BUILD.meta, importedNodeIds: nodeIds },
    skillSlots: skillIds.map((skillId) => ({ id: skillId, role, skillId, variants: [] })),
    passivePlan: {
      marks: nodeIds.sort((a, b) => a - b).map((nodeId) => ({ nodeId, priority: "must" })),
    },
  };
}

function setup(
  names: readonly string[],
  skillIds: readonly string[] = ["WolfLunarBlessing"],
  role: SkillRole = "payoff",
) {
  const plan = planWith(names, skillIds, role);
  const passives = collectPlannedPassiveBonuses(tree, plan, { skills, supports });
  const explore = (
    bonuses?: PlannedPassiveBonuses,
    skillId = skillIds[0]!,
    subset: readonly (typeof supports)[number][] = supports,
  ) =>
    exploreCompatibleSupports(skillsById.get(skillId)!, role, subset, {
      lineage: "include",
      skillLevels,
      buildContext: { plan, currentSlotId: skillId, skillsById, passives: bonuses },
    });
  const find = (supportName: string, bonuses: PlannedPassiveBonuses | undefined = passives) =>
    explore(bonuses, skillIds[0]!, [supportsByName.get(supportName)!])
      .groups.flatMap(({ variants }) => variants)
      .find(({ support }) => support.name === supportName)!;
  return { plan, passives, explore, find };
}

const durationGain = (variant: ReturnType<ReturnType<typeof setup>["find"]>) =>
  variant.gain.areas.find(({ area }) => area === "duration");

describe("uptime from the tree (#288)", () => {
  const COOLDOWN = ["Temporal Mastery", "Limitless Pursuit", "Volatile Catalyst"]; // 16 + 14 + 10 = 40%

  it("lowers what more cooldown recovery adds to Lunar Blessing", () => {
    const { find } = setup(["Temporal Mastery"]);
    const support = "Cooldown Recovery I";
    // Lunar Blessing runs 14.6 of 22 seconds.
    expect(durationGain(find(support))).toMatchObject({
      reason: "buffUptime",
      reducedByTreeUptime: true,
    });
    expect(durationGain(find(support))!.percent).toBeCloseTo(30 / 1.16, 5);
  });

  it("gives nothing once the buff runs all the time", () => {
    const { find } = setup([...COOLDOWN, "Multitasking"]); // 12% more, and 15% duration
    for (const support of ["Cooldown Recovery II", "Prolonged Duration II"]) {
      const variant = find(support);
      expect(durationGain(variant)).toEqual({
        area: "duration",
        reason: "buffUptime",
        percent: 0,
        reducedByTreeUptime: true,
      });
      expect(variant.gain.gainClass).toBe("none");
    }
  });

  it("caps more duration at the cooldown", () => {
    const { find } = setup(COOLDOWN);
    expect(durationGain(find("Prolonged Duration II"))!.percent).toBeCloseTo(
      (22 / 1.4 / 14.6 - 1) * 100,
      5,
    );
  });

  it("does not blame the tree if the buff runs all the time without it (#299)", () => {
    const { find } = setup(COOLDOWN, ["WolfArcticHowl"]);
    for (const support of ["Cooldown Recovery II", "Prolonged Duration II"]) {
      expect(durationGain(find(support)), support).toEqual({
        area: "duration",
        reason: "buffUptime",
        percent: 0,
      });
    }
  });

  it("only extends the base duration", () => {
    const { find } = setup(["Everlasting Bloom"]); // 30%
    expect(durationGain(find("Cooldown Recovery II"))!.percent).toBeCloseTo(
      (22 / (5 * 1.3 + 9.6) - 1) * 100,
      5,
    );
  });

  it("adds up what applies to the skill and leaves out conditions", () => {
    const uptimeOf = (name: string) => setup([name]).passives.uptime;
    expect(uptimeOf("Urgent Call")).toEqual([
      { kind: "cooldownRecovery", percent: 18, skillTypes: ["Warcry"], forms: [] },
    ]);
    expect(uptimeOf("Endlessly Soaring")).toEqual([
      { kind: "duration", percent: 30, skillTypes: ["Shapeshift"], forms: ["Shapeshift"] },
    ]);
    // Per frozen enemy, minions, curses
    for (const name of ["Blessing of the Moon", "Growing Swarm", "Lingering Whispers"]) {
      expect(uptimeOf(name), name).toEqual([]);
    }
  });

  it("counts for buffs of other slots, but not beyond their full value", () => {
    const percentWith = (names: readonly string[]) => {
      const { plan, passives } = setup(names, ["LunarAssault", "WolfLunarBlessing"]);
      return collectBuildGainBuffs(
        { plan, currentSlotId: "LunarAssault", skillsById, passives },
        skillLevels,
      )[0]!.percent;
    };
    expect(percentWith([])).toBeCloseTo((59 * 14.6) / 22, 5);
    expect(percentWith(["Temporal Mastery"])).toBeCloseTo((59 * 14.6 * 1.16) / 22, 5);
    expect(percentWith([...COOLDOWN, "Multitasking"])).toBe(59);
  });

  it("does not touch skills without a buff for the player's damage", () => {
    const { passives, find } = setup(COOLDOWN, ["WolfPounce"]);
    expect(find("Cooldown Recovery I", passives).gain).toEqual(
      find("Cooldown Recovery I", { ...passives, uptime: [] }).gain,
    );
  });
});

describe("conflicts with the tree (#288)", () => {
  const FREEZE = "Perpetual Freeze";

  it("warns that Elemental Focus stops the freezes that a notable builds on", () => {
    const { find, passives } = setup([FREEZE], ["LunarAssault"]);
    const focus = find("Elemental Focus");
    expect(focus.cardDisplay!.rankingReason).toMatchObject({
      kind: "provenConflict",
      code: "supportBlocksTargetOrFocusAilment",
      mechanic: "Freeze",
    });
    expect(focus.cardDisplay!.rankingReason!.passiveNotables?.map(({ en }) => en)).toEqual([FREEZE]);
    expect(focus.cardDisplay).not.toHaveProperty("passiveConflict");
    expect(focus.recommendationScore).toBeLessThan(
      find("Elemental Focus", { ...passives, mechanicUses: [] }).recommendationScore,
    );
  });

  it("names the skill that could freeze if it is a secondary one", () => {
    const { cardDisplay } = setup([FREEZE]).find("Elemental Focus");
    expect(cardDisplay!.rankingReason).toMatchObject({
      kind: "openCondition",
      code: "supportBlocksUncertainTargetAilment",
      mechanic: "Freeze",
      target: { targetKind: "secondary" },
    });
    expect(cardDisplay!.rankingReason!.passiveNotables?.map(({ en }) => en)).toEqual([FREEZE]);
    expect(cardDisplay).not.toHaveProperty("passiveConflict");
  });

  it.each(["HeraldOfIce", "WolfShred"])("does not warn for %s, which cannot freeze", (skillId) => {
    const { find, passives } = setup(["Heavy Frost"], [skillId]);
    expect(passives.mechanicUses).not.toEqual([]);
    expect(find("Elemental Focus")).toEqual(
      find("Elemental Focus", { ...passives, mechanicUses: [] }),
    );
  });

  it("knows notables that need the state without strengthening it", () => {
    const skillIds = ["LunarAssault", "WolfLunarBlessing"];
    for (const name of ["Blessing of the Moon", "Brain Freeze", "Exploit the Elements"]) {
      const { rankingReason } = setup([name], skillIds).find("Elemental Focus").cardDisplay!;
      expect(rankingReason?.passiveNotables?.map(({ en }) => en), name).toEqual([name]);
    }
  });

  it("does not warn if the notable keeps working or protects the player", () => {
    // All ailments, chill on the player, freeze buildup of another weapon
    for (const name of ["Lasting Trauma", "Slippery Ice", "One with the River"]) {
      const { cardDisplay } = setup([name], ["LunarAssault"]).find("Elemental Focus");
      expect(JSON.stringify(cardDisplay), name).not.toContain("passiveNotables");
    }
  });

  it("knows without a build which notables matter", () => {
    const others = dataset.nodes.filter(
      (node) =>
        node.kind === "notable" &&
        !node.ascendancyName &&
        !isSupportRelevantNotable(node, dataset.statEffects),
    );
    expect(others.length).toBeGreaterThan(300);
    const { mechanicUses, uptime } = setup(
      others.map(({ name }) => name).filter((name, i, all) => all.indexOf(name) === i),
    ).passives;
    expect({ mechanicUses, uptime }).toEqual({ mechanicUses: [], uptime: [] });
  });

  it("lists every mechanic that a support prevents", () => {
    for (const support of supports) {
      for (const mechanic of analyzeSupportRankingSignals(support).blockedMechanics) {
        expect(PREVENTABLE_MECHANICS.has(mechanic), `${support.name}: ${mechanic}`).toBe(true);
      }
    }
  });
});
