import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import { createEmptyBuildPlan, type SupportVariant } from "./build-plan.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import {
  compareSupportVariants,
  detectBuildSupportConflicts,
  evaluateSupportVariant,
  getBuildActiveSupportUsage,
} from "./variant-comparison.js";

const skillsDataset = rawSkillsData as unknown as GeneratedSkillsDataset;
const supportsDataset = rawSupportsData as unknown as GeneratedSupportsDataset;

function makeSkill(
  overrides: Partial<SkillDefinition> & { id: string; name?: string },
): SkillDefinition {
  const name = overrides.name ?? overrides.id;
  return {
    name,
    localizedName: { en: name },
    gemId: `Metadata/Items/Gems/${overrides.id}`,
    grantedEffectId: overrides.id,
    gemType: "Attack",
    tier: 1,
    reqStr: 0,
    reqDex: 0,
    reqInt: 0,
    weaponRequirements: [],
    tags: [],
    tagString: "",
    skillTypes: ["Attack", "Hit", "Melee", "Area"],
    description: "",
    constantStats: [],
    stats: [],
    produces: [],
    consumes: [],
    isCurated: false,
    ...overrides,
  };
}

function makeSupport(
  overrides: Partial<SupportDefinition> & { id: string; name?: string },
): SupportDefinition {
  const name = overrides.name ?? overrides.id;
  return {
    name,
    localizedName: { en: name },
    gemId: `Metadata/Items/Gems/Support/${overrides.id}`,
    grantedEffectId: overrides.id,
    gemFamily: overrides.gemFamily ?? name,
    tier: 1,
    isLineage: false,
    reqStr: 0,
    reqDex: 0,
    reqInt: 0,
    tags: ["support"],
    tagString: "Support",
    description: "",
    manaMultiplier: 0,
    requireSkillTypes: [],
    excludeSkillTypes: [],
    addSkillTypes: [],
    ignoreMinionTypes: false,
    constantStats: [],
    stats: [],
    intents: ["damage"],
    effects: [],
    drawbacks: [],
    addsProduces: [],
    addsConsumes: [],
    isCurated: false,
    ...overrides,
  };
}

