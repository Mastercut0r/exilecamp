import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import {
  createEmptyBuildPlan,
  parseBuildPlanJson,
  serializeBuildPlanJson,
} from "./build-plan.js";
import { suggestProducerSupportsForMechanics } from "./combo-suggestions.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { evaluateSupportTargets } from "./meta-skill-sockets.js";
import {
  checkSupportCompatibility,
  getCompatibleSupports,
  getSupportedSkillEffects,
  isSupportCompatible,
  matchesExcludeSkillTypes,
  matchesRequireSkillTypes,
  validateSupportSetup,
  type SkillCompatibilityInput,
  type SupportCompatibilityInput,
} from "./support-compatibility.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { compareSupportVariants } from "./variant-comparison.js";

const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const MOONBEAM = "WolfLunarBlessingBeamAttackPlayer";

function skill(id: string): SkillDefinition {
  const found = skills.find((entry) => entry.id === id);
  if (!found) throw new Error(`Skill ${id} missing`);
  return found;
}

function support(name: string): SupportDefinition {
  const found = supports.find((entry) => entry.name === name);
  if (!found) throw new Error(`Support ${name} missing`);
  return found;
}

function rule(
  id: string,
  rules: Partial<SupportCompatibilityInput> = {},
): SupportCompatibilityInput {
  return {
    id,
    gemFamily: id,
    requireSkillTypes: [],
    excludeSkillTypes: [],
    addSkillTypes: [],
    ...rules,
  };
}

function matchesTypes(types: readonly string[], entry: SupportDefinition) {
  return (
    matchesRequireSkillTypes(entry.requireSkillTypes, types) &&
    !matchesExcludeSkillTypes(entry.excludeSkillTypes, types)
  );
}

const lunarBlessing = skill("WolfLunarBlessing");

describe("supports through secondary skills (#230)", () => {
  it("offers Cold Attunement on Lunar Blessing only for its Moonbeam", () => {
    expect(
      getSupportedSkillEffects(lunarBlessing, support("Cold Attunement")),
    ).toEqual({ main: false, secondaryEffectIds: [MOONBEAM] });
    expect(
      isSupportCompatible(lunarBlessing, support("Cold Attunement")),
    ).toBe(true);
    // Without the secondary skill it does not fit.
    expect(
      isSupportCompatible(
        { skillTypes: lunarBlessing.skillTypes },
        support("Cold Attunement"),
      ),
    ).toBe(false);
  });

  it("adds 162 supports to Lunar Blessing and never removes one", () => {
    const list = (input: SkillCompatibilityInput) =>
      getCompatibleSupports(input, supports, { lineage: "exclude" });
    const before = new Set(list({ skillTypes: lunarBlessing.skillTypes }));
    const after = list(lunarBlessing);
    expect(after.filter((entry) => !before.has(entry))).toHaveLength(162);
    expect(after.filter((entry) => before.has(entry))).toHaveLength(before.size);
  });

  it("keeps supports that exclude triggered skills off the Moonbeam", () => {
    const excluding = supports.filter((entry) =>
      matchesExcludeSkillTypes(entry.excludeSkillTypes, ["Triggered"]),
    );
    expect(excluding.length).toBeGreaterThan(0);
    for (const entry of excluding) {
      const effects = getSupportedSkillEffects(lunarBlessing, entry);
      expect(effects.secondaryEffectIds, entry.id).toEqual([]);
      expect(isSupportCompatible(lunarBlessing, entry), entry.id).toBe(
        matchesTypes(lunarBlessing.skillTypes, entry),
      );
    }
  });

  it("agrees with checking every granted skill on its own, for all skills with secondary skills and a sample of others", () => {
    const sample = skills.filter(
      (entry, index) => (entry.secondarySkills?.length ?? 0) > 0 || index % 15 === 0,
    );
    for (const entry of sample) {
      const effects = [
        entry.skillTypes,
        ...(entry.metaSocketRules ? [] : (entry.secondarySkills ?? [])).map(
          (secondary) => secondary.skillTypes,
        ),
      ];
      const expected = supports
        .filter((candidate) =>
          effects.some((types) => matchesTypes(types, candidate)),
        )
        .map((candidate) => candidate.id);
      const actual = supports
        .filter((candidate) => isSupportCompatible(entry, candidate))
        .map((candidate) => candidate.id);
      expect(actual, entry.id).toEqual(expected);
    }
  });

  // In-game tooltip of Cold Mastery, checked by the PO on 2026-12-30.
  it.each<[string, boolean, readonly string[]]>([
    ["HeraldOfIce", true, []],
    ["WolfArcticHowl", true, []],
    ["FrostBomb", true, []],
    ["WolfLunarBlessing", true, [MOONBEAM]],
    ["LunarAssault", true, []],
    ["WolfShred", false, ["IceFragmentsPlayer"]],
    ["SolarOrb", false, []],
    ["WolfCrossSlash", false, []],
    ["OverwhelmingPresence", false, []],
  ])("matches the in-game tooltip: Cold Mastery on %s", (id, main, secondaryEffectIds) => {
    expect(getSupportedSkillEffects(skill(id), support("Cold Mastery"))).toEqual({
      main,
      secondaryEffectIds,
    });
  });

  it("matches the in-game tooltip: Cold Mastery on Pounce only through Freezing Mark", () => {
    const pounce = skill("WolfPounce");
    const coldMastery = support("Cold Mastery");
    for (const secondary of pounce.secondarySkills!) {
      expect(getSupportedSkillEffects(secondary, coldMastery).main).toBe(false);
    }
    const { attribution, compatibility } = evaluateSupportTargets(pounce, coldMastery, [
      skill("FreezingMark"),
    ]);
    expect(compatibility.compatible).toBe(true);
    expect(attribution.scope).toBe("socketedOnly");
  });
});

