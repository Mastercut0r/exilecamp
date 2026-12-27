import {
  DEFAULT_SUPPORT_SOCKETS,
  MAX_SUPPORT_SOCKETS,
  MIN_SUPPORT_SOCKETS,
  getActiveSupportVariant,
  type BuildPlan,
  type SkillRole,
} from "./build-plan.js";
import type {
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
  SupportEffectKind,
  SupportIntent,
} from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";
import { MECHANIC_TAXONOMY } from "./mechanic-taxonomy.js";
import {
  evaluateSupportTargets,
  getEffectiveMetaSocketedSkillTypes,
  type SupportTargetAttribution,
} from "./meta-skill-sockets.js";
import {
  getCompatibleSupports,
  groupSupportsByFamily,
  matchesSupportFilter,
  type LineageFilterMode,
  type SupportCompatibilityResult,
  type SupportFilterOptions,
} from "./support-compatibility.js";
import {
  SUPPORT_DESIRED_EFFECTS,
  getSupportDesiredEffects,
  type SupportDesiredEffect,
} from "./support-effects.js";

export {
  DEFAULT_SUPPORT_SOCKETS,
  MAX_SUPPORT_SOCKETS,
  MIN_SUPPORT_SOCKETS,
};

export const SUPPORT_EXPLORER_CATEGORIES = [
  "recommended",
  "damage",
  "clearAoe",
  "controlSynergy",
  "utilityDefense",
] as const;
export type SupportExplorerCategory =
  (typeof SUPPORT_EXPLORER_CATEGORIES)[number];

export const SUPPORT_SEARCH_MATCH_KINDS = [
  "exactName",
  "namePrefix",
  "nameContains",
  "mechanic",
  "fullText",
] as const;
export type SupportSearchMatchKind =
  (typeof SUPPORT_SEARCH_MATCH_KINDS)[number];

export interface SupportSearchMatch {
  readonly kind: SupportSearchMatchKind;
  /**
   * Filtered variant ID within this family that best matched the active search
   * query (e.g. searching `"Rage III"` or `"Rausch III"` selects `Rage III`
   * for preview without mutating sockets).
   */
  readonly matchedSupportId?: string;
}

export interface SkillRoleSupportFocus {
  readonly role: SkillRole;
  readonly summary: LocalizedText;
  readonly primaryIntents: readonly SupportIntent[];
  readonly secondaryIntents: readonly SupportIntent[];
}

/**
 * Support-ranking focus metadata for all 4 primary `SkillFocus` values
 * (`clear`, `setup`, `payoff`, `utility`) across both active and spirit board
 * sections, plus the legacy `"spirit"` fallback for older v1 plans.
 */
const ROLE_SUPPORT_FOCUS: Readonly<
  Record<SkillRole, SkillRoleSupportFocus>
> = {
  clear: {
    role: "clear",
    summary: {
      en: "Focus on AoE coverage, projectiles & smooth clear feel",
      de: "Fokus auf AoE-Fläche, Projektile & flüssiges Clear-Spielgefühl",
    },
    primaryIntents: ["clearAoe", "damage"],
    secondaryIntents: ["utilityDefense", "controlSynergy"],
  },
  setup: {
    role: "setup",
    summary: {
      en: "Focus on control, ailments, debuffs & fast application",
      de: "Fokus auf Kontrolle, Ailments, Debuffs & schnelles Auslösen",
    },
    primaryIntents: ["controlSynergy"],
    secondaryIntents: ["utilityDefense", "clearAoe"],
  },
  payoff: {
    role: "payoff",
    summary: {
      en: "Focus on burst damage multipliers & combo payoff",
      de: "Fokus auf Burst-Schadensmultiplikatoren & Kombo-Payoff",
    },
    primaryIntents: ["damage"],
    secondaryIntents: ["controlSynergy", "clearAoe"],
  },
  utility: {
    role: "utility",
    summary: {
      en: "Focus on duration, cooldowns, defense & smooth utility",
      de: "Fokus auf Dauer, Abklingzeit, Defensive & hohen Komfort",
    },
    primaryIntents: ["utilityDefense", "controlSynergy"],
    secondaryIntents: ["clearAoe"],
  },
  spirit: {
    role: "spirit",
    summary: {
      en: "Focus on triggers, persistent utility & reservation value",
      de: "Fokus auf Trigger, dauerhafte Synergien & hohen Nutzwert",
    },
    primaryIntents: ["utilityDefense", "controlSynergy"],
    secondaryIntents: ["damage", "clearAoe"],
  },
};

export function getSkillRoleSupportFocus(
  role: SkillRole,
): SkillRoleSupportFocus {
  return ROLE_SUPPORT_FOCUS[role];
}

export interface SupportBuildUsageRef {
  readonly slotId: string;
  readonly role: SkillRole;
  readonly skillId?: string;
  readonly supportId: string;
  readonly matchKind: "exact" | "gemFamily";
}

export interface SupportExplorerBuildContext {
  readonly plan: BuildPlan;
  readonly currentSlotId: string;
}

export type SupportExplorerTargetFilter = "all" | "main" | "socketed";

export interface SupportExplorerQueryOptions {
  /** Currently socketed support IDs in the active skill slot. */
  readonly socketedSupportIds?: readonly string[];
  /**
   * Active skills currently socketed inside this Meta skill (e.g. Freezing Mark in Pounce).
   * When non-empty, supports compatible with any socketed active skill are included and
   * annotated with `supportTargets`.
   */
  readonly socketedActiveSkills?: readonly SkillDefinition[];
  /** Optional filter narrowing supports by which skill(s) in a Meta slot they affect. */
  readonly targetFilter?: SupportExplorerTargetFilter;
  /** Controls Lineage support inclusion. Defaults to `"exclude"` (beginner-friendly). */
  readonly lineage?: LineageFilterMode;
  /** Optional minimum support tier (1..5). */
  readonly minTier?: number;
  /** Optional maximum support tier (1..5). */
  readonly maxTier?: number;
  /** Optional explicit allow-list of tiers (e.g. `[1, 2]`). */
  readonly tiers?: readonly number[];
  /**
   * Controls whether regular supports without an explicit tier (`tier === 0`)
   * are kept when a tier filter is active. Defaults to `true`.
   */
  readonly includeUntiered?: boolean;
  /** Free-text search query (matches EN/DE name, family, tags, description, effects, curated notes). */
  readonly searchQuery?: string;
  /**
   * Optional desired-effect quick filters (OR semantics within `desiredEffects`,
   * AND semantics with search, tier, lineage, Meta target, and explicit category
   * on the same variant).
   */
  readonly desiredEffects?: readonly SupportDesiredEffect[];
  /** Active UI locale for localized text search. */
  readonly locale?: SupportedLocale;
  /** Open missing combo mechanics in the build (boosts supports with matching `addsProduces`). */
  readonly missingMechanics?: readonly MechanicTag[];
  /**
   * Active build focus tags (e.g. `["Shapeshift", "Wolf", "Cold", "Freeze"]`).
   * Falls back to `buildContext.plan.focusTags` when omitted.
   */
  readonly focusTags?: readonly string[];
  /**
   * Mechanics known to be produced across the build (e.g. from `analyzeMacroCombos`).
   * Used to distinguish active build synergies from unmet foreign payoff conditions.
   */
  readonly buildProducedMechanics?: readonly MechanicTag[];
  /** Optional build context used to flag supports already used in other skill slots. */
  readonly buildContext?: SupportExplorerBuildContext;
}

export interface ExploredSupportVariant {
  readonly support: SupportDefinition;
  /** Compact stage label for family switcher buttons (e.g. "I", "II", "III", "Lineage", "T2"). */
  readonly stageLabel: string;
  readonly isSocketed: boolean;
  /**
   * Compatibility of this variant alongside all *other* socketed supports
   * (excluding any already-socketed member of the same `gemFamily`, so stage
   * upgrades I -> II -> III can be previewed cleanly).
   */
  readonly compatibilityWithOtherSocketed: SupportCompatibilityResult;
  /** Other slots in the build currently using this exact support or its `gemFamily`. */
  readonly usedInOtherSlots: readonly SupportBuildUsageRef[];
  /** Active build focus tags matched by this support variant. */
  readonly matchedFocusTags: readonly string[];
  /** Reusable desired-effect signals detected on this support variant. */
  readonly desiredEffects: readonly SupportDesiredEffect[];
  /** Describes which skill(s) in this slot (main skill, socketed active skill(s), or both) this support affects. */
  readonly supportTargets: SupportTargetAttribution;
}

export interface ExploredSupportGroup {
  readonly gemFamily: string;
  readonly variants: readonly ExploredSupportVariant[];
  /** Variant IDs within `variants` that satisfy all active filters/search for this view. */
  readonly matchedSupportIds: readonly string[];
  /** Currently socketed variant ID in this family, if any. */
  readonly socketedSupportId?: string;
  /** Initial variant ID to display on the card (socketed variant if present, else first variant). */
  readonly defaultSelectedSupportId: string;
  /**
   * Specific variant ID to preview on the card when active search, desired effects,
   * or category narrowing selects a subset/stage (e.g. `Rage III` for `speed`,
   * `Crescendo II` for `speed`, or `"Rage III"` search) without mutating sockets.
   */
  readonly previewSupportId?: string;
  readonly isLineageOnly: boolean;
  readonly hasLineage: boolean;
  /** Transparent role- and context-aware recommendation score used to rank supports. */
  readonly recommendationScore: number;
  /** Categories this family belongs to (always includes at least one intent category). */
  readonly categories: readonly SupportExplorerCategory[];
  /** Open build combo gaps that at least one variant in this family helps close via `addsProduces`. */
  readonly fillsMissingMechanics: readonly MechanicTag[];
  /** Active build focus tags matched by at least one variant in this family. */
  readonly matchedFocusTags: readonly string[];
  /** Active desired effects matched by at least one qualifying variant in this family. */
  readonly matchedDesiredEffects: readonly SupportDesiredEffect[];
  /** Deduplicated cross-slot usages across other slots in the build. */
  readonly usedInOtherSlots: readonly SupportBuildUsageRef[];
  /** Target attribution summary for this family (based on the default selected variant). */
  readonly supportTargets: SupportTargetAttribution;
  /** Structured match metadata when an active non-empty `searchQuery` matched this family. */
  readonly searchMatch?: SupportSearchMatch;
}

