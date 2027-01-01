import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  GENERATED_DATA_SCHEMA_VERSION,
  type SkillDefinition,
  type SupportDefinition,
} from "@poe2-planner/domain";
import {
  applyCuratedSkillOverride,
  applyCuratedSupportOverride,
  buildProfileRulesDataset,
  buildScalingGlossaryDataset,
  parseCuratedCombosYaml,
  parseCuratedProfileRulesYaml,
  parseCuratedScalingGlossaryYaml,
  parseCuratedSupportsYaml,
  parseCuratedTranslationsYaml,
  validateCuratedReferences,
} from "./curated.js";

const FIXTURES_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "__fixtures__",
  "profile-rules",
);

async function readProfileRuleFixture(fileName: string): Promise<string> {
  return readFile(path.join(FIXTURES_DIR, fileName), "utf8");
}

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
notableVariants:
  Primal Spirit: "Urzeitlicher Geist"
  Renamed Variant: "Veralteter Name"
ascendancyNames:
  Far Shot: "Weitschuss"
  Renamed Option: "Veraltete Option"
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

    const profileRules = parseCuratedProfileRulesYaml(`
schemaVersion: 1
rules:
  ailment-source-shock:
    kind: typicalAilmentSource
    targetFocusTag: Shock
    mechanicTag: Shock
    typicalSourceFocusTags:
      - Lightning
    applicationMode: hitContribution
    allowAlternativeSources: true
    rationale:
      en: "Lightning hits typically contribute to Shock."
      de: "Blitz-Treffer tragen typischerweise zu Schock bei."
    provenance:
      source: poe2Keywords
      keywordIds:
        - NonExistentKeyword
      exampleSupportIds:
        - NonExistentRuleSupport
      note: "Reference validation test."
`);

    expect(() =>
      validateCuratedReferences({
        curated: {
          supports,
          combos,
          translationsDe,
          scalingGlossary,
          profileRules,
          passives: { schemaVersion: 1, passives: [] },
          grantedSkills: { schemaVersion: 1, skills: [] },
        },
        validSkillIds: new Set(["BearMaul"]),
        validSupportIds: new Set(["RapidAttacksSupport"]),
        validNodeIds: new Set([61525]),
        validNotableVariantNames: new Set(["Primal Spirit"]),
        validAscendancyNames: new Set(["Far Shot"]),
        validKeywordIds: new Set(["Shock"]),
      }),
    ).toThrow(
      /NonExistentSupport[\s\S]*NonExistentSkill[\s\S]*NonExistentTranslatedSkill[\s\S]*9999999[\s\S]*Unknown notable variant[^\n]*"Renamed Variant"[\s\S]*Unknown ascendancy option or variant[^\n]*"Renamed Option"[\s\S]*NonExistentRuleSupport[\s\S]*NonExistentKeyword/,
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

  it("parses positive multi-source profile-rules fixture and builds deterministically sorted dataset", async () => {
    const yaml = await readProfileRuleFixture("valid-multi-source.yaml");
    const parsed = parseCuratedProfileRulesYaml(yaml);
    const dataset = buildProfileRulesDataset(
      {
        schemaVersion: GENERATED_DATA_SCHEMA_VERSION,
        sourceRepo: "test",
        sourceRef: "dev",
        treeVersion: "1_0",
      },
      parsed,
    );

    expect(dataset.rules.map((r) => r.id)).toEqual([
      "ailment-source-poison",
      "ailment-source-shock",
    ]);
    expect(dataset.rules[0]?.typicalSourceFocusTags).toEqual([
      "Chaos",
      "Physical",
    ]);
    expect(dataset.rules[0]?.applicationMode).toBe("explicitChanceRequired");
    expect(dataset.rules[0]?.provenance.keywordIds).toEqual([
      "Contributes",
      "Poison",
    ]);
    expect(dataset.rules[0]?.provenance.exampleSupportIds).toEqual([
      "MaladySupport",
      "PoisonSupport",
    ]);
    expect(dataset.rules[1]?.typicalSourceFocusTags).toEqual(["Lightning"]);
    expect(dataset.rules[1]?.applicationMode).toBe("hitContribution");
  });

  it("rejects negative profile-rules fixtures with helpful issue paths", async () => {
    const emptyAlternatives = await readProfileRuleFixture(
      "invalid-empty-alternatives.yaml",
    );
    expect(() => parseCuratedProfileRulesYaml(emptyAlternatives)).toThrow(
      /rules\.ailment-source-freeze\.typicalSourceFocusTags/,
    );

    const duplicateTarget = await readProfileRuleFixture(
      "invalid-duplicate-target.yaml",
    );
    expect(() => parseCuratedProfileRulesYaml(duplicateTarget)).toThrow(
      /rules\.ailment-source-shock-conflict\.targetFocusTag[\s\S]*Duplicate\/conflicting/,
    );

    const unknownAndMissing = await readProfileRuleFixture(
      "invalid-unknown-and-missing-text.yaml",
    );
    expect(() => parseCuratedProfileRulesYaml(unknownAndMissing)).toThrow(
      /rules\.ailment-source-unknown\.rationale\.de[\s\S]*rules\.ailment-source-unknown\.provenance\.note[\s\S]*rules\.ailment-source-unknown\.targetFocusTag[\s\S]*rules\.ailment-source-unknown\.typicalSourceFocusTags\.0/,
    );

    const contradictory = await readProfileRuleFixture(
      "invalid-contradictory-rule.yaml",
    );
    expect(() => parseCuratedProfileRulesYaml(contradictory)).toThrow(
      /rules\.ailment-source-contradiction\.targetFocusTag[\s\S]*rules\.ailment-source-contradiction\.allowAlternativeSources[\s\S]*rules\.ailment-source-contradiction\.typicalSourceFocusTags\.0[\s\S]*rules\.ailment-source-contradiction\.typicalSourceFocusTags\.1/,
    );
  });

  it("rejects duplicate YAML rule IDs, duplicate source alternatives, mismatched mechanics, and unknown fields", () => {
    expect(() =>
      parseCuratedProfileRulesYaml(`
schemaVersion: 1
rules:
  ailment-source-shock:
    kind: typicalAilmentSource
    targetFocusTag: Shock
    typicalSourceFocusTags: [Lightning]
    applicationMode: hitContribution
    allowAlternativeSources: true
    rationale:
      en: "A"
      de: "A"
    provenance:
      source: poe2Keywords
      keywordIds: [Shock]
      note: "Note"
  ailment-source-shock:
    kind: typicalAilmentSource
    targetFocusTag: Freeze
    typicalSourceFocusTags: [Cold]
    applicationMode: hitContribution
    allowAlternativeSources: true
    rationale:
      en: "B"
      de: "B"
    provenance:
      source: poe2Keywords
      keywordIds: [Freeze]
      note: "Note"
`),
    ).toThrow(/unique/i);

    expect(() =>
      parseCuratedProfileRulesYaml(`
schemaVersion: 1
rules:
  ailment-source-poison:
    kind: typicalAilmentSource
    targetFocusTag: Poison
    mechanicTag: Bleed
    typicalSourceFocusTags: [Physical, Physical]
    applicationMode: explicitChanceRequired
    allowAlternativeSources: true
    rationale:
      en: "Poison"
      de: "Gift"
    provenance:
      source: poe2Keywords
      keywordIds: [Poison, Poison]
      note: "Note"
`),
    ).toThrow(
      /rules\.ailment-source-poison\.mechanicTag[\s\S]*rules\.ailment-source-poison\.typicalSourceFocusTags\.1[\s\S]*rules\.ailment-source-poison\.provenance\.keywordIds\.1/,
    );

    expect(() =>
      parseCuratedProfileRulesYaml(`
schemaVersion: 1
rules:
  ailment-source-shock:
    kind: typicalAilmentSource
    targetFocusTag: Shock
    typicalSourceFocusTags: [Lightning]
    applicationMode: hitContribution
    allowAlternativeSources: true
    forbiddenTags: [Fire]
    rationale:
      en: "Shock"
      de: "Schock"
    provenance:
      source: poe2Keywords
      keywordIds: [Shock]
      note: "Note"
`),
    ).toThrow(/forbiddenTags/);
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
