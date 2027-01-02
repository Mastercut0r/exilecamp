import type { SkillRole } from "./build-plan.js";
import type { SkillDefinition } from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";
import { matchesGermanMechanicName } from "./mechanic-taxonomy.js";
import { matchesGermanTagName } from "./skill-tags.js";
import { matchesGermanWeaponName } from "./weapon-names.js";
import {
  getSkillBoardCategory,
  isSpiritBoardSkill,
  type SkillBoardCategory,
} from "./skill-categorization.js";

export const DAMAGE_TYPE_FILTERS = [
  "physical",
  "fire",
  "cold",
  "lightning",
  "chaos",
] as const;
export type DamageTypeFilter = (typeof DAMAGE_TYPE_FILTERS)[number];

export interface DamageTypeFilterMeta {
  readonly id: DamageTypeFilter;
  readonly focusTagId: string;
  readonly label: LocalizedText;
}

export const DAMAGE_TYPE_FILTER_META: readonly DamageTypeFilterMeta[] = [
  {
    id: "physical",
    focusTagId: "Physical",
    label: { en: "Physical", de: "Physisch" },
  },
  { id: "fire", focusTagId: "Fire", label: { en: "Fire", de: "Feuer" } },
  { id: "cold", focusTagId: "Cold", label: { en: "Cold", de: "Kälte" } },
  {
    id: "lightning",
    focusTagId: "Lightning",
    label: { en: "Lightning", de: "Blitz" },
  },
  { id: "chaos", focusTagId: "Chaos", label: { en: "Chaos", de: "Chaos" } },
] as const;

export const SKILL_ARCHETYPE_IDS = [
  "shapeshift",
  "melee",
  "elementalSpells",
  "occultPhysicalSpells",
  "ranged",
  "minionsTotems",
  "warcryUtility",
  "spiritBuffs",
  "all",
] as const;
export type SkillArchetypeId = (typeof SKILL_ARCHETYPE_IDS)[number];

export interface SkillSubformDefinition {
  readonly id: string;
  readonly label: LocalizedText;
  readonly focusTags: readonly string[];
  readonly matches: (skill: SkillDefinition) => boolean;
}

export interface SkillArchetypeDefinition {
  readonly id: SkillArchetypeId;
  readonly label: LocalizedText;
  readonly description: LocalizedText;
  readonly focusTags: readonly string[];
  readonly preferredRoles: readonly SkillRole[];
  readonly subforms: readonly SkillSubformDefinition[];
  readonly matches: (skill: SkillDefinition) => boolean;
}

export interface SkillArchetypeOption {
  readonly definition: SkillArchetypeDefinition;
  readonly skillCount: number;
  readonly isHighlighted: boolean;
  readonly matchedFocusTags: readonly string[];
  readonly subforms: readonly SkillSubformOption[];
}

export interface SkillSubformOption {
  readonly definition: SkillSubformDefinition;
  readonly skillCount: number;
  readonly isHighlighted: boolean;
}

export interface SkillFilterInput {
  readonly archetypeId?: SkillArchetypeId | null;
  readonly subformId?: string | null;
  readonly damageType?: DamageTypeFilter | null;
  /** Optional board-category scope/pre-filter (`"active"` vs. `"spirit"`). */
  readonly boardCategory?: SkillBoardCategory | null;
  readonly searchQuery?: string;
  readonly focusTags?: readonly string[];
  readonly role?: SkillRole;
  /** Skill IDs already present in the build (demoted to the bottom of the list). */
  readonly existingSkillIds?: readonly string[] | ReadonlySet<string>;
  /**
   * Skills currently in the build, used to evaluate weapon compatibility,
   * Spell/Attack alignment, and Remnant/Infusion prerequisites.
   * Falls back to resolving `existingSkillIds` from `skills` when omitted.
   */
  readonly buildSkills?: readonly SkillDefinition[];
  readonly locale?: SupportedLocale;
}

export interface RankedSkillResult {
  readonly skill: SkillDefinition;
  readonly score: number;
  readonly matchedFocusTags: readonly string[];
  readonly isProfileMatch: boolean;
}

export const RANGED_ATTACK_CLASSIFICATION_KINDS = [
  "primary",
  "hybrid",
  "none",
] as const;
export type RangedAttackClassificationKind =
  (typeof RANGED_ATTACK_CLASSIFICATION_KINDS)[number];

export const RANGED_ATTACK_CLASSIFICATION_REASONS = [
  "explicit_ranged_attack",
  "ranged_weapon_ammo",
  "ballista_attack",
  "primary_projectile_attack",
  "ranged_weapon_attack",
  "hybrid_melee_ranged_attack",
  "non_attack_spell",
  "non_attack_utility",
  "conflicting_melee_without_ranged_delivery",
  "melee_with_secondary_projectile_tag",
  "melee_without_ranged_evidence",
  "secondary_projectile_only",
  "no_ranged_evidence",
] as const;
export type RangedAttackClassificationReason =
  (typeof RANGED_ATTACK_CLASSIFICATION_REASONS)[number];

export type RangedAttackClassificationInput = Pick<
  SkillDefinition,
  "gemType" | "weaponRequirements" | "tags" | "skillTypes"
>;

export interface RangedAttackClassificationSignals {
  readonly hasExplicitRangedAttackType: boolean;
  readonly hasPrimaryAttackType: boolean;
  readonly hasPrimaryMeleeType: boolean;
  readonly hasPrimarySpellType: boolean;
  readonly hasPrimaryProjectileType: boolean;
  readonly hasBowSkillType: boolean;
  readonly hasCrossbowSkillType: boolean;
  readonly hasBallistaSkillType: boolean;
  readonly hasRangedWeaponRequirement: boolean;
  readonly hasOnlyRangedWeaponRequirements: boolean;
  readonly hasProjectileTag: boolean;
  readonly hasMeleeTag: boolean;
  readonly hasAmmunitionTag: boolean;
}

export interface RangedAttackClassification {
  /** True when the skill qualifies as a ranged attack (primary or verified melee/ranged hybrid). */
  readonly isRangedAttack: boolean;
  /** Distinguishes unambiguous primary ranged attacks from verified melee/ranged hybrids and non-ranged skills. */
  readonly kind: RangedAttackClassificationKind;
  /** Deterministic domain reason explaining the classification outcome. */
  readonly reason: RangedAttackClassificationReason;
  /** Structured metadata signals inspected during classification. */
  readonly signals: RangedAttackClassificationSignals;
}

