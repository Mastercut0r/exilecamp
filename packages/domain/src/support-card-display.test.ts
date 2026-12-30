import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createEmptyBuildPlan,
  setSlotVariantSupports,
} from "./build-plan.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import {
  evaluateSupportCardDisplay,
  evaluateSupportEffectDisplay,
  findDuplicateEffectLabelsAcrossStats,
  resolveSupportCardDescription,
  shouldShowRankingStageAttribution,
} from "./support-card-display.js";
import {
  LOW_LIFE_THRESHOLD_PERCENT,
  evaluateLowLifeHitBonuses,
  exploreCompatibleSupports,
} from "./support-explorer.js";

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SKILLS_DATA: GeneratedSkillsDataset = JSON.parse(
  readFileSync(
    resolve(CURRENT_DIR, "../../../data/generated/skills.json"),
    "utf8",
  ),
) as GeneratedSkillsDataset;
const SUPPORTS_DATA: GeneratedSupportsDataset = JSON.parse(
  readFileSync(
    resolve(CURRENT_DIR, "../../../data/generated/supports.json"),
    "utf8",
  ),
) as GeneratedSupportsDataset;

function requireSkill(id: string): SkillDefinition {
  const found = SKILLS_DATA.skills.find((skill) => skill.id === id);
  if (!found) throw new Error(`Missing skill ${id}`);
  return found;
}

function requireSupport(id: string): SupportDefinition {
  const found = SUPPORTS_DATA.supports.find((support) => support.id === id);
  if (!found) throw new Error(`Missing support ${id}`);
  return found;
}

