import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createEmptyBuildPlan,
  setSlotVariantSupports,
  SKILL_ROLES,
} from "./build-plan.js";
import { analyzeMacroCombos } from "./combo-graph.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { isSupportCompatible } from "./support-compatibility.js";
import {
  exploreCompatibleSupports,
  getSkillRoleSupportFocus,
  getSupportVariantStageLabel,
  type SupportExplorerQueryOptions,
} from "./support-explorer.js";
import { buildTargetSkillProfile } from "./support-ranking.js";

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

function requireSkill(predicate: (skill: SkillDefinition) => boolean): SkillDefinition {
  const found = SKILLS_DATA.skills.find(predicate);
  if (!found) {
    throw new Error("Expected matching skill in generated dataset");
  }
  return found;
}

describe("support-explorer domain engine (S4.1)", () => {
  const meleeAttackSkill = requireSkill(
    (skill) =>
      skill.tags.includes("wolf") &&
      skill.skillTypes.includes("Attack") &&
      skill.skillTypes.includes("Melee"),
  );

  it("returns exclusively RPN-compatible supports and excludes Lineage by default", () => {
    const result = exploreCompatibleSupports(
      meleeAttackSkill,
      "clear",
      SUPPORTS_DATA.supports,
    );

    expect(result.totalCompatibleFamilies).toBeGreaterThan(20);
    expect(result.compatibleLineageCount).toBeGreaterThan(0);

    for (const group of result.groups) {
      expect(group.isLineageOnly).toBe(false);
      for (const variant of group.variants) {
        expect(variant.support.isLineage).toBe(false);
        expect(isSupportCompatible(meleeAttackSkill, variant.support, [])).toBe(
          true,
        );
      }
    }

    const withLineage = exploreCompatibleSupports(
      meleeAttackSkill,
      "clear",
      SUPPORTS_DATA.supports,
      { lineage: "include" },
    );
    expect(withLineage.totalCompatibleSupports).toBe(
      result.totalCompatibleSupports + result.compatibleLineageCount,
    );

    const onlyLineage = exploreCompatibleSupports(
      meleeAttackSkill,
      "clear",
      SUPPORTS_DATA.supports,
      { lineage: "only" },
    );
    expect(onlyLineage.totalCompatibleSupports).toBe(
      result.compatibleLineageCount,
    );
    for (const group of onlyLineage.groups) {
      expect(group.isLineageOnly).toBe(true);
    }
  });

  it("separates tier filtering and includeUntiered independently from Lineage", () => {
    const withUntiered = exploreCompatibleSupports(
      meleeAttackSkill,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1],
        includeUntiered: true,
      },
    );

    const withoutUntiered = exploreCompatibleSupports(
      meleeAttackSkill,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1],
        includeUntiered: false,
      },
    );

    expect(withUntiered.compatibleUntieredCount).toBeGreaterThan(0);
    expect(withUntiered.totalCompatibleSupports).toBeGreaterThan(
      withoutUntiered.totalCompatibleSupports,
    );

    for (const group of withoutUntiered.groups) {
      for (const variant of group.variants) {
        expect(variant.support.tier).toBe(1);
        expect(variant.support.isLineage).toBe(false);
      }
    }
  });

  it("groups multi-tier gemFamily variants (I / II / III) with clean stage labels", () => {
    const result = exploreCompatibleSupports(
      meleeAttackSkill,
      "setup",
      SUPPORTS_DATA.supports,
      { lineage: "exclude" },
    );

    const rapidAttacksGroup = result.groups.find(
      (group) => group.gemFamily === "Rapid Attacks",
    );
    expect(rapidAttacksGroup).toBeDefined();
    expect(rapidAttacksGroup!.variants.length).toBeGreaterThanOrEqual(2);
    expect(rapidAttacksGroup!.variants.map((v) => v.stageLabel)).toContain("I");
    expect(rapidAttacksGroup!.variants.map((v) => v.stageLabel)).toContain(
      "II",
    );
    expect(rapidAttacksGroup!.variants.map((v) => v.stageLabel)).toContain(
      "Frantic Rapid Attacks",
    );

    expect(
      getSupportVariantStageLabel(
        {
          name: "Rapid Attacks II",
          tier: 2,
          isLineage: false,
        },
        "Rapid Attacks",
      ),
    ).toBe("II");
    expect(
      getSupportVariantStageLabel(
        {
          name: "Armour Break",
          tier: 0,
          isLineage: false,
        },
        "Armour Break",
      ),
    ).toBe("I");
    expect(
      getSupportVariantStageLabel(
        {
          name: "Rigwald's Ferocity",
          tier: 0,
          isLineage: true,
        },
        "Rapid Attacks",
      ),
    ).toBe("Rigwald's Ferocity · Lineage");
  });

  it("prioritizes role-appropriate supports and boosts supports closing open build combo gaps", () => {
    const setupResult = exploreCompatibleSupports(
      meleeAttackSkill,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        missingMechanics: ["ArmourBreak"],
      },
    );

    const payoffResult = exploreCompatibleSupports(
      meleeAttackSkill,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
      },
    );

    expect(setupResult.categoryCounts.recommended).toBeGreaterThan(0);
    expect(payoffResult.categoryCounts.recommended).toBeGreaterThan(0);

    const armourBreakGapGroups = setupResult.groupsByCategory.recommended.filter(
      (group) => group.fillsMissingMechanics.includes("ArmourBreak"),
    );
    expect(armourBreakGapGroups.length).toBeGreaterThan(0);
    // Gap-closing supports should rank near the very top of Recommended
    expect(
      setupResult.groupsByCategory.recommended
        .slice(0, 10)
        .some((group) => group.fillsMissingMechanics.includes("ArmourBreak")),
    ).toBe(true);

    // Role focus metadata exists in EN and DE for every SkillRole
    for (const role of SKILL_ROLES) {
      const focus = getSkillRoleSupportFocus(role);
      expect(focus.summary.en.length).toBeGreaterThan(0);
      expect(focus.summary.de?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it("flags cross-slot support and gemFamily usages across other slots in the build", () => {
    const rapidI = SUPPORTS_DATA.supports.find(
      (support) => support.id === "RapidAttacksSupport",
    );
    const rapidII = SUPPORTS_DATA.supports.find(
      (support) => support.id === "RapidAttacksSupportTwo",
    );
    expect(rapidI).toBeDefined();
    expect(rapidII).toBeDefined();
    if (!rapidI || !rapidII) return;

    const plan = createEmptyBuildPlan({
      id: "build-usage-1",
      name: "Frost Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-clear",
          role: "clear",
          skillId: meleeAttackSkill.id,
          activeVariantId: "v-1",
          variants: [
            {
              id: "v-1",
              name: "Default",
              supportIds: [rapidI.id],
            },
          ],
        },
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: meleeAttackSkill.id,
          variants: [],
        },
      ],
    });

    // Exploring for slot-payoff should flag Rapid Attacks as used in slot-clear
    const payoffExplorer = exploreCompatibleSupports(
      meleeAttackSkill,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        buildContext: { plan, currentSlotId: "slot-payoff" },
      },
    );

    const rapidGroup = payoffExplorer.groups.find(
      (group) => group.gemFamily === "Rapid Attacks",
    );
    expect(rapidGroup).toBeDefined();
    expect(rapidGroup!.usedInOtherSlots).toHaveLength(1);
    expect(rapidGroup!.usedInOtherSlots[0]?.slotId).toBe("slot-clear");

    const variantI = rapidGroup!.variants.find(
      (variant) => variant.support.id === rapidI.id,
    );
    const variantII = rapidGroup!.variants.find(
      (variant) => variant.support.id === rapidII.id,
    );
    expect(variantI?.usedInOtherSlots[0]?.matchKind).toBe("exact");
    expect(variantII?.usedInOtherSlots[0]?.matchKind).toBe("gemFamily");

    // Exploring for slot-clear itself must NOT flag its own socketed support as "other slot"
    const clearExplorer = exploreCompatibleSupports(
      meleeAttackSkill,
      "clear",
      SUPPORTS_DATA.supports,
      {
        socketedSupportIds: [rapidI.id],
        buildContext: { plan, currentSlotId: "slot-clear" },
      },
    );
    const clearRapidGroup = clearExplorer.groups.find(
      (group) => group.gemFamily === "Rapid Attacks",
    );
    expect(clearRapidGroup?.usedInOtherSlots).toHaveLength(0);
    expect(clearRapidGroup?.socketedSupportId).toBe(rapidI.id);
    // Stage II remains compatible for 1-click upgrade within the same family
    const clearRapidII = clearRapidGroup?.variants.find(
      (variant) => variant.support.id === rapidII.id,
    );
    expect(clearRapidII?.compatibilityWithOtherSocketed.compatible).toBe(true);
  });

  it("supports free-text search across names, tags, and curated German/English notes", () => {
    const searchResult = exploreCompatibleSupports(
      meleeAttackSkill,
      "clear",
      SUPPORTS_DATA.supports,
      {
        searchQuery: "flüssigere animationen",
        locale: "de",
      },
    );
    expect(
      searchResult.groups.some((group) => group.gemFamily === "Rapid Attacks"),
    ).toBe(true);
  });

  it("setSlotVariantSupports creates a default variant when empty and updates existing active variant immutably", () => {
    const basePlan = createEmptyBuildPlan({
      id: "build-slot-edit",
      name: "Test",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-1",
          role: "clear",
          skillId: meleeAttackSkill.id,
          variants: [],
        },
      ],
    });

    const withFirstSupport = setSlotVariantSupports(
      basePlan,
      "slot-1",
      undefined,
      ["RapidAttacksSupport", "MagnifiedAreaSupport"],
      { defaultVariantId: "var-default", defaultVariantName: "Standard" },
    );

    expect(basePlan.skillSlots[0]?.variants).toHaveLength(0);
    expect(withFirstSupport.skillSlots[0]?.activeVariantId).toBe("var-default");
    expect(withFirstSupport.skillSlots[0]?.variants[0]).toEqual({
      id: "var-default",
      name: "Standard",
      supportIds: ["RapidAttacksSupport", "MagnifiedAreaSupport"],
    });

    const updated = setSlotVariantSupports(
      withFirstSupport,
      "slot-1",
      undefined,
      ["RapidAttacksSupportTwo"],
    );
    expect(updated.skillSlots[0]?.variants).toHaveLength(1);
    expect(updated.skillSlots[0]?.variants[0]?.name).toBe("Standard");
    expect(updated.skillSlots[0]?.variants[0]?.supportIds).toEqual([
      "RapidAttacksSupportTwo",
    ]);
  });

  it("detects addSkillTypes conflicts with other socketed supports", () => {
    const syntheticSkill: SkillDefinition = {
      ...meleeAttackSkill,
      skillTypes: ["Attack", "Melee"],
    };
    const supportA: SupportDefinition = {
      ...SUPPORTS_DATA.supports[0]!,
      id: "SupA",
      name: "Sup A",
      localizedName: { en: "Sup A" },
      gemFamily: "Family A",
      tier: 1,
      isLineage: false,
      requireSkillTypes: ["Attack"],
      excludeSkillTypes: ["Triggered"],
      addSkillTypes: [],
      intents: ["damage"],
    };
    const supportB: SupportDefinition = {
      ...SUPPORTS_DATA.supports[0]!,
      id: "SupB",
      name: "Sup B",
      localizedName: { en: "Sup B" },
      gemFamily: "Family B",
      tier: 1,
      isLineage: false,
      requireSkillTypes: ["Attack"],
      excludeSkillTypes: [],
      addSkillTypes: ["Triggered"],
      intents: ["utilityDefense"],
    };

    const result = exploreCompatibleSupports(
      syntheticSkill,
      "clear",
      [supportA, supportB],
      {
        socketedSupportIds: ["SupA"],
      },
    );

    const groupB = result.groups.find((group) => group.gemFamily === "Family B");
    expect(groupB).toBeDefined();
    expect(groupB!.variants[0]?.compatibilityWithOtherSocketed.compatible).toBe(
      false,
    );
    expect(groupB!.variants[0]?.compatibilityWithOtherSocketed.reasons).toContain(
      "breaksSocketedSupport",
    );
  });

  it("ranks Cold, Freeze and universal Elemental supports at the top for Lunar Assault with matching focusTags (#38)", () => {
    const lunarAssault = requireSkill((skill) => skill.id === "LunarAssault");
    const wolfFocusTags = ["Shapeshift", "Wolf", "Physical", "Cold", "Freeze"];

    const clearResult = exploreCompatibleSupports(
      lunarAssault,
      "clear",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: wolfFocusTags,
      },
    );

    const findGroup = (
      groups: readonly (typeof clearResult.groups)[number][],
      name: string,
    ) =>
      groups.find(
        (group) =>
          group.gemFamily.toLowerCase() === name.toLowerCase() ||
          group.variants.some(
            (variant) =>
              variant.support.name.toLowerCase() === name.toLowerCase(),
          ),
      );

    const recommended = clearResult.groupsByCategory.recommended;
    const iceBite = findGroup(recommended, "Ice Bite");
    const freezeSupport = findGroup(recommended, "Freeze");
    const deepFreeze = findGroup(recommended, "Deep Freeze");
    const frostNexus = findGroup(recommended, "Frost Nexus");
    const coldExposure = findGroup(recommended, "Cold Exposure");
    const elementalArmament = findGroup(recommended, "Elemental Armament");
    const elementalPenetration = findGroup(recommended, "Elemental Penetration");

    expect(iceBite).toBeDefined();
    expect(freezeSupport).toBeDefined();
    expect(deepFreeze).toBeDefined();
    expect(frostNexus).toBeDefined();
    expect(coldExposure).toBeDefined();
    expect(elementalArmament).toBeDefined();
    expect(elementalPenetration).toBeDefined();

    // Transparent matchedFocusTags for UI badges
    expect(iceBite!.matchedFocusTags).toEqual(["Cold", "Freeze"]);
    expect(freezeSupport!.matchedFocusTags).toEqual(["Cold", "Freeze"]);
    expect(elementalArmament!.matchedFocusTags).toEqual(["Cold"]);
    expect(elementalPenetration!.matchedFocusTags).toEqual(["Cold"]);

    // Freeze & Elemental supports should appear prominently in Recommended (top 15)
    expect(recommended.indexOf(iceBite!)).toBeLessThan(10);
    expect(recommended.indexOf(freezeSupport!)).toBeLessThan(10);
    expect(recommended.indexOf(deepFreeze!)).toBeLessThan(10);
    expect(recommended.indexOf(elementalArmament!)).toBeLessThan(15);
    expect(recommended.indexOf(elementalPenetration!)).toBeLessThan(15);

    // Unmet foreign payoffs & conflicting supports remain compatible/discoverable
    // but are heavily demoted out of Recommended
    const armourExplosion = findGroup(clearResult.groups, "Armour Explosion");
    const brutality = findGroup(clearResult.groups, "Brutality");
    const impactShockwave = findGroup(clearResult.groups, "Impact Shockwave");
    expect(armourExplosion).toBeDefined();
    expect(brutality).toBeDefined();
    expect(impactShockwave).toBeDefined();
    expect(armourExplosion!.categories).not.toContain("recommended");
    expect(brutality!.categories).not.toContain("recommended");
    expect(impactShockwave!.categories).not.toContain("recommended");
    expect(elementalArmament!.recommendationScore).toBeGreaterThan(
      armourExplosion!.recommendationScore + 25,
    );
    expect(elementalArmament!.recommendationScore).toBeGreaterThan(
      brutality!.recommendationScore + 25,
    );

    // Role sensitivity for Biting Frost (never_freeze + consumes Freeze):
    // top pick on Payoff, but ranked behind Freeze builders on Clear and Setup.
    const payoffResult = exploreCompatibleSupports(
      lunarAssault,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: wolfFocusTags,
      },
    );
    const setupResult = exploreCompatibleSupports(
      lunarAssault,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: wolfFocusTags,
      },
    );

    const payoffBitingFrost = findGroup(
      payoffResult.groupsByCategory.recommended,
      "Biting Frost",
    );
    const clearBitingFrost = findGroup(clearResult.groups, "Biting Frost");
    const setupBitingFrost = findGroup(setupResult.groups, "Biting Frost");
    const setupFrostNexus = findGroup(
      setupResult.groupsByCategory.recommended,
      "Frost Nexus",
    );

    expect(payoffBitingFrost).toBeDefined();
    expect(
      payoffResult.groupsByCategory.recommended.indexOf(payoffBitingFrost!),
    ).toBeLessThan(5);
    expect(freezeSupport!.recommendationScore).toBeGreaterThan(
      clearBitingFrost!.recommendationScore,
    );
    expect(setupFrostNexus!.recommendationScore).toBeGreaterThan(
      setupBitingFrost!.recommendationScore,
    );
  });

  it("rewards Armour Explosion when ArmourBreak is an active build focus or produced mechanic (#38)", () => {
    const bearSlam = requireSkill(
      (skill) => skill.tags.includes("bear") && skill.tags.includes("slam"),
    );

    const withArmourBreak = exploreCompatibleSupports(
      bearSlam,
      "clear",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: ["Shapeshift", "Bear", "Physical", "ArmourBreak"],
      },
    );
    const withoutArmourBreak = exploreCompatibleSupports(
      bearSlam,
      "clear",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: ["Shapeshift", "Bear", "Physical"],
      },
    );

    const aeActive = withArmourBreak.groups.find(
      (group) => group.gemFamily === "Armour Explosion",
    );
    const aeInactive = withoutArmourBreak.groups.find(
      (group) => group.gemFamily === "Armour Explosion",
    );

    expect(aeActive).toBeDefined();
    expect(aeInactive).toBeDefined();
    // Without an actual Armour Break source on Bear Slam (or in the build),
    // Armour Explosion still ranks higher with the ArmourBreak profile focus
    // than without it, but stays out of Recommended (#447).
    expect(aeActive!.categories).not.toContain("recommended");
    expect(aeActive!.matchedFocusTags).toContain("ArmourBreak");
    expect(aeActive!.recommendationScore).toBeGreaterThan(
      aeInactive!.recommendationScore + 30,
    );

    // Once the skill itself can break armour, Armour Explosion qualifies for Recommended.
    const withOwnArmourBreak = exploreCompatibleSupports(
      { ...bearSlam, produces: [...bearSlam.produces, "ArmourBreak"] },
      "clear",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: ["Shapeshift", "Bear", "Physical", "ArmourBreak"],
      },
    );
    const aeProven = withOwnArmourBreak.groups.find(
      (group) => group.gemFamily === "Armour Explosion",
    );
    expect(aeProven?.categories).toContain("recommended");
  });

  it("treats isCurated only as a gentle tie-breaker and does not force curated supports ahead in category tabs (#38)", () => {
    const syntheticSkill: SkillDefinition = {
      ...meleeAttackSkill,
      tags: ["attack", "melee", "cold"],
      skillTypes: ["Attack", "Melee"],
      produces: ["Freeze"],
      consumes: [],
    };

    const baseSupport: SupportDefinition = {
      ...SUPPORTS_DATA.supports[0]!,
      tier: 1,
      isLineage: false,
      requireSkillTypes: ["Attack"],
      excludeSkillTypes: [],
      addSkillTypes: [],
      manaMultiplier: 20,
      intents: ["damage"],
      effects: [{ kind: "moreDamage", value: 25, label: "+25% more Damage" }],
      drawbacks: [],
      addsProduces: [],
      addsConsumes: [],
      stats: [],
      constantStats: [],
      description: "Supports Attacks that Hit.",
    };

    const uncuratedColdMatch: SupportDefinition = {
      ...baseSupport,
      id: "UncuratedCold",
      name: "Uncurated Cold",
      localizedName: { en: "Uncurated Cold" },
      gemFamily: "Zeta Cold",
      tags: ["cold"],
      isCurated: false,
    };

    const curatedGeneric: SupportDefinition = {
      ...baseSupport,
      id: "CuratedGeneric",
      name: "Curated Generic",
      localizedName: { en: "Curated Generic" },
      gemFamily: "Alpha Generic",
      tags: ["attack"],
      isCurated: true,
    };

    const uncuratedGenericTie: SupportDefinition = {
      ...baseSupport,
      id: "UncuratedGenericTie",
      name: "Uncurated Generic Tie",
      localizedName: { en: "Uncurated Generic Tie" },
      gemFamily: "AAAA Generic Tie",
      tags: ["attack"],
      isCurated: false,
    };

    const result = exploreCompatibleSupports(
      syntheticSkill,
      "payoff",
      [curatedGeneric, uncuratedColdMatch, uncuratedGenericTie],
      {
        focusTags: ["Cold"],
      },
    );

    // Higher-scoring uncurated Cold match beats lower-scoring curated generic in BOTH Recommended and Damage tabs
    expect(result.groupsByCategory.recommended[0]?.gemFamily).toBe("Zeta Cold");
    expect(result.groupsByCategory.damage[0]?.gemFamily).toBe("Zeta Cold");

    // On identical scores & matchedFocusTags, isCurated breaks the tie gently before alphabetical order
    expect(result.groupsByCategory.damage[1]?.gemFamily).toBe("Alpha Generic");
    expect(result.groupsByCategory.damage[2]?.gemFamily).toBe(
      "AAAA Generic Tie",
    );
  });

  it("ranks search matches by quality (exact > prefix > contains > mechanic > fullText), preserves existing order within a class and without search (#146)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");

    const baseline = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
      },
    );
    const whitespaceOnly = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        searchQuery: "   \t  ",
      },
    );
    expect(whitespaceOnly.groups.map((group) => group.gemFamily)).toEqual(
      baseline.groups.map((group) => group.gemFamily),
    );
    expect(whitespaceOnly.groups.every((group) => group.searchMatch === undefined)).toBe(
      true,
    );

    const rageSearch = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        searchQuery: "Rage",
      },
    );
    const familyOrder = rageSearch.groups.map((group) => group.gemFamily);
    const rageIndex = familyOrder.indexOf("Rage");
    const rageforgedIndex = familyOrder.indexOf("Rageforged");
    const innerRageIndex = familyOrder.indexOf("Inner Rage");
    const firstFullTextIndex = rageSearch.groups.findIndex(
      (group) => group.searchMatch?.kind === "fullText",
    );

    expect(rageIndex).toBe(0);
    expect(rageSearch.groups[rageIndex]?.searchMatch?.kind).toBe("exactName");
    expect(rageforgedIndex).toBeGreaterThan(rageIndex);
    expect(rageSearch.groups[rageforgedIndex]?.searchMatch?.kind).toBe(
      "namePrefix",
    );
    expect(innerRageIndex).toBeGreaterThan(rageforgedIndex);
    expect(rageSearch.groups[innerRageIndex]?.searchMatch?.kind).toBe(
      "nameContains",
    );
    if (firstFullTextIndex >= 0) {
      expect(firstFullTextIndex).toBeGreaterThan(innerRageIndex);
    }

    // Within the same match class, existing recommendationScore ranking is preserved
    const baseSupport = SUPPORTS_DATA.supports.find(
      (support) => support.id === "RapidAttacksSupport",
    )!;
    const highScoreContains: SupportDefinition = {
      ...baseSupport,
      id: "HighScoreRageTest",
      name: "Zeta Rage Test",
      localizedName: { en: "Zeta Rage Test", de: "Zeta Rausch Test" },
      gemFamily: "Zeta Rage Test",
      intents: ["damage"],
      effects: [
        { kind: "moreDamage", label: "+40% More Damage", value: 40 },
        { kind: "crit", label: "+50% Crit", value: 50 },
      ],
      drawbacks: [],
      addsProduces: [],
      addsConsumes: [],
    };
    const lowScoreContains: SupportDefinition = {
      ...baseSupport,
      id: "LowScoreRageTest",
      name: "Alpha Rage Test",
      localizedName: { en: "Alpha Rage Test", de: "Alpha Rausch Test" },
      gemFamily: "Alpha Rage Test",
      intents: ["utilityDefense"],
      effects: [],
      drawbacks: [],
      addsProduces: [],
      addsConsumes: [],
    };
    const sameClassResult = exploreCompatibleSupports(
      shred,
      "payoff",
      [lowScoreContains, highScoreContains],
      { searchQuery: "Rage" },
    );
    expect(sameClassResult.groups.map((group) => group.gemFamily)).toEqual([
      "Zeta Rage Test",
      "Alpha Rage Test",
    ]);
    expect(sameClassResult.groups[0]?.searchMatch?.kind).toBe("nameContains");
    expect(sameClassResult.groups[1]?.searchMatch?.kind).toBe("nameContains");
  });

  it("matches EN and DE gem names and localized mechanics in both locales regardless of case (#146)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");

    for (const locale of ["en", "de"] as const) {
      const wutResult = exploreCompatibleSupports(
        shred,
        "payoff",
        SUPPORTS_DATA.supports,
        {
          lineage: "exclude",
          locale,
          searchQuery: "wUt",
        },
      );
      const rageViaWut = wutResult.groups.find(
        (group) => group.gemFamily === "Rage",
      );
      expect(rageViaWut).toBeDefined();
      expect(rageViaWut?.searchMatch?.kind).toBe("mechanic");

      const rapidDeResult = exploreCompatibleSupports(
        shred,
        "payoff",
        SUPPORTS_DATA.supports,
        {
          lineage: "exclude",
          locale,
          searchQuery: "SCHNELLE ANGRIFFE",
        },
      );
      expect(rapidDeResult.groups[0]?.gemFamily).toBe("Rapid Attacks");
      expect(rapidDeResult.groups[0]?.searchMatch?.kind).toBe("exactName");

      const closeCombatEnResult = exploreCompatibleSupports(
        shred,
        "payoff",
        SUPPORTS_DATA.supports,
        {
          lineage: "exclude",
          locale,
          searchQuery: "close combat",
        },
      );
      expect(closeCombatEnResult.groups[0]?.gemFamily).toBe("Close Combat");
      expect(closeCombatEnResult.groups[0]?.searchMatch?.kind).toBe(
        "exactName",
      );

      const rauschResult = exploreCompatibleSupports(
        shred,
        "payoff",
        SUPPORTS_DATA.supports,
        {
          lineage: "exclude",
          locale,
          searchQuery: "RAUSCH",
        },
      );
      expect(rauschResult.groups[0]?.gemFamily).toBe("Rage");
      expect(rauschResult.groups[0]?.searchMatch?.kind).toBe("exactName");
    }
  });

  it("finds charges by the names of the game and by the former names of the app (#400)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");
    const curse = requireSkill((skill) => skill.skillTypes.includes("AppliesCurse"));
    const search = (skill: SkillDefinition, searchQuery: string) =>
      exploreCompatibleSupports(skill, "payoff", SUPPORTS_DATA.supports, {
        lineage: "exclude",
        includeUntiered: true,
        locale: "de",
        searchQuery,
      })
        .groups.filter((group) => group.searchMatch?.kind === "mechanic")
        .map((group) => group.gemFamily);

    for (const [skill, english, name, formerName] of [
      [shred, "Endurance Charge", "Widerstands-Ladung", "Ausdauer-Ladung"],
      [curse, "Power Charge", "Energie-Ladung", "Kraft-Ladung"],
    ] as const) {
      const expected = search(skill, english);
      expect(expected.length, english).toBeGreaterThan(0);
      expect(search(skill, name), name).toEqual(expected);
      expect(search(skill, formerName), formerName).toEqual(expected);
    }
  });

  it("does not find Armour Break by \"stun\" (#415)", () => {
    const maul = requireSkill((skill) => skill.name === "Maul");
    const search = (searchQuery: string, locale: "de" | "en") =>
      exploreCompatibleSupports(maul, "payoff", SUPPORTS_DATA.supports, {
        lineage: "include",
        includeUntiered: true,
        locale,
        searchQuery,
      }).groups;

    for (const locale of ["de", "en"] as const) {
      const groups = search("stun", locale);
      const families = groups.map((group) => group.gemFamily);
      expect(families).toEqual(expect.arrayContaining(["Heft", "Ruthless"]));
      for (const { support } of groups.flatMap((group) => group.variants)) {
        const englishText = [
          support.name,
          support.description,
          ...support.effects.map((effect) => effect.label),
          ...support.drawbacks.map((drawback) => drawback.label),
          ...support.addsProduces,
          ...support.addsConsumes,
          support.feelSummary?.en,
          support.curatedNotes?.en,
        ].join(" ");
        expect(englishText, support.name).toMatch(/stun/i);
      }
    }
    // The German name still finds them, also unfinished.
    const broken = search("Rüstungsbruch", "de").map((group) => group.gemFamily);
    expect(broken).toEqual(expect.arrayContaining(["Undermine", "Corrosion"]));
    expect(search("Rüstungsbr", "de").map((group) => group.gemFamily)).toEqual(broken);
    // English words may still contain the search word.
    expect(search("power", "de").map((group) => group.gemFamily)).toContain("Overpowering Fury");
  });

  it("resolves stage previews for Rage III / Rausch III and respects active tier/lineage/untiered filters (#146)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");

    // Without tier filter: both "Rage III" and "Rausch III" target RageSupportThree
    // even when Rage I is already socketed
    for (const [query, locale] of [
      ["Rage III", "en"],
      ["Rausch III", "de"],
      ["rAuScH iIi", "en"],
    ] as const) {
      const result = exploreCompatibleSupports(
        shred,
        "payoff",
        SUPPORTS_DATA.supports,
        {
          lineage: "exclude",
          locale,
          socketedSupportIds: ["RageSupport"],
          searchQuery: query,
        },
      );
      expect(result.groups[0]?.gemFamily).toBe("Rage");
      expect(result.groups[0]?.searchMatch).toEqual({
        kind: "exactName",
        matchedSupportId: "RageSupportThree",
      });
      expect(result.groups[0]?.socketedSupportId).toBe("RageSupport");
    }

    // Searching the family name keeps the already-socketed stage selected
    const familyWhileSocketed = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        socketedSupportIds: ["RageSupportTwo"],
        searchQuery: "Rage",
      },
    );
    expect(familyWhileSocketed.groups[0]?.gemFamily).toBe("Rage");
    expect(familyWhileSocketed.groups[0]?.searchMatch?.matchedSupportId).toBe(
      "RageSupportTwo",
    );

    // Repro scenario: Shred + Payoff + empty profile + Lineage off + Tier 1-3 + "Rage I"
    const tier1To3Rage1 = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: true,
        searchQuery: "Rage I",
      },
    );
    expect(tier1To3Rage1.groups.length).toBeGreaterThanOrEqual(1);
    expect(tier1To3Rage1.groups[0]?.gemFamily).toBe("Rage");
    expect(tier1To3Rage1.groups[0]?.searchMatch).toEqual({
      kind: "exactName",
      matchedSupportId: "RageSupport",
    });
    // Filtered-out Tier 4 / Tier 5 variants must never appear in variants or preview
    expect(
      tier1To3Rage1.groups[0]?.variants.some(
        (variant) =>
          variant.support.id === "RageSupportTwo" ||
          variant.support.id === "RageSupportThree",
      ),
    ).toBe(false);

    // Searching for a filtered-out stage ("Rage III" under Tier 1-3) never yields Rage III
    const tier1To3Rage3 = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: true,
        searchQuery: "Rage III",
      },
    );
    expect(
      tier1To3Rage3.groups.some(
        (group) =>
          group.searchMatch?.matchedSupportId === "RageSupportThree" ||
          group.variants.some(
            (variant) => variant.support.id === "RageSupportThree",
          ),
      ),
    ).toBe(false);
  });

  it("matches the #147 Shred reference matrix for desired-effect filters, OR union, deduplication, and Tier 1-3 narrowing", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");

    const baseline = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
      },
    );
    // 170 through Shred itself, 12 more only through its Ice Fragments (#230).
    expect(baseline.totalCompatibleFamilies).toBe(182);
    expect(
      baseline.groups.filter((group) =>
        group.variants.every(
          (variant) => variant.supportTargets.scope === "secondaryOnly",
        ),
      ),
    ).toHaveLength(12);
    expect(baseline.availableDesiredEffects).toEqual([
      "speed",
      "rageGeneration",
      "closeRangeDamage",
    ]);
    expect(baseline.desiredEffectCounts).toEqual({
      speed: 6,
      rageGeneration: 3,
      closeRangeDamage: 1,
    });

    const speedOnly = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        desiredEffects: ["speed"],
      },
    );
    expect(speedOnly.totalCompatibleFamilies).toBe(6);
    expect(speedOnly.groups.map((group) => group.gemFamily)).toContain(
      "Rapid Attacks",
    );
    expect(speedOnly.groups.map((group) => group.gemFamily)).not.toContain(
      "Heavy Swing",
    );
    // Counts for each effect remain independent of other selected effect toggles
    expect(speedOnly.desiredEffectCounts).toEqual({
      speed: 6,
      rageGeneration: 3,
      closeRangeDamage: 1,
    });

    const rageOnly = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        desiredEffects: ["rageGeneration"],
      },
    );
    expect(rageOnly.totalCompatibleFamilies).toBe(3);
    expect(rageOnly.groups.map((group) => group.gemFamily)).toContain("Rage");
    expect(rageOnly.groups.map((group) => group.gemFamily)).not.toContain(
      "Rageforged",
    );

    const closeOnly = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        desiredEffects: ["closeRangeDamage"],
      },
    );
    expect(closeOnly.totalCompatibleFamilies).toBe(1);
    expect(closeOnly.groups.map((group) => group.gemFamily)).toEqual([
      "Close Combat",
    ]);
    expect(closeOnly.groups.map((group) => group.gemFamily)).not.toContain(
      "Longshot",
    );

    // All three effects combined with OR: 6 + 3 + 1 - 1 (Rage deduplicated) = 9
    const allThree = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        desiredEffects: ["speed", "rageGeneration", "closeRangeDamage"],
      },
    );
    expect(allThree.totalCompatibleFamilies).toBe(9);
    expect(
      allThree.groups.filter((group) => group.gemFamily === "Rage"),
    ).toHaveLength(1);

    // Recommendation scores are untouched by desired-effect filtering
    const baselineScoreByFamily = new Map(
      baseline.groups.map((group) => [
        group.gemFamily,
        group.recommendationScore,
      ]),
    );
    for (const group of allThree.groups) {
      expect(group.recommendationScore).toBe(
        baselineScoreByFamily.get(group.gemFamily),
      );
    }

    // Tier 1-3 with includeUntiered: true keeps tiered T1-3 + untiered T0 families
    // while dropping Tier 4/5-only effect matches (Crescendo II, Hit and Run, Inner Rage, Rage III for speed)
    const allThreeTier1To3WithUntiered = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: true,
        desiredEffects: ["speed", "rageGeneration", "closeRangeDamage"],
      },
    );
    const allThreeTier1To3Families = allThreeTier1To3WithUntiered.groups.map(
      (group) => group.gemFamily,
    );
    expect(allThreeTier1To3Families).toEqual(
      expect.arrayContaining([
        "Rapid Attacks",
        "Cadence",
        "Rage",
        "Close Combat",
      ]),
    );
    expect(allThreeTier1To3Families).not.toContain("Crescendo");
    expect(allThreeTier1To3Families).not.toContain("Hit and Run");
    expect(allThreeTier1To3Families).not.toContain("Inner Rage");

    const speedTier1To3WithUntiered = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: true,
        desiredEffects: ["speed"],
      },
    );
    const speedTier1To3Families = speedTier1To3WithUntiered.groups.map(
      (group) => group.gemFamily,
    );
    expect(speedTier1To3Families).toEqual(
      expect.arrayContaining(["Rapid Attacks", "Cadence"]),
    );
    // Rage I (T1) and Crescendo I (T1) do NOT have speed, so both must be excluded
    expect(speedTier1To3Families).not.toContain("Rage");
    expect(speedTier1To3Families).not.toContain("Crescendo");
    expect(speedTier1To3Families).not.toContain("Hit and Run");

    // Strict Tier 1-3 (includeUntiered: false) leaves the exact tiered families
    const allThreeTier1To3Strict = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: false,
        desiredEffects: ["speed", "rageGeneration", "closeRangeDamage"],
      },
    );
    expect(
      [...allThreeTier1To3Strict.groups.map((group) => group.gemFamily)].sort(),
    ).toEqual(["Cadence", "Close Combat", "Rage", "Rapid Attacks"]);

    const speedTier1To3Strict = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: false,
        desiredEffects: ["speed"],
      },
    );
    expect(
      [...speedTier1To3Strict.groups.map((group) => group.gemFamily)].sort(),
    ).toEqual(["Cadence", "Rapid Attacks"]);
  });

  it("omits skill-irrelevant desired effects and enforces same-variant AND across search, effects, stage previews, and categories (#147)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");
    const arc = requireSkill((skill) => skill.name === "Arc");
    const heraldOfIce = requireSkill(
      (skill) => skill.name === "Herald of Ice",
    );
    const overwhelmingPresence = requireSkill(
      (skill) => skill.name === "Overwhelming Presence",
    );

    // Irrelevant desired effects are omitted per skill
    expect(
      exploreCompatibleSupports(arc, "clear", SUPPORTS_DATA.supports)
        .availableDesiredEffects,
    ).not.toContain("closeRangeDamage");
    expect(
      exploreCompatibleSupports(heraldOfIce, "clear", SUPPORTS_DATA.supports)
        .availableDesiredEffects,
    ).not.toContain("speed");
    expect(
      exploreCompatibleSupports(
        overwhelmingPresence,
        "utility",
        SUPPORTS_DATA.supports,
      ).availableDesiredEffects,
    ).toEqual([]);

    // "Tempo" selects Rage III and Crescendo II as stage preview while preserving socketed Rage I
    const speedWithSocketedRageI = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        socketedSupportIds: ["RageSupport"],
        desiredEffects: ["speed"],
      },
    );
    const rageGroup = speedWithSocketedRageI.groups.find(
      (group) => group.gemFamily === "Rage",
    );
    expect(rageGroup).toBeDefined();
    expect(rageGroup?.socketedSupportId).toBe("RageSupport");
    expect(rageGroup?.previewSupportId).toBe("RageSupportThree");
    expect(rageGroup?.matchedSupportIds).toEqual(["RageSupportThree"]);
    expect(
      rageGroup?.variants.some(
        (variant) => variant.support.id === "RageSupport" && variant.isSocketed,
      ),
    ).toBe(true);

    const crescendoGroup = speedWithSocketedRageI.groups.find(
      (group) => group.gemFamily === "Crescendo",
    );
    expect(crescendoGroup).toBeDefined();
    expect(crescendoGroup?.previewSupportId).toBe("CrescendoSupportTwo");
    expect(crescendoGroup?.matchedSupportIds).toEqual(["CrescendoSupportTwo"]);

    // "Rage I" combined with "Tempo" must NOT derive a match from Rage III
    const rageOnePlusSpeed = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        searchQuery: "Rage I",
        desiredEffects: ["speed"],
      },
    );
    expect(
      rageOnePlusSpeed.groups.some((group) => group.gemFamily === "Rage"),
    ).toBe(false);
    expect(rageOnePlusSpeed.desiredEffectCounts.speed).toBe(0);
    expect(rageOnePlusSpeed.desiredEffectCounts.rageGeneration).toBe(1);

    // "Rage" combined with "Tempo" ranks Rage first and previews Rage III specifically
    const ragePlusSpeed = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        searchQuery: "Rage",
        desiredEffects: ["speed"],
      },
    );
    expect(ragePlusSpeed.groups[0]?.gemFamily).toBe("Rage");
    expect(ragePlusSpeed.groups[0]?.searchMatch?.kind).toBe("exactName");
    expect(ragePlusSpeed.groups[0]?.previewSupportId).toBe("RageSupportThree");

    // Category + desired effect must match on the same variant:
    // Rage III is the only Rage variant with damage intent, and Frantic Rapid Attacks
    // is the only Rapid Attacks variant with controlSynergy intent.
    const rageGenResult = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        desiredEffects: ["rageGeneration"],
      },
    );
    expect(
      rageGenResult.groupsByCategory.damage.map((group) => group.gemFamily),
    ).toEqual(["Rage"]);
    expect(rageGenResult.groupsByCategory.damage[0]?.previewSupportId).toBe(
      "RageSupportThree",
    );
    expect(rageGenResult.desiredEffectCountsByCategory.damage).toEqual({
      speed: 6,
      rageGeneration: 1,
      closeRangeDamage: 1,
    });

    const speedResult = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        desiredEffects: ["speed"],
      },
    );
    const rapidInControl = speedResult.groupsByCategory.controlSynergy.find(
      (group) => group.gemFamily === "Rapid Attacks",
    );
    expect(rapidInControl?.previewSupportId).toBe("RapidAttacksSupportThree");
  });

  it("ranks direct primary attack supports (Rapid Attacks, Close Combat, Rage) high for Shred while separating Close Combat from Longshot (#148)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");

    const shredOnlyPlan = createEmptyBuildPlan({
      id: "shred-ref-alone",
      name: "Shred Reference",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          variants: [],
        },
      ],
    });
    const comboAlone = analyzeMacroCombos(shredOnlyPlan, {
      skills: SKILLS_DATA.skills,
      supports: SUPPORTS_DATA.supports,
    });

    const aloneResult = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        missingMechanics: comboAlone.missingMechanics,
        focusTags: shredOnlyPlan.focusTags,
        buildProducedMechanics: comboAlone.producedMechanics,
        buildContext: { plan: shredOnlyPlan, currentSlotId: "slot-shred" },
      },
    );

    const recommended = aloneResult.groupsByCategory.recommended;
    const rapidIdx = recommended.findIndex(
      (group) => group.gemFamily === "Rapid Attacks",
    );
    const closeCombatIdx = recommended.findIndex(
      (group) => group.gemFamily === "Close Combat",
    );
    const rageGroup = aloneResult.groups.find(
      (group) => group.gemFamily === "Rage",
    );
    const closeCombatGroup = aloneResult.groups.find(
      (group) => group.gemFamily === "Close Combat",
    );
    const longshotGroup = aloneResult.groups.find(
      (group) => group.gemFamily === "Longshot",
    );
    const rageforgedGroup = aloneResult.groups.find(
      (group) => group.gemFamily === "Rageforged",
    );
    const innerRageGroup = aloneResult.groups.find(
      (group) => group.gemFamily === "Inner Rage",
    );

    // Rapid Attacks & Close Combat land in top 12 recommended
    expect(rapidIdx).toBeGreaterThanOrEqual(0);
    expect(rapidIdx).toBeLessThan(12);
    expect(closeCombatIdx).toBeGreaterThanOrEqual(0);
    expect(closeCombatIdx).toBeLessThan(12);

    // Pairwise domain score: Close Combat beats Longshot before any tie-breaker
    expect(closeCombatGroup).toBeDefined();
    expect(longshotGroup).toBeDefined();
    expect(closeCombatGroup!.recommendationScore).toBeGreaterThan(
      longshotGroup!.recommendationScore,
    );
    expect(closeCombatGroup!.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "closeRangeDamageForMelee",
      target: { skillId: "WolfShred", targetKind: "main" },
    });
    expect(longshotGroup!.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "farRangeOnMeleeTarget",
      target: { skillId: "WolfShred", targetKind: "main" },
    });

    // Without Rage focus: melee-hit Rage generation is a usable resource,
    // while pure Rage consumption (Rageforged) and conditional Darkness Rage (Inner Rage) are not.
    expect(rageGroup).toBeDefined();
    expect(rageGroup!.categories).toContain("recommended");
    expect(rageforgedGroup).toBeDefined();
    expect(rageforgedGroup!.categories).not.toContain("recommended");
    const rageI = rageGroup!.variants.find(
      (variant) => variant.support.id === "RageSupport",
    );
    expect(rageI?.recommendationScore).toBeGreaterThan(
      rageforgedGroup!.recommendationScore,
    );
    expect(rageI?.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "rageGenerationOnMeleeHit",
      mechanic: "Rage",
      target: { skillId: "WolfShred", targetKind: "main" },
    });
    expect(
      innerRageGroup?.rankingReasons.some(
        (reason) => reason.code === "rageGenerationOnMeleeHit",
      ),
    ).toBe(false);

    // Explicit Rage goal puts Rage in top 5 (both all tiers and Tier 1-3)
    const shredRagePlan = createEmptyBuildPlan({
      id: "shred-ref-rage",
      name: "Shred Rage",
      className: "Druid",
      focusTags: ["Rage"],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          variants: [],
        },
      ],
    });
    const comboRage = analyzeMacroCombos(shredRagePlan, {
      skills: SKILLS_DATA.skills,
      supports: SUPPORTS_DATA.supports,
    });
    const rageGoalAllTiers = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        missingMechanics: comboRage.missingMechanics,
        focusTags: shredRagePlan.focusTags,
        buildProducedMechanics: comboRage.producedMechanics,
        buildContext: { plan: shredRagePlan, currentSlotId: "slot-shred" },
      },
    );
    const rageRankAll = rageGoalAllTiers.groupsByCategory.recommended.findIndex(
      (group) => group.gemFamily === "Rage",
    );
    expect(rageRankAll).toBeGreaterThanOrEqual(0);
    expect(rageRankAll).toBeLessThan(5);
    const rageGoalAllRage = rageGoalAllTiers.groups.find(
      (group) => group.gemFamily === "Rage",
    );
    const rageGoalAllRageforged = rageGoalAllTiers.groups.find(
      (group) => group.gemFamily === "Rageforged",
    );
    expect(rageGoalAllRage!.recommendationScore).toBeGreaterThan(
      rageGoalAllRageforged!.recommendationScore,
    );
    expect(rageGoalAllRageforged!.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "targetStateProfileGoalOnly",
      mechanic: "Rage",
      conditionScope: "profileGoal",
    });

    const rageGoalT13 = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        tiers: [1, 2, 3],
        includeUntiered: true,
        missingMechanics: comboRage.missingMechanics,
        focusTags: shredRagePlan.focusTags,
        buildProducedMechanics: comboRage.producedMechanics,
        buildContext: { plan: shredRagePlan, currentSlotId: "slot-shred" },
      },
    );
    const rageRankT13 = rageGoalT13.groupsByCategory.recommended.findIndex(
      (group) => group.gemFamily === "Rage",
    );
    expect(rageRankT13).toBeGreaterThanOrEqual(0);
    expect(rageRankT13).toBeLessThan(5);
  });

  it("binds duration and projectile counts to verified parts of one target (#165)", () => {
    const skill = (id: string) => requireSkill((s) => s.id === id);
    const byName = (name: string) => SUPPORTS_DATA.supports.find((s) => s.name === name)!;
    const condition = (
      target: SkillDefinition, support: SupportDefinition,
      options: Parameters<typeof exploreCompatibleSupports>[3] = {},
    ) => exploreCompatibleSupports(target, "payoff", [support], options)
      .groups[0]!.variants[0]!.effectCondition;
    const fire = skill("Fireball");
    const spark = skill("Spark");
    const drain = skill("EssenceDrain");
    for (const [stage, lessDuration] of [["I", 20], ["II", 10]] as const) {
      const swift = byName(`Swift Affliction ${stage}`);
      const multi = byName(`Multishot ${stage}`);
      for (const target of [drain, skill("Contagion")]) {
        expect(condition(target, swift)).toEqual({
          kind: "timedChaos", value: 30, lessDuration, target, projectileHit: target === drain,
          example: {
            baseRate: 100, baseSeconds: 5, baseTotal: 500, rate: 130,
            seconds: stage === "I" ? 4 : 4.5,
            total: stage === "I" ? 520 : 585,
            changePercent: stage === "I" ? 4 : 17,
          },
        });
      }
      expect(condition(drain, { ...swift, id: "Unknown" })).not.toHaveProperty("example");
      expect(condition(drain, { ...swift, constantStats: [] })).toBeUndefined();
      expect(condition(drain, { ...swift, effects: [] })).toBeUndefined();
      expect(condition(drain, { ...swift, drawbacks: [...swift.drawbacks, ...swift.drawbacks] })).toBeUndefined();
      const changed = {
        ...swift,
        constantStats: swift.constantStats.map(s => s.id === swift.effects[0]!.statId ? { ...s, value: 40 } : s),
      };
      expect(condition(drain, changed)).toBeUndefined();
      expect(condition(drain, {
        ...changed, effects: [{ ...swift.effects[0]!, value: 40 }],
      })).toMatchObject({ example: { rate: 140, total: stage === "I" ? 560 : 630 } });
      expect(condition(fire, multi)).toEqual({
        kind: "fireInfusionRing", value: 2, fixedFirebolts: 12, target: fire,
      });
      expect(condition(spark, multi)).toEqual({ kind: "coldInfusionNova", value: 2, target: spark });
      expect(condition(drain, multi)).toBeUndefined();
      expect(condition(fire, swift)).toBeUndefined();
      expect(condition(drain, { ...swift, drawbacks: [] })).toBeUndefined();
      expect(condition(fire, { ...multi, constantStats: [] })).toBeUndefined();
      const { projectileLaunch, ...unknown } = fire;
      expect(condition(unknown, multi)).toBeUndefined();
      const meta = { socketedActiveSkills: [spark] };
      expect(condition(fire, multi, meta)).toBeUndefined();
      expect(condition(fire, multi, { ...meta, targetFilter: "socketed" })?.target).toBe(spark);
    }
    expect(condition(fire, byName("Burst Nova"))).toBeUndefined();
  });

  it("binds Rage gain, speed and spending to the selected target and catalog stage (#164)", () => {
    const shred = requireSkill((s) => s.id === "WolfShred");
    const lunar = requireSkill((s) => s.id === "LunarAssault");
    const byName = (name: string) => SUPPORTS_DATA.supports.find((s) => s.name === name)!;
    const condition = (
      skill: SkillDefinition,
      support: SupportDefinition,
      options: Parameters<typeof exploreCompatibleSupports>[3] = {},
    ) => exploreCompatibleSupports(skill, "payoff", [support], options)
      .groups[0]!.variants[0]!.effectCondition;
    const third = byName("Rage III");
    const forged = byName("Rageforged II");
    for (const target of [shred, lunar]) {
      expect(condition(target, byName("Rage I"))).toEqual({ kind: "rageGain", target, value: 3 });
      expect(condition(target, byName("Rage II"))).toEqual({ kind: "rageGain", target, value: 5 });
      expect(condition(target, third)).toEqual({ kind: "rageGain", target, value: 5, attackSpeed: 10 });
      expect(condition(target, byName("Rageforged I"))).toEqual({
        kind: "rageSpend", target, value: 35, cost: 10,
      });
      expect(condition(target, forged)).toEqual({
        kind: "rageSpend", target, value: 35, cost: 10, skipChance: 30,
      });
    }
    expect(condition(shred, byName("Bloodthirst"))).toBeUndefined();
    expect(condition({ ...shred, stats: ["cannot_gain_rage"] }, third)).toBeUndefined();
    expect(condition({ ...shred, stats: ["attack_speed_cannot_be_modified"] }, third))
      .not.toHaveProperty("attackSpeed");
    expect(condition(shred, { ...third, effects: third.effects.slice(0, 1) }))
      .toEqual({ kind: "rageGain", target: shred, value: 5 });
    expect(condition(shred, { ...third, constantStats: [] })).toBeUndefined();
    expect(condition(shred, { ...forged, drawbacks: [] })).toBeUndefined();
    expect(condition(shred, { ...forged, effects: [...forged.effects, ...forged.effects] })).toBeUndefined();
    const changed = (chance: number) => ({
      ...forged, constantStats: forged.constantStats.map((stat) =>
        stat.id === "rage_skip_consume_chance_%" ? { ...stat, value: chance } : stat),
    });
    expect(condition(shred, changed(45))).toMatchObject({ skipChance: 45 });
    expect(condition(shred, changed(101))).not.toHaveProperty("skipChance");
    const meta = { socketedActiveSkills: [lunar] };
    expect(condition(shred, forged, meta)).toBeUndefined();
    expect(condition(shred, forged, { ...meta, targetFilter: "socketed" })?.target).toBe(lunar);
  });

  it("distinguishes existing Bleeding from self-triggered Exposure (#163)", () => {
    const shred = requireSkill((s) => s.id === "WolfShred");
    const lunar = requireSkill((s) => s.id === "LunarAssault");
    const byName = (name: string) => SUPPORTS_DATA.supports.find((s) => s.name === name)!;
    const condition = (skill: SkillDefinition, support: SupportDefinition) =>
      exploreCompatibleSupports(skill, "payoff", [support]).groups[0]!.variants[0]!.effectCondition;
    const blood = byName("Bloodlust");
    const cold = byName("Cold Exposure");
    for (const skill of [shred, lunar]) {
      expect(condition(skill, blood)).toMatchObject({
        kind: "bleedingTarget", value: 30, target: { id: skill.id },
      });
      expect(condition(skill, byName("Fire Exposure"))).toMatchObject({ kind: "fireExposure", value: 8 });
      expect(condition(skill, byName("Lightning Exposure"))).toMatchObject({ kind: "lightningExposure", value: 8 });
    }
    expect(condition(shred, cold)).toMatchObject({ kind: "coldBlocked", value: 8 });
    expect(condition(lunar, cold)).toMatchObject({ kind: "coldExposure", value: 8 });
    const blocked = { ...lunar, stats: ["never_ignite", "never_shock"] };
    expect(condition(blocked, byName("Fire Exposure"))?.kind).toBe("fireBlocked");
    expect(condition(blocked, byName("Lightning Exposure"))?.kind).toBe("lightningBlocked");
    expect(condition(blocked, cold)?.kind).toBe("coldExposure");
    expect(condition(lunar, { ...blood, addsConsumes: ["Bleed"] })).toBeUndefined();
    const potent = byName("Potent Exposure");
    expect(condition(lunar, { ...cold, effects: potent.effects })).toBeUndefined();
    expect(condition(lunar, { ...cold, effects: [...potent.effects, { ...cold.effects[0]!, value: 4500 }] }))
      .toMatchObject({ kind: "coldExposure", value: 4.5 });
    expect(condition(lunar, { ...cold, effects: [...cold.effects, ...cold.effects] })).toBeUndefined();
    expect(condition(lunar, { ...blood, stats: [], drawbacks: [] })).toBeUndefined();
    expect(condition(shred, potent)).toBeUndefined();
    expect(condition(shred, { ...blood, effects: [] })).toBeUndefined();
    expect(condition(lunar, { ...blood, effects: [{ ...blood.effects[0]!, value: 0 }] })).toBeUndefined();
  });

  it("binds Freeze prerequisites to one target and the exact effect (#158)", () => {
    const shred = requireSkill((s) => s.id === "WolfShred");
    const lunar = requireSkill((s) => s.id === "LunarAssault");
    const ice = SUPPORTS_DATA.supports.find((s) => s.name === "Ice Bite I")!;
    const bite = SUPPORTS_DATA.supports.find((s) => s.name === "Biting Frost I")!;
    const variant = (
      skill: SkillDefinition,
      support: SupportDefinition,
      options: Parameters<typeof exploreCompatibleSupports>[3] = {},
    ) => exploreCompatibleSupports(skill, "payoff", [support], options)
      .groups[0]!.variants[0]!;

    expect(variant(shred, ice).effectCondition).toMatchObject({
      kind: "selfBlocked", value: 25, target: { id: shred.id },
    });
    expect(variant(lunar, ice).effectCondition?.kind).toBe("selfRequired");
    for (const skill of [shred, lunar]) {
      expect(variant(skill, bite).effectCondition).toMatchObject({
        kind: "consumeFrozen", value: 40, target: { id: skill.id },
      });
    }
    expect(variant(shred, { ...ice, effects: [] }).effectCondition).toBeUndefined();
    expect(variant(shred, { ...ice, description: "" }).effectCondition).toBeUndefined();
    expect(variant(lunar, { ...bite, effects: ice.effects }).effectCondition).toBeUndefined();

    const meta = { socketedActiveSkills: [lunar] };
    expect(variant(shred, ice, meta).effectCondition).toBeUndefined();
    expect(variant(shred, ice, { ...meta, targetFilter: "main" })
      .effectCondition?.kind).toBe("selfBlocked");
    expect(variant(shred, ice, { ...meta, targetFilter: "socketed" })
      .effectCondition?.kind).toBe("selfRequired");
  });

  it("separates self-triggering (Ice Bite on Shred never_freeze) from external target states (Biting Frost) and bare profile goals (#148)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");
    const lunarAssault = requireSkill((skill) => skill.id === "LunarAssault");

    // 1. Shred + Lunar Assault in build (and even with Cold + Freeze profile goals):
    //    Ice Bite requires the supported skill itself to freeze -> provenConflict on Shred,
    //    stays OUT of Recommended, yet remains compatible and discoverable in search & categories.
    const shredWithLunarPlan = createEmptyBuildPlan({
      id: "shred-plus-lunar",
      name: "Wolf Combo",
      className: "Druid",
      focusTags: ["Cold", "Freeze"],
      skillSlots: [
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          variants: [],
        },
        {
          id: "slot-lunar",
          role: "setup",
          skillId: lunarAssault.id,
          variants: [],
        },
      ],
    });
    const comboWithLunar = analyzeMacroCombos(shredWithLunarPlan, {
      skills: SKILLS_DATA.skills,
      supports: SUPPORTS_DATA.supports,
    });
    expect(comboWithLunar.producedMechanics).toContain("Freeze");

    const shredWithLunarResult = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        missingMechanics: comboWithLunar.missingMechanics,
        focusTags: shredWithLunarPlan.focusTags,
        buildProducedMechanics: comboWithLunar.producedMechanics,
        buildContext: { plan: shredWithLunarPlan, currentSlotId: "slot-shred" },
      },
    );

    const iceBiteOnShred = shredWithLunarResult.groups.find(
      (group) => group.gemFamily === "Ice Bite",
    );
    expect(iceBiteOnShred).toBeDefined();
    expect(iceBiteOnShred!.categories).not.toContain("recommended");
    expect(iceBiteOnShred!.categories).toContain("damage");
    expect(iceBiteOnShred!.primaryRankingReason).toMatchObject({
      kind: "provenConflict",
      code: "targetBlocksSelfTriggerMechanic",
      mechanic: "Freeze",
      conditionScope: "selfTrigger",
      target: { skillId: "WolfShred", targetKind: "main" },
    });

    // Discoverable via search even when excluded from Recommended
    const iceBiteSearch = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        searchQuery: "Ice Bite",
        focusTags: shredWithLunarPlan.focusTags,
        buildProducedMechanics: comboWithLunar.producedMechanics,
        buildContext: { plan: shredWithLunarPlan, currentSlotId: "slot-shred" },
      },
    );
    expect(iceBiteSearch.groups[0]?.gemFamily).toBe("Ice Bite");
    expect(iceBiteSearch.groups[0]?.categories).not.toContain("recommended");

    // 2. External Freeze source (Lunar Assault) vs bare Freeze profile goal vs no source for Biting Frost
    const nonFreezingMelee = requireSkill(
      (skill) =>
        skill.skillTypes.includes("Attack") &&
        skill.skillTypes.includes("Melee") &&
        !skill.produces.includes("Freeze") &&
        !skill.consumes.includes("Freeze") &&
        !skill.skillTypes.includes("SkillConsumesFreeze"),
    );

    const bitingNoSource = exploreCompatibleSupports(
      nonFreezingMelee,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", includeUntiered: true },
    ).groups.find((group) => group.gemFamily === "Biting Frost");

    const bitingProfileOnly = exploreCompatibleSupports(
      nonFreezingMelee,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        focusTags: ["Freeze"],
      },
    ).groups.find((group) => group.gemFamily === "Biting Frost");

    const bitingExternalProducer = exploreCompatibleSupports(
      nonFreezingMelee,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        focusTags: ["Freeze"],
        buildProducedMechanics: ["Freeze"],
      },
    ).groups.find((group) => group.gemFamily === "Biting Frost");

    expect(bitingNoSource).toBeDefined();
    expect(bitingProfileOnly).toBeDefined();
    expect(bitingExternalProducer).toBeDefined();
    expect(bitingExternalProducer!.recommendationScore).toBeGreaterThan(
      bitingProfileOnly!.recommendationScore,
    );
    expect(bitingProfileOnly!.recommendationScore).toBeGreaterThan(
      bitingNoSource!.recommendationScore,
    );
    expect(bitingExternalProducer!.primaryRankingReason).toMatchObject({
      kind: "provenSynergy",
      code: "provenTargetStateMechanic",
      mechanic: "Freeze",
      conditionScope: "targetState",
    });
    expect(bitingProfileOnly!.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "targetStateProfileGoalOnly",
      mechanic: "Freeze",
      conditionScope: "profileGoal",
    });
    expect(bitingNoSource!.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "unmetTargetStateMechanic",
      mechanic: "Freeze",
      conditionScope: "targetState",
    });

    // External Freeze also helps Biting Frost on Shred (which itself cannot freeze)
    const bitingFrostShredWithLunar = shredWithLunarResult.groups.find(
      (group) => group.gemFamily === "Biting Frost",
    );
    const bitingFrostShredAlone = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", includeUntiered: true },
    ).groups.find((group) => group.gemFamily === "Biting Frost");
    expect(bitingFrostShredWithLunar!.recommendationScore).toBeGreaterThan(
      bitingFrostShredAlone!.recommendationScore,
    );
    expect(bitingFrostShredWithLunar!.primaryRankingReason).toMatchObject({
      kind: "provenSynergy",
      code: "provenTargetStateMechanic",
      mechanic: "Freeze",
    });
  });

  it("isolates per-variant scores and reasons, excludes filtered-out stages, and enforces Arc, Ranged, and Meta counterexamples (#148)", () => {
    const shred = requireSkill((skill) => skill.id === "WolfShred");
    const arc = requireSkill((skill) => skill.id === "Arc");
    const lightningArrow = requireSkill(
      (skill) => skill.id === "LightningArrow",
    );
    const pounce = requireSkill((skill) => skill.id === "WolfPounce");
    const freezingMark = requireSkill((skill) => skill.id === "FreezingMark");

    // 1. Stage isolation: Rage I must NEVER inherit speed score or speed reason from Rage III
    const shredAllTiers = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", includeUntiered: true },
    );
    const rageAll = shredAllTiers.groups.find(
      (group) => group.gemFamily === "Rage",
    )!;
    const rageI = rageAll.variants.find(
      (variant) => variant.support.id === "RageSupport",
    )!;
    const rageIII = rageAll.variants.find(
      (variant) => variant.support.id === "RageSupportThree",
    )!;
    expect(rageAll.rankingSupportId).toBe("RageSupportThree");
    expect(
      rageI.rankingReasons.some(
        (reason) =>
          reason.code === "conditionalSpeedWhileNotAtMaxRage" ||
          reason.code === "directAttackSpeedForAttack",
      ),
    ).toBe(false);
    expect(rageI.primaryRankingReason?.code).toBe("rageGenerationOnMeleeHit");
    expect(rageIII.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "conditionalSpeedWhileNotAtMaxRage",
      mechanic: "Rage",
    });

    // Under Tier 1-3 (Rage III filtered out), Rage III contributes neither score nor reason
    const shredT13 = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", tiers: [1, 2, 3], includeUntiered: true },
    );
    const rageT13 = shredT13.groups.find(
      (group) => group.gemFamily === "Rage",
    )!;
    expect(rageT13.rankingSupportId).toBe("RageSupport");
    expect(rageT13.recommendationScore).toBe(rageI.recommendationScore);
    expect(rageT13.recommendationScore).toBeLessThan(
      rageAll.recommendationScore,
    );
    expect(
      rageT13.rankingReasons.some(
        (reason) => reason.code === "conditionalSpeedWhileNotAtMaxRage",
      ),
    ).toBe(false);

    // Even across all tiers, narrowing via search "Rage I" uses Rage I's rank & reasons only
    const shredSearchRageI = exploreCompatibleSupports(
      shred,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", includeUntiered: true, searchQuery: "Rage I" },
    );
    const rageSearchI = shredSearchRageI.groups.find(
      (group) => group.gemFamily === "Rage",
    )!;
    expect(rageSearchI.rankingSupportId).toBe("RageSupport");
    expect(rageSearchI.recommendationScore).toBe(rageI.recommendationScore);

    // 2. Counterexample: Arc (pure Spell) gets NO attack-speed bonus, gets cast-speed bonus
    const arcResult = exploreCompatibleSupports(
      arc,
      "clear",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", includeUntiered: true },
    );
    const rapidCasting = arcResult.groups.find(
      (group) => group.gemFamily === "Rapid Casting",
    );
    expect(rapidCasting).toBeDefined();
    expect(rapidCasting!.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "directCastSpeedForSpell",
      target: { skillId: "Arc", targetKind: "main" },
    });

    // Synthetic attack-speed support forced compatible with Arc must NOT receive attack-speed bonus
    const rapidAttacksI = SUPPORTS_DATA.supports.find(
      (support) => support.id === "RapidAttacksSupport",
    )!;
    const syntheticSpellCompatAttackSpeed: SupportDefinition = {
      ...rapidAttacksI,
      id: "SyntheticAttackSpeedForSpellTest",
      requireSkillTypes: ["Spell"],
      excludeSkillTypes: [],
    };
    const syntheticNoSpeed: SupportDefinition = {
      ...syntheticSpellCompatAttackSpeed,
      id: "SyntheticNoSpeedForSpellTest",
      gemFamily: "Synthetic No Speed",
      constantStats: [],
      effects: [],
    };
    const arcSynthResult = exploreCompatibleSupports(
      arc,
      "payoff",
      [syntheticSpellCompatAttackSpeed, syntheticNoSpeed],
    );
    const arcAttackSpeedGroup = arcSynthResult.groups.find(
      (group) => group.gemFamily === "Rapid Attacks",
    )!;
    const arcNoSpeedGroup = arcSynthResult.groups.find(
      (group) => group.gemFamily === "Synthetic No Speed",
    )!;
    expect(arcAttackSpeedGroup.recommendationScore).toBe(
      arcNoSpeedGroup.recommendationScore,
    );
    expect(
      arcAttackSpeedGroup.rankingReasons.some(
        (reason) => reason.code === "directAttackSpeedForAttack",
      ),
    ).toBe(false);

    // 3. Counterexample: Primary Ranged Attack (Lightning Arrow) gets NO blanket close-range bonus;
    //    Longshot clearly beats Close Combat.
    const laResult = exploreCompatibleSupports(
      lightningArrow,
      "clear",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", includeUntiered: true },
    );
    const laLongshot = laResult.groups.find(
      (group) => group.gemFamily === "Longshot",
    )!;
    const laCloseCombat = laResult.groups.find(
      (group) => group.gemFamily === "Close Combat",
    )!;
    expect(laLongshot.recommendationScore).toBeGreaterThan(
      laCloseCombat.recommendationScore,
    );
    expect(laLongshot.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "farRangeDamageForRanged",
      target: { skillId: "LightningArrow", targetKind: "main" },
    });
    expect(laCloseCombat.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "closeRangeOnRangedTarget",
      target: { skillId: "LightningArrow", targetKind: "main" },
    });
    expect(
      laCloseCombat.rankingReasons.some(
        (reason) => reason.code === "closeRangeDamageForMelee",
      ),
    ).toBe(false);

    // 4. Counterexample: Meta-Slot (Pounce + Freezing Mark) must never bleed properties
    //    between main skill and unrelated socketed skill.
    const pounceAlone = exploreCompatibleSupports(
      pounce,
      "setup",
      SUPPORTS_DATA.supports,
      { lineage: "exclude", includeUntiered: true },
    );
    const pounceWithMark = exploreCompatibleSupports(
      pounce,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        socketedActiveSkills: [freezingMark],
      },
    );

    // Main-only melee supports (Rapid Attacks, Close Combat) keep the exact same score
    // and target WolfPounce (never inheriting Freezing Mark's Cold/Mark properties).
    for (const familyName of ["Rapid Attacks", "Close Combat"]) {
      const aloneGroup = pounceAlone.groups.find(
        (group) => group.gemFamily === familyName,
      )!;
      const metaGroup = pounceWithMark.groups.find(
        (group) => group.gemFamily === familyName,
      )!;
      expect(metaGroup.supportTargets.scope).toBe("mainOnly");
      expect(metaGroup.recommendationScore).toBe(aloneGroup.recommendationScore);
      expect(metaGroup.primaryRankingReason?.target).toEqual({
        skillId: "WolfPounce",
        skillName: pounce.localizedName,
        targetKind: "main",
      });
    }

    // Socketed-only support (Charged Mark) targets FreezingMark strictly and never inherits
    // Pounce's melee/attack properties.
    const chargedMark = pounceWithMark.groups.find(
      (group) => group.gemFamily === "Charged Mark",
    )!;
    expect(chargedMark).toBeDefined();
    expect(chargedMark.supportTargets.scope).toBe("socketedOnly");
    expect(chargedMark.primaryRankingReason?.target).toEqual({
      skillId: "FreezingMark",
      skillName: freezingMark.localizedName,
      targetKind: "socketed",
    });

    // Main-only Cold support (e.g. Cold Attunement if it supports only Pounce via Hit)
    // must NOT gain primary Cold affinity from socketed Freezing Mark!
    const coldAttunementAlone = pounceAlone.groups.find(
      (group) => group.gemFamily === "Cold Attunement",
    )!;
    const coldAttunementMeta = pounceWithMark.groups.find(
      (group) => group.gemFamily === "Cold Attunement",
    )!;
    expect(coldAttunementMeta.supportTargets.scope).toBe("mainOnly");
    expect(coldAttunementMeta.recommendationScore).toBe(
      coldAttunementAlone.recommendationScore,
    );
  });

  it("explains Eternal Mark across all five Mark skills and inside Pounce + Freezing Mark (#173)", () => {
    const expectedBySkillId: ReadonlyArray<
      readonly [string, string, number]
    > = [
      ["FreezingMark", "freezingMark", 8],
      ["VoltaicMark", "voltaicMark", 8],
      ["SnipersMark", "snipersMark", 8],
      ["AssassinsMark", "assassinsMark", 4],
      ["BloodhoundsMark", "bloodhoundsMark", 8],
    ];

    for (const [skillId, expectedMarkKind, expectedDuration] of expectedBySkillId) {
      const markSkill = SKILLS_DATA.skills.find((s) => s.id === skillId)!;
      expect(markSkill, skillId).toBeDefined();
      const result = exploreCompatibleSupports(
        markSkill,
        "setup",
        SUPPORTS_DATA.supports,
        { lineage: "exclude", includeUntiered: true, locale: "de" },
      );
      const eternalMark = result.groups.find(
        (group) => group.gemFamily === "Eternal Mark",
      );
      expect(eternalMark, skillId).toBeDefined();
      expect(eternalMark?.variants[0]?.effectCondition).toEqual({
        kind: "eternalMark",
        target: markSkill,
        value: 1,
        markKind: expectedMarkKind,
        durationSeconds: expectedDuration,
      });
    }

    // Meta-skill slot (WolfPounce + FreezingMark) attributes Eternal Mark strictly to FreezingMark
    const pounce = SKILLS_DATA.skills.find((s) => s.id === "WolfPounce")!;
    const freezingMark = SKILLS_DATA.skills.find(
      (s) => s.id === "FreezingMark",
    )!;
    const metaResult = exploreCompatibleSupports(
      pounce,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        includeUntiered: true,
        socketedActiveSkills: [freezingMark],
        locale: "de",
        searchQuery: "ersten Aktivierung nicht verbraucht",
      },
    );
    const metaEternalMark = metaResult.groups.find(
      (group) => group.gemFamily === "Eternal Mark",
    );
    expect(metaEternalMark).toBeDefined();
    expect(metaEternalMark?.supportTargets.scope).toBe("socketedOnly");
    expect(metaEternalMark?.variants[0]?.effectCondition).toEqual({
      kind: "eternalMark",
      target: freezingMark,
      value: 1,
      markKind: "freezingMark",
      durationSeconds: 8,
    });
  });
});