describe("evaluateSupportVariant (synthetic unit tests)", () => {
  it("handles an empty variant and unknown support IDs gracefully", () => {
    const variant: SupportVariant = {
      id: "v-empty",
      name: "Empty",
      supportIds: ["DoesNotExist"],
    };

    const result = evaluateSupportVariant(variant, []);

    expect(result.variantId).toBe("v-empty");
    expect(result.variantName).toBe("Empty");
    expect(result.socketCount).toBe(1);
    expect(result.resolvedSupports).toEqual([]);
    expect(result.unknownSupportIds).toEqual(["DoesNotExist"]);
    expect(result.damage.isApproximation).toBe(true);
    expect(result.damage.combinedMultiplier).toBe(1);
    expect(result.damage.combinedPercentDelta).toBe(0);
    expect(result.damage.breakdown).toEqual([]);
    expect(result.speedFeel.rating).toBe("neutral");
    expect(result.aoeClear.rating).toBe("neutral");
    expect(result.controlSynergy.score).toBe(0);
    expect(result.costsAndTradeoffs.manaMultiplier).toBe(1);
    expect(result.costsAndTradeoffs.manaPercentDelta).toBe(0);
    expect(result.costsAndTradeoffs.tradeOffCount).toBe(0);
    expect(result.buildConflicts).toEqual([]);
  });

  it("computes Hit x Speed damage orientation factor with transparent per-support breakdown", () => {
    const heavyHit = makeSupport({
      id: "HeavyHit",
      name: "Heavy Hit",
      manaMultiplier: 20,
      effects: [
        {
          kind: "moreDamage",
          value: 35,
          statId: "support_heavy_damage_+%_final",
          label: "+35% more Damage",
        },
        {
          kind: "penetration",
          value: 15,
          statId: "support_heavy_penetration",
          label: "15% Penetration / Res reduction",
        },
      ],
      drawbacks: [
        { kind: "manaMultiplier", value: 20, label: "+20% Mana Cost" },
        {
          kind: "lessSpeed",
          value: -10,
          statId: "support_heavy_attack_speed_+%_final",
          label: "-10% less Speed",
        },
      ],
      feelSummary: {
        en: "Heavy, deliberate strikes.",
        de: "Wuchtige, langsamere Schläge.",
      },
      isCurated: true,
    });

    const quickStep = makeSupport({
      id: "QuickStep",
      name: "Quick Step",
      manaMultiplier: 10,
      effects: [
        {
          kind: "increasedSpeed",
          value: 20,
          statId: "attack_speed_+%",
          label: "+20% increased Speed",
        },
        {
          kind: "crit",
          value: 30,
          statId: "critical_strike_chance_+%",
          label: "+30% Critical bonus",
        },
      ],
      drawbacks: [
        { kind: "manaMultiplier", value: 10, label: "+10% Mana Cost" },
      ],
    });

    const result = evaluateSupportVariant(
      {
        id: "v1",
        name: "Balanced",
        supportIds: ["HeavyHit", "QuickStep"],
      },
      [heavyHit, quickStep],
    );

    // Hit = 1.35 (+35%), Speed = 0.90 * 1.20 = 1.08 (+8%), Combined = 1.35 * 1.08 = 1.458 (+45.8%)
    expect(result.damage.isApproximation).toBe(true);
    expect(result.damage.hitMultiplier).toBe(1.35);
    expect(result.damage.hitPercentDelta).toBe(35);
    expect(result.damage.speedMultiplier).toBe(1.08);
    expect(result.damage.speedPercentDelta).toBe(8);
    expect(result.damage.combinedMultiplier).toBe(1.458);
    expect(result.damage.combinedPercentDelta).toBe(45.8);
    expect(result.damage.hasConditionalModifiers).toBe(false);

    // Transparent breakdown ("Why +45.8%?") separates hit and speed contributors
    expect(result.damage.breakdown).toEqual([
      {
        supportId: "HeavyHit",
        supportName: "Heavy Hit",
        category: "hitDamage",
        mode: "multiplicative",
        percentDelta: 35,
        multiplier: 1.35,
        label: "+35% more Damage",
        glossaryKey: "moreDamage",
        statId: "support_heavy_damage_+%_final",
      },
      {
        supportId: "HeavyHit",
        supportName: "Heavy Hit",
        category: "speed",
        mode: "multiplicative",
        percentDelta: -10,
        multiplier: 0.9,
        label: "-10% less Speed",
        glossaryKey: "lessSpeed",
        statId: "support_heavy_attack_speed_+%_final",
      },
      {
        supportId: "QuickStep",
        supportName: "Quick Step",
        category: "speed",
        mode: "additive",
        percentDelta: 20,
        multiplier: 1.2,
        label: "+20% increased Speed",
        glossaryKey: "increasedSpeed",
        statId: "attack_speed_+%",
      },
    ]);

    // Qualitative damage effects (penetration, crit) are listed separately without invented weights
    expect(result.damage.qualitativeNotes).toHaveLength(2);
    expect(result.damage.qualitativeNotes.map((n) => n.kind)).toEqual([
      "penetration",
      "crit",
    ]);

    // Speed & feel profile
    expect(result.speedFeel.rating).toBe("faster");
    expect(result.speedFeel.feelNotes).toEqual([
      {
        supportId: "HeavyHit",
        supportName: "Heavy Hit",
        feelSummary: {
          en: "Heavy, deliberate strikes.",
          de: "Wuchtige, langsamere Schläge.",
        },
      },
    ]);

    // Costs & trade-offs: 1.20 * 1.10 = 1.32 (+32% Mana Cost)
    expect(result.costsAndTradeoffs.manaMultiplier).toBe(1.32);
    expect(result.costsAndTradeoffs.manaPercentDelta).toBe(32);
    expect(result.costsAndTradeoffs.manaBreakdown).toHaveLength(2);
    expect(result.costsAndTradeoffs.drawbacks).toHaveLength(1);
    expect(result.costsAndTradeoffs.drawbacks[0]?.kind).toBe("lessSpeed");
    expect(result.costsAndTradeoffs.allDrawbacks).toHaveLength(3);
    expect(result.costsAndTradeoffs.tradeOffCount).toBe(2); // 1 non-mana drawback + net mana increase
  });

  it("flags conditional damage multipliers and guards against non-direct buildup or off-type stats", () => {
    const finisher = makeSupport({
      id: "Finisher",
      name: "Finisher",
      effects: [
        {
          kind: "moreDamage",
          value: 40,
          statId: "support_finisher_damage_vs_enemies_on_low_life_+%_final",
          label: "+40% more Damage",
        },
      ],
    });

    const stunBuildup = makeSupport({
      id: "HeavyStunner",
      name: "Heavy Stunner",
      effects: [
        {
          kind: "moreDamage",
          value: 300,
          statId: "support_overpower_hit_damage_stun_multiplier_+%_final",
          label: "+300% more Damage",
        },
      ],
      drawbacks: [
        {
          kind: "lessDamage",
          value: -20,
          statId: "support_overpower_damage_+%_final",
          label: "-20% less Damage",
        },
      ],
    });

    const elementalLock = makeSupport({
      id: "ColdGain",
      name: "Cold Gain",
      effects: [
        {
          kind: "addedDamage",
          value: 25,
          statId: "non_skill_base_all_damage_%_to_gain_as_cold",
          label: "+25% extra/added Damage",
        },
      ],
      drawbacks: [
        {
          kind: "lessDamage",
          value: -50,
          statId: "support_fire_and_lightning_damage_+%_final",
          label: "-50% less Damage",
        },
      ],
    });

    const result = evaluateSupportVariant(
      {
        id: "v-guard",
        name: "Guarded",
        supportIds: ["Finisher", "HeavyStunner", "ColdGain"],
      },
      [finisher, stunBuildup, elementalLock],
    );

    // Hit = 1.40 (Finisher) * 0.80 (HeavyStunner generic -20%) = 1.12 (+12%)
    // Neither +300% stun multiplier nor -50% off-element restriction distorts hitMultiplier
    expect(result.damage.hitMultiplier).toBe(1.12);
    expect(result.damage.hitPercentDelta).toBe(12);
    expect(result.damage.hasConditionalModifiers).toBe(true);
    expect(result.damage.breakdown[0]?.isConditional).toBe(true);

    // Stun buildup multiplier is routed into controlSynergy
    expect(
      result.controlSynergy.effects.some(
        (e) => e.supportId === "HeavyStunner" && e.kind === "stunBuildup",
      ),
    ).toBe(true);

    // Off-type lessDamage remains visible in costsAndTradeoffs.drawbacks
    expect(
      result.costsAndTradeoffs.drawbacks.some(
        (d) =>
          d.supportId === "ColdGain" &&
          d.statId === "support_fire_and_lightning_damage_+%_final",
      ),
    ).toBe(true);
  });

  it("evaluates AoE/Clear, Control/Synergy (addedProduces/addedConsumes), cooldowns, and negative mana cost", () => {
    const wideArea = makeSupport({
      id: "WideArea",
      name: "Wide Area",
      manaMultiplier: 30,
      effects: [
        { kind: "areaOfEffect", value: 40, label: "+40% Area of Effect" },
        { kind: "aftershock", value: 25, label: "25% Aftershock / AoE proc" },
      ],
      drawbacks: [
        { kind: "manaMultiplier", value: 30, label: "+30% Mana Cost" },
      ],
    });

    const frostBreaker = makeSupport({
      id: "FrostBreaker",
      name: "Frost Breaker",
      manaMultiplier: -10,
      addsProduces: ["ArmourBreak", "Freeze"],
      addsConsumes: ["Chill"],
      effects: [
        { kind: "armourBreak", value: 50, label: "+50% Armour Break" },
        { kind: "manaEfficiency", value: 10, label: "-10% Mana Cost" },
      ],
      drawbacks: [
        {
          kind: "addedCooldown",
          value: 4000,
          statId: "cooldown_time_ms",
          label: "4s cooldown/interval",
        },
        {
          kind: "cannotInflictAilment",
          statId: "never_ignite",
          label: "Never Ignite",
        },
      ],
    });

    const result = evaluateSupportVariant(
      {
        id: "v-clear-ctrl",
        name: "Clear & Control",
        supportIds: ["WideArea", "FrostBreaker"],
      },
      [wideArea, frostBreaker],
    );

    // AoE / Clear
    expect(result.aoeClear.areaPercentDelta).toBe(40);
    expect(result.aoeClear.hasAftershockOrSplash).toBe(true);
    expect(result.aoeClear.score).toBe(13); // 40/5 (=8) + 5 (aftershock)
    expect(result.aoeClear.rating).toBe("strong");
    expect(result.aoeClear.breakdown).toHaveLength(2);

    // Control & Synergy
    expect(result.controlSynergy.addedProduces).toEqual([
      "ArmourBreak",
      "Freeze",
    ]);
    expect(result.controlSynergy.addedConsumes).toEqual(["Chill"]);
    expect(result.controlSynergy.producesBreakdown).toEqual([
      { mechanic: "ArmourBreak", supportIds: ["FrostBreaker"] },
      { mechanic: "Freeze", supportIds: ["FrostBreaker"] },
    ]);
    expect(result.controlSynergy.score).toBeGreaterThan(0);

    // Costs & Trade-offs: 1.30 * 0.90 = 1.17 (+17% Mana Cost)
    expect(result.costsAndTradeoffs.manaMultiplier).toBe(1.17);
    expect(result.costsAndTradeoffs.manaPercentDelta).toBe(17);
    expect(result.costsAndTradeoffs.addedCooldowns).toEqual([
      {
        supportId: "FrostBreaker",
        supportName: "Frost Breaker",
        durationMs: 4000,
        label: "4s cooldown/interval",
        statId: "cooldown_time_ms",
      },
    ]);
    expect(result.costsAndTradeoffs.drawbacks).toHaveLength(2);
    expect(result.speedFeel.comfortEffects).toHaveLength(1);
    expect(result.speedFeel.comfortEffects[0]?.kind).toBe("manaEfficiency");
  });

  it("runs setup validation when skill is provided and avoids double-counting duplicate support IDs", () => {
    const skill = makeSkill({ id: "TestSlam", skillTypes: ["Attack", "Hit"] });
    const supp = makeSupport({
      id: "SuppA",
      name: "Support A",
      gemFamily: "FamilyA",
      effects: [{ kind: "moreDamage", value: 25, label: "+25% more Damage" }],
    });

    const result = evaluateSupportVariant(
      {
        id: "v-dup",
        name: "Duplicate",
        supportIds: ["SuppA", "SuppA"],
      },
      [supp],
      { skill },
    );

    // Deduplicated for math (1.25, not 1.25^2 = 1.5625)
    expect(result.damage.hitMultiplier).toBe(1.25);
    // Flagged in setupValidation
    expect(result.setupValidation?.valid).toBe(false);
    expect(result.setupValidation?.issues[0]?.reasons).toContain(
      "alreadySocketed",
    );
  });
});