function hasTag(skill: Pick<SkillDefinition, "tags">, tag: string): boolean {
  const lower = tag.toLowerCase();
  return skill.tags.includes(lower);
}

function hasSkillType(
  skill: Pick<SkillDefinition, "skillTypes">,
  skillType: string,
): boolean {
  return skill.skillTypes.includes(skillType);
}

function hasWeaponRequirement(
  skill: Pick<SkillDefinition, "weaponRequirements">,
  weapon: string,
): boolean {
  const lower = weapon.trim().toLowerCase();
  return skill.weaponRequirements.some(
    (entry) => entry.trim().toLowerCase() === lower,
  );
}

function hasPrimaryProjectileSkillType(
  skill: Pick<SkillDefinition, "skillTypes">,
): boolean {
  return (
    hasSkillType(skill, "Projectile") ||
    hasSkillType(skill, "ProjectilesFromUser") ||
    hasSkillType(skill, "GroundTargetedProjectile")
  );
}

function isSpellSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "spell") || skill.gemType === "Spell";
}

function isShapeshiftSkill(skill: SkillDefinition): boolean {
  return (
    hasTag(skill, "shapeshift") ||
    hasSkillType(skill, "Shapeshift") ||
    isBearSkill(skill) ||
    isWolfSkill(skill) ||
    isWyvernSkill(skill)
  );
}

function isBearSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "bear") || hasSkillType(skill, "Bear");
}

function isWolfSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "wolf") || hasSkillType(skill, "Wolf");
}

function isWyvernSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "wyvern") || hasSkillType(skill, "Wyvern");
}

function isMeleeSkill(skill: SkillDefinition): boolean {
  return hasTag(skill, "melee") || hasSkillType(skill, "Melee");
}

/**
 * Classifies whether a PoE 2 skill is a primary ranged attack (or verified
 * melee/ranged hybrid) based strictly on objective skill metadata (`skillTypes`,
 * `gemType`, `weaponRequirements`, and `tags` — never names, IDs, or descriptions).
 *
 * Key distinction:
 * - Primary `skillTypes` describe the skill's own execution (e.g. `RangedAttack`,
 *   `Melee`, `CrossbowAmmoSkill`, `Bow`, `TotemsAreBallistae`, `Projectile`),
 *   whereas `tags` aggregate tags from secondary/triggered sub-effects (e.g.
 *   `WolfShred` triggering Ice Fragments or `StaggeringPalm` buffing later hits).
 * - Explicit ranged evidence without primary `Melee` classifies as `"primary"`.
 * - Conflicting primary `Melee` + explicit ranged markers (`RangedAttack`, `Bow`,
 *   `CrossbowAmmoSkill`, `CrossbowSkill`) classify as `"hybrid"` only when primary
 *   ranged delivery evidence (primary projectile skillTypes or ranged weapon/ammo
 *   markers) is present (e.g. `FallingThunder`, `ChargedSlash`); contradictory
 *   melee skills without ranged delivery (e.g. `TempestBell`) stay `"none"`.
 * - Aggregated `projectile` tags alone never promote a primary melee skill, spell,
 *   warcry, buff, or trap into a ranged attack.
 */
