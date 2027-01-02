import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import type { GeneratedSkillsDataset, SkillDefinition } from "./data-types.js";
import {
  SKILL_ARCHETYPES,
  classifyRangedAttackSkill,
  filterAndRankSkills,
  getKeySkillTags,
  getSkillArchetypeById,
  getSkillArchetypeOptions,
  isRangedAttackSkill,
  skillMatchesFocusTag,
  MECHANIC_TAGS,
  MECHANIC_TAXONOMY,
  type RangedAttackClassificationInput,
} from "./index.js";

const skillsDataset = rawSkillsData as unknown as GeneratedSkillsDataset;
const allSkills = skillsDataset.skills;
const skillsById = new Map(allSkills.map((skill) => [skill.id, skill]));

function createSkillFixture(
  overrides: Partial<SkillDefinition>,
): SkillDefinition {
  return {
    id: "FixtureSkill",
    name: "Fixture Skill",
    localizedName: { en: "Fixture Skill" },
    gemId: "Metadata/Items/Gems/SkillGemFixture",
    grantedEffectId: "FixtureSkill",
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

describe("Top-Down Skill Discovery (real PoE 2 skills.json)", () => {
  it("loads all generated skills and populates every top-down archetype", () => {
    expect(allSkills.length).toBeGreaterThan(500);

    const options = getSkillArchetypeOptions(allSkills);
    expect(options).toHaveLength(SKILL_ARCHETYPES.length);

    for (const option of options) {
      expect(option.skillCount).toBeGreaterThan(0);
      for (const sub of option.subforms) {
        expect(sub.skillCount).toBeGreaterThan(0);
      }
    }
  });

  it("highlights Shapeshift and Wolf subform for a Cold Shapeshift Wolf build while keeping all archetypes selectable", () => {
    const options = getSkillArchetypeOptions(allSkills, {
      focusTags: ["Shapeshift", "Wolf", "Cold", "Melee"],
      role: "clear",
    });

    const shapeshift = options.find((opt) => opt.definition.id === "shapeshift");
    const melee = options.find((opt) => opt.definition.id === "melee");
    const minions = options.find((opt) => opt.definition.id === "minionsTotems");
    const allOption = options.find((opt) => opt.definition.id === "all");

    expect(shapeshift?.isHighlighted).toBe(true);
    expect(melee?.isHighlighted).toBe(true);
    expect(minions?.isHighlighted).toBe(false);
    expect(allOption?.skillCount).toBe(allSkills.length);

    // Highlighted archetypes appear before non-highlighted ones, and "all" is last
    const shapeshiftIndex = options.findIndex(
      (opt) => opt.definition.id === "shapeshift",
    );
    const minionsIndex = options.findIndex(
      (opt) => opt.definition.id === "minionsTotems",
    );
    expect(shapeshiftIndex).toBeLessThan(minionsIndex);
    expect(options[options.length - 1]?.definition.id).toBe("all");

    // Bear / Wolf / Wyvern subforms are present and Wolf is highlighted
    const subIds = shapeshift?.subforms.map((sub) => sub.definition.id);
    expect(subIds).toEqual(["bear", "wolf", "wyvern"]);
    const wolfSub = shapeshift?.subforms.find(
      (sub) => sub.definition.id === "wolf",
    );
    const bearSub = shapeshift?.subforms.find(
      (sub) => sub.definition.id === "bear",
    );
    expect(wolfSub?.isHighlighted).toBe(true);
    expect(bearSub?.isHighlighted).toBe(false);
  });

  it("highlights Spirit & Persistent Buffs when picking for the spirit role", () => {
    const options = getSkillArchetypeOptions(allSkills, {
      focusTags: [],
      role: "spirit",
    });

    expect(options[0]?.definition.id).toBe("spiritBuffs");
    expect(options[0]?.isHighlighted).toBe(true);
  });

  it("narrows Shapeshift -> Wolf -> Cold skills in 2-3 funnel steps and ranks profile matches first", () => {
    const wolfSkills = filterAndRankSkills(allSkills, {
      archetypeId: "shapeshift",
      subformId: "wolf",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
      role: "clear",
    });

    expect(wolfSkills.length).toBeGreaterThan(0);
    expect(wolfSkills.length).toBeLessThan(20);
    expect(wolfSkills.every((entry) => entry.skill.tags.includes("wolf"))).toBe(
      true,
    );
    expect(wolfSkills.some((entry) => entry.skill.id === "Stormhunt")).toBe(
      true,
    );

    const coldWolfSkills = filterAndRankSkills(allSkills, {
      archetypeId: "shapeshift",
      subformId: "wolf",
      damageType: "cold",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
    });
    expect(coldWolfSkills.length).toBeGreaterThan(0);
    expect(
      coldWolfSkills.every(
        (entry) =>
          entry.skill.tags.includes("wolf") &&
          entry.skill.tags.includes("cold"),
      ),
    ).toBe(true);
    expect(coldWolfSkills[0]?.isProfileMatch).toBe(true);
  });

  it("supports free-text search across names, tags, and mechanics without locking out non-profile skills", () => {
    const results = filterAndRankSkills(allSkills, {
      archetypeId: "all",
      searchQuery: "maul",
      focusTags: ["Spell", "Lightning"],
    });

    const maul = results.find(
      (entry) => entry.skill.name.toLowerCase() === "maul",
    );
    expect(maul).toBeDefined();
    // Non-matching profile skill is still selectable!
    expect(maul?.isProfileMatch).toBe(false);
  });

  it("matches focus tags against tags, skillTypes, and mechanic relations", () => {
    const bearSkill = allSkills.find((skill) => skill.tags.includes("bear"));
    expect(bearSkill).toBeDefined();
    if (!bearSkill) return;

    expect(skillMatchesFocusTag(bearSkill, "Bear")).toBe(true);
    expect(skillMatchesFocusTag(bearSkill, "Shapeshift")).toBe(true);
  });

  it("selects concise high-signal gameplay tags via getKeySkillTags", () => {
    const bearSlam = allSkills.find(
      (skill) => skill.tags.includes("bear") && skill.tags.includes("slam"),
    );
    expect(bearSlam).toBeDefined();
    if (!bearSlam) return;

    const keyTags = getKeySkillTags(bearSlam, 5);
    expect(keyTags.length).toBeLessThanOrEqual(5);
    expect(keyTags).toContain("shapeshift");
    expect(keyTags).toContain("bear");
    // Raw attribute noise is deprioritized behind gameplay tags
    expect(keyTags).not.toContain("strength");
    expect(keyTags).not.toContain("intelligence");
  });
});

describe("Ranged Attack Classification (fixtures)", () => {
  it("classifies explicit bow, crossbow ammo, ballista, and primary projectile attacks as primary ranged", () => {
    const bowSkill: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Bow"],
      tags: ["attack", "lightning", "projectile"],
      skillTypes: ["Attack", "Bow", "Hit", "Projectile", "RangedAttack"],
    };
    expect(classifyRangedAttackSkill(bowSkill)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "explicit_ranged_attack",
    });

    const crossbowAmmoSkill: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Crossbow"],
      tags: ["ammunition", "attack", "physical", "projectile"],
      skillTypes: ["Attack", "CrossbowAmmoSkill", "Hit"],
    };
    expect(classifyRangedAttackSkill(crossbowAmmoSkill)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "ranged_weapon_ammo",
    });

    const ballistaAttackSkill: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Crossbow"],
      tags: ["area", "attack", "projectile", "totem"],
      skillTypes: ["ProjectilesFromUser", "SummonsTotem", "TotemsAreBallistae"],
    };
    expect(classifyRangedAttackSkill(ballistaAttackSkill)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "ballista_attack",
    });

    const thrownFlaskSkill: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Unarmed"],
      tags: ["area", "attack", "projectile"],
      skillTypes: [
        "Area",
        "Attack",
        "GroundTargetedProjectile",
        "Hit",
        "Projectile",
        "ProjectilesFromUser",
      ],
    };
    expect(classifyRangedAttackSkill(thrownFlaskSkill)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "primary_projectile_attack",
    });

    // Sparse/missing skillTypes still recognizes an unambiguous Bow/Crossbow Attack
    const sparseBowSkill: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Bow"],
      tags: ["attack"],
      skillTypes: [],
    };
    expect(classifyRangedAttackSkill(sparseBowSkill)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "ranged_weapon_attack",
    });
  });

  it("rejects pure melee attacks and melee attacks with only secondary/aggregated projectile tags", () => {
    const pureMelee: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Two Hand Mace"],
      tags: ["area", "attack", "melee", "slam"],
      skillTypes: ["Area", "Attack", "Hit", "Melee", "Slam"],
    };
    expect(classifyRangedAttackSkill(pureMelee)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_without_ranged_evidence",
    });

    const meleeWithTriggeredProjectiles: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Talisman"],
      tags: [
        "area",
        "attack",
        "cold",
        "fragment",
        "melee",
        "projectile",
        "strike",
        "trigger",
      ],
      skillTypes: ["Attack", "Hit", "Melee", "Strike"],
    };
    expect(
      classifyRangedAttackSkill(meleeWithTriggeredProjectiles),
    ).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_with_secondary_projectile_tag",
    });

    const meleeCrossbowBlock: RangedAttackClassificationInput = {
      gemType: "Blocking",
      weaponRequirements: ["Crossbow"],
      tags: ["active_blocking", "attack", "melee", "physical"],
      skillTypes: ["ActiveBlock", "Attack", "Hit", "Melee"],
    };
    expect(classifyRangedAttackSkill(meleeCrossbowBlock)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_without_ranged_evidence",
    });
  });

  it("handles mixed/conflicting melee + ranged evidence explicitly without blanket-excluding hybrids", () => {
    const verifiedHybrid: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Quarterstaff"],
      tags: ["area", "attack", "lightning", "melee", "projectile", "slam"],
      skillTypes: [
        "Area",
        "Attack",
        "Hit",
        "Melee",
        "Projectile",
        "ProjectilesNotFromUser",
        "RangedAttack",
        "Slam",
      ],
    };
    expect(classifyRangedAttackSkill(verifiedHybrid)).toMatchObject({
      isRangedAttack: true,
      kind: "hybrid",
      reason: "hybrid_melee_ranged_attack",
    });

    const conflictingMeleeWithoutDelivery: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Quarterstaff"],
      tags: ["area", "attack", "melee", "sustained"],
      skillTypes: ["Area", "Attack", "Hit", "Melee", "RangedAttack"],
    };
    expect(
      classifyRangedAttackSkill(conflictingMeleeWithoutDelivery),
    ).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "conflicting_melee_without_ranged_delivery",
    });

    // Primary RangedAttack without primary Melee stays primary even if aggregated tags include melee
    const rangedWithAggregatedMeleeTag: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["One Hand Sword", "Two Hand Sword"],
      tags: ["area", "attack", "melee", "projectile", "trigger"],
      skillTypes: ["Area", "Attack", "GroundTargetedProjectile", "RangedAttack"],
    };
    expect(
      classifyRangedAttackSkill(rangedWithAggregatedMeleeTag),
    ).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "explicit_ranged_attack",
    });
  });

  it("rejects projectile spells, non-attack utilities, secondary-projectile-only skills, and missing markers", () => {
    const projectileSpell: RangedAttackClassificationInput = {
      gemType: "Spell",
      weaponRequirements: [],
      tags: ["area", "fire", "projectile", "spell"],
      skillTypes: ["Area", "Fire", "Hit", "Projectile", "ProjectilesFromUser", "Spell"],
    };
    expect(classifyRangedAttackSkill(projectileSpell)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_spell",
    });

    const bowBuffSpell: RangedAttackClassificationInput = {
      gemType: "Spell",
      weaponRequirements: ["Spear", "Bow"],
      tags: ["attack", "buff", "projectile", "spell", "trigger"],
      skillTypes: ["Buff", "EmpowersOtherSkill", "GroundTargetedProjectile", "Spell"],
    };
    expect(classifyRangedAttackSkill(bowBuffSpell)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_spell",
    });

    const warcryWithTriggeredProjectiles: RangedAttackClassificationInput = {
      gemType: "Warcry",
      weaponRequirements: ["Any Melee Martial Weapon or Unarmed"],
      tags: ["attack", "buff", "melee", "projectile", "trigger", "warcry"],
      skillTypes: ["Buff", "EmpowersOtherSkill", "TriggersOtherSkill", "Warcry"],
    };
    expect(
      classifyRangedAttackSkill(warcryWithTriggeredProjectiles),
    ).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_utility",
    });

    const trapWithTriggeredProjectiles: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: [],
      tags: ["attack", "hazard", "projectile", "trap", "trigger"],
      skillTypes: ["Attack", "Hazard", "ThrowsTrap", "TriggersOtherSkill"],
    };
    expect(
      classifyRangedAttackSkill(trapWithTriggeredProjectiles),
    ).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "secondary_projectile_only",
    });

    const sparseProjectileOnly: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: [],
      tags: ["attack", "projectile"],
      skillTypes: [],
    };
    expect(classifyRangedAttackSkill(sparseProjectileOnly)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "secondary_projectile_only",
    });

    const sparseMeleeWithProjectileTag: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: ["Talisman"],
      tags: ["attack", "melee", "projectile"],
      skillTypes: [],
    };
    expect(
      classifyRangedAttackSkill(sparseMeleeWithProjectileTag),
    ).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_with_secondary_projectile_tag",
    });

    const missingMarkersAttack: RangedAttackClassificationInput = {
      gemType: "Attack",
      weaponRequirements: [],
      tags: [],
      skillTypes: [],
    };
    expect(classifyRangedAttackSkill(missingMarkersAttack)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "no_ranged_evidence",
    });

    const missingMarkersUtility: RangedAttackClassificationInput = {
      gemType: "Buff",
      weaponRequirements: [],
      tags: [],
      skillTypes: [],
    };
    expect(classifyRangedAttackSkill(missingMarkersUtility)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_utility",
    });
  });

  it("prevents raw 'ranged' tags or skillTypes from bypassing classification in skillMatchesFocusTag while keeping Projectile matching", () => {
    const meleeWithRawRangedTag = createSkillFixture({
      gemType: "Attack",
      weaponRequirements: ["Talisman"],
      tags: ["attack", "melee", "projectile", "ranged", "strike"],
      skillTypes: ["Attack", "Hit", "Melee", "Ranged", "Strike"],
    });

    expect(isRangedAttackSkill(meleeWithRawRangedTag)).toBe(false);
    expect(skillMatchesFocusTag(meleeWithRawRangedTag, "Ranged")).toBe(false);
    expect(skillMatchesFocusTag(meleeWithRawRangedTag, " ranged ")).toBe(false);
    // General melee & projectile matching for side-effects remains intact
    expect(skillMatchesFocusTag(meleeWithRawRangedTag, "Melee")).toBe(true);
    expect(skillMatchesFocusTag(meleeWithRawRangedTag, "Projectile")).toBe(true);

    const spellWithRawRangedTag = createSkillFixture({
      gemType: "Spell",
      tags: ["fire", "projectile", "ranged", "spell"],
      skillTypes: ["Fire", "Projectile", "Ranged", "Spell"],
    });
    expect(isRangedAttackSkill(spellWithRawRangedTag)).toBe(false);
    expect(skillMatchesFocusTag(spellWithRawRangedTag, "Ranged")).toBe(false);
    expect(skillMatchesFocusTag(spellWithRawRangedTag, "Projectile")).toBe(true);
    expect(skillMatchesFocusTag(spellWithRawRangedTag, "Spell")).toBe(true);
  });
});

