import { describe, expect, it } from "vitest";
import rawSkillLevels from "../../../data/generated/skill-levels.json";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import rawTree from "../../../data/generated/tree.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type { AscendancyPick, BuildPlan } from "./build-plan-types.js";
import type {
  GeneratedSkillLevelsDataset,
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  collectPlannedPassiveBonuses,
  type PlannedPassiveBonuses,
} from "./passive-gain-sources.js";
import { buildSkillLevelIndex } from "./skill-levels.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { evaluateSupportVariant } from "./variant-comparison.js";

const dataset = rawTree as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
const skillLevels = buildSkillLevelIndex(
  rawSkillLevels as unknown as GeneratedSkillLevelsDataset,
);

const NOTHING: PlannedPassiveBonuses = {
  gains: [],
  attackIncrease: 0,
  uptime: [],
  mechanicUses: [],
};

function idOf(ascendancyName: string, name: string): number {
  const node = dataset.nodes.find(
    (entry) => entry.ascendancyName === ascendancyName && entry.name === name,
  );
  expect(node, name).toBeDefined();
  return node!.id;
}

function setup(
  ascendancyName: string,
  picks: readonly (string | AscendancyPick)[],
  skillId = "LunarAssault",
  /** The ascendancy the nodes belong to, if the build has another one. */
  nodesOf = ascendancyName,
) {
  const plan: BuildPlan = {
    ...REFERENCE_WOLF_BUILD,
    focusTags: [],
    meta: { ...REFERENCE_WOLF_BUILD.meta, ascendancyName },
    skillSlots: [{ id: "slot", role: "payoff", skillId, variants: [] }],
    ...(picks.length > 0
      ? {
          ascendancyPlan: {
            picks: picks.map((pick) =>
              typeof pick === "string" ? { nodeId: idOf(nodesOf, pick) } : pick,
            ),
          },
        }
      : {}),
  };
  const passives = collectPlannedPassiveBonuses(tree, plan, { skills, supports });
  const buildContext = (bonuses: PlannedPassiveBonuses | undefined) => ({
    plan,
    currentSlotId: "slot",
    skillsById,
    passives: bonuses,
  });
  const skill = skillsById.get(skillId)!;
  const explore = (bonuses: PlannedPassiveBonuses | undefined = passives) =>
    exploreCompatibleSupports(skill, "payoff", supports, {
      lineage: "include",
      skillLevels,
      buildContext: buildContext(bonuses),
    });
  const find = (name: string, bonuses?: PlannedPassiveBonuses) =>
    explore(bonuses)
      .groups.flatMap(({ variants }) => variants)
      .find(({ support }) => support.name === name)!;
  const compare = (name: string) =>
    evaluateSupportVariant(
      { id: "v", name: "v", supportIds: [supports.find((s) => s.name === name)!.id] },
      supports,
      { skill, skillLevels, buildContext: buildContext(passives) },
    ).damage;
  return { passives, explore, find, compare };
}

type Variant = ReturnType<ReturnType<typeof setup>["find"]>;
const areaOf = (variant: Variant, wanted: string) =>
  variant.gain.areas.find(({ area }) => area === wanted)!;