describe("detectBuildSupportConflicts & getBuildActiveSupportUsage", () => {
  const rapid1 = makeSupport({
    id: "RapidI",
    name: "Rapid Attacks I",
    gemFamily: "Rapid Attacks",
    tier: 1,
  });
  const rapid2 = makeSupport({
    id: "RapidII",
    name: "Rapid Attacks II",
    gemFamily: "Rapid Attacks",
    tier: 2,
  });
  const concArea = makeSupport({
    id: "ConcArea",
    name: "Concentrated Area",
    gemFamily: "Concentrated Area",
  });
  const closeCombat = makeSupport({
    id: "CloseCombat",
    name: "Close Combat",
    gemFamily: "Close Combat",
  });
  const allSupports = [rapid1, rapid2, concArea, closeCombat];

  const plan = createEmptyBuildPlan({
    id: "build-1",
    name: "Shapeshift Bear",
    className: "Druid",
    skillSlots: [
      {
        id: "slot-setup",
        role: "setup",
        skillId: "BearMaul",
        activeVariantId: "setup-active",
        variants: [
          {
            id: "setup-active",
            name: "Fast Rage",
            supportIds: ["RapidI", "CloseCombat"],
          },
          {
            id: "setup-inactive",
            name: "Unused Backup",
            supportIds: ["ConcArea"],
          },
        ],
      },
      {
        id: "slot-payoff",
        role: "payoff",
        skillId: "FuriousSlam",
        activeVariantId: "payoff-a",
        variants: [
          {
            id: "payoff-a",
            name: "Boss Burst",
            supportIds: ["CloseCombat", "RapidII", "ConcArea"],
          },
        ],
      },
    ],
  });

  it("collects only active variant supports across all slots", () => {
    const usage = getBuildActiveSupportUsage(plan, allSupports);
    expect(usage.map((u) => `${u.slotId}:${u.supportId}`)).toEqual([
      "slot-setup:RapidI",
      "slot-setup:CloseCombat",
      "slot-payoff:CloseCombat",
      "slot-payoff:RapidII",
      "slot-payoff:ConcArea",
    ]);
  });

  it("detects both exactDuplicate and sameGemFamily conflicts while ignoring inactive variants and self", () => {
    const conflicts = detectBuildSupportConflicts(
      ["CloseCombat", "RapidII", "ConcArea"],
      "slot-payoff",
      plan,
      allSupports,
    );

    // ConcArea is only in slot-setup's INACTIVE variant -> must NOT conflict
    expect(conflicts).toEqual([
      {
        supportId: "CloseCombat",
        supportName: "Close Combat",
        gemFamily: "Close Combat",
        kind: "exactDuplicate",
        conflictingSlots: [
          {
            slotId: "slot-setup",
            role: "setup",
            skillId: "BearMaul",
            activeVariantId: "setup-active",
            conflictingSupportId: "CloseCombat",
            conflictingSupportName: "Close Combat",
            kind: "exactDuplicate",
          },
        ],
      },
      {
        supportId: "RapidII",
        supportName: "Rapid Attacks II",
        gemFamily: "Rapid Attacks",
        kind: "sameGemFamily",
        conflictingSlots: [
          {
            slotId: "slot-setup",
            role: "setup",
            skillId: "BearMaul",
            activeVariantId: "setup-active",
            conflictingSupportId: "RapidI",
            conflictingSupportName: "Rapid Attacks I",
            kind: "sameGemFamily",
          },
        ],
      },
    ]);
  });
});

