import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import { createEmptyBuildPlan, type BuildSkillSlot } from "./build-plan.js";
import {
  analyzeMacroCombos,
  describeSkillMechanicConsumption,
  describeSupportMechanicConsumption,
  describeSupportMechanicProduction,
  rankCompatibleSlotsForSupportFamily,
  suggestProducerSkillsForMechanics,
  suggestProducerSupportFamiliesForMechanics,
  type ComboCatalog,
} from "./combo-graph.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { isSupportCompatible } from "./support-compatibility.js";
import { formatWeaponRequirementSummary } from "./weapon-names.js";

const skillsDataset = rawSkillsData as unknown as GeneratedSkillsDataset;
const supportsDataset = rawSupportsData as unknown as GeneratedSupportsDataset;
const realCatalog: ComboCatalog = {
  skills: skillsDataset.skills,
  supports: supportsDataset.supports,
};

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
    skillTypes: ["Attack", "Hit"],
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
    gemFamily: overrides.gemFamily ?? overrides.id,
    tier: 1,
    isLineage: false,
    reqStr: 0,
    reqDex: 0,
    reqInt: 0,
    tags: ["support"],
    tagString: "Support",
    description: "",
    manaMultiplier: 120,
    requireSkillTypes: [],
    excludeSkillTypes: [],
    addSkillTypes: [],
    ignoreMinionTypes: false,
    constantStats: [],
    stats: [],
    intents: ["controlSynergy"],
    effects: [],
    drawbacks: [],
    addsProduces: [],
    addsConsumes: [],
    isCurated: false,
    ...overrides,
  };
}

