import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildIngameKeywordIndex,
  buildSkillNameIndex,
  INGAME_GLOSSARY_TERMS,
  segmentInlineIngameKeywords,
  segmentSkillNames,
  splitStatSentences,
  stripStatTextMarks,
  FOCUS_TAG_CATALOG,
  GEM_ICON_BASE_URL,
  lookupMechanicKeyword,
  lookupSkillTagKeyword,
  MECHANIC_TAGS,
  parseIngameKeywordText,
  resolveGemIconUrl,
  SCALING_GLOSSARY_KEYS,
  type GeneratedKeywordsDataset,
  type GeneratedProfileRulesDataset,
  type GeneratedScalingGlossaryDataset,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
  type GeneratedTreeDataset,
} from "@poe2-planner/domain";
import { REPO_ROOT, resolveSyncConfig } from "./config.js";
import { collectPlannerStatLines } from "./parse-mod-cache.js";
import {
  classifyProjectileLaunch,
  extractSkillPartMechanics,
  runValidateCurated,
} from "./sync.js";

async function readGeneratedJson<T>(fileName: string): Promise<T> {
  const fullPath = path.join(REPO_ROOT, "data", "generated", fileName);
  const content = await readFile(fullPath, "utf8");
  return JSON.parse(content) as T;
}

