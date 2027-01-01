import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import overlaps from "./__fixtures__/build-effect-overlaps.json";
import {
  collectBuildEffects,
  findCoveringEffects,
  getSkillEffect,
} from "./build-effects.js";
import { createEmptyBuildPlan } from "./build-plan.js";
import type { BuildSkillSlot } from "./build-plan-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { getKillExplosion } from "./kill-explosions.js";
import { evaluateSupportTargets } from "./meta-skill-sockets.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { toStandaloneSkill } from "./support-ranking.js";
import { evaluateSupportVariant } from "./variant-comparison.js";

const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
const supportsById = new Map(supports.map((support) => [support.id, support]));

const getSkill = (id: string) => skillsById.get(id)!;
const getSupport = (id: string) => supportsById.get(id)!;

function toSlot(
  skillId: string,
  supportIds: readonly string[] = [],
  id = `slot-${skillId}`,
): BuildSkillSlot {
  return {
    id,
    role: "clear",
    skillId,
    activeVariantId: "v1",
    variants: [{ id: "v1", name: "V1", supportIds }],
  };
}

const effectsOf = (...skillSlots: BuildSkillSlot[]) =>
  collectBuildEffects({ plan: { skillSlots }, skillsById }, supportsById);

/** Everything in the gem that the support works on. */
function getSupported(skill: SkillDefinition, support: SupportDefinition) {
  const { attribution } = evaluateSupportTargets(skill, support, [], []);
  return [
    ...(attribution.supportsMainSkill ? [skill] : []),
    ...(skill.secondarySkills ?? [])
      .filter(({ effectId }) => attribution.supportedSecondaryEffectIds?.includes(effectId))
      .map((entry) => toStandaloneSkill(skill, entry)),
  ];
}

const isCovered = (skill: string, support: string, by: string) =>
  findCoveringEffects(
    getSupport(support),
    getSupported(getSkill(skill), getSupport(support)),
    effectsOf(toSlot(by)),
  ).length > 0;

const KILL_TEXT = /\b(?:kill(?:s|ed|ing)?|slain|slay\w*|dies?|dead|death|dying|defeat\w*|shatter\w*)\b/i;

/**
 * Reviewed one by one: they give resources, charges or buffs, concern minions, corpses or objects,
 * need their own preparation of the enemy, or do not happen on every kill.
 */
const SKILLS_WITHOUT_RULE: readonly string[] = [
  "AncestralSpriits",
  "AscendancyBloodstalker",
  "AscendancyCovenantOfBeidat",
  "AscendancyCovenantOfGhorr",
  "AscendancyCovenantOfKtash",
  "AscendancyLifeRemnants",
  "AzmerianSwarm",
  "BloodBoil",
  "BloodhoundsMark",
  "BoneOffering",
  "CastOnMeleeKill",
  "CastOnMinionDeath",
  "ConcussiveTrap",
  "Contagion",
  "CrushingFear",
  "CullTheWeak",
  "CulturalBannerKarui",
  "Dominate",
  "Earthshatter",
  "EngulfInDarknessFromHitWithChaosSkillsPlayer",
  "ExplodingPoisonToad",
  "ForgeHammer",
  "FuturePast",
  "GrimFeast",
  "GuillotineDrop",
  "HarbingerOfMadness",
  "InevitableAgony",
  "InfernallCry",
  "KillingPalm",
  "LightlessStalker",
  "LivingBombPlayer",
  "ManaRemnants",
  "MantraOfDestruction",
  "MidnightStar",
  "MirrorOfRefraction",
  "PainOffering",
  "PowerSiphon",
  "RaiseHusk",
  "ReapersInvocation",
  "RemnantsOfKalguur",
  "RendingDash",
  "SanguineRevelry",
  "ShatteringPalm",
  "ShatteringSpite",
  "ShieldWall",
  "Shroud",
  "SiegeOfSands",
  "SiegeOfTime",
  "SkeletalStormMage",
  "SoulOffering",
  "SpiralingConspiracy",
  "SwordEviscerate",
  "TameBeast",
  "TearThroughReality",
  "TriggeredFleshChunksOnKill",
  "Unearth",
  "VipersBite",
  "VolatileDead",
  "WeaponmasterBloodLossReservation",
  "WerewolfPack",
];