describe("analyzeMacroCombos (synthetic unit tests)", () => {
  it("handles empty builds and unresolved/empty slots safely", () => {
    const emptyPlan = createEmptyBuildPlan({
      id: "b0",
      name: "Empty",
      className: "Druid",
      skillSlots: [
        { id: "slot-empty", role: "clear", variants: [] },
        {
          id: "slot-unknown",
          role: "payoff",
          skillId: "NonExistentSkill",
          variants: [],
        },
      ],
    });

    const result = analyzeMacroCombos(emptyPlan, { skills: [], supports: [] });
    expect(result.slots).toEqual([]);
    expect(result.links).toEqual([]);
    expect(result.activeSynergies).toEqual([]);
    expect(result.activeSynergyCount).toBe(0);
    expect(result.activeLinkCount).toBe(0);
    expect(result.gaps).toEqual([]);
    expect(result.coreGaps).toEqual([]);
    expect(result.optionalSynergies).toEqual([]);
    expect(result.unconsumedMechanics).toEqual([]);
    expect(result.activeEffects).toEqual([]);
    expect(result.unusedResources).toEqual([]);
    expect(result.producedMechanics).toEqual([]);
    expect(result.consumedMechanics).toEqual([]);
    expect(result.unresolvedSlotIds).toEqual(["slot-empty", "slot-unknown"]);
  });

  it("detects cross-slot producer -> consumer links and unconsumed mechanics", () => {
    const setupSkill = makeSkill({
      id: "SetupStrike",
      name: "Setup Strike",
      produces: ["Freeze", "Chill"],
    });
    const payoffSkill = makeSkill({
      id: "PayoffSlam",
      name: "Payoff Slam",
      consumes: ["Freeze"],
    });

    const plan = createEmptyBuildPlan({
      id: "b1",
      name: "Cold Loop",
      className: "Druid",
      skillSlots: [
        { id: "slot-setup", role: "setup", skillId: "SetupStrike", variants: [] },
        { id: "slot-payoff", role: "payoff", skillId: "PayoffSlam", variants: [] },
      ],
    });

    const result = analyzeMacroCombos(plan, {
      skills: [setupSkill, payoffSkill],
      supports: [],
    });

    expect(result.gaps).toEqual([]);
    expect(result.coreGaps).toEqual([]);
    expect(result.optionalSynergies).toEqual([]);
    expect(result.activeSynergies).toEqual(["Freeze"]);
    expect(result.activeSynergyCount).toBe(1);
    expect(result.activeLinkCount).toBe(1);
    expect(result.links).toHaveLength(1);
    expect(result.links[0]).toMatchObject({
      mechanic: "Freeze",
      producerSlotId: "slot-setup",
      producerSkillId: "SetupStrike",
      producerSources: [{ kind: "skill", skillId: "SetupStrike" }],
      consumerSlotId: "slot-payoff",
      consumerSkillId: "PayoffSlam",
      consumerSources: [{ kind: "skill", skillId: "PayoffSlam" }],
      consumerSeverity: "core",
      isSelfLink: false,
    });
    expect(result.links[0]?.consumerUsageSummary.en.length).toBeGreaterThan(0);
    expect(result.links[0]?.consumerUsageSummary.de?.length).toBeGreaterThan(0);
    expect(result.unconsumedMechanics).toHaveLength(1);
    expect(result.unconsumedMechanics[0]).toMatchObject({
      mechanic: "Chill",
      role: "standaloneEffect",
      producerSlotIds: ["slot-setup"],
      producers: [
        {
          slotId: "slot-setup",
          skillId: "SetupStrike",
          sources: [{ kind: "skill", skillId: "SetupStrike" }],
        },
      ],
    });
    expect(result.activeEffects.map((e) => e.mechanic)).toEqual(["Chill"]);
    expect(result.unusedResources).toEqual([]);
    expect(result.producedMechanics).toEqual(["Chill", "Freeze"]);
    expect(result.consumedMechanics).toEqual(["Freeze"]);
  });

  it("respects active support variants (addsProduces & addsConsumes) and deduplicates support IDs", () => {
    const basicAttack = makeSkill({
      id: "BasicSlash",
      name: "Basic Slash",
      skillTypes: ["Attack", "Melee", "Hit"],
    });
    const finisher = makeSkill({
      id: "ArmourShatter",
      name: "Armour Shatter",
      skillTypes: ["Attack", "Melee", "Hit"],
      consumes: ["ArmourBreak"],
    });
    const breakSupport = makeSupport({
      id: "BreakArmourSup",
      name: "Armour Breaker",
      requireSkillTypes: ["Attack"],
      addsProduces: ["ArmourBreak"],
    });
    const bitingSupport = makeSupport({
      id: "ConsumeFreezeSup",
      name: "Biting Support",
      requireSkillTypes: ["Attack"],
      addsConsumes: ["Freeze"],
    });

    const catalog: ComboCatalog = {
      skills: [basicAttack, finisher],
      supports: [breakSupport, bitingSupport],
    };

    const baseSlots: BuildSkillSlot[] = [
      {
        id: "slot-1",
        role: "setup",
        skillId: "BasicSlash",
        activeVariantId: "v-plain",
        variants: [
          { id: "v-plain", name: "Plain", supportIds: [] },
          {
            id: "v-break",
            name: "Armour Break",
            supportIds: ["BreakArmourSup", "BreakArmourSup", "UnknownSupport"],
          },
        ],
      },
      {
        id: "slot-2",
        role: "payoff",
        skillId: "ArmourShatter",
        activeVariantId: "v1",
        variants: [
          { id: "v1", name: "Freeze Payoff", supportIds: ["ConsumeFreezeSup"] },
        ],
      },
    ];

    // Variant "v-plain": ArmourBreak and Freeze are both missing.
    const plainAnalysis = analyzeMacroCombos(
      createEmptyBuildPlan({
        id: "b2",
        name: "Plain",
        className: "Warrior",
        skillSlots: baseSlots,
      }),
      catalog,
    );
    expect(plainAnalysis.links).toEqual([]);
    expect(plainAnalysis.gaps.map((m) => m.id)).toEqual([
      "ArmourBreak",
      "Freeze",
    ]);
    const freezeGap = plainAnalysis.gaps.find(
      (m) => m.id === "Freeze",
    );
    expect(freezeGap?.severity).toBe("core");
    expect(freezeGap?.consumers).toHaveLength(1);
    expect(freezeGap?.consumers[0]).toMatchObject({
      slotId: "slot-2",
      skillId: "ArmourShatter",
      sources: [{ kind: "support", supportId: "ConsumeFreezeSup" }],
      severity: "core",
    });
    expect(freezeGap?.consumers[0]?.usageSummary.en.length).toBeGreaterThan(0);

    // Switching activeVariantId to "v-break" closes ArmourBreak via support source.
    const switchedSlots = baseSlots.map((slot) =>
      slot.id === "slot-1" ? { ...slot, activeVariantId: "v-break" } : slot,
    );
    const activeAnalysis = analyzeMacroCombos(
      createEmptyBuildPlan({
        id: "b2",
        name: "Break",
        className: "Warrior",
        skillSlots: switchedSlots,
      }),
      catalog,
    );
    expect(activeAnalysis.links).toHaveLength(1);
    expect(activeAnalysis.links[0]).toMatchObject({
      mechanic: "ArmourBreak",
      producerSlotId: "slot-1",
      producerSkillId: "BasicSlash",
      producerSources: [{ kind: "support", supportId: "BreakArmourSup" }],
      consumerSlotId: "slot-2",
      consumerSkillId: "ArmourShatter",
      consumerSources: [{ kind: "skill", skillId: "ArmourShatter" }],
      consumerSeverity: "core",
      isSelfLink: false,
    });
    expect(activeAnalysis.gaps.map((m) => m.id)).toEqual([
      "Freeze",
    ]);
  });

  it("treats self-fulfilling slots as fulfilled links marked with isSelfLink: true", () => {
    const coldStrike = makeSkill({
      id: "ColdStrike",
      produces: ["Freeze"],
      skillTypes: ["Attack", "Cold", "Hit"],
    });
    const herald = makeSkill({
      id: "ColdHerald",
      consumes: ["Freeze"],
      skillTypes: ["Attack", "Cold", "Herald"],
    });
    const bitingSupport = makeSupport({
      id: "BitingSup",
      addsConsumes: ["Freeze"],
    });

    const plan = createEmptyBuildPlan({
      id: "b3",
      name: "Self Loop",
      className: "Druid",
      skillSlots: [
        {
          id: "slot-strike",
          role: "clear",
          skillId: "ColdStrike",
          activeVariantId: "v1",
          variants: [{ id: "v1", name: "Default", supportIds: ["BitingSup"] }],
        },
        {
          id: "slot-herald",
          role: "spirit",
          skillId: "ColdHerald",
          variants: [],
        },
      ],
    });

    const analysis = analyzeMacroCombos(plan, {
      skills: [coldStrike, herald],
      supports: [bitingSupport],
    });

    expect(analysis.gaps).toEqual([]);
    expect(analysis.unconsumedMechanics).toEqual([]);
    expect(analysis.links).toHaveLength(2);
    // Cross-slot link comes before self-link deterministically
    expect(analysis.links[0]).toMatchObject({
      mechanic: "Freeze",
      producerSlotId: "slot-strike",
      consumerSlotId: "slot-herald",
      isSelfLink: false,
    });
    expect(analysis.links[1]).toMatchObject({
      mechanic: "Freeze",
      producerSlotId: "slot-strike",
      consumerSlotId: "slot-strike",
      consumerSources: [{ kind: "support", supportId: "BitingSup" }],
      isSelfLink: true,
    });
  });

  it("prioritizes producer skills by focusTags without excluding off-profile skills", () => {
    const wolfFreezer = makeSkill({
      id: "WolfFreeze",
      name: "Wolf Freeze",
      tags: ["shapeshift", "cold", "wolf", "melee"],
      skillTypes: ["Shapeshift", "Cold", "Attack"],
      weaponRequirements: ["Talisman"],
      produces: ["Freeze"],
    });
    const coldSpell = makeSkill({
      id: "IceOrb",
      name: "Ice Orb",
      tags: ["cold", "spell"],
      skillTypes: ["Cold", "Spell"],
      produces: ["Freeze"],
    });
    const bowFreezer = makeSkill({
      id: "FrostArrow",
      name: "Frost Arrow",
      tags: ["bow", "attack"],
      skillTypes: ["Attack", "Projectile"],
      weaponRequirements: ["Bow"],
      produces: ["Freeze"],
    });

    const suggestions = suggestProducerSkillsForMechanics(
      ["Freeze"],
      [bowFreezer, coldSpell, wolfFreezer],
      { focusTags: ["Shapeshift", "Cold"] },
    );

    expect(suggestions.map((s) => s.skill.id)).toEqual([
      "WolfFreeze",
      "IceOrb",
      "FrostArrow",
    ]);
    expect(suggestions[0]).toMatchObject({
      matchedFocusTags: ["Shapeshift", "Cold"],
      profileScore: 2,
      matchesProfile: true,
    });
    expect(suggestions[1]).toMatchObject({
      matchedFocusTags: ["Cold"],
      profileScore: 1,
      matchesProfile: true,
    });
    expect(suggestions[2]).toMatchObject({
      matchedFocusTags: [],
      profileScore: 0,
      matchesProfile: false,
    });
  });

  it("filters support suggestions via RPN compatibility, gemFamily conflicts, and supportFilter", () => {
    const spellPayoff = makeSkill({
      id: "SpellPayoff",
      skillTypes: ["Spell", "Hit"],
      consumes: ["Shock"],
    });
    const attackUtility = makeSkill({
      id: "AttackUtil",
      skillTypes: ["Attack", "Melee", "Hit"],
    });

    const existingSameFamily = makeSupport({
      id: "ShockGenI",
      gemFamily: "ShockGen",
      requireSkillTypes: ["Attack"],
      addsProduces: [],
    });
    const attackShockSup = makeSupport({
      id: "ShockGenII",
      name: "Shock Gen II",
      gemFamily: "ShockGen", // conflicts with ShockGenI on attackUtility
      requireSkillTypes: ["Attack"],
      addsProduces: ["Shock"],
    });
    const spellShockSup = makeSupport({
      id: "ArcaneShockSup",
      name: "Arcane Shock",
      requireSkillTypes: ["Spell"],
      addsProduces: ["Shock"],
      tier: 2,
    });
    const lineageShockSup = makeSupport({
      id: "LineageShockSup",
      name: "Lineage Shock",
      requireSkillTypes: ["Spell"],
      addsProduces: ["Shock"],
      isLineage: true,
      tier: 0,
    });
    const meleeOnlyIncompatible = makeSupport({
      id: "WarcryShockSup",
      name: "Warcry Shock",
      requireSkillTypes: ["Warcry"],
      addsProduces: ["Shock"],
    });

    const plan = createEmptyBuildPlan({
      id: "b4",
      name: "Shock Test",
      className: "Sorceress",
      skillSlots: [
        { id: "slot-spell", role: "payoff", skillId: "SpellPayoff", variants: [] },
        {
          id: "slot-atk",
          role: "utility",
          skillId: "AttackUtil",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["ShockGenI"] },
          ],
        },
      ],
    });

    const catalog: ComboCatalog = {
      skills: [spellPayoff, attackUtility],
      supports: [
        existingSameFamily,
        attackShockSup,
        spellShockSup,
        lineageShockSup,
        meleeOnlyIncompatible,
      ],
    };

    const fullAnalysis = analyzeMacroCombos(plan, catalog);
    expect(fullAnalysis.gaps).toHaveLength(1);
    const shockSuggestions = fullAnalysis.gaps[0]?.suggestions.supports;
    // attackShockSup conflicts with gemFamily ShockGen on slot-atk and fails requireSkillTypes on slot-spell.
    // meleeOnlyIncompatible fails Warcry on both slots.
    // Regular support ranks ahead of Lineage support.
    expect(shockSuggestions?.map((s) => s.support.id)).toEqual([
      "ArcaneShockSup",
      "LineageShockSup",
    ]);
    expect(shockSuggestions?.[0]?.compatibleSlotIds).toEqual(["slot-spell"]);

    // Excluding lineage supports:
    const nonLineage = analyzeMacroCombos(plan, catalog, {
      supportFilter: { lineage: "exclude" },
    }).gaps[0]?.suggestions;
    expect(nonLineage?.supports.map((s) => s.support.id)).toEqual([
      "ArcaneShockSup",
    ]);

    // Disabling requireCompatibleSlot surfaces incompatible supports with empty compatibleSlotIds
    const allSupports = analyzeMacroCombos(plan, catalog, {
      requireCompatibleSlot: false,
    }).gaps[0]?.suggestions;
    const warcrySuggestion = allSupports?.supports.find(
      (s) => s.support.id === "WarcryShockSup",
    );
    expect(warcrySuggestion?.compatibleSlotIds).toEqual([]);
    const usedFamilySuggestion = allSupports?.supports.find(
      (s) => s.support.id === "ShockGenII",
    );
    expect(usedFamilySuggestion?.alreadyUsedInBuild).toBe(true);
  });

  it("ranks unused supports ahead of already-used supports and respects weapon tie-breaker", () => {
    const talismanPayoff = makeSkill({
      id: "TalismanSlam",
      weaponRequirements: ["Talisman"],
      skillTypes: ["Attack", "Melee", "Hit"],
      consumes: ["Rage"],
    });
    const talismanGen = makeSkill({
      id: "TalismanGen",
      name: "Zebra Talisman Gen",
      weaponRequirements: ["Talisman"],
      produces: ["Rage"],
    });
    const maceGen = makeSkill({
      id: "MaceGen",
      name: "Alpha Mace Gen",
      weaponRequirements: ["Two Hand Mace"],
      produces: ["Rage"],
    });

    const otherSlot = makeSkill({
      id: "UtilityAttack",
      skillTypes: ["Attack", "Hit"],
    });
    const alreadyUsedSup = makeSupport({
      id: "UsedRageSup",
      name: "Alpha Rage",
      gemFamily: "UsedRage",
      requireSkillTypes: ["Attack"],
      addsProduces: ["Rage"],
    });
    const unusedSup = makeSupport({
      id: "FreshRageSup",
      name: "Zebra Rage",
      gemFamily: "FreshRage",
      requireSkillTypes: ["Attack"],
      addsProduces: ["Rage"],
    });

    // Notice UsedRageSup is socketed on slot-util, but still compatible with slot-payoff
    // Wait: if UsedRageSup adds Rage, Rage wouldn't be missing; so use a same-family non-Rage support on slot-util
    const sameFamilyNonRage = makeSupport({
      id: "UsedRageSupZero",
      gemFamily: "UsedRage",
      requireSkillTypes: ["Attack"],
      addsProduces: [],
    });

    const plan = createEmptyBuildPlan({
      id: "b-rank",
      name: "Ranking",
      className: "Druid",
      focusTags: [],
      skillSlots: [
        { id: "slot-payoff", role: "payoff", skillId: "TalismanSlam", variants: [] },
        {
          id: "slot-util",
          role: "utility",
          skillId: "UtilityAttack",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["UsedRageSupZero"] },
          ],
        },
      ],
    });

    const analysis = analyzeMacroCombos(plan, {
      skills: [talismanPayoff, otherSlot, maceGen, talismanGen],
      supports: [sameFamilyNonRage, alreadyUsedSup, unusedSup],
    });

    const gap = analysis.gaps[0];
    expect(gap?.id).toBe("Rage");
    // Even with empty focusTags, TalismanGen beats Alpha Mace Gen via weapon overlap tie-breaker
    expect(gap?.suggestions.skills.map((s) => s.skill.id)).toEqual([
      "TalismanGen",
      "MaceGen",
    ]);
    // FreshRageSup ranks ahead of UsedRageSup because UsedRage family is already used in build
    expect(gap?.suggestions.supports.map((s) => s.support.id)).toEqual([
      "FreshRageSup",
      "UsedRageSup",
    ]);
    expect(gap?.suggestions.supports[0]?.alreadyUsedInBuild).toBe(false);
    expect(gap?.suggestions.supports[1]?.alreadyUsedInBuild).toBe(true);
    expect(gap?.suggestions.supports[1]?.compatibleSlotIds).toEqual([
      "slot-payoff",
    ]);
  });

  it("produces deterministic output regardless of catalog array order", () => {
    const s1 = makeSkill({ id: "SkillA", name: "Alpha", produces: ["Rage"] });
    const s2 = makeSkill({ id: "SkillB", name: "Beta", produces: ["Rage"] });
    const s3 = makeSkill({ id: "SkillC", name: "Gamma", consumes: ["Rage"] });
    const sup1 = makeSupport({
      id: "SupA",
      name: "Rage Alpha",
      addsProduces: ["Rage"],
    });
    const sup2 = makeSupport({
      id: "SupB",
      name: "Rage Beta",
      addsProduces: ["Rage"],
    });

    const plan = createEmptyBuildPlan({
      id: "b5",
      name: "Determinism",
      className: "Druid",
      skillSlots: [
        { id: "slot-1", role: "payoff", skillId: "SkillC", variants: [] },
      ],
    });

    const forward = analyzeMacroCombos(plan, {
      skills: [s1, s2, s3],
      supports: [sup1, sup2],
    });
    const reversed = analyzeMacroCombos(plan, {
      skills: [s3, s2, s1],
      supports: [sup2, sup1],
    });

    expect(reversed).toEqual(forward);
  });
});