describe("compareSupportVariants (synthetic unit tests)", () => {
  it("handles an empty variant list safely", () => {
    const comparison = compareSupportVariants([], []);
    expect(comparison).toEqual({ variants: [] });
  });

  it("computes side-by-side deltas relative to active slot variant or explicit baseline", () => {
    const fast = makeSupport({
      id: "Fast",
      name: "Fast",
      effects: [{ kind: "increasedSpeed", value: 20, label: "+20% increased Speed" }],
    });
    const bigArea = makeSupport({
      id: "BigArea",
      name: "Big Area",
      manaMultiplier: 30,
      effects: [{ kind: "areaOfEffect", value: 35, label: "+35% Area of Effect" }],
      drawbacks: [{ kind: "manaMultiplier", value: 30, label: "+30% Mana Cost" }],
    });
    const heavy = makeSupport({
      id: "Heavy",
      name: "Heavy",
      manaMultiplier: 10,
      effects: [{ kind: "moreDamage", value: 40, label: "+40% more Damage" }],
      drawbacks: [
        { kind: "manaMultiplier", value: 10, label: "+10% Mana Cost" },
        { kind: "lessArea", value: -30, label: "-30% Area of Effect" },
      ],
    });
    const breaker = makeSupport({
      id: "Breaker",
      name: "Breaker",
      addsProduces: ["ArmourBreak"],
      effects: [{ kind: "armourBreak", value: 50, label: "+50% Armour Break" }],
    });

    const variants: SupportVariant[] = [
      { id: "v-clear", name: "Smooth Clear", supportIds: ["Fast", "BigArea"] },
      { id: "v-boss", name: "Boss Burst", supportIds: ["Heavy", "Breaker"] },
    ];

    const comparison = compareSupportVariants(
      variants,
      [fast, bigArea, heavy, breaker],
      { baselineVariantId: "v-clear" },
    );

    expect(comparison.baselineVariantId).toBe("v-clear");
    expect(comparison.variants).toHaveLength(2);

    const [clearEntry, bossEntry] = comparison.variants;
    expect(clearEntry?.isBaseline).toBe(true);
    expect(clearEntry?.deltaFromBaseline).toEqual({
      damagePercentPoints: 0,
      relativeDamagePercent: 0,
      speedPercentPoints: 0,
      aoeClearScoreDelta: 0,
      controlSynergyScoreDelta: 0,
      manaPercentPoints: 0,
      gainedProduces: [],
      lostProduces: [],
    });

    expect(bossEntry?.isBaseline).toBe(false);
    // Clear damage = 1.20 (+20%), Boss damage = 1.40 (+40%) -> +20 pp, +16.7% relative
    expect(bossEntry?.deltaFromBaseline.damagePercentPoints).toBe(20);
    expect(bossEntry?.deltaFromBaseline.relativeDamagePercent).toBe(16.7);
    // Speed: 0% vs +20% -> -20 pp
    expect(bossEntry?.deltaFromBaseline.speedPercentPoints).toBe(-20);
    // AoE score: -6 (-30/5) vs +7 (+35/5) -> -13
    expect(bossEntry?.deltaFromBaseline.aoeClearScoreDelta).toBe(-13);
    // Mana: +10% vs +30% -> -20 pp
    expect(bossEntry?.deltaFromBaseline.manaPercentPoints).toBe(-20);
    // Newly gained produced mechanic vs baseline
    expect(bossEntry?.deltaFromBaseline.gainedProduces).toEqual(["ArmourBreak"]);
    expect(bossEntry?.deltaFromBaseline.lostProduces).toEqual([]);
  });

  it("avoids NaN/Infinity when baseline has 0x damage multiplier", () => {
    const zeroDmg = makeSupport({
      id: "ZeroDmg",
      name: "Zero Damage",
      drawbacks: [
        {
          kind: "lessDamage",
          value: -100,
          statId: "support_generic_damage_+%_final",
          label: "-100% less Damage",
        },
      ],
    });
    const normal = makeSupport({
      id: "Normal",
      name: "Normal",
      effects: [{ kind: "moreDamage", value: 20, label: "+20% more Damage" }],
    });

    const comparison = compareSupportVariants(
      [
        { id: "v0", name: "Zero", supportIds: ["ZeroDmg"] },
        { id: "v1", name: "Normal", supportIds: ["Normal"] },
      ],
      [zeroDmg, normal],
    );

    expect(comparison.variants[0]?.evaluation.damage.combinedMultiplier).toBe(0);
    expect(
      Number.isFinite(
        comparison.variants[1]?.deltaFromBaseline.relativeDamagePercent,
      ),
    ).toBe(true);
    expect(comparison.variants[1]?.deltaFromBaseline.relativeDamagePercent).toBe(
      0,
    );
  });
});

