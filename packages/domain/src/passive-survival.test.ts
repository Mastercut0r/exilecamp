import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import { createEmptyBuildPlan } from "./build-plan.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
  PassiveNode,
} from "./data-types.js";
import {
  buildPassiveTreeIndex,
  computePassiveTreeBfs,
} from "./notable-advisor.js";
import { assessPassives, buildPassiveConditionContext } from "./passive-fit.js";
import {
  SURVIVAL_GUIDE,
  assessSurvival,
  evaluateSurvivalCoverage,
  isPrimarilyDefensiveNode,
  type SurvivalPillar,
} from "./passive-survival.js";

const realTree = rawTreeData as unknown as GeneratedTreeDataset;
const realSkills = rawSkillsData as unknown as GeneratedSkillsDataset;
const realSupports = rawSupportsData as unknown as GeneratedSupportsDataset;
const realCatalog: ComboCatalog = {
  skills: realSkills.skills,
  supports: realSupports.supports,
};
const treeIndex = buildPassiveTreeIndex(realTree);

function findMainNotableIdByName(name: string): number {
  const node = realTree.nodes.find(
    (n) =>
      !n.ascendancyName &&
      (n.kind === "notable" || n.kind === "keystone") &&
      n.name.toLowerCase() === name.toLowerCase(),
  );
  if (!node) {
    throw new Error(`Expected main-tree notable/keystone '${name}' in tree.json`);
  }
  return node.id;
}

function makeSyntheticTree(nodes: readonly PassiveNode[]): GeneratedTreeDataset {
  return {
    meta: realTree.meta,
    bounds: { minX: 0, maxX: 100, minY: 0, maxY: 100 },
    classes: [{ name: "Druid", startNodeId: 1, ascendancies: ["Shaman"] }],
    nodes: [
      {
        id: 1,
        name: "Druid",
        kind: "classStart",
        classesStart: ["Druid"],
        stats: [],
        neighbors: nodes.map((n) => n.id),
        x: 0,
        y: 0,
      },
      ...nodes,
    ],
  };
}

function makeSingleNodeTree(stats: readonly string[], id = 100): GeneratedTreeDataset {
  return makeSyntheticTree([
    {
      id,
      name: "Test Notable",
      kind: "notable",
      stats,
      neighbors: [1],
      x: 10,
      y: 10,
    },
  ]);
}

function buildPlanWithDefenseGoals(focusTags: readonly string[]): BuildPlan {
  return createEmptyBuildPlan({
    id: "test-defense-plan",
    name: "Test Defense Plan",
    className: "Druid",
    ascendancyName: "Shaman",
    focusTags,
  });
}