describe("generated PoB2 datasets (data/generated/*.json)", () => {
  it("requires a fixed count on the firebolts themselves, never on launch (#165)", () => {
    const fixed = "number_of_projectiles_cannot_be_modified";
    const base = {
      label: "Projectile", stats: ["base_is_projectile", "active_skill_consumes_a_fire_infusion"],
      constantStats: [], level1Values: [], level20Values: [],
    };
    const explosion = { ...base, label: "Explosion" };
    const bolts = {
      ...base, label: "Firebolts", stats: [...base.stats, fixed],
      constantStats: [{ id: "base_number_of_projectiles", value: 7 }],
    };
    expect(classifyProjectileLaunch([base, explosion, bolts]))
      .toEqual({ kind: "fireInfusionRing", fixedFirebolts: 7 });
    expect(classifyProjectileLaunch([base, explosion, { ...bolts, stats: base.stats }])).toBeUndefined();
    expect(classifyProjectileLaunch([base, explosion, { ...bolts, constantStats: [] }])).toBeUndefined();
    expect(classifyProjectileLaunch([{ ...base, stats: bolts.stats }, explosion, bolts])).toBeUndefined();
    expect(classifyProjectileLaunch([base, explosion, bolts, bolts])).toBeUndefined();
    const spark = { ...base, label: "Base", stats: ["base_is_projectile", "base_number_of_projectiles"] };
    const nova = { ...spark, label: "Cold-Infused", stats: [...spark.stats, "projectiles_nova"] };
    expect(classifyProjectileLaunch([spark, nova])).toEqual({ kind: "coldInfusionNova" });
    expect(classifyProjectileLaunch([spark, { ...nova, stats: [...nova.stats, fixed] }])).toBeUndefined();
  });

  it("extracts structured per-part mechanics for multi-part skills and preserves non-hit buff flags (#184)", async () => {
    expect(
      extractSkillPartMechanics([
        { label: "Base", stats: ["never_freeze"], constantStats: [], level1Values: [], level20Values: [] },
      ]),
    ).toBeUndefined();

    expect(
      extractSkillPartMechanics([
        { label: "Buff", baseFlagsHit: false, stats: [], constantStats: [], level1Values: [], level20Values: [] },
        { label: "Bolt", stats: ["never_shock"], constantStats: [], level1Values: [], level20Values: [] },
      ]),
    ).toEqual([
      { label: "Buff", dealsHitDamage: false },
      { label: "Bolt", dealsHitDamage: true, blockedMechanics: ["Shock"] },
    ]);

    const dataset = await readGeneratedJson<GeneratedSkillsDataset>("skills.json");
    const byId = new Map(dataset.skills.map((s) => [s.id, s]));

    expect(byId.get("HeraldOfIce")?.skillParts).toEqual([
      { label: "Buff", dealsHitDamage: false },
      {
        label: "Explosion",
        dealsHitDamage: true,
        physicalConversion: [{ element: "Cold", percent: 100 }],
        blockedMechanics: ["Freeze"],
      },
    ]);
    expect(byId.get("WolfShred")?.skillParts).toEqual([
      { label: "Normal Strikes", dealsHitDamage: true, blockedMechanics: ["Freeze"] },
      { label: "Fast Strikes", dealsHitDamage: true, blockedMechanics: ["Freeze"] },
      { label: "Final Strike", dealsHitDamage: true, blockedMechanics: ["Freeze"] },
    ]);
    expect(byId.get("HeraldOfThunder")?.skillParts).toEqual([
      { label: "Buff", dealsHitDamage: false },
      {
        label: "Bolt",
        dealsHitDamage: true,
        physicalConversion: [{ element: "Lightning", percent: 100 }],
        blockedMechanics: ["Shock"],
      },
    ]);
    expect(byId.get("ValakosCharge")?.skillParts).toEqual([
      { label: "Buff", dealsHitDamage: false },
      { label: "Bolt", dealsHitDamage: true, blockedMechanics: ["Shock"] },
    ]);
    expect(byId.get("ChargedSlash")?.skillParts).toEqual([
      {
        label: "Base",
        dealsHitDamage: true,
        physicalConversion: [{ element: "Lightning", percent: 75 }],
        produces: ["Shock"],
      },
      {
        label: "Readied Spin",
        dealsHitDamage: true,
        physicalConversion: [{ element: "Lightning", percent: 75 }],
        blockedMechanics: ["Shock"],
      },
      {
        label: "Projectiles",
        dealsHitDamage: true,
        physicalConversion: [{ element: "Lightning", percent: 100 }],
        blockedMechanics: ["Shock"],
      },
    ]);
    expect(byId.get("LunarAssault")?.skillParts).toBeUndefined();
    expect(byId.get("WolfArcticHowl")?.skillParts).toBeUndefined();
  });

  it("covers at least 95% of each catalog with German names", async () => {
    const { skills } = await readGeneratedJson<GeneratedSkillsDataset>("skills.json");
    const { supports } = await readGeneratedJson<GeneratedSupportsDataset>("supports.json");
    const { nodes } = await readGeneratedJson<GeneratedTreeDataset>("tree.json");
    const notables = nodes.filter((node) => node.kind === "notable");

    for (const catalog of [skills, supports, notables]) {
      const translated = catalog.filter((entry) => entry.localizedName?.de?.trim());
      expect(translated.length / catalog.length).toBeGreaterThanOrEqual(0.95);
    }
    expect(skills.find((s) => s.name === "Artillery Ballista")?.localizedName?.de)
      .toBe("Artillerie-Balliste");
    expect(supports.find((s) => s.name === "Rapid Attacks I")?.localizedName?.de)
      .toBe("Schnelle Angriffe I");
    expect(notables.find((n) => n.name === "Efficient Killing")?.localizedName?.de)
      .toBe("Effizientes Töten");
  });

  it("contains valid active skills including Druid Shapeshift forms (Bear, Wolf, Wyvern)", async () => {
    const dataset = await readGeneratedJson<GeneratedSkillsDataset>("skills.json");
    expect(dataset.meta.schemaVersion).toBe(1);
    expect(dataset.skills.length).toBeGreaterThan(500);
    expect(dataset.skillTypes.length).toBeGreaterThan(250);

    const ids = new Set(dataset.skills.map((s) => s.id));
    expect(ids.size).toBe(dataset.skills.length);

    const moltenCrash = dataset.skills.find((s) => s.name === "Molten Crash");
    expect(moltenCrash).toBeDefined();
    expect(moltenCrash?.localizedName).toEqual({
      en: "Molten Crash",
      de: "Geschmolzener Einschlag",
    });
    expect(moltenCrash?.weaponRequirements).toContain("Talisman");
    expect(moltenCrash?.skillTypes).toEqual(
      expect.arrayContaining(["Shapeshift", "Bear", "Slam", "ConsumesRage"]),
    );

    const rollingMagma = dataset.skills.find((s) => s.name === "Rolling Magma");
    expect(rollingMagma).toBeDefined();
    expect(rollingMagma?.skillTypes).toEqual(
      expect.arrayContaining(["Shapeshift", "Wyvern", "Detonator"]),
    );

    const wolfSkills = dataset.skills.filter((s) =>
      s.skillTypes.includes("Wolf"),
    );
    expect(wolfSkills.length).toBeGreaterThan(0);

    // Every skill must have deduplicated skillTypes
    for (const s of dataset.skills) {
      expect(new Set(s.skillTypes).size).toBe(s.skillTypes.length);
    }

    // Sources of an effect, and skills that only ask for it (#372)
    const mechanicsOf = (id: string) => dataset.skills.find((s) => s.id === id)!;
    for (const id of ["WaveOfFrost", "WolfArcticHowl", "LunarAssault"]) {
      expect(mechanicsOf(id).produces, id).toContain("Freeze");
    }
    for (const id of ["Boneshatter", "HollowFocus", "ShieldBlock", "WingBlast"]) {
      expect(mechanicsOf(id).produces, id).toContain("Stun");
    }
    expect(mechanicsOf("SpearOfSolaris").produces).toContain("Ignite");
    for (const id of ["AscendancyMomentOfVulnerability", "CombatFrenzy", "SiphonElements"]) {
      expect(mechanicsOf(id).produces, id).not.toContain("Freeze");
      expect(mechanicsOf(id).consumes, id).toContain("Freeze");
    }

    // Verify Druid Shapeshift Producer -> Consumer loops (auto + curated)
    const bearMaul = dataset.skills.find((s) => s.id === "BearMaul");
    expect(bearMaul?.produces).toContain("Rage");
    expect(bearMaul?.isCurated).toBe(true);
    expect(moltenCrash?.consumes).toContain("Rage");

    const devour = dataset.skills.find((s) => s.id === "WyvernDevour");
    const oilBarrage = dataset.skills.find((s) => s.id === "OilBarrage");
    expect(devour?.produces).toContain("PowerCharge");
    expect(oilBarrage?.consumes).toContain("PowerCharge");

    const lunarAssault = dataset.skills.find((s) => s.id === "LunarAssault");
    expect(lunarAssault?.produces).toEqual(
      expect.arrayContaining(["Chill", "Freeze"]),
    );
    expect(lunarAssault?.iconPath).toBe(
      "Art/2DArt/SkillIcons/4k/DruidLunarAssault.webp",
    );
    expect(lunarAssault?.coreEffects).toEqual([
      {
        label: "Base",
        lines: [
          {
            en: "Converts 80% of Physical damage to Cold damage",
            de: "Wandelt 80% des physischen Schadens in Kälteschaden um",
          },
          {
            en: "240–506% more Freeze Buildup",
            de: "240–506% mehr Einfrierungsaufbau",
          },
          {
            en: "240–506% more Magnitude of Chill inflicted",
            de: "240–506% mehr Magnitude von verursachtem Unterkühlen",
          },
        ],
      },
    ]);
    expect(lunarAssault?.qualityEffects).toEqual([
      {
        en: "Gains 20% of Physical damage as Cold damage",
        de: "Verursacht 20% des physischen Schadens als Kälteschaden",
      },
    ]);

    // Core effect coverage & cleanliness gates across all active skills (#144)
    const skillsWithCoreEffects = dataset.skills.filter(
      (s) => (s.coreEffects?.length ?? 0) > 0,
    );
    expect(skillsWithCoreEffects.length / dataset.skills.length).toBeGreaterThanOrEqual(
      0.9,
    );
    let totalCoreLines = 0;
    let germanCoreLines = 0;
    for (const skill of dataset.skills) {
      for (const group of skill.coreEffects ?? []) {
        for (const line of group.lines) {
          totalCoreLines += 1;
          if (line.de) germanCoreLines += 1;
          expect(line.en).not.toMatch(/\{\d+\}|[\[\]<>@]/);
          if (line.de) {
            expect(line.de).not.toMatch(/\{\d+\}|[\[\]<>@]/);
          }
        }
      }
      for (const qLine of skill.qualityEffects ?? []) {
        totalCoreLines += 1;
        if (qLine.de) germanCoreLines += 1;
        expect(qLine.en).not.toMatch(/\{\d+\}|[\[\]<>@]/);
        if (qLine.de) {
          expect(qLine.de).not.toMatch(/\{\d+\}|[\[\]<>@]/);
        }
      }
    }
    expect(germanCoreLines / totalCoreLines).toBeGreaterThanOrEqual(0.95);

    // Werewolf Freeze & Mark synergies + Warcry cooldown-bypass consistency (#71)
    const wolfShred = dataset.skills.find((s) => s.id === "WolfShred");
    expect(wolfShred?.consumes).toContain("Freeze");
    expect(wolfShred?.produces).not.toContain("Freeze");
    expect(wolfShred?.isCurated).toBe(true);
    expect(wolfShred?.curatedNotes?.en).toBeTruthy();
    expect(wolfShred?.curatedNotes?.de).toBeTruthy();

    const wolfCrossSlash = dataset.skills.find((s) => s.id === "WolfCrossSlash");
    expect(wolfCrossSlash?.consumes).toContain("Mark");
    expect(wolfCrossSlash?.produces).not.toContain("Mark");
    expect(wolfCrossSlash?.isCurated).toBe(true);
    expect(wolfCrossSlash?.curatedNotes?.en).toBeTruthy();
    expect(wolfCrossSlash?.curatedNotes?.de).toBeTruthy();

    const ferociousRoar = dataset.skills.find((s) => s.id === "FerociousRoar");
    expect(ferociousRoar?.consumes).toContain("EnduranceCharge");

    // Meta skills must expose deterministic PoB2 metaSocketRules for socketable active skills
    const metaSocketSkills = dataset.skills.filter((s) =>
      Boolean(s.metaSocketRules),
    );
    expect(metaSocketSkills.length).toBeGreaterThanOrEqual(30);

    const pounce = dataset.skills.find((s) => s.id === "WolfPounce");
    expect(pounce?.metaSocketRules).toEqual({
      supportEffectId: "SupportWolfPouncePlayer",
      requireSkillTypes: ["Mark", "Triggerable", "AND"],
      excludeSkillTypes: ["InbuiltTrigger"],
      addSkillTypes: [],
    });

    const blasphemy = dataset.skills.find((s) => s.id === "Blasphemy");
    expect(blasphemy?.metaSocketRules?.requireSkillTypes).toEqual([
      "AppliesCurse",
    ]);
    expect(blasphemy?.metaSocketRules?.addSkillTypes).toContain("Aura");

    const handOfChayula = dataset.skills.find((s) => s.id === "HandOfChayula");
    expect(handOfChayula?.metaSocketRules?.requireSkillTypes).toEqual([
      "AppliesCurse",
      "Mark",
      "OR",
    ]);

    // Icon coverage gate: >= 99% of active skills must have a valid normalized .webp iconPath
    const skillsWithIcons = dataset.skills.filter((s) => Boolean(s.iconPath));
    expect(skillsWithIcons.length / dataset.skills.length).toBeGreaterThanOrEqual(
      0.99,
    );
    for (const skill of skillsWithIcons) {
      expect(skill.iconPath).toMatch(/\.webp$/);
      expect(resolveGemIconUrl(skill.iconPath)).toBe(
        `${GEM_ICON_BASE_URL}${skill.iconPath!
          .split("/")
          .map((segment) => encodeURIComponent(segment))
          .join("/")}`,
      );
    }
  });

  it("contains valid support gems with gemFamily, tier, isLineage, and RPN rules", async () => {
    const dataset =
      await readGeneratedJson<GeneratedSupportsDataset>("supports.json");
    expect(dataset.meta.schemaVersion).toBe(1);
    expect(dataset.supports.length).toBeGreaterThan(600);

    const ids = new Set(dataset.supports.map((s) => s.id));
    expect(ids.size).toBe(dataset.supports.length);

    const aftershock1 = dataset.supports.find((s) => s.name === "Aftershock I");
    const aftershock2 = dataset.supports.find((s) => s.name === "Aftershock II");
    expect(aftershock1).toBeDefined();
    expect(aftershock2).toBeDefined();
    expect(aftershock1?.gemFamily).toBe(aftershock2?.gemFamily);
    expect(aftershock1?.requireSkillTypes).toEqual(["Slam"]);
    expect(aftershock1?.excludeSkillTypes).toContain("UsedByProxy");

    const rapid1 = dataset.supports.find((s) => s.name === "Rapid Attacks I");
    const rapid2 = dataset.supports.find((s) => s.name === "Rapid Attacks II");
    expect(rapid1).toBeDefined();
    expect(rapid2).toBeDefined();
    expect(rapid1?.gemFamily).toBe("Rapid Attacks");
    expect(rapid2?.gemFamily).toBe("Rapid Attacks");
    expect(rapid2!.tier).toBeGreaterThan(rapid1!.tier);

    const lineageSupports = dataset.supports.filter((s) => s.isLineage);
    expect(lineageSupports.length).toBeGreaterThan(0);

    const rpnSupports = dataset.supports.filter(
      (s) =>
        s.excludeSkillTypes.includes("AND") ||
        s.excludeSkillTypes.includes("NOT") ||
        s.requireSkillTypes.includes("OR"),
    );
    expect(rpnSupports.length).toBeGreaterThan(0);

    // Coverage gate: >= 95% of all supports should have at least one intent category
    const classifiedCount = dataset.supports.filter(
      (s) => s.intents.length > 0,
    ).length;
    expect(classifiedCount / dataset.supports.length).toBeGreaterThanOrEqual(0.95);

    // Curated starter set & bilingual localization checks
    const curatedSupports = dataset.supports.filter((s) => s.isCurated);
    expect(curatedSupports.length).toBeGreaterThanOrEqual(15);

    const bitingFrost = dataset.supports.find(
      (s) => s.id === "BitingFrostSupport",
    );
    expect(bitingFrost?.addsConsumes).toContain("Freeze");
    expect(
      bitingFrost?.drawbacks.some((d) => d.kind === "cannotInflictAilment"),
    ).toBe(true);
    expect(bitingFrost?.feelSummary?.en).toBeTruthy();
    expect(bitingFrost?.feelSummary?.de).toBeTruthy();

    const heavySwing = dataset.supports.find(
      (s) => s.id === "MeleePhysicalDamageSupport",
    );
    expect(heavySwing?.effects.some((e) => e.kind === "moreDamage")).toBe(true);
    expect(heavySwing?.drawbacks.some((d) => d.kind === "lessSpeed")).toBe(true);

    // Auto-tagger trigger-condition & duration/scaling regression guards (#71)
    const coldExposure = dataset.supports.find(
      (s) => s.id === "ColdExposureSupport",
    );
    expect(coldExposure?.addsProduces).toEqual(["Exposure"]);
    expect(coldExposure?.triggerMechanics).toEqual(["Freeze"]);

    const enduringImpact1 = dataset.supports.find(
      (s) => s.id === "HeavyStunEnduranceSupportOne",
    );
    const enduringImpact2 = dataset.supports.find(
      (s) => s.id === "HeavyStunEnduranceSupportTwo",
    );
    expect(enduringImpact1?.addsProduces).toEqual(["EnduranceCharge"]);
    expect(enduringImpact1?.triggerMechanics).toEqual(["Stun"]);
    expect(enduringImpact2?.addsProduces).toEqual(["EnduranceCharge"]);
    expect(enduringImpact2?.triggerMechanics).toEqual(["Stun"]);

    const armourBreak0 = dataset.supports.find(
      (s) => s.id === "ArmourBreakSupport",
    );
    const armourBreak2 = dataset.supports.find(
      (s) => s.id === "ArmourBreakSupportTwo",
    );
    const armourBreak3 = dataset.supports.find(
      (s) => s.id === "ArmourBreakSupportThree",
    );
    expect(armourBreak0?.addsProduces).toEqual(["EnduranceCharge"]);
    expect(armourBreak0?.triggerMechanics).toEqual(["ArmourBreak"]);
    expect(armourBreak2?.addsProduces).toEqual([
      "ArmourBreak",
      "EnduranceCharge",
    ]);
    expect(armourBreak2?.triggerMechanics).toEqual(["ArmourBreak"]);
    expect(armourBreak3?.addsProduces).toEqual([
      "ArmourBreak",
      "EnduranceCharge",
    ]);
    expect(armourBreak3?.triggerMechanics).toEqual(["ArmourBreak"]);

    const deepFreeze = dataset.supports.find(
      (s) => s.id === "LastingFrostSupport",
    );
    expect(deepFreeze?.addsProduces).toEqual([]);

    const enragedWarcry = dataset.supports.find(
      (s) => s.id === "EnragedWarcrySupport",
    );
    expect(enragedWarcry?.addsProduces).toEqual([]);
    expect(enragedWarcry?.addsConsumes).toEqual(["Rage"]);

    // +X to Skill Gem Level supports must be classified cleanly as `gemLevel`, not `moreDamage`
    const gemLevelSupports = dataset.supports.filter((s) =>
      s.effects.some((e) => e.kind === "gemLevel"),
    );
    expect(gemLevelSupports.length).toBeGreaterThanOrEqual(5);
    for (const support of gemLevelSupports) {
      const gemLevelEffects = support.effects.filter(
        (e) => e.kind === "gemLevel",
      );
      for (const effect of gemLevelEffects) {
        expect(effect.value).toBeGreaterThanOrEqual(1);
        expect(effect.value).toBeLessThanOrEqual(5);
        expect(effect.label).toMatch(/^\+\d+ to Skill Gem Level$/);
      }
    }

    // Icon coverage gate: >= 99% of supports (including Lineage supports) must have a valid .webp iconPath
    const supportsWithIcons = dataset.supports.filter((s) =>
      Boolean(s.iconPath),
    );
    expect(
      supportsWithIcons.length / dataset.supports.length,
    ).toBeGreaterThanOrEqual(0.99);
    for (const support of supportsWithIcons) {
      expect(support.iconPath).toMatch(/\.webp$/);
      expect(resolveGemIconUrl(support.iconPath)).toBeDefined();
    }
    expect(rapid1?.iconPath).toMatch(/\.webp$/);
    expect(lineageSupports.every((s) => Boolean(s.iconPath))).toBe(true);
  });

  it("knows a benefit for every regular support with less damage, speed or area (#275)", async () => {
    // Checked by hand, reasons in docs/SUPPORT_EVIDENCE.md, section "Zusätzliche Treffer".
    const open = [
      "MultiTrapSupport", "SkitterbotsSupport", "SplinteringTotemSupport",
      "SplinteringTotemSupportTwo", "WallFortress", "WallFortressTwo",
    ];
    const { supports } = await readGeneratedJson<GeneratedSupportsDataset>("supports.json");
    const withoutBenefit = supports
      .filter((support) => !support.isLineage && support.effects.length === 0 &&
        support.drawbacks.some(({ kind }) => /^less(?:Damage|Speed|Area)$/.test(kind)))
      .map((support) => support.id);
    expect(withoutBenefit.sort()).toEqual(open);
  });

  it("passes curated YAML schema and referential integrity validation", async () => {
    const config = resolveSyncConfig([]);
    const result = await runValidateCurated(config);
    expect(result.curatedSupportCount).toBeGreaterThanOrEqual(15);
    expect(result.curatedSkillCount).toBeGreaterThanOrEqual(15);
    expect(result.germanNameCount).toBeGreaterThanOrEqual(8);
    expect(result.scalingGlossaryCount).toBe(SCALING_GLOSSARY_KEYS.length);
    expect(result.profileRuleCount).toBe(5);
  });

  it("generates a complete, deterministically sorted profile-rules.json with verified references and no volatile fields", async () => {
    const [profileRules, keywords, supports] = await Promise.all([
      readGeneratedJson<GeneratedProfileRulesDataset>("profile-rules.json"),
      readGeneratedJson<GeneratedKeywordsDataset>("keywords.json"),
      readGeneratedJson<GeneratedSupportsDataset>("supports.json"),
    ]);

    expect(profileRules.meta).toEqual({
      schemaVersion: 1,
      sourceRepo: "PathOfBuildingCommunity/PathOfBuilding-PoE2",
      sourceRef: "dev",
      treeVersion: "1_0",
    });
    expect(Object.keys(profileRules)).toEqual(["meta", "rules"]);

    const ids = profileRules.rules.map((rule) => rule.id);
    expect(ids).toEqual([
      "ailment-source-bleed",
      "ailment-source-freeze",
      "ailment-source-ignite",
      "ailment-source-poison",
      "ailment-source-shock",
    ]);
    expect(ids).toEqual([...ids].sort((a, b) => a.localeCompare(b, "en")));

    const focusTagById = new Map(FOCUS_TAG_CATALOG.map((t) => [t.id, t]));
    const mechanicSet = new Set<string>(MECHANIC_TAGS);
    const keywordIdSet = new Set(keywords.entries.map((k) => k.id));
    const supportIdSet = new Set(supports.supports.map((s) => s.id));

    for (const rule of profileRules.rules) {
      expect(rule.kind).toBe("typicalAilmentSource");
      expect(focusTagById.get(rule.targetFocusTag)?.category).toBe("synergy");
      expect(rule.mechanicTag).toBeDefined();
      expect(mechanicSet.has(rule.mechanicTag!)).toBe(true);
      expect(rule.typicalSourceFocusTags.length).toBeGreaterThanOrEqual(1);
      expect(rule.typicalSourceFocusTags).toEqual(
        [...rule.typicalSourceFocusTags].sort((a, b) => a.localeCompare(b, "en")),
      );
      for (const sourceTag of rule.typicalSourceFocusTags) {
        expect(focusTagById.get(sourceTag)?.category).toBe("damage");
      }
      expect(rule.allowAlternativeSources).toBe(true);
      expect(rule.rationale.en.trim().length).toBeGreaterThan(0);
      expect(rule.rationale.de?.trim().length).toBeGreaterThan(0);
      expect(rule.provenance.note.trim().length).toBeGreaterThan(0);
      expect(rule.provenance.keywordIds.length).toBeGreaterThanOrEqual(1);
      for (const kwId of rule.provenance.keywordIds) {
        expect(keywordIdSet.has(kwId), `Unknown keywordId "${kwId}"`).toBe(true);
      }
      for (const supId of rule.provenance.exampleSupportIds ?? []) {
        expect(supportIdSet.has(supId), `Unknown supportId "${supId}"`).toBe(
          true,
        );
      }
    }

    const byTarget = new Map(
      profileRules.rules.map((rule) => [rule.targetFocusTag, rule]),
    );
    expect(byTarget.get("Freeze")?.typicalSourceFocusTags).toEqual(["Cold"]);
    expect(byTarget.get("Freeze")?.applicationMode).toBe("hitContribution");
    expect(byTarget.get("Shock")?.typicalSourceFocusTags).toEqual([
      "Lightning",
    ]);
    expect(byTarget.get("Shock")?.applicationMode).toBe("hitContribution");
    expect(byTarget.get("Ignite")?.typicalSourceFocusTags).toEqual(["Fire"]);
    expect(byTarget.get("Ignite")?.applicationMode).toBe("hitContribution");
    expect(byTarget.get("Bleed")?.typicalSourceFocusTags).toEqual(["Physical"]);
    expect(byTarget.get("Bleed")?.applicationMode).toBe(
      "explicitChanceRequired",
    );
    expect(byTarget.get("Poison")?.typicalSourceFocusTags).toEqual([
      "Chaos",
      "Physical",
    ]);
    expect(byTarget.get("Poison")?.applicationMode).toBe(
      "explicitChanceRequired",
    );
  });

  it("preserves RPN skill-type operator ordering across skills.json and supports.json", async () => {
    const [skills, supports] = await Promise.all([
      readGeneratedJson<GeneratedSkillsDataset>("skills.json"),
      readGeneratedJson<GeneratedSupportsDataset>("supports.json"),
    ]);

    const pounce = skills.skills.find((s) => s.id === "WolfPounce");
    expect(pounce?.metaSocketRules?.requireSkillTypes).toEqual([
      "Mark",
      "Triggerable",
      "AND",
    ]);

    const handOfChayula = skills.skills.find((s) => s.id === "HandOfChayula");
    expect(handOfChayula?.metaSocketRules?.requireSkillTypes).toEqual([
      "AppliesCurse",
      "Mark",
      "OR",
    ]);

    const rpnOperators = new Set(["AND", "OR", "NOT"]);
    const isValidRpnSequence = (tokens: readonly string[]): boolean => {
      if (tokens.length === 0) return true;
      let depth = 0;
      for (const token of tokens) {
        if (token === "NOT") {
          if (depth < 1) return false;
        } else if (token === "AND" || token === "OR") {
          if (depth < 2) return false;
          depth -= 1;
        } else {
          depth += 1;
        }
      }
      return depth >= 1;
    };

    const rpnSupports = supports.supports.filter(
      (s) =>
        s.requireSkillTypes.some((t) => rpnOperators.has(t)) ||
        s.excludeSkillTypes.some((t) => rpnOperators.has(t)),
    );
    expect(rpnSupports.length).toBeGreaterThan(50);

    for (const support of rpnSupports) {
      expect(
        isValidRpnSequence(support.requireSkillTypes),
        `Invalid requireSkillTypes RPN order on ${support.id}: ${support.requireSkillTypes.join(", ")}`,
      ).toBe(true);
      expect(
        isValidRpnSequence(support.excludeSkillTypes),
        `Invalid excludeSkillTypes RPN order on ${support.id}: ${support.excludeSkillTypes.join(", ")}`,
      ).toBe(true);
    }
  });

  it("generates a complete, deterministically sorted bilingual scaling-glossary.json", async () => {
    const glossary = await readGeneratedJson<GeneratedScalingGlossaryDataset>(
      "scaling-glossary.json",
    );
    expect(glossary.meta.schemaVersion).toBe(1);
    expect(glossary.entries).toHaveLength(SCALING_GLOSSARY_KEYS.length);

    const keys = glossary.entries.map((entry) => entry.key);
    expect(keys).toEqual([...keys].sort((a, b) => a.localeCompare(b, "en")));
    expect(new Set(keys)).toEqual(new Set(SCALING_GLOSSARY_KEYS));

    for (const entry of glossary.entries) {
      expect(entry.title.en.trim().length).toBeGreaterThan(0);
      expect(entry.title.de?.trim().length).toBeGreaterThan(0);
      expect(entry.summary.en.trim().length).toBeGreaterThan(0);
      expect(entry.summary.de?.trim().length).toBeGreaterThan(0);
      expect(entry.ruleOfThumb?.en.trim().length).toBeGreaterThan(0);
      expect(entry.ruleOfThumb?.de?.trim().length).toBeGreaterThan(0);
    }
  });

  it("generates a compact, deterministically sorted ingame keywords.json covering all mechanics & core skill tags", async () => {
    const keywords =
      await readGeneratedJson<GeneratedKeywordsDataset>("keywords.json");
    expect(keywords.meta.schemaVersion).toBe(1);
    expect(keywords.sourceRepo).toBe("repoe-fork/poe2");
    expect(keywords.entries.length).toBeGreaterThanOrEqual(100);
    expect(keywords.entries.length).toBeLessThan(400);

    const ids = keywords.entries.map((entry) => entry.id);
    expect(ids).toEqual([...ids].sort((a, b) => a.localeCompare(b, "en")));
    expect(new Set(ids).size).toBe(ids.length);

    const index = buildIngameKeywordIndex(keywords.entries);

    // Every internal MechanicTag must resolve to an official keyword definition
    for (const mechanic of MECHANIC_TAGS) {
      const resolved = lookupMechanicKeyword(mechanic, index, "en");
      expect(resolved, `Missing keyword for MechanicTag "${mechanic}"`).toBeDefined();
      expect(resolved?.term.trim().length).toBeGreaterThan(0);
      expect(resolved?.description.trim().length).toBeGreaterThan(0);
    }

    // Core skill/support tags must resolve cleanly
    const requiredTags = [
      "cold",
      "fire",
      "lightning",
      "physical",
      "chaos",
      "attack",
      "spell",
      "melee",
      "area",
      "projectile",
      "shapeshift",
      "bear",
      "wolf",
      "wyvern",
      "slam",
      "strike",
      "warcry",
      "minion",
      "totem",
      "curse",
      "mark",
      "trigger",
      "duration",
      "chaining",
      "lineage",
    ];
    for (const tag of requiredTags) {
      const resolved = lookupSkillTagKeyword(tag, index, "en");
      expect(resolved, `Missing keyword for skill tag "${tag}"`).toBeDefined();
      expect(resolved?.description.trim().length).toBeGreaterThan(0);
    }

    // Cross-references referenced from core keywords (e.g. Freeze -> Ailments) must resolve
    const freeze = lookupMechanicKeyword("Freeze", index, "en");
    const freezeSegments = parseIngameKeywordText(freeze!.description, index);
    expect(
      freezeSegments.some(
        (seg) =>
          seg.kind === "reference" &&
          seg.keywordId === "Ailments" &&
          seg.resolvable,
      ),
    ).toBe(true);

    // Map/league noise must stay out of the client bundle
    for (const excluded of [
      "AbandonedCityMap",
      "AbyssalDepths",
      "MapBoss",
      "ContainsDelirium",
      "Delirious",
    ]) {
      expect(index.has(excluded)).toBe(false);
    }

    // All descriptions must have normalized LF line endings
    for (const entry of keywords.entries) {
      expect(entry.description.en).not.toContain("\r");
      if (entry.description.de) {
        expect(entry.description.de).not.toContain("\r");
      }
    }

    // Combat-state & mechanic keywords required for inline support tooltips (#195)
    const requiredCombatKeywords = [
      "AncestralBoost",
      "CriticalWeakness",
      "CullingStrike",
      "Guard",
      "HeavyStun",
      "Impale",
      "Intimidate",
      "LowLife",
      "Presence",
      "Recently",
      "Surrounded",
      "Thorns",
      "UnholyMight",
      "Withered",
    ];
    for (const id of requiredCombatKeywords) {
      const entry = index.get(id);
      expect(entry, `Missing combat-state keyword "${id}"`).toBeDefined();
      expect(entry?.term.en.trim().length).toBeGreaterThan(0);
      expect(entry?.term.de?.trim().length).toBeGreaterThan(0);
      expect(entry?.description.en.trim().length).toBeGreaterThan(0);
      expect(entry?.description.de?.trim().length).toBeGreaterThan(0);
    }

    // Official game values must be present in both EN and DE definitions
    expect(index.get("LowLife")?.description.en).toContain("35%");
    expect(index.get("LowLife")?.description.de).toContain("35%");
    expect(index.get("Recently")?.description.en).toContain("4 seconds");
    expect(index.get("Recently")?.description.de).toContain("4 Sekunden");

    // Official German localization coverage across the keyword bundle
    const translatedKeywords = keywords.entries.filter(
      (entry) => entry.term.de?.trim() && entry.description.de?.trim(),
    );
    expect(translatedKeywords.length / keywords.entries.length).toBeGreaterThanOrEqual(
      0.95,
    );
  });

  it("explains every glossary term and every skill name in stat lines (#387)", async () => {
    const keywords = buildIngameKeywordIndex(
      (await readGeneratedJson<GeneratedKeywordsDataset>("keywords.json")).entries,
    );
    for (const id of Object.keys(INGAME_GLOSSARY_TERMS)) {
      expect(keywords.get(id)?.description.de, id).toBeTruthy();
    }

    const { skills, describedSkills } =
      await readGeneratedJson<GeneratedSkillsDataset>("skills.json");
    const tree = await readGeneratedJson<GeneratedTreeDataset>("tree.json");
    const index = buildSkillNameIndex(skills, describedSkills);
    const names = new Set(
      skills
        .flatMap((skill) => [skill, ...(skill.secondarySkills ?? [])])
        .map(({ name }) => name)
        .filter((name) => name.includes(" ")),
    );
    const unexplained: string[] = [];
    for (const node of tree.nodes) {
      const variants = [node, ...(node.choices ?? []), ...Object.values(node.classVariants ?? {})];
      for (const line of variants.flatMap(({ stats }) => stats ?? [])) {
        for (const segment of segmentSkillNames(line, index)) {
          if (segment.kind === "skill" || segment.kind === "describedSkill") continue;
          // Granted skills that PoB2 does not know need a text in granted-skills.yaml (#385).
          if (segment.kind === "unknownSkill") unexplained.push(line);
          const isExplained = (name: string) =>
            segmentInlineIngameKeywords(segment.text, "en", keywords).some(
              ({ kind, text }) => kind === "keyword" && text.startsWith(name),
            );
          for (const name of names) {
            if (segment.text.includes(name) && !isExplained(name)) unexplained.push(line);
          }
        }
      }
    }
    expect(unexplained).toEqual([]);

    // The line and the name must lead to the same skill.
    for (const [line, id] of Object.entries(tree.grantedSkills ?? {})) {
      const last = segmentSkillNames(line, index).at(-1);
      expect(last?.kind === "skill" && last.named.skill.id, line).toBe(id);
    }
  });

  it("contains a fully symmetrized passive skill tree with accurate coordinates, decorative nodes, unlock constraints, and class variants (#203)", async () => {
    const tree = await readGeneratedJson<GeneratedTreeDataset>("tree.json");
    expect(tree.meta.schemaVersion).toBe(1);
    expect(tree.nodes.length).toBe(5443);

    const druid = tree.classes.find((c) => c.name === "Druid");
    expect(druid).toEqual({
      name: "Druid",
      startNodeId: 61525,
      ascendancies: ["Oracle", "Shaman"],
    });

    const nodeById = new Map(tree.nodes.map((n) => [n.id, n]));
    const druidStart = nodeById.get(61525);
    expect(druidStart).toBeDefined();
    expect(druidStart?.kind).toBe("classStart");
    expect(druidStart?.neighbors.length).toBeGreaterThan(0);
    expect(druidStart?.x).toBe(-1245.2);
    expect(druidStart?.y).toBe(-728.9);

    // Every single edge across all 5,443 nodes must be symmetric and never touch decorative nodes
    const mainEdgeLengths: number[] = [];
    for (const node of tree.nodes) {
      if (node.decorative) {
        expect(node.neighbors).toEqual([]);
      }
      for (const neighborId of node.neighbors) {
        const neighbor = nodeById.get(neighborId);
        expect(neighbor).toBeDefined();
        expect(neighbor?.decorative).toBeUndefined();
        expect(neighbor?.neighbors).toContain(node.id);
        if (neighbor && neighborId > node.id && !node.ascendancyName && !neighbor.ascendancyName) {
          mainEdgeLengths.push(Math.hypot(node.x - neighbor.x, node.y - neighbor.y));
        }
      }
    }

    mainEdgeLengths.sort((a, b) => a - b);
    const medianEdge = mainEdgeLengths[Math.floor(mainEdgeLengths.length * 0.5)]!;
    const p90Edge = mainEdgeLengths[Math.floor(mainEdgeLengths.length * 0.9)]!;
    expect(medianEdge).toBeGreaterThan(240);
    expect(medianEdge).toBeLessThan(280);
    expect(p90Edge).toBeGreaterThan(500);
    expect(p90Edge).toBeLessThan(600);

    // Decorative nodes (isOnlyImage)
    const decorativeNodes = tree.nodes.filter((n) => n.decorative === true);
    expect(decorativeNodes.length).toBe(434);

    // Unlock constraints (212 main-tree nodes, including 197 Oracle nodes requiring 5571)
    const mainUnlockNodes = tree.nodes.filter((n) => n.unlock && !n.ascendancyName);
    expect(mainUnlockNodes.length).toBe(212);
    const hiddenForms = nodeById.get(479);
    expect(hiddenForms?.name).toBe("Hidden Forms");
    expect(hiddenForms?.unlock).toEqual({
      ascendancyName: "Oracle",
      nodeIds: [5571],
    });

    // Class variants (156 main-tree nodes, 38 notables; e.g. 5777 Deadly Swarm -> Druid Natural Essence)
    const mainVariantNodes = tree.nodes.filter((n) => n.classVariants && !n.ascendancyName);
    expect(mainVariantNodes.length).toBe(156);
    expect(mainVariantNodes.filter((n) => n.kind === "notable").length).toBe(38);
    expect(nodeById.get(5777)?.name).toBe("Deadly Swarm");
    expect(nodeById.get(5777)?.classVariants?.Druid).toEqual({
      name: "Natural Essence",
      localizedName: { en: "Natural Essence", de: "Natürliche Essenz" },
      stats: [
        "16% increased Armour",
        "16% increased maximum Energy Shield",
        "20% increased Elemental Ailment Threshold",
      ],
      iconFile: "armourandenergyshieldnode.png",
    });
    // Every class variant that renames its notable needs a German name in translations.de.yaml
    const untranslatedVariants = mainVariantNodes
      .filter((n) => n.kind === "notable")
      .flatMap((n) =>
        Object.values(n.classVariants ?? {}).filter(
          (v) => v.name !== n.name && !v.localizedName?.de,
        ),
      )
      .map((v) => v.name);
    expect(untranslatedVariants).toEqual([]);

    // Newline artifact removed from Tawhoa's Overgrowth (23557)
    const tawhoa = nodeById.get(23557);
    expect(tawhoa?.name).toBe("Tawhoa's Overgrowth");
    expect(tawhoa?.stats).toContain("Skills used by Overgrown Totems have:");
    expect(tawhoa?.stats.some((s) => /^n[A-Z]/.test(s))).toBe(false);

    const connectedMainNotables = tree.nodes.filter(
      (n) => n.kind === "notable" && !n.anointOnly,
    );
    const anointOnlyNotables = tree.nodes.filter((n) => n.anointOnly === true);
    const keystones = tree.nodes.filter((n) => n.kind === "keystone");

    expect(connectedMainNotables.length).toBe(1049);
    expect(anointOnlyNotables.length).toBe(17);
    expect(keystones.length).toBe(38);
    expect(anointOnlyNotables.every((n) => (n.recipe?.length ?? 0) > 0)).toBe(
      true,
    );
  });

  it("provides 576 extracted passive icon PNGs for notables, keystones, class variants, and ascendancy options (#210, #318)", async () => {
    const tree = await readGeneratedJson<GeneratedTreeDataset>("tree.json");
    const iconsDir = path.join(REPO_ROOT, "apps", "web", "public", "passive-icons");
    const diskFiles = (await readdir(iconsDir)).sort((a, b) =>
      a.localeCompare(b, "en"),
    );
    expect(diskFiles).toHaveLength(576);

    const referencedFiles = new Set<string>();
    const ascendancyOptionIds = new Set(
      tree.nodes.flatMap((n) => (n.choices ?? []).filter((c) => c.ownNode).map((c) => c.id)),
    );
    for (const node of tree.nodes) {
      const hasIcon =
        node.kind === "notable" ||
        node.kind === "keystone" ||
        node.ascendancyNotable ||
        ascendancyOptionIds.has(node.id);

      if (!hasIcon) {
        expect(node.iconFile, `Unexpected iconFile on node ${node.id} (${node.kind})`).toBeUndefined();
        for (const variant of Object.values(node.classVariants ?? {})) {
          expect(variant.iconFile).toBeUndefined();
        }
        continue;
      }

      if (node.iconFile) {
        referencedFiles.add(node.iconFile);
      }
      for (const variant of Object.values(node.classVariants ?? {})) {
        if (variant.iconFile) {
          referencedFiles.add(variant.iconFile);
        }
      }
      for (const { iconFile } of node.choices ?? []) {
        if (iconFile) referencedFiles.add(iconFile);
      }
    }

    expect(referencedFiles.size).toBe(576);
    for (const fileName of referencedFiles) {
      await expect(
        access(path.join(iconsDir, fileName)),
        `Missing icon file ${fileName}`,
      ).resolves.toBeUndefined();
    }
    expect([...referencedFiles].sort((a, b) => a.localeCompare(b, "en"))).toEqual(
      diskFiles,
    );

    const nodeById = new Map(tree.nodes.map((n) => [n.id, n]));
    expect(nodeById.get(33369)?.name).toBe("Vaal Pact");
    expect(nodeById.get(33369)?.iconFile).toBeUndefined();
    expect(nodeById.get(3348)?.name).toBe("Spirit of the Wolf");
    expect(nodeById.get(3348)?.iconFile).toBe("druidshapeshiftwolfnotable.png");
    expect(nodeById.get(62034)?.name).toBe("Prism Guard");
    expect(nodeById.get(62034)?.iconFile).toBe("elementalresistance2.png");
  });
});