const SUPPORTS_WITHOUT_RULE: readonly string[] = [
  "AmmoConservationSupportFour",
  "BeheadSupport",
  "BeheadSupportTwo",
  "BloodCoatingSupport",
  "BountySupport",
  "BountySupportTwo",
  "CannibalismSupport",
  "CannibalismSupportTwo",
  "CharmBountySupport",
  "CombustionSupport",
  "CrazedMinionsTwoSupport",
  "DeathmarchSupport",
  "EinharsBeastriteSupport",
  "EnergyShieldOnShockKillSupport",
  "EssenceHarvestSupport",
  "GloryOnKillSupport",
  "GuatelitzisAblationSupport",
  "HardyTotemsSupportThree",
  "HexBloomSupport",
  "ImpendingDoomSupport",
  "InfernalEmpowermentSupport",
  "LastGaspSupport",
  "LifeFlaskSupport",
  "ManaFlaskSupport",
  "RipSupport",
  "RunicExtractionSupport",
  "SandCoatedSupport",
  "SkitteringStoneSupport",
  "SkitteringStoneSupportTwo",
  "TearSupport",
  "TecrodsRevengeSupport",
  "VolatileShadesSupport",
];

describe("effects on kill in the catalog (#329)", () => {
  // Every entry was checked by hand against the game text.
  it("finds exactly the reviewed overlaps", () => {
    const found: Record<string, string[]> = {};
    for (const source of skills.filter(getSkillEffect)) {
      const effects = effectsOf(toSlot(source.id));
      for (const support of supports.filter(getKillExplosion)) {
        const covered = skills.filter(
          (skill) => findCoveringEffects(support, getSupported(skill, support), effects).length > 0,
        );
        if (covered.length > 0) {
          found[`${source.id} > ${support.id}`] = covered.map(({ id }) => id).sort();
        }
      }
    }
    expect(found).toEqual(overlaps);
  });

  it("reports new texts about kills that have no rule", () => {
    const hasKillText = ({ description, coreEffects }: SkillDefinition) =>
      [
        description,
        ...(coreEffects ?? []).flatMap(({ lines }) => lines.map(({ en }) => en)),
      ].some((text) => text && KILL_TEXT.test(text));
    expect(
      skills
        .filter((skill) => hasKillText(skill) && !getSkillEffect(skill))
        .map(({ id }) => id)
        .sort(),
    ).toEqual(SKILLS_WITHOUT_RULE);
    expect(
      supports
        .filter(
          (support) =>
            [support.description, ...support.effects.map(({ label }) => label)].some(
              (text) => text && KILL_TEXT.test(text),
            ) && !getKillExplosion(support),
        )
        .map(({ id }) => id)
        .sort(),
    ).toEqual(SUPPORTS_WITHOUT_RULE);
  });

  it("calls none of them useless, no game text says that they do not stack", () => {
    expect(
      skills.flatMap((skill) => getSkillEffect(skill) ?? []).every(({ stacks }) => stacks),
    ).toBe(true);
  });

  it("knows no two supports with the same state, which could cover each other", () => {
    const states = supports.flatMap((support) => getKillExplosion(support)?.state ?? []);
    expect(new Set(states).size).toBe(states.length);
  });
});

