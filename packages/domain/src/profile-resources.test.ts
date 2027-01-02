import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { planAscendancyPoints } from "./ascendancy-points.js";
import { evaluateBoardMechanics } from "./board-mechanics.js";
import { createEmptyBuildPlan } from "./build-plan.js";
import type { AscendancyPick, BuildPlan } from "./build-plan-types.js";
import { analyzeMacroCombos, resolveSlotMechanics } from "./combo-graph.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { evaluateBuildProfileGoalEvidence } from "./profile-goal-evidence.js";
import {
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfileOrientation,
  evaluateBuildProfilePlausibility,
} from "./profile-plausibility.js";
import {
  collectAllocatedResources,
  collectOwnedPassives,
  findPassiveSource,
  isProfileResourcePassive,
  selectProfilePassives,
} from "./profile-resources.js";
import { assessBuildProfile } from "./profile-suggestions.js";

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(CURRENT_DIR, "../../../data/generated");

describe("isProfileResourcePassive", () => {
  it("matches only direct resource generation triggers and excludes increased/max stats", () => {
    expect(
      isProfileResourcePassive({ stats: ["Gain 2 Rage on Melee Hit"] }),
    ).toBe(true);
    expect(
      isProfileResourcePassive({
        stats: [
          "Gain an Endurance Charge when you Heavy Stun a Rare or Unique Enemy",
        ],
      }),
    ).toBe(true);
    expect(
      isProfileResourcePassive({
        stats: [
          "Gain a Power Charge when you consume an Elemental Infusion",
        ],
      }),
    ).toBe(true);
    expect(
      isProfileResourcePassive({
        stats: ["+5 to Maximum Rage", "20% increased Rage Gain"],
      }),
    ).toBe(false);
  });

  it("retains every passive node recognizable by findPassiveSource on real tree.json", () => {
    const tree = JSON.parse(
      readFileSync(resolve(DATA_DIR, "tree.json"), "utf8"),
    ) as GeneratedTreeDataset;
    const filtered = tree.nodes.filter(isProfileResourcePassive);
    expect(filtered.length).toBeGreaterThan(0);

    const allNodeIds = new Set(tree.nodes.map((node) => node.id));
    const every = new Set(["Melee", "Ignite", "Totem", "Bleed", "Stun"]);
    for (const mechanic of ["Rage", "EnduranceCharge", "PowerCharge"] as const) {
      const fromFull = findPassiveSource(
        tree.nodes,
        new Set([mechanic]),
        every,
        allNodeIds,
      );
      const fromFiltered = findPassiveSource(
        filtered,
        new Set([mechanic]),
        every,
        allNodeIds,
      );
      expect(fromFiltered).toEqual(fromFull);
    }
  });
});

it("calls only the regeneration of Rage a source without any condition (#462)", () => {
  const { nodes } = JSON.parse(
    readFileSync(resolve(DATA_DIR, "tree.json"), "utf8"),
  ) as GeneratedTreeDataset;
  const every = new Set([
    ...["Melee", "Ignite", "Totem", "Bleed", "Stun"],
    ...["InfusionUse", "FrenzyUse", "AxeMelee", "BuriedBlade"],
  ]);
  const always = nodes.filter(({ id, name, stats }) =>
    (["Rage", "EnduranceCharge", "FrenzyCharge", "PowerCharge"] as const).some(
      (mechanic) =>
        findPassiveSource([{ id, name, stats }], new Set([mechanic]), every, new Set([id]))?.always,
    ),
  );
  expect(always.map(({ name }) => name)).toEqual(["Furious Wellspring"]);
});

/**
 * Lines that name the gain of a resource but are no source, by reason. Numbers are written as "#".
 * What changes the gain of charges is read by `charge-gains.ts`.
 * A new line belongs into `triggers` of `profile-resources.ts`, or in here if it is no source.
 */