describe("assessSurvival – pillar detection (hit & false-alarm per pillar)", () => {
  const allGoalsPlan = buildPlanWithDefenseGoals([
    "Life",
    "Armour",
    "Evasion",
    "EnergyShield",
    "Block",
  ]);

  const pillarCases: readonly {
    readonly pillar: SurvivalPillar;
    readonly hitStat: string;
    readonly falseAlarmStat: string;
  }[] = [
    {
      pillar: "lifePool",
      hitStat: "3% increased maximum Life",
      falseAlarmStat: "Minions have 15% increased maximum Life",
    },
    {
      pillar: "recovery",
      hitStat: "20% increased Life Regeneration rate",
      falseAlarmStat:
        "Enemies in your Presence have 75% reduced Life Regeneration rate",
    },
    {
      pillar: "armour",
      hitStat: "+20% of Armour also applies to Elemental Damage",
      falseAlarmStat: "Break 60% increased Armour",
    },
    {
      pillar: "evasion",
      hitStat: "Gain Deflection Rating equal to 10% of Evasion Rating",
      falseAlarmStat: "30% reduced Evasion Rating if you haven't been Hit Recently",
    },
    {
      pillar: "energyShield",
      hitStat: "20% faster start of Energy Shield Recharge",
      falseAlarmStat:
        "Minions gain 15% of their maximum Life as Extra maximum Energy Shield",
    },
    {
      pillar: "block",
      hitStat: "30% increased Block chance",
      falseAlarmStat: "20% reduced Block chance",
    },
    {
      pillar: "resistance",
      hitStat: "+15% to all Elemental Resistances",
      falseAlarmStat: "Enemies Frozen by you have -8% to Cold Resistance",
    },
    {
      pillar: "stability",
      hitStat: "25% increased Stun Threshold",
      falseAlarmStat: "20% increased Stun Buildup",
    },
    {
      pillar: "mitigation",
      hitStat: "Hits against you have 20% reduced Critical Damage Bonus",
      falseAlarmStat: "Enemies you Mark take 10% increased Damage",
    },
  ];

  for (const { pillar, hitStat, falseAlarmStat } of pillarCases) {
    it(`detects '${pillar}' on a matching self-defensive stat`, () => {
      const idx = buildPassiveTreeIndex(makeSingleNodeTree([hitStat]));
      const result = assessSurvival({
        tree: idx,
        buildPlan: allGoalsPlan,
        catalog: realCatalog,
      });
      const fit = result.fits.get(100);
      expect(fit).toBeDefined();
      expect(fit!.status).toBe("fits");
      expect(fit!.pillars).toContain(pillar);
    });

    it(`rejects false alarm for '${pillar}': "${falseAlarmStat}"`, () => {
      const idx = buildPassiveTreeIndex(makeSingleNodeTree([falseAlarmStat]));
      const result = assessSurvival({
        tree: idx,
        buildPlan: allGoalsPlan,
        catalog: realCatalog,
      });
      const fit = result.fits.get(100);
      expect(fit).toBeDefined();
      expect(fit!.pillars).not.toContain(pillar);
    });
  }

  it("excludes Mana from survival pillars and defense goals", () => {
    const idx = buildPassiveTreeIndex(
      makeSingleNodeTree([
        "15% increased maximum Mana",
        "20% increased Mana Regeneration Rate",
        "20% of Damage taken Recouped as Mana",
      ]),
    );
    const manaPlan = buildPlanWithDefenseGoals(["Mana"]);
    const result = assessSurvival({
      tree: idx,
      buildPlan: manaPlan,
      catalog: realCatalog,
    });
    const fit = result.fits.get(100);
    expect(fit).toBeDefined();
    expect(fit!.pillars).toEqual([]);
    expect(fit!.matchedGoals).toEqual([]);
    expect(result.rankedNodeIds).toEqual([]);
  });

  it("does not misclassify Life Flask rage gain as life recovery", () => {
    const idx = buildPassiveTreeIndex(
      makeSingleNodeTree(["Gain 8 Rage when you use a Life Flask"]),
    );
    const result = assessSurvival({
      tree: idx,
      buildPlan: allGoalsPlan,
      catalog: realCatalog,
    });
    expect(result.fits.get(100)!.pillars).toEqual([]);
  });

  it("counts Breakage only for 'Defend with 200% of Armour', not 'Break 60% increased Armour'", () => {
    const onlyBreakIdx = buildPassiveTreeIndex(
      makeSingleNodeTree(["Break 60% increased Armour"]),
    );
    const onlyBreakRes = assessSurvival({
      tree: onlyBreakIdx,
      buildPlan: allGoalsPlan,
      catalog: realCatalog,
    });
    expect(onlyBreakRes.fits.get(100)!.pillars).toEqual([]);

    const defendIdx = buildPassiveTreeIndex(
      makeSingleNodeTree(["10% chance to Defend with 200% of Armour"]),
    );
    const defendRes = assessSurvival({
      tree: defendIdx,
      buildPlan: allGoalsPlan,
      catalog: realCatalog,
    });
    expect(defendRes.fits.get(100)!.pillars).toEqual(["armour"]);
    expect(defendRes.fits.get(100)!.status).toBe("fits");
  });
});