describe("findCoveringEffects (#329)", () => {
  it("covers Moonbeam, an attack, but no spell and no Herald", () => {
    expect(isCovered("WolfLunarBlessing", "FrozenSpiteSupport", "HeraldOfIce")).toBe(true);
    expect(isCovered("Comet", "FrozenSpiteSupport", "HeraldOfIce")).toBe(false);
    // The explosions of a Herald do not trigger the other one, nor itself.
    expect(isCovered("HeraldOfThunder", "FrozenSpiteSupport", "HeraldOfIce")).toBe(false);
    expect(isCovered("HeraldOfIce", "FrozenSpiteSupport", "HeraldOfIce")).toBe(false);
  });

  it("needs the same state", () => {
    expect(isCovered("WolfShred", "FrozenSpiteSupport", "HeraldOfThunder")).toBe(false);
    expect(isCovered("WolfShred", "BoneShrapnelSupport", "HeraldOfIce")).toBe(false);
  });

  it("does not count kills by totems and illusions", () => {
    expect(isCovered("ShockwaveTotem", "SupportBurstingPlague", "HeraldOfPlague")).toBe(false);
    expect(isCovered("Nightmare", "FrozenSpiteSupport", "HeraldOfIce")).toBe(false);
  });

  it("is empty as soon as one supported skill does not trigger the effect", () => {
    const find = (...ids: string[]) =>
      findCoveringEffects(
        getSupport("FrozenSpiteSupport"),
        ids.map(getSkill),
        effectsOf(toSlot("HeraldOfIce")),
      );
    expect(find("WolfShred")).toHaveLength(1);
    expect(find("WolfShred", "Comet")).toHaveLength(0);
  });

  it("names a skill once and ignores supports of the build", () => {
    const effects = effectsOf(
      toSlot("HeraldOfIce", [], "a"),
      toSlot("HeraldOfIce", [], "b"),
      toSlot("WolfPounce", ["FrozenSpiteSupport"]),
    );
    expect(effects.map(({ source }) => source.kind)).toEqual(["skill", "skill", "support"]);
    const covering = findCoveringEffects(
      getSupport("FrozenSpiteSupport"),
      [getSkill("WolfShred")],
      effects,
    );
    expect(covering.map(({ source }) => source.id)).toEqual(["HeraldOfIce"]);
  });

  it("does not count an empty plan or unknown skills", () => {
    expect(collectBuildEffects(undefined, supportsById)).toEqual([]);
    expect(
      collectBuildEffects({ plan: { skillSlots: [toSlot("HeraldOfIce")] } }, supportsById),
    ).toEqual([]);
  });
});

describe("support card and variant comparison agree (#329)", () => {
  const shred = getSkill("WolfShred");

  function judge(withHerald: boolean, supportIds: readonly string[]) {
    const current = toSlot("WolfShred", supportIds);
    const buildContext = {
      plan: createEmptyBuildPlan({
        id: "b",
        name: "B",
        className: "Druid",
        skillSlots: [current, ...(withHerald ? [toSlot("HeraldOfIce")] : [])],
      }),
      currentSlotId: current.id,
      skillsById,
    };
    const before = JSON.stringify(buildContext.plan);
    const { groups } = exploreCompatibleSupports(shred, "clear", supports, {
      socketedSupportIds: supportIds,
      buildContext,
    });
    const card = groups.flatMap(({ variants }) => variants).find(
      ({ support }) => support.id === "FrozenSpiteSupport",
    );
    const variant = evaluateSupportVariant(current.variants[0]!, supports, {
      skill: shred,
      buildContext,
    });
    // The list is derived each time, nothing is added to the plan.
    expect(JSON.stringify(buildContext.plan)).toBe(before);
    return { card, variant };
  }

  it("names the Herald in both, whether the support is socketed or not", () => {
    const { card: open } = judge(true, []);
    const { card, variant } = judge(true, ["FrozenSpiteSupport"]);
    const names = [getSkill("HeraldOfIce").localizedName];
    expect(open?.gain?.coveredBy).toEqual(names);
    expect(card?.gain?.coveredBy).toEqual(names);
    expect(variant.coveredSupports).toEqual([
      { supportId: "FrozenSpiteSupport", supportName: "Frozen Spite", coveredBy: names },
    ]);
  });

  it("names nothing without the Herald, a support does not cover itself", () => {
    const { card, variant } = judge(false, ["FrozenSpiteSupport"]);
    expect(card?.gain).toBeDefined();
    expect(card?.gain?.coveredBy).toBeUndefined();
    expect(variant.coveredSupports).toEqual([]);
  });
});