describe("Ranged Attack Classification (real PoE 2 skills.json)", () => {
  it("keeps WolfShred as Wolf, Melee, and Projectile while excluding it from Ranged", () => {
    const wolfShred = skillsById.get("WolfShred");
    expect(wolfShred).toBeDefined();
    if (!wolfShred) return;

    expect(classifyRangedAttackSkill(wolfShred)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_with_secondary_projectile_tag",
    });
    expect(skillMatchesFocusTag(wolfShred, "Wolf")).toBe(true);
    expect(skillMatchesFocusTag(wolfShred, "Shapeshift")).toBe(true);
    expect(skillMatchesFocusTag(wolfShred, "Melee")).toBe(true);
    expect(skillMatchesFocusTag(wolfShred, "Projectile")).toBe(true);
    expect(skillMatchesFocusTag(wolfShred, "Ranged")).toBe(false);

    const rangedResults = filterAndRankSkills(allSkills, {
      archetypeId: "ranged",
    });
    expect(rangedResults.some((entry) => entry.skill.id === "WolfShred")).toBe(
      false,
    );

    const rangedProjectileSubform = filterAndRankSkills(allSkills, {
      archetypeId: "ranged",
      subformId: "projectileAttack",
    });
    expect(
      rangedProjectileSubform.some((entry) => entry.skill.id === "WolfShred"),
    ).toBe(false);

    // Unfiltered search remains complete
    const unfilteredSearch = filterAndRankSkills(allSkills, {
      archetypeId: "all",
      searchQuery: "shred",
    });
    expect(
      unfilteredSearch.some((entry) => entry.skill.id === "WolfShred"),
    ).toBe(true);
  });

  it("keeps LightningArrow as primary Ranged and Fireball as a non-ranged projectile spell", () => {
    const lightningArrow = skillsById.get("LightningArrow");
    const fireball = skillsById.get("Fireball");
    expect(lightningArrow).toBeDefined();
    expect(fireball).toBeDefined();
    if (!lightningArrow || !fireball) return;

    expect(classifyRangedAttackSkill(lightningArrow)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "explicit_ranged_attack",
    });
    expect(skillMatchesFocusTag(lightningArrow, "Ranged")).toBe(true);
    expect(skillMatchesFocusTag(lightningArrow, "Projectile")).toBe(true);

    expect(classifyRangedAttackSkill(fireball)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_spell",
    });
    expect(skillMatchesFocusTag(fireball, "Spell")).toBe(true);
    expect(skillMatchesFocusTag(fireball, "Projectile")).toBe(true);
    expect(skillMatchesFocusTag(fireball, "Ranged")).toBe(false);

    const rangedIds = new Set(
      filterAndRankSkills(allSkills, { archetypeId: "ranged" }).map(
        (entry) => entry.skill.id,
      ),
    );
    expect(rangedIds.has("LightningArrow")).toBe(true);
    expect(rangedIds.has("Fireball")).toBe(false);
  });

  it("classifies Crossbow ammo, grenades, ballistas, and Wyvern ranged skills accurately while excluding non-ranged Crossbow skills", () => {
    const armourPiercing = skillsById.get("ArmourPiercingRounds");
    const explosiveGrenade = skillsById.get("ExplosiveGrenade");
    const artilleryBallista = skillsById.get("ArtilleryBallista");
    const kineticOverload = skillsById.get("KineticOverload");
    const emergencyReload = skillsById.get("EmergencyReload");
    const rollingMagma = skillsById.get("RollingMagma");
    const oilBarrage = skillsById.get("OilBarrage");

    expect(armourPiercing).toBeDefined();
    expect(explosiveGrenade).toBeDefined();
    expect(artilleryBallista).toBeDefined();
    expect(kineticOverload).toBeDefined();
    expect(emergencyReload).toBeDefined();
    expect(rollingMagma).toBeDefined();
    expect(oilBarrage).toBeDefined();
    if (
      !armourPiercing ||
      !explosiveGrenade ||
      !artilleryBallista ||
      !kineticOverload ||
      !emergencyReload ||
      !rollingMagma ||
      !oilBarrage
    ) {
      return;
    }

    expect(classifyRangedAttackSkill(armourPiercing)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "ranged_weapon_ammo",
    });
    expect(classifyRangedAttackSkill(explosiveGrenade)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "explicit_ranged_attack",
    });
    expect(classifyRangedAttackSkill(artilleryBallista)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "ballista_attack",
    });
    expect(classifyRangedAttackSkill(kineticOverload)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_without_ranged_evidence",
    });
    expect(classifyRangedAttackSkill(emergencyReload)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_utility",
    });
    // Genuine ranged shapeshift skills (Wyvern) remain classified as primary ranged
    expect(classifyRangedAttackSkill(rollingMagma)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "explicit_ranged_attack",
    });
    expect(classifyRangedAttackSkill(oilBarrage)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "explicit_ranged_attack",
    });

    const ammoSubformIds = new Set(
      filterAndRankSkills(allSkills, {
        archetypeId: "ranged",
        subformId: "ammunition",
      }).map((entry) => entry.skill.id),
    );
    expect(ammoSubformIds.has("ArmourPiercingRounds")).toBe(true);
    expect(ammoSubformIds.has("ExplosiveGrenade")).toBe(true);
    expect(ammoSubformIds.has("ArtilleryBallista")).toBe(true);
    expect(ammoSubformIds.has("KineticOverload")).toBe(false);
    expect(ammoSubformIds.has("EmergencyReload")).toBe(false);
  });

  it("distinguishes real Attack/Melee/Projectile combinations (FallingThunder, ChargedSlash, StaggeringPalm, BrinerotConduit, TempestBell, RainOfSteel)", () => {
    const fallingThunder = skillsById.get("FallingThunder");
    const chargedSlash = skillsById.get("ChargedSlash");
    const staggeringPalm = skillsById.get("StaggeringPalm");
    const brinerotConduit = skillsById.get("BrinerotConduit");
    const tempestBell = skillsById.get("TempestBell");
    const rainOfSteel = skillsById.get("RainOfSteel");

    expect(fallingThunder).toBeDefined();
    expect(chargedSlash).toBeDefined();
    expect(staggeringPalm).toBeDefined();
    expect(brinerotConduit).toBeDefined();
    expect(tempestBell).toBeDefined();
    expect(rainOfSteel).toBeDefined();
    if (
      !fallingThunder ||
      !chargedSlash ||
      !staggeringPalm ||
      !brinerotConduit ||
      !tempestBell ||
      !rainOfSteel
    ) {
      return;
    }

    // Verified melee/ranged hybrids preserve explicit RangedAttack + primary Projectile evidence
    expect(classifyRangedAttackSkill(fallingThunder)).toMatchObject({
      isRangedAttack: true,
      kind: "hybrid",
      reason: "hybrid_melee_ranged_attack",
    });
    expect(classifyRangedAttackSkill(chargedSlash)).toMatchObject({
      isRangedAttack: true,
      kind: "hybrid",
      reason: "hybrid_melee_ranged_attack",
    });

    // Primary melee attacks with aggregated/secondary projectile tags are excluded from Ranged
    expect(classifyRangedAttackSkill(staggeringPalm)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_with_secondary_projectile_tag",
    });
    expect(skillMatchesFocusTag(staggeringPalm, "Melee")).toBe(true);
    expect(skillMatchesFocusTag(staggeringPalm, "Projectile")).toBe(true);
    expect(skillMatchesFocusTag(staggeringPalm, "Ranged")).toBe(false);

    expect(classifyRangedAttackSkill(brinerotConduit)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "melee_with_secondary_projectile_tag",
    });
    expect(skillMatchesFocusTag(brinerotConduit, "Projectile")).toBe(true);
    expect(skillMatchesFocusTag(brinerotConduit, "Ranged")).toBe(false);

    // Contradictory Melee + RangedAttack with zero ranged/projectile delivery is rejected
    expect(classifyRangedAttackSkill(tempestBell)).toMatchObject({
      isRangedAttack: false,
      kind: "none",
      reason: "conflicting_melee_without_ranged_delivery",
    });
    expect(skillMatchesFocusTag(tempestBell, "Ranged")).toBe(false);

    // Primary RangedAttack without primary Melee stays primary ranged
    expect(classifyRangedAttackSkill(rainOfSteel)).toMatchObject({
      isRangedAttack: true,
      kind: "primary",
      reason: "explicit_ranged_attack",
    });
  });

  it("uses the exact same ranged decision across the ranged archetype, its subforms, and skillMatchesFocusTag('Ranged')", () => {
    const rangedArchetype = getSkillArchetypeById("ranged");
    expect(rangedArchetype).toBeDefined();
    if (!rangedArchetype) return;

    for (const skill of allSkills) {
      const expected = isRangedAttackSkill(skill);
      expect(rangedArchetype.matches(skill)).toBe(expected);
      expect(skillMatchesFocusTag(skill, "Ranged")).toBe(expected);

      for (const subform of rangedArchetype.subforms) {
        if (subform.matches(skill)) {
          expect(expected).toBe(true);
        }
      }
    }

    // Unfiltered discovery returns the complete catalog
    const allResults = filterAndRankSkills(allSkills, { archetypeId: "all" });
    expect(allResults).toHaveLength(allSkills.length);
  });
});