export interface SupportExplorerResult {
  /** Number of individual compatible supports matching all active filters & search. */
  readonly totalCompatibleSupports: number;
  /** Number of compatible `gemFamily` groups matching all active filters & search. */
  readonly totalCompatibleFamilies: number;
  /** Total compatible Lineage supports for this skill (ignoring the Lineage toggle, helpful for UI counts). */
  readonly compatibleLineageCount: number;
  /** Total compatible regular untiered (`tier === 0`, non-Lineage) supports for this skill. */
  readonly compatibleUntieredCount: number;
  /** Sorted non-zero tiers available among compatible supports for this skill (e.g. `[1, 2, 3, 4, 5]`). */
  readonly availableTiers: readonly number[];
  /** Desired effects relevant to this skill (present on at least one base-compatible support). */
  readonly availableDesiredEffects: readonly SupportDesiredEffect[];
  /**
   * Unique family counts per desired effect after all non-effect constraints
   * (`lineage`, tier/untiered, `targetFilter`, `searchQuery`), independent of
   * active `desiredEffects` toggles.
   */
  readonly desiredEffectCounts: Readonly<Record<SupportDesiredEffect, number>>;
  /**
   * Same as `desiredEffectCounts`, additionally narrowed per explicit explorer
   * category (evaluated on the same variant).
   */
  readonly desiredEffectCountsByCategory: Readonly<
    Record<SupportExplorerCategory, Readonly<Record<SupportDesiredEffect, number>>>
  >;
  /** All matching family groups (sorted by recommendation score desc, then gemFamily asc). */
  readonly groups: readonly ExploredSupportGroup[];
  /** Matching family groups partitioned into the 5 explorer categories. */
  readonly groupsByCategory: Readonly<
    Record<SupportExplorerCategory, readonly ExploredSupportGroup[]>
  >;
  /** Number of family groups in each category. */
  readonly categoryCounts: Readonly<Record<SupportExplorerCategory, number>>;
  /** Family counts broken down by which skill(s) in a Meta slot they affect (before `targetFilter`). */
  readonly targetCounts: {
    readonly all: number;
    readonly main: number;
    readonly socketed: number;
    readonly shared: number;
  };
}

const ROLE_INTENT_WEIGHTS: Readonly<
  Record<SkillRole, Readonly<Record<SupportIntent, number>>>
> = {
  clear: {
    clearAoe: 34,
    damage: 28,
    controlSynergy: 18,
    utilityDefense: 16,
  },
  setup: {
    controlSynergy: 40,
    utilityDefense: 18,
    clearAoe: 16,
    damage: 6,
  },
  payoff: {
    damage: 42,
    controlSynergy: 16,
    clearAoe: 8,
    utilityDefense: 6,
  },
  utility: {
    utilityDefense: 40,
    controlSynergy: 26,
    clearAoe: 10,
    damage: 4,
  },
  spirit: {
    utilityDefense: 34,
    controlSynergy: 28,
    damage: 20,
    clearAoe: 14,
  },
};

const ROLE_BONUS_EFFECT_KINDS: Readonly<
  Record<SkillRole, ReadonlySet<SupportEffectKind>>
> = {
  clear: new Set<SupportEffectKind>([
    "areaOfEffect",
    "additionalProjectiles",
    "projectileModifier",
    "chain",
    "fork",
    "pierce",
    "aftershock",
    "moreSpeed",
    "increasedSpeed",
    "moreDamage",
    "gemLevel",
    "penetration",
  ]),
  setup: new Set<SupportEffectKind>([
    "ailmentBuildup",
    "armourBreak",
    "stunBuildup",
    "chargeGeneration",
    "moreSpeed",
    "increasedSpeed",
    "areaOfEffect",
  ]),
  payoff: new Set<SupportEffectKind>([
    "moreDamage",
    "gemLevel",
    "comboPayoff",
    "damageOverTime",
    "enemyDamageTaken",
    "penetration",
    "crit",
    "addedDamage",
  ]),
  utility: new Set<SupportEffectKind>([
    "duration",
    "cooldownRecovery",
    "reloadSpeed",
    "manaEfficiency",
    "defense",
    "leechRecovery",
  ]),
  spirit: new Set<SupportEffectKind>([
    "trigger",
    "manaEfficiency",
    "defense",
    "ailmentBuildup",
    "duration",
  ]),
};

const RECOMMENDED_SCORE_THRESHOLD = 30;

type DamageElementTag = "physical" | "fire" | "cold" | "lightning" | "chaos";

const ALL_DAMAGE_TYPES: readonly DamageElementTag[] = [
  "physical",
  "fire",
  "cold",
  "lightning",
  "chaos",
];

const ELEMENTAL_DAMAGE_TYPES: readonly DamageElementTag[] = [
  "fire",
  "cold",
  "lightning",
];

const ELEMENTAL_AILMENT_MECHANICS: readonly MechanicTag[] = [
  "Freeze",
  "Chill",
  "Ignite",
  "Shock",
];

const FOCUS_TAG_TO_DAMAGE_TYPE: Readonly<Record<string, DamageElementTag>> = {
  physical: "physical",
  fire: "fire",
  cold: "cold",
  lightning: "lightning",
  chaos: "chaos",
};

const FOCUS_TAG_TO_MECHANICS: Readonly<Record<string, readonly MechanicTag[]>> =
  {
    freeze: ["Freeze", "Chill"],
    ignite: ["Ignite"],
    shock: ["Shock"],
    bleed: ["Bleed"],
    poison: ["Poison"],
    stun: ["Stun"],
    armourbreak: ["ArmourBreak"],
    rage: ["Rage"],
    charges: ["PowerCharge", "FrenzyCharge", "EnduranceCharge"],
  };

const SYNERGY_MECHANICS_BY_DAMAGE_TYPE: Readonly<
  Record<DamageElementTag, readonly MechanicTag[]>
> = {
  physical: ["Bleed", "Pin", "ArmourBreak", "Stun", "Maim"],
  fire: ["Ignite"],
  cold: ["Freeze", "Chill"],
  lightning: ["Shock"],
  chaos: ["Poison"],
};

interface SupportAffinitySignals {
  readonly damageTypes: ReadonlySet<DamageElementTag>;
  readonly isElementalUniversal: boolean;
  readonly mechanics: ReadonlySet<MechanicTag>;
  readonly explicitConsumes: ReadonlySet<MechanicTag>;
  readonly implicitTriggerMechanics: ReadonlySet<MechanicTag>;
  readonly blockedDamageTypes: ReadonlySet<DamageElementTag>;
  readonly blockedMechanics: ReadonlySet<MechanicTag>;
  readonly playstyleTokens: ReadonlySet<string>;
}

interface ScoringContext {
  readonly skill: SkillDefinition;
  readonly role: SkillRole;
  readonly missingMechanicsSet: ReadonlySet<MechanicTag>;
  readonly focusTags: readonly string[];
  readonly focusTagSetLower: ReadonlySet<string>;
  readonly focusDamageTypes: ReadonlySet<DamageElementTag>;
  readonly focusMechanics: ReadonlySet<MechanicTag>;
  readonly skillDamageTypes: ReadonlySet<DamageElementTag>;
  readonly skillHasElementalDamage: boolean;
  readonly buildHasElementalFocus: boolean;
  readonly skillMechanics: ReadonlySet<MechanicTag>;
  readonly activeBuildMechanics: ReadonlySet<MechanicTag>;
}

function addDamageTypeFromStatRestriction(
  statId: string,
  target: Set<DamageElementTag>,
): void {
  const lower = statId.toLowerCase();
  if (/elemental_damage/.test(lower)) {
    target.add("fire");
    target.add("cold");
    target.add("lightning");
    return;
  }
  if (/physical_damage/.test(lower)) target.add("physical");
  if (/chaos_damage/.test(lower)) target.add("chaos");
  if (/fire/.test(lower) && /damage/.test(lower)) target.add("fire");
  if (/cold/.test(lower) && /damage/.test(lower)) target.add("cold");
  if (/lightning/.test(lower) && /damage/.test(lower)) target.add("lightning");
}

function addBlockedMechanicsFromStat(
  statId: string,
  target: Set<MechanicTag>,
): void {
  const lower = statId.toLowerCase();
  if (/cannot_inflict_elemental_ailments|never_inflict_elemental_ailments/.test(lower)) {
    for (const mechanic of ELEMENTAL_AILMENT_MECHANICS) {
      target.add(mechanic);
    }
    return;
  }
  if (/(never|cannot)_freeze/.test(lower)) target.add("Freeze");
  if (/(never|cannot)_chill/.test(lower)) target.add("Chill");
  if (/(never|cannot)_ignite/.test(lower)) target.add("Ignite");
  if (/(never|cannot)_shock/.test(lower)) target.add("Shock");
  if (/(never|cannot)_(cause_)?bleed/.test(lower)) target.add("Bleed");
  if (/(never|cannot)_poison/.test(lower)) target.add("Poison");
  if (/(never|cannot)_stun|pin_instead_of_stun/.test(lower)) target.add("Stun");
  if (/(never|cannot)_break_armour/.test(lower)) target.add("ArmourBreak");
}