describe("support card display & fallback decisions (#189)", () => {
  const crossSlash = requireSkill("WolfCrossSlash");
  const shred = requireSkill("WolfShred");
  const lunarAssault = requireSkill("LunarAssault");
  const heraldOfIce = requireSkill("HeraldOfIce");
  const essenceDrain = requireSkill("EssenceDrain");
  const pounce = requireSkill("WolfPounce");
  const freezingMark = requireSkill("FreezingMark");

  it("handles Execute I–III on Cross Slash (Boss/Payoff) with separated Low-Life hit bonuses, ranking by value, no generic warnings, and no duplicate standalone +30% badges (#189, #190)", () => {
    const result = exploreCompatibleSupports(
      crossSlash,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );

    const executeGroup = result.groups.find((g) => g.gemFamily === "Execute");
    expect(executeGroup).toBeDefined();

    const stageI = executeGroup!.variants.find(
      (v) => v.support.id === "ExecuteSupport",
    )!;
    const stageII = executeGroup!.variants.find(
      (v) => v.support.id === "ExecuteSupportTwo",
    )!;
    const stageIII = executeGroup!.variants.find(
      (v) => v.support.id === "ExecuteSupportThree",
    )!;

    // 1. Raw data & grouping stay untouched; III gets no automatic rank advantage
    //    solely from having two `moreDamage` effects. Stage II leads through its
    //    higher value (40% / 50% / 30% against enemies on Low Life, #231)
    expect(stageII.recommendationScore).toBeGreaterThan(stageI.recommendationScore);
    expect(stageI.recommendationScore).toBeGreaterThan(stageIII.recommendationScore);
    expect(stageIII.support.effects).toHaveLength(2);
    expect(stageIII.support.effects.map((e) => e.statId)).toEqual([
      "support_executioner_damage_vs_enemies_on_low_life_+%_final",
      "support_executioner_damage_+%_final_while_on_low_life",
    ]);

    // 2. Visible-stage Low-Life hit damage conditions (35% max life threshold)
    expect(stageI.effectCondition).toEqual({
      kind: "lowLifeHitDamage",
      target: crossSlash,
      value: 40,
      thresholdPercent: LOW_LIFE_THRESHOLD_PERCENT,
      targetLowLifeMoreDamage: 40,
    });
    expect(stageII.effectCondition).toEqual({
      kind: "lowLifeHitDamage",
      target: crossSlash,
      value: 50,
      thresholdPercent: LOW_LIFE_THRESHOLD_PERCENT,
      targetLowLifeMoreDamage: 50,
    });
    expect(stageIII.effectCondition).toEqual({
      kind: "lowLifeHitDamage",
      target: crossSlash,
      value: 30,
      thresholdPercent: LOW_LIFE_THRESHOLD_PERCENT,
      targetLowLifeMoreDamage: 30,
      selfLowLifeMoreDamage: 30,
    });

    // 3. Generic unknownRuntimeCondition is suppressed from cardDisplay.rankingReason
    for (const variant of [stageI, stageII, stageIII]) {
      expect(variant.cardDisplay).toBeDefined();
      expect(variant.cardDisplay!.rankingReason).toBeUndefined();
      expect(
        variant.cardDisplay!.suppressedGenericReasons.map((r) => r.code),
      ).toContain("unknownRuntimeCondition");
    }

    // 4. I & II are structured (single explained stat); III stays in descriptionFallback
    //    solely due to duplicateLabelAcrossStats so no two standalone "+30% more Damage" chips render
    expect(stageI.cardDisplay!.effectsMode).toBe("structured");
    expect(stageII.cardDisplay!.effectsMode).toBe("structured");
    expect(stageIII.cardDisplay!.effectsMode).toBe("descriptionFallback");
    expect(stageIII.cardDisplay!.duplicateStatLabels).toEqual([
      "+30% more Damage",
    ]);
    expect(stageIII.cardDisplay!.effectFallbackReasons).toEqual([
      "duplicateLabelAcrossStats",
    ]);

    // 5. No stage receives an unjustified "Family rank from Stage ..." attribution
    expect(shouldShowRankingStageAttribution(stageII, stageIII)).toBe(false);
    expect(shouldShowRankingStageAttribution(stageI, stageIII)).toBe(false);
    expect(shouldShowRankingStageAttribution(stageIII, stageII)).toBe(false);
  });

  it("evaluates all four Low-Life cases independently for Execute I–III without a flat combined total (#190)", () => {
    const result = exploreCompatibleSupports(
      crossSlash,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );
    const executeGroup = result.groups.find((g) => g.gemFamily === "Execute")!;
    const condI = executeGroup.variants.find(
      (v) => v.support.id === "ExecuteSupport",
    )!.effectCondition;
    const condII = executeGroup.variants.find(
      (v) => v.support.id === "ExecuteSupportTwo",
    )!.effectCondition;
    const condIII = executeGroup.variants.find(
      (v) => v.support.id === "ExecuteSupportThree",
    )!.effectCondition;

    expect(condI?.kind).toBe("lowLifeHitDamage");
    expect(condII?.kind).toBe("lowLifeHitDamage");
    expect(condIII?.kind).toBe("lowLifeHitDamage");
    if (
      condI?.kind !== "lowLifeHitDamage" ||
      condII?.kind !== "lowLifeHitDamage" ||
      condIII?.kind !== "lowLifeHitDamage"
    ) {
      throw new Error("Expected lowLifeHitDamage conditions");
    }

    // Case 1: Both above 35% threshold -> no bonus applies on any stage
    const bothAbove = { targetLifePercent: 36, playerLifePercent: 80 };
    expect(evaluateLowLifeHitBonuses(condI, bothAbove)).toEqual({
      targetOnLowLife: false,
      playerOnLowLife: false,
    });
    expect(evaluateLowLifeHitBonuses(condII, bothAbove)).toEqual({
      targetOnLowLife: false,
      playerOnLowLife: false,
    });
    expect(evaluateLowLifeHitBonuses(condIII, bothAbove)).toEqual({
      targetOnLowLife: false,
      playerOnLowLife: false,
    });

    // Case 2: Only target at/below 35% -> target bonus applies (40% / 50% / 30%)
    const targetOnly = { targetLifePercent: 35, playerLifePercent: 80 };
    expect(evaluateLowLifeHitBonuses(condI, targetOnly)).toEqual({
      targetOnLowLife: true,
      playerOnLowLife: false,
      targetLowLifeMoreDamage: 40,
    });
    expect(evaluateLowLifeHitBonuses(condII, targetOnly)).toEqual({
      targetOnLowLife: true,
      playerOnLowLife: false,
      targetLowLifeMoreDamage: 50,
    });
    expect(evaluateLowLifeHitBonuses(condIII, targetOnly)).toEqual({
      targetOnLowLife: true,
      playerOnLowLife: false,
      targetLowLifeMoreDamage: 30,
    });

    // Case 3: Only player at/below 35% -> only Execute III self bonus (30%) applies
    const playerOnly = { targetLifePercent: 80, playerLifePercent: 35 };
    expect(evaluateLowLifeHitBonuses(condI, playerOnly)).toEqual({
      targetOnLowLife: false,
      playerOnLowLife: true,
    });
    expect(evaluateLowLifeHitBonuses(condII, playerOnly)).toEqual({
      targetOnLowLife: false,
      playerOnLowLife: true,
    });
    expect(evaluateLowLifeHitBonuses(condIII, playerOnly)).toEqual({
      targetOnLowLife: false,
      playerOnLowLife: true,
      selfLowLifeMoreDamage: 30,
    });

    // Case 4: Both at/below 35% -> I/II apply target bonus only; III has both independent 30% conditions met
    const bothLow = { targetLifePercent: 25, playerLifePercent: 20 };
    expect(evaluateLowLifeHitBonuses(condI, bothLow)).toEqual({
      targetOnLowLife: true,
      playerOnLowLife: true,
      targetLowLifeMoreDamage: 40,
    });
    expect(evaluateLowLifeHitBonuses(condII, bothLow)).toEqual({
      targetOnLowLife: true,
      playerOnLowLife: true,
      targetLowLifeMoreDamage: 50,
    });
    expect(evaluateLowLifeHitBonuses(condIII, bothLow)).toEqual({
      targetOnLowLife: true,
      playerOnLowLife: true,
      targetLowLifeMoreDamage: 30,
      selfLowLifeMoreDamage: 30,
    });
  });

  it("falls back to #189 descriptionFallback when Low-Life test data lacks a clear stat attribution (#190)", () => {
    const baseExecuteIII = requireSupport("ExecuteSupportThree");
    const ambiguousSupport: SupportDefinition = {
      ...baseExecuteIII,
      id: "SyntheticAmbiguousLowLifeSupport",
      name: "Synthetic Low Life",
      effects: [
        {
          kind: "moreDamage",
          value: 30,
          statId: "support_custom_damage_on_low_life_+%_final",
          label: "+30% more Damage",
        },
        {
          kind: "moreDamage",
          value: 30,
          label: "+30% more Damage",
        },
      ],
    };

    const result = exploreCompatibleSupports(
      crossSlash,
      "payoff",
      [ambiguousSupport],
      { lineage: "include" },
    );
    const variant = result.groups
      .flatMap((g) => g.variants)
      .find((v) => v.support.id === "SyntheticAmbiguousLowLifeSupport")!;
    expect(variant).toBeDefined();
    expect(variant.effectCondition).toBeUndefined();
    expect(variant.cardDisplay?.effectsMode).toBe("descriptionFallback");
    expect(variant.cardDisplay?.effectFallbackReasons).toContain(
      "unexplainedConditionalStat",
    );
  });

  it("does not double-count duplicate effect kinds in other multi-effect families like Elemental Armament (#190)", () => {
    const result = exploreCompatibleSupports(
      lunarAssault,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );
    const eaGroup = result.groups.find(
      (g) => g.gemFamily === "Elemental Armament",
    )!;
    expect(eaGroup).toBeDefined();
    const eaI = eaGroup.variants.find(
      (v) => v.support.id === "ElementalArmamentSupport",
    )!;
    const eaII = eaGroup.variants.find(
      (v) => v.support.id === "ElementalArmamentSupportTwo",
    )!;
    const eaIII = eaGroup.variants.find(
      (v) => v.support.id === "ElementalArmamentSupportThree",
    )!;
    // The second effect of Elemental Confluence counts per ailment, so it ranks
    // like stage I. Stage II leads through its higher value.
    expect(eaIII.recommendationScore).toBe(eaI.recommendationScore);
    expect(eaII.recommendationScore).toBeGreaterThan(eaI.recommendationScore);
  });

  it("handles Fist of War and Frostfire samples cleanly without blind merging or generic cooldown placeholders", () => {
    // Fist of War on a compatible Slam skill
    const slam = SKILLS_DATA.skills.find(
      (skill) =>
        skill.skillTypes.includes("Slam") &&
        skill.skillTypes.includes("Attack") &&
        !skill.skillTypes.includes("Triggerable"),
    )!;
    expect(slam).toBeDefined();
    const slamRes = exploreCompatibleSupports(
      slam,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );
    const fowGroup = slamRes.groups.find((g) => g.gemFamily === "Fist of War");
    expect(fowGroup).toBeDefined();
    const fowI = fowGroup!.variants.find(
      (v) => v.support.id === "FistOfWarSupport",
    )!;
    const fowIII = fowGroup!.variants.find(
      (v) => v.support.id === "FistOfWarSupportThree",
    )!;
    for (const v of [fowI, fowIII]) {
      expect(v.cardDisplay?.effectsMode).toBe("descriptionFallback");
      expect(v.cardDisplay?.duplicateStatLabels).toEqual([
        "Grants Ancestral Boost",
      ]);
      expect(v.cardDisplay?.rankingReason).toBeUndefined();
      expect(
        v.cardDisplay?.suppressedGenericReasons.map((r) => r.code),
      ).toContain("usageOrCooldownCondition");
      // Binding cooldown drawback remains intact in structured drawbacks
      expect(
        v.support.drawbacks.some((d) => d.kind === "addedCooldown"),
      ).toBe(true);
    }

    // Frostfire on Cross Slash
    const csRes = exploreCompatibleSupports(
      crossSlash,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );
    const frostfire = csRes.groups
      .flatMap((g) => g.variants)
      .find((v) => v.support.id === "FrostfireSupport")!;
    expect(frostfire).toBeDefined();
    expect(frostfire.cardDisplay?.effectsMode).toBe("descriptionFallback");
    expect(frostfire.cardDisplay?.duplicateStatLabels).toEqual([
      "+25% more Ignite Effect",
    ]);
    // Specific openCondition (unprovenSelfTriggerMechanic for Ignite) IS preserved
    expect(frostfire.cardDisplay?.rankingReason?.code).toBe(
      "unprovenSelfTriggerMechanic",
    );
  });

  it("preserves grounded structured cards and concrete explanations (Shred/Freeze, Herald explosion, Swift Affliction, Rapid Attacks, Close Combat, Rage I/III)", () => {
    // 1. Shred + Freeze supports + Rapid Attacks + Close Combat + Rage I/III
    const shredRes = exploreCompatibleSupports(
      shred,
      "clear",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );
    const getShredVar = (id: string) =>
      shredRes.groups.flatMap((g) => g.variants).find((v) => v.support.id === id)!;

    const rapidAttacks = getShredVar("RapidAttacksSupport");
    expect(rapidAttacks.cardDisplay?.effectsMode).toBe("structured");
    expect(rapidAttacks.cardDisplay?.rankingReason?.code).toBe(
      "directAttackSpeedForAttack",
    );

    const closeCombat = getShredVar("CloseCombatSupport");
    expect(closeCombat.cardDisplay?.effectsMode).toBe("structured");
    expect(closeCombat.cardDisplay?.rankingReason?.code).toBe(
      "closeRangeDamageForMelee",
    );

    const rageI = getShredVar("RageSupport");
    const rageIII = getShredVar("RageSupportThree");
    expect(rageI.cardDisplay?.effectsMode).toBe("structured");
    expect(rageIII.cardDisplay?.effectsMode).toBe("structured");
    expect(rageIII.cardDisplay?.rankingReason?.code).toBe(
      "conditionalSpeedWhileNotAtMaxRage",
    );
    // Rage III has a grounded distinct advantage over Rage I -> stage attribution stays allowed
    expect(shouldShowRankingStageAttribution(rageI, rageIII)).toBe(true);

    const bitingFrost = getShredVar("BitingFrostSupport");
    expect(bitingFrost.cardDisplay?.effectsMode).toBe("structured");
    expect(bitingFrost.effectCondition?.kind).toBe("consumeFrozen");

    const iceBite = getShredVar("IceBiteSupport");
    expect(iceBite.effectCondition?.kind).toBe("selfBlocked");
    expect(iceBite.cardDisplay?.rankingReason?.code).toBe(
      "targetBlocksSelfTriggerMechanic",
    );

    // 2. Herald of Ice explosion attribution stays structured
    const heraldRes = exploreCompatibleSupports(
      heraldOfIce,
      "payoff",
      SUPPORTS_DATA.supports,
      { focusTags: ["Cold"] },
    );
    for (const id of [
      "AddedColdDamageSupport",
      "ElementalArmamentSupport",
      "ElementalArmamentSupportTwo",
      "ElementalFocusSupport",
    ]) {
      const variant = heraldRes.groups
        .flatMap((g) => g.variants)
        .find((v) => v.support.id === id)!;
      expect(variant.cardDisplay?.effectsMode).toBe("structured");
      expect(variant.effectCondition?.kind).toBe("heraldConvertedAttackPart");
      expect(variant.cardDisplay?.rankingReason?.code).toBe(
        "directPrimaryDamageMatch",
      );
    }

    // 3. Essence Drain + Swift Affliction I/II stays structured with timedChaos example;
    //    Stage III (conditional if_duration_below_1_second) falls back to game description
    const edRes = exploreCompatibleSupports(
      essenceDrain,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );
    const swiftI = edRes.groups
      .flatMap((g) => g.variants)
      .find((v) => v.support.id === "SwiftAfflictionSupport")!;
    const swiftII = edRes.groups
      .flatMap((g) => g.variants)
      .find((v) => v.support.id === "SwiftAfflictionSupportTwo")!;
    const swiftIII = edRes.groups
      .flatMap((g) => g.variants)
      .find((v) => v.support.id === "SwiftAfflictionSupportThree")!;

    expect(swiftI.cardDisplay?.effectsMode).toBe("structured");
    expect(swiftI.effectCondition?.kind).toBe("timedChaos");
    expect(swiftII.cardDisplay?.effectsMode).toBe("structured");
    expect(swiftII.effectCondition?.kind).toBe("timedChaos");
    expect(swiftIII.cardDisplay?.effectsMode).toBe("descriptionFallback");
  });

  it("prefers a specific grounded reason over a generic placeholder and suppresses generic-only placeholders", () => {
    const baseSupport = requireSupport("ExecuteSupport");
    const target = {
      skillId: crossSlash.id,
      skillName: crossSlash.localizedName,
      targetKind: "main" as const,
    };

    const specificOverGeneric = evaluateSupportCardDisplay({
      support: baseSupport,
      rankingReasons: [
        {
          kind: "openCondition",
          code: "unknownRuntimeCondition",
          priority: 180,
          target,
          conditionScope: "runtimeState",
        },
        {
          kind: "provenSynergy",
          code: "fillsMissingComboMechanic",
          priority: 210,
          target,
          mechanic: "ArmourBreak",
        },
      ],
    });
    expect(specificOverGeneric.rankingReason?.code).toBe(
      "fillsMissingComboMechanic",
    );
    expect(specificOverGeneric.preferredSpecificOverGeneric).toBe(true);
    expect(specificOverGeneric.suppressedGenericReasons).toHaveLength(1);

    const genericOnly = evaluateSupportCardDisplay({
      support: baseSupport,
      rankingReasons: [
        {
          kind: "openCondition",
          code: "usageOrCooldownCondition",
          priority: 170,
          target,
          conditionScope: "runtimeState",
        },
      ],
    });
    expect(genericOnly.rankingReason).toBeUndefined();
    expect(genericOnly.preferredSpecificOverGeneric).toBe(false);
    expect(genericOnly.suppressedGenericReasons).toHaveLength(1);
  });

  it("falls back to English description when DE localization is missing or blank, and flags missing both locales cleanly", () => {
    const base = requireSupport("ExecuteSupportThree");

    const dePresent = resolveSupportCardDescription(base, "de");
    expect(dePresent.text).toBe(base.localizedDescription!.de);
    expect(dePresent.usedEnglishFallback).toBe(false);
    expect(dePresent.missingBothLocales).toBe(false);

    const deMissing = resolveSupportCardDescription(
      {
        description: base.description,
        localizedDescription: { en: base.description, de: "   " },
      },
      "de",
    );
    expect(deMissing.text).toBe(base.description);
    expect(deMissing.usedEnglishFallback).toBe(true);
    expect(deMissing.missingBothLocales).toBe(false);

    const bothMissing = resolveSupportCardDescription(
      { description: "", localizedDescription: { en: "", de: "" } },
      "de",
    );
    expect(bothMissing.text).toBe("");
    expect(bothMissing.missingBothLocales).toBe(true);
  });

  it("re-evaluates display decisions dynamically across stage, variant, slot, and Meta target changes", () => {
    // 1. Meta target switch: Pounce + Freezing Mark -> Eternal Mark only gets grounded condition when targeting socketed mark
    const metaSocketed = exploreCompatibleSupports(
      pounce,
      "setup",
      SUPPORTS_DATA.supports,
      { socketedActiveSkills: [freezingMark], targetFilter: "socketed" },
    );
    const eternalOnMark = metaSocketed.groups
      .flatMap((g) => g.variants)
      .find((v) => v.support.id === "EternalMarkSupport")!;
    expect(eternalOnMark.effectCondition?.kind).toBe("eternalMark");
    expect(eternalOnMark.cardDisplay?.effectsMode).toBe("structured");

    // 2. Slot / build-variant switch: socketing Biting Frost on Lunar Assault vs Shred updates visible stage independently of socketed stage
    let plan = createEmptyBuildPlan({
      id: "test-plan",
      name: "Test",
      className: "Druid",
    });
    plan = {
      ...plan,
      skillSlots: [
        {
          id: "slot-1",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Base", supportIds: ["ExecuteSupportTwo"] },
            { id: "v2", name: "Alt", supportIds: ["RapidAttacksSupport"] },
          ],
        },
      ],
    };
    const v1Plan = setSlotVariantSupports(plan, "slot-1", "v1", [
      "ExecuteSupportTwo",
    ]);
    const resV1 = exploreCompatibleSupports(
      lunarAssault,
      "clear",
      SUPPORTS_DATA.supports,
      {
        socketedSupportIds: ["ExecuteSupportTwo"],
        buildContext: { plan: v1Plan, currentSlotId: "slot-1" },
      },
    );
    const execGroup = resV1.groups.find((g) => g.gemFamily === "Execute")!;
    const v2Socketed = execGroup.variants.find(
      (v) => v.support.id === "ExecuteSupportTwo",
    )!;
    const v3Preview = execGroup.variants.find(
      (v) => v.support.id === "ExecuteSupportThree",
    )!;
    expect(v2Socketed.isSocketed).toBe(true);
    expect(v3Preview.isSocketed).toBe(false);
    expect(v2Socketed.effectCondition?.kind).toBe("lowLifeHitDamage");
    expect(v3Preview.effectCondition?.kind).toBe("lowLifeHitDamage");
    expect(v2Socketed.cardDisplay?.effectsMode).toBe("structured");
    expect(v3Preview.cardDisplay?.effectsMode).toBe("descriptionFallback");
    expect(v3Preview.cardDisplay?.duplicateStatLabels).toEqual([
      "+30% more Damage",
    ]);
  });

  it("detects technical placeholders and duplicate stat labels without false positives on identical statId or clean labels", () => {
    const ammoConservation = requireSupport("AmmoConservationSupport");
    const ammoDisplay = evaluateSupportEffectDisplay({
      support: ammoConservation,
    });
    expect(ammoDisplay.mode).toBe("descriptionFallback");
    expect(ammoDisplay.fallbackReasons).toContain("technicalPlaceholderLabel");

    const barbs = requireSupport("BarbsSupport");
    const barbsDisplay = evaluateSupportEffectDisplay({ support: barbs });
    expect(barbsDisplay.mode).toBe("descriptionFallback");
    expect(barbsDisplay.fallbackReasons).toContain("technicalPlaceholderLabel");

    // Duplicate label with the SAME statId is not flagged as duplicateLabelAcrossStats
    expect(
      findDuplicateEffectLabelsAcrossStats([
        { kind: "moreDamage", value: 20, statId: "same_stat", label: "+20% more Damage" },
        { kind: "moreDamage", value: 20, statId: "same_stat", label: "+20% more Damage" },
      ]),
    ).toEqual([]);

    // Duplicate label across DIFFERENT statIds IS flagged
    expect(
      findDuplicateEffectLabelsAcrossStats([
        { kind: "moreDamage", value: 30, statId: "stat_a", label: "+30% more Damage" },
        { kind: "moreDamage", value: 30, statId: "stat_b", label: "+30% more Damage" },
      ]),
    ).toEqual(["+30% more Damage"]);
  });
});