describe("addSkillTypes with secondary skills (#230)", () => {
  const gem: SkillCompatibilityInput = {
    skillTypes: ["Buff"],
    secondarySkills: [{ effectId: "Beam", skillTypes: ["Hit"] }],
  };
  const onBeam = rule("OnBeam", {
    requireSkillTypes: ["Hit"],
    addSkillTypes: ["Slow"],
  });
  const needsSlow = rule("NeedsSlow", { requireSkillTypes: ["Slow"] });

  it("adds types only to the skill the support matches", () => {
    expect(getSupportedSkillEffects(gem, needsSlow, [onBeam])).toEqual({
      main: false,
      secondaryEffectIds: ["Beam"],
    });
    const needsSlowBuff = rule("NeedsSlowBuff", {
      requireSkillTypes: ["Slow", "Buff", "AND"],
    });
    expect(isSupportCompatible(gem, needsSlowBuff, [onBeam])).toBe(false);

    const buffWithoutSlow = rule("BuffWithoutSlow", {
      requireSkillTypes: ["Buff"],
      excludeSkillTypes: ["Slow"],
    });
    expect(isSupportCompatible(gem, buffWithoutSlow, [onBeam])).toBe(true);
    expect(validateSupportSetup(gem, [onBeam, buffWithoutSlow]).valid).toBe(true);
  });

  it("follows chains of added types regardless of socket order", () => {
    const afterSlow = rule("AfterSlow", {
      requireSkillTypes: ["Slow"],
      addSkillTypes: ["Late"],
    });
    const needsLate = rule("NeedsLate", { requireSkillTypes: ["Late"] });
    expect(isSupportCompatible(gem, needsLate, [afterSlow, onBeam])).toBe(true);
    expect(isSupportCompatible(gem, needsLate, [afterSlow])).toBe(false);
  });

  it("reports a conflict on the secondary skill with its cause", () => {
    const hitWithoutSlow = rule("HitWithoutSlow", {
      requireSkillTypes: ["Hit"],
      excludeSkillTypes: ["Slow"],
    });
    expect(checkSupportCompatibility(gem, hitWithoutSlow, [onBeam]).reasons).toEqual([
      "excludedSkillType",
    ]);
    expect(checkSupportCompatibility(gem, onBeam, [hitWithoutSlow])).toMatchObject({
      reasons: ["breaksSocketedSupport"],
      conflictingSupportIds: ["HitWithoutSlow"],
    });
    expect(validateSupportSetup(gem, [onBeam, hitWithoutSlow]).issues).toEqual([
      {
        supportId: "HitWithoutSlow",
        reasons: ["excludedSkillType"],
        conflictingSupportIds: ["OnBeam"],
      },
    ]);
  });
});