function analyzeSupportAffinitySignals(
  support: SupportDefinition,
): SupportAffinitySignals {
  const damageTypes = new Set<DamageElementTag>();
  const mechanics = new Set<MechanicTag>();
  const explicitConsumes = new Set<MechanicTag>(support.addsConsumes);
  const implicitTriggerMechanics = new Set<MechanicTag>();
  const blockedDamageTypes = new Set<DamageElementTag>();
  const blockedMechanics = new Set<MechanicTag>();
  const playstyleTokens = new Set<string>();

  const tagSetLower = new Set(support.tags.map((tag) => tag.toLowerCase()));
  for (const tag of tagSetLower) {
    playstyleTokens.add(tag);
  }

  for (const dmgType of ALL_DAMAGE_TYPES) {
    if (tagSetLower.has(dmgType)) {
      damageTypes.add(dmgType);
    }
  }

  for (const mechanic of support.addsProduces) {
    mechanics.add(mechanic);
  }
  for (const mechanic of support.addsConsumes) {
    mechanics.add(mechanic);
  }

  // Extract blocked damage types & blocked ailments from stats and drawbacks
  for (const statId of support.stats) {
    const lower = statId.toLowerCase();
    if (/deal_no_.*damage/.test(lower)) {
      addDamageTypeFromStatRestriction(lower, blockedDamageTypes);
    }
    addBlockedMechanicsFromStat(lower, blockedMechanics);
  }
  for (const { id, value } of support.constantStats) {
    if (value < 0 && /damage/.test(id.toLowerCase())) {
      addDamageTypeFromStatRestriction(id, blockedDamageTypes);
    }
  }
  for (const drawback of support.drawbacks) {
    if (drawback.statId) {
      if (
        drawback.kind === "cannotDealDamageType" ||
        drawback.kind === "lessDamage"
      ) {
        addDamageTypeFromStatRestriction(drawback.statId, blockedDamageTypes);
      }
      if (drawback.kind === "cannotInflictAilment") {
        addBlockedMechanicsFromStat(drawback.statId, blockedMechanics);
      }
    }
  }

  // Detect elemental universal scaling (e.g., Elemental Armament, Elemental Penetration, Elemental Focus)
  const hasAllThreeElements =
    damageTypes.has("cold") &&
    damageTypes.has("fire") &&
    damageTypes.has("lightning");
  const blocksAllElemental =
    blockedDamageTypes.has("cold") &&
    blockedDamageTypes.has("fire") &&
    blockedDamageTypes.has("lightning");

  let positiveElementalStat = false;
  for (const { id, value } of support.constantStats) {
    const lower = id.toLowerCase();
    if (
      value > 0 &&
      /(elemental_damage|penetrate_elemental_resistances|elemental_penetration|elemental_ailment)/.test(
        lower,
      )
    ) {
      positiveElementalStat = true;
    }
  }
  for (const statId of support.stats) {
    const lower = statId.toLowerCase();
    if (
      /ignore_enemy_elemental_resistance|elemental_damage/.test(lower) &&
      !/deal_no_|cannot_|never_/.test(lower)
    ) {
      positiveElementalStat = true;
    }
  }

  const desc = support.description;
  const nameLower = support.name.toLowerCase();
  const isElementalUniversal =
    !blocksAllElemental &&
    (hasAllThreeElements ||
      positiveElementalStat ||
      (/\belemental\b/.test(nameLower) &&
        /\belemental (damage|resistances?|ailments?)\b/i.test(desc)));

  // Extract positive mechanic signals from constantStats, stats, name, and description
  const positiveStatIds = [
    ...support.constantStats
      .filter((entry) => entry.value > 0)
      .map((entry) => entry.id.toLowerCase()),
    ...support.stats
      .map((entry) => entry.toLowerCase())
      .filter((entry) => !/^(never|cannot)_/.test(entry)),
  ].join(" ");

  if (/\bfreeze|frozen\b/.test(positiveStatIds) || /\bfreez(e|es|ing)|frozen\b/i.test(desc)) {
    if (!blockedMechanics.has("Freeze") || explicitConsumes.has("Freeze")) {
      mechanics.add("Freeze");
    }
  }
  if (/\bchill(ing|ed)?\b/.test(positiveStatIds) || /\bchill(s|ed|ing)?\b/i.test(desc)) {
    if (!blockedMechanics.has("Chill")) {
      mechanics.add("Chill");
    }
  }
  if (/\bignite(s|d)?\b/.test(positiveStatIds) || /\bignit(e|es|ed|ing)\b/i.test(desc)) {
    if (!blockedMechanics.has("Ignite") || explicitConsumes.has("Ignite")) {
      mechanics.add("Ignite");
    }
  }
  if (/\bshock(s|ed|ing)?\b/.test(positiveStatIds) || /\bshock(s|ed|ing)?\b/i.test(desc)) {
    if (!blockedMechanics.has("Shock") || explicitConsumes.has("Shock")) {
      mechanics.add("Shock");
    }
  }
  if (/\bbleed(s|ing)?\b/.test(positiveStatIds) || /\bbleed(s|ing)?\b/i.test(desc)) {
    if (!blockedMechanics.has("Bleed") || explicitConsumes.has("Bleed")) {
      mechanics.add("Bleed");
    }
  }
  if (/\bpoison(s|ed|ing)?\b/.test(positiveStatIds) || /\bpoison(s|ed|ing)?\b/i.test(desc)) {
    if (!blockedMechanics.has("Poison") || explicitConsumes.has("Poison")) {
      mechanics.add("Poison");
    }
  }
  if (/\bstun\b/.test(positiveStatIds) || /\bheavy stun|stun buildup\b/i.test(desc)) {
    if (!blockedMechanics.has("Stun") || explicitConsumes.has("Stun")) {
      mechanics.add("Stun");
    }
  }
  if (/armour_break/.test(positiveStatIds) || /\barmour break|break(s|ing)? (enemy )?armour|fully broken armour\b/i.test(desc)) {
    if (!blockedMechanics.has("ArmourBreak") || explicitConsumes.has("ArmourBreak")) {
      mechanics.add("ArmourBreak");
    }
  }
  if (/\brage\b/.test(positiveStatIds) || /\brage\b/i.test(desc)) {
    mechanics.add("Rage");
  }
  if (/power_charge/.test(positiveStatIds) || /\bpower charge/i.test(desc)) {
    mechanics.add("PowerCharge");
  }
  if (/frenzy_charge/.test(positiveStatIds) || /\bfrenzy charge/i.test(desc)) {
    mechanics.add("FrenzyCharge");
  }
  if (/endurance_charge/.test(positiveStatIds) || /\bendurance charge/i.test(desc)) {
    mechanics.add("EnduranceCharge");
  }
  if (/\bpin(ning|ned)?\b/.test(positiveStatIds) || /\bpin(s|ned|ning)?\b/i.test(desc)) {
    mechanics.add("Pin");
  }

  // Detect implicit trigger/conditional prerequisites where a support does nothing
  // unless the skill/build triggers that specific mechanic (e.g. Heavy Stun, Ignite, Armour Break).
  if (
    /\bwhen (they|it|you) heavy stun\b|\bon heavy stun\b/i.test(desc) ||
    /on_heavy_stun/.test(positiveStatIds)
  ) {
    implicitTriggerMechanics.add("Stun");
  }
  if (
    /\b(targets? it ignites|when (they|it|you) ignite|ignited enem(y|ies)|ignited targets?)\b/i.test(
      desc,
    ) ||
    /on_ignited_enemy|on_ignite/.test(positiveStatIds)
  ) {
    implicitTriggerMechanics.add("Ignite");
  }
  if (
    /\b(when (they|it|you) shock|shocking or electrocuting|shocked targets?|shocked enem(y|ies))\b/i.test(
      desc,
    ) ||
    /on_shock/.test(positiveStatIds)
  ) {
    implicitTriggerMechanics.add("Shock");
  }
  if (
    /\b(when (they|it|you) (inflicts? )?freeze|freezing a target|around frozen targets?|to frozen targets?|against frozen (targets?|enem(y|ies)))\b/i.test(
      desc,
    ) ||
    /on_freeze/.test(positiveStatIds)
  ) {
    implicitTriggerMechanics.add("Freeze");
  }
  if (
    /\bwhen (they|it|you) fully break an enemy's armour\b|\bfully broken armour\b/i.test(
      desc,
    )
  ) {
    implicitTriggerMechanics.add("ArmourBreak");
  }
  if (/\btargets? pinned by\b|\bpinned enem(y|ies)\b|\bpinned targets?\b/i.test(desc)) {
    implicitTriggerMechanics.add("Pin");
  }
  if (/\b(to|against) bleeding (targets?|enem(y|ies))\b|\bbleeding enem(y|ies)\b/i.test(desc)) {
    implicitTriggerMechanics.add("Bleed");
  }
  if (/\b(to|against) poisoned (targets?|enem(y|ies))\b|\bpoisoned targets?\b|\bpoisoned enem(y|ies)\b/i.test(desc)) {
    implicitTriggerMechanics.add("Poison");
  }

  // Enrich playstyle/defense tokens from effects and stats
  for (const effect of support.effects) {
    if (effect.kind === "crit") playstyleTokens.add("crit");
    if (effect.kind === "areaOfEffect") playstyleTokens.add("area");
    if (effect.kind === "additionalProjectiles" || effect.kind === "projectileModifier" || effect.kind === "fork" || effect.kind === "pierce") {
      playstyleTokens.add("projectile");
    }
    if (effect.kind === "manaEfficiency") playstyleTokens.add("mana");
  }
  if (/energy_shield/.test(positiveStatIds) || /\benergy shield\b/i.test(desc)) {
    playstyleTokens.add("energyshield");
  }
  if (/\blife\b/.test(positiveStatIds) || /\bleech.*life|recover.*life\b/i.test(desc)) {
    playstyleTokens.add("life");
  }
  if (/\bmana\b/.test(positiveStatIds) || /\bmana cost|recover.*mana|leech.*mana\b/i.test(desc)) {
    playstyleTokens.add("mana");
  }
  if (/\barmour\b/.test(positiveStatIds) && !/armour_break|armour_explosion/.test(positiveStatIds)) {
    playstyleTokens.add("armour");
  }
  if (/\bevasion\b/.test(positiveStatIds)) {
    playstyleTokens.add("evasion");
  }
  if (/\bblock\b/.test(positiveStatIds)) {
    playstyleTokens.add("block");
  }
  if (/damage_over_time/.test(positiveStatIds) || /\bdamage over time\b/i.test(desc)) {
    playstyleTokens.add("dot");
  }

  return {
    damageTypes,
    isElementalUniversal,
    mechanics,
    explicitConsumes,
    implicitTriggerMechanics,
    blockedDamageTypes,
    blockedMechanics,
    playstyleTokens,
  };
}

