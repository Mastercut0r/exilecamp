import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  addSkillSlot,
  analyzeMacroCombos,
  checkMetaSocketSkillCompatibility,
  createEmptyBuildPlan,
  duplicateSlotVariant,
  evaluateSupportTargets,
  exploreCompatibleMetaSocketSkills,
  exploreCompatibleSupports,
  getEffectiveMetaSocketedSkillTypes,
  getMetaSocketBehaviorMode,
  getMetaSocketBehaviorNote,
  getMetaSocketRuleHint,
  getVariantSocketedSkillIds,
  getVariantTotalSocketCount,
  isMetaSocketSkill,
  parseBuildPlanJson,
  serializeBuildPlanJson,
  setSlotVariantSocketedSkills,
  setSlotVariantSupports,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
  type SkillDefinition,
  type SupportDefinition,
} from "./index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");

const SKILLS_DATASET = JSON.parse(
  readFileSync(path.join(REPO_ROOT, "data/generated/skills.json"), "utf8"),
) as GeneratedSkillsDataset;

const SUPPORTS_DATASET = JSON.parse(
  readFileSync(path.join(REPO_ROOT, "data/generated/supports.json"), "utf8"),
) as GeneratedSupportsDataset;

const SKILLS_BY_ID = new Map<string, SkillDefinition>(
  SKILLS_DATASET.skills.map((skill) => [skill.id, skill]),
);

const SUPPORTS_BY_ID = new Map<string, SupportDefinition>(
  SUPPORTS_DATASET.supports.map((support) => [support.id, support]),
);

