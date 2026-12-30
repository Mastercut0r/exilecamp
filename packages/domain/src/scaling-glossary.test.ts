import { describe, expect, it } from "vitest";
import type {
  ScalingGlossaryEntry,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import type { SkillLevelIndex } from "./skill-levels.js";
import {
  buildScalingGlossaryIndex,
  getScalingGlossaryCategoryLabel,
  lookupDrawbackGlossaryEntry,
  lookupEffectGlossaryEntry,
  lookupFactorContributionGlossaryEntry,
  lookupScalingGlossaryEntry,
  resolveDrawbackGlossaryKey,
  resolveEffectGlossaryKey,
  resolveFactorContributionGlossaryKey,
  resolveManaMultiplierGlossaryKey,
} from "./scaling-glossary.js";
import { evaluateSupportVariant } from "./variant-comparison.js";

const SAMPLE_GLOSSARY: readonly ScalingGlossaryEntry[] = [
  {
    key: "moreDamage",
    category: "multiplicative",
    title: {
      en: "More Damage (Multiplicative)",
      de: "Mehr Schaden (Multiplikativ)",
    },
    summary: {
      en: "Multiplies final damage separately.",
      de: "Multipliziert den Endschaden separat.",
    },
    ruleOfThumb: {
      en: "Strongest pure DPS scaling.",
      de: "Stärkste reine DPS-Skalierung.",
    },
  },
  {
    key: "gemLevel",
    category: "baseScaling",
    title: {
      en: "+Skill Gem Level",
      de: "+Skill-Gem-Stufe",
    },
    summary: {
      en: "Raises base gem level scaling.",
      de: "Erhöht die Basis-Skalierung des Skills.",
    },
  },
  {
    key: "accuracy",
    category: "additive",
    title: {
      en: "Accuracy Rating",
    },
    summary: {
      en: "Improves attack hit chance.",
    },
  },
  {
    key: "lessDamage",
    category: "tradeoff",
    title: {
      en: "Less Damage",
      de: "Weniger Schaden",
    },
    summary: {
      en: "Multiplicative penalty.",
      de: "Multiplikativer Malus.",
    },
  },
  {
    key: "reducedDamage",
    category: "tradeoff",
    title: {
      en: "Reduced Damage",
      de: "Verringerter Schaden",
    },
    summary: {
      en: "Additive penalty.",
      de: "Additiver Malus.",
    },
  },
  {
    key: "lessSpeed",
    category: "tradeoff",
    title: {
      en: "Less Speed",
      de: "Weniger Tempo",
    },
    summary: {
      en: "Multiplicative speed penalty.",
      de: "Multiplikativer Tempo-Malus.",
    },
  },
  {
    key: "reducedSpeed",
    category: "tradeoff",
    title: {
      en: "Reduced Speed",
      de: "Verringertes Tempo",
    },
    summary: {
      en: "Additive speed penalty.",
      de: "Additiver Tempo-Malus.",
    },
  },
  {
    key: "manaMultiplier",
    category: "tradeoff",
    title: {
      en: "Mana Cost Multiplier",
      de: "Manakosten-Multiplikator",
    },
    summary: {
      en: "Multiplies skill mana cost.",
      de: "Multipliziert die Manakosten.",
    },
  },
  {
    key: "manaEfficiency",
    category: "additive",
    title: {
      en: "Mana Reduction",
      de: "Manakosten-Reduktion",
    },
    summary: {
      en: "Lowers skill mana cost.",
      de: "Senkt die Manakosten.",
    },
  },
];

describe("scaling glossary key resolution & lookups", () => {
  it("resolves effect kinds cleanly including gemLevel and accuracy distinction", () => {
    expect(
      resolveEffectGlossaryKey({
        kind: "moreDamage",
        label: "+25% more Damage",
      }),
    ).toBe("moreDamage");

    expect(
      resolveEffectGlossaryKey({
        kind: "gemLevel",
        value: 1,
        statId: "supported_fire_skill_gem_level_+",
        label: "+1 to Skill Gem Level",
      }),
    ).toBe("gemLevel");

    expect(
      resolveEffectGlossaryKey({
        kind: "increasedDamage",
        value: 30,
        statId: "accuracy_rating_+%",
        label: "+30% Accuracy",
      }),
    ).toBe("accuracy");

    expect(
      resolveEffectGlossaryKey({
        kind: "increasedDamage",
        value: 30,
        statId: "damage_+%",
        label: "+30% increased Damage",
      }),
    ).toBe("increasedDamage");
  });

  it("distinguishes multiplicative less penalties from additive reduced penalties", () => {
    expect(
      resolveDrawbackGlossaryKey({
        kind: "lessDamage",
        value: -20,
        statId: "support_damage_+%_final",
        label: "-20% less Damage",
      }),
    ).toBe("lessDamage");

    expect(
      resolveDrawbackGlossaryKey({
        kind: "lessDamage",
        value: -20,
        statId: "damage_+%",
        label: "-20% reduced Damage",
      }),
    ).toBe("reducedDamage");

    expect(
      resolveDrawbackGlossaryKey({
        kind: "lessSpeed",
        value: -10,
        statId: "support_attack_speed_+%_final",
        label: "-10% less Speed",
      }),
    ).toBe("lessSpeed");

    expect(
      resolveDrawbackGlossaryKey({
        kind: "lessSpeed",
        value: -10,
        statId: "attack_speed_+%",
        label: "-10% reduced Speed",
      }),
    ).toBe("reducedSpeed");
  });

  it("resolves FactorContribution and mana multiplier glossary keys accurately", () => {
    expect(
      resolveFactorContributionGlossaryKey({
        category: "hitDamage",
        mode: "multiplicative",
        percentDelta: 10,
        label: "+1 to Skill Gem Level",
        glossaryKey: "gemLevel",
      }),
    ).toBe("gemLevel");

    expect(
      resolveFactorContributionGlossaryKey({
        category: "hitDamage",
        mode: "multiplicative",
        percentDelta: 10,
        statId: "supported_cold_skill_gem_level_+",
        label: "+1 to Skill Gem Level",
      }),
    ).toBe("gemLevel");

    expect(
      resolveFactorContributionGlossaryKey({
        category: "hitDamage",
        mode: "additive",
        percentDelta: -15,
        label: "-15% reduced Damage",
      }),
    ).toBe("reducedDamage");

    expect(
      resolveFactorContributionGlossaryKey({
        category: "speed",
        mode: "multiplicative",
        percentDelta: -10,
        label: "-10% less Speed",
      }),
    ).toBe("lessSpeed");

    expect(resolveManaMultiplierGlossaryKey(20)).toBe("manaMultiplier");
    expect(resolveManaMultiplierGlossaryKey(0)).toBe("manaMultiplier");
    expect(resolveManaMultiplierGlossaryKey(-15)).toBe("manaEfficiency");
  });

  it("resolves localized titles, summaries, category labels, and EN fallback for missing DE", () => {
    const index = buildScalingGlossaryIndex(SAMPLE_GLOSSARY);

    const moreDe = lookupScalingGlossaryEntry("moreDamage", index, "de");
    expect(moreDe).toEqual({
      key: "moreDamage",
      category: "multiplicative",
      categoryLabel: "Multiplikativ",
      title: "Mehr Schaden (Multiplikativ)",
      summary: "Multipliziert den Endschaden separat.",
      ruleOfThumb: "Stärkste reine DPS-Skalierung.",
    });

    const moreEn = lookupScalingGlossaryEntry("moreDamage", SAMPLE_GLOSSARY, "en");
    expect(moreEn?.categoryLabel).toBe("Multiplicative");
    expect(moreEn?.title).toBe("More Damage (Multiplicative)");

    // Accuracy entry has no `de` text -> falls back cleanly to `en`
    const accDe = lookupEffectGlossaryEntry(
      { kind: "increasedDamage", label: "+30% Accuracy" },
      index,
      "de",
    );
    expect(accDe?.title).toBe("Accuracy Rating");
    expect(accDe?.categoryLabel).toBe("Additiv");

    const reducedDrawbackDe = lookupDrawbackGlossaryEntry(
      { kind: "lessDamage", label: "-15% reduced Damage" },
      index,
      "de",
    );
    expect(reducedDrawbackDe?.key).toBe("reducedDamage");
    expect(reducedDrawbackDe?.title).toBe("Verringerter Schaden");

    expect(getScalingGlossaryCategoryLabel("baseScaling", "de")).toBe(
      "Basis-Skalierung",
    );
    expect(getScalingGlossaryCategoryLabel("tradeoff", "en")).toBe("Trade-off");
  });
});

describe("evaluateSupportVariant gemLevel orientation handling", () => {
  it("uses the skill's own level values while preserving gemLevel glossaryKey", () => {
    const fireMastery: SupportDefinition = {
      id: "FireMasterySupport",
      name: "Fire Mastery",
      localizedName: { en: "Fire Mastery" },
      gemId: "Metadata/Items/Gems/SupportGemFireMastery",
      grantedEffectId: "SupportFireMastery",
      gemFamily: "Fire Mastery",
      tier: 2,
      isLineage: false,
      reqStr: 0,
      reqDex: 0,
      reqInt: 10,
      tags: ["fire"],
      tagString: "Fire",
      description: "+1 to Level of Supported Fire Skills.",
      manaMultiplier: 0,
      requireSkillTypes: ["Fire"],
      excludeSkillTypes: [],
      addSkillTypes: [],
      ignoreMinionTypes: false,
      constantStats: [{ id: "supported_fire_skill_gem_level_+", value: 1 }],
      stats: [],
      intents: ["damage"],
      effects: [
        {
          kind: "gemLevel",
          value: 1,
          statId: "supported_fire_skill_gem_level_+",
          label: "+1 to Skill Gem Level",
        },
      ],
      drawbacks: [],
      addsProduces: [],
      addsConsumes: [],
      isCurated: false,
    };

    const skill: SkillDefinition = {
      id: "FireSlash",
      name: "Fire Slash",
      localizedName: { en: "Fire Slash" },
      gemId: "Metadata/Items/Gems/FireSlash",
      grantedEffectId: "FireSlash",
      gemType: "Attack",
      tier: 1,
      reqStr: 0,
      reqDex: 0,
      reqInt: 0,
      weaponRequirements: [],
      tags: [],
      tagString: "",
      skillTypes: ["Attack", "Fire"],
      description: "",
      constantStats: [],
      stats: [],
      produces: [],
      consumes: [],
      isCurated: false,
    };
    const skillLevels: SkillLevelIndex = new Map([
      [
        "FireSlash",
        {
          effectId: "FireSlash",
          maxLevel: 21,
          parts: [{ damageMultiplier: [...Array<number>(20).fill(2), 2.1], stats: [] }],
        },
      ],
    ]);
    const evaluation = evaluateSupportVariant(
      {
        id: "v1",
        name: "Mastery Test",
        supportIds: [fireMastery.id],
      },
      [fireMastery],
      { skill, skillLevels },
    );

    expect(evaluation.damage.hitMultiplier).toBe(1.05);
    expect(evaluation.damage.hitPercentDelta).toBe(5);
    expect(evaluation.damage.breakdown).toHaveLength(1);
    expect(evaluation.damage.breakdown[0]).toMatchObject({
      supportId: "FireMasterySupport",
      label: "+1 to Skill Gem Level",
      glossaryKey: "gemLevel",
      percentDelta: 5,
      multiplier: 1.05,
    });

    const glossary = buildScalingGlossaryIndex(SAMPLE_GLOSSARY);
    const resolved = lookupFactorContributionGlossaryEntry(
      evaluation.damage.breakdown[0]!,
      glossary,
      "de",
    );
    expect(resolved?.key).toBe("gemLevel");
    expect(resolved?.category).toBe("baseScaling");
  });
});
