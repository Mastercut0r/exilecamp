import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import {
  checkSupportCompatibility,
  evaluateSkillTypeRpn,
  getCompatibleSupportGroups,
  getCompatibleSupports,
  getEffectiveSkillTypes,
  groupSupportsByFamily,
  isSupportCompatible,
  matchesExcludeSkillTypes,
  matchesRequireSkillTypes,
  matchesSupportFilter,
  validateSupportSetup,
  type SkillCompatibilityInput,
  type SupportCompatibilityInput,
} from "./support-compatibility.js";

const skillsDataset = rawSkillsData as unknown as GeneratedSkillsDataset;
const supportsDataset = rawSupportsData as unknown as GeneratedSupportsDataset;

function requireSkill(id: string): SkillDefinition {
  const skill = skillsDataset.skills.find((entry) => entry.id === id);
  if (!skill) {
    throw new Error(`Expected skill "${id}" in generated dataset`);
  }
  return skill;
}

function requireSupport(id: string): SupportDefinition {
  const support = supportsDataset.supports.find((entry) => entry.id === id);
  if (!support) {
    throw new Error(`Expected support "${id}" in generated dataset`);
  }
  return support;
}

function makeSyntheticSupport(
  overrides: Partial<SupportCompatibilityInput> & { id: string },
): SupportCompatibilityInput {
  return {
    gemFamily: overrides.gemFamily ?? overrides.id,
    requireSkillTypes: [],
    excludeSkillTypes: [],
    addSkillTypes: [],
    ...overrides,
  };
}

describe("evaluateSkillTypeRpn", () => {
  it("handles empty expressions using the provided emptyResult", () => {
    expect(evaluateSkillTypeRpn([], ["Attack"], true)).toBe(true);
    expect(evaluateSkillTypeRpn([], ["Attack"], false)).toBe(false);
    expect(matchesRequireSkillTypes([], [])).toBe(true);
    expect(matchesExcludeSkillTypes([], ["Attack"])).toBe(false);
  });

  it("evaluates AND, OR, and NOT operators in exact postfix order", () => {
    // (Attack OR Warcry) AND Hit
    const expr = ["Attack", "Warcry", "OR", "Hit", "AND"];
    expect(matchesRequireSkillTypes(expr, ["Attack", "Hit"])).toBe(true);
    expect(matchesRequireSkillTypes(expr, ["Warcry", "Hit"])).toBe(true);
    expect(matchesRequireSkillTypes(expr, ["Spell", "Hit"])).toBe(false);
    expect(matchesRequireSkillTypes(expr, ["Attack"])).toBe(false);

    // SkillConsumesPowerChargesOnUse AND (NOT SupportedByAbidingHex)
    const selfGuard = [
      "SkillConsumesPowerChargesOnUse",
      "SupportedByAbidingHex",
      "NOT",
      "AND",
    ];
    expect(
      matchesExcludeSkillTypes(selfGuard, ["SkillConsumesPowerChargesOnUse"]),
    ).toBe(true);
    expect(
      matchesExcludeSkillTypes(selfGuard, [
        "SkillConsumesPowerChargesOnUse",
        "SupportedByAbidingHex",
      ]),
    ).toBe(false);
    expect(matchesExcludeSkillTypes(selfGuard, ["AppliesCurse"])).toBe(false);
  });

  it("applies PoB2 implicit OR across multiple remaining stack entries", () => {
    // Multiple plain entries act as OR
    expect(
      matchesRequireSkillTypes(["DegenOnlySpellDamage", "DamageOverTime"], [
        "DamageOverTime",
      ]),
    ).toBe(true);
    expect(
      matchesRequireSkillTypes(["DegenOnlySpellDamage", "DamageOverTime"], [
        "Hit",
      ]),
    ).toBe(false);

    // Mixed plain entries + postfix sub-expression:
    // Aura OR UsedByProxy OR (HasUsageCondition AND NOT SupportedBySelf)
    const mixedExclude = [
      "Aura",
      "UsedByProxy",
      "HasUsageCondition",
      "SupportedBySelf",
      "NOT",
      "AND",
    ];
    expect(matchesExcludeSkillTypes(mixedExclude, ["Attack"])).toBe(false);
    expect(matchesExcludeSkillTypes(mixedExclude, ["UsedByProxy"])).toBe(true);
    expect(
      matchesExcludeSkillTypes(mixedExclude, ["HasUsageCondition"]),
    ).toBe(true);
    expect(
      matchesExcludeSkillTypes(mixedExclude, [
        "HasUsageCondition",
        "SupportedBySelf",
      ]),
    ).toBe(false);
    expect(
      matchesExcludeSkillTypes(mixedExclude, [
        "Aura",
        "HasUsageCondition",
        "SupportedBySelf",
      ]),
    ).toBe(true);
  });
});