describe("meta-skill-sockets against PoE 2 generated datasets", () => {
  it("identifies Pounce as a Meta skill accepting Freezing Mark and other triggerable Marks", () => {
    const pounce = SKILLS_BY_ID.get("WolfPounce");
    const freezingMark = SKILLS_BY_ID.get("FreezingMark");
    const lunarAssault = SKILLS_BY_ID.get("LunarAssault");

    expect(pounce).toBeDefined();
    expect(freezingMark).toBeDefined();
    expect(lunarAssault).toBeDefined();

    expect(isMetaSocketSkill(pounce!)).toBe(true);
    expect(isMetaSocketSkill(lunarAssault!)).toBe(false);
    expect(getMetaSocketRuleHint(pounce!)?.en).toBe("Mark skills");
    expect(getMetaSocketRuleHint(pounce!)?.de).toContain("Mal-Skills");

    // Freezing Mark is compatible with Pounce
    const freezingCompat = checkMetaSocketSkillCompatibility(
      pounce!,
      freezingMark!,
    );
    expect(freezingCompat.compatible).toBe(true);
    expect(freezingCompat.reasons).toEqual([]);

    // Non-Mark skills and self-socketing are rejected
    const lunarCompat = checkMetaSocketSkillCompatibility(
      pounce!,
      lunarAssault!,
    );
    expect(lunarCompat.compatible).toBe(false);
    expect(lunarCompat.reasons).toContain("missingRequiredSkillType");

    const selfCompat = checkMetaSocketSkillCompatibility(pounce!, pounce!);
    expect(selfCompat.compatible).toBe(false);
    expect(selfCompat.reasons).toContain("cannotSocketSelf");

    // Already-socketed active skill is flagged as duplicate
    const dupCompat = checkMetaSocketSkillCompatibility(
      pounce!,
      freezingMark!,
      [freezingMark!],
    );
    expect(dupCompat.compatible).toBe(false);
    expect(dupCompat.reasons).toContain("alreadySocketed");
  });

  it("ranks Freezing Mark first for a Cold/Freeze build when exploring Pounce meta sockets", () => {
    const pounce = SKILLS_BY_ID.get("WolfPounce")!;
    const result = exploreCompatibleMetaSocketSkills(
      pounce,
      SKILLS_DATASET.skills,
      {
        focusTags: ["Cold", "Freeze", "Wolf"],
      },
    );

    expect(result.isMetaSkill).toBe(true);
    expect(result.totalCompatibleCount).toBeGreaterThanOrEqual(4);
    expect(result.skills.some((entry) => entry.skill.id === "FreezingMark")).toBe(
      true,
    );
    // Freezing Mark matches both Cold and Freeze focus tags, so it ranks at the top
    expect(result.skills[0]?.skill.id).toBe("FreezingMark");
    expect(result.skills[0]?.matchedFocusTags).toEqual(
      expect.arrayContaining(["Cold", "Freeze"]),
    );

    // Search filter finds Freezing Mark cleanly
    const searchResult = exploreCompatibleMetaSocketSkills(
      pounce,
      SKILLS_DATASET.skills,
      {
        searchQuery: "freezing",
      },
    );
    expect(searchResult.skills.map((entry) => entry.skill.id)).toEqual([
      "FreezingMark",
    ]);
  });

  it("enforces weapon compatibility for Ancestral Warrior Totem (Mace attacks only) and supports Blasphemy/Hand of Chayula", () => {
    const totem = SKILLS_BY_ID.get("AncestralWarriorTotem")!;
    const blasphemy = SKILLS_BY_ID.get("Blasphemy")!;
    const handOfChayula = SKILLS_BY_ID.get("HandOfChayula")!;

    const totemResult = exploreCompatibleMetaSocketSkills(
      totem,
      SKILLS_DATASET.skills,
    );
    expect(totemResult.isMetaSkill).toBe(true);
    expect(totemResult.skills.length).toBeGreaterThan(0);
    // Every compatible attack with weapon requirements must accept Mace (directly or via Any Martial Weapon)
    for (const entry of totemResult.skills) {
      if (entry.skill.weaponRequirements.length > 0) {
        expect(
          entry.skill.weaponRequirements.some((w) => {
            const lower = w.toLowerCase();
            return (
              lower.includes("mace") ||
              lower.includes("any martial weapon") ||
              lower.includes("any melee")
            );
          }),
        ).toBe(true);
      }
    }
    // Bow/Talisman attacks must be excluded from Mace-only Ancestral Warrior Totem
    expect(
      totemResult.skills.some((entry) => entry.skill.name === "Lightning Arrow"),
    ).toBe(false);
    expect(
      totemResult.skills.some((entry) => entry.skill.id === "MoltenCrash"),
    ).toBe(false);

    const blasphemyResult = exploreCompatibleMetaSocketSkills(
      blasphemy,
      SKILLS_DATASET.skills,
    );
    expect(blasphemyResult.isMetaSkill).toBe(true);
    expect(blasphemyResult.skills.length).toBeGreaterThanOrEqual(5);
    expect(
      blasphemyResult.skills.every((entry) =>
        entry.skill.skillTypes.includes("AppliesCurse"),
      ),
    ).toBe(true);

    const handResult = exploreCompatibleMetaSocketSkills(
      handOfChayula,
      SKILLS_DATASET.skills,
    );
    expect(handResult.isMetaSkill).toBe(true);
    // Hand of Chayula accepts both Curses AND Marks (OR)
    expect(
      handResult.skills.some((entry) =>
        entry.skill.skillTypes.includes("AppliesCurse"),
      ),
    ).toBe(true);
    expect(
      handResult.skills.some((entry) => entry.skill.id === "FreezingMark"),
    ).toBe(true);
  });

  it("attributes support gems accurately across mainOnly, socketedOnly, and all when Freezing Mark is socketed in Pounce", () => {
    const pounce = SKILLS_BY_ID.get("WolfPounce")!;
    const freezingMark = SKILLS_BY_ID.get("FreezingMark")!;

    const withoutSocketed = exploreCompatibleSupports(
      pounce,
      "utility",
      SUPPORTS_DATASET.supports,
      { lineage: "include" },
    );

    const withFreezingMark = exploreCompatibleSupports(
      pounce,
      "utility",
      SUPPORTS_DATASET.supports,
      {
        lineage: "include",
        socketedActiveSkills: [freezingMark],
      },
    );

    // Socketing Freezing Mark unlocks Mark/Duration/Buff supports that Pounce alone didn't accept
    expect(withFreezingMark.totalCompatibleFamilies).toBeGreaterThan(
      withoutSocketed.totalCompatibleFamilies,
    );

    const mainOnlyGroups = withFreezingMark.groups.filter(
      (g) => g.supportTargets.scope === "mainOnly",
    );
    const socketedOnlyGroups = withFreezingMark.groups.filter(
      (g) => g.supportTargets.scope === "socketedOnly",
    );
    const allGroups = withFreezingMark.groups.filter(
      (g) => g.supportTargets.scope === "all",
    );

    expect(mainOnlyGroups.length).toBeGreaterThan(0);
    expect(socketedOnlyGroups.length).toBeGreaterThan(0);
    expect(allGroups.length).toBeGreaterThan(0);

    // Every socketedOnly support must actually be socketable (compatibilityWithOtherSocketed.compatible === true)
    const sampleSocketedOnly = socketedOnlyGroups[0]!;
    expect(sampleSocketedOnly.supportTargets.supportsMainSkill).toBe(false);
    expect(sampleSocketedOnly.supportTargets.supportedSocketedSkillIds).toEqual([
      "FreezingMark",
    ]);
    expect(
      sampleSocketedOnly.variants[0]?.compatibilityWithOtherSocketed.compatible,
    ).toBe(true);

    // Target filter narrows cleanly to socketed-skill supports
    const filteredToSocketed = exploreCompatibleSupports(
      pounce,
      "utility",
      SUPPORTS_DATASET.supports,
      {
        lineage: "include",
        socketedActiveSkills: [freezingMark],
        targetFilter: "socketed",
      },
    );
    expect(filteredToSocketed.groups.length).toBe(
      withFreezingMark.targetCounts.socketed,
    );
    expect(filteredToSocketed.groups.length).toBeGreaterThanOrEqual(
      socketedOnlyGroups.length + allGroups.length,
    );
    expect(
      filteredToSocketed.groups.every((g) =>
        g.supportTargets.supportedSocketedSkillIds.includes("FreezingMark"),
      ),
    ).toBe(true);
  });

  it("propagates Meta addSkillTypes (e.g. Triggered for Cast on Critical) when evaluating supports on socketed skills", () => {
    const coc = SKILLS_BY_ID.get("CastOnCriticalStrike")!;
    const frostBolt = SKILLS_BY_ID.get("Frostbolt") ?? SKILLS_BY_ID.get("Comet");
    expect(coc).toBeDefined();
    expect(frostBolt).toBeDefined();

    const effectiveTypes = getEffectiveMetaSocketedSkillTypes(coc, frostBolt!);
    expect(effectiveTypes).toContain("Triggered");

    // A support that explicitly excludes `Triggered` must NOT report supporting the triggered spell
    const excludesTriggeredSupport = SUPPORTS_DATASET.supports.find(
      (s) =>
        s.excludeSkillTypes.length === 1 &&
        s.excludeSkillTypes[0] === "Triggered" &&
        s.requireSkillTypes.includes("Spell"),
    );
    if (excludesTriggeredSupport) {
      const { attribution } = evaluateSupportTargets(
        coc,
        excludesTriggeredSupport,
        [frostBolt!],
      );
      expect(attribution.supportedSocketedSkillIds).not.toContain(frostBolt!.id);
    }
  });

  it("persists socketedSkillIds backward-compatibly in Schema v1 BuildPlan and feeds mechanics into analyzeMacroCombos", () => {
    const pounce = SKILLS_BY_ID.get("WolfPounce")!;
    const freezingMark = SKILLS_BY_ID.get("FreezingMark")!;
    const rapid1 = SUPPORTS_BY_ID.get("RapidAttacksSupport") ?? SUPPORTS_DATASET.supports[0]!;

    let plan = createEmptyBuildPlan({
      id: "build-meta-test",
      name: "Werewolf Pounce Test",
      className: "Druid",
      focusTags: ["Cold", "Freeze", "Wolf"],
    });
    plan = addSkillSlot(plan, { id: "slot-pounce", skill: pounce });
    plan = setSlotVariantSupports(plan, "slot-pounce", undefined, [rapid1.id]);
    plan = setSlotVariantSocketedSkills(plan, "slot-pounce", undefined, [
      freezingMark.id,
    ]);

    const slot = plan.skillSlots[0]!;
    const variant = slot.variants[0]!;
    expect(getVariantSocketedSkillIds(variant)).toEqual([freezingMark.id]);
    expect(getVariantTotalSocketCount(variant)).toBe(2);

    // Duplicating a variant preserves socketedSkillIds
    const duplicated = duplicateSlotVariant(plan, "slot-pounce", variant.id, {
      name: "Boss Setup",
    });
    expect(duplicated.skillSlots[0]?.variants[1]?.socketedSkillIds).toEqual([
      freezingMark.id,
    ]);

    // Roundtrip Schema v1 JSON serialization/validation
    const serialized = serializeBuildPlanJson(plan);
    const parsed = parseBuildPlanJson(serialized);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.buildPlan.skillSlots[0]?.variants[0]?.socketedSkillIds).toEqual(
        [freezingMark.id],
      );
    }

    // Legacy Schema v1 JSON without socketedSkillIds remains valid
    const legacyPlan = setSlotVariantSocketedSkills(
      plan,
      "slot-pounce",
      undefined,
      [],
    );
    const legacyJson = serializeBuildPlanJson(legacyPlan);
    expect(legacyJson).not.toContain("socketedSkillIds");
    expect(parseBuildPlanJson(legacyJson).ok).toBe(true);

    // Macro combo analysis resolves activeSocketedSkills and attributes their mechanics
    const comboAnalysis = analyzeMacroCombos(plan, {
      skills: SKILLS_DATASET.skills,
      supports: SUPPORTS_DATASET.supports,
    });
    const resolvedPounce = comboAnalysis.slots[0]!;
    expect(resolvedPounce.activeSocketedSkills.map((s) => s.id)).toEqual([
      freezingMark.id,
    ]);
    const markEntry = resolvedPounce.produces.find((p) => p.mechanic === "Mark");
    expect(markEntry?.sources).toEqual(
      expect.arrayContaining([
        { kind: "skill", skillId: pounce.id },
        { kind: "socketedSkill", skillId: freezingMark.id },
      ]),
    );
  });

  it("classifies Meta skill socket behavior accurately across override, additive, and required container modes", () => {
    const pounce = SKILLS_BY_ID.get("WolfPounce")!;
    const ferociousRoar = SKILLS_BY_ID.get("FerociousRoar")!;
    const handOfChayula = SKILLS_BY_ID.get("HandOfChayula")!;
    const blasphemy = SKILLS_BY_ID.get("Blasphemy")!;
    const castOnCrit = SKILLS_BY_ID.get("CastOnCriticalStrike")!;
    const lunarAssault = SKILLS_BY_ID.get("LunarAssault")!;

    // Override default behavior (Pounce, Ferocious Roar)
    expect(getMetaSocketBehaviorMode(pounce)).toBe("overridesDefault");
    expect(getMetaSocketBehaviorMode(ferociousRoar)).toBe("overridesDefault");
    expect(getMetaSocketBehaviorNote(pounce)?.en).toContain("Overrides");
    expect(getMetaSocketBehaviorNote(pounce)?.de).toContain("Überschreibt");

    // Additive to skill's own hit (Hand of Chayula)
    expect(getMetaSocketBehaviorMode(handOfChayula)).toBe("addsToSkill");
    expect(getMetaSocketBehaviorNote(handOfChayula)?.de).toContain(
      "zusätzlich",
    );

    // Pure container/trigger Meta skills (Blasphemy, Cast on Critical)
    expect(getMetaSocketBehaviorMode(blasphemy)).toBe("requiresSocketed");
    expect(getMetaSocketBehaviorMode(castOnCrit)).toBe("requiresSocketed");
    expect(getMetaSocketBehaviorNote(blasphemy)?.de).toContain("Benötigt");

    // Non-Meta skill returns undefined
    expect(getMetaSocketBehaviorMode(lunarAssault)).toBeUndefined();
    expect(getMetaSocketBehaviorNote(lunarAssault)).toBeUndefined();

    // Explorer result exposes behaviorMode and behaviorNote directly
    const pounceExplore = exploreCompatibleMetaSocketSkills(
      pounce,
      SKILLS_DATASET.skills,
    );
    expect(pounceExplore.behaviorMode).toBe("overridesDefault");
    expect(pounceExplore.behaviorNote?.de).toContain("Überschreibt");
  });
});

describe("search by the German names of mechanics (#409)", () => {
  it("finds the same socketable skills as the English name", () => {
    const castOnCrit = SKILLS_DATASET.skills.find(
      ({ name }) => name === "Cast on Critical",
    )!;
    const search = (searchQuery: string, locale: "en" | "de") =>
      exploreCompatibleMetaSocketSkills(castOnCrit, SKILLS_DATASET.skills, {
        searchQuery,
        locale,
      }).skills.map(({ skill }) => skill);

    const freezing = exploreCompatibleMetaSocketSkills(castOnCrit, SKILLS_DATASET.skills)
      .skills.map(({ skill }) => skill)
      .filter(({ produces, consumes }) => [...produces, ...consumes].includes("Freeze"));
    expect(freezing.length).toBeGreaterThan(0);
    for (const locale of ["en", "de"] as const) {
      expect(search("Einfrieren", locale)).toEqual(
        expect.arrayContaining(freezing),
      );
      expect(search("einfrieren quatsch", locale)).toEqual([]);
    }
  });
});