const NO_SOURCE: Readonly<Record<string, readonly string[]>> = {
  "needs the resource to be gained already": [
    "#% chance that if you would gain Endurance Charges, you instead gain up to maximum Endurance Charges",
    "#% chance that if you would gain Frenzy Charges, you instead gain up to your maximum number of Frenzy Charges",
    "#% chance that if you would gain Power Charges, you instead gain up to",
    "#% chance that if you would gain Rage on Hit, you instead gain up to your maximum Rage",
    "#% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge",
    "#% chance when you gain a Power Charge to gain an additional Power Charge",
    "#% chance when you gain an Endurance Charge to gain an additional Endurance Charge",
    "#% chance when collecting an Elemental Infusion to gain an",
    "additional Elemental Infusion of the same type",
    "When collecting an Elemental Infusion, gain another different Elemental Infusion",
    "Regenerate # Rage per second per # Rage spent Recently",
    "When a Banner expires, recover #% of the Glory required for that Banner",
  ],
  "only replaces one resource with another": [
    "Create Cold Infusion Remnants instead of Lightning",
    "Create Fire Infusion Remnants instead of Cold",
    "Create Lightning Infusion Remnants instead of Fire",
  ],
  "goes to allies": [
    "Allies in your Presence Regenerate # Rage per second if you have gained Rage Recently",
  ],
  // Prospero's Due uses up all Power Charges itself as soon as a Shade is created.
  "is spent by the same passive": ["#% chance to gain a Power Charge when your Shades die"],
  // Skills use up a certain type of Infusion.
  "gives a random type": [
    "#% chance to gain a random Elemental Infusion when you use a Mana Flask",
  ],
  // Every skill that needs Glory also builds it, the passives only speed that up.
  "adds to the Glory a skill builds itself": [
    "Banners gain # Glory per second",
    "Generate # Glory when you kill an enemy",
    "Skills which require Glory generate # Glory every # seconds",
    "Skills gain # Glory every # seconds for each Rare or Unique monster in your Presence",
    "Skills gain # Glory when you use a Boosted Skill",
  ],
  "changes or uses the resource": [
    "#% increased Critical Damage Bonus if you've gained a Power Charge Recently",
    "#% increased Glory generation",
    "#% increased Glory generation for Banner Skills",
    "Allies in your Presence have #% increased Glory generation",
    "Body Armour grants #% increased Glory generation",
    "Consume all Rage when Shapeshifting to Human form to recover #% of maximum life per Rage Consumed",
    "Consuming Glory grants you #% increased Attack damage per Glory consumed for # seconds, up to #%",
    "Every # Rage also grants #% increased Physical Damage",
    "Every # Rage also grants #% more Spell damage",
    "Every Rage also grants #% increased Armour",
    "Every Rage also grants #% increased Evasion Rating",
    "Every Rage also grants #% increased Fire Damage",
    "Every Rage also grants #% increased Spell Damage",
    "Every Rage also grants #% increased Stun Threshold",
    "Every Rage also grants #% increased Totem Damage",
    "Every Rage also grants #% increased Totem Stun Buildup",
    "Every Rage also grants you #% increased Minion Damage",
    "Every five Rage also grants you #% increased Minion Attack Speed",
    "Gain # Valour per # Glory consumed",
    "Gain #% of Damage as Extra Fire Damage if you've consumed an Endurance Charge in the past # seconds",
    "Increases and Reductions to Mana Regeneration Rate also apply to Rage Regeneration Rate",
    "Quarterstaff Skills that consume Power Charges count as consuming an additional Power Charge",
    "Recover #% of maximum Life for each Endurance Charge consumed",
    "Recover #% of maximum Mana when you consume a Power Charge",
    "Skills that have consumed a Frenzy Charge Gain #% of Damage as Extra Cold Damage",
    "Skills that have consumed a Frenzy Charge Gain #% of Damage as Extra Fire Damage",
    "Skills that have consumed a Frenzy Charge Gain #% of Damage as Extra Lightning Damage",
    "When you Consume a Charge, Trigger Elemental Surge to gain # Cold Surge",
    "When you Consume a Charge, Trigger Elemental Surge to gain # Fire Surge",
    "When you Consume a Charge, Trigger Elemental Surge to gain # Lightning Surge",
    "When you create a Shade consume all your Power Charges to create an additional Shade per Power Charge consumed",
  ],
};

function namesResourceGain(line: string): boolean {
  const named =
    /\b(?:Rage|Glory|Infusions?|(?:Endurance|Frenzy|Power) Charges?)\b/.test(line) ||
    // Flasks, Charms and Grenades have charges of their own.
    (/\bCharges?\b/.test(line) && !/\b(?:Flask|Charm|Grenade)/.test(line));
  return (
    named && /\b(?:gain|grant|generat|regenerat|recover|creat|leech|build|add)/i.test(line)
  );
}

