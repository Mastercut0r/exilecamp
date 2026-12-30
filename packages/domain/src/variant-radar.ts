import type { MechanicTag } from "./data-types.js";
import type {
  ClearRating,
  FeelRating,
  SupportVariantComparison,
  SupportVariantEvaluation,
} from "./variant-comparison.js";

/**
 * Ordered 5 axes of the Support Variant Radar Chart (clockwise from top).
 */
export const RADAR_AXIS_KEYS = [
  "damage",
  "speedFeel",
  "aoeClear",
  "controlSynergy",
  "manaComfort",
] as const;

export type RadarAxisKey = (typeof RADAR_AXIS_KEYS)[number];

/**
 * Midpoint of the 0–100 radar scale representing a neutral / baseline skill
 * with no bonuses and no penalties. Values below 50 visibly indent inward
 * inside the neutral reference ring; values above 50 extend outward.
 */
export const RADAR_NEUTRAL_SCORE = 50;
export const RADAR_MIN_SCORE = 0;
export const RADAR_MAX_SCORE = 100;
export const MAX_RADAR_VARIANTS = 3;

export type RadarAxisPolarity = "positive" | "neutral" | "negative";

export interface DamageRadarRawMetric {
  readonly combinedPercentDelta: number;
  readonly hitMultiplier: number;
  readonly speedMultiplier: number;
  readonly hasConditionalModifiers: boolean;
  readonly qualitativeCount: number;
}

export interface SpeedFeelRadarRawMetric {
  readonly speedPercentDelta: number;
  readonly speedMultiplier: number;
  readonly rating: FeelRating;
}

export interface AoeClearRadarRawMetric {
  readonly score: number;
  readonly areaPercentDelta: number;
  readonly additionalProjectiles: number;
  readonly chains: number;
  readonly pierces: number;
  readonly hasFork: boolean;
  readonly hasAftershockOrSplash: boolean;
  readonly rating: ClearRating;
}

export interface ControlSynergyRadarRawMetric {
  readonly score: number;
  readonly addedProducesCount: number;
  readonly addedProduces: readonly MechanicTag[];
  readonly effectCount: number;
}

export interface ManaComfortRadarRawMetric {
  readonly manaPercentDelta: number;
  readonly manaMultiplier: number;
  readonly comfortEffectCount: number;
  readonly drawbackCount: number;
  readonly addedCooldownCount: number;
}

export interface DamageRadarAxisScore {
  readonly key: "damage";
  readonly score: number;
  readonly deltaFromNeutral: number;
  readonly polarity: RadarAxisPolarity;
  /** Unique support IDs contributing to this axis (in deterministic support order). */
  readonly contributorSupportIds: readonly string[];
  readonly raw: DamageRadarRawMetric;
}

export interface SpeedFeelRadarAxisScore {
  readonly key: "speedFeel";
  readonly score: number;
  readonly deltaFromNeutral: number;
  readonly polarity: RadarAxisPolarity;
  readonly contributorSupportIds: readonly string[];
  readonly raw: SpeedFeelRadarRawMetric;
}

export interface AoeClearRadarAxisScore {
  readonly key: "aoeClear";
  readonly score: number;
  readonly deltaFromNeutral: number;
  readonly polarity: RadarAxisPolarity;
  readonly contributorSupportIds: readonly string[];
  readonly raw: AoeClearRadarRawMetric;
}

export interface ControlSynergyRadarAxisScore {
  readonly key: "controlSynergy";
  readonly score: number;
  readonly deltaFromNeutral: number;
  readonly polarity: RadarAxisPolarity;
  readonly contributorSupportIds: readonly string[];
  readonly raw: ControlSynergyRadarRawMetric;
}

export interface ManaComfortRadarAxisScore {
  readonly key: "manaComfort";
  readonly score: number;
  readonly deltaFromNeutral: number;
  readonly polarity: RadarAxisPolarity;
  readonly contributorSupportIds: readonly string[];
  readonly raw: ManaComfortRadarRawMetric;
}

export type VariantRadarAxisScore =
  | DamageRadarAxisScore
  | SpeedFeelRadarAxisScore
  | AoeClearRadarAxisScore
  | ControlSynergyRadarAxisScore
  | ManaComfortRadarAxisScore;

