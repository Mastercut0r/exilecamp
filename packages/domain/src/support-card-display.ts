import type {
  SupportDefinition,
  SupportEffectSummary,
} from "./data-types.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "./i18n.js";
import type {
  EffectCondition,
  ExploredSupportVariant,
} from "./support-explorer.js";
import {
  analyzeSupportRankingSignals,
  isGenericRankingReason,
  selectPrimaryDisplayRankingReason,
  type SupportRankingReason,
  type SupportRankingSignals,
} from "./support-ranking.js";

export const SUPPORT_EFFECT_DISPLAY_FALLBACK_REASONS = [
  "noStructuredEffects",
  "duplicateLabelAcrossStats",
  "technicalPlaceholderLabel",
  "ambiguousGenericLabel",
  "unexplainedConditionalStat",
] as const;
export type SupportEffectDisplayFallbackReason =
  (typeof SUPPORT_EFFECT_DISPLAY_FALLBACK_REASONS)[number];

export interface SupportEffectDisplayDecision {
  /**
   * `"structured"`: every effect badge has a clear, unambiguous meaning and
   * (where conditional) an explicit assigned condition in the card's structured
   * display.
   * `"descriptionFallback"`: structured effect badges are suppressed so the
   * card displays only the localized game description (with EN fallback) in the
   * effects area, plus any domain-verified `effectCondition`.
   */
  readonly mode: "structured" | "descriptionFallback";
  /**
   * Structured diagnostic reasons explaining why `mode === "descriptionFallback"`.
   * Always empty when `mode === "structured"`.
   */
  readonly fallbackReasons: readonly SupportEffectDisplayFallbackReason[];
  /**
   * Distinct effect labels that appear on multiple different `statId`s on this
   * support (review signal for the catalog audit, never blindly merged).
   */
  readonly duplicateStatLabels: readonly string[];
}

export interface SupportCardDisplayDecision {
  readonly effectsMode: "structured" | "descriptionFallback";
  readonly effectFallbackReasons: readonly SupportEffectDisplayFallbackReason[];
  readonly duplicateStatLabels: readonly string[];
  /**
   * Specific, grounded ranking reason to display on the card.
   * Prefers specific grounded reasons over generic placeholders and omits
   * unspecific `openCondition` notices (`unknownRuntimeCondition`,
   * `usageOrCooldownCondition`).
   */
  readonly rankingReason?: SupportRankingReason;
  /**
   * The support stops a skill from causing what planned notables build on. Only
   * set if `rankingReason` does not say so already.
   */
  readonly passiveConflict?: SupportRankingReason;
  /**
   * Generic placeholder ranking reasons present in scoring that were suppressed
   * from card display (used for auditing and regression guards).
   */
  readonly suppressedGenericReasons: readonly SupportRankingReason[];
  /**
   * True when a specific grounded reason was shown in place of a generic
   * placeholder reason on the same variant.
   */
  readonly preferredSpecificOverGeneric: boolean;
}

export interface ResolvedSupportDescription {
  readonly text: string;
  readonly usedEnglishFallback: boolean;
  readonly missingBothLocales: boolean;
}

const TECHNICAL_PLACEHOLDER_LABEL_RE =
  /(?:^|[^0-9.])\+?%|(?:^|\s)X(?:\s|$)|(?:^|\s)Ms(?:\s|$)|(?:^|\s)Permyriad(?:\s|$)|(?:^|\s)Final(?:\s|$)|_/;

const AMBIGUOUS_GENERIC_LABEL_RE =
  /(?:Ailment\/Control effect|Recovery \/ Leech|extra\/added Damage|Grants Ancestral Boost|Generates Charges \/ Rage)/i;

const LABEL_STATES_CONDITION_RE =
  /\b(?:on|per|while|if|when|against|vs\.?|after|during|from|at)\b/i;

const NON_CONDITIONAL_PER_UNIT_RE = /_per_minute(?:_|$)/i;