describe("passives that generate a resource (#417)", () => {
  const { nodes } = JSON.parse(
    readFileSync(resolve(DATA_DIR, "tree.json"), "utf8"),
  ) as GeneratedTreeDataset;
  const skills = (
    JSON.parse(readFileSync(resolve(DATA_DIR, "skills.json"), "utf8")) as GeneratedSkillsDataset
  ).skills;
  const supports = (
    JSON.parse(readFileSync(resolve(DATA_DIR, "supports.json"), "utf8")) as GeneratedSupportsDataset
  ).supports;
  const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
  const supportsById = new Map(supports.map((support) => [support.id, support]));

  /** The trigger of the Rage source with these skills, each written as "skill" or "skill+support". */
  const rageFrom = (nodeId: number, board: readonly string[], known = skillsById) =>
    collectAllocatedResources(
      nodes.filter(({ id }) => id === nodeId),
      board.map((entry) => {
        const [skillId = "", ...supportIds] = entry.split("+");
        const slot = resolveSlotMechanics(
          {
            id: entry,
            role: "clear",
            skillId,
            variants: [{ id: "v", name: "", supportIds }],
            activeVariantId: "v",
          },
          known,
          supportsById,
        );
        if (!slot) throw new Error(`Unknown skill ${skillId}`);
        return slot;
      }),
    ).get("Rage")?.trigger;

  it("are all read by a trigger or left out on purpose", () => {
    const lines = nodes.flatMap(({ stats, choices = [], classVariants = {} }) => [
      ...stats,
      ...choices.flatMap((choice) => choice.stats),
      ...Object.values(classVariants).flatMap((variant) => variant.stats ?? []),
    ]);
    const open = new Set(
      lines
        .filter((line) => namesResourceGain(line) && !isProfileResourcePassive({ stats: [line] }))
        .map((line) => line.replace(/\d+(?:\.\d+)?/g, "#")),
    );
    expect([...open].sort()).toEqual(Object.values(NO_SOURCE).flat().sort());
  });

  it("notices new lines, also for charges", () => {
    for (const line of [
      "Gain 4 Rage when you Block",
      "Gain a Frenzy Charge when you use a Mana Flask",
      "10% chance to gain a Power Charge on Critical Hit",
      "Killing a Rare Enemy grants an Endurance Charge",
      "Gain a random Charge on Kill",
    ]) {
      expect(namesResourceGain(line)).toBe(true);
      expect(isProfileResourcePassive({ stats: [line] })).toBe(false);
    }
    expect(namesResourceGain("10% increased Flask Charges gained")).toBe(false);
  });

  it("takes the Life Flask of every character for Blood of Rage", () => {
    expect(rageFrom(35792, ["WolfLunarBlessing"])).toBe("lifeFlask");
  });

  it("needs a skill that only works with an axe for Axe Rage on Hit", () => {
    const axeSkill = { ...skillsById.get("Boneshatter")!, weaponRequirements: ["Two Hand Axe"] };
    for (const nodeId of [11306, 52300, 53440]) {
      expect(rageFrom(nodeId, ["Boneshatter"], new Map([["Boneshatter", axeSkill]]))).toBe("axe");
      // Maces, and "any martial weapon", which may be an axe or not.
      expect(rageFrom(nodeId, ["Boneshatter", "GuillotineDrop"])).toBeUndefined();
    }
  });

  it("needs a melee hit, a spent Frenzy Charge and its source for Short Temper", () => {
    for (const [board, trigger] of [
      [["Engage", "BloodiedBlade"], "frenzy"],
      // Spent by a ranged skill, the melee hit comes from another one.
      [["Disengage", "LightningSpear"], "frenzy"],
      [["Engage"], undefined],
      [["BloodiedBlade"], undefined],
      [["SnipersMark", "LightningSpear"], undefined],
      // Blood Rage makes its Frenzy Charges out of the Rage that is missing.
      [["BloodRage", "BloodiedBlade"], undefined],
      [["BloodRage", "BloodiedBlade", "Engage"], "frenzy"],
    ] as const)
      expect(rageFrom(10201, board), board.join(", ")).toBe(trigger);
  });

  it("needs a melee hit and a source of Buried Blades for the blade passives", () => {
    for (const nodeId of [5524, 16194, 33882])
      for (const [board, trigger] of [
        [["Earthrend"], "buriedBlade"],
        [["BloodiedBlade+BladeEruptionSupport"], "buriedBlade"],
        // Its Buried Blades are the melee hits.
        [["RainOfSteel"], "buriedBlade"],
        [["BloodiedBlade"], undefined],
        // Only uses up the blades of others.
        [["SeethingMetal", "BloodiedBlade"], undefined],
        // The support does not support a bow skill.
        [["LightningArrow+BladeEruptionSupport", "BloodiedBlade"], undefined],
      ] as const)
        expect(rageFrom(nodeId, board), board.join(", ")).toBe(trigger);
  });
});