/** A skill that can neither build up nor cause a Heavy Stun. */
function withoutPrimedStun(skill: SkillDefinition): SkillDefinition {
  return { ...skill, stats: skill.stats.filter((stat) => stat !== "crushing_blow") };
}

describe("target-specific combo gap ranking (#175)", () => {
  const skill = (id: string) => requireSkill((s) => s.id === id);
  const howl = skill("WolfArcticHowl");
  const stages = ["ArmourBreakSupport", "ArmourBreakSupportTwo", "ArmourBreakSupportThree"];
  const impacts = ["HeavyStunEnduranceSupportOne", "HeavyStunEnduranceSupportTwo"];
  function rank(target: SkillDefinition, options: SupportExplorerQueryOptions = {}) {
    const { groups } = exploreCompatibleSupports(target, "setup", SUPPORTS_DATA.supports, {
      lineage: "exclude",
      missingMechanics: ["EnduranceCharge"],
      ...options,
    });
    function variant(id: string) {
      const match = groups.flatMap((g) => g.variants).find((v) => v.support.id === id);
      if (!match) throw new Error("Missing compatible variant " + id);
      return match;
    }
    function gaps(id: string) {
      return variant(id).rankingReasons
        .filter((r) => r.code === "fillsMissingComboMechanic")
        .map((r) => r.mechanic);
    }
    return { groups, variant, gaps };
  }

  it("requires a fresh freeze on a primed target, even with a source or gap (#176)", () => {
    const exposure = "ColdExposureSupport";
    const baseline = rank(howl).variant(exposure);
    for (const buildProducedMechanics of [[], ["Freeze"]] as const) {
      const result = rank(howl, {
        buildProducedMechanics, focusTags: ["Freeze"], missingMechanics: ["Exposure"],
      });
      const cold = result.variant(exposure);
      expect(cold.primaryRankingReason).toMatchObject({
        kind: "conditionalSynergy", code: "freezePrimedWithoutBuildup", conditionScope: "selfTrigger",
      });
      expect(cold.effectCondition).toMatchObject({ kind: "primedColdExposure", value: 8 });
      expect(result.gaps(exposure)).toEqual([]);
      expect(result.variant("FreezeSupport").primaryRankingReason?.code).toBe("noFreezeBuildup");
    }
    expect(rank(howl, { missingMechanics: ["Exposure"] }).variant(exposure).recommendationScore)
      .toBe(baseline.recommendationScore);
    const lunar = skill("LunarAssault");
    const options = { socketedActiveSkills: [lunar], targetFilter: "socketed" } as const;
    const socketed = rank(howl, options).variant(exposure);
    expect(socketed.primaryRankingReason?.code).toBe("freezeBuildupOnly");
    expect(socketed.effectCondition).toMatchObject({ kind: "coldExposure", target: { id: lunar.id } });
    expect(rank(howl, { ...options, targetFilter: "all" }).variant(exposure).effectCondition).toBeUndefined();
    expect(rank(skill("WolfShred"), { buildProducedMechanics: ["Freeze"] })
      .variant(exposure).effectCondition?.kind).toBe("coldBlocked");
  });

  it("keeps frozen-target consumers separate and respects each stage's prohibition (#176)", () => {
    for (const id of ["BitingFrostSupport", "BitingFrostSupportTwo"]) {
      const consumer = rank(howl).variant(id);
      expect(consumer.primaryRankingReason?.code).toBe("requiresFrozenTarget");
      expect(consumer.effectCondition?.kind).toBe("consumeFrozen");
      const cold = rank(howl, { socketedSupportIds: [id] }).variant("ColdExposureSupport");
      expect(cold.primaryRankingReason?.kind).toBe("provenConflict");
      expect(cold.effectCondition?.kind).toBe("coldBlocked");
      expect(cold.compatibilityWithOtherSocketed.compatible).toBe(true);
    }
  });

  it("does not infer a cull or zero buildup from a Freeze tag (#176)", () => {
    const unknown = rank({ ...howl, stats: [], constantStats: [] }).variant("ColdExposureSupport");
    expect(unknown.primaryRankingReason?.code).toBe("unprovenSelfTriggerMechanic");
    expect(unknown.effectCondition?.kind).toBe("coldExposure");
    const partial = rank({ ...howl, stats: ["has_freeze_cull"], constantStats: [] })
      .variant("ColdExposureSupport");
    expect(partial.primaryRankingReason?.code).toBe("freezePrimedTarget");
    expect(partial.effectCondition?.kind).toBe("coldExposure");
    const cold = SUPPORTS_DATA.supports.find((s) => s.id === "ColdExposureSupport")!;
    const incomplete = exploreCompatibleSupports(howl, "setup", [{
      ...cold, description: "", constantStats: [], effects: [],
    }], { missingMechanics: ["Exposure"], buildProducedMechanics: ["Freeze"] }).groups[0]!;
    expect(incomplete.primaryRankingReason?.kind).toBe("openCondition");
    expect(incomplete.fillsMissingMechanics).toEqual([]);
    expect(incomplete.variants[0]?.effectCondition).toBeUndefined();
  });

  it("keeps Cold Exposure ahead of both open sources with and without the charge gap", () => {
    const baseline = rank(howl, { missingMechanics: [] });
    const missing = rank(howl);
    for (const result of [baseline, missing]) {
      const cold = result.groups.findIndex((g) => g.gemFamily === "Cold Exposure");
      expect(cold).toBeGreaterThanOrEqual(0);
      for (const family of ["Enduring Impact", "Break Endurance"]) {
        const index = result.groups.findIndex((g) => g.gemFamily === family);
        expect(index).toBeGreaterThan(cold);
        const group = result.groups[index]!;
        expect(group.fillsMissingMechanics).toEqual([]);
        expect(group.primaryRankingReason?.code).toBe("unprovenSelfTriggerMechanic");
        expect(group.rankingReasons).toEqual(result.variant(group.rankingSupportId).rankingReasons);
      }
    }
    for (const id of [...stages, ...impacts]) {
      expect(missing.variant(id).recommendationScore).toBe(baseline.variant(id).recommendationScore);
      expect(missing.gaps(id)).toEqual([]);
    }
  });

  it("does not turn a profile goal, another producer or a socketed partial break into proof", () => {
    const result = rank(howl, {
      focusTags: ["Stun", "ArmourBreak", "Physical"],
      buildProducedMechanics: ["Stun", "ArmourBreak"],
      socketedSupportIds: ["ArmourBreakSupportTwo"],
      missingMechanics: ["ArmourBreak", "EnduranceCharge"],
    });
    for (const id of [...impacts, ...stages]) expect(result.gaps(id)).toEqual([]);
  });

  it("credits only the physical break contribution of stages II and III, including partial conversion", () => {
    const options = { missingMechanics: ["ArmourBreak", "EnduranceCharge"] } as const;
    const partial = rank(skill("LunarAssault"), options);
    const converted = rank(skill("LightningRod"), options);
    expect(partial.gaps(stages[0]!)).toEqual([]);
    for (const id of stages.slice(1)) {
      expect(partial.gaps(id)).toEqual(["ArmourBreak"]);
      expect(partial.variant(id).rankingReasons).toContainEqual(
        expect.objectContaining({ code: "unprovenSelfTriggerMechanic", mechanic: "ArmourBreak" }),
      );
      expect(converted.gaps(id)).toEqual([]);
    }
  });

  it("uses only the selected target's own break and respects socketed blockers", () => {
    const breaker = skill("ArmourBreaker");
    const meta = { socketedActiveSkills: [breaker] };
    const main = rank(howl, { ...meta, targetFilter: "main" });
    const nested = rank(howl, { ...meta, targetFilter: "socketed" });
    const blocked = rank(breaker, { socketedSupportIds: ["ExploitWeaknessSupport"] });
    for (const id of stages) {
      expect(main.gaps(id)).toEqual([]);
      expect(nested.gaps(id)).toEqual(["EnduranceCharge"]);
      expect(blocked.gaps(id)).toEqual([]);
      expect(blocked.variant(id).rankingReasons).toContainEqual(
        expect.objectContaining({ code: "targetBlocksSelfTriggerMechanic", mechanic: "ArmourBreak" }),
      );
    }
  });

  it("distinguishes heavy stun from buildup and explicit cannot-heavy-stun", () => {
    const source = skill("GladiatorsProwess");
    const proven = rank(source);
    const baseline = rank(source, { missingMechanics: [] });
    const buildup = rank(skill("Engage"));
    // Wing Blast builds up no stun, but Heavy Stuns enemies that are Primed for it (#277).
    const primedOnly = rank(skill("WingBlast"));
    const blocked = rank(withoutPrimedStun(skill("WingBlast")));
    for (const id of impacts) {
      expect(proven.gaps(id)).toEqual(["EnduranceCharge"]);
      expect(proven.variant(id).recommendationScore).toBeGreaterThan(
        baseline.variant(id).recommendationScore,
      );
      expect(buildup.gaps(id)).toEqual([]);
      expect(primedOnly.gaps(id)).toEqual(["EnduranceCharge"]);
      expect(blocked.gaps(id)).toEqual([]);
      expect(blocked.variant(id).rankingReasons).toContainEqual(
        expect.objectContaining({ code: "targetBlocksSelfTriggerMechanic", mechanic: "Stun" }),
      );
    }
  });
});