const CONDITIONAL_OR_SCOPED_STAT_RE =
  /(?:^|_)(?:vs_|while_|if_|per_|against_|after_|when_|during_|recently|low_life|full_life|not_at_maximum|on_hit|on_kill|on_freeze|on_ignite|on_shock|on_heavy_stun|on_full_armour_break|on_fully_|on_entering|on_critical|on_crit|on_slice|on_applying|on_consuming|on_block|on_parry|on_dodge|on_spending|on_skill_use|on_use|on_weapon_swap|on_activating|on_death|consume_|consuming_|consumed|empowered|surrounded|moving|stationary|darkness|poise|flask|cull|finishing|combo_finisher|retaliate|parry|distant|close_range|far_range|from_distance|repeated|repeat_use|after_chaining|per_pierced|if_pierced|weapon_set|matching_direction|matching_indicated|with_momentum|below_1_second|frozen_enemies|ignited_enemies|shocked_enemies|bleeding_enemies|poisoned_enemies|heavily_stunned|marked_enemies|pinned_enemies|unique_enemy|unique_buff|isolated_enemies|rare_or_unique|for_x_hits|maximum_physical|enraged|bloodlust|pin_instead|while_undying|missing_mana|above_90|up_to_cap|non_final_strike|for_every_100|perfect_timing|buff_grant_|freeze_applies_|next_skill_used|from_readied|crushed_target|echoed_spell)/i;