describe("planned ascendancy nodes in the support ranking (#322)", () => {
  it("lowers a Gain-as support next to Turning of the Seasons", () => {
    const { find, compare } = setup("Shaman", ["Turning of the Seasons"]);
    const damage = areaOf(find("Cold Attunement"), "damage");
    expect(areaOf(find("Cold Attunement", NOTHING), "damage").percent).toBe(25);
    // 25% extra cold damage, less half of the 6.67% fire and lightning, on top of 110%.
    expect(damage.percent).toBeCloseTo((25 - (20 / 3) / 2) / 1.1, 2);
    expect(
      damage.reducedBy?.map((source) => [
        source.gainedType,
        source.origin === "ascendancy" && source.nodeName.en,
      ]),
    ).toEqual([
      ["fire", "Turning of the Seasons"],
      ["cold", "Turning of the Seasons"],
      ["lightning", "Turning of the Seasons"],
    ]);

    const compared = compare("Cold Attunement");
    expect(compared.hitPercentDelta).toBeCloseTo(damage.percent!, 1);
    expect(compared.reducedBy).toEqual(damage.reducedBy);
  });

  it("changes nothing for the choice of an ascendancy alone", () => {
    const { passives, explore } = setup("Shaman", []);
    expect(passives).toEqual(NOTHING);
    expect(explore()).toEqual(
      exploreCompatibleSupports(skillsById.get("LunarAssault")!, "payoff", supports, {
        lineage: "include",
        skillLevels,
        buildContext: {
          plan: {
            ...REFERENCE_WOLF_BUILD,
            focusTags: [],
            skillSlots: [
              { id: "slot", role: "payoff", skillId: "LunarAssault", variants: [] },
            ],
          },
          currentSlotId: "slot",
          skillsById,
        },
      }),
    );
  });

  it("leaves out nodes of another ascendancy and beyond the points", () => {
    expect(setup("Oracle", ["Turning of the Seasons"], undefined, "Shaman").passives).toEqual(
      NOTHING,
    );
    // The first two need all 8 points.
    const { passives } = setup("Shaman", [
      "Furious Wellspring",
      "Avatar of Evolution",
      "Turning of the Seasons",
    ]);
    expect(passives.gains).toEqual([]);
  });

  it("counts small nodes on the way", () => {
    const { passives } = setup("Infiltrator", ["Expert Planning"]);
    expect(
      passives.uptime.map(({ percent, ascendancyNode }) => [percent, ascendancyNode?.en]),
    ).toEqual([
      [8, "Cooldown Recovery Rate"],
      [30, "Expert Planning"],
    ]);
  });

  it("names the nodes that already improve the uptime", () => {
    const { find } = setup("Infiltrator", ["Expert Planning"], "WolfLunarBlessing");
    const gain = areaOf(find("Cooldown Recovery I"), "duration");
    expect(gain.percent).toBeLessThan(
      areaOf(find("Cooldown Recovery I", NOTHING), "duration").percent!,
    );
    expect(gain.reducedByAscendancyUptime?.map(({ en }) => en)).toEqual([
      "Cooldown Recovery Rate",
      "Expert Planning",
    ]);
    expect(gain).not.toHaveProperty("reducedByTreeUptime");
  });

  it("names both the tree and the ascendancy if both improve the uptime", () => {
    const { passives, find } = setup("Infiltrator", ["Expert Planning"], "WolfLunarBlessing");
    const both = {
      ...passives,
      uptime: [
        { kind: "cooldownRecovery", percent: 10, skillTypes: [], forms: [] },
        ...passives.uptime,
      ],
    } as const;
    expect(areaOf(find("Cooldown Recovery I", both), "duration")).toMatchObject({
      reducedByTreeUptime: true,
      reducedByAscendancyUptime: [{ en: "Cooldown Recovery Rate" }, { en: "Expert Planning" }],
    });
  });

  it("leaves out bonuses of a Weapon Mastery, which need its weapon set", () => {
    const { passives } = setup("Master at Arms", ["Weapon Mastery: Pinpoint"]);
    expect(passives.uptime).toEqual([]);
  });

  it("warns if a support stops the state that a node builds on", () => {
    const { find } = setup("Stormweaver", ["Heavy Snows"]);
    const reason = find("Elemental Focus").cardDisplay!.rankingReason!;
    expect(reason).toMatchObject({ kind: "provenConflict", mechanic: "Chill" });
    expect(reason.passiveNotables).toMatchObject([
      { en: "Chill Duration", isAscendancy: true },
      { en: "Heavy Snows", isAscendancy: true },
    ]);
    // As for notables, it stays an open question if the data does not prove that the skill chills.
    const physical = setup("Stormweaver", ["Heavy Snows"], "WolfShred");
    const focus = physical.find("Elemental Focus");
    expect(focus.cardDisplay!.rankingReason!.kind).toBe("openCondition");
    expect(focus.recommendationScore).toBe(
      physical.find("Elemental Focus", NOTHING).recommendationScore,
    );
  });

  it("ignores what the planner does not understand", () => {
    for (const name of ["Furious Wellspring", "Wisdom of the Maji"]) {
      expect(setup("Shaman", [name]).passives, name).toEqual(NOTHING);
    }
  });

  it("reads the chosen option and the version of the ascendancy", () => {
    const THREADS_OF_CHAOS = idOf("Acolyte of Chayula", "Threads of Chaos");
    const LICH_MANA = 20772;
    const stats = ["Gain 5% of Damage as Extra Fire Damage"];
    const choices = tree.getNodeById(THREADS_OF_CHAOS)!.choices!;
    const changed = buildPassiveTreeIndex({
      ...dataset,
      nodes: dataset.nodes.map((node) =>
        node.id === THREADS_OF_CHAOS
          ? { ...node, choices: [{ ...choices[0]!, stats }, ...choices.slice(1)] }
          : node.id === LICH_MANA
            ? { ...node, classVariants: { "Abyssal Lich": { name: "Variant", stats } } }
            : node,
      ),
    });
    const fireFrom = (ascendancyName: string, pick: AscendancyPick) =>
      collectPlannedPassiveBonuses(
        changed,
        {
          ...REFERENCE_WOLF_BUILD,
          meta: { ...REFERENCE_WOLF_BUILD.meta, ascendancyName },
          ascendancyPlan: { picks: [pick] },
        },
        { skills, supports },
      )
        .gains.filter(({ gainedType }) => gainedType === "Fire")
        .map(({ ascendancyNode }) => ascendancyNode?.en);

    const [first, second] = choices.map(({ id }) => ({ nodeId: THREADS_OF_CHAOS, choiceId: id }));
    expect(fireFrom("Acolyte of Chayula", first!)).toEqual([choices[0]!.name]);
    expect(fireFrom("Acolyte of Chayula", second!)).toEqual([]);
    expect(fireFrom("Acolyte of Chayula", { nodeId: THREADS_OF_CHAOS })).toEqual([]);
    expect(fireFrom("Abyssal Lich", { nodeId: LICH_MANA })).toEqual(["Variant"]);
    expect(fireFrom("Lich", { nodeId: LICH_MANA })).toEqual([]);
  });
});
