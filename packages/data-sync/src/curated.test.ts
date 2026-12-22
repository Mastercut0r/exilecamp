import { describe, expect, it } from "vitest";
import {
  GENERATED_DATA_SCHEMA_VERSION,
  type SkillDefinition,
  type SupportDefinition,
} from "@poe2-planner/domain";
import {
  applyCuratedSkillOverride,
  applyCuratedSupportOverride,
  buildScalingGlossaryDataset,
  parseCuratedCombosYaml,
  parseCuratedScalingGlossaryYaml,
  parseCuratedSupportsYaml,
  parseCuratedTranslationsYaml,
  validateCuratedReferences,
} from "./curated.js";

describe("curated YAML schema validation (Zod)", () => {
  it("accepts valid bilingual supports and combos YAML", () => {
    const supports = parseCuratedSupportsYaml(`
schemaVersion: 1
supports:
  RapidAttacksSupport:
    intents: [damage, utilityDefense]
    feelSummary:
      en: "Faster attacks"
      de: "Schnellere Angriffe"
`);
    expect(supports.supports["RapidAttacksSupport"]?.feelSummary?.de).toBe(
      "Schnellere Angriffe",
    );

    const combos = parseCuratedCombosYaml(`
schemaVersion: 1
skills:
  BearMaul:
    addProduces: [Rage]
    curatedNotes:
      en: "Generates Rage."
`);
    expect(combos.skills["BearMaul"]?.addProduces).toEqual(["Rage"]);
  });

  it("rejects invalid SupportIntent, invalid MechanicTag, blank English text, and unknown keys", () => {
    expect(() =>
      parseCuratedSupportsYaml(`
schemaVersion: 1
supports:
  RapidAttacksSupport:
    intents: [invalidIntent]
`),
    ).toThrow();

    expect(() =>
      parseCuratedCombosYaml(`
schemaVersion: 1
skills:
  BearMaul:
    addProduces: [NotARealMechanic]
`),
    ).toThrow();

    expect(() =>
      parseCuratedSupportsYaml(`
schemaVersion: 1
supports:
  RapidAttacksSupport:
    feelSummary:
      en: "   "
`),
    ).toThrow();

    expect(() =>
      parseCuratedSupportsYaml(`
schemaVersion: 1
supports:
  RapidAttacksSupport:
    feelSumary:
      en: "Typo in field name"
`),
    ).toThrow();
  });

  it("fails referential integrity check when curated YAML references unknown skill or support IDs", () => {
    const supports = parseCuratedSupportsYaml(`
schemaVersion: 1
supports:
  NonExistentSupport:
    intents: [damage]
`);
    const combos = parseCuratedCombosYaml(`
schemaVersion: 1
skills:
  NonExistentSkill:
    addProduces: [Freeze]
`);

    const translationsDe = parseCuratedTranslationsYaml(`
schemaVersion: 1
locale: de
skills:
  NonExistentTranslatedSkill: "Geister-Skill"
supports: {}
nodes:
  "9999999": "Falscher Knoten"
`);

    const scalingGlossary = parseCuratedScalingGlossaryYaml(`
schemaVersion: 1
entries:
  moreDamage:
    category: multiplicative
    title:
      en: "More Damage"
      de: "Mehr Schaden"
    summary:
      en: "Multiplies damage."
      de: "Multipliziert Schaden."
`);

    expect(() =>
      validateCuratedReferences({
        curated: { supports, combos, translationsDe, scalingGlossary },
        validSkillIds: new Set(["BearMaul"]),
        validSupportIds: new Set(["RapidAttacksSupport"]),
        validNodeIds: new Set([61525]),
      }),
    ).toThrow(
      /NonExistentSupport[\s\S]*NonExistentSkill[\s\S]*NonExistentTranslatedSkill[\s\S]*9999999/,
    );
  });

  it("validates scaling-glossary.yaml strictly and builds deterministically sorted dataset", () => {
    const parsed = parseCuratedScalingGlossaryYaml(`
schemaVersion: 1
entries:
  moreDamage:
    category: multiplicative
    title:
      en: "More Damage"
      de: "Mehr Schaden"
    summary:
      en: "Multiplies final damage."
      de: "Multipliziert den Endschaden."
    ruleOfThumb:
      en: "Stacks multiplicatively."
  addedDamage:
    category: baseScaling
    title:
      en: "Added / Extra Damage"
    summary:
      en: "Adds extra damage."
`);

    const dataset = buildScalingGlossaryDataset(
      {
        schemaVersion: GENERATED_DATA_SCHEMA_VERSION,
        sourceRepo: "test",
        sourceRef: "dev",
        treeVersion: "1_0",
      },
      parsed,
    );

    expect(dataset.entries.map((e) => e.key)).toEqual([
      "addedDamage",
      "moreDamage",
    ]);
    expect(dataset.entries[1]?.title.de).toBe("Mehr Schaden");

    expect(() =>
      parseCuratedScalingGlossaryYaml(`
schemaVersion: 1
entries:
  notAValidGlossaryKey:
    category: multiplicative
    title:
      en: "Invalid"
    summary:
      en: "Invalid"
`),
    ).toThrow();

    expect(() =>
      parseCuratedScalingGlossaryYaml(`
schemaVersion: 1
entries:
  moreDamage:
    category: invalidCategory
    title:
      en: "Invalid"
    summary:
      en: "Invalid"
`),
    ).toThrow();
  });
});

