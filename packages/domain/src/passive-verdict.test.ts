import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  assessPassives,
  buildPassiveConditionContext,
  parsePassiveStatLines,
} from "./passive-fit.js";
import { collectPlannedPassiveBonuses } from "./passive-gain-sources.js";
import { getSentenceText } from "./passive-reach.js";
import { assessSurvival } from "./passive-survival.js";
import {
  PASSIVE_VERDICTS,
  createPassiveVerdicts,
  normalizePassiveQuery,
  searchPassivesByName,
  type PassiveVerdict,
} from "./passive-verdict.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};
const mainNodes = dataset.nodes.filter(
  (node) =>
    !node.ascendancyName && (node.kind === "notable" || node.kind === "keystone"),
);

function judge(buildPlan: BuildPlan, ofTree = tree) {
  const input = { tree: ofTree, buildPlan, catalog };
  const getVerdict = createPassiveVerdicts({
    ...input,
    fits: assessPassives(input).fits,
    survival: assessSurvival(input).fits,
  });
  return {
    getVerdict,
    byName: (name: string): PassiveVerdict =>
      getVerdict(mainNodes.find((node) => node.name === name)!.id)!,
    search: (query: string) =>
      searchPassivesByName(tree, buildPlan.meta.className, query, getVerdict),
  };
}

/** Without the entries by hand, to test how stat lines are read. */
const automaticTree = buildPassiveTreeIndex({ ...dataset, curatedPassives: [] });
const wolf = judge(REFERENCE_WOLF_BUILD);
const bow = judge(REFERENCE_BOW_BUILD);
const noSkills = judge({ ...REFERENCE_WOLF_BUILD, skillSlots: [] });
const noGoals = judge({ ...REFERENCE_WOLF_BUILD, focusTags: [] });
const planWithSkills = (...skillIds: string[]): BuildPlan => ({
  ...REFERENCE_BOW_BUILD,
  skillSlots: skillIds.map((skillId) => ({
    id: `slot-${skillId}`,
    role: "payoff",
    skillId,
    variants: [],
  })),
});
const withSkills = (...skillIds: string[]) => judge(planWithSkills(...skillIds));
/** Chaos damage over time: no hits, no elements, nothing that immobilises. */
const contagion = withSkills("Contagion");
const flameWall = withSkills("FlameWall");

const codes = ({ reasons }: PassiveVerdict) => reasons.map(({ code }) => code);
const paramsOf = ({ reasons }: PassiveVerdict, code: string) =>
  reasons.find((reason) => reason.code === code)?.params;
const handRatedIds = new Set(dataset.curatedPassives!.map(({ nodeId }) => nodeId));
const nameOf = (nodeId: number) => tree.getNodeById(nodeId)!.name;

describe("createPassiveVerdicts", () => {
  it.each([
    // Offense
    ["wolf", wolf, "Spirit of the Wolf", "fits", ["passive.supportsSkills"]],
    ["bow", bow, "Quick Fingers", "fits", ["passive.supportsSkills"]],
    // A selected defensive goal
    ["wolf", wolf, "Defiance", "fits", ["survival.supportsPillar", "survival.matchesGoal"]],
    ["bow", bow, "Blur", "fits", ["survival.supportsPillar", "survival.matchesGoal"]],
    // Only at times
    ["wolf", wolf, "Voracious", "partial", ["passive.supportsSkills", "verdict.atTimes"]],
    // Good defence, but not a goal
    ["wolf", wolf, "Pure Energy", "useful", ["survival.supportsPillar"]],
    ["bow", bow, "Pure Energy", "useful", ["survival.supportsPillar"]],
    // Something is missing
    ["wolf", wolf, "Quick Fingers", "wouldFit", ["passive.missingCondition"]],
    ["bow", bow, "Swift Claw", "wouldFit", ["passive.missingCondition"]],
    ["wolf", wolf, "Fulmination", "wouldFit", ["verdict.needsMechanic"]],
    // Not for this build
    ["wolf", wolf, "Turn the Clock Forward", "noFit", ["verdict.unusedSkills"]],
    ["bow", bow, "Growing Swarm", "noFit", ["verdict.unusedSkills"]],
    // Not understood
    ["wolf", wolf, "Left Ventricle", "unknown", ["verdict.unknown"]],
    ["bow", bow, "Left Ventricle", "unknown", ["verdict.unknown"]],
    // Helps any build (#271)
    ["wolf", wolf, "Wellspring", "useful", ["verdict.improvesUtility", "verdict.openLines"]],
  ] as const)("%s: judges %s as %s", (_build, { byName }, name, kind, expected) => {
    const verdict = byName(name);
    expect(verdict.verdict).toBe(kind);
    expect(codes(verdict)).toEqual(expect.arrayContaining([...expected]));
  });

  it("gives every notable and keystone exactly one verdict with a reason", () => {
    for (const { getVerdict } of [wolf, bow, noSkills, noGoals]) {
      for (const { id } of mainNodes) {
        const verdict = getVerdict(id)!;
        expect(PASSIVE_VERDICTS).toContain(verdict.verdict);
        // Only the entry by hand can say everything.
        if (verdict.verdict !== "wouldFit" || !handRatedIds.has(id)) {
          expect(verdict.reasons.length).toBeGreaterThan(0);
        }
        const names = verdict.reasons.filter(
          ({ code }) =>
            code.startsWith("verdict.unused") || code === "verdict.needsMechanic",
        );
        // "Does not fit" always names what is missing.
        if (verdict.verdict === "noFit") expect(names.length).toBeGreaterThan(0);
        if (codes(verdict).includes("verdict.unknown")) {
          expect(verdict.verdict).toBe("unknown");
        }
      }
    }
  });

  it("judges only notables and keystones of the main tree", () => {
    const ascendancy = dataset.nodes.find((node) => node.ascendancyName)!;
    const small = dataset.nodes.find((node) => !mainNodes.includes(node) && !node.ascendancyName)!;
    expect(wolf.getVerdict(ascendancy.id)).toBeUndefined();
    expect(wolf.getVerdict(small.id)).toBeUndefined();
  });

  it("names what a passive boosts and the build lacks", () => {
    expect(paramsOf(bow.byName("Climate Change"), "verdict.unusedDamage")).toEqual({
      topics: "damage.Cold",
    });
    expect(paramsOf(bow.byName("Admonisher"), "verdict.unusedSkills")).toEqual({
      topics: "skill.warcry",
    });
  });

  it("does not claim a benefit for skills the effect does not reach", () => {
    for (const name of ["Urgent Call", "Bestial Rage"]) {
      expect(bow.byName(name).verdict).toBe("noFit");
    }
    expect(bow.byName("Primed to Explode").verdict).toBe("wouldFit");
    const slots = wolf.byName("Apocalypse").purpose.slotIds;
    expect(slots).toEqual(["slot-herald-of-ice"]);
  });

  it("never misses what only a further skill of a gem brings", () => {
    // Pounce summons wolves.
    const verdict = wolf.byName("Growing Swarm");
    expect(verdict.verdict).toBe("unknown");
    expect(codes(verdict)).toContain("verdict.usableTopics");
  });

  it("keeps the verdict and names a line it does not understand", () => {
    const verdict = wolf.byName("Constricting");
    expect(verdict.verdict).toBe("fits");
    expect(paramsOf(verdict, "verdict.openLines")).toEqual({
      lines: "Debuffs you inflict have 5% increased Slow Magnitude",
    });
  });

  it("states drawbacks and harmed goals next to any verdict", () => {
    const technique = bow.byName("Resolute Technique");
    expect(technique.verdict).toBe("fits");
    expect(technique.drawbackStatIndexes).toEqual([1]);
    expect(wolf.byName("Chaos Inoculation").conflictsWithGoals).toEqual(["Life"]);
    expect(noGoals.byName("Chaos Inoculation").conflictsWithGoals).toEqual([]);
  });

  it("gives both reasons when a passive helps offense and survival", () => {
    expect(codes(wolf.byName("Volcanic Skin"))).toEqual([
      "passive.supportsSkills",
      "survival.supportsPillar",
    ]);
  });

  it("explains locked passives", () => {
    const verdict = wolf.byName("Relinquish Your Life");
    expect(verdict.verdict).toBe("wouldFit");
    expect(paramsOf(verdict, "passive.missingCondition")).toMatchObject({
      kind: "ascendancy",
    });
  });

  it("never rejects anything while the build has no skills", () => {
    const verdicts = mainNodes.map(({ id }) => noSkills.getVerdict(id)!);
    expect(verdicts.map(({ verdict }) => verdict)).not.toContain("noFit");
    expect(codes(noSkills.byName("Spirit of the Wolf"))).toContain(
      "verdict.noSkills",
    );
    expect(noSkills.byName("Defiance").verdict).toBe("fits");
  });

  it("asks for a defensive goal instead of denying one", () => {
    const verdict = noGoals.byName("High Alert");
    expect(verdict.verdict).toBe("partial");
    expect(codes(verdict)).toContain("verdict.noGoals");
    expect(codes(verdict)).not.toContain("verdict.notYourGoal");
  });

  it("tells what a passive is for, even if it does not fit", () => {
    expect(bow.byName("Growing Swarm").purpose.topics).toEqual(["skill.minion"]);
    expect(bow.byName("Pure Energy").purpose.pillars).toEqual(["energyShield"]);
  });
});