describe("variant comparison with real PoE 2 generated dataset", () => {
  const skillsById = new Map(skillsDataset.skills.map((s) => [s.id, s]));
  const supportsById = new Map(supportsDataset.supports.map((s) => [s.id, s]));

  it("compares 3 realistic Druid Furious Slam variants with real breakdowns, trade-offs, and build conflicts", () => {
    const furiousSlam = skillsById.get("FuriousSlam");
    expect(furiousSlam).toBeDefined();

    const clearVariant: SupportVariant = {
      id: "smooth-clear",
      name: "Smooth Clear",
      supportIds: [
        "MagnifiedAreaSupport",
        "RapidAttacksSupportTwo",
        "AftershockChanceSupport",
      ],
    };

    const bossVariant: SupportVariant = {
      id: "boss-burst",
      name: "Boss Burst",
      supportIds: [
        "MeleePhysicalDamageSupport",
        "ConcentratedAreaSupport",
        "FistOfWarSupport",
        "BitingFrostSupport",
      ],
    };

    const synergyVariant: SupportVariant = {
      id: "armour-break-synergy",
      name: "Armour Break Setup",
      supportIds: [
        "ArmourBreakSupportTwo",
        "RapidAttacksSupport",
        "CloseCombatSupport",
      ],
    };

    const plan = createEmptyBuildPlan({
      id: "druid-bear-wolf",
      name: "Druid Bear/Wolf Hybrid",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Bear", "Melee", "Cold"],
      skillSlots: [
        {
          id: "slot-maul",
          role: "setup",
          skillId: "BearMaul",
          activeVariantId: "maul-main",
          variants: [
            {
              id: "maul-main",
              name: "Fast Rage Generator",
              supportIds: ["RapidAttacksSupport"],
            },
          ],
        },
        {
          id: "slot-slam",
          role: "payoff",
          skillId: "FuriousSlam",
          activeVariantId: "smooth-clear",
          variants: [clearVariant, bossVariant, synergyVariant],
        },
      ],
    });

    const comparison = compareSupportVariants(
      [clearVariant, bossVariant, synergyVariant],
      supportsById,
      {
        skill: furiousSlam,
        buildContext: { plan, currentSlotId: "slot-slam" },
      },
    );

    // Baseline defaults to active variant of slot-slam ("smooth-clear")
    expect(comparison.slotId).toBe("slot-slam");
    expect(comparison.baselineVariantId).toBe("smooth-clear");
    expect(comparison.variants).toHaveLength(3);

    const [clearRes, bossRes, synergyRes] = comparison.variants;
    expect(clearRes).toBeDefined();
    expect(bossRes).toBeDefined();
    expect(synergyRes).toBeDefined();

    // All three real setups are RPN-compatible with Furious Slam
    expect(clearRes!.evaluation.setupValidation?.valid).toBe(true);
    expect(bossRes!.evaluation.setupValidation?.valid).toBe(true);
    expect(synergyRes!.evaluation.setupValidation?.valid).toBe(true);

    // 1. Smooth Clear: +20% speed (snappy), strong AoE (+35% AoE + Aftershock), +30% mana, curated feelSummary
    expect(clearRes!.evaluation.damage.isApproximation).toBe(true);
    expect(clearRes!.evaluation.damage.combinedPercentDelta).toBe(20);
    expect(clearRes!.evaluation.speedFeel.rating).toBe("snappy");
    expect(clearRes!.evaluation.aoeClear.areaPercentDelta).toBe(35);
    expect(clearRes!.evaluation.aoeClear.hasAftershockOrSplash).toBe(true);
    expect(clearRes!.evaluation.aoeClear.rating).toBe("strong");
    expect(clearRes!.evaluation.costsAndTradeoffs.manaPercentDelta).toBe(30);
    expect(clearRes!.evaluation.speedFeel.feelNotes.length).toBeGreaterThanOrEqual(
      3,
    );

    // Build conflict: RapidAttacksSupportTwo shares gemFamily ("Rapid Attacks") with BearMaul's RapidAttacksSupport
    expect(clearRes!.evaluation.buildConflicts).toHaveLength(1);
    expect(clearRes!.evaluation.buildConflicts[0]?.kind).toBe("sameGemFamily");
    expect(clearRes!.evaluation.buildConflicts[0]?.supportId).toBe(
      "RapidAttacksSupportTwo",
    );
    expect(
      clearRes!.evaluation.buildConflicts[0]?.conflictingSlots[0]?.slotId,
    ).toBe("slot-maul");

    // 2. Boss Burst:
    // Hit = 1.35 (Melee Phys) * 1.30 (Conc Area) * 1.40 (Biting Frost) = 2.457
    // Speed = 0.90 (Melee Phys -10% less Speed) -> Combined = 2.2113 (+121.1%)
    expect(bossRes!.evaluation.damage.hitMultiplier).toBe(2.457);
    expect(bossRes!.evaluation.damage.speedMultiplier).toBe(0.9);
    expect(bossRes!.evaluation.damage.combinedMultiplier).toBe(2.2113);
    expect(bossRes!.evaluation.damage.combinedPercentDelta).toBe(121.1);
    expect(bossRes!.evaluation.damage.hasConditionalModifiers).toBe(true);
    expect(bossRes!.evaluation.damage.breakdown).toHaveLength(4);
    expect(bossRes!.evaluation.speedFeel.rating).toBe("slower");
    expect(bossRes!.evaluation.aoeClear.areaPercentDelta).toBe(-50);
    expect(bossRes!.evaluation.aoeClear.rating).toBe("reduced");
    // Mana: 1.50 (Fist of War) * 1.20 (Biting Frost) = 1.80 (+80%)
    expect(bossRes!.evaluation.costsAndTradeoffs.manaMultiplier).toBe(1.8);
    expect(bossRes!.evaluation.costsAndTradeoffs.manaPercentDelta).toBe(80);
    expect(bossRes!.evaluation.costsAndTradeoffs.addedCooldowns).toHaveLength(1);
    expect(
      bossRes!.evaluation.costsAndTradeoffs.addedCooldowns[0]?.durationMs,
    ).toBe(6000);
    expect(bossRes!.evaluation.controlSynergy.addedConsumes).toContain("Freeze");
    expect(
      bossRes!.evaluation.costsAndTradeoffs.drawbacks.some(
        (d) => d.kind === "cannotInflictAilment",
      ),
    ).toBe(true);
    expect(bossRes!.evaluation.buildConflicts).toEqual([]);

    // Delta Boss Burst vs Smooth Clear baseline
    expect(bossRes!.deltaFromBaseline.damagePercentPoints).toBe(101.1);
    expect(bossRes!.deltaFromBaseline.speedPercentPoints).toBe(-30);
    expect(bossRes!.deltaFromBaseline.aoeClearScoreDelta).toBeLessThan(0);
    expect(bossRes!.deltaFromBaseline.manaPercentPoints).toBe(50);

    // 3. Synergy variant: addsProduces ArmourBreak + exactDuplicate conflict with BearMaul's RapidAttacksSupport
    expect(synergyRes!.evaluation.controlSynergy.addedProduces).toContain(
      "ArmourBreak",
    );
    expect(synergyRes!.deltaFromBaseline.gainedProduces).toContain(
      "ArmourBreak",
    );
    expect(synergyRes!.evaluation.buildConflicts).toHaveLength(1);
    expect(synergyRes!.evaluation.buildConflicts[0]?.kind).toBe(
      "exactDuplicate",
    );
    expect(synergyRes!.evaluation.buildConflicts[0]?.supportId).toBe(
      "RapidAttacksSupport",
    );
  });

  it("does not misrepresent real Stun buildup or off-element supports as massive damage multipliers", () => {
    const stunEval = evaluateSupportVariant(
      {
        id: "v-stun",
        name: "Stun Utility",
        supportIds: ["RuthlessSupport", "StunSupportThree"],
      },
      supportsById,
    );

    // StunSupportThree has -50% generic lessDamage, while Ruthless (+500% stun) and StunSupportThree (+300% stun) go to controlSynergy
    expect(stunEval.damage.hitMultiplier).toBe(0.5);
    expect(stunEval.damage.hitPercentDelta).toBe(-50);
    expect(stunEval.controlSynergy.effects.length).toBeGreaterThanOrEqual(2);

    const brutalityEval = evaluateSupportVariant(
      {
        id: "v-brut",
        name: "Early Physical",
        supportIds: ["BrutalitySupport"],
      },
      supportsById,
    );

    // BrutalitySupport Tier 1 has +25% Gain as Physical (qualitative) and -50% Elemental Damage (drawback), not -50% all damage
    expect(brutalityEval.damage.hitMultiplier).toBe(1);
    expect(
      brutalityEval.damage.qualitativeNotes.some(
        (note) => note.kind === "addedDamage",
      ),
    ).toBe(true);
    expect(
      brutalityEval.costsAndTradeoffs.drawbacks.some(
        (d) => d.kind === "lessDamage",
      ),
    ).toBe(true);
  });
});

it("keeps real buildup, DoT and projectile chances out of hit and count totals", () => {
  const names = ["Freeze", "Ruthless", "Lockdown", "Acrimony", "Wildshards I", "Pierce II", "Ricochet I"];
  const supports = names.map((name) => supportsDataset.supports.find((s) => s.name === name)!);
  const result = evaluateSupportVariant(
    { id: "units", name: "Units", supportIds: supports.map((s) => s.id) },
    supports,
  );
  expect(result.damage.combinedMultiplier).toBe(1);
  expect(result.controlSynergy.score).toBeGreaterThan(0);
  expect(result.aoeClear).toMatchObject({ additionalProjectiles: 0, chains: 0, pierces: 0 });
  expect(result.damage.qualitativeNotes.map((e) => e.kind)).toContain("damageOverTime");
});