describe("checkSupportCompatibility & validateSupportSetup (synthetic rules)", () => {
  const baseSkill: SkillCompatibilityInput = {
    skillTypes: ["Attack", "Melee", "Slam", "Hit"],
  };

  it("includes addSkillTypes of socketed supports when checking requirements", () => {
    const addsDuration = makeSyntheticSupport({
      id: "AddsDuration",
      requireSkillTypes: ["Attack"],
      addSkillTypes: ["Duration"],
    });
    const requiresDuration = makeSyntheticSupport({
      id: "RequiresDuration",
      requireSkillTypes: ["Duration"],
    });

    expect(isSupportCompatible(baseSkill, requiresDuration)).toBe(false);
    expect(
      isSupportCompatible(baseSkill, requiresDuration, [addsDuration]),
    ).toBe(true);
    expect(
      validateSupportSetup(baseSkill, [addsDuration, requiresDuration]).valid,
    ).toBe(true);
    expect(getEffectiveSkillTypes(baseSkill, [addsDuration]).has("Duration")).toBe(
      true,
    );
  });

  it("rejects a candidate whose addSkillTypes breaks an already-socketed support", () => {
    const slamOnly = makeSyntheticSupport({
      id: "SlamOnly",
      requireSkillTypes: ["Slam"],
      excludeSkillTypes: ["UsedByProxy"],
    });
    const turnsIntoProxy = makeSyntheticSupport({
      id: "ProxySupport",
      requireSkillTypes: ["Attack"],
      addSkillTypes: ["UsedByProxy"],
    });

    // ProxySupport fits the base skill on its own
    expect(isSupportCompatible(baseSkill, turnsIntoProxy)).toBe(true);

    // Adding ProxySupport when SlamOnly is already socketed breaks SlamOnly
    const forward = checkSupportCompatibility(baseSkill, turnsIntoProxy, [
      slamOnly,
    ]);
    expect(forward.compatible).toBe(false);
    expect(forward.reasons).toContain("breaksSocketedSupport");
    expect(forward.conflictingSupportIds).toEqual(["SlamOnly"]);

    // Adding SlamOnly when ProxySupport is already socketed is excluded directly
    const reverse = checkSupportCompatibility(baseSkill, slamOnly, [
      turnsIntoProxy,
    ]);
    expect(reverse.compatible).toBe(false);
    expect(reverse.reasons).toContain("excludedSkillType");

    // Full setup validation reports the conflict regardless of socket order
    const setup = validateSupportSetup(baseSkill, [slamOnly, turnsIntoProxy]);
    expect(setup.valid).toBe(false);
    expect(setup.issues).toEqual([
      {
        supportId: "SlamOnly",
        reasons: ["excludedSkillType"],
        conflictingSupportIds: ["ProxySupport"],
      },
    ]);
  });

  it("enforces mutual exclusivity within the same gemFamily and detects duplicates", () => {
    const tierOne = makeSyntheticSupport({
      id: "Aftershock1",
      gemFamily: "Aftershock",
      requireSkillTypes: ["Slam"],
    });
    const tierTwo = makeSyntheticSupport({
      id: "Aftershock2",
      gemFamily: "Aftershock",
      requireSkillTypes: ["Slam"],
    });

    const sameId = checkSupportCompatibility(baseSkill, tierOne, [tierOne]);
    expect(sameId.compatible).toBe(false);
    expect(sameId.reasons).toEqual(["alreadySocketed"]);

    const sameFamily = checkSupportCompatibility(baseSkill, tierTwo, [tierOne]);
    expect(sameFamily.compatible).toBe(false);
    expect(sameFamily.reasons).toEqual(["duplicateGemFamily"]);
    expect(sameFamily.conflictingSupportIds).toEqual(["Aftershock1"]);

    const setup = validateSupportSetup(baseSkill, [tierOne, tierTwo]);
    expect(setup.valid).toBe(false);
    expect(setup.issues).toHaveLength(2);
    expect(setup.issues[0]?.reasons).toEqual(["duplicateGemFamily"]);
  });
});

