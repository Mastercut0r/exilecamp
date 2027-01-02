import {
  collectBuildEffects,
  findCoveringEffects,
  type BuildEffect,
} from "./build-effects.js";
import { getGainedMechanics, NO_CHARGE_CHANGES, type ChargeGains } from "./charge-gains.js";
import { getKillExplosion, type KillExplosion } from "./kill-explosions.js";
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
  SecondarySkillDefinition,
  SkillDefinition,
  SupportDefinition,
  SupportEffectKind,
  SupportIntent,
} from "./data-types.js";
import {
  DEFAULT_LOCALE,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";
import { findEffectInputs } from "./effect-inputs.js";
import { isEnglishMechanicWord, matchesMechanicName } from "./mechanic-taxonomy.js";
import { matchesGermanTagName } from "./skill-tags.js";
import {
  evaluateSupportTargets,
  getEffectiveMetaSocketedSkillTypes,
  type SupportTargetAttribution,
} from "./meta-skill-sockets.js";
import {
  getCompatibleSupports,
  getSupportableSecondarySkills,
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
import {
  buildLunarBlessingDurationModel,
  type LunarBlessingDurationModel,
} from "./lunar-blessing-duration.js";
import {
  evaluateSupportCardDisplay,
  type SupportCardDisplayDecision,
} from "./support-card-display.js";
import {
  ELEMENTAL_DAMAGE_TYPES,
  EXPLICIT_FOCUS_TAG_TO_MECHANICS,
  FOCUS_TAG_TO_DAMAGE_TYPE,
  FOCUS_TAG_TO_MECHANICS,
  GENERIC_SUPPORT_RANKING_REASON_CODES,
  SUPPORT_RANKING_REASON_CODES,
  SUPPORT_RANKING_REASON_KINDS,
  SYNERGY_MECHANICS_BY_DAMAGE_TYPE,
  addDamageTypeFromStatRestriction,
  analyzeSupportRankingSignals,
  assessTargetOwnMechanicCapability,
  hitCanInflict,
  secondaryHitCanInflict,
  buildTargetSkillProfile,
  createSupportRankingReason,
  isGenericRankingReason,
  isGenericRankingReasonCode,
  selectPrimaryDisplayRankingReason,
  sortAndDeduplicateRankingReasons,
  type DamageElementTag,
  type GenericSupportRankingReasonCode,
  type PlannedPassiveName,
  type SupportConditionScope,
  type SupportRankingReason,
  type SupportRankingReasonCode,
  type SupportRankingReasonKind,
  type SupportRankingReasonSourceRef,
  type SupportRankingReasonTarget,
  toStandaloneSkill,
  type SupportRankingSignals,
  type TargetSkillProfile,
} from "./support-ranking.js";
import {
  evaluateSupportGain,
  getDamageGainKind,
  getDamageShare,
  grantsSkillIndependentBonus,
  type SupportGain,
} from "./support-gain.js";
import {
  collectBuildGainBuffs,
  readGainSources,
  readTreeUptime,
  type GainBuff,
} from "./damage-gain-sources.js";
import type { PlannedPassiveBonuses } from "./passive-gain-sources.js";
import { isExtraHitOnlyDrawback } from "./support-stat-rules.js";
import type { SkillLevelIndex } from "./skill-levels.js";

export {
  DEFAULT_SUPPORT_SOCKETS,
  MAX_SUPPORT_SOCKETS,
  MIN_SUPPORT_SOCKETS,
  GENERIC_SUPPORT_RANKING_REASON_CODES,
  SUPPORT_RANKING_REASON_CODES,
  SUPPORT_RANKING_REASON_KINDS,
  isGenericRankingReason,
  isGenericRankingReasonCode,
  selectPrimaryDisplayRankingReason,
  type DamageElementTag,
  type GenericSupportRankingReasonCode,
  type SupportConditionScope,
  type SupportRankingReason,
  type SupportRankingReasonCode,
  type SupportRankingReasonKind,
  type SupportRankingReasonSourceRef,
  type SupportRankingReasonTarget,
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
      de: "Fokus auf Kontrolle, Beeinträchtigungen, Schwächungen & schnelles Auslösen",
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
  /**
   * Optional skill catalog lookup so grounded preparation sources in other
   * build slots (e.g. Freeze Buildup skills for a primed-freeze cull) can be
   * verified from structured skill & active-variant data.
   */
  readonly skillsById?: ReadonlyMap<string, SkillDefinition>;
  /** What the planned passives mean for supports, see `collectPlannedPassiveBonuses`. */
  readonly passives?: PlannedPassiveBonuses | undefined;
  /** From `analyzeMacroCombos`, so that gaps and supports speak of the same charges. */
  readonly chargeGains?: ChargeGains | undefined;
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
  /** Values per gem level. Without them, further gem levels are not quantified. */
  readonly skillLevels?: SkillLevelIndex;
}

type ConditionRule = (typeof CONDITION_RULES)[number];

type SingleValueCondition = "primedColdExposure" | ConditionRule["condition"] | Extract<ConditionRule, { blocked: string }>["blocked"];

interface SwiftAfflictionExample {
  readonly baseRate: number;
  readonly baseSeconds: number;
  readonly baseTotal: number;
  readonly rate: number;
  readonly seconds: number;
  readonly total: number;
  readonly changePercent: number;
}

export type EternalMarkKind =
  | "freezingMark"
  | "voltaicMark"
  | "snipersMark"
  | "assassinsMark"
  | "bloodhoundsMark"
  | "genericMark";

export type ElementalDamageType = "Cold" | "Fire" | "Lightning";

export type HeraldAttackPartKind = "explosion" | "bolt";

export type DamagePartBonus =
  | {
      readonly kind: "gainAsElement";
      readonly gainElement: ElementalDamageType;
      readonly lessElements: readonly [ElementalDamageType, ElementalDamageType];
      readonly lessPercent: number;
    }
  | {
      readonly kind: "moreElemental";
      readonly attackOnly: boolean;
    };

export type EffectCondition = {
  readonly target: SkillDefinition;
  readonly value: number;
} & (
  | { readonly kind: SingleValueCondition }
  | { readonly kind: "timedChaos"; readonly lessDuration: number; readonly projectileHit: boolean; readonly example?: SwiftAfflictionExample }
  | { readonly kind: "fireInfusionRing"; readonly fixedFirebolts: number }
  | { readonly kind: "coldInfusionNova" }
  | { readonly kind: "rageGain"; readonly attackSpeed?: number }
  | { readonly kind: "rageSpend"; readonly cost: number; readonly skipChance?: number }
  | { readonly kind: "eternalMark"; readonly markKind: EternalMarkKind; readonly durationSeconds?: number }
  | {
      readonly kind: "heavyStunEnduranceCharge";
      readonly hasKnockback: boolean;
      readonly state: "proven" | "uncertain" | "blocked";
    }
  | {
      /** `target` is the gem's main skill, `value` the damage in percent. */
      readonly kind: "heavyStunDamageBuff";
      readonly bonus: "gainAsPhysical" | "moreSpellDamage";
      readonly durationSeconds: number;
      /**
       * Skills of the gem whose hits can cause the stun. For Lunar Blessing that
       * is only Moonbeam, because the blessing itself does not hit.
       */
      readonly triggeredBy: readonly SkillDefinition[];
      readonly state: "proven" | "uncertain" | "blocked";
    }
  | {
      /** `value` is the damage in percent of the slain enemy's maximum Life. */
      readonly kind: "killExplosion";
      readonly explosion: KillExplosion & Required<Pick<KillExplosion, "damage">>;
      /** Skills of the slot that can trigger it. */
      readonly triggeredBy: readonly SkillDefinition[];
    }
  | {
      readonly kind: "fullArmourBreakEnduranceCharge";
      readonly breaksArmourFromPhysicalDamage: boolean;
      readonly targetHasPhysicalHit: boolean;
      readonly state: "proven" | "uncertain" | "blocked";
    }
  | {
      readonly kind: "heraldConvertedAttackPart";
      readonly partKind: HeraldAttackPartKind;
      readonly convertedTo: ElementalDamageType;
      readonly conversionPercent: number;
      readonly bonus: DamagePartBonus;
    }
  | { readonly kind: "heraldExplosionConsumeFrozen" }
  | {
      readonly kind: "hitOnlyPartOverDoT";
      readonly bonus: DamagePartBonus;
    }
  | {
      readonly kind: "lowLifeHitDamage";
      readonly thresholdPercent: number;
      readonly targetLowLifeMoreDamage?: number;
      readonly selfLowLifeMoreDamage?: number;
    }
);

/** PoE 2 Low Life threshold: 35% or less of maximum Life (poe2db.tw/us/Low_Life). */
export const LOW_LIFE_THRESHOLD_PERCENT = 35;

export interface LowLifeStateInput {
  /** Target current life as percentage of target's maximum life (0..100). */
  readonly targetLifePercent: number;
  /** Player current life as percentage of player's maximum life (0..100). */
  readonly playerLifePercent: number;
}

export interface ActiveLowLifeHitBonuses {
  readonly targetOnLowLife: boolean;
  readonly playerOnLowLife: boolean;
  readonly targetLowLifeMoreDamage?: number;
  readonly selfLowLifeMoreDamage?: number;
}

/**
 * Evaluates which independent hit-damage bonuses of a `lowLifeHitDamage`
 * condition apply for a concrete `(targetLifePercent, playerLifePercent)` pair.
 * Never returns a flat combined total or fight average.
 */
export function evaluateLowLifeHitBonuses(
  condition: Extract<EffectCondition, { readonly kind: "lowLifeHitDamage" }>,
  state: LowLifeStateInput,
): ActiveLowLifeHitBonuses {
  const targetOnLowLife = state.targetLifePercent <= condition.thresholdPercent;
  const playerOnLowLife = state.playerLifePercent <= condition.thresholdPercent;
  return {
    targetOnLowLife,
    playerOnLowLife,
    ...(targetOnLowLife && condition.targetLowLifeMoreDamage !== undefined
      ? { targetLowLifeMoreDamage: condition.targetLowLifeMoreDamage }
      : {}),
    ...(playerOnLowLife && condition.selfLowLifeMoreDamage !== undefined
      ? { selfLowLifeMoreDamage: condition.selfLowLifeMoreDamage }
      : {}),
  };
}

export interface ExploredSupportVariant {
  readonly effectCondition?: EffectCondition;
  readonly lunarDurationModel?: LunarBlessingDurationModel;
  /**
   * Domain-derived display decision for this visible stage (structured effect
   * badges vs. localized game description fallback, plus grounded display
   * ranking reason without generic placeholders).
   */
  readonly cardDisplay?: SupportCardDisplayDecision;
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
  /** Transparent role- and context-aware recommendation score for this specific variant. */
  readonly recommendationScore: number;
  /** Rough gain for the supported skill, the main part of the score. */
  readonly gain: SupportGain;
  /** Deterministically prioritized, typed ranking reasons derived from the scoring rules for this variant. */
  readonly rankingReasons: readonly SupportRankingReason[];
  /** Highest-priority ranking reason for this variant, if any. */
  readonly primaryRankingReason?: SupportRankingReason;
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
  /** Transparent role- and context-aware recommendation score derived from qualifying variants. */
  readonly recommendationScore: number;
  /** Qualifying variant ID that determined `recommendationScore` for this family view. */
  readonly rankingSupportId: string;
  /** Deterministically prioritized ranking reasons of the variant that determined this family's rank. */
  readonly rankingReasons: readonly SupportRankingReason[];
  /** Highest-priority ranking reason of the variant that determined this family's rank, if any. */
  readonly primaryRankingReason?: SupportRankingReason;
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

const RECOMMENDED_SCORE_THRESHOLD = 30;
/** Persistent buffs show at least this many families as recommended. */
const MIN_RECOMMENDED_BUFF_FAMILIES = 5;

/**
 * A bonus that has nothing to do with the skill comes after whatever improves the
 * skill itself. The cap is below the points of an effect without a number.
 */
const INDEPENDENT_BONUS_SHARE = 0.25;
const MAX_INDEPENDENT_BONUS_SCORE = 9;

function rankAsIndependentBonus(result: SupportTargetScoreResult): SupportTargetScoreResult {
  return {
    ...result,
    score:
      result.score > 0
        ? Math.min(MAX_INDEPENDENT_BONUS_SCORE, result.score * INDEPENDENT_BONUS_SHARE)
        : result.score,
    gain: { ...result.gain, gainClass: "independent" },
    // They would claim a benefit for the skill.
    rankingReasons: result.rankingReasons.filter(({ kind }) => kind !== "directBenefit"),
  };
}

const CHARGE_MECHANICS: readonly MechanicTag[] = [
  "PowerCharge",
  "FrenzyCharge",
  "EnduranceCharge",
];

interface ScoringContext {
  readonly chargeGains: ChargeGains;
  readonly mainTarget: TargetSkillProfile;
  readonly socketedTargets: readonly TargetSkillProfile[];
  /** Secondary skills of the main gem, keyed by effect ID. */
  readonly secondaryTargets: ReadonlyMap<string, TargetSkillProfile>;
  readonly skillLevels: SkillLevelIndex | undefined;
  readonly mainSocketedSupports: readonly SupportDefinition[];
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  /** Keyed by skill ID, or by effect ID for secondary skills. */
  readonly socketedSupportsBySkillId: ReadonlyMap<string, readonly SupportDefinition[]>;
  readonly role: SkillRole;
  readonly missingMechanicsSet: ReadonlySet<MechanicTag>;
  readonly focusTags: readonly string[];
  readonly focusTagSetLower: ReadonlySet<string>;
  readonly focusDamageTypes: ReadonlySet<DamageElementTag>;
  readonly focusMechanics: ReadonlySet<MechanicTag>;
  /**
   * Primary mechanics explicitly requested by `focusTags`
   * (e.g. `"Freeze"` -> `{"Freeze"}`, without expanding into `"Chill"`).
   */
  readonly explicitFocusMechanics: ReadonlySet<MechanicTag>;
  /**
   * Mechanics actively consumed by other slots in `buildContext` (skills' `consumes`
   * or other slots' active supports' `addsConsumes`), representing concrete build-level
   * setup dependencies without counting the current target skill's own `consumes`.
   */
  readonly otherSlotsConsumedMechanics: ReadonlySet<MechanicTag>;
  /** Those that have to last, not just happen. "When you Freeze an enemy" is over by then (#372). */
  readonly otherSlotsNeededStates: ReadonlySet<MechanicTag>;
  readonly buildHasElementalFocus: boolean;
  readonly buildHasMinionFocus: boolean;
  /**
   * Mechanics actively produced in the build (slot skills, `buildProducedMechanics`,
   * and active supports). Intentionally excludes bare `focusTags` so profile goals
   * are evaluated separately from proven build sources.
   */
  readonly buildActiveProducers: ReadonlySet<MechanicTag>;
  /**
   * Mechanics actively produced outside the current slot (`buildProducedMechanics`,
   * other slots' skills and active supports) so evaluating a candidate support
   * never mistakes its own family socketed in this slot for an external source.
   */
  readonly externalBuildProducers: ReadonlySet<MechanicTag>;
  /**
   * Grounded Freeze Buildup sources verified from other slots' skills and their
   * active support variants (plus other active skills socketed in the same Meta slot).
   */
  readonly freezeBuildupSources: readonly SupportRankingReasonSourceRef[];
  /** All skills of the plan, to find the ones whose hits cause an ailment. */
  readonly planTargets: readonly TargetSkillProfile[];
  /** Extra damage that buffs of other slots grant. */
  readonly buildGainBuffs: readonly GainBuff[];
  readonly buildEffects: readonly BuildEffect[];
  readonly passives: PlannedPassiveBonuses | undefined;
  readonly currentSlotId: string | undefined;
}

const toSourceRef = ({ targetRef }: TargetSkillProfile): SupportRankingReasonSourceRef => ({
  skillId: targetRef.skillId,
  skillName: targetRef.skillName,
});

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
  skillLevels?: SkillLevelIndex,
): ScoringContext {
  const chargeGains = buildContext?.chargeGains ?? NO_CHARGE_CHANGES;
  const gain = (named: readonly MechanicTag[]) => getGainedMechanics(named, chargeGains);
  const buildProfile = (...args: Parameters<typeof buildTargetSkillProfile>) => {
    const profile = buildTargetSkillProfile(...args);
    const selfProduces = new Set(gain([...profile.selfProduces]));
    return {
      ...profile,
      selfProduces,
      skillMechanics: new Set([...selfProduces, ...profile.skill.consumes]),
    };
  };
  const focusTagSetLower = new Set(
    focusTags.map((tag) => tag.trim().toLowerCase()).filter(Boolean),
  );

  const focusDamageTypes = new Set<DamageElementTag>();
  const focusMechanics = new Set<MechanicTag>();
  const explicitFocusMechanics = new Set<MechanicTag>();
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
    const explicitMapped = EXPLICIT_FOCUS_TAG_TO_MECHANICS[lower];
    if (explicitMapped) {
      for (const mechanic of explicitMapped) {
        explicitFocusMechanics.add(mechanic);
      }
    }
  }

  const buildHasElementalFocus = ELEMENTAL_DAMAGE_TYPES.some((dmgType) =>
    focusDamageTypes.has(dmgType),
  );
  const buildHasMinionFocus =
    focusTagSetLower.has("minion") || focusTagSetLower.has("companion");

  // Attribute currently socketed supports only to the target skill(s) they
  // actually support so Meta slots never cross-pollinate unrelated skills.
  const mainSocketedSupports: SupportDefinition[] = [];
  const socketedSupportsBySkillId = new Map<string, SupportDefinition[]>();
  for (const activeSkill of socketedActiveSkills) {
    socketedSupportsBySkillId.set(activeSkill.id, []);
  }
  const hasSecondarySkills = getSupportableSecondarySkills(skill).length > 0;
  const secondarySkills = hasSecondarySkills ? (skill.secondarySkills ?? []) : [];
  for (const secondary of secondarySkills) {
    socketedSupportsBySkillId.set(secondary.effectId, []);
  }
  for (const support of resolvedSocketedSupports) {
    const { attribution } = evaluateSupportTargets(
      skill,
      support,
      socketedActiveSkills,
      hasSecondarySkills ? resolvedSocketedSupports : [],
    );
    if (attribution.supportsMainSkill) {
      mainSocketedSupports.push(support);
    }
    for (const targetSkillId of attribution.supportedSocketedSkillIds) {
      socketedSupportsBySkillId.get(targetSkillId)?.push(support);
    }
    for (const effectId of attribution.supportedSecondaryEffectIds ?? []) {
      socketedSupportsBySkillId.get(effectId)?.push(support);
    }
  }

  const mainTarget = buildProfile(
    skill,
    "main",
    mainSocketedSupports,
  );
  const secondaryTargets = new Map(
    secondarySkills.map((secondary) => [
      secondary.effectId,
      buildProfile(
        toStandaloneSkill(skill, secondary),
        "secondary",
        socketedSupportsBySkillId.get(secondary.effectId) ?? [],
      ),
    ]),
  );
  const socketedTargets = socketedActiveSkills.map((socketedSkill) =>
    buildProfile(
      socketedSkill,
      "socketed",
      socketedSupportsBySkillId.get(socketedSkill.id) ?? [],
    ),
  );

  const buildActiveProducers = new Set<MechanicTag>([
    ...mainTarget.selfProduces,
    ...socketedTargets.flatMap((target) => [...target.selfProduces]),
    ...(buildProducedMechanics ?? []),
  ]);
  const externalBuildProducers = new Set<MechanicTag>(
    buildProducedMechanics ?? [],
  );
  for (const socketed of resolvedSocketedSupports) {
    for (const produced of gain(socketed.addsProduces)) {
      buildActiveProducers.add(produced);
    }
  }
  if (buildContext) {
    for (const slot of buildContext.plan.skillSlots) {
      const isCurrentSlot = slot.id === buildContext.currentSlotId;
      const activeVariant = getActiveSupportVariant(slot);
      if (!isCurrentSlot && buildContext.skillsById && slot.skillId) {
        const otherSkill = buildContext.skillsById.get(slot.skillId);
        if (otherSkill) {
          for (const produced of gain(otherSkill.produces)) {
            buildActiveProducers.add(produced);
            externalBuildProducers.add(produced);
          }
        }
      }
      if (!activeVariant) continue;
      for (const supportId of activeVariant.supportIds) {
        const resolved = supportsById.get(supportId);
        if (!resolved) continue;
        for (const produced of gain(resolved.addsProduces)) {
          buildActiveProducers.add(produced);
          if (!isCurrentSlot) {
            externalBuildProducers.add(produced);
          }
        }
      }
    }
  }

  const otherSlotsConsumedMechanics = new Set<MechanicTag>();
  const otherSlotsNeededStates = new Set<MechanicTag>();
  const addOtherConsumer = ({ consumes, description }: SkillDefinition) => {
    const inputs = findEffectInputs(description);
    for (const consumed of consumes) {
      otherSlotsConsumedMechanics.add(consumed);
      if (!inputs.has(consumed)) otherSlotsNeededStates.add(consumed);
    }
  };
  const freezeBuildupSources: SupportRankingReasonSourceRef[] = [];
  const planTargets = [mainTarget, ...secondaryTargets.values(), ...socketedTargets];
  const canBuildUpFreeze = (profile: TargetSkillProfile) =>
    profile.freezeBuildup === "possible" || hitCanInflict(profile, "Freeze");
  const seenFreezeSourceIds = new Set<string>();
  const addFreezeBuildupSource = (candidate: SkillDefinition) => {
    if (seenFreezeSourceIds.has(candidate.id)) return;
    seenFreezeSourceIds.add(candidate.id);
    freezeBuildupSources.push({
      skillId: candidate.id,
      skillName: candidate.localizedName,
    });
  };

  if (buildContext) {
    for (const slot of buildContext.plan.skillSlots) {
      if (slot.id === buildContext.currentSlotId) continue;
      const activeVariant = getActiveSupportVariant(slot);
      const otherSupports = (activeVariant?.supportIds ?? [])
        .map((supportId) => supportsById.get(supportId))
        .filter((entry): entry is SupportDefinition => entry !== undefined);
      for (const sup of otherSupports) {
        for (const consumed of sup.addsConsumes) {
          otherSlotsConsumedMechanics.add(consumed);
          otherSlotsNeededStates.add(consumed);
        }
      }

      if (!buildContext.skillsById || !slot.skillId) continue;
      const otherSkill = buildContext.skillsById.get(slot.skillId);
      if (!otherSkill) continue;
      addOtherConsumer(otherSkill);
      const otherSocketedSkills = (activeVariant?.socketedSkillIds ?? [])
        .map((skillId) => buildContext.skillsById?.get(skillId))
        .filter((entry): entry is SkillDefinition => entry !== undefined);
      for (const otherSocketed of otherSocketedSkills) {
        addOtherConsumer(otherSocketed);
      }

      const mainSupportsForOther: SupportDefinition[] = [];
      const socketedSupportsForOther = new Map<string, SupportDefinition[]>();
      for (const s of otherSocketedSkills) {
        socketedSupportsForOther.set(s.id, []);
      }
      const otherHasSecondarySkills =
        getSupportableSecondarySkills(otherSkill).length > 0;
      for (const sup of otherSupports) {
        if (otherSocketedSkills.length === 0 && !otherHasSecondarySkills) {
          mainSupportsForOther.push(sup);
          continue;
        }
        const { attribution } = evaluateSupportTargets(
          otherSkill,
          sup,
          otherSocketedSkills,
          otherHasSecondarySkills ? otherSupports : [],
        );
        if (attribution.supportsMainSkill) {
          mainSupportsForOther.push(sup);
        }
        for (const targetSkillId of attribution.supportedSocketedSkillIds) {
          socketedSupportsForOther.get(targetSkillId)?.push(sup);
        }
      }

      const otherProfile = buildProfile(
        otherSkill,
        "main",
        mainSupportsForOther,
      );
      planTargets.push(otherProfile);
      if (canBuildUpFreeze(otherProfile)) {
        addFreezeBuildupSource(otherSkill);
      }
      for (const otherSocketed of otherSocketedSkills) {
        const socketedProfile = buildProfile(
          otherSocketed,
          "socketed",
          socketedSupportsForOther.get(otherSocketed.id) ?? [],
        );
        planTargets.push(socketedProfile);
        if (canBuildUpFreeze(socketedProfile)) {
          addFreezeBuildupSource(otherSocketed);
        }
      }
    }
  }
  for (const socketedTarget of socketedTargets) {
    if (canBuildUpFreeze(socketedTarget)) {
      addFreezeBuildupSource(socketedTarget.skill);
    }
  }

  return {
    chargeGains,
    mainTarget,
    socketedTargets,
    secondaryTargets,
    skillLevels,
    mainSocketedSupports,
    supportsById,
    socketedSupportsBySkillId,
    role,
    missingMechanicsSet,
    focusTags,
    focusTagSetLower,
    focusDamageTypes,
    focusMechanics,
    explicitFocusMechanics,
    otherSlotsConsumedMechanics,
    otherSlotsNeededStates,
    buildHasElementalFocus,
    buildHasMinionFocus,
    buildActiveProducers,
    externalBuildProducers,
    freezeBuildupSources,
    planTargets,
    buildGainBuffs: collectBuildGainBuffs(buildContext, skillLevels),
    buildEffects: collectBuildEffects(
      buildContext && {
        ...buildContext,
        currentSlot: {
          id: buildContext.currentSlotId,
          supportIds: resolvedSocketedSupports.map(({ id }) => id),
          socketedSkillIds: socketedActiveSkills.map(({ id }) => id),
        },
      },
      supportsById,
    ),
    passives: buildContext?.passives,
    currentSlotId: buildContext?.currentSlotId,
  };
}

function isPureForeignAilmentSupportForDamageType(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  dmgType: DamageElementTag,
  target: TargetSkillProfile,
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
      !target.skillMechanics.has(mechanic) &&
      !ctx.missingMechanicsSet.has(mechanic),
  );
}