it("keeps auxiliary stats out of hit damage and fixed projectile counts across the catalog", async () => {
  const { supports } = await readGeneratedJson<GeneratedSupportsDataset>("supports.json");
  for (const support of supports) {
    for (const entry of [...support.effects, ...support.drawbacks]) {
      const id = entry.statId ?? "";
      if (entry.kind === "moreDamage" || entry.kind === "lessDamage") {
        expect(id, support.name).not.toMatch(
          /(?:stun|pin|freeze)_(?:damage|multiplier)|damage_(?:taken|over_time)|critical_|(?<!_up_to)_(?:max|cap)$/,
        );
      }
      if (["additionalProjectiles", "pierce", "chain"].includes(entry.kind)) {
        expect(id, support.name).not.toMatch(/chance|%|_if_/);
      }
    }
  }
  expect(supports.find((s) => s.id === "FreezeSupport")).toMatchObject({
    intents: ["controlSynergy"],
    effects: [{ kind: "ailmentBuildup", value: 50, label: "+50% more Freeze Buildup" }],
    manaMultiplier: 20,
  });

  // Localized support descriptions (EN + DE) must cover the catalog cleanly (#173)
  const translatedDescriptions = supports.filter((s) =>
    Boolean(s.localizedDescription?.de?.trim()),
  );
  expect(translatedDescriptions.length / supports.length).toBeGreaterThanOrEqual(
    0.95,
  );
  for (const support of supports) {
    if (!support.localizedDescription) continue;
    expect(support.localizedDescription.en, support.id).not.toMatch(
      /\{\d+\}|[\[\]<>@]/,
    );
    if (support.localizedDescription.de) {
      expect(support.localizedDescription.de, support.id).not.toMatch(
        /\{\d+\}|[\[\]<>@]/,
      );
    }
  }

  expect(supports.find((s) => s.id === "EternalMarkSupport")).toMatchObject({
    localizedDescription: {
      en: "Supports Mark Skills, causing them to not be Consumed the first time they are Activated.",
      de: "Unterstützt Mal-Fertigkeiten, wodurch diese bei ihrer ersten Aktivierung nicht verbraucht werden.",
    },
    effects: [
      {
        kind: "trigger",
        statId: "marks_avoid_consumption_when_first_activated",
      },
    ],
    isCurated: true,
  });

  // Per-part physical conversion and DoT flags for multi-part damage attribution (#185)
  const { skills } = await readGeneratedJson<GeneratedSkillsDataset>("skills.json");
  expect(skills.find((s) => s.id === "HeraldOfIce")?.skillParts).toEqual([
    { label: "Buff", dealsHitDamage: false },
    {
      label: "Explosion",
      dealsHitDamage: true,
      physicalConversion: [{ element: "Cold", percent: 100 }],
      blockedMechanics: ["Freeze"],
    },
  ]);
  expect(skills.find((s) => s.id === "HeraldOfThunder")?.skillParts).toEqual([
    { label: "Buff", dealsHitDamage: false },
    {
      label: "Bolt",
      dealsHitDamage: true,
      physicalConversion: [{ element: "Lightning", percent: 100 }],
      blockedMechanics: ["Shock"],
    },
  ]);
  expect(
    skills.find((s) => s.id === "HeraldOfAsh")?.skillParts?.find((p) => p.label === "Explosion")
      ?.physicalConversion,
  ).toBeUndefined();
  expect(skills.find((s) => s.id === "EssenceDrain")?.skillParts).toEqual([
    { label: "Projectile", dealsHitDamage: true },
    { label: "Damage over Time", dealsHitDamage: false, dealsDamageOverTime: true },
  ]);
});

