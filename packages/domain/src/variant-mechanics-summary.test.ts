import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  SCALING_GLOSSARY_KEYS,
  type GeneratedSupportsDataset,
  type SupportDefinition,
} from "./data-types.js";
import {
  formatMechanicSummaryBucket,
  summarizeVariantMechanics,
} from "./variant-mechanics-summary.js";

function makeSupport(
  overrides: Partial<SupportDefinition> & {
    readonly id: string;
    readonly name: string;
  },
): SupportDefinition {
  return {
    localizedName: { en: overrides.name },
    gemId: `Metadata/Items/Gems/${overrides.id}`,
    grantedEffectId: overrides.id,
    gemFamily: overrides.name,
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
    intents: ["damage"],
    effects: [],
    drawbacks: [],
    addsProduces: [],
    addsConsumes: [],
    isCurated: false,
    ...overrides,
  };
}

describe("summarizeVariantMechanics", () => {
  it("returns no buckets for an empty variant (0 supports)", () => {
    const summary = summarizeVariantMechanics(
      { id: "v-empty", name: "Empty", supportIds: [] },
      [],
    );

    expect(summary.socketCount).toBe(0);
    expect(summary.buckets).toEqual([]);
  });

  it("omits neutral/cancelling buckets (x1.00 Hit Dmg, 0% AoE, 0% Speed, 0% Mana)", () => {
    const boost = makeSupport({
      id: "BoostSup",
      name: "Boost",
      manaMultiplier: 0,
      effects: [
        {
          kind: "moreDamage",
          value: 25,
          statId: "support_damage_+%_final",
          label: "+25% more Damage",
        },
        {
          kind: "areaOfEffect",
          value: 30,
          statId: "base_skill_area_of_effect_+%",
          label: "+30% Area of Effect",
        },
        {
          kind: "increasedSpeed",
          value: 15,
          statId: "attack_speed_+%",
          label: "+15% increased Speed",
        },
      ],
    });
    const cancel = makeSupport({
      id: "CancelSup",
      name: "Cancel",
      manaMultiplier: 0,
      drawbacks: [
        // 1.25 * 0.80 = 1.00 -> neutral hit damage!
        {
          kind: "lessDamage",
          value: -20,
          statId: "support_damage_+%_final",
          label: "-20% less Damage",
        },
        {
          kind: "lessArea",
          value: -30,
          statId: "base_skill_area_of_effect_+%",
          label: "-30% Area of Effect",
        },
        {
          kind: "lessSpeed",
          value: -15,
          statId: "attack_speed_+%",
          label: "-15% reduced Speed",
        },
      ],
    });

    const summary = summarizeVariantMechanics(
      { id: "v-neutral", name: "Neutral", supportIds: [boost.id, cancel.id] },
      [boost, cancel],
    );

    expect(summary.buckets).toEqual([]);
  });

  it("separates +Gem Level from pure More Hit Damage without double-counting", () => {
    const heavySwing = makeSupport({
      id: "HeavySwing",
      name: "Heavy Swing",
      manaMultiplier: 20,
      effects: [
        {
          kind: "moreDamage",
          value: 35,
          statId: "support_melee_physical_damage_+%_final",
          label: "+35% more Damage",
        },
      ],
      drawbacks: [
        {
          kind: "lessSpeed",
          value: -10,
          statId: "support_melee_physical_damage_attack_speed_+%_final",
          label: "-10% less Speed",
        },
      ],
    });
    const concArea = makeSupport({
      id: "ConcArea",
      name: "Concentrated Area",
      manaMultiplier: 10,
      effects: [
        {
          kind: "moreDamage",
          value: 30,
          statId: "support_area_concentrate_area_damage_+%_final",
          label: "+30% more Damage",
        },
      ],
      drawbacks: [
        {
          kind: "lessArea",
          value: -50,
          statId: "support_concentrated_effect_skill_area_of_effect_+%_final",
          label: "-50% Area of Effect",
        },
      ],
    });
    const coldMastery = makeSupport({
      id: "ColdMastery",
      name: "Cold Mastery",
      effects: [
        {
          kind: "gemLevel",
          value: 1,
          statId: "supported_cold_skill_gem_level_+",
          label: "+1 to Skill Gem Level",
        },
      ],
    });

    const summary = summarizeVariantMechanics(
      {
        id: "v-boss",
        name: "Boss Burst",
        supportIds: [coldMastery.id, concArea.id, heavySwing.id],
      },
      [heavySwing, concArea, coldMastery],
    );

    // Deterministic priority order: hitDamage -> gemLevel -> speed -> area -> mana
    expect(summary.buckets.map((b) => b.id)).toEqual([
      "hitDamage",
      "gemLevel",
      "speed",
      "area",
      "mana",
    ]);

    // 1.35 * 1.30 = 1.755 -> ×1.76 (NOT multiplied by 1.10 from Cold Mastery!)
    const hitBucket = summary.buckets[0]!;
    expect(hitBucket.glossaryKey).toBe("moreDamage");
    expect(hitBucket.valueDisplay).toBe("×1.76");
    expect(hitBucket.contributors).toHaveLength(2);
    expect(hitBucket.contributors.map((c) => c.supportName)).toEqual([
      "Concentrated Area",
      "Heavy Swing",
    ]);

    const gemBucket = summary.buckets[1]!;
    expect(gemBucket.glossaryKey).toBe("gemLevel");
    expect(gemBucket.valueDisplay).toBe("+1");
    expect(gemBucket.contributors).toHaveLength(1);
    expect(gemBucket.contributors[0]?.supportName).toBe("Cold Mastery");

    const speedBucket = summary.buckets[2]!;
    expect(speedBucket.glossaryKey).toBe("lessSpeed");
    expect(speedBucket.valueDisplay).toBe("-10%");
    expect(speedBucket.tone).toBe("negative");

    const areaBucket = summary.buckets[3]!;
    expect(areaBucket.glossaryKey).toBe("lessArea");
    expect(areaBucket.valueDisplay).toBe("-50%");

    // 1.20 * 1.10 = 1.32 -> +32% Mana
    const manaBucket = summary.buckets[4]!;
    expect(manaBucket.glossaryKey).toBe("manaMultiplier");
    expect(manaBucket.valueDisplay).toBe("+32%");
    expect(manaBucket.tone).toBe("tradeoff");
  });

  it("handles qualitative vs summable addedDamage, crit, penetration, accuracy, and conditional flags honestly", () => {
    const extraCold = makeSupport({
      id: "ColdAttune",
      name: "Cold Attunement",
      effects: [
        {
          kind: "addedDamage",
          value: 25,
          statId: "non_skill_base_all_damage_%_to_gain_as_cold",
          label: "+25% extra/added Damage",
        },
      ],
    });
    const extraFireConditional = makeSupport({
      id: "Immolate",
      name: "Immolate",
      effects: [
        {
          kind: "addedDamage",
          value: 30,
          statId:
            "non_skill_base_all_damage_%_to_gain_as_fire_with_attacks_vs_burning_enemies",
          label: "+30% extra/added Damage",
        },
      ],
    });
    const impaleAdded = makeSupport({
      id: "ImpaleSup",
      name: "Impale",
      effects: [
        {
          kind: "addedDamage",
          value: 1,
          statId: "inflict_impale_X_times_on_hit",
          label: "Inflict Impale X Times On Hit",
        },
      ],
    });
    const critMix = makeSupport({
      id: "Overextend",
      name: "Overextend",
      effects: [
        {
          kind: "crit",
          value: 30,
          statId: "support_overextend_critical_strike_multiplier_+%_final",
          label: "+30% Critical bonus",
        },
        {
          kind: "crit",
          value: 5000,
          statId: "daze_self_on_critical_hit_for_X_ms",
          label: "+5000% Critical bonus",
        },
      ],
    });
    const accuracySup = makeSupport({
      id: "Precision",
      name: "Precision I",
      effects: [
        {
          kind: "increasedDamage",
          value: 30,
          statId: "support_precision_accuracy_rating_+%",
          label: "+30% Accuracy",
        },
      ],
    });

    // Clean % extra damage sums cleanly and preserves conditional flag
    const cleanExtra = summarizeVariantMechanics(
      {
        id: "v-extra",
        name: "Extra",
        supportIds: [extraCold.id, extraFireConditional.id],
      },
      [extraCold, extraFireConditional],
    );
    expect(cleanExtra.buckets).toHaveLength(1);
    expect(cleanExtra.buckets[0]).toMatchObject({
      id: "addedDamage",
      glossaryKey: "addedDamage",
      valueKind: "signedPercent",
      valueDisplay: "+55%",
      hasConditional: true,
    });
    expect(cleanExtra.buckets[0]?.contributors[1]?.isConditional).toBe(true);

    // Mixing % extra with non-percentage Impale falls back cleanly to qualitative
    const mixedExtra = summarizeVariantMechanics(
      {
        id: "v-mixed",
        name: "Mixed",
        supportIds: [
          extraCold.id,
          impaleAdded.id,
          critMix.id,
          accuracySup.id,
        ],
      },
      [extraCold, impaleAdded, critMix, accuracySup],
    );

    const addedBucket = mixedExtra.buckets.find((b) => b.id === "addedDamage");
    expect(addedBucket?.valueKind).toBe("qualitative");
    expect(addedBucket?.valueDisplay).toBeUndefined();

    // Crit NEVER sums 30 + 5000 into a bogus percentage
    const critBucket = mixedExtra.buckets.find((b) => b.id === "crit");
    expect(critBucket?.valueKind).toBe("qualitative");
    expect(critBucket?.valueDisplay).toBeUndefined();

    // Accuracy is separated from increasedDamage
    expect(
      mixedExtra.buckets.find((b) => b.id === "increasedDamage"),
    ).toBeUndefined();
    const accBucket = mixedExtra.buckets.find((b) => b.id === "accuracy");
    expect(accBucket?.glossaryKey).toBe("accuracy");
    expect(accBucket?.valueDisplay).toBe("+30%");
  });

  it("formats buckets cleanly in EN and DE including negative hit damage and qualitative variants", () => {
    const lessSup = makeSupport({
      id: "Multishot",
      name: "Multishot I",
      effects: [
        {
          kind: "additionalProjectiles",
          value: 2,
          statId: "number_of_additional_projectiles",
          label: "+2 Projectiles",
        },
      ],
      drawbacks: [
        {
          kind: "lessDamage",
          value: -35,
          statId: "support_multiple_damage_+%_final",
          label: "-35% less Damage",
        },
        {
          kind: "addedCooldown",
          value: 5000,
          label: "5s cooldown/interval",
        },
      ],
    });

    const summary = summarizeVariantMechanics(
      { id: "v-fmt", name: "Multi", supportIds: [lessSup.id] },
      [lessSup],
    );

    const hitBucket = summary.buckets.find((b) => b.id === "hitDamage")!;
    const projBucket = summary.buckets.find(
      (b) => b.id === "additionalProjectiles",
    )!;
    const cdBucket = summary.buckets.find((b) => b.id === "addedCooldown")!;

    expect(formatMechanicSummaryBucket(hitBucket, "en").pillText).toBe(
      "×0.65 Less Dmg",
    );
    expect(formatMechanicSummaryBucket(hitBucket, "de").pillText).toBe(
      "×0.65 Weniger Dmg",
    );
    expect(formatMechanicSummaryBucket(projBucket, "en").pillText).toBe(
      "+2 Proj",
    );
    expect(formatMechanicSummaryBucket(projBucket, "de").pillText).toBe(
      "+2 Proj.",
    );
    expect(formatMechanicSummaryBucket(cdBucket, "en").pillText).toBe("5s CD");
    expect(formatMechanicSummaryBucket(cdBucket, "de").pillText).toBe("5s CD");
  });

  it("summarizes real generated PoE 2 supports with valid glossary keys and deterministic order", () => {
    const supportsPath = fileURLToPath(
      new URL("../../../data/generated/supports.json", import.meta.url),
    );
    const dataset = JSON.parse(
      readFileSync(supportsPath, "utf8"),
    ) as GeneratedSupportsDataset;
    const glossaryKeySet = new Set<string>(SCALING_GLOSSARY_KEYS);

    const sampleIds = [
      "MeleePhysicalDamageSupport", // Heavy Swing: +35% more dmg, -10% less speed
      "ConcentratedAreaSupport", // Concentrated Area: +30% more dmg, -50% area
      "ColdMasterySupport", // Cold Mastery: +1 gem level
      "BrutalitySupport", // Brutality I: +25% extra phys, +20% mana
      "MagnifiedAreaSupport", // Magnified Area I: +35% area, +30% mana
    ];

    const forward = summarizeVariantMechanics(
      { id: "v-real", name: "Real Setup", supportIds: sampleIds },
      dataset.supports,
    );
    const reversed = summarizeVariantMechanics(
      {
        id: "v-real",
        name: "Real Setup",
        supportIds: [...sampleIds].reverse(),
      },
      dataset.supports,
    );

    // Order of buckets is strictly deterministic regardless of socket order
    expect(forward.buckets.map((b) => b.id)).toEqual(
      reversed.buckets.map((b) => b.id),
    );
    expect(forward.buckets.map((b) => b.id)).toEqual([
      "hitDamage",
      "gemLevel",
      "addedDamage",
      "speed",
      "area",
      "mana",
    ]);

    // Check every bucket maps to a real ScalingGlossaryKey
    for (const bucket of forward.buckets) {
      expect(glossaryKeySet.has(bucket.glossaryKey)).toBe(true);
      expect(bucket.contributors.length).toBeGreaterThan(0);
    }

    // Net AoE: -50% + 35% = -15% AoE
    expect(
      forward.buckets.find((b) => b.id === "area")?.valueDisplay,
    ).toBe("-15%");
    // Net Mana: 1.20 * 1.30 = 1.56 -> +56% Mana
    expect(
      forward.buckets.find((b) => b.id === "mana")?.valueDisplay,
    ).toBe("+56%");
  });
});