function formatRawFlagLabel(statId: string): string {
  return statId
    .replace(/^support_/, "")
    .replace(/^base_/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Finds effect labels that occur more than once on the same support while
 * referencing distinct `statId`s (e.g. Execute III's two `+30% more Damage`
 * stats, Fist of War's two `Grants Ancestral Boost` stats, Frostfire's two
 * `+25% more Ignite Effect` stats).
 */
export function findDuplicateEffectLabelsAcrossStats(
  effects: readonly SupportEffectSummary[],
): readonly string[] {
  const byNormalizedLabel = new Map<
    string,
    { readonly firstLabel: string; readonly statIds: Set<string>; count: number }
  >();

  for (const effect of effects) {
    const trimmed = effect.label.trim();
    if (!trimmed) continue;
    const normalized = trimmed.toLowerCase();
    const statKey = effect.statId?.trim() ?? "";
    const existing = byNormalizedLabel.get(normalized);
    if (existing) {
      existing.count += 1;
      existing.statIds.add(statKey);
    } else {
      byNormalizedLabel.set(normalized, {
        firstLabel: trimmed,
        statIds: new Set([statKey]),
        count: 1,
      });
    }
  }

  const duplicates: string[] = [];
  for (const entry of byNormalizedLabel.values()) {
    if (entry.count > 1 && entry.statIds.size > 1) {
      duplicates.push(entry.firstLabel);
    }
  }
  return duplicates;
}

/**
 * Detects auto-generated technical placeholder labels (unsubstituted `%`, `X`,
 * `Ms`, `Permyriad`, `Final`, underscores, or raw Title-Cased internal stat IDs).
 */
export function hasTechnicalPlaceholderEffectLabel(
  effect: SupportEffectSummary,
): boolean {
  const label = effect.label.trim();
  if (!label) return true;
  if (TECHNICAL_PLACEHOLDER_LABEL_RE.test(label)) {
    return true;
  }
  if (effect.statId) {
    const rawFlag = formatRawFlagLabel(effect.statId);
    if (label === rawFlag) {
      return true;
    }
    if (effect.value !== undefined && label === `${rawFlag}: ${effect.value}`) {
      return true;
    }
  }
  return false;
}

/**
 * Detects generic catch-all effect labels that omit the concrete affected
 * mechanic, resource, or scaling scope unless accompanied by a dedicated
 * `effectCondition`.
 */
export function hasAmbiguousGenericEffectLabel(
  effect: SupportEffectSummary,
): boolean {
  return AMBIGUOUS_GENERIC_LABEL_RE.test(effect.label.trim());
}

function collectExplainedStatIds(
  effects: readonly SupportEffectSummary[],
  effectCondition: EffectCondition | undefined,
  primaryRankingReason: SupportRankingReason | undefined,
): ReadonlySet<string> {
  const covered = new Set<string>();

  if (effectCondition) {
    switch (effectCondition.kind) {
      case "bleedingTarget":
        covered.add(
          "support_bloodlust_melee_physical_damage_+%_final_vs_bleeding_enemies",
        );
        break;
      case "consumeFrozen":
      case "heraldExplosionConsumeFrozen":
        covered.add(
          "support_active_skill_consume_enemy_freeze_to_gain_damage_+%_final",
        );
        break;
      case "selfRequired":
      case "selfBlocked":
        covered.add("support_ice_bite_buff_grant_%_added_cold_attack_damage");
        break;
      case "coldExposure":
      case "coldBlocked":
      case "primedColdExposure":
        covered.add("support_apply_exposure_for_X_ms_on_freeze");
        break;
      case "fireExposure":
      case "fireBlocked":
        covered.add("inflict_exposure_for_x_ms_on_ignite");
        break;
      case "lightningExposure":
      case "lightningBlocked":
        covered.add("inflict_exposure_for_x_ms_on_shock");
        break;
      case "rageGain":
        covered.add("gain_x_rage_on_melee_hit");
        if (effectCondition.attackSpeed !== undefined) {
          covered.add("support_rage_attack_speed_+%_while_not_at_maximum_rage");
        }
        break;
      case "rageSpend":
        covered.add("support_rageforged_enraged_damage_+%_final");
        break;
      case "eternalMark":
        covered.add("marks_avoid_consumption_when_first_activated");
        break;
      case "heavyStunEnduranceCharge":
        covered.add(
          "surpassing_chance_x%_to_gain_endurance_charge_per_monster_power_on_heavy_stun",
        );
        break;
      case "heavyStunDamageBuff":
        covered.add("support_fury_buff_grant_%_added_physical_damage");
        covered.add(
          "support_stunning_magic_grant_spell_damage_+%_final_buff_on_heavy_stunning",
        );
        break;
      case "fullArmourBreakEnduranceCharge":
        covered.add(
          "surpassing_chance_%_to_gain_endurance_charge_per_monster_power_on_full_armour_break",
        );
        break;
      case "timedChaos":
        covered.add("support_rapid_decay_damage_over_time_+%_final");
        break;
      case "fireInfusionRing":
      case "coldInfusionNova":
        covered.add("number_of_additional_projectiles");
        break;
      case "heraldConvertedAttackPart":
      case "hitOnlyPartOverDoT":
        break;
      case "lowLifeHitDamage":
        for (const effect of effects) {
          const statId = effect.statId?.trim();
          if (!statId || effect.kind !== "moreDamage") continue;
          if (
            effectCondition.targetLowLifeMoreDamage !== undefined &&
            /(?:^|_)vs_enemies_on_low_life(?:_|$)/i.test(statId)
          ) {
            covered.add(statId);
          }
          if (
            effectCondition.selfLowLifeMoreDamage !== undefined &&
            /(?:^|_)while_on_low_life(?:_|$)/i.test(statId)
          ) {
            covered.add(statId);
          }
        }
        break;
    }
  }

  if (primaryRankingReason && !isGenericRankingReason(primaryRankingReason)) {
    if (
      primaryRankingReason.code === "closeRangeDamageForMelee" ||
      primaryRankingReason.code === "closeRangeOnRangedTarget"
    ) {
      covered.add("support_close_combat_attack_damage_+%_final_from_distance");
    } else if (
      primaryRankingReason.code === "farRangeDamageForRanged" ||
      primaryRankingReason.code === "farRangeOnMeleeTarget"
    ) {
      covered.add("support_far_combat_attack_damage_+%_final_from_distance");
    } else if (
      primaryRankingReason.code === "conditionalSpeedWhileNotAtMaxRage"
    ) {
      covered.add("support_rage_attack_speed_+%_while_not_at_maximum_rage");
    }
  }

  return covered;
}

function isUnexplainedConditionalStatEffect(
  effect: SupportEffectSummary,
): boolean {
  if (!effect.statId) return false;
  if (LABEL_STATES_CONDITION_RE.test(effect.label)) {
    return false;
  }
  const normalizedStatId = effect.statId.replace(
    NON_CONDITIONAL_PER_UNIT_RE,
    "_",
  );
  return CONDITIONAL_OR_SCOPED_STAT_RE.test(normalizedStatId);
}

/**
 * Reusable domain decision determining whether a support variant's structured
 * `effects` badges can be displayed reliably or whether the effects area should
 * fall back to the localized game description only.
 *
 * Never mutates raw `effects`, scores, family grouping, or ranking order.
 */
export function evaluateSupportEffectDisplay(input: {
  readonly support: SupportDefinition;
  readonly effectCondition?: EffectCondition;
  readonly primaryRankingReason?: SupportRankingReason;
  readonly signals?: SupportRankingSignals;
}): SupportEffectDisplayDecision {
  const { support, effectCondition, primaryRankingReason } = input;
  const duplicateStatLabels = findDuplicateEffectLabelsAcrossStats(
    support.effects,
  );

  if (support.effects.length === 0) {
    return {
      mode: "descriptionFallback",
      fallbackReasons: ["noStructuredEffects"],
      duplicateStatLabels,
    };
  }

  const reasons: SupportEffectDisplayFallbackReason[] = [];
  const addReason = (reason: SupportEffectDisplayFallbackReason) => {
    if (!reasons.includes(reason)) {
      reasons.push(reason);
    }
  };

  if (duplicateStatLabels.length > 0) {
    addReason("duplicateLabelAcrossStats");
  }

  const coveredStatIds = collectExplainedStatIds(
    support.effects,
    effectCondition,
    primaryRankingReason,
  );

  let hasUncoveredNumericEffectWithoutLabelCondition = false;
  for (const effect of support.effects) {
    const isCovered =
      effect.statId !== undefined && coveredStatIds.has(effect.statId);

    if (hasTechnicalPlaceholderEffectLabel(effect)) {
      addReason("technicalPlaceholderLabel");
    }
    if (!isCovered && hasAmbiguousGenericEffectLabel(effect)) {
      addReason("ambiguousGenericLabel");
    }
    if (!isCovered && isUnexplainedConditionalStatEffect(effect)) {
      addReason("unexplainedConditionalStat");
    }
    if (
      !isCovered &&
      effect.value !== undefined &&
      !LABEL_STATES_CONDITION_RE.test(effect.label)
    ) {
      hasUncoveredNumericEffectWithoutLabelCondition = true;
    }
  }

  if (
    effectCondition === undefined &&
    hasUncoveredNumericEffectWithoutLabelCondition
  ) {
    const signals = input.signals ?? analyzeSupportRankingSignals(support);
    if (
      signals.hasUnknownRuntimeCondition ||
      signals.selfTriggerMechanics.size > 0 ||
      signals.targetStateMechanics.size > 0
    ) {
      addReason("unexplainedConditionalStat");
    }
  }

  return {
    mode: reasons.length === 0 ? "structured" : "descriptionFallback",
    fallbackReasons: reasons,
    duplicateStatLabels,
  };
}

const DAMAGE_SCALING_EFFECT_KINDS = new Set([
  "moreDamage",
  "increasedDamage",
  "addedDamage",
  "damageOverTime",
  "enemyDamageTaken",
  "penetration",
  "crit",
  "gemLevel",
]);

function isDisplayableRankingReasonForSupport(
  reason: SupportRankingReason,
  support: Pick<SupportDefinition, "effects">,
): boolean {
  if (isGenericRankingReason(reason)) {
    return false;
  }
  if (
    reason.code === "directPrimaryDamageMatch" &&
    support.effects.length > 0 &&
    !support.effects.some((effect) =>
      DAMAGE_SCALING_EFFECT_KINDS.has(effect.kind),
    )
  ) {
    return false;
  }
  if (
    reason.code === "directPrimaryDamageMatch" &&
    support.effects.length === 0
  ) {
    return false;
  }
  return true;
}

/**
 * Computes the complete, reusable card display decision for a support variant:
 * - Selects a specific, grounded ranking reason over generic placeholders
 * - Suppresses unspecific "Works under a condition" / "Wirkt unter Bedingung" placeholders
 * - Decides whether structured effect badges are reliable or should fall back
 *   to the localized game description only
 */
export function evaluateSupportCardDisplay(input: {
  readonly support: SupportDefinition;
  readonly rankingReasons: readonly SupportRankingReason[];
  readonly primaryRankingReason?: SupportRankingReason;
  readonly effectCondition?: EffectCondition;
  readonly signals?: SupportRankingSignals;
  readonly passiveConflict?: SupportRankingReason;
}): SupportCardDisplayDecision {
  const { support, rankingReasons, effectCondition, signals, passiveConflict } = input;
  const effectiveReasons =
    rankingReasons.length > 0
      ? rankingReasons
      : input.primaryRankingReason
        ? [input.primaryRankingReason]
        : [];

  const suppressedGenericReasons = effectiveReasons.filter((reason) =>
    isGenericRankingReason(reason),
  );
  // This condition already says which skill has to cause the stun.
  const isSaidByCondition = (reason: SupportRankingReason) =>
    effectCondition?.kind === "heavyStunDamageBuff" &&
    reason.code === "unprovenSelfTriggerMechanic" &&
    reason.mechanic === "Stun";
  const displayableReasons = effectiveReasons.filter(
    (reason) =>
      isDisplayableRankingReasonForSupport(reason, support) &&
      !isSaidByCondition(reason),
  );
  const rankingReason = selectPrimaryDisplayRankingReason(displayableReasons);

  const effectDecision = evaluateSupportEffectDisplay({
    support,
    ...(effectCondition ? { effectCondition } : {}),
    ...(rankingReason ? { primaryRankingReason: rankingReason } : {}),
    ...(signals ? { signals } : {}),
  });

  return {
    effectsMode: effectDecision.mode,
    effectFallbackReasons: effectDecision.fallbackReasons,
    duplicateStatLabels: effectDecision.duplicateStatLabels,
    ...(rankingReason ? { rankingReason } : {}),
    ...(passiveConflict && rankingReason !== passiveConflict ? { passiveConflict } : {}),
    suppressedGenericReasons,
    preferredSpecificOverGeneric:
      suppressedGenericReasons.length > 0 && rankingReason !== undefined,
  };
}

function isGroundedPositiveRankingReason(reason: SupportRankingReason): boolean {
  if (isGenericRankingReason(reason)) {
    return false;
  }
  if (
    reason.kind === "directBenefit" ||
    reason.kind === "provenSynergy" ||
    reason.kind === "conditionalSynergy"
  ) {
    return true;
  }
  return reason.code === "conditionalSpeedWhileNotAtMaxRage";
}

function getSpecificReasonsForVariant(
  variant: Pick<
    ExploredSupportVariant,
    "support" | "rankingReasons" | "primaryRankingReason" | "cardDisplay"
  >,
): readonly SupportRankingReason[] {
  const fromList = variant.rankingReasons.filter((reason) =>
    isDisplayableRankingReasonForSupport(reason, variant.support),
  );
  if (fromList.length > 0) {
    return fromList;
  }
  if (
    variant.cardDisplay?.rankingReason &&
    isDisplayableRankingReasonForSupport(
      variant.cardDisplay.rankingReason,
      variant.support,
    )
  ) {
    return [variant.cardDisplay.rankingReason];
  }
  if (
    variant.primaryRankingReason &&
    isDisplayableRankingReasonForSupport(
      variant.primaryRankingReason,
      variant.support,
    )
  ) {
    return [variant.primaryRankingReason];
  }
  return [];
}

/**
 * Determines whether showing a "Family rank from Stage ..." attribution on
 * `activeVariant` is backed by a concrete grounded advantage on `rankingVariant`
 * (preventing unjustified stage recommendations when scores differ solely due
 * to unmodeled/duplicate stats or tie-breakers).
 */
export function shouldShowRankingStageAttribution(
  activeVariant: Pick<
    ExploredSupportVariant,
    | "support"
    | "recommendationScore"
    | "rankingReasons"
    | "primaryRankingReason"
    | "cardDisplay"
    | "matchedFocusTags"
  >,
  rankingVariant:
    | Pick<
        ExploredSupportVariant,
        | "support"
        | "recommendationScore"
        | "rankingReasons"
        | "primaryRankingReason"
        | "cardDisplay"
        | "matchedFocusTags"
      >
    | undefined,
): boolean {
  if (
    !rankingVariant ||
    rankingVariant.support.id === activeVariant.support.id ||
    rankingVariant.recommendationScore <= activeVariant.recommendationScore
  ) {
    return false;
  }

  const activeSpecificReasons = getSpecificReasonsForVariant(activeVariant);
  const rankingSpecificReasons = getSpecificReasonsForVariant(rankingVariant);
  const activeReasonCodes = new Set(
    activeSpecificReasons.map((reason) => reason.code),
  );

  // 1. Ranking stage has a specific grounded positive reason that the visible stage lacks
  const hasDistinctPositiveAdvantage = rankingSpecificReasons.some(
    (reason) =>
      isGroundedPositiveRankingReason(reason) &&
      !activeReasonCodes.has(reason.code),
  );
  if (hasDistinctPositiveAdvantage) {
    return true;
  }

  // 2. Visible stage has a proven conflict that the higher-ranked stage avoids
  const activeHasProvenConflict = activeSpecificReasons.some(
    (reason) => reason.kind === "provenConflict",
  );
  const rankingHasProvenConflict = rankingSpecificReasons.some(
    (reason) => reason.kind === "provenConflict",
  );
  if (activeHasProvenConflict && !rankingHasProvenConflict) {
    return true;
  }

  // 3. Ranking stage explicitly matches a build focus tag not matched by the visible stage
  const activeFocusSet = new Set(activeVariant.matchedFocusTags);
  const rankingHasExtraFocusMatch = rankingVariant.matchedFocusTags.some(
    (tag) => !activeFocusSet.has(tag),
  );
  if (rankingHasExtraFocusMatch && !rankingHasProvenConflict) {
    return true;
  }

  return false;
}

/**
 * Resolves the localized game description for a support, falling back cleanly
 * to EN whenever the active locale description is missing or blank.
 */
export function resolveSupportCardDescription(
  support: Pick<SupportDefinition, "description" | "localizedDescription">,
  locale: SupportedLocale = DEFAULT_LOCALE,
): ResolvedSupportDescription {
  const localizedForLocale = support.localizedDescription?.[locale]?.trim();
  if (localizedForLocale && localizedForLocale.length > 0) {
    return {
      text: localizedForLocale,
      usedEnglishFallback: false,
      missingBothLocales: false,
    };
  }

  const englishFallback =
    support.localizedDescription?.en?.trim() || support.description.trim();
  if (englishFallback.length > 0) {
    return {
      text: englishFallback,
      usedEnglishFallback: locale !== "en",
      missingBothLocales: false,
    };
  }

  return {
    text: "",
    usedEnglishFallback: false,
    missingBothLocales: true,
  };
}