function buildScoringContext(
  skill: SkillDefinition,
  role: SkillRole,
  missingMechanicsSet: ReadonlySet<MechanicTag>,
  focusTags: readonly string[],
  resolvedSocketedSupports: readonly SupportDefinition[],
  buildProducedMechanics: readonly MechanicTag[] | undefined,
  buildContext: SupportExplorerBuildContext | undefined,
  supportsById: ReadonlyMap<string, SupportDefinition>,
  socketedActiveSkills: readonly SkillDefinition[] = [],
): ScoringContext {
  const focusTagSetLower = new Set(
    focusTags.map((tag) => tag.trim().toLowerCase()).filter(Boolean),
  );

  const focusDamageTypes = new Set<DamageElementTag>();
  const focusMechanics = new Set<MechanicTag>();
  for (const lower of focusTagSetLower) {
    const dmgType = FOCUS_TAG_TO_DAMAGE_TYPE[lower];
    if (dmgType) {
      focusDamageTypes.add(dmgType);
    }
    const mappedMechanics = FOCUS_TAG_TO_MECHANICS[lower];
    if (mappedMechanics) {
      for (const mechanic of mappedMechanics) {
        focusMechanics.add(mechanic);
      }
    }
  }

  const allSlotSkills = [skill, ...socketedActiveSkills];
  const skillTagSetLower = new Set(
    allSlotSkills.flatMap((slotSkill) =>
      slotSkill.tags.map((tag) => tag.toLowerCase()),
    ),
  );
  const skillDamageTypes = new Set<DamageElementTag>();
  for (const dmgType of ALL_DAMAGE_TYPES) {
    if (skillTagSetLower.has(dmgType)) {
      skillDamageTypes.add(dmgType);
    }
  }

  const skillHasElementalDamage = ELEMENTAL_DAMAGE_TYPES.some((dmgType) =>
    skillDamageTypes.has(dmgType),
  );
  const buildHasElementalFocus = ELEMENTAL_DAMAGE_TYPES.some((dmgType) =>
    focusDamageTypes.has(dmgType),
  );

  const skillMechanics = new Set<MechanicTag>(
    allSlotSkills.flatMap((slotSkill) => [
      ...slotSkill.produces,
      ...slotSkill.consumes,
    ]),
  );

  const activeBuildMechanics = new Set<MechanicTag>([
    ...allSlotSkills.flatMap((slotSkill) => slotSkill.produces),
    ...focusMechanics,
    ...(buildProducedMechanics ?? []),
  ]);
  for (const socketed of resolvedSocketedSupports) {
    for (const produced of socketed.addsProduces) {
      activeBuildMechanics.add(produced);
    }
  }
  if (buildContext) {
    for (const slot of buildContext.plan.skillSlots) {
      const activeVariant = getActiveSupportVariant(slot);
      if (!activeVariant) continue;
      for (const supportId of activeVariant.supportIds) {
        const resolved = supportsById.get(supportId);
        if (!resolved) continue;
        for (const produced of resolved.addsProduces) {
          activeBuildMechanics.add(produced);
        }
      }
    }
  }

  return {
    skill,
    role,
    missingMechanicsSet,
    focusTags,
    focusTagSetLower,
    focusDamageTypes,
    focusMechanics,
    skillDamageTypes,
    skillHasElementalDamage,
    buildHasElementalFocus,
    skillMechanics,
    activeBuildMechanics,
  };
}

function isPureForeignAilmentSupportForDamageType(
  support: SupportDefinition,
  signals: SupportAffinitySignals,
  dmgType: DamageElementTag,
  ctx: ScoringContext,
): boolean {
  // E.g. Bleed/Pin supports carry the "physical" tag, but in a Physical+Cold+Freeze build
  // without Bleed/Pin focus, they shouldn't claim a strong Physical damage-type match.
  const hasDamageScaling = support.effects.some(
    (effect) =>
      effect.kind === "moreDamage" ||
      effect.kind === "gemLevel" ||
      effect.kind === "increasedDamage" ||
      effect.kind === "damageOverTime" ||
      effect.kind === "enemyDamageTaken" ||
      effect.kind === "addedDamage" ||
      effect.kind === "penetration" ||
      effect.kind === "crit",
  );
  if (hasDamageScaling) {
    return false;
  }

  const associatedAilments = SYNERGY_MECHANICS_BY_DAMAGE_TYPE[dmgType];
  const supportAssociatedAilments = associatedAilments.filter((mechanic) =>
    signals.mechanics.has(mechanic),
  );
  if (supportAssociatedAilments.length === 0) {
    return false;
  }

  return supportAssociatedAilments.every(
    (mechanic) =>
      !ctx.focusMechanics.has(mechanic) &&
      !ctx.skillMechanics.has(mechanic) &&
      !ctx.missingMechanicsSet.has(mechanic),
  );
}

function hasRelevantLessDamageDrawback(
  support: SupportDefinition,
  signals: SupportAffinitySignals,
  ctx: ScoringContext,
): boolean {
  for (const drawback of support.drawbacks) {
    if (drawback.kind !== "lessDamage") continue;
    if (!drawback.statId) return true;

    const restricted = new Set<DamageElementTag>();
    addDamageTypeFromStatRestriction(drawback.statId, restricted);
    if (restricted.size === 0) {
      // Generic "less damage" drawback (applies to everything)
      return true;
    }

    // Only treat element-scoped "less damage" as a payoff penalty when it hits
    // a damage type the skill or build actually uses.
    for (const dmgType of restricted) {
      if (
        ctx.skillDamageTypes.has(dmgType) ||
        ctx.focusDamageTypes.has(dmgType)
      ) {
        return true;
      }
    }
  }
  return (
    signals.blockedDamageTypes.size > 0 &&
    [...signals.blockedDamageTypes].some((dmgType) =>
      ctx.skillDamageTypes.has(dmgType),
    )
  );
}

/**
 * Computes a compact, unambiguous stage/variant label for switching between
 * members of a `gemFamily` (e.g. `"I"`, `"II"`, `"III"`, `"Frantic Rapid Attacks"`,
 * or `"Rigwald's Ferocity · Lineage"`).
 */
export function getSupportVariantStageLabel(
  support: Pick<SupportDefinition, "name" | "tier" | "isLineage">,
  gemFamily?: string,
): string {
  const normalizedFamily = gemFamily?.trim().toLowerCase();
  const romanMatch = /^(.*)\s+(I|II|III|IV|V)$/.exec(support.name);
  if (romanMatch?.[1] && romanMatch[2]) {
    const baseName = romanMatch[1].trim().toLowerCase();
    const numeral = romanMatch[2];
    if (!normalizedFamily || baseName === normalizedFamily) {
      return support.isLineage ? `${numeral} · Lineage` : numeral;
    }
    return support.isLineage ? `${support.name} · Lineage` : support.name;
  }

  if (
    normalizedFamily &&
    support.name.trim().toLowerCase() === normalizedFamily
  ) {
    return support.isLineage ? "Lineage" : "I";
  }

  if (support.isLineage) {
    return `${support.name} · Lineage`;
  }

  return support.name;
}

function buildOtherSlotsUsageIndex(
  buildContext: SupportExplorerBuildContext | undefined,
  supportsById: ReadonlyMap<string, SupportDefinition>,
): {
  readonly bySupportId: ReadonlyMap<string, readonly SupportBuildUsageRef[]>;
  readonly byGemFamily: ReadonlyMap<string, readonly SupportBuildUsageRef[]>;
} {
  const bySupportId = new Map<string, SupportBuildUsageRef[]>();
  const byGemFamily = new Map<string, SupportBuildUsageRef[]>();

  if (!buildContext) {
    return { bySupportId, byGemFamily };
  }

  for (const slot of buildContext.plan.skillSlots) {
    if (slot.id === buildContext.currentSlotId) {
      continue;
    }

    const activeVariant = getActiveSupportVariant(slot);
    if (!activeVariant || activeVariant.supportIds.length === 0) {
      continue;
    }

    for (const supportId of activeVariant.supportIds) {
      const exactRef: SupportBuildUsageRef = {
        slotId: slot.id,
        role: slot.role,
        ...(slot.skillId ? { skillId: slot.skillId } : {}),
        supportId,
        matchKind: "exact",
      };
      const existingExact = bySupportId.get(supportId);
      if (existingExact) {
        existingExact.push(exactRef);
      } else {
        bySupportId.set(supportId, [exactRef]);
      }

      const resolved = supportsById.get(supportId);
      if (resolved && resolved.gemFamily.length > 0) {
        const familyRef: SupportBuildUsageRef = {
          slotId: slot.id,
          role: slot.role,
          ...(slot.skillId ? { skillId: slot.skillId } : {}),
          supportId,
          matchKind: "gemFamily",
        };
        const existingFamily = byGemFamily.get(resolved.gemFamily);
        if (existingFamily) {
          existingFamily.push(familyRef);
        } else {
          byGemFamily.set(resolved.gemFamily, [familyRef]);
        }
      }
    }
  }

  return { bySupportId, byGemFamily };
}

function resolveUsageRefsForSupport(
  support: Pick<SupportDefinition, "id" | "gemFamily">,
  usageIndex: ReturnType<typeof buildOtherSlotsUsageIndex>,
): readonly SupportBuildUsageRef[] {
  const result: SupportBuildUsageRef[] = [];
  const seenSlots = new Set<string>();

  for (const ref of usageIndex.bySupportId.get(support.id) ?? []) {
    const key = `${ref.slotId}:${ref.supportId}`;
    if (seenSlots.has(key)) continue;
    seenSlots.add(key);
    result.push(ref);
  }

  if (support.gemFamily.length > 0) {
    for (const ref of usageIndex.byGemFamily.get(support.gemFamily) ?? []) {
      const key = `${ref.slotId}:${ref.supportId}`;
      if (seenSlots.has(key)) continue;
      seenSlots.add(key);
      result.push(ref);
    }
  }

  return result;
}

const SEARCH_MATCH_KIND_RANK: Readonly<Record<SupportSearchMatchKind, number>> = {
  exactName: 0,
  namePrefix: 1,
  nameContains: 2,
  mechanic: 3,
  fullText: 4,
};

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

const TRAILING_ROMAN_STAGE_RE = /\s+(i|ii|iii|iv|v)$/;
const WORD_CHAR_RE = /[a-z0-9äöüß]/;

function extractTrailingRomanStage(normalizedText: string): string | undefined {
  const match = TRAILING_ROMAN_STAGE_RE.exec(normalizedText);
  return match?.[1];
}

function stripTrailingRomanStage(normalizedName: string): string | undefined {
  const stripped = normalizedName.replace(/\s+(?:i|ii|iii|iv|v)$/, "").trim();
  return stripped.length > 0 && stripped !== normalizedName
    ? stripped
    : undefined;
}