export interface VariantRadarProfile {
  readonly variantId: string;
  readonly variantName: string;
  readonly supportCount: number;
  readonly neutralScore: typeof RADAR_NEUTRAL_SCORE;
  readonly axes: readonly [
    DamageRadarAxisScore,
    SpeedFeelRadarAxisScore,
    AoeClearRadarAxisScore,
    ControlSynergyRadarAxisScore,
    ManaComfortRadarAxisScore,
  ];
  readonly byKey: {
    readonly damage: DamageRadarAxisScore;
    readonly speedFeel: SpeedFeelRadarAxisScore;
    readonly aoeClear: AoeClearRadarAxisScore;
    readonly controlSynergy: ControlSynergyRadarAxisScore;
    readonly manaComfort: ManaComfortRadarAxisScore;
  };
}

/**
 * Transparent calibration constants for each radar axis.
 * Exported so unit tests and documentation can reference the exact anchors.
 */
export const RADAR_NORMALIZATION_ANCHORS = {
  /** +100% combined DPS delta => 100; -50% => 0 */
  damagePositiveMaxPercent: 100,
  damageNegativeMaxPercent: 50,
  /** +40% speed delta => 100; -35% => 0 */
  speedPositiveMaxPercent: 40,
  speedNegativeMaxPercent: 35,
  /** AoE/Clear score +12 => 100; -10 => 0 */
  aoePositiveMaxScore: 12,
  aoeNegativeMaxScore: 10,
  /** Control/Synergy score +12 => 100; 0 => 50 (neutral) */
  controlPositiveMaxScore: 12,
  /** +60% mana cost => -50 pts; -40% mana cost => +50 pts */
  manaCostPenaltyMaxPercent: 60,
  manaSavingsBonusMaxPercent: 40,
  /** Direct mana-efficiency effects strongly lift Mana & Comfort; general comfort (duration, recovery, defense) lifts modestly. */
  manaEfficiencyEffectBonusPerEntry: 10,
  generalComfortEffectBonusPerEntry: 4,
  comfortEffectBonusCap: 24,
  /** Each non-mana drawback slightly reduces comfort up to cap. */
  drawbackPenaltyPerEntry: 6,
  drawbackPenaltyCap: 18,
} as const;

function clampRadarScore(rawScore: number): number {
  const clamped = Math.max(
    RADAR_MIN_SCORE,
    Math.min(RADAR_MAX_SCORE, Math.round(rawScore)),
  );
  return clamped === 0 ? 0 : clamped;
}

function classifyPolarity(score: number): RadarAxisPolarity {
  if (score > RADAR_NEUTRAL_SCORE) {
    return "positive";
  }
  if (score < RADAR_NEUTRAL_SCORE) {
    return "negative";
  }
  return "neutral";
}

function normalizeSignedLinear(
  value: number,
  positiveMax: number,
  negativeMax: number,
): number {
  if (value === 0) {
    return RADAR_NEUTRAL_SCORE;
  }
  if (value > 0) {
    const offset = (value / positiveMax) * (RADAR_MAX_SCORE - RADAR_NEUTRAL_SCORE);
    return clampRadarScore(RADAR_NEUTRAL_SCORE + offset);
  }
  const offset = (value / negativeMax) * (RADAR_NEUTRAL_SCORE - RADAR_MIN_SCORE);
  return clampRadarScore(RADAR_NEUTRAL_SCORE + offset);
}

