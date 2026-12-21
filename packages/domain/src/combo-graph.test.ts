import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import { createEmptyBuildPlan, type BuildSkillSlot } from "./build-plan.js";
import {
  analyzeMacroCombos,
  suggestComboFillers,
  suggestProducerSkillsForMechanic,
  type ComboCatalog,
} from "./combo-graph.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { isSupportCompatible } from "./support-compatibility.js";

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
    expect(result.missingMechanics).toEqual([]);
    expect(result.unconsumedMechanics).toEqual([]);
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

    expect(result.missingMechanics).toEqual([]);
    expect(result.links).toEqual([
      {
        mechanic: "Freeze",
        producerSlotId: "slot-setup",
        producerSkillId: "SetupStrike",
        producerSources: [{ kind: "skill", skillId: "SetupStrike" }],
        consumerSlotId: "slot-payoff",
        consumerSkillId: "PayoffSlam",
        consumerSources: [{ kind: "skill", skillId: "PayoffSlam" }],
        isSelfLink: false,
      },
    ]);
    expect(result.unconsumedMechanics).toEqual([
      {
        mechanic: "Chill",
        producerSlotIds: ["slot-setup"],
        producers: [
          {
            slotId: "slot-setup",
            skillId: "SetupStrike",
            sources: [{ kind: "skill", skillId: "SetupStrike" }],
          },
        ],
      },
    ]);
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
    expect(plainAnalysis.missingMechanics.map((m) => m.mechanic)).toEqual([
      "ArmourBreak",
      "Freeze",
    ]);
    const freezeGap = plainAnalysis.missingMechanics.find(
      (m) => m.mechanic === "Freeze",
    );
    expect(freezeGap?.consumers).toEqual([
      {
        slotId: "slot-2",
        skillId: "ArmourShatter",
        sources: [{ kind: "support", supportId: "ConsumeFreezeSup" }],
      },
    ]);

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
    expect(activeAnalysis.links).toEqual([
      {
        mechanic: "ArmourBreak",
        producerSlotId: "slot-1",
        producerSkillId: "BasicSlash",
        producerSources: [{ kind: "support", supportId: "BreakArmourSup" }],
        consumerSlotId: "slot-2",
        consumerSkillId: "ArmourShatter",
        consumerSources: [{ kind: "skill", skillId: "ArmourShatter" }],
        isSelfLink: false,
      },
    ]);
    expect(activeAnalysis.missingMechanics.map((m) => m.mechanic)).toEqual([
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

    expect(analysis.missingMechanics).toEqual([]);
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

    const suggestions = suggestProducerSkillsForMechanic(
      "Freeze",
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
    expect(fullAnalysis.missingMechanics).toHaveLength(1);
    const shockSuggestions = fullAnalysis.missingMechanics[0]?.suggestions.supports;
    // attackShockSup conflicts with gemFamily ShockGen on slot-atk and fails requireSkillTypes on slot-spell.
    // meleeOnlyIncompatible fails Warcry on both slots.
    // Regular support ranks ahead of Lineage support.
    expect(shockSuggestions?.map((s) => s.support.id)).toEqual([
      "ArcaneShockSup",
      "LineageShockSup",
    ]);
    expect(shockSuggestions?.[0]?.compatibleSlotIds).toEqual(["slot-spell"]);

    // Excluding lineage supports via standalone helper:
    const nonLineage = suggestComboFillers("Shock", plan, catalog, {
      supportFilter: { lineage: "exclude" },
    });
    expect(nonLineage.supports.map((s) => s.support.id)).toEqual([
      "ArcaneShockSup",
    ]);

    // Disabling requireCompatibleSlot surfaces incompatible supports with empty compatibleSlotIds
    const allSupports = suggestComboFillers("Shock", plan, catalog, {
      requireCompatibleSlot: false,
    });
    const warcrySuggestion = allSupports.supports.find(
      (s) => s.support.id === "WarcryShockSup",
    );
    expect(warcrySuggestion?.compatibleSlotIds).toEqual([]);
    const usedFamilySuggestion = allSupports.supports.find(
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

    const gap = analysis.missingMechanics[0];
    expect(gap?.mechanic).toBe("Rage");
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
    expect(complete.missingMechanics).toEqual([]);
    expect(complete.links).toEqual([
      {
        mechanic: "Rage",
        producerSlotId: "slot-gen",
        producerSkillId: "BearMaul",
        producerSources: [{ kind: "skill", skillId: "BearMaul" }],
        consumerSlotId: "slot-payoff",
        consumerSkillId: "MoltenCrash",
        consumerSources: [{ kind: "skill", skillId: "MoltenCrash" }],
        isSelfLink: false,
      },
    ]);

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
    expect(incomplete.missingMechanics).toHaveLength(1);

    const rageGap = incomplete.missingMechanics[0];
    expect(rageGap?.mechanic).toBe("Rage");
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
    expect(selfSupplied.missingMechanics).toEqual([]);
    expect(selfSupplied.links).toEqual([
      {
        mechanic: "Rage",
        producerSlotId: "slot-payoff",
        producerSkillId: "MoltenCrash",
        producerSources: [{ kind: "support", supportId: "RageSupport" }],
        consumerSlotId: "slot-payoff",
        consumerSkillId: "MoltenCrash",
        consumerSources: [{ kind: "skill", skillId: "MoltenCrash" }],
        isSelfLink: true,
      },
    ]);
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
    expect(missing.missingMechanics.map((m) => m.mechanic)).toEqual(["Freeze"]);
    const freezeGap = missing.missingMechanics[0];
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
    expect(full.missingMechanics).toEqual([]);
    expect(full.links).toEqual([
      {
        mechanic: "Freeze",
        producerSlotId: "slot-wolf",
        producerSkillId: "LunarAssault",
        producerSources: [{ kind: "skill", skillId: "LunarAssault" }],
        consumerSlotId: "slot-herald",
        consumerSkillId: "HeraldOfIce",
        consumerSources: [{ kind: "skill", skillId: "HeraldOfIce" }],
        isSelfLink: false,
      },
      {
        mechanic: "Freeze",
        producerSlotId: "slot-wolf",
        producerSkillId: "LunarAssault",
        producerSources: [{ kind: "skill", skillId: "LunarAssault" }],
        consumerSlotId: "slot-wolf",
        consumerSkillId: "LunarAssault",
        consumerSources: [{ kind: "support", supportId: "BitingFrostSupport" }],
        isSelfLink: true,
      },
    ]);
    expect(full.unconsumedMechanics.map((u) => u.mechanic)).toEqual(["Chill"]);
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
    expect(wyvern.links).toContainEqual({
      mechanic: "PowerCharge",
      producerSlotId: "slot-devour",
      producerSkillId: "WyvernDevour",
      producerSources: [{ kind: "skill", skillId: "WyvernDevour" }],
      consumerSlotId: "slot-oil",
      consumerSkillId: "OilBarrage",
      consumerSources: [{ kind: "skill", skillId: "OilBarrage" }],
      isSelfLink: false,
    });
    // WyvernDevour consumes Corpse, which is not yet produced by a skill in the build
    expect(wyvern.missingMechanics.map((m) => m.mechanic)).toEqual(["Corpse"]);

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
    expect(coldSpell.missingMechanics).toEqual([]);
    expect(coldSpell.links.map((l) => l.mechanic)).toEqual(["Infusion"]);
    expect(coldSpell.unconsumedMechanics.map((u) => u.mechanic)).toEqual([
      "Exposure",
    ]);
  });
});