function matchesSubstringWithBoundary(
  candidate: string,
  query: string,
  requireEndWordBoundary: boolean,
): { readonly prefix: boolean; readonly contains: boolean } {
  if (!requireEndWordBoundary) {
    return {
      prefix: candidate.startsWith(query),
      contains: candidate.includes(query),
    };
  }

  let prefix = false;
  let contains = false;
  let searchFrom = 0;
  while (searchFrom <= candidate.length - query.length) {
    const idx = candidate.indexOf(query, searchFrom);
    if (idx < 0) break;
    const afterChar = candidate[idx + query.length];
    const hasEndBoundary = !afterChar || !WORD_CHAR_RE.test(afterChar);
    if (hasEndBoundary) {
      contains = true;
      if (idx === 0) {
        prefix = true;
      }
      break;
    }
    searchFrom = idx + 1;
  }

  return { prefix, contains };
}

function collectVariantNameCandidates(variant: SupportDefinition): {
  readonly fullNames: readonly string[];
  readonly allNames: readonly string[];
  readonly romanStages: ReadonlySet<string>;
} {
  const fullSet = new Set<string>();
  const allSet = new Set<string>();
  const romanStages = new Set<string>();

  const rawNames = [
    variant.name,
    variant.localizedName.en,
    variant.localizedName.de,
  ];
  for (const raw of rawNames) {
    if (!raw) continue;
    const normalized = normalizeSearchText(raw);
    if (!normalized) continue;
    fullSet.add(normalized);
    allSet.add(normalized);
    const stage = extractTrailingRomanStage(normalized);
    if (stage) {
      romanStages.add(stage);
    }
    const base = stripTrailingRomanStage(normalized);
    if (base) {
      allSet.add(base);
    }
  }

  return {
    fullNames: [...fullSet],
    allNames: [...allSet],
    romanStages,
  };
}

function matchesNameTokens(
  candidate: string,
  tokens: readonly string[],
  explicitRomanStage: string | undefined,
): boolean {
  if (tokens.length <= 1) {
    return false;
  }
  const words = candidate.split(/[^a-z0-9äöüß]+/).filter(Boolean);
  if (words.length === 0) {
    return false;
  }
  return tokens.every((token, index) => {
    const isRomanStageToken =
      explicitRomanStage !== undefined &&
      index === tokens.length - 1 &&
      token === explicitRomanStage;
    return token.length === 1 || isRomanStageToken
      ? words.includes(token)
      : words.some((word) => word.startsWith(token));
  });
}

function matchNameCandidates(
  candidates: readonly string[],
  normalizedQuery: string,
  tokens: readonly string[],
  explicitRomanStage: string | undefined,
): "exactName" | "namePrefix" | "nameContains" | undefined {
  const requireEndBoundary = explicitRomanStage !== undefined;

  for (const candidate of candidates) {
    if (candidate === normalizedQuery) {
      return "exactName";
    }
  }
  for (const candidate of candidates) {
    if (
      matchesSubstringWithBoundary(
        candidate,
        normalizedQuery,
        requireEndBoundary,
      ).prefix
    ) {
      return "namePrefix";
    }
  }
  for (const candidate of candidates) {
    if (
      matchesSubstringWithBoundary(
        candidate,
        normalizedQuery,
        requireEndBoundary,
      ).contains ||
      matchesNameTokens(candidate, tokens, explicitRomanStage)
    ) {
      return "nameContains";
    }
  }
  return undefined;
}

function collectVariantMechanicStrings(
  variant: SupportDefinition,
): readonly string[] {
  const values = new Set<string>();
  for (const mechanic of [...variant.addsProduces, ...variant.addsConsumes]) {
    values.add(normalizeSearchText(mechanic));
    const entry = MECHANIC_TAXONOMY[mechanic];
    if (entry) {
      const enLabel = normalizeSearchText(entry.label.en);
      if (enLabel) values.add(enLabel);
      if (entry.label.de) {
        const deLabel = normalizeSearchText(entry.label.de);
        if (deLabel) values.add(deLabel);
      }
    }
  }
  return [...values];
}

function collectVariantFullTextParts(
  variant: SupportDefinition,
  locale: SupportedLocale,
  mechanicStrings: readonly string[],
  normalizedFamily: string,
): string[] {
  const parts: string[] = [normalizeSearchText(variant.name)];
  if (normalizedFamily) {
    parts.push(normalizedFamily);
  }
  const enName = normalizeSearchText(variant.localizedName.en);
  if (enName) {
    parts.push(enName);
  }
  const localizedName = resolveLocalizedText(variant.localizedName, locale);
  if (localizedName) {
    parts.push(normalizeSearchText(localizedName));
  }
  if (variant.localizedName.de) {
    parts.push(normalizeSearchText(variant.localizedName.de));
  }
  parts.push(normalizeSearchText(variant.description));
  parts.push(normalizeSearchText(variant.tagString));
  for (const tag of variant.tags) {
    parts.push(normalizeSearchText(tag));
  }
  for (const effect of variant.effects) {
    parts.push(normalizeSearchText(effect.label));
  }
  for (const drawback of variant.drawbacks) {
    parts.push(normalizeSearchText(drawback.label));
  }
  for (const mechanicText of mechanicStrings) {
    parts.push(mechanicText);
  }
  if (variant.feelSummary) {
    parts.push(normalizeSearchText(variant.feelSummary.en));
    if (variant.feelSummary.de) {
      parts.push(normalizeSearchText(variant.feelSummary.de));
    }
  }
  if (variant.curatedNotes) {
    parts.push(normalizeSearchText(variant.curatedNotes.en));
    if (variant.curatedNotes.de) {
      parts.push(normalizeSearchText(variant.curatedNotes.de));
    }
  }
  return parts;
}

interface VariantSearchEvaluation {
  readonly kind: SupportSearchMatchKind;
  readonly rank: number;
  readonly fullNameRank: number;
  readonly isFamilyFallback: boolean;
}

function evaluateVariantSearchMatch(
  variant: SupportDefinition,
  normalizedQuery: string,
  tokens: readonly string[],
  locale: SupportedLocale,
  normalizedFamily: string,
  familyNameKind: "exactName" | "namePrefix" | "nameContains" | undefined,
  explicitRomanStage: string | undefined,
): VariantSearchEvaluation | undefined {
  const { fullNames, allNames, romanStages } =
    collectVariantNameCandidates(variant);

  // If the query explicitly targets a Roman stage (e.g. "Rage I" / "Rausch III")
  // and this variant carries a different Roman stage (e.g. "Rage III" vs "i"),
  // never derive a match from prefix/full-text collision.
  const hasConflictingRomanStage =
    explicitRomanStage !== undefined &&
    romanStages.size > 0 &&
    !romanStages.has(explicitRomanStage);

  const fullNameKind = matchNameCandidates(
    fullNames,
    normalizedQuery,
    tokens,
    explicitRomanStage,
  );
  const anyNameKind = matchNameCandidates(
    allNames,
    normalizedQuery,
    tokens,
    explicitRomanStage,
  );

  if (anyNameKind) {
    return {
      kind: anyNameKind,
      rank: SEARCH_MATCH_KIND_RANK[anyNameKind],
      fullNameRank: fullNameKind
        ? SEARCH_MATCH_KIND_RANK[fullNameKind]
        : Number.POSITIVE_INFINITY,
      isFamilyFallback: false,
    };
  }

  const mechanicStrings = collectVariantMechanicStrings(variant);
  if (!hasConflictingRomanStage) {
    const mechanicJoined = mechanicStrings.join(" ");
    const matchesMechanic =
      mechanicStrings.some((candidate) => candidate.includes(normalizedQuery)) ||
      (tokens.length > 1 &&
        mechanicJoined.length > 0 &&
        tokens.every((token) => mechanicJoined.includes(token)));
    if (matchesMechanic) {
      return {
        kind: "mechanic",
        rank: SEARCH_MATCH_KIND_RANK.mechanic,
        fullNameRank: Number.POSITIVE_INFINITY,
        isFamilyFallback: false,
      };
    }
  }

  if (familyNameKind && !hasConflictingRomanStage && explicitRomanStage === undefined) {
    return {
      kind: familyNameKind,
      rank: SEARCH_MATCH_KIND_RANK[familyNameKind],
      fullNameRank: Number.POSITIVE_INFINITY,
      isFamilyFallback: true,
    };
  }

  if (hasConflictingRomanStage) {
    return undefined;
  }

  const fullTextParts = collectVariantFullTextParts(
    variant,
    locale,
    mechanicStrings,
    normalizedFamily,
  );
  const variantHaystack = fullTextParts.join(" ");
  const haystackWords = new Set(
    variantHaystack.split(/[^a-z0-9äöüß]+/).filter(Boolean),
  );
  const matchesAllTokens = tokens.every((token, index) => {
    const isRomanStageToken =
      explicitRomanStage !== undefined &&
      index === tokens.length - 1 &&
      token === explicitRomanStage;
    if (token.length === 1 || isRomanStageToken) {
      return haystackWords.has(token);
    }
    return variantHaystack.includes(token);
  });

  if (matchesAllTokens) {
    return {
      kind: "fullText",
      rank: SEARCH_MATCH_KIND_RANK.fullText,
      fullNameRank: Number.POSITIVE_INFINITY,
      isFamilyFallback: false,
    };
  }

  return undefined;
}

function summarizeSearchMatchForVariants(
  matchingVariants: readonly {
    readonly supportId: string;
    readonly searchEvaluation?: VariantSearchEvaluation;
  }[],
  totalVariantsInFamily: number,
  socketedSupportId?: string,
): SupportSearchMatch | undefined {
  const entries = matchingVariants.filter(
    (
      item,
    ): item is {
      readonly supportId: string;
      readonly searchEvaluation: VariantSearchEvaluation;
    } => item.searchEvaluation !== undefined,
  );
  if (entries.length === 0) {
    return undefined;
  }

  let bestKindRank = Number.POSITIVE_INFINITY;
  let bestKind: SupportSearchMatchKind = "fullText";
  for (const entry of entries) {
    if (entry.searchEvaluation.rank < bestKindRank) {
      bestKindRank = entry.searchEvaluation.rank;
      bestKind = entry.searchEvaluation.kind;
    }
  }

  // Prefer direct variant matches over gemFamily-name fallbacks when picking a
  // preview stage (e.g. searching "Rage" prefers Rage I/II/III over Bloodthirst).
  const directEntries = entries.filter(
    (entry) => !entry.searchEvaluation.isFamilyFallback,
  );
  const candidateEntries = directEntries.length > 0 ? directEntries : entries;

  let bestVariantRank = Number.POSITIVE_INFINITY;
  let bestFullNameRank = Number.POSITIVE_INFINITY;
  for (const entry of candidateEntries) {
    const { rank, fullNameRank } = entry.searchEvaluation;
    if (
      rank < bestVariantRank ||
      (rank === bestVariantRank && fullNameRank < bestFullNameRank)
    ) {
      bestVariantRank = rank;
      bestFullNameRank = fullNameRank;
    }
  }

  const bestVariants = candidateEntries.filter(
    (entry) =>
      entry.searchEvaluation.rank === bestVariantRank &&
      entry.searchEvaluation.fullNameRank === bestFullNameRank,
  );

  let matchedSupportId: string | undefined;
  if (bestVariants.length > 0 && bestVariants.length < totalVariantsInFamily) {
    const socketedTie = socketedSupportId
      ? bestVariants.find((entry) => entry.supportId === socketedSupportId)
      : undefined;
    matchedSupportId = socketedTie?.supportId ?? bestVariants[0]!.supportId;
  }

  return {
    kind: bestKind,
    ...(matchedSupportId ? { matchedSupportId } : {}),
  };
}