describe("assessSurvival – real PoE 2 tree (Reference Wolf & Bow builds)", () => {
  const wolfResult = assessSurvival({
    tree: treeIndex,
    buildPlan: REFERENCE_WOLF_BUILD,
    catalog: realCatalog,
  });

  const bowResult = assessSurvival({
    tree: treeIndex,
    buildPlan: REFERENCE_BOW_BUILD,
    catalog: realCatalog,
  });

  it("returns at least 8 'fits' proposals for Reference Wolf Build, with >= 4 within 10 points of Druid start", () => {
    const bfs = computePassiveTreeBfs(treeIndex, {
      className: REFERENCE_WOLF_BUILD.meta.className,
      ascendancyName: REFERENCE_WOLF_BUILD.meta.ascendancyName,
      allocatedNodeIds: REFERENCE_WOLF_BUILD.meta.importedNodeIds,
    });

    const fittingRanked = wolfResult.rankedNodeIds.filter(
      (id) => wolfResult.fits.get(id)?.status === "fits",
    );
    expect(fittingRanked.length).toBeGreaterThanOrEqual(8);

    const nearbyFitting = fittingRanked.filter((id) => {
      const dist = bfs.getDistance(id);
      return dist !== undefined && dist <= 10;
    });
    expect(nearbyFitting.length).toBeGreaterThanOrEqual(4);

    // Expected key Druid-region survival notables
    for (const expectedName of [
      "Devoted Protector",
      "Insulating Hide",
      "Resilient Soul",
      "Resolution",
    ]) {
      const id = findMainNotableIdByName(expectedName);
      expect(wolfResult.fits.get(id)?.status).toBe("fits");
      expect(wolfResult.rankedNodeIds).toContain(id);
      expect(bfs.getDistance(id)).toBeLessThanOrEqual(10);
    }
  });

  it("includes both Life and Armour at least twice in the top 8 proposals for Reference Wolf Build", () => {
    const top8 = wolfResult.rankedNodeIds.slice(0, 8);
    expect(top8.length).toBe(8);

    const lifeHits = top8.filter((id) =>
      wolfResult.fits.get(id)?.matchedGoals.includes("Life"),
    );
    const armourHits = top8.filter((id) =>
      wolfResult.fits.get(id)?.matchedGoals.includes("Armour"),
    );

    expect(lifeHits.length).toBeGreaterThanOrEqual(2);
    expect(armourHits.length).toBeGreaterThanOrEqual(2);
  });

  it("marks Insulating Hide, Blood of the Wolf, and Hide of the Bear as 'fits' for Wolf and 'wouldFit' for Bow", () => {
    for (const name of [
      "Insulating Hide",
      "Blood of the Wolf",
      "Hide of the Bear",
    ]) {
      const id = findMainNotableIdByName(name);
      expect(wolfResult.fits.get(id)?.status).toBe("fits");
      expect(bowResult.fits.get(id)?.status).toBe("wouldFit");
    }
  });

  it("flags Wide Barrier with conflictsWithGoals: ['Armour'] and never ranks conflicting nodes ahead of conflict-free ones", () => {
    const wideBarrierId = findMainNotableIdByName("Wide Barrier");
    const fit = wolfResult.fits.get(wideBarrierId);
    expect(fit).toBeDefined();
    expect(fit!.conflictsWithGoals).toEqual(["Armour"]);
    expect(fit!.pillars).toContain("block");

    // Verify global invariant: no node with conflictsWithGoals precedes any node without
    let seenConflict = false;
    for (const id of wolfResult.rankedNodeIds) {
      const hasConflict =
        (wolfResult.fits.get(id)?.conflictsWithGoals.length ?? 0) > 0;
      if (hasConflict) {
        seenConflict = true;
      } else {
        expect(seenConflict).toBe(false);
      }
    }
  });

  it("evaluates Breakage on the real tree as 'armour' with status 'fits'", () => {
    const breakageId = findMainNotableIdByName("Breakage");
    const fit = wolfResult.fits.get(breakageId);
    expect(fit).toBeDefined();
    expect(fit!.status).toBe("fits");
    expect(fit!.pillars).toEqual(["armour"]);
    expect(fit!.matchedGoals).toEqual(["Armour"]);
  });

  it("returns at least 6 proposals when no defensive goal is selected without mutating focusTags", () => {
    const offenseOnlyPlan: BuildPlan = {
      ...REFERENCE_WOLF_BUILD,
      focusTags: ["Wolf", "Shapeshift", "Melee", "Physical", "Cold", "Freeze"],
    };
    const originalTags = [...offenseOnlyPlan.focusTags];

    const result = assessSurvival({
      tree: treeIndex,
      buildPlan: offenseOnlyPlan,
      catalog: realCatalog,
    });

    expect(offenseOnlyPlan.focusTags).toEqual(originalTags);
    expect(result.rankedNodeIds.length).toBeGreaterThanOrEqual(6);

    // Every ranked proposal must come from universal pillars or lifePool/recovery
    const allowedFallback = new Set<SurvivalPillar>([
      "resistance",
      "stability",
      "mitigation",
      "lifePool",
      "recovery",
    ]);
    for (const id of result.rankedNodeIds) {
      const fit = result.fits.get(id)!;
      expect(fit.pillars.some((p) => allowedFallback.has(p))).toBe(true);
      expect(fit.matchedGoals).toEqual([]);
    }
  });

  it("ranks distinct top notables for Evasion vs EnergyShield defense goals", () => {
    const evasionPlan: BuildPlan = {
      ...REFERENCE_BOW_BUILD,
      focusTags: ["Bow", "Ranged", "Lightning", "Evasion"],
    };
    const esPlan: BuildPlan = {
      ...REFERENCE_BOW_BUILD,
      focusTags: ["Bow", "Ranged", "Lightning", "EnergyShield"],
    };

    const evasionRes = assessSurvival({
      tree: treeIndex,
      buildPlan: evasionPlan,
      catalog: realCatalog,
    });
    const esRes = assessSurvival({
      tree: treeIndex,
      buildPlan: esPlan,
      catalog: realCatalog,
    });

    const evasionTop5 = evasionRes.rankedNodeIds.slice(0, 5);
    const esTop5 = esRes.rankedNodeIds.slice(0, 5);

    expect(evasionTop5.length).toBe(5);
    expect(esTop5.length).toBe(5);
    expect(evasionTop5).not.toEqual(esTop5);

    for (const id of evasionTop5) {
      expect(evasionRes.fits.get(id)!.matchedGoals).toContain("Evasion");
    }
    for (const id of esTop5) {
      expect(esRes.fits.get(id)!.matchedGoals).toContain("EnergyShield");
    }
  });

  it("identifies predominantly defensive nodes via isPrimarilyDefensiveNode", () => {
    const wolfContext = buildPassiveConditionContext(
      REFERENCE_WOLF_BUILD,
      realCatalog,
      treeIndex,
    );
    const resilientSoul = treeIndex.getNodeById(
      findMainNotableIdByName("Resilient Soul"),
    )!;
    const devotedProtector = treeIndex.getNodeById(
      findMainNotableIdByName("Devoted Protector"),
    )!;
    const breakage = treeIndex.getNodeById(findMainNotableIdByName("Breakage"))!;

    expect(isPrimarilyDefensiveNode(resilientSoul, wolfContext)).toBe(true);
    expect(isPrimarilyDefensiveNode(devotedProtector, wolfContext)).toBe(true);
    // Breakage has 1 offensive stat (Break Armour) and 1 defensive stat (Defend with 200% Armour)
    expect(isPrimarilyDefensiveNode(breakage, wolfContext)).toBe(false);
  });

  it("flags keystone conversion/cap conflicts: Chaos Inoculation (Life), Iron Reflexes (Evasion), Eldritch Battery (EnergyShield)", () => {
    const ciId = findMainNotableIdByName("Chaos Inoculation");
    expect(wolfResult.fits.get(ciId)?.conflictsWithGoals).toEqual(["Life"]);

    const evasionRes = assessSurvival({
      tree: treeIndex,
      buildPlan: { ...REFERENCE_BOW_BUILD, focusTags: ["Bow", "Evasion"] },
      catalog: realCatalog,
    });
    const irId = findMainNotableIdByName("Iron Reflexes");
    expect(evasionRes.fits.get(irId)?.conflictsWithGoals).toEqual(["Evasion"]);

    const esRes = assessSurvival({
      tree: treeIndex,
      buildPlan: { ...REFERENCE_BOW_BUILD, focusTags: ["Bow", "EnergyShield"] },
      catalog: realCatalog,
    });
    const ebId = findMainNotableIdByName("Eldritch Battery");
    expect(esRes.fits.get(ebId)?.conflictsWithGoals).toEqual(["EnergyShield"]);
  });

  it("never counts Shade or Offering life stats (Dissimulation, Substitution, Stigmata) as player lifePool", () => {
    for (const name of ["Dissimulation", "Substitution", "Stigmata"]) {
      const id = findMainNotableIdByName(name);
      const fit = wolfResult.fits.get(id)!;
      expect(fit.pillars).not.toContain("lifePool");
      expect(fit.status).not.toBe("fits");
    }
  });

  it("recognizes single-element Armour application on Redblade Discipline, Brinerot Ferocity, and Mutewind Agility", () => {
    for (const name of [
      "Redblade Discipline",
      "Brinerot Ferocity",
      "Mutewind Agility",
    ]) {
      const id = findMainNotableIdByName(name);
      const fit = wolfResult.fits.get(id)!;
      expect(fit.status).toBe("fits");
      expect(fit.pillars).toContain("armour");
      expect(fit.matchedGoals).toContain("Armour");
    }
  });

  it("recognizes Waning Hindrances and One With Flame as stability, and Impenetrable Shell as armour", () => {
    const waning = wolfResult.fits.get(
      findMainNotableIdByName("Waning Hindrances"),
    )!;
    expect(waning.status).toBe("fits");
    expect(waning.pillars).toContain("stability");

    const oneWithFlame = wolfResult.fits.get(
      findMainNotableIdByName("One With Flame"),
    )!;
    expect(oneWithFlame.status).toBe("fits");
    expect(oneWithFlame.pillars).toContain("stability");

    const impenetrable = wolfResult.fits.get(
      findMainNotableIdByName("Impenetrable Shell"),
    )!;
    expect(impenetrable.status).toBe("situational");
    expect(impenetrable.pillars).toContain("armour");
    expect(impenetrable.matchedGoals).toContain("Armour");
  });

  it("does not misclassify offensive per-defense scaling (Lay Siege, Greatest Defence, Mighty Tower) as survival", () => {
    for (const name of ["Lay Siege", "Greatest Defence", "Mighty Tower"]) {
      const id = findMainNotableIdByName(name);
      const fit = wolfResult.fits.get(id)!;
      expect(fit.pillars).toEqual([]);
    }
  });

  it.each<[string, string, SurvivalPillar]>([
    ["Vengeful Fury", "Every Rage also grants 1% increased Armour", "armour"],
    ["Grace of the Ancestors", "Every Rage also grants 1% increased Evasion Rating", "evasion"],
    ["Made to Last", "5% of Physical Damage prevented Recouped as Life", "recovery"],
    ["Urgent Call", "Recover 2% of maximum Life and Mana when you use a Warcry", "recovery"],
    ["Guts", "Recover 3% of maximum Life for each Endurance Charge consumed", "recovery"],
    ["Flip the Script", "Recover 50% of maximum Life when you Heavy Stun a Rare or Unique Enemy", "recovery"],
    ["Invigorating Hate", "Consume all Rage when Shapeshifting to Human form to recover 1% of maximum life per Rage Consumed", "recovery"],
  ])("keeps defensive line of %s even when it mentions an offensive mechanic", (name, stat, pillar) => {
    const node = treeIndex.getNodeById(findMainNotableIdByName(name))!;
    expect(node.stats.map((s) => s.replace(/\s+/g, " "))).toContain(stat);
    const result = assessSurvival({
      tree: buildPassiveTreeIndex(makeSingleNodeTree([stat])),
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });
    expect(result.fits.get(100)!.pillars).toEqual([pillar]);
  });

  it("ranks permanent goal pillars ahead of situational ones and keeps score monotonic with base order", () => {
    // Bloodthirsty & Fortifying Blood have permanent Life Leech but situational Armour ("while Leeching").
    // A synthetic node with both Life & Armour permanent must outscore them.
    const bloodthirstyId = findMainNotableIdByName("Bloodthirsty");
    const fortifyingId = findMainNotableIdByName("Fortifying Blood");
    const bloodthirstyFit = wolfResult.fits.get(bloodthirstyId)!;
    const fortifyingFit = wolfResult.fits.get(fortifyingId)!;
    expect(bloodthirstyFit.matchedGoals).toEqual(["Life", "Armour"]);
    expect(fortifyingFit.matchedGoals).toEqual(["Life", "Armour"]);

    const singleGoalRes = assessSurvival({
      tree: treeIndex,
      buildPlan: { ...REFERENCE_WOLF_BUILD, focusTags: ["Wolf", "Armour"] },
      catalog: realCatalog,
    });
    for (let i = 1; i < singleGoalRes.rankedNodeIds.length; i += 1) {
      const prev = singleGoalRes.fits.get(singleGoalRes.rankedNodeIds[i - 1]!)!;
      const curr = singleGoalRes.fits.get(singleGoalRes.rankedNodeIds[i]!)!;
      expect(prev.score).toBeGreaterThanOrEqual(curr.score);
    }

    // Synthetic check: permanent Life+Armour beats Bloodthirsty (Life permanent, Armour situational)
    const synthTree = makeSyntheticTree([
      {
        id: 201,
        name: "Permanent Both",
        kind: "notable",
        stats: ["20% increased Life Regeneration rate", "20% increased Armour"],
        neighbors: [1],
        x: 10,
        y: 10,
      },
      {
        id: 202,
        name: "Bloodthirsty Copy",
        kind: "notable",
        stats: [
          "20% increased amount of Life Leeched",
          "30% increased Armour and Evasion Rating while Leeching",
        ],
        neighbors: [1],
        x: 20,
        y: 10,
      },
    ]);
    const synthRes = assessSurvival({
      tree: buildPassiveTreeIndex(synthTree),
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });
    expect(synthRes.rankedNodeIds).toEqual([201, 202]);
    expect(synthRes.fits.get(201)!.score).toBeGreaterThan(
      synthRes.fits.get(202)!.score,
    );
  });
});