describe("open condition explanations and grounded prerequisites (#177)", () => {
  const skillById = new Map(SKILLS_DATA.skills.map((entry) => [entry.id, entry]));
  const skill = (id: string) => {
    const found = skillById.get(id);
    if (!found) throw new Error("Missing skill " + id);
    return found;
  };
  const howl = skill("WolfArcticHowl");
  const lunar = skill("LunarAssault");
  const shred = skill("WolfShred");

  function explore(target: SkillDefinition, options: SupportExplorerQueryOptions = {}) {
    const result = exploreCompatibleSupports(target, "setup", SUPPORTS_DATA.supports, {
      lineage: "exclude",
      missingMechanics: ["EnduranceCharge"],
      ...options,
    });
    const variant = (id: string) => {
      const found = result.groups.flatMap((g) => g.variants).find((v) => v.support.id === id);
      if (!found) throw new Error("Missing compatible variant " + id);
      return found;
    };
    return { result, variant };
  }

  it("explains Heavy Stun vs knockback and explicit states on Enduring Impact I/II", () => {
    for (const [id, value] of [
      ["HeavyStunEnduranceSupportOne", 10],
      ["HeavyStunEnduranceSupportTwo", 15],
    ] as const) {
      const onHowl = explore(howl).variant(id);
      expect(onHowl.primaryRankingReason).toMatchObject({
        kind: "openCondition",
        code: "unprovenSelfTriggerMechanic",
        mechanic: "Stun",
      });
      expect(onHowl.effectCondition).toMatchObject({
        kind: "heavyStunEnduranceCharge",
        value,
        hasKnockback: true,
        state: "uncertain",
      });

      const onLunar = explore(lunar).variant(id);
      expect(onLunar.effectCondition).toMatchObject({
        kind: "heavyStunEnduranceCharge",
        value,
        hasKnockback: false,
        state: "uncertain",
      });

      const onProven = explore(skill("GladiatorsProwess")).variant(id);
      expect(onProven.effectCondition).toMatchObject({
        kind: "heavyStunEnduranceCharge",
        state: "proven",
      });

      const onPrimedOnly = explore(skill("WingBlast")).variant(id);
      expect(onPrimedOnly.effectCondition).toMatchObject({ state: "proven" });

      const onBlocked = explore(withoutPrimedStun(skill("WingBlast"))).variant(id);
      expect(onBlocked.primaryRankingReason?.kind).toBe("provenConflict");
      expect(onBlocked.effectCondition).toMatchObject({
        kind: "heavyStunEnduranceCharge",
        state: "blocked",
      });
    }
  });

  it("names the skill whose Heavy Stun triggers the damage buff of Overpowering Fury", () => {
    const fury = "OverpoweringFurySupport";
    const blessing = skill("WolfLunarBlessing");
    const onLunar = explore(blessing).variant(fury);
    // The blessing does not hit, only its Moonbeams can stun.
    const condition = onLunar.effectCondition;
    expect(condition).toMatchObject({
      kind: "heavyStunDamageBuff",
      target: { id: blessing.id },
      value: 25,
      bonus: "gainAsPhysical",
      durationSeconds: 5,
      state: "uncertain",
    });
    expect(
      condition?.kind === "heavyStunDamageBuff" &&
        condition.triggeredBy.map(({ localizedName }) => localizedName.en),
    ).toEqual(["Moonbeam"]);
    expect(onLunar.gain).toMatchObject({
      gainClass: "unquantified",
      primary: { reason: "unprovenTrigger" },
    });
    // The condition says it, so the card does not repeat it as a reason.
    expect(onLunar.cardDisplay?.rankingReason).toBeUndefined();
    expect(onLunar.cardDisplay?.effectsMode).toBe("structured");

    expect(explore(skill("GladiatorsProwess")).variant(fury).effectCondition).toMatchObject({
      triggeredBy: [{ id: "GladiatorsProwess" }],
      state: "proven",
    });
    // No hit, no stun.
    expect(explore(skill("FerociousRoar")).variant(fury).effectCondition).toMatchObject({
      triggeredBy: [],
      state: "blocked",
    });
  });

  it("names the skill that has to kill for the explosions of Frozen Spite (#328)", () => {
    const variant = explore(skill("WolfLunarBlessing")).variant("FrozenSpiteSupport");
    const condition = variant.effectCondition;
    expect(condition).toMatchObject({
      kind: "killExplosion",
      value: 10,
      explosion: { state: "Freeze", damage: { type: "cold", explosions: 3, delaySeconds: 1.5 } },
    });
    expect(
      condition?.kind === "killExplosion" &&
        condition.triggeredBy.map(({ localizedName }) => localizedName.en),
    ).toEqual(["Moonbeam"]);
    // It clears groups, but makes no hit of the skill stronger.
    expect(variant.gain).toMatchObject({
      gainClass: "unquantified",
      primary: { area: "area", reason: "killExplosion" },
    });
    expect(variant.rankingReasons.map(({ code }) => code)).not.toContain(
      "directPrimaryDamageMatch",
    );
  });

  it("names the skills whose hits cause the ailment (#377)", () => {
    const sources = (skillId: string, supportId: string, mechanic: string) =>
      explore(skill(skillId), { lineage: "include" })
        .variant(supportId)
        .rankingReasons.find((reason) => reason.mechanic === mechanic)
        ?.preparationSources?.map((source) => source.skillId);
    // Arc's own Lightning damage Shocks, both for "when you Shock" and for "against Shocked enemies".
    expect(sources("Arc", "LightningExposureSupport", "Shock")).toEqual(["Arc"]);
    expect(sources("Arc", "ShockingRiftSupport", "Shock")).toEqual(["Arc"]);
    expect(sources("Fireball", "LightningExposureSupport", "Shock")).toBeUndefined();
    expect(sources("Fireball", "ShockingRiftSupport", "Shock")).toBeUndefined();
  });

  it("asks for a source of the state an enemy has to die in (#328)", () => {
    const codes = (skillId: string, supportId: string) =>
      explore(skill(skillId), { lineage: "include" })
        .variant(supportId)
        .rankingReasons.map(({ code }) => code);
    // Fire never freezes, but any cold hit can.
    expect(codes("Fireball", "FrozenSpiteSupport")).toContain("unmetTargetStateMechanic");
    expect(codes("IceStrike", "FrozenSpiteSupport")).not.toContain("unmetTargetStateMechanic");
    expect(codes("Fireball", "SupportBurstingPlague")).toContain("unprovenSelfTriggerMechanic");
    // Eonyr's Thunder lets lightning damage Electrocute, but the skill has to deal some.
    expect(codes("Fireball", "EonyrsThunderSupport")).toContain("unprovenSelfTriggerMechanic");
    expect(codes("LightningArrow", "EonyrsThunderSupport")).not.toContain(
      "unprovenSelfTriggerMechanic",
    );
  });

  it("reads 'Heavy Stunning a target' as a trigger of the skill itself", () => {
    const support = SUPPORTS_DATA.supports.find(({ name }) => name === "Practical Magic II")!;
    const variant = explore(skill("GladiatorsProwess")).variant(support.id);
    expect(variant.effectCondition).toMatchObject({
      kind: "heavyStunDamageBuff",
      value: 40,
      bonus: "moreSpellDamage",
      durationSeconds: 8,
      state: "proven",
    });
    // The bonus is for spells, so an attack gains nothing from it.
    expect(variant.gain).toMatchObject({ gainClass: "none", primary: { percent: 0 } });
  });

  it.each(["Boneshatter", "WingBlast"])(
    "%s can Heavy Stun Primed enemies although it builds up no stun (#277)",
    (id) => {
      const { variant } = explore(skill(id));
      const shockwave = SUPPORTS_DATA.supports.find(({ name }) => name === "Impact Shockwave")!;
      expect(variant(shockwave.id).rankingReasons).toContainEqual(
        expect.objectContaining({ code: "provenSelfTriggerMechanic", mechanic: "Stun" }),
      );
      expect(variant("OverpoweringFurySupport").effectCondition).toMatchObject({
        triggeredBy: [{ id }],
        state: "proven",
      });
      // More buildup still does nothing for it.
      const buildup = SUPPORTS_DATA.supports.find(({ name }) => name === "Stun I")!;
      expect(variant(buildup.id).rankingReasons.map(({ code }) => code)).not.toContain(
        "provenSelfTriggerMechanic",
      );
      // A socketed Brink prevents every Heavy Stun of the skill.
      const brink = SUPPORTS_DATA.supports.find(({ name }) => name === "Brink I")!;
      const withBrink = explore(skill(id), { socketedSupportIds: [brink.id] });
      expect(withBrink.variant("OverpoweringFurySupport").effectCondition).toMatchObject({
        state: "blocked",
      });
    },
  );

  it("separates Armour Break I from II/III physical-damage break and checks physical hit evidence", () => {
    const onHowl = explore(howl);
    expect(onHowl.variant("ArmourBreakSupport").effectCondition).toMatchObject({
      kind: "fullArmourBreakEnduranceCharge",
      breaksArmourFromPhysicalDamage: false,
      targetHasPhysicalHit: false,
      state: "uncertain",
    });
    for (const id of ["ArmourBreakSupportTwo", "ArmourBreakSupportThree"] as const) {
      const v = onHowl.variant(id);
      expect(v.primaryRankingReason).toMatchObject({
        kind: "openCondition",
        code: "unprovenSelfTriggerMechanic",
        mechanic: "ArmourBreak",
      });
      expect(v.effectCondition).toMatchObject({
        kind: "fullArmourBreakEnduranceCharge",
        breaksArmourFromPhysicalDamage: true,
        targetHasPhysicalHit: false,
        state: "uncertain",
      });
    }

    const onLunar = explore(lunar);
    expect(onLunar.variant("ArmourBreakSupport").effectCondition).toMatchObject({
      kind: "fullArmourBreakEnduranceCharge",
      breaksArmourFromPhysicalDamage: false,
      targetHasPhysicalHit: true,
      state: "uncertain",
    });
    expect(onLunar.variant("ArmourBreakSupportTwo").effectCondition).toMatchObject({
      kind: "fullArmourBreakEnduranceCharge",
      breaksArmourFromPhysicalDamage: true,
      targetHasPhysicalHit: true,
      state: "uncertain",
    });

    const breaker = skill("ArmourBreaker");
    expect(explore(breaker).variant("ArmourBreakSupport").effectCondition).toMatchObject({
      kind: "fullArmourBreakEnduranceCharge",
      state: "proven",
    });
    expect(
      explore(breaker, { socketedSupportIds: ["ExploitWeaknessSupport"] })
        .variant("ArmourBreakSupportTwo").effectCondition,
    ).toMatchObject({
      kind: "fullArmourBreakEnduranceCharge",
      state: "blocked",
    });
  });

  it.each([
    // Weapon damage without a damage type, or next to one the skill gains or inflicts.
    ["BearMaul", true],
    ["Boneshatter", true],
    ["Earthquake", true],
    ["DetonatingArrow", true],
    ["ViperStrike", true],
    // Only one of several parts converts all of it.
    ["MoltenCrash", true],
    ["Snipe", true],
    // The shot of the ammunition converts 60%, the strike of Lunar Assault 80%.
    ["GlacialBolt", true],
    ["LunarAssault", true],
    // Own base damage of the shield.
    ["ShieldThrowParryDash", true],
    // Own base damage without a physical part.
    ["AscendancyExplosiveConcoction", false],
    ["ConductiveRunes", false],
    ["HeraldOfIce", false],
    ["HeraldOfThunder", false],
    ["FlashGrenade", false],
    ["OilGrenade", false],
    // All of it is converted.
    ["RollingMagma", false],
    ["LightningRod", false],
    ["ElementalSundering", false],
    // The attack itself deals no damage.
    ["HollowForm", false],
    // No attack.
    ["WolfArcticHowl", false],
  ])("knows whether %s hits with physical damage (#379)", (id, expected) => {
    expect(buildTargetSkillProfile(skill(id), "main").hasPhysicalHit).toBe(expected);
  });

  it("recommends bonuses for distance only where the skill hits (#378)", () => {
    const family = (skillId: string, gemFamily: string) =>
      exploreCompatibleSupports(skill(skillId), "payoff", SUPPORTS_DATA.supports).groups.find(
        (group) => group.gemFamily === gemFamily,
      )!;
    for (const [skillId, gemFamily, code] of [
      // Its Ice Fragments fly far, but burst out of the enemy next to you.
      ["WolfShred", "Longshot", "farRangeOnMeleeTarget"],
      ["BearMaul", "Longshot", "farRangeOnMeleeTarget"],
      ["Boneshatter", "Longshot", "farRangeOnMeleeTarget"],
      ["WolfPounce", "Longshot", "farRangeOnMeleeTarget"],
      ["LightningArrow", "Close Combat", "closeRangeOnRangedTarget"],
      ["GlacialBolt", "Close Combat", "closeRangeOnRangedTarget"],
    ] as const) {
      const group = family(skillId, gemFamily);
      expect(group.categories, skillId).not.toContain("recommended");
      expect(group.categories, skillId).toContain("damage");
      for (const { gain, primaryRankingReason } of group.variants) {
        expect(gain.gainClass, skillId).toBe("none");
        expect(primaryRankingReason?.code, skillId).toBe(code);
      }
    }
    for (const [skillId, gemFamily] of [
      ["WolfShred", "Close Combat"],
      ["LightningArrow", "Longshot"],
      // Near and far.
      ["FallingThunder", "Longshot"],
      ["FallingThunder", "Close Combat"],
      ["Earthshatter", "Longshot"],
      ["Earthshatter", "Close Combat"],
      ["WhirlingBlades", "Close Combat"],
    ] as const) {
      const group = family(skillId, gemFamily);
      expect(group.categories, `${skillId} ${gemFamily}`).toContain("recommended");
      expect(group.variants.at(-1)!.gain.gainClass, `${skillId} ${gemFamily}`).toBe("high");
    }
  });

  it("knows the melee attacks that also hit distant enemies (#378)", () => {
    const names = SKILLS_DATA.skills.flatMap((entry) => {
      const { isPurePrimaryMelee, isPrimaryAttack, reach } = buildTargetSkillProfile(entry, "main");
      return isPurePrimaryMelee && isPrimaryAttack && reach === undefined ? [entry.name] : [];
    });
    expect(names.sort()).toEqual([
      "Anchor Drop", "Blade Plunge", "Bonespear Field", "Conduit of the Stormy Seas",
      "Cross Slash", "Earthrend", "Earthshatter", "Elemental Sundering",
      "Fangs of Agnar", "Forge Hammer", "Forge of the Molten One", "Fury of the Mountain",
      "Glacial Cascade", "Guillotine", "Hammer of the Gods", "Hollow Form",
      "Impaling Blade", "Molten Forge", "Shield Wall", "Spearfield",
      "Storm Wave", "Sunder", "Tempest of the Snowy Peaks", "Volcanic Fissure",
      "Wave of Frost", "Wind Blast", "Wind Serpent's Fury", "Wing Blast",
    ]);
  });

  it("lets Armour Break II and III fill a missing Armour Break on weapon attacks (#379)", () => {
    const fills = (skillId: string, supportId: string) =>
      explore(skill(skillId), { missingMechanics: ["ArmourBreak"] })
        .variant(supportId)
        .rankingReasons.some(({ code }) => code === "fillsMissingComboMechanic");
    for (const supportId of ["ArmourBreakSupportTwo", "ArmourBreakSupportThree"]) {
      expect(fills("BearMaul", supportId)).toBe(true);
      expect(fills("Boneshatter", supportId)).toBe(true);
      expect(fills("LightningRod", supportId)).toBe(false);
    }
    // The first stage adds no break of its own.
    expect(fills("BearMaul", "ArmourBreakSupport")).toBe(false);
  });

  it("only attaches grounded Freeze Buildup preparation sources to Cold Exposure on Arctic Howl", () => {
    const planWithLunar = createEmptyBuildPlan({
      id: "howl-lunar",
      name: "Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-howl",
          role: "setup",
          skillId: howl.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunar.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
      ],
    });

    const withLunar = explore(howl, {
      buildContext: { plan: planWithLunar, currentSlotId: "slot-howl", skillsById: skillById },
    }).variant("ColdExposureSupport");
    expect(withLunar.primaryRankingReason).toMatchObject({
      kind: "conditionalSynergy",
      code: "freezePrimedWithoutBuildup",
      preparationSources: [{ skillId: "LunarAssault", skillName: lunar.localizedName }],
    });

    // If Lunar Assault's active variant blocks Freeze (Biting Frost), it is no longer a valid preparation
    const planWithBlockedLunar = {
      ...planWithLunar,
      skillSlots: planWithLunar.skillSlots.map((s) =>
        s.id === "slot-lunar"
          ? { ...s, variants: [{ id: "v1", name: "I", supportIds: ["BitingFrostSupport"] }] }
          : s,
      ),
    };
    const blockedLunar = explore(howl, {
      buildContext: { plan: planWithBlockedLunar, currentSlotId: "slot-howl", skillsById: skillById },
    }).variant("ColdExposureSupport");
    expect(blockedLunar.primaryRankingReason?.preparationSources).toBeUndefined();

    // Without Lunar Assault (only Shred with never_freeze), no preparation source is assumed
    const planWithoutBuildup = {
      ...planWithLunar,
      skillSlots: planWithLunar.skillSlots.filter((s) => s.id !== "slot-lunar"),
    };
    const withoutBuildup = explore(howl, {
      buildContext: { plan: planWithoutBuildup, currentSlotId: "slot-howl", skillsById: skillById },
    }).variant("ColdExposureSupport");
    expect(withoutBuildup.primaryRankingReason?.preparationSources).toBeUndefined();
  });

  it("spares a state only for skills that need it to last (#372)", () => {
    const score = (...otherSkillIds: string[]) =>
      explore(lunar, {
        buildContext: {
          plan: createEmptyBuildPlan({
            id: "states",
            name: "Wolf",
            className: "Druid",
            skillSlots: ["LunarAssault", ...otherSkillIds].map((skillId) => ({
              id: `slot-${skillId}`,
              role: "setup" as const,
              skillId,
              variants: [],
            })),
          }),
          currentSlotId: "slot-LunarAssault",
          skillsById: skillById,
        },
      }).variant("BitingFrostSupport").recommendationScore;
    // Biting Frost keeps Lunar Assault from Freezing, which both other skills need. It also ends the
    // state of Frozen enemies. Combat Frenzy only needs the moment in which they Freeze.
    expect(score("CombatFrenzy")).toBeLessThan(score());
    expect(score("WolfShred")).toBeLessThan(score("CombatFrenzy"));
  });

  it("updates Endurance and Cold Exposure conditions across Meta target filter switches", () => {
    const meta = { socketedActiveSkills: [lunar] };
    const main = explore(howl, { ...meta, targetFilter: "main" });
    const socketed = explore(howl, { ...meta, targetFilter: "socketed" });
    const both = explore(howl, { ...meta, targetFilter: "all" });

    expect(main.variant("HeavyStunEnduranceSupportOne").effectCondition).toMatchObject({
      kind: "heavyStunEnduranceCharge",
      hasKnockback: true,
    });
    expect(socketed.variant("HeavyStunEnduranceSupportOne").effectCondition).toMatchObject({
      kind: "heavyStunEnduranceCharge",
      hasKnockback: false,
    });
    expect(both.variant("HeavyStunEnduranceSupportOne").effectCondition).toBeUndefined();

    expect(main.variant("ArmourBreakSupportTwo").effectCondition).toMatchObject({
      kind: "fullArmourBreakEnduranceCharge",
      targetHasPhysicalHit: false,
    });
    expect(socketed.variant("ArmourBreakSupportTwo").effectCondition).toMatchObject({
      kind: "fullArmourBreakEnduranceCharge",
      targetHasPhysicalHit: true,
    });
    expect(both.variant("ArmourBreakSupportTwo").effectCondition).toBeUndefined();

    expect(main.variant("ColdExposureSupport").primaryRankingReason?.preparationSources).toEqual([
      { skillId: "LunarAssault", skillName: lunar.localizedName },
    ]);
    expect(socketed.variant("ColdExposureSupport").primaryRankingReason?.code).toBe("freezeBuildupOnly");
  });
});