describe("unchanged skills (#230)", () => {
  it.each(["WolfPounce", "MirageArcher", "MirageDeadeye"])(
    "judges Meta skill %s by its main skill only",
    (id) => {
      const meta = skill(id);
      expect(meta.metaSocketRules).toBeDefined();
      expect(meta.secondarySkills?.length).toBeGreaterThan(0);
      for (const entry of supports) {
        expect(isSupportCompatible(meta, entry), entry.id).toBe(
          matchesTypes(meta.skillTypes, entry),
        );
      }
      const { attribution } = evaluateSupportTargets(meta, support("Cold Attunement"));
      expect(attribution).not.toHaveProperty("supportedSecondaryEffectIds");
    },
  );

  it.each(["WolfPounce", "MirageArcher", "MirageDeadeye"])(
    "ranks supports for Meta skill %s as if it had no secondary skills",
    (id) => {
      const { secondarySkills: _, ...withoutSecondary } = skill(id);
      const socketed = supports
        .filter((entry) => isSupportCompatible(skill(id), entry) && !entry.isLineage)
        .slice(0, 3);
      // The result embeds the skill itself, so its input field is left out.
      const explore = (meta: SkillDefinition, entry: SupportDefinition) =>
        JSON.stringify(
          exploreCompatibleSupports(meta, "clear", supports, {
            focusTags: ["Cold", "Freeze"],
            socketedSupportIds: [entry.id],
          }).groups,
          (key, value: unknown) => (key === "secondarySkills" ? undefined : value),
        );
      for (const entry of socketed) {
        expect(
          explore(skill(id), entry) === explore(withoutSecondary, entry),
          entry.id,
        ).toBe(true);
      }
    },
  );

  it("keeps the conflict between Pounce's socketed Biting Frost and Freeze", () => {
    const { groups } = exploreCompatibleSupports(skill("WolfPounce"), "clear", supports, {
      focusTags: ["Cold", "Freeze"],
      socketedSupportIds: [support("Biting Frost I").id],
    });
    for (const family of ["Freeze", "Deep Freeze"]) {
      expect(
        groups.find((group) => group.gemFamily === family)!.recommendationScore,
        family,
      ).toBeLessThan(0);
    }
  });

  it("adds no secondary attribution to skills without secondary skills", () => {
    const { attribution } = evaluateSupportTargets(
      skill("LunarAssault"),
      support("Cold Attunement"),
    );
    expect(attribution).toEqual({
      scope: "mainOnly",
      supportsMainSkill: true,
      supportedSocketedSkillIds: [],
      totalSocketedSkillCount: 0,
    });
  });
});

