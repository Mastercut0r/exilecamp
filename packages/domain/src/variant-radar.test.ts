import { describe, expect, it } from "vitest";
import type { SupportVariant } from "./build-plan.js";
import type { SupportDefinition } from "./data-types.js";
import {
  compareSupportVariants,
  evaluateSupportVariant,
} from "./variant-comparison.js";
import {
  buildComparisonRadarProfiles,
  MAX_RADAR_VARIANTS,
  normalizeVariantToRadarProfile,
  RADAR_AXIS_KEYS,
  RADAR_MAX_SCORE,
  RADAR_MIN_SCORE,
  RADAR_NEUTRAL_SCORE,
} from "./variant-radar.js";

function makeSupport(
  overrides: Partial<SupportDefinition> & { id: string; name: string },
): SupportDefinition {
  return {
    localizedName: { en: overrides.name },
    gemId: `Metadata/Items/Gems/SupportGem${overrides.id}`,
    grantedEffectId: `Support${overrides.id}`,
    gemFamily: overrides.id,
    tier: 1,
    isLineage: false,
    reqStr: 0,
    reqDex: 0,
    reqInt: 0,
    tags: [],
    tagString: "",
    description: "",
    manaMultiplier: 0,
    requireSkillTypes: [],
    excludeSkillTypes: [],
    addSkillTypes: [],
    ignoreMinionTypes: false,
    constantStats: [],
    stats: [],
    intents: [],
    effects: [],
    drawbacks: [],
    addsProduces: [],
    addsConsumes: [],
    isCurated: false,
    ...overrides,
  };
}

const SUP_RAPID = makeSupport({
  id: "sup-rapid",
  name: "Rapid Attacks I",
  manaMultiplier: 0,
  effects: [
    {
      kind: "increasedSpeed",
      value: 15,
      label: "+15% increased Speed",
      statId: "attack_speed_+%",
    },
  ],
});

const SUP_CONC_BURST = makeSupport({
  id: "sup-conc",
  name: "Concentrated Burst",
  manaMultiplier: 35,
  effects: [
    {
      kind: "moreDamage",
      value: 40,
      label: "+40% more Damage",
      statId: "support_conc_damage_+%_final",
    },
  ],
  drawbacks: [
    { kind: "manaMultiplier", value: 35, label: "+35% Mana Cost" },
    {
      kind: "lessArea",
      value: -35,
      label: "-35% Area of Effect",
      statId: "support_conc_area_+%_final",
    },
    {
      kind: "lessSpeed",
      value: -20,
      label: "-20% less Attack Speed",
      statId: "support_conc_speed_+%_final",
    },
  ],
});

const SUP_MAGNIFIED = makeSupport({
  id: "sup-mag",
  name: "Magnified Effect",
  manaMultiplier: 20,
  effects: [
    {
      kind: "areaOfEffect",
      value: 30,
      label: "+30% increased Area of Effect",
    },
    {
      kind: "chain",
      value: 1,
      label: "+1 Chain",
    },
  ],
  drawbacks: [{ kind: "manaMultiplier", value: 20, label: "+20% Mana Cost" }],
});

const SUP_CONTROL = makeSupport({
  id: "sup-ctrl",
  name: "Frostbite Conduit",
  manaMultiplier: 10,
  addsProduces: ["Freeze", "Exposure"],
  effects: [
    {
      kind: "ailmentBuildup",
      value: 40,
      label: "+40% Freeze Buildup",
    },
  ],
  drawbacks: [{ kind: "manaMultiplier", value: 10, label: "+10% Mana Cost" }],
});

const SUP_MANA_COMFORT = makeSupport({
  id: "sup-comfort",
  name: "Inspiration Comfort",
  manaMultiplier: -20,
  effects: [
    {
      kind: "manaEfficiency",
      value: 20,
      label: "20% reduced Mana Cost",
    },
    {
      kind: "duration",
      value: 40,
      label: "+40% Skill Effect Duration",
    },
  ],
});

const SUP_EXTREME_BONUS = makeSupport({
  id: "sup-extreme-pos",
  name: "Overdrive",
  manaMultiplier: -60,
  addsProduces: ["Freeze", "Shock", "ArmourBreak"],
  effects: [
    { kind: "moreDamage", value: 200, label: "+200% more Damage" },
    { kind: "moreSpeed", value: 80, label: "+80% more Speed" },
    { kind: "areaOfEffect", value: 100, label: "+100% Area of Effect" },
    { kind: "ailmentBuildup", value: 100, label: "+100% Ailment" },
    { kind: "manaEfficiency", value: 50, label: "50% Mana Efficiency" },
  ],
});

const SUP_EXTREME_PENALTY = makeSupport({
  id: "sup-extreme-neg",
  name: "Leaden Weight",
  manaMultiplier: 120,
  drawbacks: [
    { kind: "manaMultiplier", value: 120, label: "+120% Mana Cost" },
    { kind: "lessDamage", value: -70, label: "-70% less Damage" },
    { kind: "lessSpeed", value: -50, label: "-50% less Speed" },
    { kind: "lessArea", value: -60, label: "-60% Area of Effect" },
    { kind: "addedCooldown", value: 6000, label: "6s Cooldown" },
  ],
});