describe("delta-based ailment conflicts and context-dependent scoring for Elemental Focus (#184)", () => {
  const skillById = new Map(SKILLS_DATA.skills.map((entry) => [entry.id, entry]));
  const skill = (id: string) => {
    const found = skillById.get(id);
    if (!found) throw new Error("Missing skill " + id);
    return found;
  };
  const heraldOfIce = skill("HeraldOfIce");
  const shred = skill("WolfShred");
  const lunarAssault = skill("LunarAssault");
  const arcticHowl = skill("WolfArcticHowl");
  const comet = skill("Comet");

  function findSupportVariant(
    target: SkillDefinition,
    role: "clear" | "setup" | "payoff" | "utility",
    supportId: string,
    options: SupportExplorerQueryOptions = {},
  ) {
    const result = exploreCompatibleSupports(target, role, SUPPORTS_DATA.supports, {
      lineage: "exclude",
      ...options,
    });
    const variant = result.groups
      .flatMap((group) => group.variants)
      .find((candidate) => candidate.support.id === supportId);
    if (!variant) {
      throw new Error(`Support ${supportId} not found for ${target.id}`);
    }
    return { result, variant };
  }

  it("does not report a Freeze conflict or deduct points for Elemental Focus on Herald of Ice or Shred", () => {
    const planWithExternalFreezer = createEmptyBuildPlan({
      id: "hoi-shred-plan",
      name: "Cold Wolf",
      className: "Druid",
      focusTags: ["Cold", "Freeze"],
      skillSlots: [
        {
          id: "slot-hoi",
          role: "payoff",
          skillId: heraldOfIce.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
        {
          id: "slot-shred",
          role: "payoff",
          skillId: shred.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
      ],
    });

    const hoiCold = findSupportVariant(heraldOfIce, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold"],
    });
    const hoiColdFreeze = findSupportVariant(heraldOfIce, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
      buildProducedMechanics: ["Freeze"],
      buildContext: {
        plan: planWithExternalFreezer,
        currentSlotId: "slot-hoi",
        skillsById: skillById,
      },
    });

    expect(hoiColdFreeze.variant.recommendationScore).toBe(
      hoiCold.variant.recommendationScore,
    );
    expect(hoiColdFreeze.variant.rankingReasons.some((r) => r.kind === "provenConflict")).toBe(
      false,
    );
    expect(hoiColdFreeze.variant.rankingReasons.some((r) => r.mechanic === "Freeze")).toBe(
      false,
    );
    expect(hoiColdFreeze.variant.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "directPrimaryDamageMatch",
    });
    expect(hoiColdFreeze.variant.support.drawbacks).toContainEqual(
      expect.objectContaining({
        kind: "cannotInflictAilment",
        statId: "cannot_inflict_elemental_ailments",
      }),
    );
    expect(hoiColdFreeze.variant.compatibilityWithOtherSocketed.compatible).toBe(true);

    const shredCold = findSupportVariant(shred, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold"],
    });
    const shredColdFreeze = findSupportVariant(shred, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
      buildProducedMechanics: ["Freeze"],
      buildContext: {
        plan: planWithExternalFreezer,
        currentSlotId: "slot-shred",
        skillsById: skillById,
      },
    });

    expect(shredColdFreeze.variant.recommendationScore).toBe(
      shredCold.variant.recommendationScore,
    );
    expect(shredColdFreeze.variant.rankingReasons.some((r) => r.kind === "provenConflict")).toBe(
      false,
    );
    expect(shredColdFreeze.variant.rankingReasons.some((r) => r.mechanic === "Freeze")).toBe(
      false,
    );
    expect(shredColdFreeze.variant.compatibilityWithOtherSocketed.compatible).toBe(true);
  });

  it("shows local Freeze loss on Lunar Assault and Arctic Howl as a trade-off without goal/dependency and as a contextual conflict with goal or dependency", () => {
    for (const [target, conflictCode, tradeoffCode] of [
      [
        lunarAssault,
        "supportBlocksTargetOrFocusAilment",
        "supportBlocksTargetOwnAilmentTradeoff",
      ],
      [
        arcticHowl,
        "supportBlocksTargetPrimedFreeze",
        "supportBlocksTargetPrimedFreezeTradeoff",
      ],
    ] as const) {
      // Payoff without Freeze goal or dependency -> transparent local trade-off, 0 penalty
      const payoffColdOnly = findSupportVariant(target, "payoff", "ElementalFocusSupport", {
        focusTags: ["Cold"],
      });
      expect(payoffColdOnly.variant.primaryRankingReason).toMatchObject({
        kind: "localTradeoff",
        code: tradeoffCode,
        mechanic: "Freeze",
      });

      // Setup role alone does NOT prove Freeze intent -> still local trade-off, 0 penalty
      const setupColdOnly = findSupportVariant(target, "setup", "ElementalFocusSupport", {
        focusTags: ["Cold"],
      });
      expect(setupColdOnly.variant.primaryRankingReason).toMatchObject({
        kind: "localTradeoff",
        code: tradeoffCode,
        mechanic: "Freeze",
      });

      // With Freeze profile goal -> provenConflict + contextual penalty (-16 payoff, -24 setup)
      const payoffWithGoal = findSupportVariant(target, "payoff", "ElementalFocusSupport", {
        focusTags: ["Cold", "Freeze"],
      });
      expect(payoffWithGoal.variant.primaryRankingReason).toMatchObject({
        kind: "provenConflict",
        code: conflictCode,
        mechanic: "Freeze",
      });
      expect(payoffColdOnly.variant.recommendationScore - payoffWithGoal.variant.recommendationScore).toBe(16);

      const setupWithGoal = findSupportVariant(target, "setup", "ElementalFocusSupport", {
        focusTags: ["Cold", "Freeze"],
      });
      expect(setupWithGoal.variant.primaryRankingReason).toMatchObject({
        kind: "provenConflict",
        code: conflictCode,
        mechanic: "Freeze",
      });
      expect(setupColdOnly.variant.recommendationScore - setupWithGoal.variant.recommendationScore).toBe(24);

      // Socketing remains allowed
      expect(payoffWithGoal.variant.compatibilityWithOtherSocketed.compatible).toBe(true);
    }

    // Another Freeze source in the build does NOT erase the local Freeze loss on Arctic Howl or Lunar Assault,
    // and a Freeze consumer in another slot (e.g. Herald of Ice / Shred) creates a concrete setup dependency.
    const buildWithAnotherFreezerAndConsumer = createEmptyBuildPlan({
      id: "multi-freeze-plan",
      name: "Wolf",
      className: "Druid",
      focusTags: ["Cold"],
      skillSlots: [
        {
          id: "slot-howl",
          role: "setup",
          skillId: arcticHowl.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
        {
          id: "slot-lunar",
          role: "clear",
          skillId: lunarAssault.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
        {
          id: "slot-hoi",
          role: "payoff",
          skillId: heraldOfIce.id,
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "I", supportIds: [] }],
        },
      ],
    });

    const howlWithDep = findSupportVariant(arcticHowl, "setup", "ElementalFocusSupport", {
      focusTags: ["Cold"],
      buildProducedMechanics: ["Freeze"],
      buildContext: {
        plan: buildWithAnotherFreezerAndConsumer,
        currentSlotId: "slot-howl",
        skillsById: skillById,
      },
    });
    expect(howlWithDep.variant.primaryRankingReason).toMatchObject({
      kind: "provenConflict",
      code: "supportBlocksTargetPrimedFreeze",
      mechanic: "Freeze",
    });

    // Even with ONLY another Freeze producer (no consumer, no Freeze profile goal),
    // the local loss on Arctic Howl remains transparently visible.
    const planWithOnlyProducer = {
      ...buildWithAnotherFreezerAndConsumer,
      skillSlots: buildWithAnotherFreezerAndConsumer.skillSlots.filter(
        (slot) => slot.id !== "slot-hoi",
      ),
    };
    const howlWithOtherFreezerOnly = findSupportVariant(
      arcticHowl,
      "payoff",
      "ElementalFocusSupport",
      {
        focusTags: ["Cold"],
        buildProducedMechanics: ["Freeze"],
        buildContext: {
          plan: planWithOnlyProducer,
          currentSlotId: "slot-howl",
          skillsById: skillById,
        },
      },
    );
    expect(howlWithOtherFreezerOnly.variant.primaryRankingReason).toMatchObject({
      kind: "localTradeoff",
      code: "supportBlocksTargetPrimedFreezeTradeoff",
      mechanic: "Freeze",
    });

    // Same-slot active support dependency (e.g. Ice Bite already socketed on Lunar Assault)
    // escalates Elemental Focus to a provenConflict even without Freeze in focusTags.
    const lunarWithIceBite = findSupportVariant(lunarAssault, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold"],
      socketedSupportIds: ["IceBiteSupport"],
    });
    expect(lunarWithIceBite.variant.primaryRankingReason).toMatchObject({
      kind: "provenConflict",
      code: "supportBlocksTargetOrFocusAilment",
      mechanic: "Freeze",
    });
  });

  it("keeps ranking and reasons consistent across socketing, active variants, visible stages, and Meta targets", () => {
    // Socketing Elemental Focus itself must not erase its own Freeze conflict on Lunar Assault
    const unsocketed = findSupportVariant(lunarAssault, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
    });
    const socketed = findSupportVariant(lunarAssault, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
      socketedSupportIds: ["ElementalFocusSupport"],
    });
    expect(socketed.variant.recommendationScore).toBe(unsocketed.variant.recommendationScore);
    expect(socketed.variant.primaryRankingReason).toEqual(unsocketed.variant.primaryRankingReason);

    // If another active support already blocks Freeze (Biting Frost), Elemental Focus does not add
    // a duplicate Freeze conflict, while Lunar Assault's own Chill remains a local trade-off.
    const withBitingFrost = findSupportVariant(lunarAssault, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
      socketedSupportIds: ["BitingFrostSupport"],
    });
    expect(withBitingFrost.variant.rankingReasons.some((r) => r.mechanic === "Freeze")).toBe(false);
    expect(withBitingFrost.variant.primaryRankingReason).toMatchObject({
      kind: "localTradeoff",
      code: "supportBlocksTargetOwnAilmentTradeoff",
      mechanic: "Chill",
    });

    // Multi-stage family consistency: Elemental Armament II does not block ailments,
    // while Lineage stage Elemental Confluence blocks elemental ailments on Lunar Assault.
    const armWithLineage = exploreCompatibleSupports(
      lunarAssault,
      "payoff",
      SUPPORTS_DATA.supports,
      { lineage: "include", focusTags: ["Cold", "Freeze"] },
    );
    const armGroup = armWithLineage.groups.find((g) => g.gemFamily === "Elemental Armament");
    expect(armGroup).toBeDefined();
    const stageTwo = armGroup!.variants.find((v) => v.support.id === "ElementalArmamentSupportTwo");
    const lineageStage = armGroup!.variants.find(
      (v) => v.support.id === "ElementalArmamentSupportThree",
    );
    expect(stageTwo?.primaryRankingReason?.kind).toBe("directBenefit");
    expect(lineageStage?.primaryRankingReason).toMatchObject({
      kind: "provenConflict",
      code: "supportBlocksTargetOrFocusAilment",
      mechanic: "Freeze",
    });

    // Meta target attribution: scope conflict strictly to the affected socketed skill
    const metaTarget = findSupportVariant(heraldOfIce, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
      socketedActiveSkills: [lunarAssault],
      targetFilter: "socketed",
    });
    expect(metaTarget.variant.primaryRankingReason).toMatchObject({
      kind: "provenConflict",
      code: "supportBlocksTargetOrFocusAilment",
      mechanic: "Freeze",
      target: { skillId: "LunarAssault", targetKind: "socketed" },
    });
    const metaMain = findSupportVariant(heraldOfIce, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
      socketedActiveSkills: [lunarAssault],
      targetFilter: "main",
    });
    expect(metaMain.variant.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "directPrimaryDamageMatch",
      target: { skillId: "HeraldOfIce", targetKind: "main" },
    });
  });

  it("treats missing, contradictory, or unproven hit-element evidence as uncertain without conflict penalties and preserves other conflicts", () => {
    // Unproven Cold-hit skill (Comet) with Freeze goal -> openCondition, 0 penalty
    const cometCold = findSupportVariant(comet, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold"],
    });
    const cometColdFreeze = findSupportVariant(comet, "payoff", "ElementalFocusSupport", {
      focusTags: ["Cold", "Freeze"],
    });
    expect(cometColdFreeze.variant.recommendationScore).toBe(
      cometCold.variant.recommendationScore,
    );
    expect(cometColdFreeze.variant.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "supportBlocksUncertainTargetAilment",
      mechanic: "Freeze",
    });

    // Missing catalog data -> uncertain, 0 penalty
    const missingDataSkill: SkillDefinition = {
      ...comet,
      id: "SyntheticMissingData",
      name: "Missing Data Skill",
      localizedName: { en: "Missing Data Skill", de: "Unbekannter Skill" },
      skillTypes: [],
      stats: [],
      constantStats: [],
      skillParts: undefined,
      produces: [],
      consumes: [],
    };
    const efSupport = SUPPORTS_DATA.supports.find((s) => s.id === "ElementalFocusSupport")!;
    const missingCompatSupport: SupportDefinition = {
      ...efSupport,
      requireSkillTypes: [],
    };
    const missingRes = exploreCompatibleSupports(
      missingDataSkill,
      "payoff",
      [missingCompatSupport],
      { focusTags: ["Freeze"] },
    );
    expect(missingRes.groups[0]?.variants[0]?.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "supportBlocksUncertainTargetAilment",
      mechanic: "Freeze",
    });

    // Contradictory part evidence (same part claims both Freeze production and Freeze block) -> uncertain, 0 penalty
    const contradictorySkill: SkillDefinition = {
      ...heraldOfIce,
      id: "SyntheticContradictory",
      skillParts: [
        {
          label: "Hit",
          dealsHitDamage: true,
          produces: ["Freeze"],
          blockedMechanics: ["Freeze"],
          freezeBuildup: "possible",
        },
      ],
    };
    const contradictoryRes = findSupportVariant(
      contradictorySkill,
      "payoff",
      "ElementalFocusSupport",
      { focusTags: ["Cold"] },
    );
    expect(contradictoryRes.variant.primaryRankingReason).toMatchObject({
      kind: "openCondition",
      code: "supportBlocksUncertainTargetAilment",
      mechanic: "Freeze",
    });

    // Unchanged other conflicts: Cold Exposure on Herald of Ice & Ice Bite on Shred still report
    // targetBlocksSelfTriggerMechanic, and Glaciation on Arctic Howl still reports noFreezeBuildup.
    expect(
      findSupportVariant(heraldOfIce, "payoff", "ColdExposureSupport", {
        focusTags: ["Cold", "Freeze"],
      }).variant.primaryRankingReason,
    ).toMatchObject({
      kind: "provenConflict",
      code: "targetBlocksSelfTriggerMechanic",
      mechanic: "Freeze",
    });
    expect(
      findSupportVariant(shred, "payoff", "IceBiteSupport", {
        focusTags: ["Cold", "Freeze"],
      }).variant.primaryRankingReason,
    ).toMatchObject({
      kind: "provenConflict",
      code: "targetBlocksSelfTriggerMechanic",
      mechanic: "Freeze",
    });
    expect(
      findSupportVariant(arcticHowl, "payoff", "FreezeSupport", {
        focusTags: ["Cold", "Freeze"],
      }).variant.primaryRankingReason,
    ).toMatchObject({
      kind: "provenConflict",
      code: "noFreezeBuildup",
      mechanic: "Freeze",
    });
  });

  it("explains damage bonuses on the affected converted attack part for Herald of Ice, transfers to Herald of Thunder, and separates direct hit vs DoT on Essence Drain (#185)", () => {
    const getSkill = (name: string) =>
      SKILLS_DATA.skills.find((s) => s.name === name)!;
    const heraldOfIce = getSkill("Herald of Ice");
    const heraldOfThunder = getSkill("Herald of Thunder");
    const heraldOfAsh = getSkill("Herald of Ash");
    const essenceDrain = getSkill("Essence Drain");
    const lunarAssault = getSkill("Lunar Assault");
    const castOnCritical = getSkill("Cast on Critical");

    // 1. Herald of Ice × Cold Attunement: +25% Gain as Cold + 50% less Fire & Lightning on Explosion only
    const coldAttunement = findSupportVariant(
      heraldOfIce,
      "payoff",
      "AddedColdDamageSupport",
      { focusTags: ["Cold"] },
    );
    expect(coldAttunement.variant.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "directPrimaryDamageMatch",
    });
    expect(coldAttunement.variant.effectCondition).toEqual({
      kind: "heraldConvertedAttackPart",
      target: heraldOfIce,
      value: 25,
      partKind: "explosion",
      convertedTo: "Cold",
      conversionPercent: 100,
      bonus: {
        kind: "gainAsElement",
        gainElement: "Cold",
        lessElements: ["Fire", "Lightning"],
        lessPercent: 50,
      },
    });

    // 2. Herald of Ice × Elemental Armament I (20%) & II (25%) derive values from visible stage;
    //    Stage III (Elemental Confluence) has an extra per-ailment stat and falls back cleanly.
    const armamentGroup = findSupportVariant(
      heraldOfIce,
      "payoff",
      "ElementalArmamentSupport",
      { focusTags: ["Cold"], socketedSupportIds: ["ElementalArmamentSupport"] },
    ).result.groups.find((g) => g.gemFamily === "Elemental Armament")!;
    const arm1 = armamentGroup.variants.find(
      (v) => v.support.id === "ElementalArmamentSupport",
    )!;
    const arm2 = armamentGroup.variants.find(
      (v) => v.support.id === "ElementalArmamentSupportTwo",
    )!;
    const arm3 = armamentGroup.variants.find(
      (v) => v.support.id === "ElementalArmamentSupportThree",
    )!;
    expect(arm1.isSocketed).toBe(true);
    expect(arm2.isSocketed).toBe(false);
    expect(arm1.effectCondition).toEqual({
      kind: "heraldConvertedAttackPart",
      target: heraldOfIce,
      value: 20,
      partKind: "explosion",
      convertedTo: "Cold",
      conversionPercent: 100,
      bonus: { kind: "moreElemental", attackOnly: true },
    });
    expect(arm2.effectCondition).toEqual({
      kind: "heraldConvertedAttackPart",
      target: heraldOfIce,
      value: 25,
      partKind: "explosion",
      convertedTo: "Cold",
      conversionPercent: 100,
      bonus: { kind: "moreElemental", attackOnly: true },
    });
    expect(arm3.effectCondition).toBeUndefined();

    // 3. Herald of Ice × Elemental Focus: 25% more Elemental on Explosion while preserving #184 behavior
    const efHeraldColdFreeze = findSupportVariant(
      heraldOfIce,
      "payoff",
      "ElementalFocusSupport",
      { focusTags: ["Cold", "Freeze"] },
    );
    expect(efHeraldColdFreeze.variant.effectCondition).toEqual({
      kind: "heraldConvertedAttackPart",
      target: heraldOfIce,
      value: 25,
      partKind: "explosion",
      convertedTo: "Cold",
      conversionPercent: 100,
      bonus: { kind: "moreElemental", attackOnly: false },
    });
    expect(efHeraldColdFreeze.variant.primaryRankingReason).toMatchObject({
      kind: "directBenefit",
      code: "directPrimaryDamageMatch",
    });
    expect(
      efHeraldColdFreeze.variant.support.drawbacks.some(
        (d) => d.statId === "cannot_inflict_elemental_ailments",
      ),
    ).toBe(true);

    // 4. Transferability: Herald of Thunder (Bolt, 100% Physical -> Lightning) uses the exact same rule
    const hotLightningAttunement = findSupportVariant(
      heraldOfThunder,
      "payoff",
      "AddedLightningDamageSupport",
      { focusTags: ["Lightning"] },
    );
    expect(hotLightningAttunement.variant.effectCondition).toEqual({
      kind: "heraldConvertedAttackPart",
      target: heraldOfThunder,
      value: 25,
      partKind: "bolt",
      convertedTo: "Lightning",
      conversionPercent: 100,
      bonus: {
        kind: "gainAsElement",
        gainElement: "Lightning",
        lessElements: ["Cold", "Fire"],
        lessPercent: 50,
      },
    });
    const hotArmament2 = findSupportVariant(
      heraldOfThunder,
      "payoff",
      "ElementalArmamentSupportTwo",
      { focusTags: ["Lightning"] },
    );
    expect(hotArmament2.variant.effectCondition).toEqual({
      kind: "heraldConvertedAttackPart",
      target: heraldOfThunder,
      value: 25,
      partKind: "bolt",
      convertedTo: "Lightning",
      conversionPercent: 100,
      bonus: { kind: "moreElemental", attackOnly: true },
    });

    // 5. Boundaries: Herald of Ash (overkill fire ignite, no 100% physical conversion) and
    //    single-part Lunar Assault keep the general verified statement (no herald part condition).
    expect(
      findSupportVariant(heraldOfAsh, "payoff", "ElementalFocusSupport", {
        focusTags: ["Fire"],
      }).variant.effectCondition,
    ).toBeUndefined();
    expect(
      findSupportVariant(lunarAssault, "clear", "ElementalFocusSupport", {
        focusTags: ["Cold", "Freeze"],
      }).variant.effectCondition,
    ).toBeUndefined();
    expect(
      findSupportVariant(lunarAssault, "clear", "ElementalFocusSupport", {
        focusTags: ["Cold", "Freeze"],
      }).variant.primaryRankingReason,
    ).toMatchObject({
      kind: "provenConflict",
      code: "supportBlocksTargetOrFocusAilment",
      mechanic: "Freeze",
    });

    // 6. Regression: Essence Drain separates direct hit vs Damage over Time for hit-only elemental supports,
    //    while Swift Affliction keeps its timedChaos DoT condition.
    expect(
      findSupportVariant(essenceDrain, "clear", "AddedColdDamageSupport", {
        focusTags: ["Chaos"],
      }).variant.effectCondition,
    ).toEqual({
      kind: "hitOnlyPartOverDoT",
      target: essenceDrain,
      value: 25,
      bonus: {
        kind: "gainAsElement",
        gainElement: "Cold",
        lessElements: ["Fire", "Lightning"],
        lessPercent: 50,
      },
    });
    expect(
      findSupportVariant(essenceDrain, "clear", "ElementalFocusSupport", {
        focusTags: ["Chaos"],
      }).variant.effectCondition,
    ).toEqual({
      kind: "hitOnlyPartOverDoT",
      target: essenceDrain,
      value: 25,
      bonus: { kind: "moreElemental", attackOnly: false },
    });
    expect(
      findSupportVariant(essenceDrain, "clear", "SwiftAfflictionSupport", {
        focusTags: ["Chaos"],
      }).variant.effectCondition,
    ).toMatchObject({
      kind: "timedChaos",
      target: essenceDrain,
      projectileHit: true,
    });

    // 7. Meta-target switching: Cast on Critical with socketed Essence Drain updates or drops condition
    const metaSocketedOnly = findSupportVariant(
      castOnCritical,
      "utility",
      "AddedColdDamageSupport",
      {
        socketedActiveSkills: [essenceDrain],
        targetFilter: "socketed",
      },
    );
    expect(metaSocketedOnly.variant.effectCondition).toMatchObject({
      kind: "hitOnlyPartOverDoT",
      target: essenceDrain,
      value: 25,
    });
    const metaWithoutEssenceDrain = exploreCompatibleSupports(
      castOnCritical,
      "utility",
      SUPPORTS_DATA.supports,
      {
        socketedActiveSkills: [lunarAssault],
        targetFilter: "socketed",
      },
    );
    const metaColdAtt = metaWithoutEssenceDrain.groups
      .flatMap((g) => g.variants)
      .find((v) => v.support.id === "AddedColdDamageSupport");
    expect(metaColdAtt?.effectCondition).toBeUndefined();
  });

  it("weights Rage generation and attack speed conservatively on cooldown-gated Boss/Payoff attacks (#191)", () => {
    const crossSlash = SKILLS_DATA.skills.find((s) => s.id === "WolfCrossSlash")!;
    const shred = SKILLS_DATA.skills.find((s) => s.id === "WolfShred")!;
    expect(crossSlash.skillTypes).toContain("Cooldown");
    expect(shred.skillTypes).not.toContain("Cooldown");

    const getVariants = (
      skill: SkillDefinition,
      role: Parameters<typeof exploreCompatibleSupports>[1],
      options: Parameters<typeof exploreCompatibleSupports>[3] = {},
    ) => {
      const result = exploreCompatibleSupports(skill, role, SUPPORTS_DATA.supports, {
        lineage: "exclude",
        ...options,
      });
      const byId = new Map(
        result.groups.flatMap((group) =>
          group.variants.map((variant) => [variant.support.id, variant] as const),
        ),
      );
      const rageGroup = result.groups.find((group) => group.gemFamily === "Rage");
      return {
        result,
        rageGroup,
        rageI: byId.get("RageSupport")!,
        rageII: byId.get("RageSupportTwo")!,
        rageIII: byId.get("RageSupportThree")!,
        rapidI: byId.get("RapidAttacksSupport")!,
        closeCombat: byId.get("CloseCombatSupport")!,
        concentratedArea: byId.get("ConcentratedAreaSupport")!,
      };
    };

    // 1. Cross Slash (payoff, Wolf/Cold/Freeze, no Rage need) vs Shred (freely repeatable)
    const wolfColdFreeze = { focusTags: ["Wolf", "Cold", "Freeze"] };
    const csPayoff = getVariants(crossSlash, "payoff", wolfColdFreeze);
    const shredPayoff = getVariants(shred, "payoff", wolfColdFreeze);

    // Rage remains compatible and discoverable in all groups, with Rage I/II/III distinct
    expect(csPayoff.rageGroup).toBeDefined();
    expect(csPayoff.rageI.effectCondition).toMatchObject({
      kind: "rageGain",
      target: crossSlash,
      value: 3,
    });
    expect(csPayoff.rageI.effectCondition?.kind === "rageGain" && csPayoff.rageI.effectCondition.attackSpeed).toBeUndefined();
    expect(csPayoff.rageII.effectCondition).toMatchObject({
      kind: "rageGain",
      target: crossSlash,
      value: 5,
    });
    expect(csPayoff.rageII.effectCondition?.kind === "rageGain" && csPayoff.rageII.effectCondition.attackSpeed).toBeUndefined();
    expect(csPayoff.rageIII.effectCondition).toMatchObject({
      kind: "rageGain",
      target: crossSlash,
      value: 5,
      attackSpeed: 10,
    });

    // Cooldown-gated payoff scores lower than repeatable Shred across I, II, III
    expect(csPayoff.rageI.recommendationScore).toBeLessThan(shredPayoff.rageI.recommendationScore);
    expect(csPayoff.rageII.recommendationScore).toBeLessThan(shredPayoff.rageII.recommendationScore);
    expect(csPayoff.rageIII.recommendationScore).toBeLessThan(shredPayoff.rageIII.recommendationScore);

    // Direct hit multipliers outrank Rage on Cross Slash Boss/Payoff without Rage need
    expect(csPayoff.rageIII.recommendationScore).toBeLessThan(csPayoff.closeCombat.recommendationScore);
    expect(csPayoff.rageIII.recommendationScore).toBeLessThan(csPayoff.concentratedArea.recommendationScore);

    // Specific, non-generic ranking reasons
    expect(csPayoff.rageI.primaryRankingReason?.code).toBe("cooldownLimitedRageGeneration");
    expect(csPayoff.rageII.primaryRankingReason?.code).toBe("cooldownLimitedRageGeneration");
    expect(csPayoff.rageIII.primaryRankingReason?.code).toBe("conditionalSpeedWhileNotAtMaxRage");
    expect(csPayoff.rageIII.rankingReasons.map((r) => r.code)).toContain("cooldownLimitedRageGeneration");
    expect(csPayoff.rapidI.primaryRankingReason?.code).toBe("cooldownLimitedAttackSpeed");
    expect(csPayoff.rapidI.recommendationScore).toBeLessThan(shredPayoff.rapidI.recommendationScore);

    // Empty profile: direct hit damage (Close Combat) outranks Rage on Cross Slash
    const csEmpty = getVariants(crossSlash, "payoff", { focusTags: [] });
    expect(csEmpty.rageIII.recommendationScore).toBeLessThan(csEmpty.closeCombat.recommendationScore);

    // 2. Separate Rage goal, open Rage gap (#175), and existing Rage source
    const csRageGoal = getVariants(crossSlash, "payoff", {
      focusTags: ["Wolf", "Cold", "Freeze", "Rage"],
    });
    const csMissingRage = getVariants(crossSlash, "payoff", {
      focusTags: ["Wolf", "Cold", "Freeze"],
      missingMechanics: ["Rage"],
    });
    const csExistingRage = getVariants(crossSlash, "payoff", {
      focusTags: ["Wolf", "Cold", "Freeze"],
      buildProducedMechanics: ["Rage"],
    });
    const csRageGoalWithExisting = getVariants(crossSlash, "payoff", {
      focusTags: ["Wolf", "Cold", "Freeze", "Rage"],
      buildProducedMechanics: ["Rage"],
    });

    expect(csRageGoal.rageIII.recommendationScore).toBeGreaterThan(csPayoff.rageIII.recommendationScore);
    expect(csMissingRage.rageIII.recommendationScore).toBeGreaterThan(csRageGoal.rageIII.recommendationScore);
    expect(csMissingRage.rageI.rankingReasons.map((r) => r.code)).toContain("fillsMissingComboMechanic");
    expect(csExistingRage.rageIII.recommendationScore).toBeLessThan(csPayoff.rageIII.recommendationScore);
    expect(csRageGoalWithExisting.rageIII.recommendationScore).toBeLessThan(csRageGoal.rageIII.recommendationScore);

    // Socketing Rage in the current slot does not count itself as an external Rage source
    const csSocketedSelfRage = getVariants(crossSlash, "payoff", {
      focusTags: ["Wolf", "Cold", "Freeze"],
      socketedSupportIds: ["RageSupport"],
    });
    expect(csSocketedSelfRage.rageI.recommendationScore).toBe(csPayoff.rageI.recommendationScore);
    expect(csSocketedSelfRage.rageIII.recommendationScore).toBe(csPayoff.rageIII.recommendationScore);

    // 3. Controlled A/B comparison toggling ONLY the Cooldown skillType on Cross Slash
    const crossSlashWithoutCooldown: SkillDefinition = {
      ...crossSlash,
      skillTypes: crossSlash.skillTypes.filter((type) => type !== "Cooldown"),
    };
    const csNoCd = getVariants(crossSlashWithoutCooldown, "payoff", wolfColdFreeze);

    expect(csPayoff.rageI.recommendationScore).toBeLessThan(csNoCd.rageI.recommendationScore);
    expect(csPayoff.rageII.recommendationScore).toBeLessThan(csNoCd.rageII.recommendationScore);
    expect(csPayoff.rageIII.recommendationScore).toBeLessThan(csNoCd.rageIII.recommendationScore);
    expect(csPayoff.rapidI.recommendationScore).toBeLessThan(csNoCd.rapidI.recommendationScore);
    // Direct hit damage supports are NOT penalized by the Cooldown flag
    expect(csPayoff.closeCombat.recommendationScore).toBe(csNoCd.closeCombat.recommendationScore);
    expect(csPayoff.concentratedArea.recommendationScore).toBe(csNoCd.concentratedArea.recommendationScore);

    // 4. Counter-checks: Setup and Clear on Cross Slash keep normal Rage & Speed weighting
    const csSetup = getVariants(crossSlash, "setup", wolfColdFreeze);
    const csSetupNoCd = getVariants(crossSlashWithoutCooldown, "setup", wolfColdFreeze);
    expect(csSetup.rageI.recommendationScore).toBe(csSetupNoCd.rageI.recommendationScore);
    expect(csSetup.rageIII.recommendationScore).toBe(csSetupNoCd.rageIII.recommendationScore);
    expect(csSetup.rageI.primaryRankingReason?.code).toBe("rageGenerationOnMeleeHit");

    const csClear = getVariants(crossSlash, "clear", wolfColdFreeze);
    const csClearNoCd = getVariants(crossSlashWithoutCooldown, "clear", wolfColdFreeze);
    expect(csClear.rageI.recommendationScore).toBe(csClearNoCd.rageI.recommendationScore);
    expect(csClear.rageIII.recommendationScore).toBe(csClearNoCd.rageIII.recommendationScore);
    expect(csClear.rapidI.primaryRankingReason?.code).toBe("directAttackSpeedForAttack");
  });

  it("distinguishes trigger attack, shattered target A, and explosion target B for Herald of Ice × Biting Frost I/II (#192)", () => {
    const getSkill = (name: string) =>
      SKILLS_DATA.skills.find((s) => s.name === name)!;
    const heraldOfIce = getSkill("Herald of Ice");
    const heraldOfThunder = getSkill("Herald of Thunder");
    const heraldOfAsh = getSkill("Herald of Ash");
    const shred = getSkill("Shred");
    const castOnCritical = getSkill("Cast on Critical");

    // 1. Herald of Ice × Biting Frost I & II in Damage category
    const damageResult = exploreCompatibleSupports(
      heraldOfIce,
      "payoff",
      SUPPORTS_DATA.supports,
      {
        focusTags: ["Wolf", "Cold", "Freeze"],
        socketedSupportIds: ["BitingFrostSupport"],
      },
    );
    const bitingGroup = damageResult.groupsByCategory.damage.find(
      (g) => g.gemFamily === "Biting Frost",
    )!;
    expect(bitingGroup).toBeDefined();
    const bitingI = bitingGroup.variants.find(
      (v) => v.support.id === "BitingFrostSupport",
    )!;
    const bitingII = bitingGroup.variants.find(
      (v) => v.support.id === "BitingFrostSupportTwo",
    )!;

    expect(bitingI.isSocketed).toBe(true);
    expect(bitingII.isSocketed).toBe(false);
    expect(bitingI.effectCondition).toEqual({
      kind: "heraldExplosionConsumeFrozen",
      target: heraldOfIce,
      value: 40,
    });
    expect(bitingII.effectCondition).toEqual({
      kind: "heraldExplosionConsumeFrozen",
      target: heraldOfIce,
      value: 40,
    });
    expect(bitingI.cardDisplay?.effectsMode).toBe("structured");
    expect(bitingII.cardDisplay?.effectsMode).toBe("structured");

    // Visible stage value is read from the visible stage, independent of socketed stage
    const customSupports = SUPPORTS_DATA.supports.map((s) =>
      s.id === "BitingFrostSupportTwo"
        ? {
            ...s,
            effects: s.effects.map((e) =>
              e.statId ===
              "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final"
                ? { ...e, value: 55 }
                : e,
            ),
          }
        : s,
    );
    const stagedResult = exploreCompatibleSupports(
      heraldOfIce,
      "payoff",
      customSupports,
      { socketedSupportIds: ["BitingFrostSupport"] },
    );
    const stagedGroup = stagedResult.groups.find(
      (g) => g.gemFamily === "Biting Frost",
    )!;
    expect(
      stagedGroup.variants.find((v) => v.support.id === "BitingFrostSupport")
        ?.effectCondition,
    ).toEqual({
      kind: "heraldExplosionConsumeFrozen",
      target: heraldOfIce,
      value: 40,
    });
    expect(
      stagedGroup.variants.find((v) => v.support.id === "BitingFrostSupportTwo")
        ?.effectCondition,
    ).toEqual({
      kind: "heraldExplosionConsumeFrozen",
      target: heraldOfIce,
      value: 55,
    });

    // Co-socketing Elemental Focus does not drop or corrupt the condition
    const withElementalFocus = findSupportVariant(
      heraldOfIce,
      "payoff",
      "BitingFrostSupportTwo",
      {
        focusTags: ["Cold", "Freeze"],
        socketedSupportIds: ["ElementalFocusSupport"],
      },
    );
    expect(withElementalFocus.variant.effectCondition).toEqual({
      kind: "heraldExplosionConsumeFrozen",
      target: heraldOfIce,
      value: 40,
    });

    // 2. Missing or incomplete skillParts fall back cleanly to generic consumeFrozen
    const heraldWithoutParts: SkillDefinition = {
      ...heraldOfIce,
      skillParts: undefined,
    };
    const withoutPartsVariant = findSupportVariant(
      heraldWithoutParts,
      "payoff",
      "BitingFrostSupport",
    );
    expect(withoutPartsVariant.variant.effectCondition).toEqual({
      kind: "consumeFrozen",
      target: heraldWithoutParts,
      value: 40,
    });

    const heraldWithoutBlockedFreeze: SkillDefinition = {
      ...heraldOfIce,
      skillParts: heraldOfIce.skillParts?.map((part) =>
        part.label === "Explosion"
          ? { ...part, blockedMechanics: undefined }
          : part,
      ),
    };
    const withoutBlockedVariant = findSupportVariant(
      heraldWithoutBlockedFreeze,
      "payoff",
      "BitingFrostSupport",
    );
    expect(withoutBlockedVariant.variant.effectCondition).toEqual({
      kind: "consumeFrozen",
      target: heraldWithoutBlockedFreeze,
      value: 40,
    });

    // 3. Direct-hit counter-case: Shred (Zerfetzen) keeps generic consumeFrozen
    const shredBitingI = findSupportVariant(
      shred,
      "payoff",
      "BitingFrostSupport",
    );
    const shredBitingII = findSupportVariant(
      shred,
      "payoff",
      "BitingFrostSupportTwo",
    );
    expect(shredBitingI.variant.effectCondition).toEqual({
      kind: "consumeFrozen",
      target: shred,
      value: 40,
    });
    expect(shredBitingII.variant.effectCondition).toEqual({
      kind: "consumeFrozen",
      target: shred,
      value: 40,
    });

    // 4. Second triggered skills (Herald of Thunder, Herald of Ash): no unproven transfer
    const thunderBiting = findSupportVariant(
      heraldOfThunder,
      "payoff",
      "BitingFrostSupport",
    );
    expect(thunderBiting.variant.effectCondition).toEqual({
      kind: "consumeFrozen",
      target: heraldOfThunder,
      value: 40,
    });
    const ashBiting = findSupportVariant(
      heraldOfAsh,
      "payoff",
      "BitingFrostSupport",
    );
    expect(ashBiting.variant.effectCondition).toEqual({
      kind: "consumeFrozen",
      target: heraldOfAsh,
      value: 40,
    });

    // 5. Meta target switch: ambiguous multi-target omits special condition; unique target resolves cleanly
    const metaMulti = exploreCompatibleSupports(
      castOnCritical,
      "payoff",
      SUPPORTS_DATA.supports,
      { socketedActiveSkills: [heraldOfIce, shred] },
    );
    const metaMultiBiting = metaMulti.groups
      .find((g) => g.gemFamily === "Biting Frost")
      ?.variants.find((v) => v.support.id === "BitingFrostSupport");
    expect(metaMultiBiting?.effectCondition).toBeUndefined();

    const metaSingleHerald = exploreCompatibleSupports(
      castOnCritical,
      "payoff",
      SUPPORTS_DATA.supports,
      { socketedActiveSkills: [heraldOfIce] },
    );
    const metaSingleBiting = metaSingleHerald.groups
      .find((g) => g.gemFamily === "Biting Frost")
      ?.variants.find((v) => v.support.id === "BitingFrostSupport");
    expect(metaSingleBiting?.effectCondition).toEqual({
      kind: "heraldExplosionConsumeFrozen",
      target: heraldOfIce,
      value: 40,
    });

    // 6. Regression guard: the three Herald supports from #185 remain unchanged
    expect(
      findSupportVariant(heraldOfIce, "payoff", "AddedColdDamageSupport")
        .variant.effectCondition?.kind,
    ).toBe("heraldConvertedAttackPart");
    expect(
      findSupportVariant(heraldOfIce, "payoff", "ElementalArmamentSupport")
        .variant.effectCondition?.kind,
    ).toBe("heraldConvertedAttackPart");
    expect(
      findSupportVariant(heraldOfIce, "payoff", "ElementalFocusSupport")
        .variant.effectCondition?.kind,
    ).toBe("heraldConvertedAttackPart");
  });

  it("never recommends supports with unproven self-triggers or unmet target states, and opens Recommended cards on the qualifying stage (#447)", () => {
    const lunarBlessing = requireSkill((skill) => skill.id === "WolfLunarBlessing");

    // 1. Even with matching focus tags and external ArmourBreak in the build,
    //    Armour Explosion (Stage I, requires Moonbeam itself to break armour) is
    //    excluded from Recommended, while Armour Implosion (Stage II, consumes
    //    already-broken armour) can qualify — and the Recommended card opens on
    //    Armour Implosion rather than Stage I.
    const setupWithArmourBreak = exploreCompatibleSupports(
      lunarBlessing,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: ["ArmourBreak", "Fire", "Area"],
        buildProducedMechanics: ["ArmourBreak"],
      },
    );
    const aeInRecommended = setupWithArmourBreak.groupsByCategory.recommended.find(
      (group) => group.gemFamily === "Armour Explosion",
    );
    expect(aeInRecommended).toBeDefined();
    expect(aeInRecommended!.matchedSupportIds).toEqual(["ArmourImplosionSupport"]);
    expect(aeInRecommended!.previewSupportId).toBe("ArmourImplosionSupport");

    // Without external ArmourBreak in the build, neither stage is recommended.
    const setupWithoutArmourBreak = exploreCompatibleSupports(
      lunarBlessing,
      "setup",
      SUPPORTS_DATA.supports,
      {
        lineage: "exclude",
        focusTags: ["ArmourBreak", "Fire", "Area"],
      },
    );
    expect(
      setupWithoutArmourBreak.groupsByCategory.recommended.some(
        (group) => group.gemFamily === "Armour Explosion",
      ),
    ).toBe(false);

    // 2. Catalog invariant: across representative skills and roles, no variant
    //    that only qualified via score ever enters Recommended while carrying
    //    unprovenSelfTriggerMechanic or unmetTargetStateMechanic.
    const sampleSkills = [
      lunarBlessing,
      requireSkill((skill) => skill.name === "Fireball"),
      requireSkill((skill) => skill.name === "Armour Breaker"),
      requireSkill((skill) => skill.name === "Boneshatter"),
      requireSkill((skill) => skill.name === "Maul"),
      requireSkill((skill) => skill.name === "Earthrend"),
    ];
    for (const skill of sampleSkills) {
      for (const role of ["clear", "setup", "utility"] as const) {
        const result = exploreCompatibleSupports(
          skill,
          role,
          SUPPORTS_DATA.supports,
          {
            lineage: "exclude",
            focusTags: ["ArmourBreak", "Freeze", "Shock", "Ignite", "Fire", "Cold", "Area"],
          },
        );
        for (const group of result.groupsByCategory.recommended) {
          for (const supportId of group.matchedSupportIds) {
            const variant = group.variants.find(
              (entry) => entry.support.id === supportId,
            )!;
            const badReasons = variant.rankingReasons.filter(
              (reason) =>
                reason.code === "unprovenSelfTriggerMechanic" ||
                reason.code === "unmetTargetStateMechanic",
            );
            expect(
              badReasons,
              `${skill.name}[${role}] -> ${variant.support.id}`,
            ).toEqual([]);
          }
          const shownStageId =
            group.previewSupportId ?? group.defaultSelectedSupportId;
          expect(
            group.matchedSupportIds,
            `${skill.name}[${role}] -> ${group.gemFamily}`,
          ).toContain(shownStageId);
        }
      }
    }
  });
});