describe("matchesSupportFilter (isLineage & tier filters)", () => {
  const tier1Regular = { isLineage: false, tier: 1 };
  const tier3Regular = { isLineage: false, tier: 3 };
  const untieredRegular = { isLineage: false, tier: 0 };
  const lineageSupport = { isLineage: true, tier: 0 };

  it("filters by lineage mode independently", () => {
    expect(matchesSupportFilter(lineageSupport, { lineage: "include" })).toBe(
      true,
    );
    expect(matchesSupportFilter(lineageSupport, { lineage: "exclude" })).toBe(
      false,
    );
    expect(matchesSupportFilter(lineageSupport, { lineage: "only" })).toBe(
      true,
    );
    expect(matchesSupportFilter(tier1Regular, { lineage: "only" })).toBe(false);
    expect(matchesSupportFilter(tier1Regular, { lineage: "exclude" })).toBe(
      true,
    );
  });

  it("handles maxTier/minTier with includeUntiered defaulting to true", () => {
    // Default includeUntiered = true keeps regular untiered supports visible
    expect(matchesSupportFilter(tier1Regular, { maxTier: 2 })).toBe(true);
    expect(matchesSupportFilter(tier3Regular, { maxTier: 2 })).toBe(false);
    expect(matchesSupportFilter(untieredRegular, { maxTier: 2 })).toBe(true);

    // Beginner preset: exclude lineage + maxTier 2
    expect(
      matchesSupportFilter(lineageSupport, { lineage: "exclude", maxTier: 2 }),
    ).toBe(false);
    expect(
      matchesSupportFilter(untieredRegular, { lineage: "exclude", maxTier: 2 }),
    ).toBe(true);

    // Strict tier filter: exclude untiered (tier: 0)
    expect(
      matchesSupportFilter(untieredRegular, {
        maxTier: 2,
        includeUntiered: false,
      }),
    ).toBe(false);
    expect(
      matchesSupportFilter(tier1Regular, {
        minTier: 1,
        maxTier: 2,
        includeUntiered: false,
      }),
    ).toBe(true);
  });

  it("treats explicit tiers allow-list strictly unless includeUntiered is true", () => {
    expect(matchesSupportFilter(tier1Regular, { tiers: [1, 2] })).toBe(true);
    expect(matchesSupportFilter(tier3Regular, { tiers: [1, 2] })).toBe(false);
    expect(matchesSupportFilter(untieredRegular, { tiers: [1, 2] })).toBe(
      false,
    );
    expect(
      matchesSupportFilter(untieredRegular, {
        tiers: [1, 2],
        includeUntiered: true,
      }),
    ).toBe(true);
    expect(matchesSupportFilter(untieredRegular, { tiers: [0, 1] })).toBe(true);
  });
});