describe("search by the names of mechanics (#409)", () => {
  const search = (searchQuery: string, locale: "en" | "de") =>
    new Set(
      filterAndRankSkills(allSkills, { searchQuery, locale }).map(
        ({ skill }) => skill.id,
      ),
    );

  it.each(MECHANIC_TAGS)("finds every skill with %s by its German names", (mechanic) => {
    const expected = allSkills
      .filter(({ produces, consumes }) =>
        [...produces, ...consumes].includes(mechanic),
      )
      .map(({ id }) => id);
    const { label, searchAliases } = MECHANIC_TAXONOMY[mechanic];
    for (const name of [label.de!, ...searchAliases]) {
      for (const locale of ["en", "de"] as const) {
        const found = search(name, locale);
        expect(expected.filter((id) => !found.has(id))).toEqual([]);
      }
    }
  });

  it("finds Companion skills by their German name and the former one (#424)", () => {
    const companions = allSkills
      .filter(({ tags }) => tags.includes("companion"))
      .map(({ id }) => id);
    expect(companions.length).toBeGreaterThan(5);
    for (const name of ["Companion", "Gefährte", "Gefährten", "Begleiter"]) {
      const found = search(name, "de");
      expect(companions.filter((id) => !found.has(id))).toEqual([]);
    }
    expect([...search("Begleiter", "de")].sort()).toEqual([...companions].sort());
  });

  it("finds the same skills by English words as by plain text", () => {
    for (const word of ["stun", "rage", "charge", "behind", "wide", "end", "ignite"]) {
      const plain = allSkills.filter((skill) =>
        [
          skill.name,
          skill.localizedName.de ?? "",
          skill.gemType,
          skill.tagString,
          ...skill.tags,
          ...skill.weaponRequirements,
          ...skill.produces,
          ...skill.consumes,
          skill.description,
        ]
          .join(" ")
          .toLowerCase()
          .includes(word),
      );
      expect([...search(word, "en")].sort()).toEqual(plain.map(({ id }) => id).sort());
    }
  });
});