function matchesTargetFilter(
  supportTargets: SupportTargetAttribution,
  targetFilter: SupportExplorerTargetFilter,
): boolean {
  if (targetFilter === "main") {
    return supportTargets.supportsMainSkill;
  }
  if (targetFilter === "socketed") {
    return supportTargets.supportedSocketedSkillIds.length > 0;
  }
  return true;
}

function createEmptyDesiredEffectCounts(): Record<SupportDesiredEffect, number> {
  return {
    speed: 0,
    rageGeneration: 0,
    closeRangeDamage: 0,
  };
}

function scoreSupportForContext(
  support: SupportDefinition,
  ctx: ScoringContext,
): {
  readonly score: number;
  readonly fillsMissingMechanics: readonly MechanicTag[];
  readonly matchedFocusTags: readonly string[];
} {
  let score = 0;
  const signals = analyzeSupportAffinitySignals(support);

  // 1. Role intent & effect alignment
  const intentWeights = ROLE_INTENT_WEIGHTS[ctx.role];
  let bestIntentWeight = 0;
  let secondaryIntentBonus = 0;
  for (const intent of support.intents) {
    const weight = intentWeights[intent];
    if (weight > bestIntentWeight) {
      secondaryIntentBonus += Math.floor(bestIntentWeight * 0.25);
      bestIntentWeight = weight;
    } else {
      secondaryIntentBonus += Math.floor(weight * 0.25);
    }
  }
  score += bestIntentWeight + Math.min(secondaryIntentBonus, 10);

  const bonusKinds = ROLE_BONUS_EFFECT_KINDS[ctx.role];
  let matchedBonusKinds = 0;
  for (const effect of support.effects) {
    if (bonusKinds.has(effect.kind)) {
      matchedBonusKinds += 1;
    }
  }
  score += Math.min(matchedBonusKinds, 2) * 6;

  // 2. Open macro combo gaps
  if (ctx.role === "setup" && support.addsProduces.length > 0) {
    score += 10;
  }

  const fillsMissingMechanics = support.addsProduces.filter((mechanic) =>
    ctx.missingMechanicsSet.has(mechanic),
  );
  if (fillsMissingMechanics.length > 0) {
    score += 50 + (fillsMissingMechanics.length - 1) * 15;
  }

  // 3. Damage-type & ailment conflicts (penalize before counting positive focus matches)
  let hasDamageTypeConflict = false;
  for (const blocked of signals.blockedDamageTypes) {
    if (ctx.skillDamageTypes.has(blocked)) {
      hasDamageTypeConflict = true;
      break;
    }
  }
  if (hasDamageTypeConflict) {
    score -= 28;
  } else {
    // Also penalize if a support blocks a damage type explicitly chosen in focusTags
    for (const blocked of signals.blockedDamageTypes) {
      if (ctx.focusDamageTypes.has(blocked)) {
        score -= 16;
        break;
      }
    }
  }

  // Check if support blocks an ailment actively produced by this skill or focused by the build
  let blocksFocusedOrSkillAilment = false;
  for (const blocked of signals.blockedMechanics) {
    const isConsumedPayoff =
      signals.explicitConsumes.has(blocked) && ctx.role === "payoff";
    if (isConsumedPayoff) {
      continue;
    }
    if (ctx.focusMechanics.has(blocked) || ctx.skill.produces.includes(blocked)) {
      blocksFocusedOrSkillAilment = true;
      break;
    }
  }
  if (blocksFocusedOrSkillAilment) {
    score -= ctx.role === "setup" ? 24 : 16;
  }

  // 4. Unmet foreign payoff/trigger prerequisites
  let unmetExplicitConsumes = 0;
  for (const consumed of signals.explicitConsumes) {
    if (!ctx.activeBuildMechanics.has(consumed)) {
      unmetExplicitConsumes += 1;
    }
  }
  if (unmetExplicitConsumes > 0) {
    score -= 26 + (unmetExplicitConsumes - 1) * 10;
  }

  let unmetImplicitTriggers = 0;
  for (const triggered of signals.implicitTriggerMechanics) {
    if (
      !signals.explicitConsumes.has(triggered) &&
      !ctx.activeBuildMechanics.has(triggered)
    ) {
      unmetImplicitTriggers += 1;
    }
  }
  if (unmetImplicitTriggers > 0) {
    score -= 18 + (unmetImplicitTriggers - 1) * 8;
  }

  // Off-element penalty: support is strictly scoped to a single foreign element
  // (e.g., Fire/Lightning/Chaos) that neither the skill nor the build focuses on.
  if (
    !signals.isElementalUniversal &&
    signals.damageTypes.size > 0 &&
    ctx.skillDamageTypes.size > 0
  ) {
    const hasOverlapWithSkillOrBuild = [...signals.damageTypes].some(
      (dmgType) =>
        ctx.skillDamageTypes.has(dmgType) || ctx.focusDamageTypes.has(dmgType),
    );
    if (!hasOverlapWithSkillOrBuild) {
      score -= 12;
    }
  }

  // 5. Build Focus-Tag matching (transparent & reflected in UI badges)
  const matchedFocusTags: string[] = [];
  let focusBonus = 0;
  let matchedSynergyFocusCount = 0;
  let matchedDamageFocusCount = 0;
  let matchedPlaystyleFocusCount = 0;

  if (!hasDamageTypeConflict) {
    for (const rawTag of ctx.focusTags) {
      const lower = rawTag.trim().toLowerCase();
      if (!lower) continue;

      // 5a. Ailment & synergy focus tags (e.g. Freeze, Ignite, Shock, Rage, ArmourBreak, Stun)
      const mappedMechanics = FOCUS_TAG_TO_MECHANICS[lower];
      if (mappedMechanics) {
        const primaryMechanic = mappedMechanics[0];
        const blocksPrimaryWithoutPayoffRole =
          primaryMechanic !== undefined &&
          signals.blockedMechanics.has(primaryMechanic) &&
          !(signals.explicitConsumes.has(primaryMechanic) && ctx.role === "payoff");
        const matchedMechanic =
          !blocksPrimaryWithoutPayoffRole &&
          mappedMechanics.some(
            (mechanic) =>
              signals.mechanics.has(mechanic) &&
              (!signals.blockedMechanics.has(mechanic) ||
                (signals.explicitConsumes.has(mechanic) &&
                  ctx.role === "payoff")),
          );
        if (matchedMechanic) {
          matchedFocusTags.push(rawTag);
          matchedSynergyFocusCount += 1;
          focusBonus += matchedSynergyFocusCount === 1 ? 18 : 8;
        }
        continue;
      }

      // 5b. Damage type focus tags (Cold, Fire, Lightning, Physical, Chaos)
      const mappedDamageType = FOCUS_TAG_TO_DAMAGE_TYPE[lower];
      if (mappedDamageType) {
        if (signals.blockedDamageTypes.has(mappedDamageType)) {
          continue;
        }
        const isElementalMatch =
          signals.isElementalUniversal &&
          ELEMENTAL_DAMAGE_TYPES.includes(mappedDamageType);
        const isDirectMatch =
          signals.damageTypes.has(mappedDamageType) &&
          !isPureForeignAilmentSupportForDamageType(
            support,
            signals,
            mappedDamageType,
            ctx,
          );
        if (isElementalMatch || isDirectMatch) {
          matchedFocusTags.push(rawTag);
          matchedDamageFocusCount += 1;
          // Prioritize element/damage matches that also align with the active skill's damage type
          const matchesSkillElement =
            ctx.skillDamageTypes.has(mappedDamageType) ||
            (isElementalMatch && ctx.skillHasElementalDamage);
          const weight = matchesSkillElement ? 14 : 9;
          focusBonus += matchedDamageFocusCount === 1 ? weight : 5;
        }
        continue;
      }

      // 5c. Playstyle / archetype / defense focus tags
      if (signals.playstyleTokens.has(lower)) {
        matchedFocusTags.push(rawTag);
        matchedPlaystyleFocusCount += 1;
        if (matchedPlaystyleFocusCount <= 2) {
          focusBonus += 5;
        }
      }
    }
  }
  score += Math.min(focusBonus, 34);

  // 6. Active Skill affinity (works even when the user has not selected focus tags yet)
  let skillAffinityBonus = 0;
  if (!hasDamageTypeConflict) {
    const matchesSkillElementDirect = [...ctx.skillDamageTypes].some(
      (dmgType) =>
        signals.damageTypes.has(dmgType) &&
        !isPureForeignAilmentSupportForDamageType(support, signals, dmgType, ctx),
    );
    const matchesSkillElementUniversal =
      ctx.skillHasElementalDamage && signals.isElementalUniversal;
    if (matchesSkillElementDirect || matchesSkillElementUniversal) {
      skillAffinityBonus += 10;
    }

    const matchesSkillMechanic =
      !blocksFocusedOrSkillAilment &&
      [...ctx.skillMechanics].some(
        (mechanic) =>
          signals.mechanics.has(mechanic) &&
          (!signals.blockedMechanics.has(mechanic) ||
            (signals.explicitConsumes.has(mechanic) && ctx.role === "payoff")),
      );
    if (matchesSkillMechanic) {
      skillAffinityBonus += ctx.role === "setup" ? 12 : 10;
    }
  }
  score += Math.min(skillAffinityBonus, 20);

  // 7. Role-specific trade-off sensitivity
  if (
    ctx.role === "payoff" &&
    hasRelevantLessDamageDrawback(support, signals, ctx)
  ) {
    score -= 18;
  }
  if (
    ctx.role === "clear" &&
    support.drawbacks.some((drawback) => drawback.kind === "lessArea")
  ) {
    score -= 18;
  }

  // Low-friction zero-mana tie-in (subtle)
  if (support.manaMultiplier === 0) {
    score += 3;
  }

  return {
    score,
    fillsMissingMechanics,
    matchedFocusTags,
  };
}