export function classifyRangedAttackSkill(
  skill: RangedAttackClassificationInput,
): RangedAttackClassification {
  const hasExplicitRangedAttackType = hasSkillType(skill, "RangedAttack");
  const hasBowSkillType = hasSkillType(skill, "Bow");
  const hasCrossbowSkillType =
    hasSkillType(skill, "CrossbowAmmoSkill") ||
    hasSkillType(skill, "CrossbowSkill");
  const hasBallistaSkillType = hasSkillType(skill, "TotemsAreBallistae");

  const hasPrimaryAttackType = hasSkillType(skill, "Attack");
  const hasPrimaryMeleeType = hasSkillType(skill, "Melee");
  const hasPrimarySpellType = hasSkillType(skill, "Spell");
  const hasPrimaryProjectileType = hasPrimaryProjectileSkillType(skill);

  const hasBowWeapon = hasWeaponRequirement(skill, "Bow");
  const hasCrossbowWeapon = hasWeaponRequirement(skill, "Crossbow");
  const hasRangedWeaponRequirement = hasBowWeapon || hasCrossbowWeapon;
  const hasOnlyRangedWeaponRequirements =
    skill.weaponRequirements.length > 0 &&
    skill.weaponRequirements.every((weapon) => {
      const normalized = weapon.trim().toLowerCase();
      return normalized === "bow" || normalized === "crossbow";
    });

  const hasAttackTag = hasTag(skill, "attack");
  const hasMeleeTag = hasTag(skill, "melee");
  const hasSpellTag = hasTag(skill, "spell");
  const hasProjectileTag = hasTag(skill, "projectile");
  const hasBowOrCrossbowTag = hasTag(skill, "bow") || hasTag(skill, "crossbow");
  const hasAmmunitionTag = hasTag(skill, "ammunition");

  const isAttackGemType = skill.gemType === "Attack";
  const isSpellGemType = skill.gemType === "Spell";
  const hasPrimarySkillTypes = skill.skillTypes.length > 0;

  const isPrimarySpell =
    hasPrimarySpellType ||
    (isSpellGemType && !hasPrimaryAttackType && !hasExplicitRangedAttackType) ||
    (!hasPrimarySkillTypes && hasSpellTag && !hasAttackTag);

  const hasPrimaryRangedDelivery =
    hasPrimaryProjectileType ||
    hasBowSkillType ||
    hasCrossbowSkillType ||
    hasBallistaSkillType ||
    hasRangedWeaponRequirement;

  const signals: RangedAttackClassificationSignals = {
    hasExplicitRangedAttackType,
    hasPrimaryAttackType,
    hasPrimaryMeleeType,
    hasPrimarySpellType,
    hasPrimaryProjectileType,
    hasBowSkillType,
    hasCrossbowSkillType,
    hasBallistaSkillType,
    hasRangedWeaponRequirement,
    hasOnlyRangedWeaponRequirements,
    hasProjectileTag,
    hasMeleeTag,
    hasAmmunitionTag,
  };

  // 1. Primary spells are never ranged attacks (projectile spells like Fireball
  //    and bow/spear buff spells like Ice-Tipped Arrows remain spells).
  if (isPrimarySpell) {
    return {
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_spell",
      signals,
    };
  }

  // 2. Explicit RangedAttack in primary skillTypes.
  if (hasExplicitRangedAttackType) {
    if (!hasPrimaryMeleeType) {
      return {
        isRangedAttack: true,
        kind: "primary",
        reason: "explicit_ranged_attack",
        signals,
      };
    }

    // Conflicting primary Melee + RangedAttack: preserve verified hybrids that
    // actually carry primary ranged delivery (e.g. Falling Thunder, Charged Slash),
    // while rejecting contradictory melee-only entries (e.g. Tempest Bell).
    if (hasPrimaryRangedDelivery) {
      return {
        isRangedAttack: true,
        kind: "hybrid",
        reason: "hybrid_melee_ranged_attack",
        signals,
      };
    }

    return {
      isRangedAttack: false,
      kind: "none",
      reason: "conflicting_melee_without_ranged_delivery",
      signals,
    };
  }

  // 3. Explicit Bow / Crossbow ammo / Crossbow skillTypes.
  if (hasBowSkillType || hasCrossbowSkillType) {
    if (hasPrimaryMeleeType) {
      return {
        isRangedAttack: true,
        kind: "hybrid",
        reason: "hybrid_melee_ranged_attack",
        signals,
      };
    }
    return {
      isRangedAttack: true,
      kind: "primary",
      reason: "ranged_weapon_ammo",
      signals,
    };
  }

  // 4. Ballista attack totems (e.g. Artillery Ballista, Siege Ballista).
  if (
    hasBallistaSkillType &&
    !hasPrimaryMeleeType &&
    (isAttackGemType || hasPrimaryAttackType)
  ) {
    return {
      isRangedAttack: true,
      kind: "primary",
      reason: "ballista_attack",
      signals,
    };
  }

  // 5. Primary Melee attack without explicit ranged attack/weapon/ammo markers.
  if (hasPrimaryMeleeType) {
    return {
      isRangedAttack: false,
      kind: "none",
      reason:
        hasProjectileTag || hasPrimaryProjectileType
          ? "melee_with_secondary_projectile_tag"
          : "melee_without_ranged_evidence",
      signals,
    };
  }

  // 6. Primary Attack with primary Projectile in skillTypes (e.g. Concoctions, Shield Throw).
  if (hasPrimaryAttackType && hasPrimaryProjectileType) {
    return {
      isRangedAttack: true,
      kind: "primary",
      reason: "primary_projectile_attack",
      signals,
    };
  }

  // 7. Non-attack utility/buff/warcry/persistent trigger skills.
  const isAttackSkill = hasPrimarySkillTypes
    ? hasPrimaryAttackType
    : isAttackGemType || hasAttackTag;

  if (!isAttackSkill) {
    return {
      isRangedAttack: false,
      kind: "none",
      reason: "non_attack_utility",
      signals,
    };
  }

  // 8. Sparse/missing primary skillTypes fallback:
  //    - Melee tag without explicit ranged markers stays non-ranged.
  //    - Exclusive Bow/Crossbow weapon requirement or Bow/Crossbow/Ammunition tag
  //      on an Attack gem qualifies as a ranged weapon attack.
  if (!hasPrimarySkillTypes && hasMeleeTag) {
    return {
      isRangedAttack: false,
      kind: "none",
      reason: hasProjectileTag
        ? "melee_with_secondary_projectile_tag"
        : "melee_without_ranged_evidence",
      signals,
    };
  }

  if (
    isAttackGemType &&
    (hasOnlyRangedWeaponRequirements || hasBowOrCrossbowTag || hasAmmunitionTag)
  ) {
    return {
      isRangedAttack: true,
      kind: "primary",
      reason: "ranged_weapon_attack",
      signals,
    };
  }

  // 9. An aggregated projectile tag alone (e.g. triggered bomb/fragment traps or
  //    sparse metadata without primary ranged markers) is insufficient evidence.
  if (hasProjectileTag) {
    return {
      isRangedAttack: false,
      kind: "none",
      reason: "secondary_projectile_only",
      signals,
    };
  }

  return {
    isRangedAttack: false,
    kind: "none",
    reason: "no_ranged_evidence",
    signals,
  };
}

/**
 * Convenience predicate delegating directly to `classifyRangedAttackSkill`.
 */
export function isRangedAttackSkill(
  skill: RangedAttackClassificationInput,
): boolean {
  return classifyRangedAttackSkill(skill).isRangedAttack;
}

function isElementalSpellSkill(skill: SkillDefinition): boolean {
  return (
    isSpellSkill(skill) &&
    (hasTag(skill, "fire") ||
      hasTag(skill, "cold") ||
      hasTag(skill, "lightning"))
  );
}

function isOccultPhysicalSpellSkill(skill: SkillDefinition): boolean {
  return (
    isSpellSkill(skill) &&
    (hasTag(skill, "chaos") ||
      hasTag(skill, "physical") ||
      hasTag(skill, "curse") ||
      hasTag(skill, "bone") ||
      hasTag(skill, "duration"))
  );
}

function isMinionOrTotemSkill(skill: SkillDefinition): boolean {
  return (
    hasTag(skill, "minion") ||
    hasTag(skill, "totem") ||
    hasTag(skill, "companion") ||
    skill.gemType === "Minion" ||
    skill.gemType === "Totem"
  );
}

function isWarcryOrUtilitySkill(skill: SkillDefinition): boolean {
  return (
    hasTag(skill, "warcry") ||
    hasTag(skill, "mark") ||
    hasTag(skill, "curse") ||
    hasTag(skill, "travel") ||
    hasTag(skill, "guard") ||
    hasTag(skill, "banner") ||
    skill.gemType === "Warcry" ||
    skill.gemType === "Mark" ||
    skill.gemType === "Banner" ||
    skill.gemType === "Blocking"
  );
}

function isSpiritOrBuffSkill(skill: SkillDefinition): boolean {
  return isSpiritBoardSkill(skill);
}