describe("real PoE 2 1.0 dataset compatibility", () => {
  const moltenCrash = requireSkill("MoltenCrash");
  const iceNova = requireSkill("IceNova");
  const bearMaul = requireSkill("BearMaul");
  const despair = requireSkill("Despair");
  const ancestralWarriorTotem = requireSkill("AncestralWarriorTotem");

  const aftershockOne = requireSupport("AftershockChanceSupport");
  const aftershockTwo = requireSupport("AftershockChanceSupportTwo");
  const tectonicSlams = requireSupport("SlamAftershocksSupport");
  const ancestralAid = requireSupport("AncestralAidSupport");
  const comboFinisher = requireSupport("ComboFinisherSupport");
  const abidingHex = requireSupport("AbidingHexSupport");

  it("matches Slam support Aftershock I on Molten Crash, but not on Ice Nova", () => {
    expect(isSupportCompatible(moltenCrash, aftershockOne)).toBe(true);

    const onIceNova = checkSupportCompatibility(iceNova, aftershockOne);
    expect(onIceNova.compatible).toBe(false);
    expect(onIceNova.reasons).toEqual(["missingRequiredSkillType"]);
  });

  it("enforces UsedByProxy exclusions on real supports", () => {
    const proxySlamSkill: SkillCompatibilityInput = {
      skillTypes: [...moltenCrash.skillTypes, "UsedByProxy"],
    };
    const result = checkSupportCompatibility(proxySlamSkill, aftershockOne);
    expect(result.compatible).toBe(false);
    expect(result.reasons).toEqual(["excludedSkillType"]);
  });

  it("enforces HasUsageCondition exclusions on native skills and across socketed supports", () => {
    // Ancestral Warrior Totem has Melee + HasUsageCondition natively -> Combo Finisher excluded
    const onTotem = checkSupportCompatibility(
      ancestralWarriorTotem,
      comboFinisher,
    );
    expect(onTotem.compatible).toBe(false);
    expect(onTotem.reasons).toEqual(["excludedSkillType"]);

    // Bear Maul has Strike + Melee -> both Ancestral Aid and Combo Finisher fit individually
    expect(isSupportCompatible(bearMaul, ancestralAid)).toBe(true);
    expect(isSupportCompatible(bearMaul, comboFinisher)).toBe(true);

    // Socketing both together fails because each adds HasUsageCondition
    const addComboSecond = checkSupportCompatibility(bearMaul, comboFinisher, [
      ancestralAid,
    ]);
    expect(addComboSecond.compatible).toBe(false);
    expect(addComboSecond.reasons).toContain("excludedSkillType");
    expect(addComboSecond.reasons).toContain("breaksSocketedSupport");
    expect(addComboSecond.conflictingSupportIds).toEqual([ancestralAid.id]);

    const setup = validateSupportSetup(bearMaul, [ancestralAid, comboFinisher]);
    expect(setup.valid).toBe(false);
    expect(setup.issues).toHaveLength(2);
  });

  it("supports Abiding Hex self-exclusion guard on Curse skills without self-conflict", () => {
    expect(isSupportCompatible(despair, abidingHex)).toBe(true);
    expect(validateSupportSetup(despair, [abidingHex]).valid).toBe(true);
  });

  it("groups Aftershock family on Molten Crash and enforces mutual exclusivity", () => {
    const groupsBefore = getCompatibleSupportGroups(
      moltenCrash,
      supportsDataset.supports,
    );
    const aftershockGroup = groupsBefore.find(
      (group) => group.gemFamily === "Aftershock",
    );
    expect(aftershockGroup).toBeDefined();
    // Tectonic Slams shares the Aftershock family but excludes CreatesFissure, which Molten Crash has
    expect(checkSupportCompatibility(moltenCrash, tectonicSlams)).toEqual({
      compatible: false,
      reasons: ["excludedSkillType"],
      conflictingSupportIds: [],
    });
    expect(aftershockGroup?.supports.map((s) => s.id)).toEqual([
      aftershockOne.id,
      aftershockTwo.id,
    ]);
    expect(aftershockGroup?.hasLineage).toBe(false);
    expect(aftershockGroup?.isLineageOnly).toBe(false);

    // Once Aftershock I is socketed, the entire Aftershock family is excluded by default
    const groupsAfter = getCompatibleSupportGroups(
      moltenCrash,
      supportsDataset.supports,
      { socketedSupports: [aftershockOne] },
    );
    expect(
      groupsAfter.find((group) => group.gemFamily === "Aftershock"),
    ).toBeUndefined();

    // With respectSocketedSupports: false, the family stays visible and marks socketedSupportId
    const groupsWithBadge = getCompatibleSupportGroups(
      moltenCrash,
      supportsDataset.supports,
      {
        socketedSupports: [aftershockOne],
        respectSocketedSupports: false,
      },
    );
    expect(
      groupsWithBadge.find((group) => group.gemFamily === "Aftershock")
        ?.socketedSupportId,
    ).toBe(aftershockOne.id);
  });

  it("separately marks and filters Lineage supports and tiers on Maul", () => {
    const allGroups = getCompatibleSupportGroups(
      bearMaul,
      supportsDataset.supports,
    );
    const rapidAttacks = allGroups.find(
      (group) => group.gemFamily === "Rapid Attacks",
    );
    expect(rapidAttacks).toBeDefined();
    expect(rapidAttacks?.hasLineage).toBe(true);
    expect(rapidAttacks?.isLineageOnly).toBe(false);
    // Regular tiers ascending -> untiered regular -> Lineage last
    expect(rapidAttacks?.supports.map((s) => s.name)).toEqual([
      "Rapid Attacks I",
      "Rapid Attacks II",
      "Frantic Rapid Attacks",
      "Rigwald's Ferocity",
    ]);

    // Excluding Lineage removes Rigwald's Ferocity while keeping regular supports
    const noLineageGroups = getCompatibleSupportGroups(
      bearMaul,
      supportsDataset.supports,
      { lineage: "exclude" },
    );
    const rapidNoLineage = noLineageGroups.find(
      (group) => group.gemFamily === "Rapid Attacks",
    );
    expect(rapidNoLineage?.hasLineage).toBe(false);
    expect(rapidNoLineage?.supports.every((s) => !s.isLineage)).toBe(true);

    // Lineage-only returns exclusively Lineage supports
    const lineageOnlySupports = getCompatibleSupports(
      bearMaul,
      supportsDataset.supports,
      { lineage: "only" },
    );
    expect(lineageOnlySupports.length).toBeGreaterThan(0);
    expect(lineageOnlySupports.every((s) => s.isLineage)).toBe(true);

    // Tier filter with includeUntiered: false strictly returns tiers 1..2
    const strictTier2 = getCompatibleSupports(
      bearMaul,
      supportsDataset.supports,
      { lineage: "exclude", maxTier: 2, includeUntiered: false },
    );
    expect(strictTier2.length).toBeGreaterThan(0);
    expect(
      strictTier2.every((s) => !s.isLineage && s.tier >= 1 && s.tier <= 2),
    ).toBe(true);
  });

  it("orders Roman numeral variants deterministically inside untiered gem families", () => {
    const bleedSupports = supportsDataset.supports.filter(
      (support) => support.gemFamily === "Bleed",
    );
    const [bleedGroup] = groupSupportsByFamily(bleedSupports);
    expect(bleedGroup?.supports.map((s) => s.name)).toEqual([
      "Bleed I",
      "Bleed II",
      "Bleed III",
      "Bleed IV",
    ]);
  });

  it("evaluates the full generated support pool deterministically across diverse skills", () => {
    for (const skill of [moltenCrash, iceNova, bearMaul, despair]) {
      const compatible = getCompatibleSupports(skill, supportsDataset.supports);
      const groups = getCompatibleSupportGroups(skill, supportsDataset.supports);

      expect(compatible.length).toBeGreaterThan(0);
      expect(groups.length).toBeGreaterThan(0);

      // Every compatible support appears in exactly one family group
      const flattenedCount = groups.reduce(
        (sum, group) => sum + group.supports.length,
        0,
      );
      expect(flattenedCount).toBe(compatible.length);
      expect(new Set(groups.map((g) => g.gemFamily)).size).toBe(groups.length);
    }
  });
});