function compareExploredGroups(
  a: ExploredSupportGroup,
  b: ExploredSupportGroup,
): number {
  if (a.searchMatch && b.searchMatch) {
    const rankDiff =
      SEARCH_MATCH_KIND_RANK[a.searchMatch.kind] -
      SEARCH_MATCH_KIND_RANK[b.searchMatch.kind];
    if (rankDiff !== 0) {
      return rankDiff;
    }
  }

  if (a.recommendationScore !== b.recommendationScore) {
    return b.recommendationScore - a.recommendationScore;
  }

  if (a.matchedFocusTags.length !== b.matchedFocusTags.length) {
    return b.matchedFocusTags.length - a.matchedFocusTags.length;
  }

  // Curated feel notes act purely as a gentle tie-breaker when scores are identical
  const aCurated = a.variants.some((variant) => variant.support.isCurated);
  const bCurated = b.variants.some((variant) => variant.support.isCurated);
  if (aCurated !== bCurated) {
    return aCurated ? -1 : 1;
  }

  return a.gemFamily.localeCompare(b.gemFamily, "en");
}

/**
 * Context-aware support discovery for a single skill slot in the Micro Workbench:
 * - Strictly uses `packages/domain` RPN compatibility (`getCompatibleSupports`)
 * - Separates Lineage (`include` / `exclude` / `only`) and `includeUntiered`
 * - Groups variants by `gemFamily` (I / II / III) with stage labels
 * - Categorizes & ranks supports by macro role + open build combo gaps
 * - Flags supports already socketed in other slots of the active build
 */