describe("analyzeMacroCombos (real generated PoB2 dataset)", () => {
  it("recognizes the Druid Bear Rage loop and suggests Bear generators when missing", () => {
    const completeBearPlan = createEmptyBuildPlan({
      id: "druid-bear-1",
      name: "Bear Slam",
      className: "Druid",
      focusTags: ["Shapeshift", "Bear", "Melee"],
      skillSlots: [
        { id: "slot-gen", role: "setup", skillId: "BearMaul", variants: [] },
        { id: "slot-payoff", role: "payoff", skillId: "MoltenCrash", variants: [] },
      ],
    });

    const complete = analyzeMacroCombos(completeBearPlan, realCatalog);
    expect(complete.unresolvedSlotIds).toEqual([]);
    expect(complete.gaps).toEqual([]);
    expect(complete.coreGaps).toEqual([]);
    expect(complete.optionalSynergies).toEqual([]);
    expect(complete.activeSynergies).toEqual(["Rage"]);
    expect(complete.activeSynergyCount).toBe(1);
    expect(complete.activeLinkCount).toBe(1);
    expect(complete.links).toHaveLength(1);
    expect(complete.links[0]).toMatchObject({
      mechanic: "Rage",
      producerSlotId: "slot-gen",
      producerSkillId: "BearMaul",
      producerSources: [{ kind: "skill", skillId: "BearMaul" }],
      consumerSlotId: "slot-payoff",
      consumerSkillId: "MoltenCrash",
      consumerSources: [{ kind: "skill", skillId: "MoltenCrash" }],
      consumerSeverity: "core",
      isSelfLink: false,
    });

    // Payoff-first build (1 slot only): MoltenCrash without a Rage generator
    const incompleteBearPlan = createEmptyBuildPlan({
      id: "druid-bear-2",
      name: "Bear Slam (No Generator)",
      className: "Druid",
      focusTags: ["Shapeshift", "Bear"],
      skillSlots: [
        { id: "slot-payoff", role: "payoff", skillId: "MoltenCrash", variants: [] },
      ],
    });

    const incomplete = analyzeMacroCombos(incompleteBearPlan, realCatalog);
    expect(incomplete.links).toEqual([]);
    expect(incomplete.gaps).toHaveLength(1);

    const rageGap = incomplete.gaps[0];
    expect(rageGap?.id).toBe("Rage");
    expect(rageGap?.consumerSlotIds).toEqual(["slot-payoff"]);

    // Top skill suggestions match both Shapeshift & Bear focusTags
    const topSkillIds = rageGap?.suggestions.skills.slice(0, 5).map((s) => s.skill.id) ?? [];
    expect(topSkillIds).toContain("BearMaul");
    expect(topSkillIds).toContain("FerociousRoar");
    const bearMaulSuggestion = rageGap?.suggestions.skills.find(
      (s) => s.skill.id === "BearMaul",
    );
    expect(bearMaulSuggestion?.matchedFocusTags).toEqual(["Shapeshift", "Bear"]);
    expect(bearMaulSuggestion?.matchesProfile).toBe(true);

    // Off-profile Rage generators are still included (never hard-excluded)
    expect(
      rageGap?.suggestions.skills.some((s) => !s.matchesProfile),
    ).toBe(true);

    // Support suggestions include Rage I and every suggested support is RPN-compatible
    const suggestedSupports = rageGap?.suggestions.supports ?? [];
    expect(suggestedSupports.some((s) => s.support.id === "RageSupport")).toBe(true);
    const moltenCrashSlot = incomplete.slots[0];
    expect(moltenCrashSlot).toBeDefined();
    for (const entry of suggestedSupports) {
      expect(entry.compatibleSlotIds).toContain("slot-payoff");
      expect(
        isSupportCompatible(
          moltenCrashSlot!.skill,
          entry.support,
          moltenCrashSlot!.activeSupports,
        ),
      ).toBe(true);
    }

    // Socketing RageSupport into MoltenCrash closes the gap via self-link
    const selfSuppliedPlan = createEmptyBuildPlan({
      id: "druid-bear-3",
      name: "Self-Sustained Slam",
      className: "Druid",
      focusTags: ["Shapeshift", "Bear"],
      skillSlots: [
        {
          id: "slot-payoff",
          role: "payoff",
          skillId: "MoltenCrash",
          activeVariantId: "v-rage",
          variants: [
            { id: "v-rage", name: "With Rage", supportIds: ["RageSupport"] },
          ],
        },
      ],
    });
    const selfSupplied = analyzeMacroCombos(selfSuppliedPlan, realCatalog);
    expect(selfSupplied.gaps).toEqual([]);
    expect(selfSupplied.links).toHaveLength(1);
    expect(selfSupplied.links[0]).toMatchObject({
      mechanic: "Rage",
      producerSlotId: "slot-payoff",
      producerSkillId: "MoltenCrash",
      producerSources: [{ kind: "support", supportId: "RageSupport" }],
      consumerSlotId: "slot-payoff",
      consumerSkillId: "MoltenCrash",
      consumerSources: [{ kind: "skill", skillId: "MoltenCrash" }],
      consumerSeverity: "core",
      isSelfLink: true,
    });
  });

  it("handles Druid Wolf Cold/Freeze setup, Biting Frost support, and Herald of Ice", () => {
    const missingFreezePlan = createEmptyBuildPlan({
      id: "druid-wolf-1",
      name: "Wolf Cold",
      className: "Druid",
      focusTags: ["Shapeshift", "Cold"],
      skillSlots: [
        { id: "slot-herald", role: "spirit", skillId: "HeraldOfIce", variants: [] },
      ],
    });

    const missing = analyzeMacroCombos(missingFreezePlan, realCatalog);
    expect(missing.gaps.map((m) => m.id)).toEqual(["Freeze"]);
    const freezeGap = missing.gaps[0];
    const topFiveSkills =
      freezeGap?.suggestions.skills.slice(0, 5).map((s) => s.skill.id) ?? [];
    expect(topFiveSkills).toContain("LunarAssault");
    expect(topFiveSkills).toContain("WolfArcticHowl");

    // Adding LunarAssault with BitingFrostSupport closes Freeze for HeraldOfIce AND self-links
    const fullWolfPlan = createEmptyBuildPlan({
      id: "druid-wolf-2",
      name: "Wolf Cold Complete",
      className: "Druid",
      focusTags: ["Shapeshift", "Cold"],
      skillSlots: [
        {
          id: "slot-wolf",
          role: "clear",
          skillId: "LunarAssault",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Freeze Burst", supportIds: ["BitingFrostSupport"] },
          ],
        },
        { id: "slot-herald", role: "spirit", skillId: "HeraldOfIce", variants: [] },
      ],
    });

    const full = analyzeMacroCombos(fullWolfPlan, realCatalog);
    expect(full.gaps).toEqual([]);
    expect(full.activeSynergies).toEqual(["Freeze"]);
    expect(full.activeSynergyCount).toBe(1);
    expect(full.activeLinkCount).toBe(2);
    expect(full.links).toHaveLength(2);
    expect(full.links[0]).toMatchObject({
      mechanic: "Freeze",
      producerSlotId: "slot-wolf",
      producerSkillId: "LunarAssault",
      producerSources: [{ kind: "skill", skillId: "LunarAssault" }],
      consumerSlotId: "slot-herald",
      consumerSkillId: "HeraldOfIce",
      consumerSources: [{ kind: "skill", skillId: "HeraldOfIce" }],
      consumerSeverity: "core",
      isSelfLink: false,
    });
    expect(full.links[1]).toMatchObject({
      mechanic: "Freeze",
      producerSlotId: "slot-wolf",
      producerSkillId: "LunarAssault",
      producerSources: [{ kind: "skill", skillId: "LunarAssault" }],
      consumerSlotId: "slot-wolf",
      consumerSkillId: "LunarAssault",
      consumerSources: [{ kind: "support", supportId: "BitingFrostSupport" }],
      consumerSeverity: "core",
      isSelfLink: true,
    });
    expect(full.unconsumedMechanics.map((u) => u.mechanic)).toEqual(["Chill"]);
    expect(full.activeEffects.map((u) => u.mechanic)).toEqual(["Chill"]);
    expect(full.unusedResources).toEqual([]);
  });

  it("handles Wyvern PowerCharge loop and Frost Bomb -> Ice Nova Infusion loop", () => {
    const wyvernPlan = createEmptyBuildPlan({
      id: "druid-wyvern",
      name: "Wyvern Barrage",
      className: "Druid",
      focusTags: ["Shapeshift", "Wyvern"],
      skillSlots: [
        { id: "slot-devour", role: "setup", skillId: "WyvernDevour", variants: [] },
        { id: "slot-oil", role: "payoff", skillId: "OilBarrage", variants: [] },
      ],
    });
    const wyvern = analyzeMacroCombos(wyvernPlan, realCatalog);
    expect(wyvern.links).toHaveLength(1);
    expect(wyvern.links[0]).toMatchObject({
      mechanic: "PowerCharge",
      producerSlotId: "slot-devour",
      producerSkillId: "WyvernDevour",
      producerSources: [{ kind: "skill", skillId: "WyvernDevour" }],
      consumerSlotId: "slot-oil",
      consumerSkillId: "OilBarrage",
      consumerSources: [{ kind: "skill", skillId: "OilBarrage" }],
      consumerSeverity: "optional",
      isSelfLink: false,
    });
    // WyvernDevour consumes Corpse, which is not yet produced by a skill in the build
    expect(wyvern.gaps.map((m) => m.id)).toEqual(["Corpse"]);
    expect(wyvern.coreGaps.map((m) => m.id)).toEqual(["Corpse"]);
    expect(wyvern.optionalSynergies).toEqual([]);

    const coldSpellPlan = createEmptyBuildPlan({
      id: "cold-spell",
      name: "Cold Spell",
      className: "Sorceress",
      focusTags: ["Cold", "Spell"],
      skillSlots: [
        { id: "slot-orb", role: "setup", skillId: "FrostBomb", variants: [] },
        { id: "slot-nova", role: "payoff", skillId: "IceNova", variants: [] },
      ],
    });
    const coldSpell = analyzeMacroCombos(coldSpellPlan, realCatalog);
    expect(coldSpell.gaps).toEqual([]);
    expect(coldSpell.links.map((l) => l.mechanic)).toEqual(["Infusion"]);
    expect(coldSpell.unconsumedMechanics.map((u) => u.mechanic)).toEqual([
      "Exposure",
    ]);
    expect(coldSpell.activeEffects.map((u) => u.mechanic)).toEqual([
      "Exposure",
    ]);
    expect(coldSpell.unusedResources).toEqual([]);
  });

  it("analyzes the PO Werwolf reference build cleanly (optional EnduranceCharge, active effects, 1 Freeze synergy)", () => {
    const werwolfPlan = createEmptyBuildPlan({
      id: "po-werwolf-ref",
      name: "PO Werwolf Reference",
      className: "Druid",
      focusTags: ["Shapeshift", "Cold", "Melee"],
      skillSlots: [
        {
          id: "slot-lunar",
          role: "utility",
          skillId: "LunarAssault",
          activeVariantId: "v1",
          variants: [
            {
              id: "v1",
              name: "Default",
              supportIds: ["LastingFrostSupport", "ColdExposureSupport"],
            },
          ],
        },
        {
          id: "slot-howl",
          role: "setup",
          skillId: "WolfArcticHowl",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["LastingFrostSupport"] },
          ],
        },
        {
          id: "slot-shred",
          role: "payoff",
          skillId: "WolfShred",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["RageSupport"] },
          ],
        },
        {
          id: "slot-pounce",
          role: "utility",
          skillId: "WolfPounce",
          variants: [],
        },
        {
          id: "slot-herald",
          role: "payoff",
          skillId: "HeraldOfIce",
          variants: [],
        },
        {
          id: "slot-cross",
          role: "payoff",
          skillId: "WolfCrossSlash",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["BitingFrostSupport"] },
          ],
        },
      ],
    });

    const analysis = analyzeMacroCombos(werwolfPlan, realCatalog);
    expect(analysis.unresolvedSlotIds).toEqual([]);

    // 1) Active synergy counting:
    //    - Freeze: 2 producers (LunarAssault, WolfArcticHowl) x 3 consumers (WolfShred, HeraldOfIce, WolfCrossSlash[BitingFrost]) = 6 links
    //    - Mark: 1 producer (WolfPounce) x 1 consumer (WolfCrossSlash) = 1 link
    //    => 7 total links, 2 unique active synergies
    expect(analysis.links).toHaveLength(7);
    expect(analysis.activeLinkCount).toBe(7);
    expect(analysis.activeSynergies).toEqual(["Freeze", "Mark"]);
    expect(analysis.activeSynergyCount).toBe(2);

    // Deep Freeze & Cold Exposure must NOT be attributed as Freeze producers on Lunar Assault / Arctic Howl
    const lunarSlot = analysis.slots.find((s) => s.slotId === "slot-lunar");
    const lunarFreeze = lunarSlot?.produces.find((p) => p.mechanic === "Freeze");
    expect(lunarFreeze?.sources).toEqual([
      { kind: "skill", skillId: "LunarAssault" },
    ]);
    const lunarExposure = lunarSlot?.produces.find(
      (p) => p.mechanic === "Exposure",
    );
    expect(lunarExposure?.sources).toEqual([
      { kind: "support", supportId: "ColdExposureSupport" },
    ]);

    const howlSlot = analysis.slots.find((s) => s.slotId === "slot-howl");
    const howlFreeze = howlSlot?.produces.find((p) => p.mechanic === "Freeze");
    expect(howlFreeze?.sources).toEqual([
      { kind: "skill", skillId: "WolfArcticHowl" },
    ]);

    // Consumer why-summaries on Freeze & Mark links
    const heraldLink = analysis.links.find(
      (link) =>
        link.mechanic === "Freeze" && link.consumerSkillId === "HeraldOfIce",
    );
    expect(heraldLink?.consumerSeverity).toBe("core");
    expect(heraldLink?.consumerUsageSummary.en).toMatch(/icy explosion/i);
    expect(heraldLink?.consumerUsageSummary.de).toMatch(/Eis-Explosion/i);

    const shredLink = analysis.links.find(
      (link) =>
        link.mechanic === "Freeze" && link.consumerSkillId === "WolfShred",
    );
    expect(shredLink?.consumerSeverity).toBe("core");
    expect(shredLink?.consumerUsageSummary.en).toMatch(/Ice Fragments/i);
    expect(shredLink?.consumerUsageSummary.de).toMatch(/Ice Fragments/i);

    const bitingFrostLink = analysis.links.find(
      (link) =>
        link.mechanic === "Freeze" && link.consumerSkillId === "WolfCrossSlash",
    );
    expect(bitingFrostLink?.consumerSeverity).toBe("core");
    expect(bitingFrostLink?.consumerUsageSummary.en).toMatch(/\+40% more Damage/i);
    expect(bitingFrostLink?.consumerUsageSummary.de).toMatch(/\+40 % More Damage/i);

    const crossSlashMarkLink = analysis.links.find(
      (link) =>
        link.mechanic === "Mark" && link.consumerSkillId === "WolfCrossSlash",
    );
    expect(crossSlashMarkLink?.producerSkillId).toBe("WolfPounce");
    expect(crossSlashMarkLink?.consumerSeverity).toBe("core");
    expect(crossSlashMarkLink?.consumerUsageSummary.en).toMatch(/shockwave/i);
    expect(crossSlashMarkLink?.consumerUsageSummary.de).toMatch(/Schockwelle/i);

    // 2) Arctic Howl + EnduranceCharge is an optional synergy, NOT a core setup gap
    expect(analysis.coreGaps).toEqual([]);
    expect(analysis.optionalSynergies.map((g) => g.id)).toEqual([
      "EnduranceCharge",
    ]);
    expect(analysis.gaps.map((g) => g.id)).toEqual([
      "EnduranceCharge",
    ]);

    const enduranceOpt = analysis.optionalSynergies[0];
    expect(enduranceOpt?.severity).toBe("optional");
    expect(enduranceOpt?.consumers).toHaveLength(1);
    expect(enduranceOpt?.consumers[0]?.skillId).toBe("WolfArcticHowl");
    expect(enduranceOpt?.consumers[0]?.severity).toBe("optional");
    expect(enduranceOpt?.consumers[0]?.usageSummary.en).toMatch(/bypass cooldown/i);
    expect(enduranceOpt?.consumers[0]?.usageSummary.de).toMatch(
      /Cooldown.*überspringen.*funktioniert aber auch ohne/i,
    );

    // 3) Chill, Empower, Exposure, Rage are active effects (never "unused combo resources")
    expect(analysis.activeEffects.map((e) => e.mechanic)).toEqual([
      "Chill",
      "Empower",
      "Exposure",
      "Rage",
    ]);
    for (const effect of analysis.activeEffects) {
      expect(effect.role === "standaloneEffect" || effect.role === "hybridResource").toBe(
        true,
      );
      expect(effect.summary.en.length).toBeGreaterThan(10);
      expect(effect.summary.de?.length ?? 0).toBeGreaterThan(10);
    }

    // Mark from Pounce is now consumed by Cross Slash -> zero unused comboPayoff resources
    expect(analysis.unusedResources).toEqual([]);
  });

  it("distinguishes optional Warcry EnduranceCharge cooldown bypasses from hard Totem charge requirements", () => {
    const optionalEnduranceSkillIds = [
      "WolfArcticHowl",
      "FortifyingCry",
      "InfernallCry",
      "Intimidate",
      "SeismicCry",
      "AncestralCry",
    ];
    const coreEnduranceSkillIds = ["AncestralWarriorTotem", "MetaSpellTotem"];

    const skillsById = new Map(realCatalog.skills.map((s) => [s.id, s]));

    for (const skillId of optionalEnduranceSkillIds) {
      const skill = skillsById.get(skillId);
      expect(skill, `Missing skill ${skillId}`).toBeDefined();
      const explanation = describeSkillMechanicConsumption(
        skill!,
        "EnduranceCharge",
      );
      expect(explanation.severity, skillId).toBe("optional");
      expect(explanation.usageSummary.en).toMatch(/bypass cooldown/i);
      expect(explanation.usageSummary.de).toMatch(/Cooldown/i);
    }

    for (const skillId of coreEnduranceSkillIds) {
      const skill = skillsById.get(skillId);
      expect(skill, `Missing skill ${skillId}`).toBeDefined();
      const explanation = describeSkillMechanicConsumption(
        skill!,
        "EnduranceCharge",
      );
      expect(explanation.severity, skillId).toBe("core");
      expect(explanation.usageSummary.en).toMatch(/Totem/i);
      expect(explanation.usageSummary.de).toMatch(/Totem/i);
    }

    // Mixed build with both Arctic Howl (optional) and Ancestral Warrior Totem (core):
    // overall EnduranceCharge gap escalates to core, while per-slot severities remain accurate.
    const mixedPlan = createEmptyBuildPlan({
      id: "mixed-endurance",
      name: "Mixed Endurance",
      className: "Warrior",
      skillSlots: [
        { id: "slot-howl", role: "setup", skillId: "WolfArcticHowl", variants: [] },
        {
          id: "slot-totem",
          role: "payoff",
          skillId: "AncestralWarriorTotem",
          variants: [],
        },
      ],
    });
    const mixedAnalysis = analyzeMacroCombos(mixedPlan, realCatalog);
    expect(mixedAnalysis.coreGaps.map((g) => g.id)).toEqual([
      "EnduranceCharge",
    ]);
    expect(mixedAnalysis.optionalSynergies).toEqual([]);

    const gap = mixedAnalysis.coreGaps[0];
    expect(gap?.severity).toBe("core");
    const howlConsumer = gap?.consumers.find((c) => c.slotId === "slot-howl");
    const totemConsumer = gap?.consumers.find((c) => c.slotId === "slot-totem");
    expect(howlConsumer?.severity).toBe("optional");
    expect(totemConsumer?.severity).toBe("core");
  });

  it("misses nothing if one of several effects is there (#372)", () => {
    const missing = (...skillIds: string[]) =>
      analyzeMacroCombos(
        {
          focusTags: [],
          skillSlots: skillIds.map((skillId) => ({
            id: `slot-${skillId}`,
            role: "setup",
            skillId,
            variants: [],
          })),
        },
        realCatalog,
      );
    const open = missing("CombatFrenzy");
    // Without any of them the skill does nothing, so this is no optional bonus.
    expect(open.coreGaps).toHaveLength(1);
    const served = missing("CombatFrenzy", "WaveOfFrost");
    expect(served.gaps).toEqual([]);
    expect(served.activeSynergies).toEqual(["Freeze"]);
  });

  describe("resources from allocated passives (#406)", () => {
    const passives = [
      { id: 7, name: "Later", stats: ["Gain 1 Rage on Melee Hit"] },
      { id: 9, name: "Hurt", stats: ["Gain 2 Rage when Hit by an Enemy"] },
    ];
    const attack = makeSkill({ id: "attack", skillTypes: ["Attack", "Hit", "Melee"] });
    const needsRage = makeSkill({ id: "needs", skillTypes: ["Buff"], consumes: ["Rage"] });
    const source = makeSkill({ id: "source", skillTypes: ["Buff"], produces: ["Rage"] });
    const analyze = (skillIds: readonly string[], importedNodeIds: readonly number[]) => {
      const plan = createEmptyBuildPlan({ id: "b", name: "b", className: "Druid" });
      return analyzeMacroCombos(
        {
          ...plan,
          meta: { ...plan.meta, importedNodeIds: [...importedNodeIds] },
          skillSlots: skillIds.map((skillId) => ({
            id: skillId,
            role: "clear" as const,
            skillId,
            variants: [],
          })),
        },
        { skills: [attack, needsRage, source], supports: [], passives },
      );
    };

    it("close the gap, count as a synergy and name the passive", () => {
      const result = analyze(["attack", "needs"], [7]);
      expect(result.gaps).toEqual([]);
      expect(result.missingMechanics).toEqual([]);
      expect(result.activeSynergies).toEqual(["Rage"]);
      expect(result.producedMechanics).toEqual(["Rage"]);
      expect(result.passiveLinks).toMatchObject([
        { id: "Rage", mechanic: "Rage", passive: { id: 7, trigger: "melee" }, consumers: [{ slotId: "needs" }] },
      ]);
      // Being hit needs no skill of the build.
      expect(analyze(["needs"], [9]).passiveLinks).toMatchObject([{ passive: { id: 9 } }]);
    });

    it("leave the gap open without the passive or its trigger", () => {
      for (const result of [analyze(["attack", "needs"], []), analyze(["needs"], [7])]) {
        expect(result.gaps.map(({ id }) => id)).toEqual(["Rage"]);
        expect(result.missingMechanics).toEqual(["Rage"]);
        expect(result.passiveLinks).toEqual([]);
        expect(result.activeSynergies).toEqual([]);
      }
    });

    it("stay in the background if a skill is the source or nothing needs them", () => {
      const supplied = analyze(["attack", "needs", "source"], [7]);
      expect(supplied.links).toHaveLength(1);
      expect(supplied.passiveLinks).toEqual([]);
      const unused = analyze(["attack"], [7]);
      expect(unused.activeSynergies).toEqual([]);
      expect(unused.activeEffects).toEqual([]);
    });
  });

  describe("equally good effects (#374)", () => {
    const analyze = (
      skillSlots: readonly (string | readonly [skillId: string, supportId: string])[],
      options: Parameters<typeof analyzeMacroCombos>[2] = {},
    ) =>
      analyzeMacroCombos(
        {
          focusTags: [],
          skillSlots: skillSlots.map((entry) => {
            const [skillId, supportId] = typeof entry === "string" ? [entry] : entry;
            return {
              id: `slot-${skillId}`,
              role: "setup",
              skillId,
              variants: supportId ? [{ id: "v", name: "", supportIds: [supportId] }] : [],
            };
          }),
        },
        realCatalog,
        options,
      );
    const names = ({ coreGaps }: ReturnType<typeof analyze>) =>
      coreGaps.map(({ mechanics }) => mechanics);

    it("are one gap, and every one of them closes it", () => {
      const open = analyze(["CombatFrenzy"]);
      expect(open.gaps).toMatchObject([
        {
          id: "Electrocute-Freeze-Pin",
          mechanics: ["Electrocute", "Freeze", "Pin"],
          severity: "core",
          consumerSlotIds: ["slot-CombatFrenzy"],
          consumers: [
            {
              sources: [{ kind: "skill", skillId: "CombatFrenzy" }],
              usageSummary: {
                en: "Reacts to Electrocute, Freeze, or Pin on enemies. One of these effects is enough.",
              },
            },
          ],
        },
      ]);
      expect(open.missingMechanics).toEqual(["Electrocute", "Freeze", "Pin"]);
    });

    it("are one gap for two skills with the same choice", () => {
      const open = analyze(["SiphonElements", "ElementalInvocation"]);
      expect(names(open)).toEqual([["Freeze", "Ignite", "Shock"]]);
      expect(open.coreGaps[0]?.consumerSlotIds).toEqual([
        "slot-SiphonElements",
        "slot-ElementalInvocation",
      ]);
    });

    it("keep an own gap for a skill or support that insists on one of them", () => {
      expect(names(analyze(["CombatFrenzy", "HeraldOfIce"]))).toEqual([
        ["Electrocute", "Freeze", "Pin"],
        ["Freeze"],
      ]);
      const withSupport = analyze([["CombatFrenzy", "BitingFrostSupport"]]);
      expect(names(withSupport)).toEqual([["Electrocute", "Freeze", "Pin"], ["Freeze"]]);
      // The skill itself can do without Freeze, so only the support is named there.
      expect(withSupport.coreGaps[1]?.consumers[0]?.sources).toEqual([
        { kind: "support", supportId: "BitingFrostSupport" },
      ]);
    });

    it("all get a suggestion, even with a tight limit", () => {
      const limits = { maxSkillSuggestions: 6, maxSupportSuggestions: 5 };
      for (const skillId of ["CombatFrenzy", "SiphonElements", "StarbornOnslaught"]) {
        const findGap = (options = {}) =>
          analyze([skillId, "FuriousSlam"], options).gaps.find(
            ({ mechanics }) => mechanics.length > 1,
          )!;
        const gap = findGap(limits);
        const unlimited = findGap();
        expect(gap.suggestions.skills.length).toBeLessThanOrEqual(6);
        expect(gap.suggestions.supportFamilies.length).toBeLessThanOrEqual(5);
        for (const mechanic of gap.mechanics) {
          for (const list of ["compatibleSkills", "weaponSwapSkills"] as const) {
            const offers = (entries: typeof gap.suggestions.skills) =>
              entries.some(({ skill }) => skill.produces.includes(mechanic));
            expect(offers(gap.suggestions[list])).toBe(offers(unlimited.suggestions[list]));
          }
          const supported = (families: typeof gap.suggestions.supportFamilies) =>
            families.some(({ variants }) =>
              variants.some(({ support }) => support.addsProduces.includes(mechanic)),
            );
          expect(supported(gap.suggestions.supportFamilies)).toBe(
            supported(unlimited.suggestions.supportFamilies),
          );
        }
      }
    });
  });

  it("does not claim that a skill consumes what it only reacts to (#372)", () => {
    const describeFor = (skillId: string, mechanic: MechanicTag) =>
      describeSkillMechanicConsumption(
        skillsDataset.skills.find(({ id }) => id === skillId)!,
        mechanic,
      );
    expect(describeFor("CombatFrenzy", "Freeze").alternatives).toEqual(["Electrocute", "Pin"]);
    expect(describeFor("AscendancyMomentOfVulnerability", "Freeze").usageSummary.en).toBe(
      "Exploits enemies Primed for Electrocute, Freeze, or Stun. One of these effects is enough.",
    );
    expect(describeFor("ShockAndAwe", "Shock")).toMatchObject({
      severity: "core",
      usageSummary: { en: "Reacts to Shock on enemies without consuming it." },
    });
  });

  it("classifies 'if possible' Infusion / Rage / FrenzyCharge enhancers as optional synergies", () => {
    const plan = createEmptyBuildPlan({
      id: "optional-enhancers",
      name: "Optional Enhancers",
      className: "Sorceress",
      skillSlots: [
        { id: "slot-nova", role: "clear", skillId: "IceNova", variants: [] },
        { id: "slot-slam", role: "clear", skillId: "FuriousSlam", variants: [] },
        { id: "slot-spear", role: "clear", skillId: "LightningSpear", variants: [] },
      ],
    });

    const analysis = analyzeMacroCombos(plan, realCatalog);
    expect(analysis.coreGaps).toEqual([]);
    expect(analysis.optionalSynergies.map((g) => g.id)).toEqual([
      "FrenzyCharge",
      "Infusion",
      "Rage",
    ]);
    for (const opt of analysis.optionalSynergies) {
      expect(opt.severity).toBe("optional");
      expect(opt.consumers[0]?.usageSummary.en).toMatch(/optional|works without/i);
      expect(opt.consumers[0]?.usageSummary.de).toMatch(/optional|ohne/i);
    }

    const rampage = realCatalog.skills.find((s) => s.id === "BearRampage");
    expect(rampage).toBeDefined();
    expect(describeSkillMechanicConsumption(rampage!, "Rage").severity).toBe(
      "optional",
    );
  });

  it("produces non-empty EN and DE explanations for every real consumer skill and support in PoB2 data", () => {
    let checkedSkillPairs = 0;
    for (const skill of realCatalog.skills) {
      for (const mechanic of skill.consumes) {
        const explanation = describeSkillMechanicConsumption(skill, mechanic);
        expect(
          explanation.severity === "core" || explanation.severity === "optional",
        ).toBe(true);
        expect(
          explanation.usageSummary.en.trim().length,
          `${skill.id}:${mechanic} EN`,
        ).toBeGreaterThan(10);
        expect(
          explanation.usageSummary.de?.trim().length ?? 0,
          `${skill.id}:${mechanic} DE`,
        ).toBeGreaterThan(10);
        checkedSkillPairs += 1;
      }
    }
    expect(checkedSkillPairs).toBeGreaterThan(80);

    let checkedSupportPairs = 0;
    for (const support of realCatalog.supports) {
      for (const mechanic of support.addsConsumes) {
        const explanation = describeSupportMechanicConsumption(
          support,
          mechanic,
        );
        expect(explanation.severity).toBe("core");
        expect(
          explanation.usageSummary.en.trim().length,
          `${support.id}:${mechanic} EN`,
        ).toBeGreaterThan(10);
        expect(
          explanation.usageSummary.de?.trim().length ?? 0,
          `${support.id}:${mechanic} DE`,
        ).toBeGreaterThan(10);
        checkedSupportPairs += 1;
      }
    }
    expect(checkedSupportPairs).toBeGreaterThanOrEqual(10);
  });

  it("separates unconsumed comboPayoff resources from standalone/hybrid activeEffects", () => {
    const skillA = makeSkill({
      id: "MultiProducer",
      produces: ["PowerCharge", "Infusion", "Rage", "Exposure", "Chill"],
    });
    const plan = createEmptyBuildPlan({
      id: "unconsumed-split",
      name: "Unconsumed Split",
      className: "Sorceress",
      skillSlots: [
        { id: "slot-1", role: "setup", skillId: "MultiProducer", variants: [] },
      ],
    });

    const analysis = analyzeMacroCombos(plan, { skills: [skillA], supports: [] });
    expect(analysis.unconsumedMechanics.map((u) => u.mechanic)).toEqual([
      "Chill",
      "Exposure",
      "Infusion",
      "PowerCharge",
      "Rage",
    ]);
    expect(analysis.activeEffects.map((e) => e.mechanic)).toEqual([
      "Chill",
      "Exposure",
      "Rage",
    ]);
    expect(analysis.unusedResources.map((r) => r.mechanic)).toEqual([
      "Infusion",
      "PowerCharge",
    ]);
  });

  it("resolves consumer severity & why-summaries for socketed meta skills and consumer supports", () => {
    const metaSkill = makeSkill({
      id: "CastOnMeta",
      name: "Cast On Meta",
    });
    const optionalSocketed = makeSkill({
      id: "SocketedIceNova",
      name: "Socketed Ice Nova",
      consumes: ["Infusion"],
      description:
        "Conjure a wave of ice. Consumes a Cold Infusion if possible to leave Chilled Ground.",
    });
    const plan = createEmptyBuildPlan({
      id: "meta-socket-consumer",
      name: "Meta Socket Consumer",
      className: "Sorceress",
      skillSlots: [
        {
          id: "slot-meta",
          role: "utility",
          skillId: "CastOnMeta",
          activeVariantId: "v1",
          variants: [
            {
              id: "v1",
              name: "Default",
              supportIds: [],
              socketedSkillIds: ["SocketedIceNova"],
            },
          ],
        },
      ],
    });

    const analysis = analyzeMacroCombos(plan, {
      skills: [metaSkill, optionalSocketed],
      supports: [],
    });
    expect(analysis.coreGaps).toEqual([]);
    expect(analysis.optionalSynergies.map((g) => g.id)).toEqual([
      "Infusion",
    ]);
    expect(analysis.optionalSynergies[0]?.consumers[0]).toMatchObject({
      slotId: "slot-meta",
      skillId: "CastOnMeta",
      sources: [{ kind: "socketedSkill", skillId: "SocketedIceNova" }],
      severity: "optional",
    });
    expect(
      analysis.optionalSynergies[0]?.consumers[0]?.usageSummary.en,
    ).toMatch(/Cold Infusion/i);
    expect(
      analysis.optionalSynergies[0]?.consumers[0]?.usageSummary.de,
    ).toMatch(/Kälte-Infusion/i);

    const supportsById = new Map(realCatalog.supports.map((s) => [s.id, s]));
    const rageforged = supportsById.get("RageforgedSupport");
    expect(rageforged).toBeDefined();
    const rageforgedExp = describeSupportMechanicConsumption(
      rageforged!,
      "Rage",
    );
    expect(rageforgedExp.severity).toBe("core");
    expect(rageforgedExp.usageSummary.en).toMatch(/10 Rage.*\+35% more Damage/i);
    expect(rageforgedExp.usageSummary.de).toMatch(/10 Rausch.*\+35 % More Damage/i);

    const enragedWarcry = supportsById.get("EnragedWarcrySupport");
    expect(enragedWarcry).toBeDefined();
    const enragedWarcryExp = describeSupportMechanicConsumption(
      enragedWarcry!,
      "Rage",
    );
    expect(enragedWarcryExp.severity).toBe("core");
    expect(enragedWarcryExp.usageSummary.en).toMatch(/20 Rage.*cooldown/i);
    expect(enragedWarcryExp.usageSummary.de).toMatch(/20 Rausch.*Cooldown/i);

    const armourExplosion = supportsById.get("ArmourExplosionSupport");
    expect(armourExplosion).toBeDefined();
    const armourExplosionExp = describeSupportMechanicConsumption(
      armourExplosion!,
      "ArmourBreak",
    );
    expect(armourExplosionExp.severity).toBe("core");
    expect(armourExplosionExp.usageSummary.en).toMatch(/explosion/i);
    expect(armourExplosionExp.usageSummary.de).toMatch(/Explosion/i);
  });

  it("classifies weapon compatibility for setup skills on PO Werwolf build, Bow/Melee builds, and weaponless Spell builds (#72)", () => {
    const werwolfPlan = createEmptyBuildPlan({
      id: "po-werwolf-72",
      name: "PO Werwolf #72",
      className: "Druid",
      focusTags: ["Shapeshift", "Cold", "Melee"],
      skillSlots: [
        {
          id: "slot-lunar",
          role: "utility",
          skillId: "LunarAssault",
          activeVariantId: "v1",
          variants: [
            {
              id: "v1",
              name: "Default",
              supportIds: ["LastingFrostSupport", "ColdExposureSupport"],
            },
          ],
        },
        {
          id: "slot-howl",
          role: "setup",
          skillId: "WolfArcticHowl",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["LastingFrostSupport"] },
          ],
        },
        {
          id: "slot-shred",
          role: "payoff",
          skillId: "WolfShred",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["RageSupport"] },
          ],
        },
        { id: "slot-pounce", role: "utility", skillId: "WolfPounce", variants: [] },
        { id: "slot-herald", role: "payoff", skillId: "HeraldOfIce", variants: [] },
        {
          id: "slot-cross",
          role: "payoff",
          skillId: "WolfCrossSlash",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["BitingFrostSupport"] },
          ],
        },
      ],
    });

    const analysis = analyzeMacroCombos(werwolfPlan, realCatalog, {
      maxSkillSuggestions: 6,
      maxSupportSuggestions: 5,
    });
    const enduranceGap = analysis.optionalSynergies.find(
      (gap) => gap.id === "EnduranceCharge",
    );
    expect(enduranceGap).toBeDefined();

    // 1) Weapon filter: Talisman build has 0 weapon-compatible EnduranceCharge skills,
    //    while Boneshatter (Mace) and Magma Barrier (Shield) are classified as requiresWeaponSwap.
    expect(enduranceGap?.suggestions.compatibleSkills).toEqual([]);
    expect(
      enduranceGap?.suggestions.weaponSwapSkills.map((s) => s.skill.id),
    ).toEqual(["Boneshatter", "MagmaBarrier"]);

    const boneshatter = enduranceGap?.suggestions.weaponSwapSkills.find(
      (s) => s.skill.id === "Boneshatter",
    );
    expect(boneshatter?.requiresWeaponSwap).toBe(true);
    expect(boneshatter?.weaponCompatibility).toBe("swap");
    expect(boneshatter?.weaponLabel).toEqual({ en: "Mace", de: "Streitkolben" });

    const magmaBarrier = enduranceGap?.suggestions.weaponSwapSkills.find(
      (s) => s.skill.id === "MagmaBarrier",
    );
    expect(magmaBarrier?.requiresWeaponSwap).toBe(true);
    expect(magmaBarrier?.weaponCompatibility).toBe("swap");
    expect(magmaBarrier?.weaponLabel).toEqual({ en: "Shield", de: "Schild" });

    // 2) Generic weapon rules: Ancestral Cry (Any Melee Martial Weapon or Unarmed) is compatible
    //    with Talisman, whereas Temper Weapon (Any non-Talisman Melee Martial Weapon) requires a swap.
    const empowerSuggestionsForTalisman = suggestProducerSkillsForMechanics(
      ["Empower"],
      realCatalog.skills,
      { preferredWeaponRequirements: new Set(["Talisman"]) },
    );
    const ancestralCry = empowerSuggestionsForTalisman.find(
      (s) => s.skill.id === "AncestralCry",
    );
    const temperWeapon = empowerSuggestionsForTalisman.find(
      (s) => s.skill.id === "TemperWeapon",
    );
    expect(ancestralCry?.requiresWeaponSwap).toBe(false);
    expect(ancestralCry?.weaponCompatibility).toBe("generic");
    expect(temperWeapon?.requiresWeaponSwap).toBe(true);
    expect(temperWeapon?.weaponCompatibility).toBe("swap");

    // 3) Bow build rejects Any Melee Martial Weapon skills but accepts Any Martial Weapon
    const bowEmpower = suggestProducerSkillsForMechanics(
      ["Empower"],
      realCatalog.skills,
      { preferredWeaponRequirements: new Set(["Bow"]) },
    );
    const rainOfBlades = bowEmpower.find((s) => s.skill.id === "RainOfBlades");
    const ancestralOnBow = bowEmpower.find((s) => s.skill.id === "AncestralCry");
    expect(rainOfBlades?.requiresWeaponSwap).toBe(false);
    expect(ancestralOnBow?.requiresWeaponSwap).toBe(true);

    // 4) Pure Spell build (no specific weapon requirements) treats weaponless/generic skills as compatible
    const spellBuild = createEmptyBuildPlan({
      id: "pure-spell",
      name: "Pure Cold Spell",
      className: "Sorceress",
      focusTags: ["Cold", "Spell"],
      skillSlots: [
        { id: "slot-nova", role: "clear", skillId: "IceNova", variants: [] },
      ],
    });
    const spellAnalysis = analyzeMacroCombos(spellBuild, realCatalog);
    const infusionGap = spellAnalysis.optionalSynergies.find(
      (g) => g.id === "Infusion",
    );
    expect(infusionGap).toBeDefined();
    expect(infusionGap?.suggestions.compatibleSkills.length).toBeGreaterThan(0);
    expect(infusionGap?.suggestions.weaponSwapSkills).toEqual([]);
    const frostBomb = infusionGap?.suggestions.compatibleSkills.find(
      (s) => s.skill.id === "FrostBomb",
    );
    expect(frostBomb?.requiresWeaponSwap).toBe(false);
    expect(frostBomb?.weaponCompatibility).toBe("generic");

    expect(formatWeaponRequirementSummary(["One Hand Mace", "Two Hand Mace"])).toEqual({
      en: "Mace",
      de: "Streitkolben",
    });
    expect(formatWeaponRequirementSummary([])).toBeUndefined();
  });

  it("groups producer supports by gemFamily with 1-line trigger conditions and best-fit slot ranking on PO Werwolf build (#72)", () => {
    const werwolfPlan = createEmptyBuildPlan({
      id: "po-werwolf-families",
      name: "PO Werwolf Families",
      className: "Druid",
      focusTags: ["Shapeshift", "Cold", "Melee"],
      skillSlots: [
        {
          id: "slot-lunar",
          role: "utility",
          skillId: "LunarAssault",
          activeVariantId: "v1",
          variants: [
            {
              id: "v1",
              name: "Default",
              supportIds: ["LastingFrostSupport", "ColdExposureSupport"],
            },
          ],
        },
        {
          id: "slot-howl",
          role: "setup",
          skillId: "WolfArcticHowl",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["LastingFrostSupport"] },
          ],
        },
        {
          id: "slot-shred",
          role: "payoff",
          skillId: "WolfShred",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["RageSupport"] },
          ],
        },
        { id: "slot-pounce", role: "utility", skillId: "WolfPounce", variants: [] },
        { id: "slot-herald", role: "payoff", skillId: "HeraldOfIce", variants: [] },
        {
          id: "slot-cross",
          role: "payoff",
          skillId: "WolfCrossSlash",
          activeVariantId: "v1",
          variants: [
            { id: "v1", name: "Default", supportIds: ["BitingFrostSupport"] },
          ],
        },
      ],
    });

    const analysis = analyzeMacroCombos(werwolfPlan, realCatalog, {
      maxSkillSuggestions: 6,
      maxSupportSuggestions: 5,
    });
    const enduranceGap = analysis.optionalSynergies.find(
      (gap) => gap.id === "EnduranceCharge",
    );
    expect(enduranceGap).toBeDefined();

    // 5 raw supports collapse cleanly into 2 gemFamily groups (T1 Enduring Impact ranks ahead of untiered Break Endurance)
    const families = enduranceGap?.suggestions.supportFamilies ?? [];
    expect(families.map((f) => f.gemFamily)).toEqual([
      "Enduring Impact",
      "Break Endurance",
    ]);

    const breakEndurance = families.find((f) => f.gemFamily === "Break Endurance")!;
    expect(breakEndurance.displayName).toEqual({
      en: "Break Endurance",
      de: "Break Endurance",
    });
    expect(breakEndurance.representativeBaseName).toBe("Armour Break");
    expect(breakEndurance.variants).toHaveLength(3);
    expect(breakEndurance.stageLabels).toEqual(["I", "II", "III"]);
    expect(breakEndurance.triggerMechanics).toEqual(["ArmourBreak"]);
    expect(breakEndurance.conditionSummary.en).toMatch(/Full Armour Break/i);
    expect(breakEndurance.conditionSummary.de).toMatch(/Full Armour Break|Rüstungsbruch/i);

    const enduringImpact = families.find((f) => f.gemFamily === "Enduring Impact")!;
    expect(enduringImpact.displayName).toEqual({
      en: "Enduring Impact",
      de: "Enduring Impact",
    });
    expect(enduringImpact.representativeBaseName).toBeUndefined();
    expect(enduringImpact.variants).toHaveLength(2);
    expect(enduringImpact.stageLabels).toEqual(["I", "II"]);
    expect(enduringImpact.tiers).toEqual([1, 4]);
    expect(enduringImpact.triggerMechanics).toEqual(["Stun"]);
    expect(enduringImpact.conditionSummary.en).toMatch(/Heavy Stun/i);
    expect(enduringImpact.conditionSummary.de).toMatch(/Heavy Stun/i);

    // Best-fit slot ranking: top 2 active Setup/Utility slots recommended;
    // remaining 4 slots behind collapsible; Herald of Ice (Spirit) ranked dead last!
    for (const family of [breakEndurance, enduringImpact]) {
      expect(family.compatibleSlotIds).toHaveLength(6);
      expect(family.recommendedSlotIds).toEqual(["slot-howl", "slot-pounce"]);
      expect(family.otherCompatibleSlotIds).toHaveLength(4);
      expect(family.otherCompatibleSlotIds).not.toContain("slot-howl");
      expect(family.otherCompatibleSlotIds).not.toContain("slot-pounce");
      expect(family.rankedSlots[family.rankedSlots.length - 1]?.slotId).toBe(
        "slot-herald",
      );
      expect(family.rankedSlots[family.rankedSlots.length - 1]?.isSpirit).toBe(
        true,
      );
      expect(family.recommendedSlots[0]?.reason.en).toMatch(/Setup/i);
      expect(family.recommendedSlots[0]?.reason.de).toMatch(/Setup/i);
      expect(family.recommendedSlots[1]?.reason.en).toMatch(/Utility/i);
    }
  });

  it("applies maxSupportSuggestions at the family level and ranks trigger-matching & free-socket slots ahead of full/spirit slots (#72)", () => {
    const freezeSkill = makeSkill({
      id: "FrostStrike",
      name: "Frost Strike",
      skillTypes: ["Attack", "Cold", "Hit"],
      produces: ["Freeze"],
    });
    const fullSetupSkill = makeSkill({
      id: "FullSetup",
      name: "Full Setup",
      skillTypes: ["Attack", "Hit"],
    });
    const spiritBuff = makeSkill({
      id: "ColdAura",
      name: "Cold Aura",
      gemType: "Buff",
      spiritReservation: 30,
      skillTypes: ["Attack", "Hit", "Persistent", "Herald"],
    });

    const dummySupports = [1, 2, 3, 4, 5].map((n) =>
      makeSupport({ id: `Filler${n}`, gemFamily: `Filler${n}` }),
    );

    const famA1 = makeSupport({
      id: "FamA1",
      name: "Alpha Gen I",
      gemFamily: "Alpha Gen",
      tier: 1,
      addsProduces: ["Exposure"],
      triggerMechanics: ["Freeze"],
    });
    const famA2 = makeSupport({
      id: "FamA2",
      name: "Alpha Gen II",
      gemFamily: "Alpha Gen",
      tier: 2,
      addsProduces: ["Exposure"],
      triggerMechanics: ["Freeze"],
    });
    const famA3 = makeSupport({
      id: "FamA3",
      name: "Alpha Gen III",
      gemFamily: "Alpha Gen",
      tier: 3,
      addsProduces: ["Exposure"],
      triggerMechanics: ["Freeze"],
    });
    const famB = makeSupport({
      id: "FamB",
      name: "Beta Gen",
      gemFamily: "Beta Gen",
      tier: 1,
      addsProduces: ["Exposure"],
    });
    const famC = makeSupport({
      id: "FamC",
      name: "Gamma Gen",
      gemFamily: "Gamma Gen",
      tier: 1,
      addsProduces: ["Exposure"],
    });

    const plan = createEmptyBuildPlan({
      id: "family-limit-test",
      name: "Family Limit",
      className: "Druid",
      skillSlots: [
        { id: "slot-freeze", role: "clear", skillId: "FrostStrike", variants: [] },
        {
          id: "slot-full",
          role: "setup",
          skillId: "FullSetup",
          activeVariantId: "v1",
          variants: [
            {
              id: "v1",
              name: "Full",
              supportIds: dummySupports.map((s) => s.id),
            },
          ],
        },
        { id: "slot-spirit", role: "utility", skillId: "ColdAura", variants: [] },
      ],
    });

    const resolved = analyzeMacroCombos(plan, {
      skills: [freezeSkill, fullSetupSkill, spiritBuff],
      supports: [...dummySupports, famA1, famA2, famA3, famB, famC],
    }).slots;

    // 1) Limit = 2 returns 2 distinct families (NOT truncated to 2 stages of FamA!)
    const limited = suggestProducerSupportFamiliesForMechanics(
      ["Exposure"],
      [famA1, famA2, famA3, famB, famC],
      resolved,
      { limit: 2 },
    );
    expect(limited).toHaveLength(2);
    expect(new Set(limited.map((f) => f.gemFamily)).size).toBe(2);

    // 2) For Alpha Gen (triggerMechanics: ["Freeze"]), ONLY slot-freeze matches trigger,
    //    so recommendedSlotIds narrows directly to ["slot-freeze"]!
    const alphaFamily = limited.find((f) => f.gemFamily === "Alpha Gen");
    expect(alphaFamily).toBeDefined();
    expect(alphaFamily?.recommendedSlotIds).toEqual(["slot-freeze"]);
    expect(alphaFamily?.recommendedSlots[0]?.matchesTrigger).toBe(true);
    expect(alphaFamily?.recommendedSlots[0]?.reason.en).toMatch(/Produces Freeze/i);
    expect(alphaFamily?.recommendedSlots[0]?.reason.de).toMatch(/Liefert Einfrieren/i);
    expect(alphaFamily?.otherCompatibleSlotIds).toEqual([
      "slot-full",
      "slot-spirit",
    ]);

    // 3) For Beta Gen (no trigger), slot-freeze (active, clear, 5 free) outranks
    //    slot-full (active, setup, 0 free -> -15 penalty), and spirit never gets recommended
    //    when active slots exist.
    const betaFamily = limited.find((f) => f.gemFamily === "Beta Gen");
    expect(betaFamily).toBeDefined();
    expect(betaFamily?.recommendedSlotIds).toEqual(["slot-freeze", "slot-full"]);
    expect(betaFamily?.otherCompatibleSlotIds).toEqual(["slot-spirit"]);

    // 4) Single active + single spirit slot: only the active slot is recommended
    const singleActiveAndSpirit = rankCompatibleSlotsForSupportFamily(
      resolved.filter(
        (s) => s.slotId === "slot-freeze" || s.slotId === "slot-spirit",
      ),
      [],
    );
    expect(singleActiveAndSpirit.recommendedSlotIds).toEqual(["slot-freeze"]);
    expect(singleActiveAndSpirit.otherCompatibleSlotIds).toEqual(["slot-spirit"]);
  });

  it("produces non-empty EN and DE trigger condition summaries for every real producer support in PoB2 data (#72)", () => {
    let checkedPairs = 0;
    for (const support of realCatalog.supports) {
      for (const mechanic of support.addsProduces) {
        const summary = describeSupportMechanicProduction(support, mechanic);
        expect(
          summary.en.trim().length,
          `${support.id}:${mechanic} EN`,
        ).toBeGreaterThan(10);
        expect(
          summary.de?.trim().length ?? 0,
          `${support.id}:${mechanic} DE`,
        ).toBeGreaterThan(10);
        checkedPairs += 1;
      }
    }
    expect(checkedPairs).toBeGreaterThanOrEqual(50);
  });
});