describe("generally useful passives (#271)", () => {
  it.each([
    ["Refocus", "mana"],
    ["Beef", "attributes"],
    ["Cautious Concoctions", "flasks"],
    ["Hunter's Talisman", "charms"],
    ["Step Like Mist", "movementSpeed,mana,attributes"],
  ])("%s: names what it improves and no skill", (name, utilities) => {
    for (const { byName } of [wolf, bow, noSkills, noGoals]) {
      const verdict = byName(name);
      expect(verdict.verdict).toBe("useful");
      expect(verdict.reasons).toEqual([
        { code: "verdict.improvesUtility", params: { utilities } },
      ]);
      expect(verdict.purpose.slotIds).toEqual([]);
    }
  });

  it("ranks behind what fits the build and before what nobody can judge", () => {
    expect(PASSIVE_VERDICTS).toEqual([
      "fits",
      "partial",
      "useful",
      "wouldFit",
      "unknown",
      "noFit",
    ]);
  });

  it("names when a passive only helps at times", () => {
    expect(wolf.byName("Marathon Runner").reasons).toEqual([
      {
        code: "verdict.improvesUtility",
        params: { utilities: "movementSpeed", condition: "while Sprinting" },
      },
    ]);
  });

  it("never calls a downside useful", () => {
    for (const { getVerdict } of [wolf, bow, noSkills, noGoals]) {
      for (const { id, name, stats } of mainNodes) {
        const { verdict, drawbackStatIndexes } = getVerdict(id)!;
        if (verdict !== "useful") continue;
        expect(drawbackStatIndexes.length, name).toBeLessThan(stats.length);
      }
    }
    // More Mana for a higher cost: the cost is named.
    const rawMana = wolf.byName("Raw Mana");
    expect(rawMana.verdict).toBe("useful");
    expect(rawMana.drawbackStatIndexes).toEqual([1]);
    // Losing all Mana is no gain of Mana, and neither is paying with Life.
    for (const name of ["Blood Magic", "Eldritch Battery", "Tukohama's Brew"]) {
      expect(wolf.byName(name).verdict, name).toBe("wouldFit");
    }
  });

  it("still names a line that is open", () => {
    const verdict = wolf.byName("Aspiring Genius");
    expect(verdict.verdict).toBe("useful");
    expect(paramsOf(verdict, "verdict.openLines")).toEqual({
      lines: "10% chance to Gain Arcane Surge when you deal a Critical Hit",
    });
  });

  it.each([
    // Flasks and Mana only trigger these effects.
    "Blood of Rage",
    "Archon of the Storm",
    // Presence does nothing by itself.
    "One For All",
  ])("does not claim a benefit: %s", (name) => {
    expect(wolf.byName(name).verdict).toBe("unknown");
  });

  it("only counts stats that the build can use", () => {
    // Pounce marks enemies.
    expect(contagion.byName("Marked Agility").verdict).toBe("noFit");
    expect(wolf.byName("Marked Agility").verdict).toBe("useful");
    expect(wolf.byName("Arcane Remnants").verdict).toBe("noFit");
    // The infusion from the Mana Flask does nothing without a skill that consumes it.
    expect(wolf.byName("Conjurer's Cocktail").verdict).toBe("noFit");
    expect(withSkills("FrostBomb", "IceNova").byName("Conjurer's Cocktail").verdict).toBe("unknown");
    expect(wolf.byName("Efficient Inscriptions").verdict).toBe("noFit");
    expect(codes(wolf.byName("Pyromancer"))).not.toContain("verdict.improvesUtility");
  });

  it("asks for what is missing", () => {
    const needsOracle = { code: "passive.missingCondition", params: { kind: "ascendancy", value: "Oracle" } };
    expect(wolf.byName("Lunar Boon").verdict).toBe("wouldFit");
    expect(wolf.byName("Lunar Boon").reasons).toContainEqual(needsOracle);
    expect(bow.byName("Lunar Boon").verdict).toBe("wouldFit");
    expect(bow.byName("Lunar Boon").reasons).toContainEqual({
      code: "passive.missingCondition",
      params: { kind: "form", value: "Shapeshift" },
    });
  });

  it("keeps what the build lacks as the verdict", () => {
    const verdict = bow.byName("Sturdy Ally");
    expect(verdict.verdict).toBe("noFit");
    expect(codes(verdict)).toEqual(["verdict.unusedSkills", "verdict.improvesUtility"]);
  });

  it("names lasting defence without a goal like the suggestions do (#393)", () => {
    for (const buildPlan of [
      REFERENCE_WOLF_BUILD,
      REFERENCE_BOW_BUILD,
      { ...REFERENCE_WOLF_BUILD, focusTags: [] },
      { ...REFERENCE_WOLF_BUILD, skillSlots: [] },
    ]) {
      const input = { tree, buildPlan, catalog };
      const offense = assessPassives(input).fits;
      const { fits: survival, rankedNodeIds } = assessSurvival(input);
      const getVerdict = createPassiveVerdicts({ ...input, fits: offense, survival });
      let count = 0;
      for (const id of rankedNodeIds) {
        const { status, matchedGoals, conflictsWithGoals } = survival.get(id)!;
        const { verdict, reasons, drawbackStatIndexes } = getVerdict(id)!;
        const helpsSkills = ["fits", "situational"].includes(offense.get(id)!.status);
        const isLasting =
          status === "fits" &&
          matchedGoals.length === 0 &&
          !helpsSkills &&
          drawbackStatIndexes.length + conflictsWithGoals.length === 0;
        // The Archon notable is listed for its defence, but lacks what triggers it.
        if (verdict === "wouldFit") continue;
        expect(verdict === "useful", nameOf(id)).toBe(isLasting);
        if (!isLasting) continue;
        count += 1;
        const given = reasons.map(({ code }) => code);
        expect(given).toContain("survival.supportsPillar");
        expect(given).not.toContain("verdict.notYourGoal");
        expect(given).not.toContain("verdict.noGoals");
      }
      expect(count).toBeGreaterThan(40);
    }
  });

  it("keeps the verdict if the defence also helps skills, costs something or only works at times", () => {
    expect(wolf.byName("Distant Dreamer").verdict).toBe("fits");
    expect(wolf.byName("Unyielding").verdict).toBe("partial");
    expect(wolf.byName("Self Immolation").verdict).toBe("partial");
    expect(wolf.byName("Steadfast Resolve").verdict).toBe("partial");
  });

  it("keeps other general stats out of the suggestions", () => {
    for (const [buildPlan, { getVerdict }] of [
      [REFERENCE_WOLF_BUILD, wolf],
      [REFERENCE_BOW_BUILD, bow],
    ] as const) {
      const input = { tree, buildPlan, catalog };
      const offense = assessPassives(input).fits;
      const survival = assessSurvival(input).fits;
      const useful = mainNodes.filter(({ id }) => {
        const { verdict, reasons } = getVerdict(id)!;
        return verdict === "useful" && reasons[0]!.code === "verdict.improvesUtility";
      });
      expect(useful.length).toBeGreaterThan(40);
      for (const { id, name } of useful) {
        for (const { status } of [offense.get(id)!, survival.get(id)!]) {
          expect(["noFit", "unknown"], name).toContain(status);
        }
      }
    }
  });

  it("gives the search a fixed order", () => {
    const names = wolf.search("ma").map(nameOf);
    expect(wolf.search("ma").map(nameOf)).toEqual(names);
    const ranks = wolf
      .search("ma")
      .filter((id) => nameOf(id).toLowerCase().startsWith("ma"))
      .map((id) => [PASSIVE_VERDICTS.indexOf(wolf.getVerdict(id)!.verdict), id] as const);
    expect(ranks).toEqual([...ranks].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
  });
});

describe("effects that are easy to misread (#268)", () => {
  it.each([
    // The resistance is the enemy's, not the player's.
    ["wolf", wolf, "Dimensional Weakspot", "fits", ["passive.supportsSkills"]],
    ["bow", bow, "Dimensional Weakspot", "fits", ["passive.supportsSkills"]],
    ["contagion", contagion, "Dimensional Weakspot", "noFit", ["verdict.unusedDamage"]],
    ["bow", bow, "Heavy Frost", "wouldFit", ["verdict.needsMechanic"]],
    // Freezing immobilises, too.
    ["wolf", wolf, "Lockdown", "fits", ["passive.supportsSkills"]],
    ["wolf", wolf, "Spirit of the Bear", "fits", ["passive.supportsSkills"]],
    ["contagion", contagion, "Lockdown", "wouldFit", ["verdict.needsMechanic"]],
    // Skill levels
    ["wolf", wolf, "Endless Blizzard", "fits", ["passive.supportsSkills"]],
    ["bow", bow, "Endless Blizzard", "noFit", ["verdict.unusedDamage"]],
    ["contagion", contagion, "Dark Entries", "fits", ["passive.supportsSkills"]],
    // Other wordings of known effects
    ["flame wall", flameWall, "Burnout", "fits", ["passive.supportsSkills"]],
    ["wolf", wolf, "Burnout", "noFit", ["verdict.unusedMechanics"]],
    ["flame wall", flameWall, "Immolation", "fits", ["passive.supportsSkills"]],
    ["wolf", wolf, "Breaking Point", "fits", ["passive.supportsSkills"]],
    ["bow", bow, "General Electric", "fits", ["passive.supportsSkills"]],
    ["wolf", wolf, "Master of Hexes", "noFit", ["verdict.unusedMechanics"]],
    // Needs a totem, no matter when it was summoned
    ["wolf", wolf, "Ancestral Alacrity", "wouldFit", ["passive.missingCondition"]],
  ] as const)("%s: judges %s as %s", (_build, { byName }, name, kind, expected) => {
    const verdict = byName(name);
    expect(verdict.verdict).toBe(kind);
    expect(codes(verdict)).toEqual(expect.arrayContaining([...expected]));
  });

  it("raises only the levels of skills of that kind", () => {
    expect(wolf.byName("Endless Blizzard").purpose.slotIds).toEqual([
      "slot-lunar-assault",
      "slot-arctic-howl",
      "slot-shred",
      "slot-herald-of-ice",
    ]);
  });

  it("names every mechanic that would immobilise", () => {
    expect(paramsOf(contagion.byName("Lockdown"), "verdict.needsMechanic")).toEqual({
      topics: "mechanic.Electrocute,mechanic.Freeze,mechanic.Pin,mechanic.Stun",
    });
  });

  it.each(["EnervatingNova", "ElectrocutingArrow", "ShockGrenade"])(
    "counts electrocuting with %s as immobilising",
    (skillId) => {
      const lockdown = withSkills(skillId).byName("Lockdown");
      expect(lockdown.verdict).toBe("fits");
      expect(lockdown.enemyStates).toEqual([
        {
          value: "Immobilised",
          statIndexes: [0],
          sources: [{ mechanic: "Electrocute", slotIds: [`slot-${skillId}`] }],
        },
      ]);
    },
  );

  it("does not demand electrocution for a passive that enables it", () => {
    expect(bow.byName("Coursing Energy").verdict).toBe("wouldFit");
  });

  it("needs only one of the mechanics a line boosts", () => {
    // "Duration of Ignite, Shock and Chill": the wolf only chills.
    expect(wolf.byName("Exploit").purpose.slotIds).toContain("slot-lunar-assault");
  });

  it("does not put a passive for all ailments into the combo of one of them", () => {
    // "Magnitude of Ailments you inflict against Marked Enemies" belongs to the mark.
    expect(paramsOf(wolf.byName("The Noble Wolf"), "passive.supportsCombo")).toEqual({
      mechanic: "Mark",
    });
  });

  it("does not count a weakened effect as a benefit", () => {
    // "20% reduced Magnitude of Poison you inflict", "20% reduced Poison Duration"
    for (const [name, statIndex] of [["Stacking Toxins", 1], ["Building Toxins", 0]] as const) {
      expect(wolf.byName(name).drawbackStatIndexes).toContain(statIndex);
    }
  });

  it("offers what the search recommends", () => {
    const input = { tree, buildPlan: REFERENCE_WOLF_BUILD, catalog };
    const offered = assessPassives(input).groups.flatMap(({ nodeIds }) =>
      nodeIds.map(nameOf),
    );
    expect(offered).toEqual(
      expect.arrayContaining([
        "Dimensional Weakspot",
        "Lockdown",
        "Spirit of the Bear",
        "Endless Blizzard",
        "Breaking Point",
      ]),
    );
    expect(offered).not.toContain("Resonance");
  });
});

describe("states of the enemy (#278)", () => {
  const freeze = {
    mechanic: "Freeze",
    slotIds: ["slot-lunar-assault", "slot-arctic-howl"],
  };

  it.each([
    ["Spirit of the Bear", "Immobilised", [0], freeze],
    ["Lockdown", "Immobilised", [0], freeze],
    ["Thin Ice", "Freeze", [1], freeze],
    ["Sigil of Ice", "Chill", [0], { mechanic: "Chill", slotIds: ["slot-lunar-assault"] }],
    ["Marked for Sickness", "Mark", [1], { mechanic: "Mark", slotIds: ["slot-pounce"] }],
  ])("%s: names the state, the stat lines, and the skills", (name, value, statIndexes, source) => {
    expect(wolf.byName(name).enemyStates).toEqual([
      { value, statIndexes, sources: [source] },
    ]);
  });

  it("stays silent without a state or if the build cannot cause it", () => {
    expect(wolf.byName("Spirit of the Wolf").enemyStates).toEqual([]);
    expect(contagion.byName("Lockdown").enemyStates).toEqual([]);
  });

  it.each([
    ["wolf", REFERENCE_WOLF_BUILD, wolf],
    ["bow", REFERENCE_BOW_BUILD, bow],
  ] as const)("%s: suggestions and search explain the same", (_name, buildPlan, { getVerdict }) => {
    const { fits, groups } = assessPassives({ tree, buildPlan, catalog });
    const explained = groups
      .flatMap(({ nodeIds }) => nodeIds)
      .filter((nodeId) => fits.get(nodeId)!.enemyStates.length > 0);
    expect(explained.length).toBeGreaterThan(0);
    for (const nodeId of explained) {
      expect(getVerdict(nodeId)!.enemyStates, nameOf(nodeId)).toEqual(
        fits.get(nodeId)!.enemyStates,
      );
    }
  });
});

describe("skills a suggestion names (#258)", () => {
  const suggest = (buildPlan: BuildPlan, ofTree = tree) => {
    const { fits } = assessPassives({ tree: ofTree, buildPlan, catalog });
    return (name: string) => {
      const { status, benefits } = fits.get(
        mainNodes.find((node) => node.name === name)!.id,
      )!;
      return { status, slotIds: [...new Set(benefits.map((b) => b.slotId))] };
    };
  };
  const planOf = (...skillIds: string[]): BuildPlan => ({
    ...REFERENCE_BOW_BUILD,
    skillSlots: skillIds.map((skillId) => ({
      id: skillId,
      role: "payoff",
      skillId,
      variants: [],
    })),
  });
  const none = { status: "noFit", slotIds: [] };
  const suggestWolf = suggest(REFERENCE_WOLF_BUILD);
  const suggestBow = suggest(REFERENCE_BOW_BUILD);

  it("names no skill that the effect does not reach", () => {
    for (const name of ["Urgent Call", "Admonisher", "Bestial Rage", "Primed to Explode"]) {
      expect(suggestBow(name), name).toEqual(none);
    }
    expect(suggestWolf("Primed to Explode")).toEqual(none);
    expect(suggestWolf("Urgent Call").slotIds).toEqual(["slot-arctic-howl"]);
    expect(suggestWolf("Apocalypse")).toEqual({
      status: "fits",
      slotIds: ["slot-herald-of-ice"],
    });
    expect(suggestBow("Apocalypse").slotIds).toEqual(["slot-herald-of-thunder"]);
  });

  it.each(["Grip of Evil", "Warlord Leader", "Relentless Fallen"])(
    "%s: counts the wolves that Pounce summons",
    (name) => {
      expect(suggestWolf(name)).toEqual({ status: "fits", slotIds: ["slot-pounce"] });
      expect(suggestBow(name)).toEqual(none);
    },
  );

  it("does not promise the wolves what they cannot use", () => {
    // Cooldowns, Command Skills, Rage, Offerings, and Companions
    for (const name of [
      "Growing Swarm",
      "Mentorship",
      "Commanding Rage",
      "Lust for Sacrifice",
      "Sic 'Em",
    ]) {
      expect(suggestWolf(name), name).toEqual(none);
    }
  });

  it("leaves arrows to skills with a bow", () => {
    // Shred has projectiles, but no arrows.
    expect(suggestWolf("Pierce the Heart").status).toBe("wouldFit");
    expect(suggestBow("Pierce the Heart")).toEqual({
      status: "fits",
      slotIds: ["slot-lightning-arrow", "slot-lightning-rod"],
    });
  });

  it("applies a heading to every line below it", () => {
    // "Skills used by Overgrown Totems have:" ... "Slams have 25% chance to cause ..."
    expect(suggestWolf("Tawhoa's Overgrowth")).toEqual(none);
    expect(
      suggest(planOf("ShockwaveTotem"), automaticTree)("Tawhoa's Overgrowth").slotIds,
    ).toEqual(["ShockwaveTotem"]);
    // "Traps Triggered by breaking Stealth grant bonuses ...:"
    expect(suggestWolf("Careful Planning")).toEqual(none);
    expect(paramsOf(wolf.byName("Careful Planning"), "verdict.unusedSkills")).toEqual({
      topics: "skill.trap",
    });
  });

  it("counts further skills of a gem on their own", () => {
    // The bolts cover an area, the ammunition does not.
    expect(suggest(planOf("IceShards"))("Colossal Weapon").slotIds).toEqual(["IceShards"]);
    // Shred is no area skill, but its Ice Fragments are.
    expect(suggestWolf("Colossal Weapon").slotIds).toContain("slot-shred");
  });

  it("lets another skill take care of the circumstances", () => {
    // "... while you have a Totem"
    expect(suggest(planOf("FlameEffigy", "Fireball"))("Valako's Tempest")).toEqual({
      status: "fits",
      slotIds: ["FlameEffigy", "Fireball"],
    });
    // "Gain 1 Rage on Melee Hit", and Rage helps every physical skill.
    expect(
      suggest(planOf("WolfCrossSlash", "LightningArrow"))("Bestial Rage").slotIds,
    ).toContain("LightningArrow");
    // "Skills that have consumed a Frenzy Charge ..." must do it themselves.
    expect(suggestBow("Viridi's Will").slotIds).not.toContain("slot-lightning-arrow");
  });

  it("offers a spell without damage a larger area, but no Spell Damage", () => {
    const suggestSigil = suggest(planOf("SigilOfPower"));
    // "Spell Skills have 15% increased Area of Effect"
    expect(suggestSigil("Reverberation").slotIds).toEqual(["SigilOfPower"]);
    // "20% increased Spell Area Damage"
    expect(suggestSigil("Repulsion")).toEqual(none);
  });

  it.each([
    [
      "Deafening Cries",
      ["slot-arctic-howl"],
      ["slot-lunar-assault", "slot-shred", "slot-cross-slash", "slot-pounce", "slot-herald-of-ice"],
      "for each time you've Warcried Recently",
    ],
    [
      "Encompassing Domain",
      ["slot-lunar-assault", "slot-shred", "slot-cross-slash", "slot-pounce", "slot-herald-of-ice"],
      ["slot-arctic-howl"],
      "if you have Stunned an Enemy Recently",
    ],
    [
      "Honed Blade",
      ["slot-lunar-assault", "slot-shred", "slot-cross-slash", "slot-pounce"],
      ["slot-herald-of-ice"],
      "against Rare and Unique Enemies",
    ],
  ])("%s: also names the skills it only helps at times (#296)", (name, always, atTimes, condition) => {
    const { slotIds } = suggestWolf(name);
    expect([...slotIds].sort()).toEqual([...always].sort());
    const { fits } = assessPassives({ tree, buildPlan: REFERENCE_WOLF_BUILD, catalog });
    const { nodeId } = wolf.byName(name);
    for (const { reasons } of [fits.get(nodeId)!, wolf.byName(name)]) {
      expect(reasons.filter(({ code }) => code === "passive.alsoAtTimes")).toEqual([
        { code: "passive.alsoAtTimes", params: { slotIds: atTimes.join(), condition } },
      ]);
    }
  });

  describe("conditions on the cards (#301)", () => {
    const wolfInput = { tree, buildPlan: REFERENCE_WOLF_BUILD, catalog };
    const offense = assessPassives(wolfInput).fits;
    const survival = assessSurvival(wolfInput).fits;

    it.each([
      ["Coming Calamity", offense, "while affected by Herald of Ice"],
      ["Lucky Rabbit Foot", offense, "while you have an active Charm"],
      ["Giantslayer", offense, "against Rare and Unique Enemies"],
      ["Dynamism", offense, "if you've Triggered a Skill Recently"],
      ["Shockwaves", offense, "if you've Stunned an Enemy with a Two Handed Melee Weapon Recently"],
      ["Adaptive Skin", survival, "you have been Hit with Recently"],
      ["Stand Ground", survival, "while affected by any Damaging Ailment"],
      ["Escape Strategy", survival, "if you have been Hit Recently"],
    ])("%s: quotes the whole condition", (name, fits, condition) => {
      const { reasons } = fits.get(wolf.byName(name).nodeId)!;
      expect(reasons.find(({ code }) => code.endsWith(".situational"))?.params).toEqual({
        condition,
      });
    });

    it("joins a sentence that the data splits over two lines", () => {
      const { stats } = tree.getNodeById(wolf.byName("Lavianga's Brew").nodeId)!;
      const sentence =
        "30% increased Mana Cost Efficiency of Attacks if you've used a Mana Flask in the past 8 seconds";
      expect([0, 1].map((index) => getSentenceText(stats, index))).toEqual([sentence, sentence]);
    });

    it("quotes the line that helps the skills of the build", () => {
      const { fits } = assessPassives({ ...wolfInput, buildPlan: REFERENCE_BOW_BUILD });
      expect(
        fits
          .get(wolf.byName("Coming Calamity").nodeId)!
          .reasons.find(({ code }) => code === "passive.situational")?.params,
      ).toEqual({ condition: "while affected by Herald of Thunder" });
    });

    it.each([
      ["wolf", REFERENCE_WOLF_BUILD],
      ["bow", REFERENCE_BOW_BUILD],
      ["totem", planOf("ArtilleryBallista", "FlameEffigy", "Fireball", "InfernallCry")],
    ])("%s: quotes the same as the search", (_name, buildPlan) => {
      const input = { tree, buildPlan, catalog };
      const { getVerdict } = judge(buildPlan);
      let checked = 0;
      for (const { fits } of [assessPassives(input), assessSurvival(input)]) {
        for (const { nodeId, reasons } of fits.values()) {
          const reason = reasons.find(({ code }) => code.endsWith(".situational"));
          if (!reason) continue;
          checked += 1;
          expect(getVerdict(nodeId)!.reasons, nameOf(nodeId)).toContainEqual({
            code: "verdict.atTimes",
            params: reason.params,
          });
        }
      }
      expect(checked).toBeGreaterThan(50);
    });
  });

  it("Adaptive Skin: raises the player's resistances, not damage (#307)", () => {
    const { nodeId } = wolf.byName("Adaptive Skin");
    for (const [buildPlan, { byName }] of [
      [REFERENCE_WOLF_BUILD, wolf],
      [REFERENCE_BOW_BUILD, bow],
    ] as const) {
      const input = { tree, buildPlan, catalog };
      expect(assessPassives(input).fits.get(nodeId)).toMatchObject({
        status: "noFit",
        benefits: [],
      });
      expect(assessSurvival(input).fits.get(nodeId)).toMatchObject({
        status: "situational",
        pillars: ["resistance"],
      });
      const verdict = byName("Adaptive Skin");
      expect(verdict.verdict).toBe("partial");
      expect(verdict.purpose).toEqual({ slotIds: [], pillars: ["resistance"], topics: [], boosts: [] });
      expect(paramsOf(verdict, "verdict.atTimes")).toEqual({
        condition: "you have been Hit with Recently",
      });
    }
  });

  it("Crystalline Resistance: raises resistances if the build has the gems (#314)", () => {
    const { nodeId } = wolf.byName("Crystalline Resistance");
    for (const [buildPlan, { byName }] of [
      [REFERENCE_WOLF_BUILD, wolf],
      [REFERENCE_BOW_BUILD, bow],
    ] as const) {
      const input = { tree, buildPlan, catalog };
      const survival = assessSurvival(input);
      expect(survival.fits.get(nodeId)).toMatchObject({
        status: "wouldFit",
        pillars: ["resistance"],
        conditions: [{ kind: "state", state: "open" }],
      });
      expect(survival.rankedNodeIds).not.toContain(nodeId);
      const verdict = byName("Crystalline Resistance");
      expect(verdict.verdict).toBe("wouldFit");
      expect(verdict.purpose).toEqual({ slotIds: [], pillars: ["resistance"], topics: [], boosts: [] });
      expect(paramsOf(verdict, "verdict.dependsOn")).toEqual({
        condition: "if you have at least 5 Red, Green and Blue Support Gems Socketed",
      });
    }
  });

  it("still counts lower enemy resistances as damage (#307)", () => {
    // "Damage Penetrates 15% Cold Resistance"
    const { slotIds } = suggestWolf("Piercing Ice");
    expect(slotIds.length).toBeGreaterThan(0);
    expect(wolf.byName("Piercing Ice").purpose).toMatchObject({ slotIds, pillars: [] });
  });

  describe("Empowered Attacks (#293)", () => {
    const WOLF_ATTACKS = [
      "slot-lunar-assault",
      "slot-shred",
      "slot-cross-slash",
      "slot-pounce",
    ];
    const BOW_ATTACKS = ["slot-lightning-arrow", "slot-lightning-rod"];

    it.each(["Crushing Fear", "Explosive Empowerment", "Bravado", "Hail", "Cremating Cries"])(
      "%s: names the attacks that Arctic Howl or Barrage empowers",
      (name) => {
        expect(suggestWolf(name)).toEqual({ status: "situational", slotIds: WOLF_ATTACKS });
        expect(suggestBow(name)).toEqual({ status: "situational", slotIds: BOW_ATTACKS });
        for (const { byName } of [wolf, bow]) {
          expect(byName(name).verdict).toBe("partial");
          expect(paramsOf(byName(name), "verdict.atTimes")).toEqual({
            condition: "Empowered Attacks",
          });
        }
      },
    );

    it("tells apart what always helps and what only helps empowered attacks", () => {
      expect(suggestBow("Bolstering Yell")).toEqual({
        status: "situational",
        slotIds: BOW_ATTACKS,
      });
      // "Warcry Skills have 30% increased Area of Effect"
      expect(suggestWolf("Bolstering Yell")).toEqual({
        status: "fits",
        slotIds: ["slot-arctic-howl"],
      });
      expect(
        paramsOf(wolf.byName("Bolstering Yell"), "passive.alsoAtTimes"),
      ).toEqual({ slotIds: WOLF_ATTACKS.join(), condition: "Empowered Attacks" });
    });

    it.each([
      ["no such skill", planOf("WolfShred")],
      ["one for spells", planOf("WolfShred", "Unleash")],
    ])("%s: says what is missing", (_name, plan) => {
      const { byName } = judge(plan);
      for (const name of ["Crushing Fear", "Explosive Empowerment", "Bravado", "Bolstering Yell", "Hail"]) {
        expect(suggest(plan)(name), name).toEqual({ status: "wouldFit", slotIds: ["WolfShred"] });
        expect(byName(name).verdict, name).toBe("wouldFit");
        expect(paramsOf(byName(name), "passive.missingCondition"), name).toEqual({
          kind: "state",
          value: "Empowered Attacks",
        });
      }
    });

    it("does not credit the skill that empowers", () => {
      // "Fissures created by Empowered Attacks ...": nobody knows which attacks create them.
      expect(suggestWolf("Despoliation").slotIds).toEqual([]);
      expect(suggest(planOf("Unleash", "Fireball"))("Hail")).toEqual(none);
    });
  });

  describe("conditions in the second line of a sentence (#306)", () => {
    const grenades = planOf("ExplosiveGrenade", "Fireball");

    it("suggests Demolitionist only for builds with grenades", () => {
      for (const [build, suggestion] of [
        [wolf, suggestWolf("Demolitionist")],
        [bow, suggestBow("Demolitionist")],
      ] as const) {
        expect(suggestion).toEqual(none);
        expect(build.byName("Demolitionist").verdict).toBe("noFit");
        expect(paramsOf(build.byName("Demolitionist"), "verdict.unusedSkills")).toEqual({
          topics: "skill.grenade",
        });
      }
    });

    it("counts Demolitionist at times for every skill of a build with grenades", () => {
      const condition = "for every different Grenade fired in the past 8 seconds";
      expect(suggest(grenades)("Demolitionist")).toEqual({
        status: "situational",
        slotIds: ["ExplosiveGrenade", "Fireball"],
      });
      const { byName } = judge(grenades);
      const { fits } = assessPassives({ tree, buildPlan: grenades, catalog });
      const verdict = byName("Demolitionist");
      expect(verdict.verdict).toBe("partial");
      expect(paramsOf(verdict, "verdict.atTimes")).toEqual({ condition });
      expect(
        fits
          .get(verdict.nodeId)!
          .reasons.find(({ code }) => code === "passive.situational")?.params,
      ).toEqual({ condition });
    });

    it.each([
      ["Lavianga's Brew", ["in the past 8 seconds"]],
      ["Distilled Power", ["in the past 8 seconds"]],
      ["Fortified Flask", ["in the past 8 seconds"]],
      ["Reusable Ammunition", ["Crossbow", "recently"]],
    ])("%s: reads the condition as a whole", (name, values) => {
      const { nodeId } = wolf.byName(name);
      const { fits } = assessPassives({
        tree: automaticTree,
        buildPlan: REFERENCE_WOLF_BUILD,
        catalog,
      });
      // No "if you've" that ends with the line and stays unexplained.
      expect(fits.get(nodeId)!.conditions.map(({ value }) => value)).toEqual(values);
    });

    it("Sniper: helps arrows as one sentence, and no other weapon (#326)", () => {
      const { nodeId } = wolf.byName("Sniper");
      const { stats } = tree.getNodeById(nodeId)!;
      const fitOf = (buildPlan: BuildPlan) =>
        assessPassives({ tree, buildPlan, catalog }).fits.get(nodeId)!;
      const bowFit = fitOf(REFERENCE_BOW_BUILD);
      expect(bowFit.status).toBe("fits");
      expect(new Set(bowFit.benefits.map(({ statIndex }) => statIndex))).toEqual(new Set([0]));
      expect(bowFit.conditions).toEqual([{ kind: "weapon", value: "Bow", state: "met" }]);
      expect(fitOf(planOf("ExplosiveGrenade", "Fireball")).status).toBe("wouldFit");
      expect(getSentenceText(stats, 1)).toBe(stats.join(" "));
    });

    it("keeps the condition of Demolitionist out of the lasting extra damage (#326)", () => {
      const buildPlan = {
        ...grenades,
        meta: { ...grenades.meta, importedNodeIds: [wolf.byName("Demolitionist").nodeId] },
      };
      expect(collectPlannedPassiveBonuses(tree, buildPlan, catalog).gains).toEqual([]);
    });

    it("keeps the lines below a heading apart", () => {
      const { nodeId } = wolf.byName("Wildsurge Incantation");
      const node = tree.getNodeById(nodeId)!;
      const context = buildPassiveConditionContext(REFERENCE_WOLF_BUILD, catalog, tree);
      expect(parsePassiveStatLines(node.stats, context).map(({ raw }) => raw)).toEqual(
        node.stats,
      );
    });
  });

  it.each([
    ["wolf", REFERENCE_WOLF_BUILD],
    ["bow", REFERENCE_BOW_BUILD],
    ["totem", planOf("ArtilleryBallista", "FlameEffigy", "Fireball", "InfernallCry")],
    ["minion", planOf("SkeletalReaver", "WolfPack", "BoneOffering", "Contagion")],
    ["grenade", planOf("ExplosiveGrenade", "Fireball")],
  ])("%s: never contradicts the search", (_name, buildPlan) => {
    const { fits } = assessPassives({ tree, buildPlan, catalog });
    const survival = assessSurvival({ tree, buildPlan, catalog }).fits;
    const { getVerdict } = judge(buildPlan);
    for (const { nodeId, status, benefits } of fits.values()) {
      const { verdict, purpose } = getVerdict(nodeId)!;
      const name = nameOf(nodeId);
      expect(purpose.slotIds, name).toEqual([...new Set(benefits.map((b) => b.slotId))]);
      if (status === "fits") expect(verdict, name).toBe("fits");
      if (status === "situational") expect(["fits", "partial"], name).toContain(verdict);
      if (!handRatedIds.has(nodeId)) continue;
      // Entries by hand decide for both sides alone, so each verdict has one place (#272).
      const statuses = [status, survival.get(nodeId)!.status];
      const isOffered = statuses.some((own) => own === "fits" || own === "situational");
      expect(isOffered, name).toBe(["fits", "partial", "useful"].includes(verdict));
      expect(!isOffered && statuses.includes("wouldFit"), name).toBe(verdict === "wouldFit");
    }
  });
});

describe("searchPassivesByName", () => {
  it("treats blank input as no search", () => {
    expect(normalizePassiveQuery("  \t ")).toBe("");
    expect(wolf.search("")).toEqual([]);
    expect(wolf.search("   ")).toEqual([]);
  });

  it("finds a Flask notable by its English and its German name (#436)", () => {
    const names = (query: string) =>
      wolf.search(query).map((nodeId) => dataset.nodes.find((node) => node.id === nodeId)?.name);
    expect(names("Flask")).toContain("Fortified Flask");
    expect(names("Fläschchen")).toContain("Fortified Flask");
  });

  it("ignores case, extra spaces, and the kind of apostrophe", () => {
    const expected = wolf.search("Kaom's Blessing");
    expect(expected).toHaveLength(1);
    expect(wolf.search("  kaom’s   BLESSING ")).toEqual(expected);
  });

  it("finds German and English names", () => {
    const node = mainNodes.find(
      ({ name, localizedName }) =>
        localizedName?.de && localizedName.de !== name && name === "Defiance",
    )!;
    expect(wolf.search(node.localizedName!.de!)).toContain(node.id);
    expect(wolf.search("defiance")).toContain(node.id);
  });

  it("searches neither effects nor small or ascendancy passives", () => {
    expect(wolf.search("increased")).toEqual([]);
    const allowed = new Set(mainNodes.map(({ id }) => id));
    expect(wolf.search("a").every((id) => allowed.has(id))).toBe(true);
  });

  it("uses the name the own class sees", () => {
    expect(wolf.search("Natural Essence")).toEqual([5777]);
    expect(wolf.search("Deadly Swarm")).toEqual([]);
    expect(bow.search("Deadly Swarm")).toEqual([5777]);
  });

  it("lists exact names first, then beginnings, then the rest", () => {
    expect(nameOf(bow.search("blur")[0]!)).toBe("Blur");
    for (const query of ["sp", "storm", "st"]) {
      const names = bow.search(query).map((id) => {
        const node = tree.getNodeById(id)!;
        return [node.name, node.localizedName?.de ?? ""].some((name) =>
          name.toLowerCase().startsWith(query),
        );
      });
      expect(names.lastIndexOf(true)).toBeLessThan(
        names.includes(false) ? names.indexOf(false) : names.length,
      );
    }
  });

  it("shows both passives with the same name, the better verdict first", () => {
    for (const name of ["Devastation", "Strike True"]) {
      const ids = wolf.search(name).filter((id) => nameOf(id) === name);
      expect(ids).toHaveLength(2);
      const [first, second] = ids.map((id) =>
        PASSIVE_VERDICTS.indexOf(wolf.getVerdict(id)!.verdict),
      );
      expect(first! < second! || (first === second && ids[0]! < ids[1]!)).toBe(true);
    }
  });
});

describe("drawbacks (#259)", () => {
  it.each([
    ["wolf", REFERENCE_WOLF_BUILD],
    ["bow", REFERENCE_BOW_BUILD],
  ] as const)("are the same in the suggestions and in the search (%s)", (_, buildPlan) => {
    const input = { tree, buildPlan, catalog };
    const offense = assessPassives(input).fits;
    const survival = assessSurvival(input).fits;
    const getVerdict = createPassiveVerdicts({ ...input, fits: offense, survival });
    let found = 0;
    for (const { id, name } of mainNodes) {
      const verdict = getVerdict(id);
      if (!verdict) continue;
      expect(offense.get(id)?.drawbacks, name).toEqual(verdict.drawbackStatIndexes);
      expect(survival.get(id)?.drawbacks, name).toEqual(verdict.drawbackStatIndexes);
      found += verdict.drawbackStatIndexes.length;
    }
    expect(found).toBeGreaterThan(50);
  });

  it("include lines that go on in lower case below a heading", () => {
    // "Storm and Plant Spells:" ... "have 75% less duration"
    expect(wolf.byName("Wildsurge Incantation").drawbackStatIndexes).toEqual([3]);
  });
});

describe("topics such as traps, Remnants, and Glory (#270)", () => {
  /** [notable, topic, skills that use it, verdict with them, slots it then names] */
  it.each<[string, string, string[], PassiveVerdict["verdict"], string[]]>([
    ["Clever Construction", "trap", ["FireTrap"], "fits", ["FireTrap"]],
    ["Engineering Enigma", "trap", ["Contagion", "PoisonTrap"], "fits", ["PoisonTrap"]],
    ["Efficient Contraptions", "hazard", ["BonespearField"], "fits", ["BonespearField"]],
    ["Pefected Priming", "hazard", ["BonespearField"], "fits", ["BonespearField"]],
    ["Escalating Mayhem", "hazard", ["BonespearField"], "partial", ["BonespearField"]],
    ["Repeating Explosives", "grenade", ["ExplosiveGrenade"], "fits", ["ExplosiveGrenade"]],
    ["Volatile Grenades", "grenade", ["ExplosiveGrenade"], "unknown", []],
    ["Remnant Attraction", "remnant", ["FrostBomb"], "fits", ["FrostBomb"]],
    ["Vigorous Remnants", "remnant", ["FrostBomb"], "partial", []],
    ["Oath of the Brotherhood", "remnant", ["ManaRemnants"], "fits", ["ManaRemnants"]],
    // A stronger Remnant still grants one infusion.
    ["Oath of the Brotherhood", "remnant", ["FrostBomb"], "unknown", []],
    ["Infused Limits", "infusion", ["FrostBomb", "IceNova"], "fits", ["IceNova"]],
    ["Everlasting Infusions", "infusion", ["SiphonElements", "Arc"], "fits", ["Arc"]],
    ["Infusing Power", "infusion", ["LivingBombPlayer", "Comet"], "fits", ["Comet"]],
    // Comet consumes Fire, Frost Bomb creates Cold.
    ["Infused Limits", "infusion", ["FrostBomb", "Comet"], "unknown", []],
    ["Elemental Equilibrium", "infusion", ["FrostBomb", "IceNova"], "wouldFit", []],
    ["Frozen Limit", "coldInfusion", ["FrostBomb", "IceNova"], "fits", ["IceNova"]],
    ["Infernal Limit", "fireInfusion", ["LivingBombPlayer", "Comet"], "fits", ["Comet"]],
    ["Shocking Limit", "lightningInfusion", ["OrbOfStorms", "Arc"], "fits", ["Arc"]],
    ["Everlasting Glory", "glory", ["HammerOfTheGods"], "fits", ["HammerOfTheGods"]],
    ["Everlasting Glory", "glory", ["WarBanner"], "fits", ["WarBanner"]],
    ["Glorious Anticipation", "glory", ["Apocalypse"], "partial", ["Apocalypse"]],
    ["Devastation", "fissure", ["GlacialCascade"], "fits", ["GlacialCascade"]],
    ["Proliferating Weeds", "fissure", ["Entangle"], "fits", ["Entangle"]],
    // These fissures have no Limit.
    ["Proliferating Weeds", "fissure", ["GlacialCascade"], "unknown", []],
    ["Cataclysm", "moltenFissure", ["VolcanicFissure"], "fits", ["VolcanicFissure"]],
    ["Substitution", "shade", ["ShadowstepReservation"], "fits", ["ShadowstepReservation"]],
    ["Veil Beyond Death", "shade", ["ShadowstepReservation"], "unknown", []],
    ["A Debt to Darkness", "darkness", ["ShadowstepReservation"], "fits", ["ShadowstepReservation"]],
    ["Invocated Limit", "invocation", ["ElementalInvocation"], "fits", ["ElementalInvocation"]],
    ["Ritual Cadence", "invocation", ["ElementalInvocation"], "partial", ["ElementalInvocation"]],
    ["Evocational Practitioner", "energy", ["CastOnCriticalStrike"], "partial", ["CastOnCriticalStrike"]],
    ["Energise", "energy", ["CastOnCriticalStrike"], "unknown", []],
    ["Efficient Inscriptions", "metaBuff", ["Blasphemy"], "fits", ["Blasphemy"]],
    ["Bolstering Presence", "aura", ["WitheringPresence"], "fits", ["WitheringPresence"]],
    ["Secrets of the Orb", "orb", ["SolarOrb"], "fits", ["SolarOrb"]],
    ["Blademaster", "buriedBlade", ["Earthrend"], "fits", ["Earthrend"]],
    ["Throne of Blades", "buriedBlade", ["Earthrend"], "partial", ["Earthrend"]],
  ])("%s needs %s: %j makes it %s", (name, topic, skillIds, kind, named) => {
    // Chaos damage over time uses none of the topics.
    const without = contagion.byName(name);
    expect(without.verdict).toBe("noFit");
    expect(String(paramsOf(without, "verdict.unusedSkills")?.topics).split(",")).toContain(
      `skill.${topic}`,
    );

    const verdict = withSkills(...skillIds).byName(name);
    expect(verdict.verdict).toBe(kind);
    expect(verdict.purpose.slotIds).toEqual(named.map((id) => `slot-${id}`));
    if (kind === "unknown") {
      expect(String(paramsOf(verdict, "verdict.usableTopics")?.topics).split(",")).toContain(
        `skill.${topic}`,
      );
    }
    const plan = planWithSkills(...skillIds);
    const offered = assessPassives({ tree, buildPlan: plan, catalog }).groups.flatMap(
      ({ nodeIds }) => nodeIds.map(nameOf),
    );
    expect(offered.includes(name)).toBe(named.length > 0);
  });

  it("counts socketed skills and supports", () => {
    const build = (skillId: string, variant: object) => {
      const plan = planWithSkills(skillId);
      const [slot] = plan.skillSlots;
      return judge({
        ...plan,
        skillSlots: [
          {
            ...slot!,
            activeVariantId: "v",
            variants: [{ id: "v", name: "V", supportIds: [], ...variant }],
          },
        ],
      });
    };
    const socketed = build("CastOnCriticalStrike", { socketedSkillIds: ["FrostBomb"] });
    expect(socketed.byName("Remnant Attraction").purpose.slotIds).toEqual([
      "slot-CastOnCriticalStrike",
    ]);
    const supported = build("Boneshatter", { supportIds: ["MeginordsPrideSupport"] });
    expect(supported.byName("Everlasting Glory").verdict).toBe("fits");
    expect(build("Boneshatter", {}).byName("Everlasting Glory").verdict).toBe("noFit");
  });

  it("gives no credit for infusions that a support keeps from being consumed", () => {
    const plan = planWithSkills("FrostBomb", "IceNova");
    const inhibited = judge({
      ...plan,
      skillSlots: plan.skillSlots.map((slot) =>
        slot.skillId === "IceNova"
          ? {
              ...slot,
              activeVariantId: "v",
              variants: [{ id: "v", name: "V", supportIds: ["InfusionInhibitionSupport"] }],
            }
          : slot,
      ),
    });
    expect(inhibited.byName("Everlasting Infusions").verdict).toBe("unknown");
  });

  it("needs Stealth for what traps gain from breaking it", () => {
    for (const name of ["Careful Planning", "Devastating Devices", "Prospero's Pact"]) {
      const withoutStealth = withSkills("FireTrap").byName(name);
      expect(withoutStealth.verdict).toBe("wouldFit");
      expect(paramsOf(withoutStealth, "verdict.dependsOn")).toEqual({
        condition: "Traps Triggered by breaking Stealth",
      });
      const withStealth = withSkills("FireTrap", "ShadowstepReservation").byName(name);
      expect(withStealth.verdict).toBe("partial");
      expect(withStealth.purpose.slotIds).toEqual(["slot-FireTrap"]);
    }
  });

  it("does not suggest life for something the build cannot do", () => {
    const suggested = (plan: BuildPlan) =>
      assessSurvival({ tree, buildPlan: plan, catalog }).rankedNodeIds.map(nameOf);
    const names = ["Mechanical Genius", "Vigorous Remnants"];
    expect(suggested(REFERENCE_WOLF_BUILD)).not.toEqual(expect.arrayContaining([names[0]]));
    expect(suggested(REFERENCE_WOLF_BUILD)).not.toEqual(expect.arrayContaining([names[1]]));
    const plan = planWithSkills("FireTrap", "FrostBomb");
    expect(suggested({ ...plan, focusTags: ["Life"] })).toEqual(expect.arrayContaining(names));
  });

  it("leaves Glory of allies alone", () => {
    expect(withSkills("HammerOfTheGods").byName("Lead by Example").verdict).toBe("unknown");
    expect(wolf.byName("Lead by Example").verdict).toBe("unknown");
  });

  it("knows that unlucky damage of enemies protects the player", () => {
    expect(wolf.byName("Deceptive Coin").purpose.pillars).toEqual(["mitigation"]);
    expect(wolf.byName("Deceptive Coin").verdict).toBe("useful");
  });
});