export const SKILL_ARCHETYPES: readonly SkillArchetypeDefinition[] = [
  {
    id: "shapeshift",
    label: { en: "Shapeshift", de: "Gestaltwandeln" },
    description: {
      en: "Bear, Wolf & Wyvern primal forms",
      de: "Bären-, Werwolf- & Lindwurm-Gestalt",
    },
    focusTags: ["Shapeshift", "Bear", "Wolf", "Wyvern"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isShapeshiftSkill,
    subforms: [
      {
        id: "bear",
        label: { en: "Bear", de: "Bär" },
        focusTags: ["Bear"],
        matches: (skill) => isShapeshiftSkill(skill) && isBearSkill(skill),
      },
      {
        id: "wolf",
        label: { en: "Wolf", de: "Werwolf" },
        focusTags: ["Wolf"],
        matches: (skill) => isShapeshiftSkill(skill) && isWolfSkill(skill),
      },
      {
        id: "wyvern",
        label: { en: "Wyvern", de: "Lindwurm" },
        focusTags: ["Wyvern"],
        matches: (skill) => isShapeshiftSkill(skill) && isWyvernSkill(skill),
      },
    ],
  },
  {
    id: "melee",
    label: { en: "Melee", de: "Nahkampf" },
    description: {
      en: "Slams, Strikes & close-quarters attacks",
      de: "Hiebe, Schläge & Nahkampf-Angriffe",
    },
    focusTags: ["Melee", "Slam", "Strike", "Stun", "ArmourBreak", "Rage"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isMeleeSkill,
    subforms: [
      {
        id: "slam",
        label: { en: "Slam", de: "Hieb" },
        focusTags: ["Slam"],
        matches: (skill) => isMeleeSkill(skill) && hasTag(skill, "slam"),
      },
      {
        id: "strike",
        label: { en: "Strike", de: "Schlag" },
        focusTags: ["Strike"],
        matches: (skill) => isMeleeSkill(skill) && hasTag(skill, "strike"),
      },
      {
        id: "meleeArea",
        label: { en: "Area / AoE", de: "Wirkungsbereich" },
        focusTags: ["Area"],
        matches: (skill) => isMeleeSkill(skill) && hasTag(skill, "area"),
      },
    ],
  },
  {
    id: "elementalSpells",
    label: { en: "Elemental Spells", de: "Elementarzauber" },
    description: {
      en: "Fire, Cold & Lightning spellcasting",
      de: "Feuer-, Kälte- & Blitz-Zauber",
    },
    focusTags: ["Spell", "Fire", "Cold", "Lightning", "Freeze", "Ignite", "Shock"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isElementalSpellSkill,
    subforms: [
      {
        id: "fireSpell",
        label: { en: "Fire", de: "Feuer" },
        focusTags: ["Fire", "Ignite"],
        matches: (skill) => isElementalSpellSkill(skill) && hasTag(skill, "fire"),
      },
      {
        id: "coldSpell",
        label: { en: "Cold", de: "Kälte" },
        focusTags: ["Cold", "Freeze"],
        matches: (skill) => isElementalSpellSkill(skill) && hasTag(skill, "cold"),
      },
      {
        id: "lightningSpell",
        label: { en: "Lightning", de: "Blitz" },
        focusTags: ["Lightning", "Shock"],
        matches: (skill) =>
          isElementalSpellSkill(skill) && hasTag(skill, "lightning"),
      },
    ],
  },
  {
    id: "ranged",
    label: { en: "Ranged & Projectiles", de: "Fernkampf & Projektile" },
    description: {
      en: "Bows, Crossbows & projectile attacks",
      de: "Bögen, Armbrüste & Projektil-Angriffe",
    },
    focusTags: ["Ranged", "Projectile", "Poison", "Bleed"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isRangedAttackSkill,
    subforms: [
      {
        id: "projectileAttack",
        label: { en: "Projectiles", de: "Projektile" },
        focusTags: ["Projectile"],
        matches: (skill) =>
          isRangedAttackSkill(skill) &&
          (hasTag(skill, "projectile") || hasPrimaryProjectileSkillType(skill)),
      },
      {
        id: "ammunition",
        label: { en: "Crossbow / Ammo", de: "Armbrust / Munition" },
        focusTags: ["Ranged"],
        matches: (skill) =>
          isRangedAttackSkill(skill) &&
          (hasTag(skill, "ammunition") ||
            hasTag(skill, "crossbow") ||
            hasSkillType(skill, "CrossbowAmmoSkill") ||
            hasSkillType(skill, "CrossbowSkill") ||
            hasWeaponRequirement(skill, "Crossbow")),
      },
    ],
  },
  {
    id: "occultPhysicalSpells",
    label: { en: "Chaos & Physical Spells", de: "Chaos- & Physische Zauber" },
    description: {
      en: "Chaos DoTs, curses & physical spellcasting",
      de: "Chaos-DoTs, Flüche & physische Zauber",
    },
    focusTags: ["Spell", "Chaos", "Physical", "DoT", "Poison"],
    preferredRoles: ["clear", "setup", "payoff"],
    matches: isOccultPhysicalSpellSkill,
    subforms: [
      {
        id: "chaosSpell",
        label: { en: "Chaos", de: "Chaos" },
        focusTags: ["Chaos"],
        matches: (skill) =>
          isOccultPhysicalSpellSkill(skill) && hasTag(skill, "chaos"),
      },
      {
        id: "physicalSpell",
        label: { en: "Physical", de: "Physisch" },
        focusTags: ["Physical"],
        matches: (skill) =>
          isOccultPhysicalSpellSkill(skill) && hasTag(skill, "physical"),
      },
    ],
  },
  {
    id: "minionsTotems",
    label: { en: "Minions & Totems", de: "Kreaturen & Totems" },
    description: {
      en: "Summoned minions, companions & totems",
      de: "Beschworene Kreaturen, Gefährten & Totems",
    },
    focusTags: ["Minion", "Totem", "Companion"],
    preferredRoles: ["clear", "setup", "spirit"],
    matches: isMinionOrTotemSkill,
    subforms: [
      {
        id: "minion",
        label: { en: "Minions", de: "Kreaturen" },
        focusTags: ["Minion"],
        matches: (skill) =>
          hasTag(skill, "minion") || skill.gemType === "Minion",
      },
      {
        id: "totem",
        label: { en: "Totems", de: "Totems" },
        focusTags: ["Totem"],
        matches: (skill) => hasTag(skill, "totem") || skill.gemType === "Totem",
      },
      {
        id: "companion",
        label: { en: "Companions", de: "Gefährten" },
        focusTags: ["Companion"],
        matches: (skill) => hasTag(skill, "companion"),
      },
    ],
  },
  {
    id: "warcryUtility",
    label: { en: "Warcry, Marks & Utility", de: "Kriegsschreie, Male & Utility" },
    description: {
      en: "Warcries, curses, marks, guard & travel skills",
      de: "Kriegsschreie, Flüche, Male, Schutz- & Bewegungs-Skills",
    },
    focusTags: ["Warcry"],
    preferredRoles: ["utility", "setup"],
    matches: isWarcryOrUtilitySkill,
    subforms: [
      {
        id: "warcry",
        label: { en: "Warcry", de: "Kriegsschrei" },
        focusTags: ["Warcry"],
        matches: (skill) =>
          hasTag(skill, "warcry") || skill.gemType === "Warcry",
      },
      {
        id: "curseMark",
        label: { en: "Curse & Mark", de: "Fluch & Mal" },
        focusTags: [],
        matches: (skill) =>
          hasTag(skill, "curse") ||
          hasTag(skill, "mark") ||
          skill.gemType === "Mark",
      },
      {
        id: "mobility",
        label: { en: "Mobility & Guard", de: "Bewegung & Schutz" },
        focusTags: [],
        matches: (skill) =>
          hasTag(skill, "travel") ||
          hasTag(skill, "guard") ||
          skill.gemType === "Blocking",
      },
    ],
  },
  {
    id: "spiritBuffs",
    label: { en: "Spirit & Persistent Buffs", de: "Wille & dauerhafte Stärkungen" },
    description: {
      en: "Spirit reservations, heralds, auras & meta triggers",
      de: "Wille-Reservierungen, Herolde, Auren & Meta-Trigger",
    },
    focusTags: ["Armour", "Evasion", "EnergyShield", "Block", "Life", "Mana"],
    preferredRoles: ["spirit", "utility"],
    matches: isSpiritOrBuffSkill,
    subforms: [
      {
        id: "spiritReserved",
        label: { en: "Spirit Reservation", de: "Wille-Reservierung" },
        focusTags: [],
        matches: (skill) =>
          skill.spiritReservation !== undefined && skill.spiritReservation > 0,
      },
      {
        id: "metaTrigger",
        label: { en: "Meta & Trigger", de: "Meta & Auslöser" },
        focusTags: [],
        matches: (skill) =>
          hasTag(skill, "meta") ||
          hasTag(skill, "trigger") ||
          skill.gemType === "Meta",
      },
    ],
  },
  {
    id: "all",
    label: { en: "All Skills", de: "Alle Skills" },
    description: {
      en: "Browse or search every active skill without archetype filter",
      de: "Alle aktiven Skills ohne Archetyp-Filter durchsuchen",
    },
    focusTags: [],
    preferredRoles: [],
    matches: () => true,
    subforms: [],
  },
] as const;

const ARCHETYPE_BY_ID: ReadonlyMap<SkillArchetypeId, SkillArchetypeDefinition> =
  new Map(SKILL_ARCHETYPES.map((def) => [def.id, def]));

export function getSkillArchetypeById(
  id: SkillArchetypeId,
): SkillArchetypeDefinition | undefined {
  return ARCHETYPE_BY_ID.get(id);
}

/**
 * Checks whether a given skill matches a focus tag from `FOCUS_TAG_CATALOG` (or custom tag).
 */
export function skillMatchesFocusTag(
  skill: SkillDefinition,
  focusTag: string,
): boolean {
  const normalized = focusTag.trim().toLowerCase();
  if (normalized.length === 0) return false;

  // Always route "Ranged" through the primary ranged attack classification
  // before direct tag/skillType lookups so raw/aggregated tags cannot bypass it.
  if (normalized === "ranged") {
    return isRangedAttackSkill(skill);
  }

  if (skill.tags.includes(normalized)) return true;
  if (skill.skillTypes.some((st) => st.toLowerCase() === normalized)) {
    return true;
  }
  if (skill.produces.some((m) => m.toLowerCase() === normalized)) return true;
  if (skill.consumes.some((m) => m.toLowerCase() === normalized)) return true;

  switch (normalized) {
    case "dot":
      return (
        hasTag(skill, "duration") &&
        (hasTag(skill, "chaos") ||
          hasTag(skill, "fire") ||
          hasTag(skill, "physical"))
      );
    case "crit":
      return hasTag(skill, "critical") || hasTag(skill, "crit");
    case "charges":
      return (
        skill.produces.some((m) => m.endsWith("Charge")) ||
        skill.consumes.some((m) => m.endsWith("Charge"))
      );
    case "armourbreak":
      return (
        skill.produces.includes("ArmourBreak") ||
        skill.consumes.includes("ArmourBreak")
      );
    case "energyshield":
      return hasTag(skill, "energyshield") || hasTag(skill, "es");
    default:
      return false;
  }
}

/**
 * Returns top-down archetype options with skill counts and build-profile highlighting.
 * Highlighted archetypes are sorted first while keeping all archetypes selectable.
 *
 * Works without a required `role` (for the free Macro Board skill picker) and
 * optionally scopes counts & highlighting to a `boardCategory` (`"active"` or `"spirit"`).
 */
export function getSkillArchetypeOptions(
  skills: readonly SkillDefinition[],
  options?: {
    readonly focusTags?: readonly string[];
    readonly role?: SkillRole;
    readonly boardCategory?: SkillBoardCategory | null;
  },
): readonly SkillArchetypeOption[] {
  const focusSet = new Set(
    (options?.focusTags ?? []).map((tag) => tag.trim().toLowerCase()),
  );
  const targetRole = options?.role;
  const targetBoardCategory = options?.boardCategory ?? null;
  const scopedSkills = targetBoardCategory
    ? skills.filter(
        (skill) => getSkillBoardCategory(skill) === targetBoardCategory,
      )
    : skills;

  const built = SKILL_ARCHETYPES.map((definition, index) => {
    const matchingSkills = scopedSkills.filter(definition.matches);
    const matchedFocusTags = definition.focusTags.filter((tag) =>
      focusSet.has(tag.toLowerCase()),
    );

    const directContextMatch =
      ((targetRole === "spirit" || targetBoardCategory === "spirit") &&
        definition.id === "spiritBuffs") ||
      (targetRole === "utility" && definition.id === "warcryUtility");

    const isHighlighted =
      definition.id !== "all" &&
      (matchedFocusTags.length > 0 || directContextMatch);

    const subforms: SkillSubformOption[] = definition.subforms.map((sub) => ({
      definition: sub,
      skillCount: matchingSkills.filter(sub.matches).length,
      isHighlighted: sub.focusTags.some((tag) =>
        focusSet.has(tag.toLowerCase()),
      ),
    }));

    return {
      option: {
        definition,
        skillCount: matchingSkills.length,
        isHighlighted,
        matchedFocusTags,
        subforms,
      } satisfies SkillArchetypeOption,
      index,
      matchWeight:
        (directContextMatch ? 3 : 0) + matchedFocusTags.length * 2,
    };
  });

  return built
    .sort((a, b) => {
      if (a.option.definition.id === "all") return 1;
      if (b.option.definition.id === "all") return -1;
      if (a.option.isHighlighted !== b.option.isHighlighted) {
        return a.option.isHighlighted ? -1 : 1;
      }
      if (a.matchWeight !== b.matchWeight) {
        return b.matchWeight - a.matchWeight;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.option);
}

function getRoleAffinityScore(skill: SkillDefinition, role: SkillRole): number {
  switch (role) {
    case "spirit":
      if (skill.spiritReservation !== undefined && skill.spiritReservation > 0) {
        return 4;
      }
      if (isSpiritBoardSkill(skill)) return 3;
      return 0;
    case "utility":
      if (isWarcryOrUtilitySkill(skill)) return 3;
      return 0;
    case "payoff":
      if (hasTag(skill, "payoff") || skill.consumes.length > 0) return 3;
      if (hasTag(skill, "slam") || hasTag(skill, "channelling")) return 1;
      return 0;
    case "setup":
      if (skill.produces.length > 0) return 3;
      if (hasTag(skill, "warcry") || hasTag(skill, "curse") || hasTag(skill, "mark")) {
        return 2;
      }
      return 0;
    case "clear":
      if (
        (hasTag(skill, "area") || hasTag(skill, "projectile") || hasTag(skill, "nova")) &&
        (hasTag(skill, "attack") || isSpellSkill(skill))
      ) {
        return 2;
      }
      return 0;
  }
}

function matchesSearchQuery(
  skill: SkillDefinition,
  rawQuery: string,
  locale: SupportedLocale,
): boolean {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return true;

  const mechanics = [...skill.produces, ...skill.consumes];
  const haystack = [
    skill.name,
    skill.localizedName.en,
    skill.localizedName.de ?? "",
    skill.gemType,
    skill.tagString,
    ...skill.tags,
    ...skill.weaponRequirements,
    ...mechanics,
    skill.description,
  ]
    .join(" ")
    .toLowerCase();

  return tokens.every(
    (token) =>
      haystack.includes(token) ||
      matchesGermanMechanicName(mechanics, token, locale) ||
      matchesGermanTagName([skill.gemType, ...skill.tags], token, locale) ||
      matchesGermanWeaponName(skill.weaponRequirements, token, locale),
  );
}

const DAMAGE_TYPE_TAG_SET: ReadonlySet<string> = new Set<string>(
  DAMAGE_TYPE_FILTERS,
);

const BROAD_WEAPON_REQUIREMENTS: ReadonlySet<string> = new Set([
  "any martial weapon",
  "any melee martial weapon",
  "any melee martial weapon or unarmed",
  "any non-talisman martial weapon",
  "any non-talisman melee martial weapon",
]);

const MELEE_MARTIAL_WEAPONS: ReadonlySet<string> = new Set([
  "talisman",
  "dagger",
  "dual daggers",
  "dagger & parrying shield",
  "one hand mace",
  "two hand mace",
  "one hand sword",
  "two hand sword",
  "dual swords",
  "quarterstaff",
  "spear",
]);

const RANGED_MARTIAL_WEAPONS: ReadonlySet<string> = new Set([
  "bow",
  "crossbow",
]);

const SHIELD_COMPATIBLE_WEAPONS: ReadonlySet<string> = new Set([
  "one hand mace",
  "one hand sword",
  "dagger",
  "spear",
  "dagger & parrying shield",
  "any shield",
  "armoured shield",
]);

const SHAPESHIFT_FOCUS_TAGS: ReadonlySet<string> = new Set([
  "shapeshift",
  "wolf",
  "bear",
  "wyvern",
]);

const ATTACK_OR_WEAPON_FOCUS_TAGS: ReadonlySet<string> = new Set([
  "attack",
  "melee",
  "ranged",
  "shapeshift",
  "wolf",
  "bear",
  "wyvern",
  "bow",
  "crossbow",
]);

const REMNANT_CONSUMER_DESC_RE =
  /\b(?:picking up|consum\w*)\s+(?:\w+\s+)?remnants?\b/i;

function deriveBuildWeapons(
  buildSkills: readonly SkillDefinition[],
  focusTagSet: ReadonlySet<string>,
): ReadonlySet<string> {
  const weapons = new Set<string>();
  for (const skill of buildSkills) {
    for (const req of skill.weaponRequirements) {
      const lower = req.trim().toLowerCase();
      if (lower.length > 0 && !BROAD_WEAPON_REQUIREMENTS.has(lower)) {
        weapons.add(lower);
      }
    }
  }
  if (
    weapons.size === 0 &&
    [...SHAPESHIFT_FOCUS_TAGS].some((tag) => focusTagSet.has(tag))
  ) {
    weapons.add("talisman");
  }
  return weapons;
}

function weaponRequirementMatchesBuildWeapon(
  requirementLower: string,
  buildWeaponLower: string,
): boolean {
  if (requirementLower === buildWeaponLower) return true;
  switch (requirementLower) {
    case "any martial weapon":
      return (
        MELEE_MARTIAL_WEAPONS.has(buildWeaponLower) ||
        RANGED_MARTIAL_WEAPONS.has(buildWeaponLower)
      );
    case "any melee martial weapon":
      return MELEE_MARTIAL_WEAPONS.has(buildWeaponLower);
    case "any melee martial weapon or unarmed":
      return (
        MELEE_MARTIAL_WEAPONS.has(buildWeaponLower) ||
        buildWeaponLower === "unarmed"
      );
    case "any non-talisman martial weapon":
      return (
        buildWeaponLower !== "talisman" &&
        (MELEE_MARTIAL_WEAPONS.has(buildWeaponLower) ||
          RANGED_MARTIAL_WEAPONS.has(buildWeaponLower))
      );
    case "any non-talisman melee martial weapon":
      return (
        buildWeaponLower !== "talisman" &&
        MELEE_MARTIAL_WEAPONS.has(buildWeaponLower)
      );
    case "any shield":
    case "armoured shield":
      return SHIELD_COMPATIBLE_WEAPONS.has(buildWeaponLower);
    default:
      return false;
  }
}

function isSkillWeaponCompatibleWithBuild(
  skill: SkillDefinition,
  buildWeapons: ReadonlySet<string>,
): boolean {
  if (buildWeapons.size === 0 || skill.weaponRequirements.length === 0) {
    return true;
  }
  return skill.weaponRequirements.some((req) => {
    const reqLower = req.trim().toLowerCase();
    for (const buildWeapon of buildWeapons) {
      if (weaponRequirementMatchesBuildWeapon(reqLower, buildWeapon)) {
        return true;
      }
    }
    return false;
  });
}

function isActiveNonPersistentSpell(skill: SkillDefinition): boolean {
  return (
    !hasSkillType(skill, "Persistent") &&
    !hasSkillType(skill, "HasReservation") &&
    (hasSkillType(skill, "Spell") || skill.gemType === "Spell")
  );
}

function isPrimaryAttackBuildSkill(skill: SkillDefinition): boolean {
  return hasSkillType(skill, "Attack") || skill.gemType === "Attack";
}

interface BuildRankingContext {
  readonly buildWeapons: ReadonlySet<string>;
  readonly hasBuildContext: boolean;
  readonly isNonSpellBuild: boolean;
  readonly buildGeneratesRemnants: boolean;
  readonly buildConsumesInfusionsOrRemnants: boolean;
  readonly isNonMinionBuild: boolean;
  readonly hasBuildSkills: boolean;
  readonly buildAvailableMechanics: ReadonlySet<string>;
}

const ELEMENT_IMPLIED_MECHANICS: Readonly<Record<string, readonly string[]>> = {
  cold: ["freeze", "chill"],
  fire: ["ignite"],
  lightning: ["shock", "electrocute"],
  physical: ["bleed", "stun", "armourbreak", "pin", "maim"],
  chaos: ["poison"],
};

function buildSkillRankingContext(
  buildSkills: readonly SkillDefinition[],
  focusTags: readonly string[],
): BuildRankingContext {
  const focusTagSet = new Set(focusTags.map((tag) => tag.trim().toLowerCase()));
  const buildWeapons = deriveBuildWeapons(buildSkills, focusTagSet);
  const hasBuildSkills = buildSkills.length > 0;
  const hasBuildContext = hasBuildSkills || focusTagSet.size > 0;

  const hasSpellFocus = focusTagSet.has("spell");
  const hasActiveSpell = buildSkills.some(isActiveNonPersistentSpell);
  const hasAttackEvidence =
    [...ATTACK_OR_WEAPON_FOCUS_TAGS].some((tag) => focusTagSet.has(tag)) ||
    buildSkills.some(isPrimaryAttackBuildSkill);
  const isNonSpellBuild = !hasSpellFocus && !hasActiveSpell && hasAttackEvidence;

  const buildGeneratesRemnants =
    focusTagSet.has("remnant") ||
    buildSkills.some(
      (skill) =>
        hasSkillType(skill, "GeneratesRemnants") || hasTag(skill, "remnant"),
    );

  const buildConsumesInfusionsOrRemnants =
    focusTagSet.has("infusion") ||
    focusTagSet.has("remnant") ||
    buildSkills.some(
      (skill) =>
        skill.consumes.includes("Infusion") ||
        REMNANT_CONSUMER_DESC_RE.test(skill.description),
    );

  const hasMinionFocus =
    focusTagSet.has("minion") || focusTagSet.has("totem");
  const hasMinionSkill = buildSkills.some(
    (skill) =>
      hasSkillType(skill, "CreatesMinion") || hasSkillType(skill, "Minion"),
  );
  const isNonMinionBuild =
    hasBuildContext && !hasMinionFocus && !hasMinionSkill;

  const buildAvailableMechanics = new Set<string>();
  for (const tag of focusTagSet) {
    buildAvailableMechanics.add(tag);
    for (const implied of ELEMENT_IMPLIED_MECHANICS[tag] ?? []) {
      buildAvailableMechanics.add(implied);
    }
  }
  for (const skill of buildSkills) {
    for (const mechanic of skill.produces) {
      buildAvailableMechanics.add(mechanic.toLowerCase());
    }
    for (const tag of skill.tags) {
      for (const implied of ELEMENT_IMPLIED_MECHANICS[tag] ?? []) {
        buildAvailableMechanics.add(implied);
      }
    }
  }

  return {
    buildWeapons,
    hasBuildContext,
    isNonSpellBuild,
    buildGeneratesRemnants,
    buildConsumesInfusionsOrRemnants,
    isNonMinionBuild,
    hasBuildSkills,
    buildAvailableMechanics,
  };
}

function computeFocusMatchScore(
  skill: SkillDefinition,
  matchedFocusTags: readonly string[],
): number {
  if (matchedFocusTags.length === 0) return 0;
  let skillDamageTypeCount = 0;
  for (const dmgType of DAMAGE_TYPE_FILTERS) {
    if (hasTag(skill, dmgType)) {
      skillDamageTypeCount += 1;
    }
  }
  if (skillDamageTypeCount < 3) {
    return matchedFocusTags.length * 4;
  }
  // Multi-element / rainbow skills carry 3-5 damage-type tags; cap their
  // damage-type focus contribution so they do not artificially outscore
  // single-element skills solely by matching multiple damage tags.
  let damageMatches = 0;
  let otherMatches = 0;
  for (const tag of matchedFocusTags) {
    if (DAMAGE_TYPE_TAG_SET.has(tag.trim().toLowerCase())) {
      damageMatches += 1;
    } else {
      otherMatches += 1;
    }
  }
  return (damageMatches > 0 ? 3 : 0) + otherMatches * 4;
}

function evaluateBuildFitAdjustment(
  skill: SkillDefinition,
  ctx: BuildRankingContext,
): { readonly penalty: number; readonly blocksProfileMatch: boolean } {
  let penalty = 0;
  let blocksProfileMatch = false;

  if (!isSkillWeaponCompatibleWithBuild(skill, ctx.buildWeapons)) {
    penalty -= 24;
    blocksProfileMatch = true;
  }

  if (
    ctx.isNonSpellBuild &&
    skill.metaSocketRules?.requireSkillTypes.includes("Spell")
  ) {
    penalty -= 12;
    blocksProfileMatch = true;
  }

  if (
    ctx.hasBuildContext &&
    !ctx.buildGeneratesRemnants &&
    !hasSkillType(skill, "GeneratesRemnants") &&
    REMNANT_CONSUMER_DESC_RE.test(skill.description)
  ) {
    penalty -= 12;
    blocksProfileMatch = true;
  }

  if (
    ctx.hasBuildSkills &&
    !ctx.buildConsumesInfusionsOrRemnants &&
    hasSkillType(skill, "Persistent") &&
    hasSkillType(skill, "GeneratesInfusion") &&
    skill.produces.includes("Infusion")
  ) {
    penalty -= 6;
  }

  if (
    ctx.isNonMinionBuild &&
    hasSkillType(skill, "HasReservation") &&
    (hasSkillType(skill, "CreatesMinion") || hasSkillType(skill, "Minion")) &&
    !hasTag(skill, "companion")
  ) {
    penalty -= 6;
  }

  if (
    ctx.hasBuildContext &&
    hasSkillType(skill, "Persistent") &&
    skill.consumes.length > 0 &&
    !skill.consumes.some((mechanic) =>
      ctx.buildAvailableMechanics.has(mechanic.toLowerCase()),
    )
  ) {
    penalty -= 10;
    blocksProfileMatch = true;
  }

  return { penalty, blocksProfileMatch };
}

/**
 * Filters and ranks active skills for the top-down skill picker.
 * Never locks out skills outside the build profile; profile tags and build
 * context only rank and highlight matches.
 */
export function filterAndRankSkills(
  skills: readonly SkillDefinition[],
  input: SkillFilterInput,
): readonly RankedSkillResult[] {
  const archetype = input.archetypeId
    ? getSkillArchetypeById(input.archetypeId)
    : undefined;
  const subform =
    archetype && input.subformId
      ? archetype.subforms.find((item) => item.id === input.subformId)
      : undefined;

  const damageType = input.damageType ?? null;
  const boardCategory = input.boardCategory ?? null;
  const searchQuery = input.searchQuery?.trim() ?? "";
  const focusTags = input.focusTags ?? [];
  const locale = input.locale ?? DEFAULT_LOCALE;
  const existingIdSet = input.existingSkillIds
    ? new Set(input.existingSkillIds)
    : new Set<string>();
  const resolvedBuildSkills =
    input.buildSkills ??
    (existingIdSet.size > 0
      ? skills.filter((skill) => existingIdSet.has(skill.id))
      : []);
  const buildCtx = buildSkillRankingContext(resolvedBuildSkills, focusTags);

  const ranked: {
    readonly result: RankedSkillResult;
    readonly isAlreadyInBuild: boolean;
  }[] = [];

  for (const skill of skills) {
    if (boardCategory && getSkillBoardCategory(skill) !== boardCategory) {
      continue;
    }
    if (archetype && !archetype.matches(skill)) continue;
    if (subform && !subform.matches(skill)) continue;
    if (damageType && !hasTag(skill, damageType)) continue;
    if (searchQuery.length > 0 && !matchesSearchQuery(skill, searchQuery, locale)) {
      continue;
    }

    const isAlreadyInBuild = existingIdSet.has(skill.id);
    const matchedFocusTags = focusTags.filter((tag) =>
      skillMatchesFocusTag(skill, tag),
    );
    const focusScore = computeFocusMatchScore(skill, matchedFocusTags);
    const roleScore = input.role ? getRoleAffinityScore(skill, input.role) : 0;
    const { penalty, blocksProfileMatch } = evaluateBuildFitAdjustment(
      skill,
      buildCtx,
    );

    const totalScore = focusScore + roleScore + penalty;

    ranked.push({
      result: {
        skill,
        score: totalScore,
        matchedFocusTags,
        isProfileMatch:
          !isAlreadyInBuild &&
          !blocksProfileMatch &&
          matchedFocusTags.length > 0 &&
          totalScore > 0,
      },
      isAlreadyInBuild,
    });
  }

  return ranked
    .sort((a, b) => {
      if (a.isAlreadyInBuild !== b.isAlreadyInBuild) {
        return a.isAlreadyInBuild ? 1 : -1;
      }
      if (a.result.score !== b.result.score) {
        return b.result.score - a.result.score;
      }
      const nameA =
        resolveLocalizedText(a.result.skill.localizedName, locale) ??
        a.result.skill.name;
      const nameB =
        resolveLocalizedText(b.result.skill.localizedName, locale) ??
        b.result.skill.name;
      const cmp = nameA.localeCompare(nameB);
      if (cmp !== 0) return cmp;
      return a.result.skill.id.localeCompare(b.result.skill.id);
    })
    .map((entry) => entry.result);
}

const LOW_PRIORITY_DISPLAY_TAGS: ReadonlySet<string> = new Set([
  "strength",
  "dexterity",
  "intelligence",
  "repeatable",
  "sustained",
  "conditional",
]);

const HIGH_PRIORITY_DISPLAY_TAGS: readonly string[] = [
  "shapeshift",
  "bear",
  "wolf",
  "wyvern",
  "fire",
  "cold",
  "lightning",
  "chaos",
  "physical",
  "melee",
  "spell",
  "attack",
  "projectile",
  "area",
  "slam",
  "strike",
  "payoff",
  "minion",
  "totem",
  "warcry",
  "persistent",
  "aura",
  "channelling",
  "travel",
  "curse",
  "mark",
];

/**
 * Selects the most informative gameplay tags for compact display on a Macro Board skill card.
 */
export function getKeySkillTags(
  skill: SkillDefinition,
  maxTags = 5,
): readonly string[] {
  const uniqueTags = Array.from(new Set(skill.tags));
  const prioritized = uniqueTags
    .filter((tag) => !LOW_PRIORITY_DISPLAY_TAGS.has(tag))
    .sort((a, b) => {
      const idxA = HIGH_PRIORITY_DISPLAY_TAGS.indexOf(a);
      const idxB = HIGH_PRIORITY_DISPLAY_TAGS.indexOf(b);
      const rankA = idxA === -1 ? HIGH_PRIORITY_DISPLAY_TAGS.length : idxA;
      const rankB = idxB === -1 ? HIGH_PRIORITY_DISPLAY_TAGS.length : idxB;
      if (rankA !== rankB) return rankA - rankB;
      return a.localeCompare(b);
    });

  if (prioritized.length >= maxTags) {
    return prioritized.slice(0, maxTags);
  }

  const fallback = uniqueTags.filter((tag) =>
    LOW_PRIORITY_DISPLAY_TAGS.has(tag),
  );
  return [...prioritized, ...fallback].slice(0, maxTags);
}