it("stores what PoB2 reads from the lines of notables, keystones and ascendancy nodes (#269, #318)", async () => {
  const { statEffects = {}, nodes } =
    await readGeneratedJson<GeneratedTreeDataset>("tree.json");
  const lines = Object.keys(statEffects);
  expect(lines.length).toBeGreaterThan(1200);
  expect(lines).toEqual([...lines].sort());
  const planned = collectPlannerStatLines(nodes);
  expect(lines.filter((line) => !planned.has(line))).toEqual([]);

  expect(statEffects["15% increased Bolt Speed"]).toEqual([
    { name: "ProjectileSpeed", type: "INC", value: 15, flags: ["Crossbow"] },
  ]);
  for (const effects of Object.values(statEffects)) {
    expect(effects.length).toBeGreaterThan(0);
  }

  // Sentences over several lines, which PoB2 only reads as a whole (#326).
  const ownLines = new Set(
    nodes
      .flatMap((node) => [node, ...Object.values(node.classVariants ?? {}), ...(node.choices ?? [])])
      .flatMap(({ stats }) => stats ?? []),
  );
  const sentences = new Set(lines.filter((line) => !ownLines.has(line)));
  const names = nodes
    .filter(({ stats }) => splitStatSentences(stats).some(({ text }) => sentences.has(text)))
    .map(({ name }) => name);
  expect(names.sort()).toEqual([
    "Crystalline Resistance",
    "Demolitionist",
    "Distilled Power",
    "Explosive Impact",
    "Fortified Flask",
    "Lavianga's Brew",
    "Penetrate",
    "Reusable Ammunition",
    "Sacred Rituals",
    "Sniper",
    "Watch How I Do It",
    "Zealous Inquisition",
  ]);
});