describe("Build-context skill picker ranking (#448)", () => {
  const wolfFocusTags = [
    "Shapeshift",
    "Physical",
    "Cold",
    "Freeze",
    "Wolf",
    "Armour",
    "Melee",
    "Energy Shield",
    "Life",
  ];

  const wolfBuildSkillIds = new Set([
    "LunarAssault",
    "WolfShred",
    "WolfPounce",
    "WolfLunarBlessing",
    "HeraldOfIce",
  ]);

  it("ranks direct compatible Spirit buffs above Crossbow, Spell-Meta, Remnant, and In-Build skills for a Wolf build", () => {
    const results = filterAndRankSkills(allSkills, {
      archetypeId: "spiritBuffs",
      subformId: "spiritReserved",
      damageType: "cold",
      focusTags: wolfFocusTags,
      existingSkillIds: wolfBuildSkillIds,
    });

    const names = results.map((entry) => entry.skill.name);
    const byName = (name: string) =>
      results.find((entry) => entry.skill.name === name)!;

    // All 10 Cold Spirit Reservation skills stay selectable (no lockout)
    expect(names).toContain("Shard Scavenger");
    expect(names).toContain("Herald of Ice");
    expect(names).toContain("Arctic Armour");

    // Arctic Armour leads as a direct Cold defensive buff
    expect(names[0]).toBe("Arctic Armour");
    expect(byName("Arctic Armour").isProfileMatch).toBe(true);

    // Foreign weapon (Crossbow), Spell-Meta triggers, and Remnant consumer without Remnants
    // lose Matches Profile and rank below Arctic Armour
    for (const unsuitable of [
      "Shard Scavenger",
      "Cast on Elemental Ailment",
      "Elemental Invocation",
      "Explosive Transmutation",
      "Skeletal Frost Mage",
    ]) {
      expect(byName(unsuitable).isProfileMatch, unsuitable).toBe(false);
      expect(names.indexOf("Arctic Armour"), unsuitable).toBeLessThan(
        names.indexOf(unsuitable),
      );
    }

    // Already-in-build Herald of Ice sorts to the very bottom without Matches Profile
    expect(names[names.length - 1]).toBe("Herald of Ice");
    expect(byName("Herald of Ice").isProfileMatch).toBe(false);
  });

  it("keeps Crossbow, Spell-Meta, Remnant, and weapon-swap skills matched when the build supports them", () => {
    const permafrost = allSkills.find((s) => s.name === "Permafrost Bolts")!;
    const crossbowResults = filterAndRankSkills(allSkills, {
      archetypeId: "spiritBuffs",
      subformId: "spiritReserved",
      damageType: "cold",
      focusTags: ["Crossbow", "Ranged", "Cold", "Freeze"],
      existingSkillIds: [permafrost.id],
    });
    const shardInCrossbow = crossbowResults.find(
      (entry) => entry.skill.name === "Shard Scavenger",
    )!;
    expect(shardInCrossbow.isProfileMatch).toBe(true);
    expect(
      crossbowResults.slice(0, 2).map((entry) => entry.skill.name),
    ).toContain("Shard Scavenger");

    // In All Spirit & Persistent Buffs + Cold on a Cold/Physical Wolf build (no Fire/Ignite),
    // Frostflame (consumes Ignite) loses Matches Profile and ranks below Arctic Armour.
    const allColdSpiritForWolf = filterAndRankSkills(allSkills, {
      archetypeId: "spiritBuffs",
      damageType: "cold",
      focusTags: wolfFocusTags,
      existingSkillIds: wolfBuildSkillIds,
    });
    const frostflame = allColdSpiritForWolf.find(
      (entry) => entry.skill.name === "Frostflame",
    )!;
    expect(frostflame.isProfileMatch).toBe(false);
    expect(
      allColdSpiritForWolf.findIndex((entry) => entry.skill.name === "Arctic Armour"),
    ).toBeLessThan(
      allColdSpiritForWolf.findIndex((entry) => entry.skill.name === "Frostflame"),
    );

    const frostbolt = allSkills.find((s) => s.name === "Frostbolt")!;
    const spellResults = filterAndRankSkills(allSkills, {
      archetypeId: "spiritBuffs",
      subformId: "spiritReserved",
      damageType: "cold",
      focusTags: ["Spell", "Cold", "Freeze"],
      existingSkillIds: [frostbolt.id],
    });
    const castOnAilment = spellResults.find(
      (entry) => entry.skill.name === "Cast on Elemental Ailment",
    )!;
    const elementalInvocation = spellResults.find(
      (entry) => entry.skill.name === "Elemental Invocation",
    )!;
    expect(castOnAilment.isProfileMatch).toBe(true);
    expect(elementalInvocation.isProfileMatch).toBe(true);
    expect(
      spellResults
        .slice(0, 3)
        .map((entry) => entry.skill.name),
    ).toContain("Cast on Elemental Ailment");

    const siphonElements = allSkills.find((s) => s.name === "Siphon Elements")!;
    const remnantResults = filterAndRankSkills(allSkills, {
      archetypeId: "spiritBuffs",
      subformId: "spiritReserved",
      damageType: "cold",
      focusTags: ["Cold", "Physical"],
      existingSkillIds: [siphonElements.id],
    });
    const explosiveTransmutation = remnantResults.find(
      (entry) => entry.skill.name === "Explosive Transmutation",
    )!;
    expect(explosiveTransmutation.isProfileMatch).toBe(true);

    // Weapon-swap build holding both Talisman and Crossbow keeps Crossbow skills compatible
    const swapResults = filterAndRankSkills(allSkills, {
      archetypeId: "spiritBuffs",
      subformId: "spiritReserved",
      damageType: "cold",
      focusTags: ["Shapeshift", "Cold", "Freeze"],
      existingSkillIds: ["LunarAssault", permafrost.id],
    });
    expect(
      swapResults.find((entry) => entry.skill.name === "Shard Scavenger")
        ?.isProfileMatch,
    ).toBe(true);
  });

  it("respects broad weapon groups (Any Martial Weapon vs Any non-Talisman Melee Martial Weapon)", () => {
    const talismanSkill = createSkillFixture({
      id: "TalismanBase",
      name: "Talisman Base",
      weaponRequirements: ["Talisman"],
      tags: ["attack", "cold"],
      skillTypes: ["Attack"],
    });
    const martialSkill = createSkillFixture({
      id: "AnyMartialCandidate",
      name: "Any Martial Candidate",
      weaponRequirements: ["Any Martial Weapon"],
      tags: ["attack", "cold"],
      skillTypes: ["Attack"],
    });
    const nonTalismanSkill = createSkillFixture({
      id: "NonTalismanCandidate",
      name: "Non-Talisman Candidate",
      weaponRequirements: ["Any non-Talisman Melee Martial Weapon"],
      tags: ["attack", "cold"],
      skillTypes: ["Attack"],
    });

    const ranked = filterAndRankSkills(
      [talismanSkill, martialSkill, nonTalismanSkill],
      {
        focusTags: ["Cold"],
        existingSkillIds: [talismanSkill.id],
      },
    );
    expect(ranked.map((entry) => entry.skill.id)).toEqual([
      "AnyMartialCandidate",
      "NonTalismanCandidate",
      "TalismanBase",
    ]);
    expect(ranked[0]?.isProfileMatch).toBe(true);
    expect(ranked[1]?.isProfileMatch).toBe(false);
    expect(ranked[2]?.isProfileMatch).toBe(false);
  });
});