describe("curated override merging", () => {
  it("merges curated skill overrides without dropping untouched auto-detected mechanics", () => {
    const baseSkill: SkillDefinition = {
      id: "WyvernDevour",
      name: "Devour",
      localizedName: { en: "Devour" },
      gemId: "Metadata/Items/Gems/SkillGemDevour",
      grantedEffectId: "DevourPlayer",
      gemType: "Attack",
      tier: 1,
      reqStr: 0,
      reqDex: 0,
      reqInt: 0,
      weaponRequirements: ["Talisman"],
      tags: ["shapeshift", "wyvern"],
      tagString: "Shapeshift, Wyvern",
      skillTypes: ["GeneratesCharges", "Shapeshift", "Wyvern"],
      description: "Devours a corpse.",
      constantStats: [],
      stats: [],
      produces: ["Ignite"],
      consumes: [],
      isCurated: false,
    };

    const merged = applyCuratedSkillOverride(baseSkill, {
      addProduces: ["PowerCharge"],
      removeProduces: ["Ignite"],
      addConsumes: ["Corpse"],
      curatedNotes: { en: "Generates Power Charges", de: "Erzeugt Power Charges" },
    });

    expect(merged.produces).toEqual(["PowerCharge"]);
    expect(merged.consumes).toEqual(["Corpse"]);
    expect(merged.curatedNotes?.de).toBe("Erzeugt Power Charges");
    expect(merged.isCurated).toBe(true);
  });

  it("merges curated support overrides while preserving auto effects and drawbacks", () => {
    const baseSupport: SupportDefinition = {
      id: "BitingFrostSupport",
      name: "Biting Frost I",
      localizedName: { en: "Biting Frost I" },
      gemId: "Metadata/Items/Gems/SkillGemBitingFrostSupport",
      grantedEffectId: "SupportBitingFrostPlayer",
      gemFamily: "Biting Frost",
      tier: 3,
      isLineage: false,
      reqStr: 0,
      reqDex: 0,
      reqInt: 100,
      tags: ["cold"],
      tagString: "Cold",
      description: "Consumes Freeze.",
      manaMultiplier: 20,
      requireSkillTypes: ["Hit"],
      excludeSkillTypes: [],
      addSkillTypes: [],
      ignoreMinionTypes: false,
      constantStats: [],
      stats: ["never_freeze"],
      intents: ["damage"],
      effects: [{ kind: "moreDamage", value: 40, label: "+40% more Damage" }],
      drawbacks: [{ kind: "manaMultiplier", value: 20, label: "+20% Mana Cost" }],
      addsProduces: [],
      addsConsumes: [],
      isCurated: false,
    };

    const merged = applyCuratedSupportOverride(baseSupport, {
      intents: ["damage", "controlSynergy"],
      addsConsumes: ["Freeze"],
      feelSummary: { en: "Freeze payoff nuke", de: "Freeze-Payoff-Nuke" },
    });

    expect(merged.intents).toEqual(["controlSynergy", "damage"]);
    expect(merged.addsConsumes).toEqual(["Freeze"]);
    expect(merged.effects).toEqual(baseSupport.effects);
    expect(merged.drawbacks).toEqual(baseSupport.drawbacks);
    expect(merged.feelSummary?.en).toBe("Freeze payoff nuke");
    expect(merged.isCurated).toBe(true);
  });
});