describe("evaluateBuildProfileOrientation", () => {
  const skills = (
    JSON.parse(
      readFileSync(resolve(DATA_DIR, "skills.json"), "utf8"),
    ) as GeneratedSkillsDataset
  ).skills;
  const supports = (
    JSON.parse(
      readFileSync(resolve(DATA_DIR, "supports.json"), "utf8"),
    ) as GeneratedSupportsDataset
  ).supports;
  const catalog = createProfilePlausibilityCatalogIndex({ skills, supports });

  it("matches assessBuildProfile focus status for empty-board profiles including partial conversions", () => {
    const cases = [
      [],
      ["Wolf"],
      ["Wolf", "Cold"],
      ["Wolf", "Melee", "Physical", "Cold"],
      ["Wolf", "Ranged", "Fire", "Cold", "Lightning"],
      ["Spell", "Fire", "Cold", "Lightning", "Physical", "Chaos"],
    ];
    for (const focusTags of cases) {
      const lightweight = evaluateBuildProfileOrientation({ focusTags }, catalog);
      const full = assessBuildProfile({
        buildPlan: { focusTags, skillSlots: [] },
        catalog,
        profileRules: [],
      }).focus;
      expect(lightweight).toEqual(full);
    }
  });

  it("records secondary-projectile melee skills on ARCHETYPE_COMBAT_STYLE_UNSUPPORTED findings", () => {
    const plausibility = evaluateBuildProfilePlausibility({
      buildPlan: { focusTags: ["Wolf", "Ranged", "Cold"], skillSlots: [] },
      catalog,
      profileRules: [],
    });
    const wolfRanged = plausibility.findings.find(
      (f) =>
        f.code === "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED" &&
        f.tagIds.includes("Wolf") &&
        f.tagIds.includes("Ranged"),
    );
    expect(wolfRanged?.evidence.secondaryProjectileSkillIds).toEqual([
      "WolfShred",
    ]);
  });
});

