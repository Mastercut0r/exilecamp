import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  createEmptyBuildPlan,
  setSlotActiveSupports,
  SKILL_ROLES,
} from "./build-plan.js";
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

  it("setSlotActiveSupports creates a default variant when empty and updates existing active variant immutably", () => {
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

    const withFirstSupport = setSlotActiveSupports(
      basePlan,
      "slot-1",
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

    const updated = setSlotActiveSupports(withFirstSupport, "slot-1", [
      "RapidAttacksSupportTwo",
    ]);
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
});