describe("evaluateSurvivalCoverage", () => {
  const wolfResult = assessSurvival({
    tree: treeIndex,
    buildPlan: REFERENCE_WOLF_BUILD,
    catalog: realCatalog,
  });

  const resilientSoulId = findMainNotableIdByName("Resilient Soul"); // Life
  const bloodOfTheWolfId = findMainNotableIdByName("Blood of the Wolf"); // Life
  const devotedProtectorId = findMainNotableIdByName("Devoted Protector"); // Armour
  const insulatingHideId = findMainNotableIdByName("Insulating Hide"); // Armour
  const wideBarrierId = findMainNotableIdByName("Wide Barrier"); // conflicts with Armour

  // Pick 4 purely offensive (non-survival) notable IDs from the real tree
  const nonSurvivalIds = realTree.nodes
    .filter(
      (n) =>
        !n.ascendancyName &&
        n.kind === "notable" &&
        wolfResult.fits.get(n.id)?.status === "noFit",
    )
    .slice(0, 4)
    .map((n) => n.id);

  it("rates goal coverage as open (0), thin (1), and covered (2+)", () => {
    const openCov = evaluateSurvivalCoverage(
      [],
      wolfResult.fits,
      ["Life", "Armour", "Mana"],
    );
    expect(openCov.goals.map((g) => g.goal)).toEqual(["Life", "Armour"]);
    expect(openCov.goals[0]).toEqual({
      goal: "Life",
      markedNodeIds: [],
      allocatedNodeIds: [],
      level: "open",
    });
    expect(openCov.goals[1]).toEqual({
      goal: "Armour",
      markedNodeIds: [],
      allocatedNodeIds: [],
      level: "open",
    });

    const thinCov = evaluateSurvivalCoverage(
      [resilientSoulId],
      wolfResult.fits,
      ["Life", "Armour"],
    );
    expect(thinCov.goals[0]!.level).toBe("thin");
    expect(thinCov.goals[0]!.markedNodeIds).toEqual([resilientSoulId]);
    expect(thinCov.goals[1]!.level).toBe("open");

    const coveredCov = evaluateSurvivalCoverage(
      [resilientSoulId, bloodOfTheWolfId, devotedProtectorId],
      wolfResult.fits,
      ["Life", "Armour"],
    );
    expect(coveredCov.goals[0]!.level).toBe("covered");
    expect(coveredCov.goals[0]!.markedNodeIds).toEqual(
      [resilientSoulId, bloodOfTheWolfId].sort((a, b) => a - b),
    );
    expect(coveredCov.goals[1]!.level).toBe("thin");
  });

  it("sets needsMoreSurvival to true for 3 offense / 0 survival and false for 4 offense / 4 survival", () => {
    expect(SURVIVAL_GUIDE.coveredFrom).toBe(2);
    expect(SURVIVAL_GUIDE.shareCheckFrom).toBe(3);

    const threeOffenseZeroSurvival = evaluateSurvivalCoverage(
      nonSurvivalIds.slice(0, 3),
      wolfResult.fits,
      REFERENCE_WOLF_BUILD.focusTags,
    );
    expect(threeOffenseZeroSurvival.offenseCount).toBe(3);
    expect(threeOffenseZeroSurvival.survivalCount).toBe(0);
    expect(threeOffenseZeroSurvival.needsMoreSurvival).toBe(true);

    const fourOffenseFourSurvival = evaluateSurvivalCoverage(
      [
        ...nonSurvivalIds.slice(0, 4),
        resilientSoulId,
        bloodOfTheWolfId,
        devotedProtectorId,
        insulatingHideId,
      ],
      wolfResult.fits,
      REFERENCE_WOLF_BUILD.focusTags,
    );
    expect(fourOffenseFourSurvival.offenseCount).toBe(4);
    expect(fourOffenseFourSurvival.survivalCount).toBe(4);
    expect(fourOffenseFourSurvival.needsMoreSurvival).toBe(false);

    // Below shareCheckFrom (2 offense / 0 survival) -> false
    const twoOffense = evaluateSurvivalCoverage(
      nonSurvivalIds.slice(0, 2),
      wolfResult.fits,
      REFERENCE_WOLF_BUILD.focusTags,
    );
    expect(twoOffense.needsMoreSurvival).toBe(false);
  });

  it("does not count a conflicting notable toward the goal it conflicts with", () => {
    const cov = evaluateSurvivalCoverage(
      [wideBarrierId],
      wolfResult.fits,
      ["Armour", "Block"],
    );
    const armourGoal = cov.goals.find((g) => g.goal === "Armour")!;
    const blockGoal = cov.goals.find((g) => g.goal === "Block")!;
    expect(armourGoal.level).toBe("open");
    expect(armourGoal.markedNodeIds).toEqual([]);
    expect(blockGoal.level).toBe("thin");
    expect(blockGoal.markedNodeIds).toEqual([wideBarrierId]);
  });

  it("counts allocated notables for the goals, each only once (#366)", () => {
    const smallNodeId = realTree.nodes.find(
      ({ kind, stats }) =>
        kind === "small" && stats.some((stat) => /increased Armour$/.test(stat)),
    )!.id;
    const cover = (marked: readonly number[], allocated: readonly number[]) =>
      evaluateSurvivalCoverage(
        marked,
        wolfResult.fits,
        ["Armour"],
        undefined,
        allocated,
      );
    expect(cover([], [devotedProtectorId, smallNodeId]).goals).toEqual([
      {
        goal: "Armour",
        markedNodeIds: [],
        allocatedNodeIds: [devotedProtectorId],
        level: "thin",
      },
    ]);
    expect(cover([devotedProtectorId], [devotedProtectorId]).goals).toEqual(
      cover([], [devotedProtectorId]).goals,
    );
    expect(cover([insulatingHideId], [devotedProtectorId]).goals).toEqual([
      {
        goal: "Armour",
        markedNodeIds: [insulatingHideId],
        allocatedNodeIds: [devotedProtectorId],
        level: "covered",
      },
    ]);
    // The share of survival is about the marks.
    expect(cover([], nonSurvivalIds)).toMatchObject({
      offenseCount: 0,
      survivalCount: 0,
      needsMoreSurvival: false,
    });
  });

  it("counts dual offense+survival notables in both offenseCount and survivalCount when offenseFits is provided", () => {
    const offenseRes = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const dualNodeIds = realTree.nodes
      .filter((n) => {
        if (n.ascendancyName || (n.kind !== "notable" && n.kind !== "keystone")) {
          return false;
        }
        const off = offenseRes.fits.get(n.id);
        const surv = wolfResult.fits.get(n.id);
        return (
          off !== undefined &&
          (off.status === "fits" || off.status === "situational") &&
          surv !== undefined &&
          (surv.status === "fits" || surv.status === "situational") &&
          surv.pillars.length > 0
        );
      })
      .slice(0, 3)
      .map((n) => n.id);

    expect(dualNodeIds.length).toBe(3);

    const cov = evaluateSurvivalCoverage(
      dualNodeIds,
      wolfResult.fits,
      REFERENCE_WOLF_BUILD.focusTags,
      offenseRes.fits,
    );
    expect(cov.offenseCount).toBe(3);
    expect(cov.survivalCount).toBe(3);
    expect(cov.needsMoreSurvival).toBe(false);
  });
});