describe("planned ascendancy nodes as a source (#441)", () => {
  const read = <T>(file: string) => JSON.parse(readFileSync(resolve(DATA_DIR, file), "utf8")) as T;
  const { nodes } = read<GeneratedTreeDataset>("tree.json");
  const { skills } = read<GeneratedSkillsDataset>("skills.json");
  const { supports } = read<GeneratedSupportsDataset>("supports.json");
  const passives = selectProfilePassives(nodes);
  const catalog = { skills, supports, passives };
  const index = createProfilePlausibilityCatalogIndex(catalog);

  const FURIOUS_WELLSPRING = 35762;
  const DEFENSIVE_STYLES = 57008;
  const BAIT_AND_SWITCH = 25284;
  const SHORT_TEMPER = 10201;
  const CONDUIT = 33979;
  const RESONANCE = 25520;

  const plan = (
    skillIds: readonly string[],
    ascendancyName: string | undefined,
    picks: readonly AscendancyPick[],
    nodeIds: readonly number[] = [],
  ): BuildPlan => {
    const base = createEmptyBuildPlan({
      id: "b",
      name: "",
      className: "Druid",
      ...(ascendancyName ? { ascendancyName } : {}),
      skillSlots: skillIds.map((skillId) => ({ id: skillId, role: "clear", skillId, variants: [] })),
    });
    return {
      ...base,
      focusTags: ["Rage", "Charges"],
      meta: { ...base.meta, importedNodeIds: nodeIds },
      ascendancyPlan: { picks },
    };
  };
  const combos = (build: BuildPlan) => analyzeMacroCombos(build, catalog);
  const sources = (build: BuildPlan) =>
    combos(build).passiveLinks.map(({ mechanic, passive }) => [
      mechanic,
      passive.name,
      passive.trigger,
      passive.planned,
    ]);
  const gaps = (build: BuildPlan) => combos(build).gaps.flatMap(({ mechanics }) => mechanics);

  const wellspring = [{ nodeId: FURIOUS_WELLSPRING }];
  const bait = [{ nodeId: DEFENSIVE_STYLES, choiceId: BAIT_AND_SWITCH }];

  it("takes Furious Wellspring for Rage, whatever else the build does", () => {
    const build = plan(["WolfLunarBlessing"], "Shaman", wellspring);
    expect(sources(build)).toEqual([["Rage", "Furious Wellspring", "regeneration", true]]);
    expect(gaps(build)).not.toContain("Rage");
  });

  it("takes Bait and Switch for Frenzy Charges, which deflects the hit itself", () => {
    const build = plan(["EchoingStrikes"], "Master at Arms", bait);
    expect(sources(build)).toEqual([["FrenzyCharge", "Bait and Switch", "deflect", true]]);
    expect(gaps(build)).not.toContain("FrenzyCharge");
  });

  it.each([
    ["another option", "Master at Arms", [{ nodeId: DEFENSIVE_STYLES, choiceId: 14514 }]],
    ["no option yet", "Master at Arms", [{ nodeId: DEFENSIVE_STYLES }]],
    ["an unknown option", "Master at Arms", [{ nodeId: DEFENSIVE_STYLES, choiceId: 1 }]],
    ["another ascendancy", "Shaman", bait],
    ["no ascendancy", undefined, bait],
    ["no pick", "Master at Arms", []],
  ])("leaves the gap open with %s", (_, ascendancyName, picks) => {
    const build = plan(["EchoingStrikes"], ascendancyName, picks);
    expect(sources(build)).toEqual([]);
    expect(gaps(build)).toContain("FrenzyCharge");
  });

  it("counts only what the points pay for", () => {
    const shaman = nodes.filter(
      (node) =>
        node.ascendancyName === "Shaman" && node.ascendancyNotable && node.id !== FURIOUS_WELLSPRING,
    );
    const others = shaman.map(({ id }) => ({ nodeId: id }));
    expect(sources(plan(["WolfLunarBlessing"], "Shaman", [...others, ...wellspring]))).toEqual([]);
    expect(
      sources(plan(["WolfLunarBlessing"], "Shaman", [...wellspring, ...others])),
    ).toHaveLength(1);
  });

  it("leaves out nodes for one weapon set", () => {
    const oneSet = passives.map((node) =>
      node.id === FURIOUS_WELLSPRING ? { ...node, onePerWeaponSet: true as const } : node,
    );
    const build = plan([], "Shaman", wellspring);
    expect(collectOwnedPassives(passives, build).map(({ id }) => id)).toContain(FURIOUS_WELLSPRING);
    expect(collectOwnedPassives(oneSet, build).map(({ id }) => id)).not.toContain(
      FURIOUS_WELLSPRING,
    );
  });

  it("follows Conduit, Resonance and Short Temper of the tree", () => {
    const withNode = (nodeId: number, ...skillIds: string[]) =>
      plan(skillIds, "Master at Arms", bait, [nodeId]);
    expect(sources(withNode(CONDUIT, "EchoingStrikes"))).toEqual([]);
    expect(sources(withNode(RESONANCE, "EchoingStrikes"))).toEqual([]);
    expect(gaps(withNode(RESONANCE, "EchoingStrikes"))).toContain("FrenzyCharge");
    // Bloodied Blade spends the charge and hits, Lunar Blessing needs the Rage.
    expect(
      sources(withNode(SHORT_TEMPER, "BloodiedBlade", "WolfLunarBlessing")).map(([, name]) => name),
    ).toEqual(["Bait and Switch", "Short Temper"]);
  });

  it("is the same source for goals, plausibility and board, without an allocated tree", () => {
    const buildPlan = plan(["WolfLunarBlessing"], "Shaman", wellspring);
    const goal = evaluateBuildProfileGoalEvidence({ buildPlan, catalog: index }).goals.find(
      ({ tagId }) => tagId === "Rage",
    );
    expect(goal?.sources).toContainEqual(
      expect.objectContaining({ kind: "passive", nodeId: FURIOUS_WELLSPRING, planned: true }),
    );
    const input = { buildPlan, catalog: index, profileRules: [] };
    expect(evaluateBuildProfilePlausibility(input).resourcePlans).toContainEqual(
      expect.objectContaining({
        tag: "Rage",
        stage: "tree",
        passive: expect.objectContaining({ allocated: true, planned: true }),
      }),
    );
    expect(evaluateBoardMechanics(input).findings).toContainEqual(
      expect.objectContaining({
        kind: "met",
        code: "passiveTrigger",
        passive: expect.objectContaining({ id: FURIOUS_WELLSPRING, planned: true }),
      }),
    );
  });

  it("needs only the selected passives for the same points as the whole tree", () => {
    const tree = buildPassiveTreeIndex(read<GeneratedTreeDataset>("tree.json"));
    for (const [ascendancyName, picks] of [
      ["Shaman", wellspring],
      ["Master at Arms", bait],
    ] as const) {
      const { nodes: paid } = planAscendancyPoints({ tree, ascendancyName, picks });
      expect(
        collectOwnedPassives(passives, plan([], ascendancyName, picks)).map(({ id }) => id),
      ).toEqual(paid.map(({ nodeId }) => nodeId));
    }
  });
});