function uniqueSupportIds(ids: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

function normalizeDamageAxis(
  evaluation: SupportVariantEvaluation,
): DamageRadarAxisScore {
  const score = normalizeSignedLinear(
    evaluation.damage.combinedPercentDelta,
    RADAR_NORMALIZATION_ANCHORS.damagePositiveMaxPercent,
    RADAR_NORMALIZATION_ANCHORS.damageNegativeMaxPercent,
  );
  const contributorSupportIds = uniqueSupportIds([
    ...evaluation.damage.breakdown
      .filter((entry) => entry.damageShare !== 0)
      .map((entry) => entry.supportId),
    ...evaluation.damage.qualitativeNotes.map((entry) => entry.supportId),
  ]);
  return {
    key: "damage",
    score,
    deltaFromNeutral: score - RADAR_NEUTRAL_SCORE,
    polarity: classifyPolarity(score),
    contributorSupportIds,
    raw: {
      combinedPercentDelta: evaluation.damage.combinedPercentDelta,
      hitMultiplier: evaluation.damage.hitMultiplier,
      speedMultiplier: evaluation.damage.speedMultiplier,
      hasConditionalModifiers: evaluation.damage.hasConditionalModifiers,
      qualitativeCount: evaluation.damage.qualitativeNotes.length,
    },
  };
}

function normalizeSpeedFeelAxis(
  evaluation: SupportVariantEvaluation,
): SpeedFeelRadarAxisScore {
  const score = normalizeSignedLinear(
    evaluation.speedFeel.speedPercentDelta,
    RADAR_NORMALIZATION_ANCHORS.speedPositiveMaxPercent,
    RADAR_NORMALIZATION_ANCHORS.speedNegativeMaxPercent,
  );
  const contributorSupportIds = uniqueSupportIds(
    evaluation.speedFeel.breakdown.map((entry) => entry.supportId),
  );
  return {
    key: "speedFeel",
    score,
    deltaFromNeutral: score - RADAR_NEUTRAL_SCORE,
    polarity: classifyPolarity(score),
    contributorSupportIds,
    raw: {
      speedPercentDelta: evaluation.speedFeel.speedPercentDelta,
      speedMultiplier: evaluation.speedFeel.speedMultiplier,
      rating: evaluation.speedFeel.rating,
    },
  };
}

function normalizeAoeClearAxis(
  evaluation: SupportVariantEvaluation,
): AoeClearRadarAxisScore {
  const score = normalizeSignedLinear(
    evaluation.aoeClear.score,
    RADAR_NORMALIZATION_ANCHORS.aoePositiveMaxScore,
    RADAR_NORMALIZATION_ANCHORS.aoeNegativeMaxScore,
  );
  const contributorSupportIds = uniqueSupportIds(
    evaluation.aoeClear.breakdown.map((entry) => entry.supportId),
  );
  return {
    key: "aoeClear",
    score,
    deltaFromNeutral: score - RADAR_NEUTRAL_SCORE,
    polarity: classifyPolarity(score),
    contributorSupportIds,
    raw: {
      score: evaluation.aoeClear.score,
      areaPercentDelta: evaluation.aoeClear.areaPercentDelta,
      additionalProjectiles: evaluation.aoeClear.additionalProjectiles,
      chains: evaluation.aoeClear.chains,
      pierces: evaluation.aoeClear.pierces,
      hasFork: evaluation.aoeClear.hasFork,
      hasAftershockOrSplash: evaluation.aoeClear.hasAftershockOrSplash,
      rating: evaluation.aoeClear.rating,
    },
  };
}

function normalizeControlSynergyAxis(
  evaluation: SupportVariantEvaluation,
): ControlSynergyRadarAxisScore {
  const clampedRawScore = Math.max(0, evaluation.controlSynergy.score);
  const offset =
    (clampedRawScore / RADAR_NORMALIZATION_ANCHORS.controlPositiveMaxScore) *
    (RADAR_MAX_SCORE - RADAR_NEUTRAL_SCORE);
  const score = clampRadarScore(RADAR_NEUTRAL_SCORE + offset);
  const contributorSupportIds = uniqueSupportIds([
    ...evaluation.controlSynergy.breakdown.map((entry) => entry.supportId),
    ...evaluation.controlSynergy.effects.map((entry) => entry.supportId),
  ]);

  return {
    key: "controlSynergy",
    score,
    deltaFromNeutral: score - RADAR_NEUTRAL_SCORE,
    polarity: classifyPolarity(score),
    contributorSupportIds,
    raw: {
      score: evaluation.controlSynergy.score,
      addedProducesCount: evaluation.controlSynergy.addedProduces.length,
      addedProduces: evaluation.controlSynergy.addedProduces,
      effectCount: evaluation.controlSynergy.effects.length,
    },
  };
}

function normalizeManaComfortAxis(
  evaluation: SupportVariantEvaluation,
): ManaComfortRadarAxisScore {
  const manaPercentDelta = evaluation.costsAndTradeoffs.manaPercentDelta;
  const comfortEffects = evaluation.speedFeel.comfortEffects;
  const comfortEffectCount = comfortEffects.length;
  const drawbackCount = evaluation.costsAndTradeoffs.drawbacks.length;

  let manaOffset = 0;
  if (manaPercentDelta > 0) {
    // Higher mana cost reduces efficiency (inward below 50)
    manaOffset =
      -(
        manaPercentDelta /
        RADAR_NORMALIZATION_ANCHORS.manaCostPenaltyMaxPercent
      ) *
      (RADAR_NEUTRAL_SCORE - RADAR_MIN_SCORE);
  } else if (manaPercentDelta < 0) {
    // Lower mana cost increases efficiency (outward above 50)
    manaOffset =
      (Math.abs(manaPercentDelta) /
        RADAR_NORMALIZATION_ANCHORS.manaSavingsBonusMaxPercent) *
      (RADAR_MAX_SCORE - RADAR_NEUTRAL_SCORE);
  }

  const rawComfortBonus = comfortEffects.reduce(
    (sum, effect) =>
      sum +
      (effect.kind === "manaEfficiency"
        ? RADAR_NORMALIZATION_ANCHORS.manaEfficiencyEffectBonusPerEntry
        : RADAR_NORMALIZATION_ANCHORS.generalComfortEffectBonusPerEntry),
    0,
  );
  const comfortBonus = Math.min(
    RADAR_NORMALIZATION_ANCHORS.comfortEffectBonusCap,
    rawComfortBonus,
  );
  const drawbackPenalty = Math.min(
    RADAR_NORMALIZATION_ANCHORS.drawbackPenaltyCap,
    drawbackCount * RADAR_NORMALIZATION_ANCHORS.drawbackPenaltyPerEntry,
  );

  const score = clampRadarScore(
    RADAR_NEUTRAL_SCORE + manaOffset + comfortBonus - drawbackPenalty,
  );
  const contributorSupportIds = uniqueSupportIds([
    ...evaluation.costsAndTradeoffs.manaBreakdown.map((entry) => entry.supportId),
    ...evaluation.speedFeel.comfortEffects.map((entry) => entry.supportId),
    ...evaluation.costsAndTradeoffs.drawbacks.map((entry) => entry.supportId),
  ]);

  return {
    key: "manaComfort",
    score,
    deltaFromNeutral: score - RADAR_NEUTRAL_SCORE,
    polarity: classifyPolarity(score),
    contributorSupportIds,
    raw: {
      manaPercentDelta,
      manaMultiplier: evaluation.costsAndTradeoffs.manaMultiplier,
      comfortEffectCount,
      drawbackCount,
      addedCooldownCount: evaluation.costsAndTradeoffs.addedCooldowns.length,
    },
  };
}

/**
 * Pure, deterministic normalization of a `SupportVariantEvaluation` (S2.3)
 * onto a unified 0–100 radar chart scale with a fixed neutral reference line at 50.
 */
export function normalizeVariantToRadarProfile(
  evaluation: SupportVariantEvaluation,
): VariantRadarProfile {
  const damage = normalizeDamageAxis(evaluation);
  const speedFeel = normalizeSpeedFeelAxis(evaluation);
  const aoeClear = normalizeAoeClearAxis(evaluation);
  const controlSynergy = normalizeControlSynergyAxis(evaluation);
  const manaComfort = normalizeManaComfortAxis(evaluation);

  return {
    variantId: evaluation.variantId,
    variantName: evaluation.variantName,
    supportCount: evaluation.socketCount,
    neutralScore: RADAR_NEUTRAL_SCORE,
    axes: [damage, speedFeel, aoeClear, controlSynergy, manaComfort],
    byKey: {
      damage,
      speedFeel,
      aoeClear,
      controlSynergy,
      manaComfort,
    },
  };
}

/**
 * Converts a `SupportVariantComparison` into normalized radar profiles for up to
 * `maxVariants` (default 3) variants in stable comparison order.
 */
export function buildComparisonRadarProfiles(
  comparison: SupportVariantComparison,
  maxVariants = MAX_RADAR_VARIANTS,
): readonly VariantRadarProfile[] {
  const limit = Math.max(0, Math.min(MAX_RADAR_VARIANTS, maxVariants));
  return comparison.variants
    .slice(0, limit)
    .map((item) => normalizeVariantToRadarProfile(item.evaluation));
}