it("has the German text for nearly all lines of the tree (#207)", async () => {
  const { germanStatTexts = {}, nodes } =
    await readGeneratedJson<GeneratedTreeDataset>("tree.json");
  const { entries: keywords } = await readGeneratedJson<GeneratedKeywordsDataset>("keywords.json");
  const lines = new Set(
    nodes
      .filter((node) => !node.decorative)
      .flatMap((node) => [
        node,
        ...Object.values(node.classVariants ?? {}),
        ...(node.choices ?? []),
      ])
      .flatMap(({ stats }) => stats ?? [])
      // The app puts the German name of the skill into these.
      .filter((line) => !line.startsWith("Grants Skill: ")),
  );
  const isTranslated = (line: string) => germanStatTexts[line] !== undefined;
  // Something in the source has changed if there are many more.
  expect([...lines].filter((line) => !isTranslated(line)).length).toBeLessThan(40);
  expect(lines.size).toBeGreaterThan(2800);

  const entries = Object.entries(germanStatTexts);
  expect(entries.map(([line]) => line)).toEqual(Object.keys(germanStatTexts).sort());
  const keywordIds = new Set(keywords.map(({ id }) => id));
  const numbersIn = (text: string) =>
    (text.replace(/\b(?:eight|acht)\b/g, "8").match(/\d+(?:\.\d+)?/g) ?? []).sort();
  for (const [line, german] of entries) {
    for (const [, id] of german.matchAll(/\[([^|\]]+)\|[^\]]+\]/g)) {
      expect(keywordIds.has(id!), id).toBe(true);
    }
    const plain = stripStatTextMarks(german);
    expect(plain).not.toMatch(/[[\]{}|]/);
    expect(numbersIn(plain), line).toEqual(numbersIn(line));
  }
  expect(germanStatTexts["while Surrounded"]).toMatch(/^während /);
});

