import { describe, expect, it } from "vitest";
import rawProfileRulesData from "../../../data/generated/profile-rules.json";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import type {
  GeneratedProfileRulesDataset,
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import {
  createEmptyBuildPlan,
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfileFocus,
  evaluateBuildProfilePlausibility,
  evaluateBuildProfileTagHints,
  suggestBuildProfile,
  type BuildPlan,
  type BuildSkillSlot,
  type ProfilePlausibilityFinding,
} from "./index.js";

const skillsDataset = rawSkillsData as unknown as GeneratedSkillsDataset;
const supportsDataset = rawSupportsData as unknown as GeneratedSupportsDataset;
const profileRulesDataset =
  rawProfileRulesData as unknown as GeneratedProfileRulesDataset;

const realCatalog = {
  skills: skillsDataset.skills,
  supports: supportsDataset.supports,
};
const realCatalogIndex = createProfilePlausibilityCatalogIndex(realCatalog);

function makePlan(
  focusTags: readonly string[],
  options?: {
    readonly profilePriorities?: BuildPlan["profilePriorities"];
    readonly skillSlots?: readonly BuildSkillSlot[];
  },
): BuildPlan {
  return createEmptyBuildPlan({
    id: "test-plan",
    name: "Test Build",
    className: "Druid",
    focusTags,
    ...(options?.profilePriorities
      ? { profilePriorities: options.profilePriorities }
      : {}),
    ...(options?.skillSlots ? { skillSlots: options.skillSlots } : {}),
  });
}

function createFixtureSkill(
  overrides: Partial<SkillDefinition> & Pick<SkillDefinition, "id" | "name">,
): SkillDefinition {
  return {
    localizedName: { en: overrides.name },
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
    skillTypes: [],
    description: "",
    constantStats: [],
    stats: [],
    produces: [],
    consumes: [],
    isCurated: false,
    ...overrides,
  };
}

function createFixtureSupport(
  overrides: Partial<SupportDefinition> &
    Pick<SupportDefinition, "id" | "name">,
): SupportDefinition {
  return {
    localizedName: { en: overrides.name },
    gemId: `Metadata/Items/Gems/Support/${overrides.id}`,
    grantedEffectId: overrides.id,
    gemFamily: overrides.name,
    tier: 1,
    isLineage: false,
    reqStr: 0,
    reqDex: 0,
    reqInt: 0,
    tags: [],
    tagString: "",
    description: "",
    manaMultiplier: 1.2,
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

function findByCode(
  findings: readonly ProfilePlausibilityFinding[],
  code: ProfilePlausibilityFinding["code"],
): ProfilePlausibilityFinding | undefined {
  return findings.find((f) => f.code === code);
}

describe("complementary combat styles (#100)", () => {
  const base = ["Wolf", "Shapeshift", "Melee", "Physical", "Cold", "Freeze", "Rage", "Armour"];
  const tags = [...base, "Spell"];
  const slot = (skillId: string, role: BuildSkillSlot["role"]): BuildSkillSlot =>
    ({ id: skillId, skillId, role, variants: [] });
  const attack = slot("LunarAssault", "clear");
  const bomb = slot("FrostBomb", "setup");
  function evaluate(skillSlots: BuildSkillSlot[], focusTags = tags, primaryIdentity?: string) {
    return evaluateBuildProfilePlausibility({
      buildPlan: makePlan(focusTags, { skillSlots, profilePriorities: { primaryIdentity } }),
      catalog: realCatalogIndex,
      profileRules: profileRulesDataset,
    });
  }

  it("keeps the catalog option conditional regardless of click order", () => {
    expect(evaluate([], base).status).toBe("supported");
    const result = evaluate([]);
    expect(result.status).toBe("conditional");
    expect(result.issues).toMatchObject([{ code: "COMPLEMENTARY_STYLE", source: "catalogOption",
      evidence: { activeSkillIds: [], catalogSkillIds: ["FrostBomb"], stylePlan: { primary: "Melee", talisman: true } } }]);
    expect(evaluate([], [...tags].reverse())).toEqual(result);
    expect(evaluate([], tags, "Spell").status).toBe("low");
    expect(evaluate([slot("Arc", "clear"), attack]).status).toBe("low");
  });

  it("requires a setup and an actual elemental attack in distinct slots", () => {
    expect(evaluate([bomb]).status).toBe("conditional");
    expect(evaluate([bomb, attack]).status).toBe("supported");
    expect(evaluate([bomb, attack]).supportedConnections).toContainEqual(
      expect.objectContaining({ code: "INDIRECT_EXPOSURE", source: "activeBuild" }));
    expect(evaluate([bomb, slot("BearMaul", "clear")], ["Bear", "Melee", "Spell", "Fire"]).status).toBe("conditional");
    expect(evaluate([bomb, slot("MoltenCrash", "payoff")], ["Bear", "Melee", "Spell", "Fire"]).status).toBe("supported");
  });

  it("keeps Arc conditional and only shows the active support trigger", () => {
    for (const activeVariantId of ["a", "b"]) {
      const arc = { ...slot("Arc", "setup"), activeVariantId, variants: [
        { id: "a", name: "A", supportIds: [] },
        { id: "b", name: "B", supportIds: ["ColdExposureSupport"] },
      ] };
      const result = evaluate([arc, attack]);
      expect(result.status).toBe("conditional");
      expect(result.issues[0]?.evidence.stylePlan?.supportTrigger).toBe(activeVariantId === "b" ? "Freeze" : undefined);
    }
  });
});

describe("skill conversion and active interactions (#93)", () => {
  const tags = [
    "Shapeshift",
    "Wolf",
    "Melee",
    "Physical",
    "Cold",
    "Freeze",
    "Armour",
  ];
  const ids = [
    "LunarAssault",
    "WolfArcticHowl",
    "WolfShred",
    "WolfCrossSlash",
    "WolfPounce",
    "HeraldOfIce",
  ];
  function reference(skillIds = ids, focusTags = tags) {
    const buildPlan = createEmptyBuildPlan({
      id: "wolf",
      name: "Wolf",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags,
      profilePriorities: { primaryIdentity: "Wolf", primaryDamage: "Physical" },
      skillSlots: skillIds.map((skillId) => ({
        id: skillId,
        skillId,
        role: "clear",
        variants: [],
      })),
    });
    return {
      buildPlan,
      catalog: realCatalogIndex,
      profileRules: profileRulesDataset,
    };
  }

  it("explains the hybrid without recommending removal of either damage type", () => {
    const input = reference();
    const result = evaluateBuildProfilePlausibility(input);
    expect(result.status).toBe("strong");
    expect(result.issues).toEqual([]);
    expect(result.skillInteractions).toEqual([
      "lunarFreeze",
      "howlFreeze",
      "shredCrossSlash",
      "pounceCrossSlash",
      "heraldShatter",
    ]);
    const physical = result.findings.filter((f) =>
      f.tagIds.includes("Physical"),
    );
    expect(physical).toHaveLength(2);
    for (const finding of physical) {
      expect(finding.source).toBe("activeBuild");
      expect(finding.evidence.activeSkillIds).toEqual(["LunarAssault"]);
      expect(finding.evidence.conversions).toMatchObject([
        {
          skillId: "LunarAssault",
          from: "Physical",
          targets: [{ to: "Cold", percent: 80 }],
          remainingPercent: 20,
        },
      ]);
    }
    for (const focusTags of [
      tags,
      [...tags].reverse(),
      [...tags, "Life", "EnergyShield"],
    ]) {
      const current = reference(ids, focusTags);
      expect(evaluateBuildProfilePlausibility(current)).toEqual(result);
      expect(evaluateBuildProfileFocus(current.buildPlan).status).toBe(
        "balanced",
      );
    }
    expect(suggestBuildProfile(input)).toMatchObject([
      {
        kind: "advice",
        reason: "MATCHING_SKILLS",
        findings: result.supportedConnections,
      },
    ]);
    const withoutPhysical = reference(
      ids,
      tags.filter((t) => t !== "Physical"),
    );
    expect(evaluateBuildProfilePlausibility(withoutPhysical).status).toBe(
      "strong",
    );
    expect(
      evaluateBuildProfileTagHints(input).get("Physical")?.mechanics,
    ).toEqual(physical);
    expect(
      evaluateBuildProfileTagHints(withoutPhysical).get("Physical")?.preview
        .plausibility.status,
    ).toBe("strong");
  });

  it("keeps catalog conversions separate from active skills and independent conflicts", () => {
    for (const skills of [ids.slice(1), []]) {
      const result = evaluateBuildProfilePlausibility(reference(skills));
      expect(
        evaluateBuildProfilePlausibility(
          reference(skills, [...tags].reverse()),
        ),
      ).toEqual(result);
      expect(result.status).toBe("supported");
      expect(result.skillInteractions).not.toContain("lunarFreeze");
      expect(
        result.findings.filter((f) => f.tagIds.includes("Physical")),
      ).toMatchObject(
        Array(2).fill({
          source: "catalogOption",
          evidence: {
            activeSkillIds: [],
            catalogSkillIds: expect.arrayContaining(["LunarAssault"]),
          },
        }),
      );
    }
    expect(
      evaluateBuildProfilePlausibility(reference([])).skillInteractions,
    ).toEqual([]);
    const conflict = evaluateBuildProfilePlausibility(
      reference(ids, [...tags, "Ranged"]),
    );
    expect(conflict.status).toBe("low");
    expect(conflict.issues.map((f) => f.code)).toEqual([
      "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
    ]);
  });

  it("uses only the selected variant for socketed conversion evidence", () => {
    const input = reference([]);
    function evaluate(activeVariantId: string) {
      return evaluateBuildProfilePlausibility({
        ...input,
        buildPlan: {
          ...input.buildPlan,
          skillSlots: [
            {
              id: "meta",
              skillId: "FeralInvocation",
              role: "utility",
              activeVariantId,
              variants: [
                { id: "a", name: "A", supportIds: [] },
                {
                  id: "b",
                  name: "B",
                  supportIds: [],
                  socketedSkillIds: ["LunarAssault"],
                },
              ],
            },
          ],
        },
      });
    }
    expect(evaluate("a").skillInteractions).toEqual([]);
    expect(evaluate("b").skillInteractions).toEqual(["lunarFreeze"]);
    for (const variant of ["a", "b"]) {
      const finding = evaluate(variant).findings.find((f) =>
        f.tagIds.includes("Physical"),
      );
      expect(finding?.source).toBe(
        variant === "a" ? "catalogOption" : "activeBuild",
      );
    }
  });

  it("requires the participants and an active Freeze source for the fragment chain", () => {
    const notes = (...skillIds: string[]) =>
      evaluateBuildProfilePlausibility(reference(skillIds)).skillInteractions;
    expect(notes("WolfShred", "WolfCrossSlash")).toEqual(["shredFragments"]);
    expect(notes("WolfShred", "LunarAssault", "WolfPounce")).toEqual([
      "lunarFreeze",
      "shredFragments",
    ]);
    expect(notes("WolfCrossSlash", "WolfPounce")).toEqual(["pounceCrossSlash"]);
    expect(notes("WolfArcticHowl", "WolfCrossSlash")).toEqual(["howlFreeze"]);
    expect(notes("HeraldOfIce")).toEqual(["heraldNeedsAttack"]);
    const howlOnly = evaluateBuildProfilePlausibility(
      reference(["WolfArcticHowl", "HeraldOfIce"]),
    );
    expect(howlOnly.skillInteractions).toEqual([
      "howlFreeze",
      "heraldNeedsAttack",
    ]);
    expect(howlOnly.findings.map((f) => f.code)).not.toContain(
      "MULTI_SLOT_SYNERGY_SUPPORTED",
    );
  });

  it("indexes explicit targets and only residual source damage across split conversions", () => {
    const skill = createFixtureSkill({
      id: "split",
      name: "Split",
      skillTypes: ["Melee", "Attack"],
      constantStats: [
        { id: "active_skill_base_fire_damage_%_to_convert_to_cold", value: 30 },
        {
          id: "active_skill_base_fire_damage_%_to_convert_to_chaos",
          value: 50,
        },
      ],
    });
    const catalog = createProfilePlausibilityCatalogIndex({
      skills: [
        skill,
        createFixtureSkill({
          id: "plain",
          name: "Plain",
          skillTypes: ["Melee", "Attack"],
          constantStats: [
            {
              id: "non_skill_base_physical_damage_%_to_convert_to_cold",
              value: 100,
            },
            {
              id: "active_skill_base_physical_damage_%_to_convert_to_fire",
              value: 0,
            },
          ],
        }),
      ],
      supports: [],
    });
    expect(catalog.conversionsBySkillId.get("split")).toMatchObject([
      {
        from: "Fire",
        remainingPercent: 20,
        targets: [
          { to: "Cold", percent: 30 },
          { to: "Chaos", percent: 50 },
        ],
      },
    ]);
    for (const tag of ["Fire", "Cold", "Chaos"]) {
      expect(catalog.skillIdsByFocusTag.get(tag)).toEqual(["split"]);
    }
    expect(catalog.skillIdsByFocusTag.get("Physical")).toEqual([]);
    const missing = evaluateBuildProfilePlausibility({
      ...reference(["plain"], ["Melee", "Physical"]),
      catalog,
    });
    expect(missing.status).toBe("open");
    expect(missing.issues).toEqual([]);
    const full = createProfilePlausibilityCatalogIndex({
      skills: [
        {
          ...skill,
          tags: ["physical"],
          constantStats: [
            {
              id: "active_skill_base_physical_damage_%_to_convert_to_lightning",
              value: 100,
            },
          ],
        },
      ],
      supports: [],
    });
    expect(full.conversionsBySkillId.get("split")).toMatchObject([
      { from: "Physical", remainingPercent: 0 },
    ]);
    expect(full.skillIdsByFocusTag.get("Physical")).toEqual([]);
    expect(full.skillIdsByFocusTag.get("Lightning")).toEqual(["split"]);
  });
});

describe("evaluateBuildProfilePlausibility (#81)", () => {
  describe("1. Regression case: Wolf + Ranged + Shapeshift + Fire + Shock (no slots)", () => {
    const baseTags = ["Wolf", "Ranged", "Shapeshift", "Fire", "Shock"] as const;

    it("keeps focus as focused (#78) while reporting plausibility low with exactly 3 distinct gap findings", () => {
      const plan = makePlan(baseTags);

      const focus = evaluateBuildProfileFocus({
        focusTags: plan.focusTags,
        profilePriorities: plan.profilePriorities,
      });
      expect(focus.status).toBe("focused");

      const result = evaluateBuildProfilePlausibility({
        buildPlan: plan,
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(result.status).toBe("low");
      expect(result.issues).toHaveLength(3);
      expect(result.summary.mismatchCount).toBe(1);
      expect(result.summary.gapCount).toBe(2);
      expect(result.summary.conditionalCount).toBe(0);

      // 1) Missing primary Wolf ranged attack (WolfShred ice fragments do NOT count as ranged)
      const wolfRanged = findByCode(
        result.issues,
        "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
      );
      expect(wolfRanged).toBeDefined();
      expect(wolfRanged?.severity).toBe("mismatch");
      expect(wolfRanged?.source).toBe("catalogGap");
      expect(wolfRanged?.tagIds).toEqual(["Wolf", "Ranged"]);

      // 2) No direct Wolf + Fire skill in the current catalog
      const wolfFire = findByCode(
        result.issues,
        "ARCHETYPE_DAMAGE_UNSUPPORTED",
      );
      expect(wolfFire).toBeDefined();
      expect(wolfFire?.severity).toBe("gap");
      expect(wolfFire?.source).toBe("catalogGap");
      expect(wolfFire?.tagIds).toEqual(["Wolf", "Fire"]);
      expect(wolfFire?.openExplanations).toContain("damageConversion");
      expect(wolfFire?.openExplanations).toContain("gearOrSpecialMechanic");

      // 3) Unresolved Shock source (no Lightning focus, no active Shock producer)
      const shockGap = findByCode(result.issues, "MECHANIC_SOURCE_UNRESOLVED");
      expect(shockGap).toBeDefined();
      expect(shockGap?.severity).toBe("gap");
      expect(shockGap?.source).toBe("profileRule");
      expect(shockGap?.tagIds).toEqual(["Shock"]);
      expect(shockGap?.evidence.ruleIds).toEqual(["ailment-source-shock"]);
      expect(shockGap?.evidence.expectedSourceTagIds).toEqual(["Lightning"]);
      expect(shockGap?.evidence.activeSlotIds).toEqual([]);
      expect(shockGap?.openExplanations).toContain("alternativeSkillOrSupport");

      // Shapeshift is subsumed by Wolf and must NOT produce an extra conflict
      expect(
        result.findings.some((f) => f.tagIds.includes("Shapeshift")),
      ).toBe(false);
    });

    it("produces the exact same status and 3 findings when input order is reversed or Ranged is first", () => {
      const forward = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Ranged", "Shapeshift", "Fire", "Shock"]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      const rangedFirst = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Ranged", "Shock", "Fire", "Shapeshift", "Wolf"]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(rangedFirst).toEqual(forward);
    });

    it("stays low with all 3 findings even when Ranged is set as explicit primaryIdentity", () => {
      const plan = makePlan(["Ranged", "Wolf", "Shapeshift", "Fire", "Shock"], {
        profilePriorities: { primaryIdentity: "Ranged" },
      });

      const result = evaluateBuildProfilePlausibility({
        buildPlan: plan,
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(result.status).toBe("low");
      expect(result.priorities.primaryIdentity.value).toBe("Ranged");
      expect(result.priorities.primaryIdentity.source).toBe("explicit");
      expect(result.issues.map((f) => f.code)).toEqual([
        "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
        "ARCHETYPE_DAMAGE_UNSUPPORTED",
        "MECHANIC_SOURCE_UNRESOLVED",
      ]);
      // Priorities order findings without suppressing any finding
      expect(result.issues[0]?.matchesPriority).toBe(true);
    });
  });

  describe("2. Positive counter-check: Wolf + Shapeshift + Melee + Cold + Freeze", () => {
    it("evaluates as supported as a plan with LunarAssault as catalog Freeze option, without pretending active slots exist", () => {
      const plan = makePlan(["Wolf", "Shapeshift", "Melee", "Cold", "Freeze"]);

      const result = evaluateBuildProfilePlausibility({
        buildPlan: plan,
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(result.status).toBe("supported");
      expect(result.issues).toHaveLength(0);
      expect(result.dataLimitations).toHaveLength(0);
      expect(result.summary.activeEvidenceCount).toBe(0);
      expect(result.summary.catalogOptionCount).toBeGreaterThan(0);

      // No finding may fabricate active slot evidence when no slots are selected
      for (const finding of result.findings) {
        expect(finding.source).not.toBe("activeBuild");
        expect(finding.evidence.activeSlotIds).toEqual([]);
        expect(finding.evidence.activeSkillIds).toEqual([]);
        expect(finding.evidence.activeSupportIds).toEqual([]);
      }

      const freezeFinding = findByCode(
        result.supportedConnections,
        "MECHANIC_SOURCE_SUPPORTED",
      );
      expect(freezeFinding).toBeDefined();
      expect(freezeFinding?.source).toBe("catalogOption");
      expect(freezeFinding?.evidence.catalogSkillIds).toContain("LunarAssault");
      // WolfShred only CONSUMES Freeze (produces: []), so it must NOT be listed as a Freeze producer
      expect(freezeFinding?.evidence.catalogSkillIds).not.toContain(
        "WolfShred",
      );
      expect(freezeFinding?.evidence.ruleIds).toEqual(["ailment-source-freeze"]);

      const combined = findByCode(
        result.supportedConnections,
        "COMBINED_PRIMARY_SKILL_SUPPORTED",
      );
      expect(combined).toBeDefined();
      expect(combined?.tagIds).toEqual(["Wolf", "Cold", "Melee"]);
      expect(combined?.evidence.catalogSkillIds).toContain("LunarAssault");
    });

    it("does NOT treat WolfShred alone as an active Freeze producer when placed in the build", () => {
      const plan = makePlan(["Wolf", "Shapeshift", "Melee", "Cold", "Freeze"], {
        skillSlots: [
          {
            id: "slot-shred",
            role: "payoff",
            skillId: "WolfShred",
            variants: [],
          },
        ],
      });

      const result = evaluateBuildProfilePlausibility({
        buildPlan: plan,
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(result.status).toBe("conditional");
      const freezeConsumerOnly = findByCode(
        result.issues,
        "MECHANIC_CONSUMER_WITHOUT_ACTIVE_PRODUCER",
      );
      expect(freezeConsumerOnly).toBeDefined();
      expect(freezeConsumerOnly?.tagIds).toEqual(["Freeze"]);
      expect(freezeConsumerOnly?.evidence.activeSlotIds).toEqual([]);
      expect(freezeConsumerOnly?.evidence.consumerSlotIds).toEqual([
        "slot-shred",
      ]);
      expect(freezeConsumerOnly?.evidence.catalogSkillIds).toContain(
        "LunarAssault",
      );
      expect(freezeConsumerOnly?.evidence.catalogSkillIds).not.toContain(
        "WolfShred",
      );
    });
  });

  describe("3. Active Shock support resolves only the Shock gap (and respects active variants & consumer-only distinction)", () => {
    const wolfFireShockTags = [
      "Wolf",
      "Ranged",
      "Shapeshift",
      "Fire",
      "Shock",
    ] as const;

    it("resolves ONLY the Shock gap with an active Shock-producing support, and toggles cleanly on variant switch in both directions", () => {
      const baseSlots: BuildSkillSlot[] = [
        {
          id: "slot-pounce",
          role: "setup",
          skillId: "WolfPounce",
          activeVariantId: "var-shock",
          variants: [
            {
              id: "var-shock",
              name: "Shocking Leap",
              supportIds: ["ShockingLeapSupport"],
            },
            {
              id: "var-plain",
              name: "No Shock Support",
              supportIds: [],
            },
          ],
        },
      ];

      // A) Active variant has ShockingLeapSupport -> Shock resolved as active alternative source;
      //    Wolf+Ranged and Wolf+Fire remain untouched!
      const withShockActive = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(wolfFireShockTags, { skillSlots: baseSlots }),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(withShockActive.status).toBe("low");
      expect(withShockActive.issues.map((f) => f.code)).toEqual([
        "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
        "ARCHETYPE_DAMAGE_UNSUPPORTED",
      ]);

      const activeShock = findByCode(
        withShockActive.supportedConnections,
        "MECHANIC_ACTIVE_ALTERNATIVE_SOURCE",
      );
      expect(activeShock).toBeDefined();
      expect(activeShock?.source).toBe("activeBuild");
      expect(activeShock?.tagIds).toEqual(["Shock"]);
      expect(activeShock?.evidence.activeSlotIds).toEqual(["slot-pounce"]);
      expect(activeShock?.evidence.activeSupportIds).toEqual([
        "ShockingLeapSupport",
      ]);
      expect(activeShock?.evidence.ruleIds).toEqual(["ailment-source-shock"]);

      // B) Switch activeVariantId to inactive variant (var-plain) -> Shock gap returns!
      const withShockInactive = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(wolfFireShockTags, {
          skillSlots: [
            {
              ...baseSlots[0]!,
              activeVariantId: "var-plain",
            },
          ],
        }),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(withShockInactive.status).toBe("low");
      expect(withShockInactive.issues.map((f) => f.code)).toEqual([
        "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
        "ARCHETYPE_DAMAGE_UNSUPPORTED",
        "MECHANIC_SOURCE_UNRESOLVED",
      ]);
      expect(
        findByCode(
          withShockInactive.supportedConnections,
          "MECHANIC_ACTIVE_ALTERNATIVE_SOURCE",
        ),
      ).toBeUndefined();

      // C) Switch back to var-shock -> Shock gap resolves again!
      const switchedBack = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(wolfFireShockTags, {
          skillSlots: [
            {
              ...baseSlots[0]!,
              activeVariantId: "var-shock",
            },
          ],
        }),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });
      expect(switchedBack).toEqual(withShockActive);

      // D) Remove the support completely from var-shock -> Shock gap returns!
      const supportRemoved = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(wolfFireShockTags, {
          skillSlots: [
            {
              ...baseSlots[0]!,
              activeVariantId: "var-shock",
              variants: [
                {
                  id: "var-shock",
                  name: "Shocking Leap",
                  supportIds: [],
                },
              ],
            },
          ],
        }),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });
      expect(supportRemoved.issues.map((f) => f.code)).toEqual([
        "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
        "ARCHETYPE_DAMAGE_UNSUPPORTED",
        "MECHANIC_SOURCE_UNRESOLVED",
      ]);
    });

    it("does NOT heal a Shock gap when a slot only CONSUMES Shock (via skill or support addsConsumes)", () => {
      const fixtureSkill = createFixtureSkill({
        id: "FixtureShockConsumerSkill",
        name: "Shock Consumer",
        tags: ["attack", "melee", "wolf"],
        skillTypes: ["Attack", "Melee", "Wolf"],
        produces: [],
        consumes: ["Shock"],
      });
      const fixtureConsumerSupport = createFixtureSupport({
        id: "FixtureShockConsumerSupport",
        name: "Shock Consumer Support",
        addsProduces: [],
        addsConsumes: ["Shock"],
      });

      const plan = makePlan(wolfFireShockTags, {
        skillSlots: [
          {
            id: "slot-consumer",
            role: "payoff",
            skillId: fixtureSkill.id,
            activeVariantId: "v1",
            variants: [
              {
                id: "v1",
                name: "Consumer Only",
                supportIds: [fixtureConsumerSupport.id],
              },
            ],
          },
        ],
      });

      const result = evaluateBuildProfilePlausibility({
        buildPlan: plan,
        catalog: {
          skills: [...realCatalog.skills, fixtureSkill],
          supports: [...realCatalog.supports, fixtureConsumerSupport],
        },
        profileRules: profileRulesDataset,
      });

      const shockGap = findByCode(result.issues, "MECHANIC_SOURCE_UNRESOLVED");
      expect(shockGap).toBeDefined();
      expect(shockGap?.evidence.activeSlotIds).toEqual([]);
      expect(shockGap?.evidence.consumerSlotIds).toEqual(["slot-consumer"]);
    });
  });

  describe("4. Edge cases, neutral tags, missing data, non-Wolf positive cases & multi-slot setups", () => {
    it("treats empty, defense-only, and custom-only profiles as open with zero conflicts", () => {
      for (const tags of [
        [],
        ["Armour", "EnergyShield", "Life", "Mana", "Block", "Evasion"],
        ["CustomHomebrewTag", "LeagueStarter"],
        ["Armour", "CustomHomebrewTag"],
      ]) {
        const result = evaluateBuildProfilePlausibility({
          buildPlan: makePlan(tags),
          catalog: realCatalogIndex,
          profileRules: profileRulesDataset,
        });
        expect(result.status).toBe("open");
        expect(result.issues).toHaveLength(0);
        expect(result.findings).toHaveLength(0);
      }
    });

    it("keeps Defense and unknown custom tags completely neutral when combined with an offensive profile", () => {
      const base = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Melee", "Cold", "Freeze"]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      const withDefenseAndCustom = evaluateBuildProfilePlausibility({
        buildPlan: makePlan([
          "Wolf",
          "Melee",
          "Cold",
          "Freeze",
          "Armour",
          "EnergyShield",
          "Life",
          "MyCustomTag",
        ]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(withDefenseAndCustom.status).toBe(base.status);
      expect(withDefenseAndCustom.findings).toEqual(base.findings);
      expect(withDefenseAndCustom.ignoredCustomTagIds).toEqual(["MyCustomTag"]);
    });

    it("never treats missing catalog or missing profile rules as contradictions", () => {
      // Empty catalog -> open (only dataLimitations, zero mismatches/gaps)
      const emptyCatalogResult = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Ranged", "Fire", "Shock"]),
        catalog: { skills: [], supports: [] },
        profileRules: [],
      });

      expect(emptyCatalogResult.status).toBe("open");
      expect(emptyCatalogResult.issues).toHaveLength(0);
      expect(emptyCatalogResult.summary.mismatchCount).toBe(0);
      expect(emptyCatalogResult.summary.gapCount).toBe(0);
      expect(emptyCatalogResult.dataLimitations.length).toBeGreaterThan(0);

      // Populated catalog + missing profile rules on a Cold/Shock build -> conditional (partial missing data, not low)
      const missingRulesResult = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Melee", "Cold", "Shock"]),
        catalog: realCatalogIndex,
        profileRules: [],
      });

      expect(missingRulesResult.status).toBe("conditional");
      expect(missingRulesResult.issues).toHaveLength(0);
      expect(
        findByCode(missingRulesResult.dataLimitations, "MISSING_PROFILE_RULE"),
      ).toBeDefined();
    });

    it("handles unresolved slot skillIds gracefully as neutral metadata", () => {
      const result = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Melee", "Cold", "Freeze"], {
          skillSlots: [
            {
              id: "slot-unknown",
              role: "clear",
              skillId: "NonExistentSkillId",
              variants: [],
            },
          ],
        }),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(result.status).toBe("supported");
      expect(result.unresolvedSlotIds).toEqual(["slot-unknown"]);
    });

    it("validates non-Wolf positive cases (Bear + Melee + Fire + Rage, Spell + Fire + Ignite)", () => {
      const bearFireRage = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Bear", "Shapeshift", "Melee", "Fire", "Rage"]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(bearFireRage.status).toBe("supported");
      expect(bearFireRage.issues).toHaveLength(0);
      expect(
        findByCode(
          bearFireRage.supportedConnections,
          "COMBINED_PRIMARY_SKILL_SUPPORTED",
        )?.evidence.catalogSkillIds,
      ).toContain("BearFuryOfTheMountain");

      const fireSpellIgnite = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Spell", "Fire", "Ignite"]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(fireSpellIgnite.status).toBe("supported");
      expect(fireSpellIgnite.issues).toHaveLength(0);
      expect(
        findByCode(
          fireSpellIgnite.supportedConnections,
          "COMBAT_STYLE_DAMAGE_SUPPORTED",
        )?.tagIds,
      ).toEqual(["Fire", "Spell"]);
    });

    it("distinguishes explicitChanceRequired ailments (Bleed / Poison) from hitContribution ailments", () => {
      const bleedPlan = makePlan(["Melee", "Physical", "Bleed"]);
      const result = evaluateBuildProfilePlausibility({
        buildPlan: bleedPlan,
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(result.status).toBe("conditional");
      const bleedFinding = findByCode(
        result.issues,
        "MECHANIC_EXPLICIT_SOURCE_REQUIRED",
      );
      expect(bleedFinding).toBeDefined();
      expect(bleedFinding?.evidence.ruleIds).toEqual(["ailment-source-bleed"]);
      expect(bleedFinding?.openExplanations).toContain("explicitChanceSource");
    });

    it("recognizes intentional multi-slot Setup -> Payoff synergies and multi-slot profile splits", () => {
      // A) Multi-slot Freeze Setup (LunarAssault) -> Payoff (WolfShred) + alternative Shock slot
      const multiSlotWolf = makePlan(
        ["Wolf", "Shapeshift", "Melee", "Cold", "Freeze", "Shock"],
        {
          skillSlots: [
            {
              id: "slot-setup",
              role: "setup",
              skillId: "LunarAssault",
              variants: [],
            },
            {
              id: "slot-payoff",
              role: "payoff",
              skillId: "WolfShred",
              variants: [],
            },
            {
              id: "slot-shock",
              role: "utility",
              skillId: "WolfPounce",
              activeVariantId: "v1",
              variants: [
                {
                  id: "v1",
                  name: "Shocking Leap",
                  supportIds: ["ShockingLeapSupport"],
                },
              ],
            },
          ],
        },
      );

      const wolfResult = evaluateBuildProfilePlausibility({
        buildPlan: multiSlotWolf,
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(wolfResult.status).toBe("strong");
      expect(wolfResult.issues).toHaveLength(0);
      const multiSlotSynergy = findByCode(
        wolfResult.supportedConnections,
        "MULTI_SLOT_SYNERGY_SUPPORTED",
      );
      expect(multiSlotSynergy).toBeDefined();
      expect(multiSlotSynergy?.tagIds).toEqual(["Freeze"]);
      expect(multiSlotSynergy?.evidence.activeSlotIds).toEqual(["slot-setup"]);
      expect(multiSlotSynergy?.evidence.consumerSlotIds).toEqual([
        "slot-payoff",
      ]);

      // B) Pairwise-only matches across different skills (Wyvern + Melee + Fire):
      //    WyvernRend (Wyvern + Melee) and WyvernFlameBreath (Wyvern + Fire) exist separately,
      //    but no single skill combines Wyvern + Melee + Fire.
      const wyvernPlanOnly = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wyvern", "Melee", "Fire"]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(wyvernPlanOnly.status).toBe("conditional");
      expect(
        findByCode(wyvernPlanOnly.issues, "NO_SINGLE_COMBINED_PRIMARY_SKILL")
          ?.tagIds,
      ).toEqual(["Wyvern", "Fire", "Melee"]);

      const wyvernMultiSlot = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wyvern", "Melee", "Fire"], {
          skillSlots: [
            {
              id: "slot-rend",
              role: "clear",
              skillId: "WyvernRend",
              variants: [],
            },
            {
              id: "slot-breath",
              role: "payoff",
              skillId: "WyvernFlameBreath",
              variants: [],
            },
          ],
        }),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(wyvernMultiSlot.status).toBe("conditional");
      const splitFinding = findByCode(
        wyvernMultiSlot.issues,
        "MULTI_SLOT_SPLIT_PROFILE",
      );
      expect(splitFinding).toBeDefined();
      expect(splitFinding?.source).toBe("activeBuild");
      expect(splitFinding?.evidence.activeSlotIds).toEqual([
        "slot-breath",
        "slot-rend",
      ]);
      expect(splitFinding?.openExplanations).toEqual(["multiSlotSetup"]);
    });

    it("produces identical results whether given a raw catalog or a reusable prebuilt catalog index", () => {
      const plan = makePlan(["Wolf", "Ranged", "Shapeshift", "Fire", "Shock"]);
      const fromRaw = evaluateBuildProfilePlausibility({
        buildPlan: plan,
        catalog: realCatalog,
        profileRules: profileRulesDataset.rules,
      });
      const fromIndex = evaluateBuildProfilePlausibility({
        buildPlan: plan,
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(fromRaw).toEqual(fromIndex);
    });

    it("resolves Meta-socketed active skill producers via resolveSlotMechanics and ignores inactive variants", () => {
      const socketedShockSkill = createFixtureSkill({
        id: "FixtureShockMark",
        name: "Shock Mark",
        tags: ["mark", "lightning"],
        skillTypes: ["Mark", "Lightning"],
        produces: ["Shock"],
        consumes: [],
      });

      const slotsActive: BuildSkillSlot[] = [
        {
          id: "slot-meta",
          role: "setup",
          skillId: "WolfPounce",
          activeVariantId: "v-socketed",
          variants: [
            {
              id: "v-socketed",
              name: "Socketed Shock Mark",
              supportIds: [],
              socketedSkillIds: [socketedShockSkill.id],
            },
            {
              id: "v-empty",
              name: "Empty",
              supportIds: [],
            },
          ],
        },
      ];

      const catalogWithMeta = {
        skills: [...realCatalog.skills, socketedShockSkill],
        supports: realCatalog.supports,
      };

      const activeResult = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Melee", "Cold", "Shock"], {
          skillSlots: slotsActive,
        }),
        catalog: catalogWithMeta,
        profileRules: profileRulesDataset,
      });

      expect(activeResult.status).toBe("supported");
      const activeAlt = findByCode(
        activeResult.supportedConnections,
        "MECHANIC_ACTIVE_ALTERNATIVE_SOURCE",
      );
      expect(activeAlt?.evidence.activeSlotIds).toEqual(["slot-meta"]);
      expect(activeAlt?.evidence.activeSkillIds).toEqual([
        socketedShockSkill.id,
      ]);

      const inactiveResult = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Melee", "Cold", "Shock"], {
          skillSlots: [{ ...slotsActive[0]!, activeVariantId: "v-empty" }],
        }),
        catalog: catalogWithMeta,
        profileRules: profileRulesDataset,
      });

      expect(inactiveResult.status).toBe("conditional");
      expect(
        findByCode(inactiveResult.issues, "MECHANIC_SOURCE_UNRESOLVED"),
      ).toBeDefined();
    });

    it("uses explicit priorities to order equal-severity findings without suppressing any finding", () => {
      // Wolf has neither Fire nor Chaos skills -> two equal-severity ARCHETYPE_DAMAGE_UNSUPPORTED gaps
      const defaultOrder = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Melee", "Fire", "Chaos"]),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      const chaosPrioritized = evaluateBuildProfilePlausibility({
        buildPlan: makePlan(["Wolf", "Melee", "Fire", "Chaos"], {
          profilePriorities: { primaryDamage: "Chaos" },
        }),
        catalog: realCatalogIndex,
        profileRules: profileRulesDataset,
      });

      expect(defaultOrder.status).toBe("low");
      expect(chaosPrioritized.status).toBe("low");
      expect(defaultOrder.issues).toHaveLength(2);
      expect(chaosPrioritized.issues).toHaveLength(2);
      // Both gaps are always preserved; explicit primaryDamage moves Chaos ahead of Fire
      expect(defaultOrder.issues.map((f) => f.tagIds)).toEqual([
        ["Wolf", "Fire"],
        ["Wolf", "Chaos"],
      ]);
      expect(chaosPrioritized.issues.map((f) => f.tagIds)).toEqual([
        ["Wolf", "Chaos"],
        ["Wolf", "Fire"],
      ]);
    });
  });
});