describe("one decision everywhere (#230)", () => {
  const coldAttunement = support("Cold Attunement");
  const variant = {
    id: "variant-1",
    name: "Moonbeam",
    supportIds: [coldAttunement.id, support("Cooldown Recovery I").id],
  };

  it.each(["WolfLunarBlessing", "WolfShred", "FireTrap", "WolfPounce"])(
    "gives the same verdict in list, socket check and comparison for %s",
    (id) => {
      const target = skill(id);
      const listed = new Set(
        exploreCompatibleSupports(target, "utility", supports, {
          lineage: "include",
        }).groups.flatMap((group) =>
          group.variants.map((entry) => entry.support.id),
        ),
      );
      for (const entry of supports) {
        const verdict = isSupportCompatible(target, entry);
        expect(listed.has(entry.id), entry.id).toBe(verdict);
        expect(validateSupportSetup(target, [entry]).valid, entry.id).toBe(verdict);
        expect(
          evaluateSupportTargets(target, entry).compatibility.compatible,
          entry.id,
        ).toBe(verdict);
      }
    },
  );

  it("names the affected skills in the explorer", () => {
    const { groups } = exploreCompatibleSupports(lunarBlessing, "utility", supports);
    const targetOf = (name: string) =>
      groups
        .flatMap((group) => group.variants)
        .find((entry) => entry.support.name === name)?.supportTargets;
    expect(targetOf("Cold Attunement")).toMatchObject({
      scope: "secondaryOnly",
      supportsMainSkill: false,
      supportedSecondaryEffectIds: [MOONBEAM],
    });
    expect(targetOf("Cold Mastery")).toMatchObject({
      scope: "mainAndSecondary",
      supportsMainSkill: true,
    });
    expect(targetOf("Prolonged Duration I")).toMatchObject({
      scope: "mainOnly",
      supportedSecondaryEffectIds: [],
    });
  });

  it("shows secondary-skill reasons (never main-skill reasons) for a support that only affects Moonbeam (#230, #447)", () => {
    const variants = exploreCompatibleSupports(lunarBlessing, "utility", supports, {
      focusTags: ["Cold"],
    }).groups.flatMap((group) => group.variants);
    const byName = (name: string) =>
      variants.find((entry) => entry.support.name === name);
    const coldAttunementReason = byName("Cold Attunement")?.cardDisplay?.rankingReason;
    expect(coldAttunementReason).toMatchObject({
      code: "directPrimaryDamageMatch",
      target: {
        targetKind: "secondary",
        skillName: { en: "Moonbeam", de: "Mondstrahl" },
      },
    });
    const armourExplosionReason = byName("Armour Explosion")?.cardDisplay?.rankingReason;
    expect(armourExplosionReason).toMatchObject({
      kind: "openCondition",
      code: "unprovenSelfTriggerMechanic",
      mechanic: "ArmourBreak",
      target: {
        targetKind: "secondary",
        skillName: { en: "Moonbeam", de: "Mondstrahl" },
      },
    });
    expect(byName("Cold Mastery")?.cardDisplay?.rankingReason).toBeDefined();
  });

  it("accepts the setup in the variant comparison and keeps it on export and import", () => {
    const [evaluation] = compareSupportVariants([variant], supports, {
      skill: lunarBlessing,
    }).variants;
    expect(evaluation?.evaluation.setupValidation).toEqual({ valid: true, issues: [] });

    const plan = createEmptyBuildPlan({
      id: "plan",
      name: "Wolf",
      className: "Druid",
      skillSlots: [
        {
          id: "slot",
          role: "utility",
          skillId: lunarBlessing.id,
          activeVariantId: variant.id,
          variants: [variant],
        },
      ],
    });
    const parsed = parseBuildPlanJson(serializeBuildPlanJson(plan));
    expect(parsed.ok && parsed.buildPlan.skillSlots).toEqual(plan.skillSlots);
  });

  it("suggests a missing mechanic's support for slots that fit through a secondary skill", () => {
    const producer = supports.find(
      (entry) =>
        entry.addsProduces.length > 0 &&
        isSupportCompatible(lunarBlessing, entry) &&
        !matchesTypes(lunarBlessing.skillTypes, entry),
    )!;
    const suggestions = suggestProducerSupportsForMechanics(
      [producer.addsProduces[0]!],
      supports,
      [
        {
          slotId: "slot",
          role: "utility",
          skill: lunarBlessing,
          activeSupports: [],
        } as unknown as Parameters<typeof suggestProducerSupportsForMechanics>[2][number],
      ],
    );
    expect(suggestions.map((entry) => entry.support.id)).toContain(producer.id);
  });
});