it("has the German description for nearly all skills (#458)", async () => {
  const { skills, germanDescriptions = {} } =
    await readGeneratedJson<GeneratedSkillsDataset>("skills.json");
  const { entries: keywords } = await readGeneratedJson<GeneratedKeywordsDataset>("keywords.json");
  const described = skills.filter(({ description }) => description);
  // Something in the source has changed if there are many more.
  expect(described.filter(({ id }) => germanDescriptions[id] === undefined).length).toBeLessThan(35);
  expect(described.length).toBeGreaterThan(550);
  expect(Object.keys(germanDescriptions)).toEqual(Object.keys(germanDescriptions).sort());

  const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
  const keywordIds = new Set(keywords.map(({ id }) => id));
  const numbersIn = (text: string) => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).sort();
  for (const [id, german] of Object.entries(germanDescriptions)) {
    for (const [, keywordId] of german.matchAll(/\[([^|\]]+)\|[^\]]+\]/g)) {
      expect(keywordIds.has(keywordId!), keywordId).toBe(true);
    }
    const plain = stripStatTextMarks(german);
    expect(plain).not.toMatch(/[[\]{}|]|\s{2}/);
    expect(numbersIn(plain), id).toEqual(numbersIn(skillsById.get(id)!.description));
  }
  // The game still describes these as they were in an older patch.
  expect(germanDescriptions["Disengage"]).toBeUndefined();
  expect(germanDescriptions["LightningSpear"]).toBeUndefined();
  expect(germanDescriptions["AzmerianWolf"]).toMatch(/^Beschwört einen uralten /);
});