function hasRelevantLessDamageDrawback(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  target: TargetSkillProfile,
  ctx: ScoringContext,
): boolean {
  for (const drawback of support.drawbacks) {
    if (drawback.kind !== "lessDamage") continue;
    if (!drawback.statId) return true;
    if (isExtraHitOnlyDrawback(drawback.statId)) continue;

    const restricted = new Set<DamageElementTag>();
    addDamageTypeFromStatRestriction(drawback.statId, restricted);
    if (restricted.size === 0) {
      // Generic "less damage" drawback (applies to everything)
      return true;
    }

    // Only treat element-scoped "less damage" as a payoff penalty when it hits
    // a damage type the target skill or build actually uses.
    for (const dmgType of restricted) {
      if (
        target.primaryDamageTypes.has(dmgType) ||
        ctx.focusDamageTypes.has(dmgType)
      ) {
        return true;
      }
    }
  }
  return (
    signals.blockedDamageTypes.size > 0 &&
    [...signals.blockedDamageTypes].some((dmgType) =>
      target.primaryDamageTypes.has(dmgType),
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

/**
 * Whether German text contains the query. An English mechanic name has to start a word, because
 * inside a German one it is a coincidence ("stun" in "Rüstung").
 */
function includesInGermanText(text: string, query: string): boolean {
  if (!isEnglishMechanicWord(query)) return text.includes(query);
  for (let index = text.indexOf(query); index >= 0; index = text.indexOf(query, index + 1)) {
    if (index === 0 || !WORD_CHAR_RE.test(text[index - 1]!)) return true;
  }
  return false;
}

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

interface NameCandidate {
  /** Normalized with `normalizeSearchText`. */
  readonly text: string;
  readonly isGerman: boolean;
}

function matchesSubstringWithBoundary(
  { text: candidate, isGerman }: NameCandidate,
  query: string,
  requireEndWordBoundary: boolean,
): { readonly prefix: boolean; readonly contains: boolean } {
  if (!requireEndWordBoundary) {
    return {
      prefix: candidate.startsWith(query),
      contains: isGerman
        ? includesInGermanText(candidate, query)
        : candidate.includes(query),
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
  readonly fullNames: readonly NameCandidate[];
  readonly allNames: readonly NameCandidate[];
  readonly romanStages: ReadonlySet<string>;
} {
  const fullNames: NameCandidate[] = [];
  const allNames: NameCandidate[] = [];
  const romanStages = new Set<string>();

  const rawNames = [
    { raw: variant.name, isGerman: false },
    { raw: variant.localizedName.en, isGerman: false },
    { raw: variant.localizedName.de, isGerman: true },
  ];
  for (const { raw, isGerman } of rawNames) {
    if (!raw) continue;
    const normalized = normalizeSearchText(raw);
    if (!normalized) continue;
    fullNames.push({ text: normalized, isGerman });
    allNames.push({ text: normalized, isGerman });
    const stage = extractTrailingRomanStage(normalized);
    if (stage) {
      romanStages.add(stage);
    }
    const base = stripTrailingRomanStage(normalized);
    if (base) {
      allNames.push({ text: base, isGerman });
    }
  }

  return { fullNames, allNames, romanStages };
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
  candidates: readonly NameCandidate[],
  normalizedQuery: string,
  tokens: readonly string[],
  explicitRomanStage: string | undefined,
): "exactName" | "namePrefix" | "nameContains" | undefined {
  const requireEndBoundary = explicitRomanStage !== undefined;

  for (const candidate of candidates) {
    if (candidate.text === normalizedQuery) {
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
      matchesNameTokens(candidate.text, tokens, explicitRomanStage)
    ) {
      return "nameContains";
    }
  }
  return undefined;
}

function collectVariantFullText(
  variant: SupportDefinition,
  normalizedFamily: string,
): { readonly english: string; readonly german: string } {
  const { localizedName, localizedDescription, feelSummary, curatedNotes } = variant;
  const join = (parts: readonly (string | undefined)[]) =>
    parts
      .filter((part) => part !== undefined)
      .map(normalizeSearchText)
      .join(" ");
  return {
    english: join([
      variant.name,
      normalizedFamily,
      localizedName.en,
      variant.description,
      localizedDescription?.en,
      variant.tagString,
      ...variant.tags,
      ...variant.effects.map((effect) => effect.label),
      ...variant.drawbacks.map((drawback) => drawback.label),
      feelSummary?.en,
      curatedNotes?.en,
    ]),
    german: join([
      localizedName.de,
      localizedDescription?.de,
      feelSummary?.de,
      curatedNotes?.de,
    ]),
  };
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

  const mechanics = [...variant.addsProduces, ...variant.addsConsumes];
  if (!hasConflictingRomanStage) {
    if (tokens.every((token) => matchesMechanicName(mechanics, token, locale))) {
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

  const fullText = collectVariantFullText(variant, normalizedFamily);
  const haystackWords = new Set(
    `${fullText.english} ${fullText.german}`.split(/[^a-z0-9äöüß]+/).filter(Boolean),
  );
  const matchesAllTokens = tokens.every((token, index) => {
    const isRomanStageToken =
      explicitRomanStage !== undefined &&
      index === tokens.length - 1 &&
      token === explicitRomanStage;
    if (token.length === 1 || isRomanStageToken) {
      return haystackWords.has(token);
    }
    return (
      fullText.english.includes(token) ||
      includesInGermanText(fullText.german, token) ||
      matchesMechanicName(mechanics, token, locale) ||
      matchesGermanTagName(variant.tags, token, locale)
    );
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
    return (
      supportTargets.supportsMainSkill ||
      supportTargets.scope === "secondaryOnly"
    );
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

// Match the exact effect of the visible stage. Family membership alone is
// insufficient: lineage supports can consume Freeze for a different benefit.
const CONDITION_RULES = [
  {
    statId: "support_bloodlust_melee_physical_damage_+%_final_vs_bleeding_enemies",
    kind: "moreDamage", mechanic: "Bleed", consumes: false,
    condition: "bleedingTarget",
  },
  {
    statId: "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final",
    kind: "moreDamage", mechanic: "Freeze", consumes: true,
    condition: "consumeFrozen",
  },
  {
    statId: "support_ice_bite_buff_grant_%_added_cold_attack_damage",
    kind: "addedDamage", unit: "%", mechanic: "Freeze",
    condition: "selfRequired", blocked: "selfBlocked",
  },
  {
    statId: "support_apply_exposure_for_X_ms_on_freeze",
    kind: "ailmentBuildup", unit: "ms", mechanic: "Freeze",
    condition: "coldExposure", blocked: "coldBlocked",
  },
  {
    statId: "inflict_exposure_for_x_ms_on_ignite",
    kind: "ailmentBuildup", unit: "ms", mechanic: "Ignite",
    condition: "fireExposure", blocked: "fireBlocked",
  },
  {
    statId: "inflict_exposure_for_x_ms_on_shock",
    kind: "ailmentBuildup", unit: "ms", mechanic: "Shock",
    condition: "lightningExposure", blocked: "lightningBlocked",
  },
] as const;

const RAGE_GAIN = "gain_x_rage_on_melee_hit";
const RAGE_SPEED = "support_rage_attack_speed_+%_while_not_at_maximum_rage";
const RAGE_DAMAGE = "support_rageforged_enraged_damage_+%_final";
const RAGE_COST = "support_rageforged_consumes_X_rage_to_enrage_skill_use";
const RAGE_SKIP = "rage_skip_consume_chance_%";
const ETERNAL_MARK_STAT = "marks_avoid_consumption_when_first_activated";
const HEAVY_STUN_ENDURANCE_STAT =
  "surpassing_chance_x%_to_gain_endurance_charge_per_monster_power_on_heavy_stun";
const FULL_ARMOUR_BREAK_ENDURANCE_STAT =
  "surpassing_chance_%_to_gain_endurance_charge_per_monster_power_on_full_armour_break";

function canHeavyStun({ blockedMechanics, heavyStunsPrimed }: TargetSkillProfile): boolean {
  return heavyStunsPrimed || !blockedMechanics.has("Stun");
}

function getEnduranceTriggerCondition(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  target: TargetSkillProfile,
): EffectCondition | undefined {
  function positiveConstantStat(id: string): number | undefined {
    const matches = support.constantStats.filter((entry) => entry.id === id);
    const value = matches[0]?.value;
    return matches.length === 1 &&
      value !== undefined &&
      Number.isFinite(value) &&
      value > 0
      ? value
      : undefined;
  }

  const heavyStunValue = positiveConstantStat(HEAVY_STUN_ENDURANCE_STAT);
  const fullBreakValue = positiveConstantStat(FULL_ARMOUR_BREAK_ENDURANCE_STAT);
  if (heavyStunValue !== undefined && fullBreakValue !== undefined) {
    return;
  }

  if (
    heavyStunValue !== undefined &&
    signals.selfTriggerMechanics.has("Stun") &&
    support.addsProduces.includes("EnduranceCharge")
  ) {
    const state =
      !canHeavyStun(target) || signals.blockedMechanics.has("Stun")
        ? "blocked"
        : target.heavyStunsPrimed
          ? "proven"
          : "uncertain";
    return {
      kind: "heavyStunEnduranceCharge",
      target: target.skill,
      value: heavyStunValue,
      hasKnockback: target.hasKnockback,
      state,
    };
  }

  if (
    fullBreakValue !== undefined &&
    signals.selfTriggerMechanics.has("ArmourBreak") &&
    support.addsProduces.includes("EnduranceCharge")
  ) {
    const breaksArmourFromPhysicalDamage =
      support.addsProduces.includes("ArmourBreak") &&
      support.effects.some((effect) => effect.kind === "armourBreak");
    const state =
      target.blockedMechanics.has("ArmourBreak") ||
      signals.blockedMechanics.has("ArmourBreak")
        ? "blocked"
        : target.selfProduces.has("ArmourBreak")
          ? "proven"
          : "uncertain";
    return {
      kind: "fullArmourBreakEnduranceCharge",
      target: target.skill,
      value: fullBreakValue,
      breaksArmourFromPhysicalDamage,
      targetHasPhysicalHit: target.hasPhysicalHit,
      state,
    };
  }

  return undefined;
}

const HEAVY_STUN_DAMAGE_BUFFS = [
  {
    statId: "support_fury_buff_grant_%_added_physical_damage",
    durationStatId: "support_fury_base_buff_duration",
    bonus: "gainAsPhysical",
  },
  {
    statId: "support_stunning_magic_grant_spell_damage_+%_final_buff_on_heavy_stunning",
    durationStatId: "support_stunning_magic_buff_duration_ms",
    bonus: "moreSpellDamage",
  },
] as const;

/** Only hits build up a stun, see the in-game keyword "Heavy Stun". */
function getHeavyStunDamageBuffCondition(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  target: TargetSkillProfile,
  secondaryTargets: readonly TargetSkillProfile[],
): EffectCondition | undefined {
  if (!signals.selfTriggerMechanics.has("Stun")) return;
  const read = (id: string) => support.constantStats.find((stat) => stat.id === id)?.value ?? 0;
  const buff = HEAVY_STUN_DAMAGE_BUFFS.find(({ statId }) => read(statId) > 0);
  if (!buff || read(buff.durationStatId) <= 0) return;

  const triggers = [target, ...secondaryTargets].filter(
    (trigger) => trigger.skill.skillTypes.includes("Hit") && canHeavyStun(trigger),
  );
  const state =
    triggers.length === 0 || signals.blockedMechanics.has("Stun")
      ? "blocked"
      : triggers.some(({ heavyStunsPrimed }) => heavyStunsPrimed)
        ? "proven"
        : "uncertain";
  return {
    kind: "heavyStunDamageBuff",
    target: target.skill,
    value: read(buff.statId),
    bonus: buff.bonus,
    durationSeconds: read(buff.durationStatId) / 1000,
    triggeredBy: triggers.map(({ skill }) => skill),
    state,
  };
}

function getMarkCondition(
  support: SupportDefinition,
  target: TargetSkillProfile,
): EffectCondition | undefined {
  if (!support.stats.includes(ETERNAL_MARK_STAT)) return;
  const skill = target.skill;
  if (!skill.skillTypes.includes("Mark")) return;

  const durationMs = skill.constantStats.find(
    (stat) => stat.id === "base_skill_effect_duration" && stat.value > 0,
  )?.value;
  const durationSeconds =
    durationMs !== undefined ? durationMs / 1000 : undefined;

  const hasStat = (id: string) =>
    skill.stats.includes(id) ||
    skill.constantStats.some((stat) => stat.id === id);

  let markKind: EternalMarkKind = "genericMark";
  if (hasStat("freezing_mark_damage_buff_damage_%_to_gain_as_cold")) {
    markKind = "freezingMark";
  } else if (
    hasStat("thaumaturgist_mark_damage_buff_damage_%_to_gain_as_lightning")
  ) {
    markKind = "voltaicMark";
  } else if (
    hasStat("enemy_additional_critical_strike_multiplier_against_self")
  ) {
    markKind = "snipersMark";
  } else if (hasStat("apply_X_critical_weakness_when_your_marks_activate")) {
    markKind = "assassinsMark";
  } else if (
    hasStat("hunters_mark_%_of_phys_damage_over_time_as_build_up")
  ) {
    markKind = "bloodhoundsMark";
  }

  return {
    kind: "eternalMark",
    target: skill,
    value: 1,
    markKind,
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
  };
}

function swiftAfflictionExample(moreDamage: number, lessDuration: number): SwiftAfflictionExample {
  const baseRate = 100;
  const baseSeconds = 5;
  const baseTotal = baseRate * baseSeconds;
  const rate = baseRate * (100 + moreDamage) / 100;
  const seconds = baseSeconds * (100 - lessDuration) / 100;
  const total = rate * seconds;
  return { baseRate, baseSeconds, baseTotal, rate, seconds, total, changePercent: (total - baseTotal) * 100 / baseTotal };
}

function getPartCondition(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  target: TargetSkillProfile,
): EffectCondition | undefined {
  const skill = target.skill;
  const dot = "support_rapid_decay_damage_over_time_+%_final";
  const duration = "support_swift_affliction_skill_effect_and_damaging_ailment_duration_+%_final";
  const extra = "number_of_additional_projectiles";
  const effects = support.effects.filter(({ statId }) => statId === dot || statId === extra);
  const effect = effects[0];
  if (effects.length !== 1 || !effect?.value || !Number.isFinite(effect.value) || effect.value <= 0) return;
  const { value, statId } = effect;
  function agrees(id: string, expected: number) {
    const stats = support.constantStats.filter((stat) => stat.id === id);
    return stats.length === 1 && stats[0]?.value === expected;
  }

  function less(id: string) {
    const costs = support.drawbacks.filter((entry) => entry.statId === id);
    const penalty = costs[0]?.value;
    if (costs.length === 1 && penalty !== undefined && Number.isFinite(penalty) &&
        penalty < 0 && agrees(id, penalty)) return -penalty;
  }

  if (statId === dot && effect.kind === "damageOverTime" && agrees(dot, value) &&
      signals.isDoTOnlySupport && target.isPrimaryDoT && skill.timedChaosDoT &&
      skill.skillTypes.includes("Duration")) {
    const lessDuration = less(duration);
    if (!lessDuration) return;
    const projectileHit = target.isPrimaryHit && skill.skillTypes.includes("ProjectilesFromUser") &&
      skill.stats.includes("base_is_projectile") && skill.stats.includes("spell_minimum_base_chaos_damage");
    const showExample = lessDuration < 100 &&
      (support.id === "SwiftAfflictionSupport" || support.id === "SwiftAfflictionSupportTwo");
    return {
      kind: "timedChaos", target: skill, value, lessDuration, projectileHit,
      ...(showExample ? { example: swiftAfflictionExample(value, lessDuration) } : {}),
    };
  }

  const launch = skill.projectileLaunch;
  if (!launch || !less("support_multiple_damage_+%_final") ||
      !less("support_scattershot_skill_speed_+%_final")) return;
  if (statId !== extra || effect.kind !== "additionalProjectiles" || !agrees(extra, value) ||
      !Number.isInteger(value) || !skill.skillTypes.includes("ProjectilesFromUser") ||
      !skill.stats.includes("base_is_projectile") || skill.stats.includes("number_of_projectiles_cannot_be_modified")) return;
  if (launch.kind === "fireInfusionRing" &&
      (!Number.isInteger(launch.fixedFirebolts) || launch.fixedFirebolts <= 0)) return;
  return { ...launch, target: skill, value };
}

function getRageCondition(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  target: TargetSkillProfile,
): EffectCondition | undefined {
  // The card value and its underlying stat must agree for this exact stage.
  function stat(id: string) {
    const matches = support.constantStats.filter((entry) => entry.id === id);
    const value = matches[0]?.value;
    return matches.length === 1 && value !== undefined && Number.isFinite(value) && value > 0
      ? value : undefined;
  }
  function cardValue(id: string, kind: SupportEffectKind) {
    const matches = support.effects.filter((effect) => effect.statId === id);
    const effect = matches[0];
    if (matches.length === 1 && effect?.kind === kind && effect.value === stat(id)) {
      return effect.value;
    }
  }

  if (signals.hasDirectMeleeHitRageGeneration) {
    if (!target.isPrimaryMelee || !target.isPrimaryAttack || target.blockedMechanics.has("Rage") ||
        signals.explicitConsumes.has("Rage") || signals.blockedMechanics.has("Rage")) return;
    const value = cardValue(RAGE_GAIN, "chargeGeneration");
    if (!value) return;
    const attackSpeed = !target.blocksAttackSpeedMod &&
      signals.speedProfile.conditionKind === "whileNotAtMaxRage" &&
      signals.speedProfile.appliesToAttack
      ? cardValue(RAGE_SPEED, "increasedSpeed") : undefined;
    return { kind: "rageGain", target: target.skill, value, ...(attackSpeed ? { attackSpeed } : {}) };
  }

  if (!signals.explicitConsumes.has("Rage") || !signals.targetStateMechanics.has("Rage")) return;
  const value = cardValue(RAGE_DAMAGE, "moreDamage");
  const cost = stat(RAGE_COST);
  const costs = support.drawbacks.filter((entry) => entry.statId === RAGE_COST);
  if (!value || !cost || !Number.isInteger(cost) || costs.length !== 1 ||
      costs[0]?.kind !== "consumesResource" || costs[0].value !== cost) return;
  const skipChance = stat(RAGE_SKIP);
  return {
    kind: "rageSpend", target: target.skill, value, cost,
    ...(skipChance && skipChance <= 100 ? { skipChance } : {}),
  };
}

const ATTUNEMENT_GAIN_RULES: ReadonlyArray<{
  readonly gainStatId: string;
  readonly gainElement: ElementalDamageType;
  readonly lessStatId: string;
  readonly lessElements: readonly [ElementalDamageType, ElementalDamageType];
}> = [
  {
    gainStatId: "non_skill_base_all_damage_%_to_gain_as_cold",
    gainElement: "Cold",
    lessStatId: "support_fire_and_lightning_damage_+%_final",
    lessElements: ["Fire", "Lightning"],
  },
  {
    gainStatId: "non_skill_base_all_damage_%_to_gain_as_fire",
    gainElement: "Fire",
    lessStatId: "support_cold_and_lightning_damage_+%_final",
    lessElements: ["Cold", "Lightning"],
  },
  {
    gainStatId: "non_skill_base_all_damage_%_to_gain_as_lightning",
    gainElement: "Lightning",
    lessStatId: "support_cold_and_fire_damage_+%_final",
    lessElements: ["Cold", "Fire"],
  },
];

const MORE_ELEMENTAL_DAMAGE_STATS: Readonly<Record<string, { readonly attackOnly: boolean }>> = {
  "support_attack_skills_elemental_damage_+%_final": { attackOnly: true },
  "support_gem_elemental_damage_+%_final": { attackOnly: false },
};

function extractElementalHitDamageBonus(
  support: SupportDefinition,
): { readonly value: number; readonly bonus: DamagePartBonus } | undefined {
  if (!support.requireSkillTypes.includes("Hit")) return;
  if (support.effects.length !== 1) return;
  const effect = support.effects[0];
  if (!effect?.statId || effect.value === undefined || !Number.isFinite(effect.value) || effect.value <= 0) {
    return;
  }

  const agreesWithConstantStat = (statId: string, expected: number): boolean => {
    const matches = support.constantStats.filter((stat) => stat.id === statId);
    return matches.length === 1 && matches[0]?.value === expected;
  };

  if (effect.kind === "addedDamage") {
    const rule = ATTUNEMENT_GAIN_RULES.find((entry) => entry.gainStatId === effect.statId);
    if (!rule || !agreesWithConstantStat(rule.gainStatId, effect.value)) return;
    const lessDrawbacks = support.drawbacks.filter(
      (entry) => entry.kind === "lessDamage" && entry.statId === rule.lessStatId,
    );
    const penalty = lessDrawbacks[0]?.value;
    if (
      lessDrawbacks.length !== 1 ||
      penalty === undefined ||
      !Number.isFinite(penalty) ||
      penalty >= 0 ||
      !agreesWithConstantStat(rule.lessStatId, penalty)
    ) {
      return;
    }
    return {
      value: effect.value,
      bonus: {
        kind: "gainAsElement",
        gainElement: rule.gainElement,
        lessElements: rule.lessElements,
        lessPercent: -penalty,
      },
    };
  }

  if (effect.kind === "moreDamage") {
    const meta = MORE_ELEMENTAL_DAMAGE_STATS[effect.statId];
    if (!meta || !agreesWithConstantStat(effect.statId, effect.value)) return;
    if (
      support.drawbacks.some(
        (entry) => entry.kind === "lessDamage" || entry.kind === "cannotDealDamageType",
      )
    ) {
      return;
    }
    return {
      value: effect.value,
      bonus: {
        kind: "moreElemental",
        attackOnly: meta.attackOnly,
      },
    };
  }

  return;
}

interface HeraldSingleHitPart {
  readonly partKind: HeraldAttackPartKind;
  readonly hitPart: NonNullable<SkillDefinition["skillParts"]>[number];
}

/**
 * Resolves the single non-DoT hit part of a persistent Herald Attack Buff
 * (e.g. Herald of Ice -> Explosion, Herald of Thunder -> Bolt) purely from
 * structured `skillTypes` and `skillParts` metadata.
 */
function getHeraldSingleHitPart(
  skill: SkillDefinition,
): HeraldSingleHitPart | undefined {
  const parts = skill.skillParts;
  if (!parts || parts.length < 2) return;
  if (
    !skill.skillTypes.includes("Herald") ||
    !skill.skillTypes.includes("Buff") ||
    !skill.skillTypes.includes("Attack")
  ) {
    return;
  }

  const hasNonHitBuff = parts.some(
    (part) => !part.dealsHitDamage && part.label === "Buff",
  );
  const hitParts = parts.filter(
    (part) => part.dealsHitDamage && !part.dealsDamageOverTime,
  );
  if (!hasNonHitBuff || hitParts.length !== 1) return;

  const hitPart = hitParts[0]!;
  const partKind: HeraldAttackPartKind | undefined =
    hitPart.label === "Explosion"
      ? "explosion"
      : hitPart.label === "Bolt"
        ? "bolt"
        : undefined;
  if (!partKind) return;

  return { partKind, hitPart };
}

function getDamagePartCondition(
  support: SupportDefinition,
  target: TargetSkillProfile,
): EffectCondition | undefined {
  const skill = target.skill;
  const parts = skill.skillParts;
  if (!parts || parts.length < 2) return;

  const extracted = extractElementalHitDamageBonus(support);
  if (!extracted) return;

  const { value, bonus } = extracted;
  if (bonus.kind === "moreElemental" && bonus.attackOnly && !skill.skillTypes.includes("Attack")) {
    return;
  }

  // Case 1: Persistent Herald/Buff with a single 100% physical-converted Attack Hit part
  // (e.g. Herald of Ice -> Explosion, Herald of Thunder -> Bolt).
  const heraldHitPart = getHeraldSingleHitPart(skill);
  if (heraldHitPart) {
    const { partKind, hitPart } = heraldHitPart;
    const conversions = hitPart.physicalConversion ?? [];
    const singleConv = conversions.length === 1 ? conversions[0] : undefined;
    if (
      singleConv &&
      singleConv.percent === 100 &&
      (singleConv.element === "Cold" ||
        singleConv.element === "Fire" ||
        singleConv.element === "Lightning")
    ) {
      return {
        kind: "heraldConvertedAttackPart",
        target: skill,
        value,
        partKind,
        convertedTo: singleConv.element,
        conversionPercent: singleConv.percent,
        bonus,
      };
    }
  }

  // Case 2: 2-part skill separating a direct hit part from a non-hit Damage over Time part
  // (e.g. Essence Drain: Projectile vs Damage over Time).
  if (parts.length === 2) {
    const hitParts = parts.filter((part) => part.dealsHitDamage && !part.dealsDamageOverTime);
    const dotOnlyParts = parts.filter((part) => !part.dealsHitDamage && part.dealsDamageOverTime === true);
    if (hitParts.length === 1 && dotOnlyParts.length === 1) {
      return {
        kind: "hitOnlyPartOverDoT",
        target: skill,
        value,
        bonus,
      };
    }
  }

  return;
}

const TARGET_LOW_LIFE_HIT_STAT_RE = /(?:^|_)vs_enemies_on_low_life(?:_|$)/i;
const SELF_LOW_LIFE_HIT_STAT_RE = /(?:^|_)while_on_low_life(?:_|$)/i;
const ANY_LOW_LIFE_STAT_RE = /(?:^|_)low_life(?:_|$)/i;

function getLowLifeHitDamageCondition(
  support: SupportDefinition,
  target: TargetSkillProfile,
): EffectCondition | undefined {
  if (!target.isPrimaryHit) return;

  let targetLowLifeMoreDamage: number | undefined;
  let selfLowLifeMoreDamage: number | undefined;
  let hasUnattributedMoreDamage = false;

  for (const effect of support.effects) {
    const statId = effect.statId?.trim();
    if (!statId) {
      if (effect.kind === "moreDamage") {
        hasUnattributedMoreDamage = true;
      }
      continue;
    }

    if (!ANY_LOW_LIFE_STAT_RE.test(statId)) {
      continue;
    }

    if (
      effect.kind !== "moreDamage" ||
      effect.value === undefined ||
      !Number.isFinite(effect.value) ||
      effect.value <= 0
    ) {
      return;
    }

    const isTarget = TARGET_LOW_LIFE_HIT_STAT_RE.test(statId);
    const isSelf = SELF_LOW_LIFE_HIT_STAT_RE.test(statId);
    if (isTarget === isSelf) {
      return;
    }

    if (isTarget) {
      if (targetLowLifeMoreDamage !== undefined) return;
      targetLowLifeMoreDamage = effect.value;
    } else {
      if (selfLowLifeMoreDamage !== undefined) return;
      selfLowLifeMoreDamage = effect.value;
    }
  }

  if (
    targetLowLifeMoreDamage === undefined &&
    selfLowLifeMoreDamage === undefined
  ) {
    return;
  }
  if (hasUnattributedMoreDamage) {
    return;
  }

  return {
    kind: "lowLifeHitDamage",
    target: target.skill,
    value: targetLowLifeMoreDamage ?? selfLowLifeMoreDamage!,
    thresholdPercent: LOW_LIFE_THRESHOLD_PERCENT,
    ...(targetLowLifeMoreDamage !== undefined
      ? { targetLowLifeMoreDamage }
      : {}),
    ...(selfLowLifeMoreDamage !== undefined ? { selfLowLifeMoreDamage } : {}),
  };
}

/** Applies to all skills in the slot, because each of them can kill on its own. */
function getKillExplosionCondition(
  support: SupportDefinition,
  { skill: target }: TargetSkillProfile,
  eligibleTargets: readonly TargetSkillProfile[],
): EffectCondition | undefined {
  const explosion = getKillExplosion(support);
  const triggeredBy = eligibleTargets
    .map(({ skill }) => skill)
    .filter(({ skillTypes }) => skillTypes.includes("Hit"));
  if (!explosion?.damage || triggeredBy.length === 0) return;
  return {
    kind: "killExplosion",
    target,
    value: explosion.damage.lifePercent,
    explosion: { ...explosion, damage: explosion.damage },
    triggeredBy,
  };
}

function getEffectCondition(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  target: TargetSkillProfile,
  secondaryTargets: readonly TargetSkillProfile[],
): EffectCondition | undefined {
  const rage = getRageCondition(support, signals, target);
  const part = getPartCondition(support, signals, target);
  const damagePart = getDamagePartCondition(support, target);
  const mark = getMarkCondition(support, target);
  const endurance = getEnduranceTriggerCondition(support, signals, target);
  const stunBuff = getHeavyStunDamageBuffCondition(support, signals, target, secondaryTargets);
  const lowLifeHit = getLowLifeHitDamageCondition(support, target);
  const special = [rage, part, damagePart, mark, endurance, stunBuff, lowLifeHit].filter(
    (entry): entry is EffectCondition => entry !== undefined,
  );
  if (special.length > 1) return;
  let result = special[0];
  for (const effect of support.effects) {
    const rule = CONDITION_RULES.find((entry) => entry.statId === effect.statId);
    if (!rule) continue;
    const { value } = effect;
    if (result || effect.kind !== rule.kind || value === undefined ||
        !Number.isFinite(value) || value <= 0) return;

    const { mechanic } = rule;
    const self = signals.selfTriggerMechanics.has(mechanic);
    const state = signals.targetStateMechanics.has(mechanic);
    if ("consumes" in rule) {
      if (!state || self || !signals.blockedMechanics.has(mechanic) ||
          signals.explicitConsumes.has(mechanic) !== rule.consumes) return;
      const heraldHitPart =
        rule.condition === "consumeFrozen"
          ? getHeraldSingleHitPart(target.skill)
          : undefined;
      result =
        heraldHitPart?.partKind === "explosion" &&
        target.skill.consumes.includes("Freeze") &&
        heraldHitPart.hitPart.blockedMechanics?.includes("Freeze") === true
          ? { target: target.skill, value, kind: "heraldExplosionConsumeFrozen" }
          : { target: target.skill, value, kind: rule.condition };
    } else {
      if (!self || state) return;
      result = {
        target: target.skill,
        value: rule.unit === "ms" ? value / 1000 : value,
        kind: target.blockedMechanics.has(mechanic) ? rule.blocked
          : rule.condition === "coldExposure" && target.freezesPrimed && target.empowersOnFrozenHit
            ? "primedColdExposure"
            : rule.condition,
      };
    }
  }
  return result;
}

interface SupportTargetScoreResult {
  readonly effectCondition?: EffectCondition;
  readonly lunarDurationModel?: LunarBlessingDurationModel;
  readonly cardDisplay?: SupportCardDisplayDecision;
  readonly score: number;
  readonly gain: SupportGain;
  /** Part of `score` that comes from `gain`. */
  readonly gainPoints: number;
  readonly fillsMissingMechanics: readonly MechanicTag[];
  readonly matchedFocusTags: readonly string[];
  readonly rankingReasons: readonly SupportRankingReason[];
  readonly hasBlockingConflict: boolean;
  /** The support stops this skill from causing what planned notables build on. */
  readonly passiveConflict?: SupportRankingReason;
}

const BLOCKED_MECHANIC_DISPLAY_ORDER: Readonly<
  Partial<Record<MechanicTag, number>>
> = {
  Freeze: 1,
  Ignite: 2,
  Shock: 3,
  Bleed: 4,
  Poison: 5,
  Stun: 6,
  ArmourBreak: 7,
  Rage: 8,
  Chill: 20,
};

function sortBlockedMechanicsForDisplay(
  mechanics: ReadonlySet<MechanicTag>,
): MechanicTag[] {
  return [...mechanics].sort((a, b) => {
    const orderA = BLOCKED_MECHANIC_DISPLAY_ORDER[a] ?? 10;
    const orderB = BLOCKED_MECHANIC_DISPLAY_ORDER[b] ?? 10;
    if (orderA !== orderB) return orderA - orderB;
    return a.localeCompare(b, "en");
  });
}

/** The enemy still builds up towards the stun, so bonuses to that keep working. */
const KEEPS_STUN_BUILDUP_STAT_RE = /_allow_stun_buildup$/;

/** Planned notables and ascendancy nodes that lose their use if the skills of this slot cannot cause `mechanic`. */
function findNotablesUsing(
  mechanic: MechanicTag,
  support: SupportDefinition,
  { blockedMechanics }: SupportRankingSignals,
  { passives, currentSlotId }: ScoringContext,
): readonly PlannedPassiveName[] {
  if (
    mechanic === "Stun" &&
    support.stats.some((stat) => KEEPS_STUN_BUILDUP_STAT_RE.test(stat))
  ) {
    return [];
  }
  const notables = new Map<string, PlannedPassiveName>();
  for (const { notable, mechanics, isGroup, slotIds } of passives?.mechanicUses ?? []) {
    if (
      mechanics.includes(mechanic) &&
      (!isGroup || mechanics.every((other) => blockedMechanics.has(other))) &&
      (!slotIds || (currentSlotId !== undefined && slotIds.includes(currentSlotId)))
    ) {
      notables.set(notable.en, notable);
    }
  }
  return [...notables.values()];
}

function collectSameSlotTargetDependencies(
  otherSocketedSupportsForTarget: readonly SupportDefinition[],
): ReadonlySet<MechanicTag> {
  const required = new Set<MechanicTag>();
  for (const other of otherSocketedSupportsForTarget) {
    const otherSignals = analyzeSupportRankingSignals(other);
    for (const mechanic of otherSignals.selfTriggerMechanics) {
      required.add(mechanic);
    }
    for (const mechanic of otherSignals.selfScalingMechanics) {
      required.add(mechanic);
    }
  }
  return required;
}

function collectSiblingTargetConsumedMechanics(
  target: TargetSkillProfile,
  ctx: ScoringContext,
): ReadonlySet<MechanicTag> {
  const consumed = new Set<MechanicTag>(ctx.otherSlotsConsumedMechanics);
  const siblingTargets =
    target.targetKind !== "socketed"
      ? ctx.socketedTargets
      : [
          ctx.mainTarget,
          ...ctx.socketedTargets.filter(
            (candidate) => candidate.skill.id !== target.skill.id,
          ),
        ];
  for (const sibling of siblingTargets) {
    if (sibling.skill.id === target.skill.id) continue;
    for (const mechanic of sibling.skill.consumes) {
      consumed.add(mechanic);
    }
  }
  return consumed;
}

function scoreSupportForTarget(
  support: SupportDefinition,
  signals: SupportRankingSignals,
  target: TargetSkillProfile,
  ctx: ScoringContext,
  otherSameSlotDependencies: ReadonlySet<MechanicTag>,
  coveredBy: readonly LocalizedText[],
): SupportTargetScoreResult {
  let score = 0;
  const reasons: SupportRankingReason[] = [];
  let hasBlockingConflict = false;
  // Such an explosion uses the skill's element and ailment, but strengthens neither.
  const killExplosion = getKillExplosion(support);
  const conflictedMechanics = new Set<MechanicTag>();

  const isCooldownPayoffAttack =
    ctx.role === "payoff" && target.hasOwnCooldown && target.isPrimaryAttack;

  // 2. Open macro combo gaps (#38 baseline)
  const gainedMechanics = getGainedMechanics(support.addsProduces, ctx.chargeGains);
  if (ctx.role === "setup" && gainedMechanics.length > 0) {
    score += 10;
  }

  // Use the same evidence for the gap bonus and the trigger reason below.
  function provesSelfTrigger(mechanic: MechanicTag): boolean {
    // Other stun data also covers buildup, light stuns and stuns on the player.
    if (mechanic === "Stun") {
      return target.heavyStunsPrimed && !signals.blockedMechanics.has(mechanic);
    }
    if (!target.selfProduces.has(mechanic) || signals.blockedMechanics.has(mechanic)) {
      return false;
    }
    // Neither buildup nor a cull proves that this hit will inflict Freeze.
    return mechanic !== "Freeze";
  }

  const grantable = support.addsProduces.filter(
    (mechanic) => !target.blockedMechanics.has(mechanic) && !signals.blockedMechanics.has(mechanic),
  );
  const fillsMissingMechanics = getGainedMechanics(grantable, ctx.chargeGains).filter((mechanic) => {
    if (
      !ctx.missingMechanicsSet.has(mechanic) ||
      support.triggerMechanics?.includes("Freeze") ||
      target.blockedMechanics.has(mechanic) ||
      signals.blockedMechanics.has(mechanic)
    ) {
      return false;
    }
    for (const trigger of signals.selfTriggerMechanics) {
      // Full break gates the follow-up effect, not the initial break.
      // Stages that add break on physical hit still need physical damage.
      if (mechanic === "ArmourBreak" && trigger === mechanic) {
        if (support.triggerMechanics?.includes(trigger) && !target.hasPhysicalHit) return false;
      } else if (!provesSelfTrigger(trigger)) {
        return false;
      }
    }
    for (const requiredState of signals.targetStateMechanics) {
      if (requiredState === mechanic) continue;
      if (
        !target.selfProduces.has(requiredState) &&
        !ctx.externalBuildProducers.has(requiredState)
      ) {
        return false;
      }
    }
    return true;
  });
  if (fillsMissingMechanics.length > 0) {
    score += 50 + (fillsMissingMechanics.length - 1) * 15;
    for (const mechanic of fillsMissingMechanics) {
      reasons.push(
        createSupportRankingReason({
          kind: "provenSynergy",
          code: "fillsMissingComboMechanic",
          target: target.targetRef,
          mechanic,
          conditionScope: "targetState",
        }),
      );
    }
  }

  // 3. Ailment conflicts
  let blocksFocusedOrSkillAilment = false;
  const targetExternalConsumers = collectSiblingTargetConsumedMechanics(
    target,
    ctx,
  );
  const blockedConflictReasons: SupportRankingReason[] = [];
  const blockedTradeoffReasons: SupportRankingReason[] = [];
  const blockedUncertainReasons: SupportRankingReason[] = [];
  const passiveConflicts: SupportRankingReason[] = [];
  const addPassiveConflict = (reason: SupportRankingReason) => {
    if (reason.passiveNotables) passiveConflicts.push(reason);
    return reason;
  };

  for (const blocked of sortBlockedMechanicsForDisplay(signals.blockedMechanics)) {
    const isConsumedPayoff =
      signals.explicitConsumes.has(blocked) && ctx.role === "payoff";
    if (isConsumedPayoff) {
      continue;
    }

    const capability = assessTargetOwnMechanicCapability(target, blocked);
    if (capability.status === "alreadyBlocked" || capability.status === "none") {
      continue;
    }

    // Without evidence that the skill can cause it, the tree loses nothing.
    const passiveNotables =
      capability.status === "proven" || capability.reason === "unprovenHitElement"
        ? findNotablesUsing(blocked, support, signals, ctx)
        : [];
    const hasProfileGoal = ctx.explicitFocusMechanics.has(blocked);
    const hasMechanicalDependency =
      passiveNotables.length > 0 ||
      ctx.missingMechanicsSet.has(blocked) ||
      targetExternalConsumers.has(blocked) ||
      otherSameSlotDependencies.has(blocked);
    const hasRelevantContext = hasProfileGoal || hasMechanicalDependency;

    if (capability.status === "proven") {
      if (hasRelevantContext) {
        blocksFocusedOrSkillAilment = true;
        const conflict = addPassiveConflict(
          createSupportRankingReason({
            kind: "provenConflict",
            code: capability.primedOnly
              ? "supportBlocksTargetPrimedFreeze"
              : "supportBlocksTargetOrFocusAilment",
            target: target.targetRef,
            mechanic: blocked,
            conditionScope: "selfTrigger",
            passiveNotables,
          }),
        );
        // A consumer needs an already frozen enemy, even when it prevents new freezes.
        if (blocked !== "Freeze" || !signals.explicitConsumes.has(blocked)) {
          blockedConflictReasons.push(conflict);
        }
      } else if (blocked !== "Freeze" || !signals.explicitConsumes.has(blocked)) {
        blockedTradeoffReasons.push(
          createSupportRankingReason({
            kind: "localTradeoff",
            code: capability.primedOnly
              ? "supportBlocksTargetPrimedFreezeTradeoff"
              : "supportBlocksTargetOwnAilmentTradeoff",
            target: target.targetRef,
            mechanic: blocked,
            conditionScope: "selfTrigger",
          }),
        );
      }
      continue;
    }

    // capability.status === "uncertain": missing, contradictory, or unproven hit-element evidence
    // A default ailment of a secondary skill counts once the player asks for it.
    // Needs of other skills are not enough, they may have a better source.
    if (
      capability.reason === "unprovenHitElement" &&
      hasProfileGoal &&
      secondaryHitCanInflict(target, blocked)
    ) {
      blocksFocusedOrSkillAilment = true;
    }
    if (capability.reason === "contradictory" || hasRelevantContext) {
      blockedUncertainReasons.push(
        addPassiveConflict(
          createSupportRankingReason({
            kind: "openCondition",
            code: "supportBlocksUncertainTargetAilment",
            target: target.targetRef,
            mechanic: blocked,
            conditionScope: "selfTrigger",
            passiveNotables,
          }),
        ),
      );
    }
  }

  if (blockedConflictReasons.length > 0) {
    reasons.push(blockedConflictReasons[0]!);
  } else if (blockedTradeoffReasons.length > 0) {
    reasons.push(blockedTradeoffReasons[0]!);
  } else if (blockedUncertainReasons.length > 0) {
    reasons.push(blockedUncertainReasons[0]!);
  }

  if (blocksFocusedOrSkillAilment) {
    score -= ctx.role === "setup" ? 24 : 16;
  }

  // 4. Three-way trigger & prerequisite evaluation:
  //    (a) selfTriggerMechanics / selfScalingMechanics -> must be inflicted by THIS target skill
  //    (b) targetStateMechanics -> existing target state / external build producer vs bare profile goal
  //    (c) unknown/runtime conditions & primary execution mismatches
  for (const mechanic of signals.selfTriggerMechanics) {
    if (mechanic === "Stun" ? !canHeavyStun(target) : target.blockedMechanics.has(mechanic)) {
      score -= 45;
      hasBlockingConflict = true;
      conflictedMechanics.add(mechanic);
      reasons.push(
        createSupportRankingReason({
          kind: "provenConflict",
          code: "targetBlocksSelfTriggerMechanic",
          target: target.targetRef,
          mechanic,
          conditionScope: "selfTrigger",
        }),
      );
    } else if (mechanic === "Freeze" && target.selfProduces.has(mechanic) &&
        !signals.blockedMechanics.has(mechanic)) {
      // Rank a known conditional path above an unknown trigger, without gap credit.
      const freezeCode = !target.freezesPrimed
        ? "freezeBuildupOnly"
        : target.freezeBuildup === "none"
          ? "freezePrimedWithoutBuildup"
          : "freezePrimedTarget";
      const preparationSources =
        freezeCode === "freezePrimedWithoutBuildup"
          ? ctx.freezeBuildupSources.filter(
              (source) => source.skillId !== target.skill.id,
            )
          : undefined;
      reasons.push(createSupportRankingReason({
        kind: "conditionalSynergy",
        code: freezeCode,
        target: target.targetRef,
        mechanic,
        conditionScope: "selfTrigger",
        ...(preparationSources && preparationSources.length > 0
          ? { preparationSources }
          : {}),
      }));
    } else if (provesSelfTrigger(mechanic)) {
      score += 8;
      reasons.push(
        createSupportRankingReason({
          kind: "provenSynergy",
          code: "provenSelfTriggerMechanic",
          target: target.targetRef,
          mechanic,
          conditionScope: "selfTrigger",
        }),
      );
    } else {
      // External build producers or bare profile goals do NOT prove that THIS
      // target skill itself triggers the mechanic.
      const hasProfileGoal = ctx.focusMechanics.has(mechanic);
      const isExplicitConsume = signals.explicitConsumes.has(mechanic);
      score -= hasProfileGoal
        ? isExplicitConsume
          ? 12
          : 10
        : isExplicitConsume
          ? 26
          : 18;
      reasons.push(
        createSupportRankingReason({
          kind: "openCondition",
          code: "unprovenSelfTriggerMechanic",
          target: target.targetRef,
          mechanic,
          conditionScope: hasProfileGoal ? "profileGoal" : "selfTrigger",
          ...(hitCanInflict(target, mechanic) && !signals.blockedMechanics.has(mechanic)
            ? { preparationSources: [toSourceRef(target)] }
            : {}),
        }),
      );
    }
  }

  if (
    killExplosion?.stateFromDamage &&
    !target.allDamageTypes.has(killExplosion.stateFromDamage)
  ) {
    score -= 18;
    reasons.push(
      createSupportRankingReason({
        kind: "openCondition",
        code: "unprovenSelfTriggerMechanic",
        target: target.targetRef,
        mechanic: killExplosion.state,
        conditionScope: "selfTrigger",
      }),
    );
  }

  for (const mechanic of signals.selfScalingMechanics) {
    if (signals.selfTriggerMechanics.has(mechanic)) continue;
    const noBuildup = mechanic === "Freeze" && target.freezeBuildup === "none" &&
      !target.blockedMechanics.has(mechanic) &&
      support.effects.some((effect) => effect.statId?.endsWith("hit_damage_freeze_multiplier_+%_final"));
    if (noBuildup || target.blockedMechanics.has(mechanic)) {
      score -= 45;
      hasBlockingConflict = true;
      conflictedMechanics.add(mechanic);
      reasons.push(
        createSupportRankingReason({
          kind: "provenConflict",
          code: noBuildup ? "noFreezeBuildup" : "targetBlocksSelfTriggerMechanic",
          target: target.targetRef,
          mechanic,
          conditionScope: "selfTrigger",
        }),
      );
    }
  }

  /** Skills of the plan whose hits can cause the ailment, unless this support prevents it. */
  const getHitSources = (mechanic: MechanicTag) => {
    const sources = ctx.planTargets
      .filter((source) => source.skill.id !== target.skill.id || !signals.blockedMechanics.has(mechanic))
      .filter((source) => hitCanInflict(source, mechanic))
      .map((source) => toSourceRef(source));
    return [...new Map(sources.map((source) => [source.skillId, source])).values()];
  };
  let unmetExplicitTargetState = 0;
  let unmetImplicitTargetState = 0;
  for (const mechanic of signals.targetStateMechanics) {
    if (signals.selfTriggerMechanics.has(mechanic)) continue;
    const isExplicit = signals.explicitConsumes.has(mechanic);
    if (mechanic === "Freeze" && target.selfProduces.has(mechanic) &&
        signals.blockedMechanics.has(mechanic)) {
      // The target cannot supply its own prerequisite once this stage is socketed.
      reasons.push(createSupportRankingReason({
        kind: "conditionalSynergy",
        code: "requiresFrozenTarget",
        target: target.targetRef,
        mechanic,
        conditionScope: "targetState",
      }));
    } else if (ctx.buildActiveProducers.has(mechanic)) {
      score += isExplicit ? 10 : 6;
      reasons.push(
        createSupportRankingReason({
          kind: "provenSynergy",
          code: "provenTargetStateMechanic",
          target: target.targetRef,
          mechanic,
          conditionScope: "targetState",
        }),
      );
    } else if (killExplosion && hitCanInflict(target, mechanic)) {
      // E.g. any cold hit can freeze. The card names the state, so this is no gap.
      continue;
    } else if (ctx.focusMechanics.has(mechanic)) {
      // Bare profile goal is separated from an active producer in the build
      score -= isExplicit ? 14 : 10;
      reasons.push(
        createSupportRankingReason({
          kind: "openCondition",
          code: "targetStateProfileGoalOnly",
          target: target.targetRef,
          mechanic,
          preparationSources: getHitSources(mechanic),
          conditionScope: "profileGoal",
        }),
      );
    } else {
      if (isExplicit) {
        unmetExplicitTargetState += 1;
      } else {
        unmetImplicitTargetState += 1;
      }
      reasons.push(
        createSupportRankingReason({
          kind: "openCondition",
          code: "unmetTargetStateMechanic",
          target: target.targetRef,
          mechanic,
          preparationSources: getHitSources(mechanic),
          conditionScope: "targetState",
        }),
      );
    }
  }
  if (unmetExplicitTargetState > 0) {
    score -= 26 + (unmetExplicitTargetState - 1) * 10;
  }
  if (unmetImplicitTargetState > 0) {
    score -= 18 + (unmetImplicitTargetState - 1) * 8;
  }

  // 5. Direct primary-skill effect signals (reusing #147 signals & #79 ranged classification)
  const hasPayoffLessDamage =
    ctx.role === "payoff" &&
    hasRelevantLessDamageDrawback(support, signals, target, ctx);

  // 5a. Speed (attack speed strictly for primary Attacks, cast speed strictly for primary Spells)
  const { speedProfile } = signals;
  if (speedProfile.hasPositiveSpeed) {
    const attackSpeedApplies =
      target.isPrimaryAttack && speedProfile.appliesToAttack;
    const castSpeedApplies =
      target.isPrimarySpell &&
      !target.isPrimaryAttack &&
      speedProfile.appliesToCast;

    if (attackSpeedApplies && target.blocksAttackSpeedMod) {
      score -= 30;
      hasBlockingConflict = true;
      reasons.push(
        createSupportRankingReason({
          kind: "provenConflict",
          code: "targetBlocksSpeedModification",
          target: target.targetRef,
          conditionScope: "runtimeState",
        }),
      );
    } else if (castSpeedApplies && target.blocksCastSpeedMod) {
      score -= 30;
      hasBlockingConflict = true;
      reasons.push(
        createSupportRankingReason({
          kind: "provenConflict",
          code: "targetBlocksSpeedModification",
          target: target.targetRef,
          conditionScope: "runtimeState",
        }),
      );
    } else if (attackSpeedApplies) {
      if (!speedProfile.isConditional && !hasPayoffLessDamage) {
        if (isCooldownPayoffAttack) {
          score += 6;
          reasons.push(
            createSupportRankingReason({
              kind: "localTradeoff",
              code: "cooldownLimitedAttackSpeed",
              target: target.targetRef,
              conditionScope: "runtimeState",
            }),
          );
        } else {
          score += 14;
          reasons.push(
            createSupportRankingReason({
              kind: "directBenefit",
              code: "directAttackSpeedForAttack",
              target: target.targetRef,
            }),
          );
        }
      } else if (speedProfile.conditionKind === "whileNotAtMaxRage") {
        score += isCooldownPayoffAttack ? 1 : 4;
        reasons.push(
          createSupportRankingReason({
            kind: "openCondition",
            code: "conditionalSpeedWhileNotAtMaxRage",
            target: target.targetRef,
            mechanic: "Rage",
            conditionScope: "runtimeState",
          }),
        );
      } else if (speedProfile.isConditional && !signals.hasUsageConditionDrawback) {
        score += isCooldownPayoffAttack ? 1 : 4;
        reasons.push(
          createSupportRankingReason({
            kind: "openCondition",
            code: "unknownRuntimeCondition",
            target: target.targetRef,
            conditionScope: "runtimeState",
          }),
        );
      }
    } else if (castSpeedApplies) {
      if (!speedProfile.isConditional && !hasPayoffLessDamage) {
        score += 12;
        reasons.push(
          createSupportRankingReason({
            kind: "directBenefit",
            code: "directCastSpeedForSpell",
            target: target.targetRef,
          }),
        );
      } else if (speedProfile.isConditional && !signals.hasUsageConditionDrawback) {
        score += 4;
        reasons.push(
          createSupportRankingReason({
            kind: "openCondition",
            code: "unknownRuntimeCondition",
            target: target.targetRef,
            conditionScope: "runtimeState",
          }),
        );
      }
    }
  }

  // 5b. Distance damage scaling (Close Combat vs Longshot separated via primary execution)
  if (signals.hasCloseRangeDamage) {
    if (target.isPurePrimaryMelee) {
      score += 14;
      reasons.push(
        createSupportRankingReason({
          kind: "directBenefit",
          code: "closeRangeDamageForMelee",
          target: target.targetRef,
          conditionScope: "range",
        }),
      );
    } else if (target.isPrimaryRanged) {
      score -= 8;
      reasons.push(
        createSupportRankingReason({
          kind: "openCondition",
          code: "closeRangeOnRangedTarget",
          target: target.targetRef,
          conditionScope: "range",
        }),
      );
    } else if (target.isHybridMeleeRanged) {
      score += 4;
    }
  }
  if (signals.hasFarRangeDamage) {
    if (target.isPrimaryRanged) {
      score += 14;
      reasons.push(
        createSupportRankingReason({
          kind: "directBenefit",
          code: "farRangeDamageForRanged",
          target: target.targetRef,
          conditionScope: "range",
        }),
      );
    } else if (target.isPurePrimaryMelee) {
      score -= 10;
      reasons.push(
        createSupportRankingReason({
          kind: "openCondition",
          code: "farRangeOnMeleeTarget",
          target: target.targetRef,
          conditionScope: "range",
        }),
      );
    } else if (target.isHybridMeleeRanged) {
      score += 4;
    }
  }

  // 5c. Unconditional Rage generation on melee hits counts as a directly usable
  //     resource (pure Rage consumers and conditional Darkness/Bleed Rage
  //     sources do NOT receive this direct melee-hit resource bonus).
  const hasUnmetRageTrigger =
    unmetExplicitTargetState > 0 || unmetImplicitTargetState > 0;
  if (
    signals.hasDirectMeleeHitRageGeneration &&
    target.isPrimaryMelee &&
    target.isPrimaryAttack
  ) {
    if (target.blockedMechanics.has("Rage")) {
      score -= 35;
      hasBlockingConflict = true;
      conflictedMechanics.add("Rage");
      reasons.push(
        createSupportRankingReason({
          kind: "provenConflict",
          code: "targetBlocksSelfTriggerMechanic",
          target: target.targetRef,
          mechanic: "Rage",
          conditionScope: "selfTrigger",
        }),
      );
    } else if (!hasUnmetRageTrigger) {
      if (isCooldownPayoffAttack) {
        const hasOpenRageNeed =
          ctx.missingMechanicsSet.has("Rage") ||
          targetExternalConsumers.has("Rage");
        const hasRageGoal = ctx.focusMechanics.has("Rage");
        const hasExistingRageSource =
          target.selfProduces.has("Rage") ||
          ctx.externalBuildProducers.has("Rage");

        score += hasOpenRageNeed
          ? 8
          : hasExistingRageSource
            ? 2
            : hasRageGoal
              ? 6
              : 4;
        reasons.push(
          createSupportRankingReason({
            kind: "openCondition",
            code: "cooldownLimitedRageGeneration",
            target: target.targetRef,
            mechanic: "Rage",
            conditionScope: "runtimeState",
          }),
        );
        if (hasRageGoal) {
          score += hasExistingRageSource ? 4 : 6;
          reasons.push(
            createSupportRankingReason({
              kind: "provenSynergy",
              code: "focusRageGenerationMatch",
              target: target.targetRef,
              mechanic: "Rage",
              focusTag: "Rage",
            }),
          );
        }
      } else {
        score += 14;
        reasons.push(
          createSupportRankingReason({
            kind: "directBenefit",
            code: "rageGenerationOnMeleeHit",
            target: target.targetRef,
            mechanic: "Rage",
          }),
        );
        if (ctx.focusMechanics.has("Rage")) {
          score += 10;
          reasons.push(
            createSupportRankingReason({
              kind: "provenSynergy",
              code: "focusRageGenerationMatch",
              target: target.targetRef,
              mechanic: "Rage",
              focusTag: "Rage",
            }),
          );
        }
      }
    }
  }

  // 5d. Unknown / runtime conditions & DoT-only mismatch on primary hit skills
  if (signals.isDoTOnlySupport && !target.isPrimaryDoT && target.isPrimaryHit) {
    score -= 16;
    reasons.push(
      createSupportRankingReason({
        kind: "openCondition",
        code: "dotSupportOnNonDotTarget",
        target: target.targetRef,
        conditionScope: "damageType",
      }),
    );
  }
  if (signals.hasUsageConditionDrawback) {
    score -= 10;
    reasons.push(
      createSupportRankingReason({
        kind: "openCondition",
        code: "usageOrCooldownCondition",
        target: target.targetRef,
        conditionScope: "runtimeState",
      }),
    );
  }
  if (signals.hasAddedCooldownDrawback && !target.hasOwnCooldown) {
    score -= 10;
    reasons.push(
      createSupportRankingReason({
        kind: "openCondition",
        code: "usageOrCooldownCondition",
        target: target.targetRef,
        conditionScope: "runtimeState",
      }),
    );
  }
  if (
    signals.requiresMinionCondition &&
    !target.isMinionOrTotem &&
    !ctx.buildHasMinionFocus
  ) {
    score -= 14;
    reasons.push(
      createSupportRankingReason({
        kind: "openCondition",
        code: "unknownRuntimeCondition",
        target: target.targetRef,
        conditionScope: "runtimeState",
      }),
    );
  }
  if (
    signals.requiresChargeHeldCondition &&
    !CHARGE_MECHANICS.some((charge) => ctx.buildActiveProducers.has(charge))
  ) {
    score -= 12;
    reasons.push(
      createSupportRankingReason({
        kind: "openCondition",
        code: "unknownRuntimeCondition",
        target: target.targetRef,
        conditionScope: "runtimeState",
      }),
    );
  }
  if (signals.hasUnknownRuntimeCondition) {
    score -= 10;
    reasons.push(
      createSupportRankingReason({
        kind: "openCondition",
        code: "unknownRuntimeCondition",
        target: target.targetRef,
        conditionScope: "runtimeState",
      }),
    );
  }

  // Off-element penalty: support is strictly scoped to a single foreign element
  // that neither the target skill nor the build focuses on.
  if (
    !signals.isElementalUniversal &&
    signals.damageTypes.size > 0 &&
    target.allDamageTypes.size > 0
  ) {
    const hasOverlapWithSkillOrBuild = [...signals.damageTypes].some(
      (dmgType) =>
        target.allDamageTypes.has(dmgType) || ctx.focusDamageTypes.has(dmgType),
    );
    if (!hasOverlapWithSkillOrBuild) {
      score -= 12;
    }
  }

  // 6. Relative gain of the skill in the areas this role cares about (#231)
  const gemSkill =
    target.targetKind === "socketed" ? target.skill : ctx.mainTarget.skill;
  // A secondary skill starts from where the main skill hits, e.g. Shred's Ice
  // Fragments burst out of the enemy in front of the player.
  const reaches = [
    target.reach,
    ...(target.targetKind === "secondary" ? [ctx.mainTarget.reach] : []),
  ];
  const { gain, points } = evaluateSupportGain({
    support,
    signals,
    target,
    role: ctx.role,
    gemSkill,
    coveredBy,
    gainSources: readGainSources(
      gemSkill,
      target,
      ctx.buildGainBuffs,
      ctx.skillLevels,
      ctx.passives,
    ),
    treeAttackIncrease: ctx.passives?.attackIncrease ?? 0,
    attackIncreaseNodes: ctx.passives?.attackIncreaseNodes ?? [],
    treeUptime: readTreeUptime(target.skill, ctx.passives?.uptime),
    skillLevels: ctx.skillLevels,
    hasUnprovenTrigger:
      hasBlockingConflict ||
      reasons.some(({ code }) => code === "unprovenSelfTriggerMechanic"),
    hasUnmetCondition: unmetExplicitTargetState > 0 || unmetImplicitTargetState > 0,
    reaches,
  });
  score += points;

  // 6b. Damage-type conflicts. The gain already contains the lost damage, so
  //     only a support that mainly takes damage away is a conflict.
  const blockedShare = getDamageShare(signals.blockedDamageTypes, target);
  const damagePercent = gain.areas.find(
    ({ area, percent }) => area === "damage" && percent !== undefined,
  )?.percent;
  const hasDamageTypeConflict = blockedShare >= 0.5 && (damagePercent ?? 0) < 1;
  const blocksFocusDamageType = [...signals.blockedDamageTypes].some((type) =>
    ctx.focusDamageTypes.has(type),
  );
  if (hasDamageTypeConflict) {
    score -= 28;
  } else if (blocksFocusDamageType) {
    score -= 16;
  }
  if (blockedShare > 0 || blocksFocusDamageType) {
    reasons.push(
      createSupportRankingReason({
        kind: hasDamageTypeConflict ? "provenConflict" : "localTradeoff",
        code: hasDamageTypeConflict
          ? "supportBlocksTargetDamageType"
          : blockedShare > 0
            ? "supportCutsPartOfTargetDamage"
            : "supportCutsFocusDamageType",
        target: target.targetRef,
        conditionScope: "damageType",
      }),
    );
  }

  // Another skill of the build needs this state itself (e.g. Shred and Freeze),
  // so consuming it here only makes sense if this skill is the payoff.
  if (
    ctx.role !== "payoff" &&
    [...signals.explicitConsumes].some((mechanic) =>
      ctx.otherSlotsNeededStates.has(mechanic),
    )
  ) {
    score -= 16;
  }

  // 7. Build Focus-Tag matching (transparent & reflected in UI badges)
  const matchedFocusTags: string[] = [];
  let focusBonus = 0;
  let matchedSynergyFocusCount = 0;
  let matchedDamageFocusCount = 0;
  let matchedPlaystyleFocusCount = 0;

  if (!hasDamageTypeConflict) {
    for (const rawTag of ctx.focusTags) {
      const lower = rawTag.trim().toLowerCase();
      if (!lower) continue;

      // 6a. Ailment & synergy focus tags
      const mappedMechanics = FOCUS_TAG_TO_MECHANICS[lower];
      if (mappedMechanics) {
        const primaryMechanic = mappedMechanics[0];
        const hasConflictedPrimary =
          primaryMechanic !== undefined &&
          conflictedMechanics.has(primaryMechanic);
        if (hasConflictedPrimary) {
          continue;
        }
        const blocksPrimaryWithoutPayoffRole =
          primaryMechanic !== undefined &&
          signals.blockedMechanics.has(primaryMechanic) &&
          !(signals.explicitConsumes.has(primaryMechanic) && ctx.role === "payoff");
        const matchedMechanic =
          !blocksPrimaryWithoutPayoffRole &&
          mappedMechanics.some(
            (mechanic) =>
              !conflictedMechanics.has(mechanic) &&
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

      // 6b. Damage type focus tags
      const mappedDamageType = FOCUS_TAG_TO_DAMAGE_TYPE[lower];
      if (mappedDamageType) {
        if (killExplosion || signals.blockedDamageTypes.has(mappedDamageType)) {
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
            target,
            ctx,
          );
        if (isElementalMatch || isDirectMatch) {
          matchedFocusTags.push(rawTag);
          matchedDamageFocusCount += 1;
          const matchesSkillElement =
            target.primaryDamageTypes.has(mappedDamageType) ||
            (isElementalMatch && target.hasPrimaryElementalDamage);
          const weight = matchesSkillElement ? 14 : 9;
          focusBonus += matchedDamageFocusCount === 1 ? weight : 5;
        }
        continue;
      }

      // 6c. Playstyle / archetype / defense focus tags
      if (signals.playstyleTokens.has(lower)) {
        matchedFocusTags.push(rawTag);
        matchedPlaystyleFocusCount += 1;
        if (matchedPlaystyleFocusCount <= 2) {
          focusBonus += 5;
        }
      }
    }
  }
  // Matching tags are worth little if the skill may never trigger the bonus.
  const matchShare = gain.areas.some(({ reason }) => reason === "unprovenTrigger")
    ? 0.5
    : 1;
  score += Math.round(Math.min(focusBonus, 34) * matchShare);

  // 8. Target Skill affinity (separates primary damage types from secondary sub-effects)
  let skillAffinityBonus = 0;
  if (!hasDamageTypeConflict && !killExplosion) {
    const matchesPrimaryElementDirect = [...target.primaryDamageTypes].some(
      (dmgType) =>
        signals.damageTypes.has(dmgType) &&
        !isPureForeignAilmentSupportForDamageType(
          support,
          signals,
          dmgType,
          target,
          ctx,
        ),
    );
    const matchesPrimaryElementUniversal =
      target.hasPrimaryElementalDamage && signals.isElementalUniversal;
    // E.g. "Gain Lightning Damage as Chaos" names chaos, but a pure chaos skill
    // has no lightning damage to gain from.
    if (
      damagePercent !== 0 &&
      (matchesPrimaryElementDirect || matchesPrimaryElementUniversal)
    ) {
      skillAffinityBonus += 10;
      if (!hasBlockingConflict) {
        reasons.push(
          createSupportRankingReason({
            kind: "directBenefit",
            code: "directPrimaryDamageMatch",
            target: target.targetRef,
            conditionScope: "damageType",
          }),
        );
      }
    } else {
      // Secondary-only damage types (e.g. Shred's triggered Ice Fragments)
      // provide a minor secondary bonus without overriding primary attack scaling.
      const matchesSecondaryElementDirect = [...target.secondaryDamageTypes].some(
        (dmgType) =>
          signals.damageTypes.has(dmgType) &&
          !isPureForeignAilmentSupportForDamageType(
            support,
            signals,
            dmgType,
            target,
            ctx,
          ),
      );
      const matchesSecondaryElementUniversal =
        target.hasAnyElementalDamage &&
        !target.hasPrimaryElementalDamage &&
        signals.isElementalUniversal;
      if (matchesSecondaryElementDirect || matchesSecondaryElementUniversal) {
        skillAffinityBonus += 2;
      }
    }

    const matchesSkillMechanic =
      !blocksFocusedOrSkillAilment &&
      [...target.skillMechanics].some(
        (mechanic) =>
          !conflictedMechanics.has(mechanic) &&
          signals.mechanics.has(mechanic) &&
          (!signals.blockedMechanics.has(mechanic) ||
            (signals.explicitConsumes.has(mechanic) && ctx.role === "payoff")),
      );
    if (matchesSkillMechanic) {
      skillAffinityBonus += ctx.role === "setup" ? 12 : 10;
    }
  }
  score += Math.round(Math.min(skillAffinityBonus, 20) * matchShare);

  // Low-friction zero-mana tie-in (subtle)
  if (support.manaMultiplier === 0) {
    score += 3;
  }

  return {
    score,
    gain,
    gainPoints: points,
    fillsMissingMechanics,
    matchedFocusTags,
    rankingReasons: sortAndDeduplicateRankingReasons(reasons),
    hasBlockingConflict,
    ...pickPassiveConflict(passiveConflicts),
  };
}

/** A certain loss is worth more than a possible one. */
function pickPassiveConflict(
  conflicts: readonly SupportRankingReason[],
): Pick<SupportTargetScoreResult, "passiveConflict"> {
  const passiveConflict =
    conflicts.find(({ kind }) => kind === "provenConflict") ?? conflicts[0];
  return passiveConflict ? { passiveConflict } : {};
}

function resolveEligibleTargetsForSupport(
  ctx: ScoringContext,
  supportTargets: SupportTargetAttribution,
  targetFilter: SupportExplorerTargetFilter,
): readonly TargetSkillProfile[] {
  const targets: TargetSkillProfile[] = [];
  if (targetFilter !== "socketed" && supportTargets.supportsMainSkill) {
    targets.push(ctx.mainTarget);
  }
  if (targetFilter !== "socketed") {
    for (const effectId of supportTargets.supportedSecondaryEffectIds ?? []) {
      const target = ctx.secondaryTargets.get(effectId);
      if (target) targets.push(target);
    }
  }
  if (
    targetFilter !== "main" &&
    supportTargets.supportedSocketedSkillIds.length > 0
  ) {
    const supportedIdSet = new Set(supportTargets.supportedSocketedSkillIds);
    for (const socketedTarget of ctx.socketedTargets) {
      if (supportedIdSet.has(socketedTarget.skill.id)) {
        targets.push(socketedTarget);
      }
    }
  }
  return targets;
}

function resolveTargetBaselineWithoutCandidateFamily(
  target: TargetSkillProfile,
  candidateSupport: SupportDefinition,
  ctx: ScoringContext,
): {
  readonly baselineTarget: TargetSkillProfile;
  readonly otherSameSlotDependencies: ReadonlySet<MechanicTag>;
} {
  const rawSocketedForTarget =
    target.targetKind === "main"
      ? ctx.mainSocketedSupports
      : (ctx.socketedSupportsBySkillId.get(
          target.targetKind === "secondary"
            ? target.skill.grantedEffectId
            : target.skill.id,
        ) ?? []);

  const containsCandidateFamily = rawSocketedForTarget.some(
    (entry) =>
      entry.id === candidateSupport.id ||
      (candidateSupport.gemFamily.length > 0 &&
        entry.gemFamily === candidateSupport.gemFamily),
  );

  const otherSocketedForTarget = containsCandidateFamily
    ? rawSocketedForTarget.filter(
        (entry) =>
          entry.id !== candidateSupport.id &&
          (candidateSupport.gemFamily.length === 0 ||
            entry.gemFamily !== candidateSupport.gemFamily),
      )
    : rawSocketedForTarget;

  const baselineTarget = containsCandidateFamily
    ? buildTargetSkillProfile(
        target.skill,
        target.targetKind,
        otherSocketedForTarget,
      )
    : target;

  return {
    baselineTarget,
    otherSameSlotDependencies: collectSameSlotTargetDependencies(
      otherSocketedForTarget,
    ),
  };
}

function scoreSupportForContext(
  support: SupportDefinition,
  ctx: ScoringContext,
  supportTargets: SupportTargetAttribution,
  targetFilter: SupportExplorerTargetFilter,
): SupportTargetScoreResult {
  const signals = analyzeSupportRankingSignals(support);
  const eligibleTargets = resolveEligibleTargetsForSupport(
    ctx,
    supportTargets,
    targetFilter,
  );

  const coveredBy = findCoveringEffects(
    support,
    eligibleTargets.map(({ skill }) => skill),
    ctx.buildEffects,
  ).map(({ source }) => source.name);

  let bestResult: SupportTargetScoreResult | undefined;
  // Any socketed skill may lose the state, not only the one that ranks the support.
  const passiveConflicts: SupportRankingReason[] = [];
  let uniqueBaselineTarget: TargetSkillProfile | undefined;
  const ownTargetCount = eligibleTargets.filter(
    (target) => target.targetKind !== "secondary",
  ).length;
  for (const target of eligibleTargets) {
    const { baselineTarget, otherSameSlotDependencies } =
      resolveTargetBaselineWithoutCandidateFamily(target, support, ctx);
    if (ownTargetCount === 1 && target.targetKind !== "secondary") {
      uniqueBaselineTarget = baselineTarget;
    }
    const candidate = scoreSupportForTarget(
      support,
      signals,
      baselineTarget,
      ctx,
      otherSameSlotDependencies,
      coveredBy,
    );
    const isExtraOfMainSkill =
      bestResult !== undefined &&
      target.targetKind === "secondary" &&
      supportTargets.supportsMainSkill;
    if (candidate.passiveConflict && !isExtraOfMainSkill) {
      passiveConflicts.push(candidate.passiveConflict);
    }
    if (bestResult !== undefined && isExtraOfMainSkill) {
      // The main skill decides on conflicts and reasons. Its secondary skill can
      // only add to the gain, or give a further level the value that the data
      // lacks for the main skill.
      const providesLevelValue =
        support.effects.some(({ kind }) => kind === "gemLevel") &&
        bestResult.gain.gainClass === "unquantified" &&
        candidate.gain.gainClass !== "unquantified";
      // Its own short cooldown is no reason for more cooldown recovery once the
      // tree keeps the buff that triggers it running.
      const isCoveredByTree =
        (bestResult.gain.primary?.reducedByTreeUptime ??
          bestResult.gain.primary?.reducedByAscendancyUptime) !== undefined &&
        candidate.gain.primary?.reason === "cooldown";
      if (
        !bestResult.hasBlockingConflict &&
        !isCoveredByTree &&
        (candidate.gainPoints > bestResult.gainPoints || providesLevelValue)
      ) {
        bestResult = {
          ...bestResult,
          score: bestResult.score - bestResult.gainPoints + candidate.gainPoints,
          gain: candidate.gain,
          gainPoints: candidate.gainPoints,
        };
      }
    } else if (
      bestResult === undefined ||
      candidate.score > bestResult.score
    ) {
      bestResult = candidate;
    }
  }

  // A ranking fallback or the highest score cannot identify a unique target.
  const targetResult =
    bestResult ??
    (() => {
      const { baselineTarget, otherSameSlotDependencies } =
        resolveTargetBaselineWithoutCandidateFamily(ctx.mainTarget, support, ctx);
      return scoreSupportForTarget(
        support,
        signals,
        baselineTarget,
        ctx,
        otherSameSlotDependencies,
        coveredBy,
      );
    })();
  const fallback = grantsSkillIndependentBonus(support)
    ? rankAsIndependentBonus(targetResult)
    : targetResult;
  const effectCondition =
    getKillExplosionCondition(support, ctx.mainTarget, eligibleTargets) ??
    (uniqueBaselineTarget &&
      getEffectCondition(
        support,
        signals,
        uniqueBaselineTarget,
        uniqueBaselineTarget.targetKind === "main"
          ? eligibleTargets.filter(({ targetKind }) => targetKind === "secondary")
          : [],
      ));
  const lunarDurationModel = uniqueBaselineTarget
    ? buildLunarBlessingDurationModel(
        uniqueBaselineTarget.skill,
        support,
        ctx.supportsById,
      )
    : undefined;
  const cardDisplay = evaluateSupportCardDisplay({
    support,
    // For supports that only affect a secondary skill (e.g. Moonbeam on Lunar
    // Blessing), keep only reasons targeting that secondary skill so main-skill
    // fallback reasons never leak onto the card.
    rankingReasons:
      supportTargets.scope === "secondaryOnly"
        ? fallback.rankingReasons.filter(
            (reason) => reason.target.targetKind === "secondary",
          )
        : fallback.rankingReasons,
    ...(effectCondition ? { effectCondition } : {}),
    signals,
    ...pickPassiveConflict(passiveConflicts),
  });
  return {
    ...fallback,
    ...(effectCondition ? { effectCondition } : {}),
    ...(lunarDurationModel ? { lunarDurationModel } : {}),
    cardDisplay,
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
 * Puts "more" damage before extra damage among groups with the same score. They
 * only swap places with each other, so all other groups keep their position.
 */
function preferMoreOverGainedDamage(sorted: ExploredSupportGroup[]): void {
  const isTied = (a: ExploredSupportGroup, b: ExploredSupportGroup) =>
    a.recommendationScore === b.recommendationScore &&
    a.searchMatch?.kind === b.searchMatch?.kind;
  for (let start = 0, end = 0; start < sorted.length; start = end) {
    while (end < sorted.length && isTied(sorted[start]!, sorted[end]!)) end += 1;
    if (end - start < 2) continue;
    const positions: number[] = [];
    const more: ExploredSupportGroup[] = [];
    const gained: ExploredSupportGroup[] = [];
    for (let index = start; index < end; index += 1) {
      const group = sorted[index]!;
      const ranking = group.variants.find(
        ({ support }) => support.id === group.rankingSupportId,
      );
      const kind = ranking && getDamageGainKind(ranking.support, ranking.gain);
      if (!kind) continue;
      positions.push(index);
      (kind === "more" ? more : gained).push(group);
    }
    [...more, ...gained].forEach((group, order) => {
      sorted[positions[order]!] = group;
    });
  }
}

/**
 * Sorts groups by rank. A support whose trigger the skill is not known to cause
 * never leads the list while another one is available. Search order is kept.
 */
function sortExploredGroups(
  groups: readonly ExploredSupportGroup[],
): readonly ExploredSupportGroup[] {
  const sorted = [...groups].sort(compareExploredGroups);
  preferMoreOverGainedDamage(sorted);
  const isUnproven = (group: ExploredSupportGroup) =>
    group.rankingReasons.some(
      (reason) => reason.code === "unprovenSelfTriggerMechanic",
    );
  const firstProven = sorted.findIndex((group) => !isUnproven(group));
  if (firstProven > 0 && !sorted[0]!.searchMatch) {
    sorted.unshift(...sorted.splice(firstProven, 1));
  }
  return sorted;
}

function isPersistentBuff(skill: SkillDefinition): boolean {
  return skill.skillTypes.includes("Persistent") && skill.skillTypes.includes("Buff");
}

function hasUnprovenRecommendationCondition(
  reasons: readonly SupportRankingReason[],
): boolean {
  return reasons.some(
    (reason) =>
      reason.code === "unprovenSelfTriggerMechanic" ||
      reason.code === "unmetTargetStateMechanic",
  );
}

/**
 * Many buffs only have supports without a comparable number, or none at all that
 * improve the skill. The best families are recommended there, too.
 */
function getBuffRecommendedThreshold(
  families: readonly (readonly SupportTargetScoreResult[])[],
): number {
  const bestScores = families
    .map((results) =>
      Math.max(
        0,
        ...results
          .filter(
            ({ hasBlockingConflict, rankingReasons }) =>
              !hasBlockingConflict &&
              !hasUnprovenRecommendationCondition(rankingReasons),
          )
          .map(({ score }) => score),
      ),
    )
    .filter((score) => score > 0)
    .sort((a, b) => b - a);
  const lastScore =
    bestScores[Math.min(MIN_RECOMMENDED_BUFF_FAMILIES, bestScores.length) - 1];
  return Math.min(RECOMMENDED_SCORE_THRESHOLD, lastScore ?? RECOMMENDED_SCORE_THRESHOLD);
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
    options.skillLevels,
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

  const scoredGroups = rawFamilyGroups.map((group) => {
    // Socketed supports excluding any member of this same gemFamily so switching
    // I <-> II <-> III within the family checks compatibility cleanly.
    const otherSocketedOutsideFamily = resolvedSocketedSupports.filter(
      (socketed) =>
        group.gemFamily.length === 0 || socketed.gemFamily !== group.gemFamily,
    );
    const scoredSupports = group.supports.map((support) => {
      const targets = evaluateSupportTargets(
        skill,
        support,
        socketedActiveSkills,
        otherSocketedOutsideFamily,
      );
      const result = scoreSupportForContext(
        support,
        scoringContext,
        targets.attribution,
        targetFilter,
      );
      return { support, targets, result };
    });
    return { group, scoredSupports };
  });
  const recommendedThreshold = isPersistentBuff(skill)
    ? getBuffRecommendedThreshold(
        scoredGroups.map(({ scoredSupports }) =>
          scoredSupports.map(({ result }) => result),
        ),
      )
    : RECOMMENDED_SCORE_THRESHOLD;

  for (const { group, scoredSupports } of scoredGroups) {
    const normalizedFamily = normalizeSearchText(group.gemFamily);
    const familyNameKind =
      hasActiveSearch && normalizedFamily
        ? matchNameCandidates(
            [{ text: normalizedFamily, isGerman: false }],
            normalizedSearchQuery,
            searchTokens,
            explicitSearchRomanStage,
          )
        : undefined;

    const groupUsedInOtherSlots: SupportBuildUsageRef[] = [];
    const seenGroupUsageKeys = new Set<string>();
    const groupIntentSet = new Set<SupportIntent>();

    interface EvaluatedVariant {
      readonly explored: ExploredSupportVariant;
      readonly supportId: string;
      readonly score: number;
      readonly fillsMissingMechanics: readonly MechanicTag[];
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
      readonly hasBlockingConflict: boolean;
      readonly fillsMissingMechanics: readonly MechanicTag[];
      readonly searchEvaluation?: VariantSearchEvaluation;
      readonly matchesSearch: boolean;
      readonly matchesTarget: boolean;
      readonly matchesDesiredEffects: boolean;
    }[] = scoredSupports.map(({ support, targets, result }) => {
      const isSocketed = socketedIdSet.has(support.id);
      const {
        attribution: supportTargets,
        compatibility: compatibilityWithOtherSocketed,
      } = targets;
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

      const {
        score,
        fillsMissingMechanics,
        matchedFocusTags,
        rankingReasons,
        gain,
        effectCondition,
        lunarDurationModel,
        cardDisplay,
        hasBlockingConflict,
      } = result;
      const primaryRankingReason = rankingReasons[0];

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
          ...(effectCondition ? { effectCondition } : {}),
          ...(lunarDurationModel ? { lunarDurationModel } : {}),
          ...(cardDisplay ? { cardDisplay } : {}),
          recommendationScore: score,
          gain,
          rankingReasons,
          ...(primaryRankingReason ? { primaryRankingReason } : {}),
          supportTargets,
        },
        supportId: support.id,
        score,
        hasBlockingConflict,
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
      const hasUnprovenCondition = hasUnprovenRecommendationCondition(
        item.explored.rankingReasons,
      );
      if (
        !item.hasBlockingConflict &&
        ((item.score >= recommendedThreshold && !hasUnprovenCondition) ||
          item.fillsMissingMechanics.length > 0)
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
        score: item.score,
        fillsMissingMechanics: item.fillsMissingMechanics,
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
    const defaultSelectedSupportId =
      group.socketedSupportId ?? exploredVariants[0]!.support.id;
    const defaultVariant =
      exploredVariants.find(
        (variant) => variant.support.id === defaultSelectedSupportId,
      ) ?? exploredVariants[0]!;

    const buildGroupForMatchingVariants = (
      scopedMatchingVariants: readonly EvaluatedVariant[],
      restrictToCategories?: readonly SupportExplorerCategory[],
      activeCategory?: SupportExplorerCategory,
    ): ExploredSupportGroup => {
      // Only qualifying variants contribute to family rank, reasons, focus matches,
      // and combo gap coverage; filtered-out stages never leak into the family summary.
      let rankingVariant = scopedMatchingVariants[0]!;
      const scopedMissingMechanics = new Set<MechanicTag>();
      const scopedMatchedFocusTagSet = new Set<string>();
      for (const variant of scopedMatchingVariants) {
        if (variant.score > rankingVariant.score) {
          rankingVariant = variant;
        }
        for (const mechanic of variant.fillsMissingMechanics) {
          scopedMissingMechanics.add(mechanic);
        }
        for (const tag of variant.explored.matchedFocusTags) {
          scopedMatchedFocusTagSet.add(tag);
        }
      }
      const fillsMissingMechanics = [...scopedMissingMechanics];
      const matchedFocusTags = activeFocusTags.filter((tag) =>
        scopedMatchedFocusTagSet.has(tag),
      );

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
      } else if (
        previewSupportId === undefined &&
        activeCategory === "recommended" &&
        !scopedMatchingVariants.some(
          (variant) => variant.supportId === defaultSelectedSupportId,
        )
      ) {
        const socketedMatch = group.socketedSupportId
          ? scopedMatchingVariants.find(
              (variant) => variant.supportId === group.socketedSupportId,
            )
          : undefined;
        previewSupportId =
          socketedMatch?.supportId ?? rankingVariant.supportId;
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
        recommendationScore: rankingVariant.score,
        rankingSupportId: rankingVariant.supportId,
        rankingReasons: rankingVariant.explored.rankingReasons,
        ...(rankingVariant.explored.primaryRankingReason
          ? { primaryRankingReason: rankingVariant.explored.primaryRankingReason }
          : {}),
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
          category,
        ),
      );
    }
  }

  const totalCompatibleSupports = exploredGroups.reduce(
    (sum, group) => sum + group.matchedSupportIds.length,
    0,
  );

  const sortedAllGroups = sortExploredGroups(exploredGroups);
  const recommended = sortExploredGroups(categoryGroupBuckets.recommended);
  const damage = sortExploredGroups(categoryGroupBuckets.damage);
  const clearAoe = sortExploredGroups(categoryGroupBuckets.clearAoe);
  const controlSynergy = sortExploredGroups(categoryGroupBuckets.controlSynergy);
  const utilityDefense = sortExploredGroups(categoryGroupBuckets.utilityDefense);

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