export function exploreCompatibleSupports(
  skill: SkillDefinition,
  role: SkillRole,
  allSupports: readonly SupportDefinition[],
  options: SupportExplorerQueryOptions = {},
): SupportExplorerResult {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const lineageMode: LineageFilterMode = options.lineage ?? "exclude";
  const missingMechanicsSet = new Set<MechanicTag>(
    options.missingMechanics ?? [],
  );

  const supportsById = new Map<string, SupportDefinition>(
    allSupports.map((support) => [support.id, support]),
  );

  const socketedIds = options.socketedSupportIds ?? [];
  const socketedIdSet = new Set(socketedIds);
  const resolvedSocketedSupports: SupportDefinition[] = [];
  for (const id of socketedIds) {
    const resolved = supportsById.get(id);
    if (resolved) {
      resolvedSocketedSupports.push(resolved);
    }
  }

  const socketedActiveSkills = options.socketedActiveSkills ?? [];
  const targetFilter: SupportExplorerTargetFilter =
    options.targetFilter ?? "all";

  // First evaluate all base-compatible supports for this skill (and any active skills
  // socketed inside this Meta skill), ignoring Lineage/tier filters so we can report
  // accurate available tiers, Lineage counts, and untiered counts.
  const baseCompatibleById = new Map<string, SupportDefinition>();
  for (const support of getCompatibleSupports(skill, allSupports, {
    lineage: "include",
    respectSocketedSupports: false,
  })) {
    baseCompatibleById.set(support.id, support);
  }
  for (const socketedSkill of socketedActiveSkills) {
    const effectiveTypes = getEffectiveMetaSocketedSkillTypes(
      skill,
      socketedSkill,
    );
    for (const support of getCompatibleSupports(
      { skillTypes: effectiveTypes },
      allSupports,
      {
        lineage: "include",
        respectSocketedSupports: false,
      },
    )) {
      if (!baseCompatibleById.has(support.id)) {
        baseCompatibleById.set(support.id, support);
      }
    }
  }
  const allBaseCompatible = [...baseCompatibleById.values()];

  let compatibleLineageCount = 0;
  let compatibleUntieredCount = 0;
  const tierSet = new Set<number>();
  const availableDesiredEffectSet = new Set<SupportDesiredEffect>();
  for (const support of allBaseCompatible) {
    if (support.isLineage) {
      compatibleLineageCount += 1;
    } else if (support.tier === 0) {
      compatibleUntieredCount += 1;
    } else if (support.tier > 0) {
      tierSet.add(support.tier);
    }
    for (const effect of getSupportDesiredEffects(support)) {
      availableDesiredEffectSet.add(effect);
    }
  }
  const availableTiers = [...tierSet].sort((a, b) => a - b);
  const availableDesiredEffects = SUPPORT_DESIRED_EFFECTS.filter((effect) =>
    availableDesiredEffectSet.has(effect),
  );

  // Now apply the active Lineage & Tier filters strictly via S2.1
  const filterOptions: SupportFilterOptions = {
    lineage: lineageMode,
    ...(options.minTier !== undefined ? { minTier: options.minTier } : {}),
    ...(options.maxTier !== undefined ? { maxTier: options.maxTier } : {}),
    ...(options.tiers !== undefined ? { tiers: options.tiers } : {}),
    ...(options.includeUntiered !== undefined
      ? { includeUntiered: options.includeUntiered }
      : {}),
  };

  const filteredCompatible = allBaseCompatible.filter((support) =>
    matchesSupportFilter(support, filterOptions),
  );

  const rawFamilyGroups = groupSupportsByFamily(
    filteredCompatible,
    resolvedSocketedSupports,
  );

  const usageIndex = buildOtherSlotsUsageIndex(
    options.buildContext,
    supportsById,
  );

  const activeFocusTags =
    options.focusTags ?? options.buildContext?.plan.focusTags ?? [];
  const scoringContext = buildScoringContext(
    skill,
    role,
    missingMechanicsSet,
    activeFocusTags,
    resolvedSocketedSupports,
    options.buildProducedMechanics,
    options.buildContext,
    supportsById,
    socketedActiveSkills,
  );

  const normalizedSearchQuery =
    options.searchQuery !== undefined
      ? normalizeSearchText(options.searchQuery)
      : "";
  const hasActiveSearch = normalizedSearchQuery.length > 0;
  const searchTokens = hasActiveSearch
    ? normalizedSearchQuery.split(" ").filter((token) => token.length > 0)
    : [];
  const explicitSearchRomanStage = hasActiveSearch
    ? extractTrailingRomanStage(normalizedSearchQuery)
    : undefined;

  const activeDesiredEffects = SUPPORT_DESIRED_EFFECTS.filter((effect) =>
    options.desiredEffects?.includes(effect),
  );
  const activeDesiredEffectSet = new Set<SupportDesiredEffect>(
    activeDesiredEffects,
  );
  const hasActiveDesiredEffects = activeDesiredEffectSet.size > 0;

  const desiredEffectCounts = createEmptyDesiredEffectCounts();
  const desiredEffectCountsByCategory: Record<
    SupportExplorerCategory,
    Record<SupportDesiredEffect, number>
  > = {
    recommended: createEmptyDesiredEffectCounts(),
    damage: createEmptyDesiredEffectCounts(),
    clearAoe: createEmptyDesiredEffectCounts(),
    controlSynergy: createEmptyDesiredEffectCounts(),
    utilityDefense: createEmptyDesiredEffectCounts(),
  };

  let targetAllCount = 0;
  let targetMainCount = 0;
  let targetSocketedCount = 0;
  let targetSharedCount = 0;

  const exploredGroups: ExploredSupportGroup[] = [];
  const categoryGroupBuckets: Record<
    SupportExplorerCategory,
    ExploredSupportGroup[]
  > = {
    recommended: [],
    damage: [],
    clearAoe: [],
    controlSynergy: [],
    utilityDefense: [],
  };

  for (const group of rawFamilyGroups) {
    const normalizedFamily = normalizeSearchText(group.gemFamily);
    const familyNameKind =
      hasActiveSearch && normalizedFamily
        ? matchNameCandidates(
            [normalizedFamily],
            normalizedSearchQuery,
            searchTokens,
            explicitSearchRomanStage,
          )
        : undefined;

    // Socketed supports excluding any member of this same gemFamily so switching
    // I <-> II <-> III within the family checks compatibility cleanly.
    const otherSocketedOutsideFamily = resolvedSocketedSupports.filter(
      (socketed) =>
        group.gemFamily.length === 0 || socketed.gemFamily !== group.gemFamily,
    );

    const groupUsedInOtherSlots: SupportBuildUsageRef[] = [];
    const seenGroupUsageKeys = new Set<string>();
    const groupMissingMechanics = new Set<MechanicTag>();
    const groupMatchedFocusTagSet = new Set<string>();
    const groupIntentSet = new Set<SupportIntent>();

    let bestVariantScore = Number.NEGATIVE_INFINITY;

    interface EvaluatedVariant {
      readonly explored: ExploredSupportVariant;
      readonly supportId: string;
      readonly categories: readonly SupportExplorerCategory[];
      readonly searchEvaluation?: VariantSearchEvaluation;
      readonly matchesSearch: boolean;
      readonly matchesTarget: boolean;
      readonly matchesDesiredEffects: boolean;
    }

    const rawEvaluated: {
      readonly explored: ExploredSupportVariant;
      readonly supportId: string;
      readonly score: number;
      readonly fillsMissingMechanics: readonly MechanicTag[];
      readonly searchEvaluation?: VariantSearchEvaluation;
      readonly matchesSearch: boolean;
      readonly matchesTarget: boolean;
      readonly matchesDesiredEffects: boolean;
    }[] = group.supports.map((support) => {
      const isSocketed = socketedIdSet.has(support.id);
      const {
        attribution: supportTargets,
        compatibility: compatibilityWithOtherSocketed,
      } = evaluateSupportTargets(
        skill,
        support,
        socketedActiveSkills,
        otherSocketedOutsideFamily,
      );
      const usedInOtherSlots = resolveUsageRefsForSupport(support, usageIndex);

      for (const ref of usedInOtherSlots) {
        const key = `${ref.slotId}:${ref.supportId}`;
        if (!seenGroupUsageKeys.has(key)) {
          seenGroupUsageKeys.add(key);
          groupUsedInOtherSlots.push(ref);
        }
      }

      for (const intent of support.intents) {
        groupIntentSet.add(intent);
      }

      const { score, fillsMissingMechanics, matchedFocusTags } =
        scoreSupportForContext(support, scoringContext);
      if (score > bestVariantScore) {
        bestVariantScore = score;
      }
      for (const mechanic of fillsMissingMechanics) {
        groupMissingMechanics.add(mechanic);
      }
      for (const tag of matchedFocusTags) {
        groupMatchedFocusTagSet.add(tag);
      }

      const variantDesiredEffects = getSupportDesiredEffects(support);
      const searchEvaluation = hasActiveSearch
        ? evaluateVariantSearchMatch(
            support,
            normalizedSearchQuery,
            searchTokens,
            locale,
            normalizedFamily,
            familyNameKind,
            explicitSearchRomanStage,
          )
        : undefined;
      const matchesSearch = !hasActiveSearch || searchEvaluation !== undefined;
      const matchesTarget = matchesTargetFilter(supportTargets, targetFilter);
      const matchesDesiredEffects =
        !hasActiveDesiredEffects ||
        variantDesiredEffects.some((effect) =>
          activeDesiredEffectSet.has(effect),
        );

      return {
        explored: {
          support,
          stageLabel: getSupportVariantStageLabel(support, group.gemFamily),
          isSocketed,
          compatibilityWithOtherSocketed,
          usedInOtherSlots,
          matchedFocusTags,
          desiredEffects: variantDesiredEffects,
          supportTargets,
        },
        supportId: support.id,
        score,
        fillsMissingMechanics,
        ...(searchEvaluation ? { searchEvaluation } : {}),
        matchesSearch,
        matchesTarget,
        matchesDesiredEffects,
      };
    });

    if (rawEvaluated.length === 0) {
      continue;
    }

    const evaluatedVariants: EvaluatedVariant[] = rawEvaluated.map((item) => {
      const variantCategories: SupportExplorerCategory[] = [];
      if (
        item.score >= RECOMMENDED_SCORE_THRESHOLD ||
        item.fillsMissingMechanics.length > 0
      ) {
        variantCategories.push("recommended");
      }
      if (item.explored.support.intents.length === 0) {
        if (groupIntentSet.size === 0) {
          variantCategories.push("utilityDefense");
        }
      } else {
        for (const intent of [
          "damage",
          "clearAoe",
          "controlSynergy",
          "utilityDefense",
        ] as const) {
          if (item.explored.support.intents.includes(intent)) {
            variantCategories.push(intent);
          }
        }
      }

      return {
        explored: item.explored,
        supportId: item.supportId,
        categories: variantCategories,
        ...(item.searchEvaluation
          ? { searchEvaluation: item.searchEvaluation }
          : {}),
        matchesSearch: item.matchesSearch,
        matchesTarget: item.matchesTarget,
        matchesDesiredEffects: item.matchesDesiredEffects,
      };
    });

    // 1. Update desiredEffectCounts & desiredEffectCountsByCategory (deduplicated per family,
    //    respecting lineage/tier/targetFilter/searchQuery, independent of active desiredEffects).
    const variantsMatchingNonEffectConstraints = evaluatedVariants.filter(
      (variant) => variant.matchesTarget && variant.matchesSearch,
    );
    if (variantsMatchingNonEffectConstraints.length > 0) {
      for (const effect of SUPPORT_DESIRED_EFFECTS) {
        if (
          variantsMatchingNonEffectConstraints.some((variant) =>
            variant.explored.desiredEffects.includes(effect),
          )
        ) {
          desiredEffectCounts[effect] += 1;
        }
        for (const category of SUPPORT_EXPLORER_CATEGORIES) {
          if (
            variantsMatchingNonEffectConstraints.some(
              (variant) =>
                variant.categories.includes(category) &&
                variant.explored.desiredEffects.includes(effect),
            )
          ) {
            desiredEffectCountsByCategory[category][effect] += 1;
          }
        }
      }
    }

    // 2. Update Meta targetCounts before `targetFilter` (after lineage/tier/search/desiredEffects).
    const variantsMatchingBeforeTarget = evaluatedVariants.filter(
      (variant) => variant.matchesSearch && variant.matchesDesiredEffects,
    );
    if (variantsMatchingBeforeTarget.length > 0) {
      targetAllCount += 1;
      const supportsMain = variantsMatchingBeforeTarget.some(
        (variant) => variant.explored.supportTargets.supportsMainSkill,
      );
      const supportsSocketed = variantsMatchingBeforeTarget.some(
        (variant) =>
          variant.explored.supportTargets.supportedSocketedSkillIds.length > 0,
      );
      if (supportsMain) {
        targetMainCount += 1;
      }
      if (supportsSocketed) {
        targetSocketedCount += 1;
      }
      if (supportsMain && supportsSocketed) {
        targetSharedCount += 1;
      }
    }

    // 3. Variants matching ALL active non-category filters on the same variant.
    const matchingVariants = evaluatedVariants.filter(
      (variant) =>
        variant.matchesTarget &&
        variant.matchesSearch &&
        variant.matchesDesiredEffects,
    );
    if (matchingVariants.length === 0) {
      continue;
    }

    const exploredVariants = evaluatedVariants.map((item) => item.explored);
    const fillsMissingMechanics = [...groupMissingMechanics];
    const matchedFocusTags = activeFocusTags.filter((tag) =>
      groupMatchedFocusTagSet.has(tag),
    );
    const defaultSelectedSupportId =
      group.socketedSupportId ?? exploredVariants[0]!.support.id;
    const defaultVariant =
      exploredVariants.find(
        (variant) => variant.support.id === defaultSelectedSupportId,
      ) ?? exploredVariants[0]!;

    const buildGroupForMatchingVariants = (
      scopedMatchingVariants: readonly EvaluatedVariant[],
      restrictToCategories?: readonly SupportExplorerCategory[],
    ): ExploredSupportGroup => {
      const scopedCategories =
        restrictToCategories ??
        SUPPORT_EXPLORER_CATEGORIES.filter((category) =>
          scopedMatchingVariants.some((variant) =>
            variant.categories.includes(category),
          ),
        );
      const searchMatch = hasActiveSearch
        ? summarizeSearchMatchForVariants(
            scopedMatchingVariants,
            exploredVariants.length,
            group.socketedSupportId,
          )
        : undefined;

      const matchedSupportIds = scopedMatchingVariants.map(
        (variant) => variant.supportId,
      );
      const matchedDesiredEffects = activeDesiredEffects.filter((effect) =>
        scopedMatchingVariants.some((variant) =>
          variant.explored.desiredEffects.includes(effect),
        ),
      );

      let previewSupportId: string | undefined = searchMatch?.matchedSupportId;
      if (
        previewSupportId === undefined &&
        (hasActiveDesiredEffects || hasActiveSearch || targetFilter !== "all") &&
        scopedMatchingVariants.length < exploredVariants.length
      ) {
        const socketedMatch = group.socketedSupportId
          ? scopedMatchingVariants.find(
              (variant) => variant.supportId === group.socketedSupportId,
            )
          : undefined;
        previewSupportId =
          socketedMatch?.supportId ?? scopedMatchingVariants[0]!.supportId;
      }

      const representativeVariant =
        (previewSupportId
          ? exploredVariants.find(
              (variant) => variant.support.id === previewSupportId,
            )
          : undefined) ?? defaultVariant;

      return {
        gemFamily: group.gemFamily,
        variants: exploredVariants,
        matchedSupportIds,
        ...(group.socketedSupportId
          ? { socketedSupportId: group.socketedSupportId }
          : {}),
        defaultSelectedSupportId,
        ...(previewSupportId ? { previewSupportId } : {}),
        isLineageOnly: group.isLineageOnly,
        hasLineage: group.hasLineage,
        recommendationScore: bestVariantScore,
        categories: scopedCategories,
        fillsMissingMechanics,
        matchedFocusTags,
        matchedDesiredEffects,
        usedInOtherSlots: groupUsedInOtherSlots,
        supportTargets: representativeVariant.supportTargets,
        ...(searchMatch ? { searchMatch } : {}),
      };
    };

    const allScopeGroup = buildGroupForMatchingVariants(matchingVariants);
    exploredGroups.push(allScopeGroup);

    for (const category of SUPPORT_EXPLORER_CATEGORIES) {
      const categoryMatchingVariants = matchingVariants.filter((variant) =>
        variant.categories.includes(category),
      );
      if (categoryMatchingVariants.length === 0) {
        continue;
      }
      categoryGroupBuckets[category].push(
        buildGroupForMatchingVariants(
          categoryMatchingVariants,
          allScopeGroup.categories,
        ),
      );
    }
  }

  const totalCompatibleSupports = exploredGroups.reduce(
    (sum, group) => sum + group.matchedSupportIds.length,
    0,
  );

  const sortedAllGroups = [...exploredGroups].sort(compareExploredGroups);

  const recommended = [...categoryGroupBuckets.recommended].sort(
    compareExploredGroups,
  );
  const damage = [...categoryGroupBuckets.damage].sort(compareExploredGroups);
  const clearAoe = [...categoryGroupBuckets.clearAoe].sort(
    compareExploredGroups,
  );
  const controlSynergy = [...categoryGroupBuckets.controlSynergy].sort(
    compareExploredGroups,
  );
  const utilityDefense = [...categoryGroupBuckets.utilityDefense].sort(
    compareExploredGroups,
  );

  const groupsByCategory: Record<
    SupportExplorerCategory,
    readonly ExploredSupportGroup[]
  > = {
    recommended,
    damage,
    clearAoe,
    controlSynergy,
    utilityDefense,
  };

  const categoryCounts: Record<SupportExplorerCategory, number> = {
    recommended: recommended.length,
    damage: damage.length,
    clearAoe: clearAoe.length,
    controlSynergy: controlSynergy.length,
    utilityDefense: utilityDefense.length,
  };

  return {
    totalCompatibleSupports,
    totalCompatibleFamilies: exploredGroups.length,
    compatibleLineageCount,
    compatibleUntieredCount,
    availableTiers,
    availableDesiredEffects,
    desiredEffectCounts,
    desiredEffectCountsByCategory,
    groups: sortedAllGroups,
    groupsByCategory,
    categoryCounts,
    targetCounts: {
      all: targetAllCount,
      main: targetMainCount,
      socketed: targetSocketedCount,
      shared: targetSharedCount,
    },
  };
}
