import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import type { ComboCatalog } from "./combo-types.js";
import type { GeneratedSkillsDataset, GeneratedSupportsDataset } from "./data-types.js";
import { canUseTopic, collectBuildTraits, type PassiveTopic } from "./passive-reach.js";

const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};

const traitsCache = new Map<string, ReturnType<typeof collectBuildTraits>>();

function getTraits(skillId: string, supportIds: readonly string[] = [], socketed?: string) {
  const key = `${skillId}|${supportIds.join(",")}|${socketed ?? ""}`;
  const cached = traitsCache.get(key);
  if (cached) return cached;
  const traits = collectBuildTraits({
    catalog,
    buildPlan: {
      skillSlots: [
        {
          id: "slot",
          role: "payoff",
          skillId,
          activeVariantId: "variant",
          variants: [
            {
              id: "variant",
              name: "Variant",
              supportIds: [...supportIds],
              ...(socketed ? { socketedSkillIds: [socketed] } : {}),
            },
          ],
        },
      ],
    } as unknown as Parameters<typeof collectBuildTraits>[0]["buildPlan"],
  });
  traitsCache.set(key, traits);
  return traits;
}

/** No topic of its own, so only the support can bring one. */
const PLAIN_SKILL = "LightningArrow";

describe("topics from the game text (#341)", () => {
  // Fails if a patch adds or rewords skills. Read their descriptions before updating a list.
  it.each<[PassiveTopic, string[], string[]]>([
    [
      "skill.stealth",
      [
        "AscendancyBloodstalker",
        "CurtainCall",
        "Duplicity",
        "Eclipse",
        "IntoTheShadows",
        "ShadowstepReservation",
        "Shroud",
      ],
      [
        "DarkTortureSupport",
      ],
    ],
    [
      "skill.impale",
      [
        "BonespearField",
        "Bonestorm",
        "ClusterTrap",
        "EtherealKnives",
        "GravenStakes",
        "ShrapnelTrap",
        "TriggeredImpalingBladeOnStun",
        "VileDisruption",
        "WhirlingBlades",
      ],
      [
        "CrystallineShardsSupport",
        "ImpaleSupport",
        "ImpalingBladeSupportThree",
        "ImpalingBladeSupportTwo",
      ],
    ],
    [
      "skill.detonatable",
      [
        "AscendancyPoisonousConcoction",
        "ClusterTrap",
        "CorpseCloud",
        "CorpsewadeCorpseCloud",
        "ExplosiveSpear",
        "GasArrow",
        "OilBarrage",
        "OilGrenade",
        "PestilentVolley",
        "PoisonTrap",
        "RapidAssault",
        "ReleaseToxins",
        "StormblastBolts",
        "StormLance",
        "ToxicGrenade",
      ],
      [
        "CalculatedTrapsSupport",
        "PlannedFuseSupport",
      ],
    ],
  ])("%s", (topic, skills, supports) => {
    expect(
      catalog.skills.filter(({ id }) => canUseTopic(topic, getTraits(id))).map(({ id }) => id),
    ).toEqual(skills);
    expect(
      catalog.supports
        .filter(({ id }) => canUseTopic(topic, getTraits(PLAIN_SKILL, [id])))
        .map(({ id }) => id),
    ).toEqual(supports);
  });

  it("counts for the slot and the whole build, also from socketed skills", () => {
    const traits = getTraits(PLAIN_SKILL, [], "Bonestorm");
    expect(canUseTopic("skill.impale", traits)).toBe(true);
    expect(canUseTopic("skill.impale", traits.slots.get("slot")!)).toBe(true);
    expect(canUseTopic("skill.stealth", traits)).toBe(false);
  });

  it("does not take a Detonator for something to detonate", () => {
    const traits = getTraits("RollingMagma");
    expect(canUseTopic("skill.detonator", traits)).toBe(true);
    expect(canUseTopic("skill.detonatable", traits)).toBe(false);
  });
});

describe("infusions, fissures, and Remnants from the game text (#270)", () => {
  // Fails if a patch adds or rewords skills. Read their descriptions before updating a list.
  const withTrace = (trace: string) =>
    catalog.skills.filter((skill) => getTraits(skill.id).traces.has(trace)).map(({ id }) => id);

  it.each([
    ["consumes cold infusion", ["ArohonguiBloodMoon", "Firestorm", "FrostDarts", "IceNova", "ShardOfWinter", "Spark"]],
    ["consumes fire infusion", ["BallLightning", "CandlemakersIncinerate", "Comet", "Fireball", "Firestorm", "Incinerate"]],
    ["consumes lightning infusion", ["Arc", "EmberFusillade", "Firestorm", "FlameWall", "FrostWall"]],
    ["creates cold infusion", ["FrostBomb", "SiphonElements", "Snap"]],
    ["creates fire infusion", ["LivingBombPlayer", "SiphonElements", "Snap"]],
    ["creates lightning infusion", ["LightningWarp", "OrbOfStorms", "SiphonElements", "Snap"]],
    ["molten fissure", ["BearFuryOfTheMountain", "ForgeHammer", "MoltenCrash", "VolcanicFissure"]],
    ["scaling remnant", ["AscendancyLifeRemnants", "ManaRemnants", "RemnantsOfKalguur", "SanguineRevelry"]],
  ])("%s", (trace, skills) => {
    expect(withTrace(trace)).toEqual(skills);
  });
});