const ALL_SUPPORTS: readonly SupportDefinition[] = [
  SUP_RAPID,
  SUP_CONC_BURST,
  SUP_MAGNIFIED,
  SUP_CONTROL,
  SUP_MANA_COMFORT,
  SUP_EXTREME_BONUS,
  SUP_EXTREME_PENALTY,
];

describe("variant-radar normalization", () => {
  it("maps an empty support variant to exact neutral (50) on all 5 axes in canonical order", () => {
    const emptyVariant: SupportVariant = {
      id: "var-empty",
      name: "Default",
      supportIds: [],
    };
    const evaluation = evaluateSupportVariant(emptyVariant, ALL_SUPPORTS);
    const profile = normalizeVariantToRadarProfile(evaluation);

    expect(profile.variantId).toBe("var-empty");
    expect(profile.variantName).toBe("Default");
    expect(profile.supportCount).toBe(0);
    expect(profile.neutralScore).toBe(RADAR_NEUTRAL_SCORE);
    expect(profile.axes.map((axis) => axis.key)).toEqual([...RADAR_AXIS_KEYS]);

    for (const axis of profile.axes) {
      expect(axis.score).toBe(RADAR_NEUTRAL_SCORE);
      expect(axis.deltaFromNeutral).toBe(0);
      expect(axis.polarity).toBe("neutral");
    }
  });

  it("indents negative trade-offs (-20% Speed, -35% Area, +35% Mana) clearly below the neutral reference line", () => {
    const variant: SupportVariant = {
      id: "var-conc",
      name: "Heavy Boss",
      supportIds: [SUP_CONC_BURST.id],
    };
    const evaluation = evaluateSupportVariant(variant, ALL_SUPPORTS);
    const profile = normalizeVariantToRadarProfile(evaluation);

    // Combined DPS = 1.4 * 0.8 = 1.12 (+12%) -> slightly above neutral
    expect(profile.byKey.damage.score).toBeGreaterThan(RADAR_NEUTRAL_SCORE);
    expect(profile.byKey.damage.raw.combinedPercentDelta).toBe(12);

    // -20% Speed -> clearly indented below 50
    expect(profile.byKey.speedFeel.score).toBeLessThan(30);
    expect(profile.byKey.speedFeel.polarity).toBe("negative");
    expect(profile.byKey.speedFeel.raw.speedPercentDelta).toBe(-20);

    // -35% Area (score -7) -> clearly indented below 50
    expect(profile.byKey.aoeClear.score).toBeLessThan(25);
    expect(profile.byKey.aoeClear.polarity).toBe("negative");
    expect(profile.byKey.aoeClear.raw.areaPercentDelta).toBe(-35);

    // +35% Mana + 2 non-mana drawbacks -> clearly indented below 50
    expect(profile.byKey.manaComfort.score).toBeLessThan(25);
    expect(profile.byKey.manaComfort.polarity).toBe("negative");
    expect(profile.byKey.manaComfort.raw.manaPercentDelta).toBe(35);
  });

  it("keeps +20% Mana Cost visibly indented below neutral even when paired with a secondary duration comfort effect", () => {
    const supElem = makeSupport({
      id: "sup-elem",
      name: "Elemental Armament I",
      manaMultiplier: 20,
      effects: [{ kind: "moreDamage", value: 20, label: "+20% more Damage" }],
      drawbacks: [{ kind: "manaMultiplier", value: 20, label: "+20% Mana Cost" }],
    });
    const supIceBite = makeSupport({
      id: "sup-ice-bite",
      name: "Ice Bite I",
      manaMultiplier: 0,
      effects: [
        { kind: "addedDamage", value: 25, label: "+25% extra/added Damage" },
        { kind: "duration", value: 50, label: "+50% Duration" },
      ],
    });

    const profile = normalizeVariantToRadarProfile(
      evaluateSupportVariant(
        {
          id: "v-lunar",
          name: "Default",
          supportIds: [SUP_RAPID.id, supIceBite.id, supElem.id],
        },
        [SUP_RAPID, supIceBite, supElem],
      ),
    );

    // 50 - (20/60)*50 + 4 = 37 -> clearly indented well inside the 50% neutral ring
    expect(profile.byKey.manaComfort.score).toBe(37);
    expect(profile.byKey.manaComfort.polarity).toBe("negative");
    expect(profile.byKey.manaComfort.contributorSupportIds).toEqual([
      supElem.id,
      supIceBite.id,
    ]);
  });

  it("distinguishes Smooth Clear (AoE + Speed) vs Control vs Comfort profiles transparently", () => {
    const clearProfile = normalizeVariantToRadarProfile(
      evaluateSupportVariant(
        {
          id: "v-clear",
          name: "Smooth Clear",
          supportIds: [SUP_RAPID.id, SUP_MAGNIFIED.id],
        },
        ALL_SUPPORTS,
      ),
    );
    const controlProfile = normalizeVariantToRadarProfile(
      evaluateSupportVariant(
        {
          id: "v-ctrl",
          name: "Control Setup",
          supportIds: [SUP_CONTROL.id],
        },
        ALL_SUPPORTS,
      ),
    );
    const comfortProfile = normalizeVariantToRadarProfile(
      evaluateSupportVariant(
        {
          id: "v-comfort",
          name: "Mana Saver",
          supportIds: [SUP_MANA_COMFORT.id],
        },
        ALL_SUPPORTS,
      ),
    );

    // Smooth Clear spikes in Speed & AoE, dips slightly in Mana (+20%)
    expect(clearProfile.byKey.speedFeel.score).toBeGreaterThan(65);
    expect(clearProfile.byKey.speedFeel.contributorSupportIds).toEqual([
      SUP_RAPID.id,
    ]);
    expect(clearProfile.byKey.aoeClear.score).toBeGreaterThan(90);
    expect(clearProfile.byKey.aoeClear.contributorSupportIds).toEqual([
      SUP_MAGNIFIED.id,
    ]);
    expect(clearProfile.byKey.manaComfort.score).toBeLessThan(RADAR_NEUTRAL_SCORE);
    expect(clearProfile.byKey.manaComfort.contributorSupportIds).toEqual([
      SUP_MAGNIFIED.id,
    ]);
    expect(clearProfile.byKey.controlSynergy.contributorSupportIds).toEqual([]);

    // Control spikes in Control/Synergy and preserves addedProduces metadata
    expect(controlProfile.byKey.controlSynergy.score).toBeGreaterThan(80);
    expect(controlProfile.byKey.controlSynergy.contributorSupportIds).toEqual([
      SUP_CONTROL.id,
    ]);
    expect(controlProfile.byKey.controlSynergy.raw.addedProduces).toEqual([
      "Exposure",
      "Freeze",
    ]);

    // Mana comfort extends well above 50
    expect(comfortProfile.byKey.manaComfort.score).toBeGreaterThan(80);
    expect(comfortProfile.byKey.manaComfort.polarity).toBe("positive");
    expect(comfortProfile.byKey.manaComfort.raw.manaPercentDelta).toBe(-20);
    expect(comfortProfile.byKey.manaComfort.contributorSupportIds).toEqual([
      SUP_MANA_COMFORT.id,
    ]);
  });

  it("clamps extreme positive and negative values strictly within [0, 100]", () => {
    const posProfile = normalizeVariantToRadarProfile(
      evaluateSupportVariant(
        {
          id: "v-pos",
          name: "Maxed",
          supportIds: [SUP_EXTREME_BONUS.id],
        },
        ALL_SUPPORTS,
      ),
    );
    for (const axis of posProfile.axes) {
      expect(axis.score).toBeGreaterThanOrEqual(RADAR_MIN_SCORE);
      expect(axis.score).toBeLessThanOrEqual(RADAR_MAX_SCORE);
      expect(axis.score).toBe(RADAR_MAX_SCORE);
    }

    const negProfile = normalizeVariantToRadarProfile(
      evaluateSupportVariant(
        {
          id: "v-neg",
          name: "Penalized",
          supportIds: [SUP_EXTREME_PENALTY.id],
        },
        ALL_SUPPORTS,
      ),
    );
    expect(negProfile.byKey.damage.score).toBe(RADAR_MIN_SCORE);
    expect(negProfile.byKey.speedFeel.score).toBe(RADAR_MIN_SCORE);
    expect(negProfile.byKey.aoeClear.score).toBe(RADAR_MIN_SCORE);
    expect(negProfile.byKey.manaComfort.score).toBe(RADAR_MIN_SCORE);
    // Control has no negative score -> remains at neutral 50
    expect(negProfile.byKey.controlSynergy.score).toBe(RADAR_NEUTRAL_SCORE);
  });

  it("caps buildComparisonRadarProfiles at MAX_RADAR_VARIANTS (3) deterministically", () => {
    const variants: SupportVariant[] = [
      { id: "v1", name: "Default", supportIds: [SUP_RAPID.id] },
      { id: "v2", name: "Clear", supportIds: [SUP_MAGNIFIED.id] },
      { id: "v3", name: "Control", supportIds: [SUP_CONTROL.id] },
      { id: "v4", name: "Extra", supportIds: [SUP_MANA_COMFORT.id] },
    ];
    const comparison = compareSupportVariants(variants, ALL_SUPPORTS);
    const profiles = buildComparisonRadarProfiles(comparison);

    expect(profiles).toHaveLength(MAX_RADAR_VARIANTS);
    expect(profiles.map((p) => p.variantId)).toEqual(["v1", "v2", "v3"]);
  });
});
