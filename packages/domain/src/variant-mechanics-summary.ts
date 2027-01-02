import type { SupportVariant } from "./build-plan.js";
import type {
  ScalingGlossaryKey,
  SupportDefinition,
  SupportDrawbackKind,
  SupportEffectSummary,
} from "./data-types.js";
import type { SupportedLocale } from "./i18n.js";
import { resolveEffectGlossaryKey } from "./scaling-glossary.js";
import {
  evaluateSupportVariant,
  type EvaluateSupportVariantOptions,
  type FactorContribution,
  type FactorContributionMode,
  type SupportVariantEvaluation,
} from "./variant-comparison.js";

export type MechanicSummaryBucketId =
  | "hitDamage"
  | "gemLevel"
  | "addedDamage"
  | "penetration"
  | "crit"
  | "damageOverTime"
  | "enemyDamageTaken"
  | "projectileModifier"
  | "reloadSpeed"
  | "increasedDamage"
  | "speed"
  | "area"
  | "additionalProjectiles"
  | "chain"
  | "fork"
  | "pierce"
  | "aftershock"
  | "additionalHits"
  | "additionalUses"
  | "higherLimit"
  | "fasterDetonation"
  | "remnantEffect"
  | "additionalRemnants"
  | "remnantPickupRange"
  | "remnantsForAllies"
  | "remnantBuff"
  | "mana"
  | "addedCooldown"
  | "armourBreak"
  | "ailmentBuildup"
  | "stunBuildup"
  | "chargeGeneration"
  | "comboPayoff"
  | "accuracy"
  | "cannotDealDamageType"
  | "cannotInflictAilment"
  | "consumesResource"
  | "limitRestriction"
  | "usageCondition"
  | "duration"
  | "cooldownRecovery"
  | "leechRecovery"
  | "defense";

export type MechanicSummaryTone =
  | "positive"
  | "negative"
  | "tradeoff"
  | "neutral";

export type MechanicSummaryValueKind =
  | "multiplier"
  | "signedPercent"
  | "signedInteger"
  | "durationSeconds"
  | "qualitative";

export interface MechanicSummaryContributor {
  readonly supportId: string;
  readonly supportName: string;
  readonly mode: FactorContributionMode;
  readonly numericValue?: number;
  readonly percentDelta?: number;
  readonly multiplier?: number;
  /** Part of the damage the bonus works on, see `FactorContribution`. */
  readonly damageShare?: number;
  readonly label: string;
  readonly statId?: string;
  readonly isConditional?: boolean;
}

export interface MechanicSummaryBucket {
  readonly id: MechanicSummaryBucketId;
  readonly glossaryKey: ScalingGlossaryKey;
  readonly priority: number;
  readonly tone: MechanicSummaryTone;
  readonly valueKind: MechanicSummaryValueKind;
  readonly numericValue?: number;
  /** Compact locale-independent value token (e.g. `×1.42`, `+1`, `+25%`, `5s`). Undefined for purely qualitative buckets. */
  readonly valueDisplay?: string;
  /** True when at least one contributor in this bucket is conditional. */
  readonly hasConditional: boolean;
  /** Deterministic list of socketed support contributions feeding this bucket. */
  readonly contributors: readonly MechanicSummaryContributor[];
}

export interface VariantMechanicsSummary {
  readonly variantId: string;
  readonly variantName: string;
  readonly socketCount: number;
  /** Deterministically prioritized non-empty, non-neutral mechanic buckets. */
  readonly buckets: readonly MechanicSummaryBucket[];
}

export interface FormattedMechanicSummaryBucket {
  readonly valueText?: string;
  readonly shortLabel: string;
  readonly pillText: string;
}

const BUCKET_PRIORITY: Readonly<Record<MechanicSummaryBucketId, number>> = {
  hitDamage: 10,
  gemLevel: 20,
  addedDamage: 30,
  penetration: 40,
  crit: 50,
  damageOverTime: 51,
  enemyDamageTaken: 52,
  projectileModifier: 91,
  reloadSpeed: 281,
  increasedDamage: 60,
  speed: 70,
  area: 80,
  additionalProjectiles: 90,
  chain: 100,
  fork: 110,
  pierce: 120,
  aftershock: 130,
  additionalHits: 85,
  additionalUses: 132,
  higherLimit: 133,
  fasterDetonation: 134,
  remnantEffect: 135,
  additionalRemnants: 136,
  remnantPickupRange: 137,
  remnantsForAllies: 138,
  remnantBuff: 139,
  mana: 140,
  addedCooldown: 150,
  armourBreak: 160,
  ailmentBuildup: 170,
  stunBuildup: 180,
  chargeGeneration: 190,
  comboPayoff: 200,
  accuracy: 210,
  cannotDealDamageType: 220,
  cannotInflictAilment: 230,
  consumesResource: 240,
  limitRestriction: 250,
  usageCondition: 260,
  duration: 270,
  cooldownRecovery: 280,
  leechRecovery: 290,
  defense: 300,
};

const CONDITIONAL_STAT_RE =
  /(_vs_|_if_|_while_|_when_|_per_|_recently|_after_|_against_|_from_distance|consume_enemy_|_on_low_life|_on_full_life|_on_heavy_stunning|_weapon_set_)/i;

const PERCENT_EXTRA_DAMAGE_STAT_RE = /(%_to_gain_as_|_grant_%_added_)/i;
const PENETRATION_PERCENT_STAT_RE = /penetrate.*_%/i;
const CRIT_MULTIPLIER_STAT_RE = /critical_damage_multiplier/i;
const CHAIN_COUNT_STAT_RE = /^number_of_chains$/i;
const RESTRICTION_DRAWBACK_KINDS: readonly SupportDrawbackKind[] = [
  "cannotDealDamageType",
  "cannotInflictAilment",
  "consumesResource",
  "limitRestriction",
  "usageCondition",
];

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

function formatCompactNumber(value: number, maxDecimals = 1): string {
  const rounded = roundTo(value, maxDecimals);
  return Number.isInteger(rounded)
    ? rounded.toFixed(0)
    : rounded.toFixed(maxDecimals);
}

export function formatSignedPercentValue(value: number): string {
  const rounded = roundTo(value, 1);
  const absFormatted = formatCompactNumber(Math.abs(rounded), 1);
  if (rounded > 0) return `+${absFormatted}%`;
  if (rounded < 0) return `-${absFormatted}%`;
  return "0%";
}

export function formatSignedIntegerValue(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}`;
  return `${rounded}`;
}

export function formatMultiplierValue(multiplier: number): string {
  return `×${roundTo(multiplier, 2).toFixed(2)}`;
}

export function formatDurationSecondsValue(seconds: number): string {
  return `${formatCompactNumber(seconds, 1)}s`;
}

function isConditionalEffect(
  support: SupportDefinition,
  statId?: string,
): boolean {
  if (statId && CONDITIONAL_STAT_RE.test(statId)) {
    return true;
  }
  return support.drawbacks.some(
    (drawback) =>
      drawback.kind === "usageCondition" ||
      drawback.kind === "consumesResource",
  );
}

function fromFactorContribution(
  entry: FactorContribution,
): MechanicSummaryContributor {
  return {
    supportId: entry.supportId,
    supportName: entry.supportName,
    mode: entry.mode,
    ...(entry.percentDelta !== undefined
      ? { percentDelta: entry.percentDelta }
      : {}),
    ...(entry.multiplier !== undefined ? { multiplier: entry.multiplier } : {}),
    ...(entry.damageShare !== undefined ? { damageShare: entry.damageShare } : {}),
    label: entry.label,
    ...(entry.statId ? { statId: entry.statId } : {}),
    ...(entry.isConditional ? { isConditional: true } : {}),
  };
}

function fromSupportEffect(
  support: SupportDefinition,
  effect: SupportEffectSummary,
  mode: FactorContributionMode,
  options: { readonly asPercent?: boolean } = {},
): MechanicSummaryContributor {
  const conditional = isConditionalEffect(support, effect.statId);
  return {
    supportId: support.id,
    supportName: support.name,
    mode,
    ...(effect.value !== undefined ? { numericValue: effect.value } : {}),
    ...(options.asPercent && effect.value !== undefined
      ? { percentDelta: effect.value }
      : {}),
    label: effect.label,
    ...(effect.statId ? { statId: effect.statId } : {}),
    ...(conditional ? { isConditional: true } : {}),
  };
}

function buildBucket(params: {
  readonly id: MechanicSummaryBucketId;
  readonly glossaryKey: ScalingGlossaryKey;
  readonly tone: MechanicSummaryTone;
  readonly valueKind: MechanicSummaryValueKind;
  readonly numericValue?: number;
  readonly valueDisplay?: string;
  readonly contributors: readonly MechanicSummaryContributor[];
}): MechanicSummaryBucket {
  return {
    id: params.id,
    glossaryKey: params.glossaryKey,
    priority: BUCKET_PRIORITY[params.id],
    tone: params.tone,
    valueKind: params.valueKind,
    ...(params.numericValue !== undefined
      ? { numericValue: params.numericValue }
      : {}),
    ...(params.valueDisplay !== undefined
      ? { valueDisplay: params.valueDisplay }
      : {}),
    hasConditional: params.contributors.some(
      (contributor) => contributor.isConditional === true,
    ),
    contributors: params.contributors,
  };
}

/**
 * Aggregates an already computed `SupportVariantEvaluation` into deterministically
 * sorted, compact scaling & mechanics buckets for socket summary bars.
 *
 * Design guarantees:
 * - Empty / neutral buckets (`×1.00`, `0%`, `0`) are never emitted.
 * - `+Gem Level` is kept separate from `More/Less Hit Damage` so the `+10%`
 *   orientation proxy in `evaluateSupportVariant` is never double-counted.
 * - Mixed or non-summable effects (e.g. Crit chance vs. Crit multiplier, or
 *   mixed Extra/Added damage types) are surfaced qualitatively without invented weights.
 */
export function summarizeVariantEvaluationMechanics(
  evaluation: SupportVariantEvaluation,
): VariantMechanicsSummary {
  if (evaluation.resolvedSupports.length === 0) {
    return {
      variantId: evaluation.variantId,
      variantName: evaluation.variantName,
      socketCount: evaluation.socketCount,
      buckets: [],
    };
  }

  const buckets: MechanicSummaryBucket[] = [];

  // 1) Pure More / Less Hit Damage. Gem levels and extra damage have own buckets.
  const hitDamageEntries = evaluation.damage.breakdown.filter(
    (entry) =>
      entry.category === "hitDamage" &&
      entry.glossaryKey !== "gemLevel" &&
      entry.glossaryKey !== "addedDamage" &&
      entry.damageShare !== 0,
  );
  if (hitDamageEntries.length > 0) {
    const roundedMult = roundTo(evaluation.damage.moreDamageMultiplier, 2);
    if (roundedMult !== 1) {
      const negativeEntries = hitDamageEntries.filter(
        (entry) => (entry.percentDelta ?? 0) < 0,
      );
      const allNegativeAreReduced =
        negativeEntries.length > 0 &&
        negativeEntries.every((entry) => entry.glossaryKey === "reducedDamage");
      const glossaryKey: ScalingGlossaryKey =
        roundedMult > 1
          ? "moreDamage"
          : allNegativeAreReduced
            ? "reducedDamage"
            : "lessDamage";

      buckets.push(
        buildBucket({
          id: "hitDamage",
          glossaryKey,
          tone: roundedMult > 1 ? "positive" : "negative",
          valueKind: "multiplier",
          numericValue: roundedMult,
          valueDisplay: formatMultiplierValue(roundedMult),
          contributors: hitDamageEntries.map(fromFactorContribution),
        }),
      );
    }
  }

  // 2) Structured per-support effects not reduced to a single scalar on evaluation
  const gemLevelEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const addedDamageEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const penetrationEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const critEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const increasedDamageEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const accuracyEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const projectileEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const chainEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const forkEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const pierceEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const aftershockEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];
  const comboPayoffEntries: {
    support: SupportDefinition;
    effect: SupportEffectSummary;
  }[] = [];

  for (const support of evaluation.resolvedSupports) {
    for (const effect of support.effects) {
      if (effect.kind === "gemLevel") {
        gemLevelEntries.push({ support, effect });
      } else if (effect.kind === "addedDamage") {
        addedDamageEntries.push({ support, effect });
      } else if (effect.kind === "penetration") {
        penetrationEntries.push({ support, effect });
      } else if (
        effect.kind === "crit" ||
        (effect.kind === "moreDamage" &&
          effect.statId !== undefined &&
          CRIT_MULTIPLIER_STAT_RE.test(effect.statId))
      ) {
        critEntries.push({ support, effect });
      } else if (effect.kind === "increasedDamage" || effect.kind === "accuracy") {
        if (resolveEffectGlossaryKey(effect) === "accuracy") {
          accuracyEntries.push({ support, effect });
        } else {
          increasedDamageEntries.push({ support, effect });
        }
      } else if (effect.kind === "additionalProjectiles") {
        projectileEntries.push({ support, effect });
      } else if (effect.kind === "chain") {
        chainEntries.push({ support, effect });
      } else if (effect.kind === "fork") {
        forkEntries.push({ support, effect });
      } else if (effect.kind === "pierce") {
        pierceEntries.push({ support, effect });
      } else if (effect.kind === "aftershock") {
        aftershockEntries.push({ support, effect });
      } else if (effect.kind === "comboPayoff") {
        comboPayoffEntries.push({ support, effect });
      }
    }
  }

  // +Gem Level
  if (gemLevelEntries.length > 0) {
    const allNumeric = gemLevelEntries.every(
      ({ effect }) => effect.value !== undefined && effect.value > 0,
    );
    const totalLevels = allNumeric
      ? gemLevelEntries.reduce((sum, { effect }) => sum + (effect.value ?? 0), 0)
      : 0;
    buckets.push(
      buildBucket({
        id: "gemLevel",
        glossaryKey: "gemLevel",
        tone: "positive",
        valueKind: allNumeric && totalLevels > 0 ? "signedInteger" : "qualitative",
        ...(allNumeric && totalLevels > 0
          ? {
              numericValue: totalLevels,
              valueDisplay: formatSignedIntegerValue(totalLevels),
            }
          : {}),
        contributors: gemLevelEntries.map(({ support, effect }) =>
          fromSupportEffect(
            support,
            effect,
            allNumeric ? "additive" : "qualitative",
          ),
        ),
      }),
    );
  }

  // Extra / Added Damage (sum % only when every contributor is a clean % gain-as-extra stat)
  if (addedDamageEntries.length > 0) {
    const allPercentExtra = addedDamageEntries.every(
      ({ effect }) =>
        effect.value !== undefined &&
        effect.value > 0 &&
        effect.statId !== undefined &&
        PERCENT_EXTRA_DAMAGE_STAT_RE.test(effect.statId),
    );
    const totalExtraPercent = allPercentExtra
      ? roundTo(
          addedDamageEntries.reduce(
            (sum, { effect }) => sum + (effect.value ?? 0),
            0,
          ),
          1,
        )
      : 0;
    buckets.push(
      buildBucket({
        id: "addedDamage",
        glossaryKey: "addedDamage",
        tone: "positive",
        valueKind:
          allPercentExtra && totalExtraPercent > 0
            ? "signedPercent"
            : "qualitative",
        ...(allPercentExtra && totalExtraPercent > 0
          ? {
              numericValue: totalExtraPercent,
              valueDisplay: formatSignedPercentValue(totalExtraPercent),
            }
          : {}),
        contributors: addedDamageEntries.map(({ support, effect }) =>
          fromSupportEffect(
            support,
            effect,
            allPercentExtra ? "additive" : "qualitative",
            { asPercent: allPercentExtra },
          ),
        ),
      }),
    );
  }

  // Penetration
  if (penetrationEntries.length > 0) {
    const allPercentPen = penetrationEntries.every(
      ({ effect }) =>
        effect.value !== undefined &&
        effect.value > 0 &&
        (effect.statId === undefined ||
          PENETRATION_PERCENT_STAT_RE.test(effect.statId)),
    );
    const totalPen = allPercentPen
      ? roundTo(
          penetrationEntries.reduce(
            (sum, { effect }) => sum + (effect.value ?? 0),
            0,
          ),
          1,
        )
      : 0;
    buckets.push(
      buildBucket({
        id: "penetration",
        glossaryKey: "penetration",
        tone: "positive",
        valueKind:
          allPercentPen && totalPen > 0 ? "signedPercent" : "qualitative",
        ...(allPercentPen && totalPen > 0
          ? {
              numericValue: totalPen,
              valueDisplay: formatSignedPercentValue(totalPen),
            }
          : {}),
        contributors: penetrationEntries.map(({ support, effect }) =>
          fromSupportEffect(
            support,
            effect,
            allPercentPen ? "additive" : "qualitative",
            { asPercent: allPercentPen },
          ),
        ),
      }),
    );
  }

  // Critical Strike (always qualitative — mixes chance, multiplier, caps & procs)
  if (critEntries.length > 0) {
    buckets.push(
      buildBucket({
        id: "crit",
        glossaryKey: "crit",
        tone: "positive",
        valueKind: "qualitative",
        contributors: critEntries.map(({ support, effect }) =>
          fromSupportEffect(support, effect, "qualitative"),
        ),
      }),
    );
  }

  // Keep conditional damage and projectile behaviour visible without adding
  // percentages to the hit multiplier or to fixed projectile counts.
  for (const kind of ["damageOverTime", "enemyDamageTaken", "projectileModifier", "reloadSpeed"] as const) {
    const contributors = evaluation.resolvedSupports.flatMap((support) =>
      support.effects
        .filter((effect) => effect.kind === kind)
        .map((effect) => fromSupportEffect(support, effect, "qualitative")),
    );
    if (contributors.length > 0) {
      buckets.push(buildBucket({
        id: kind,
        glossaryKey: kind,
        tone: "positive",
        valueKind: "qualitative",
        contributors,
      }));
    }
  }

  // Increased Damage (excluding Accuracy)
  if (increasedDamageEntries.length > 0) {
    const allNumeric = increasedDamageEntries.every(
      ({ effect }) => effect.value !== undefined && effect.value !== 0,
    );
    const totalIncreased = allNumeric
      ? roundTo(
          increasedDamageEntries.reduce(
            (sum, { effect }) => sum + (effect.value ?? 0),
            0,
          ),
          1,
        )
      : 0;
    if (!allNumeric || Math.abs(totalIncreased) >= 0.1) {
      buckets.push(
        buildBucket({
          id: "increasedDamage",
          glossaryKey: "increasedDamage",
          tone: totalIncreased < 0 ? "negative" : "positive",
          valueKind: allNumeric ? "signedPercent" : "qualitative",
          ...(allNumeric
            ? {
                numericValue: totalIncreased,
                valueDisplay: formatSignedPercentValue(totalIncreased),
              }
            : {}),
          contributors: increasedDamageEntries.map(({ support, effect }) =>
            fromSupportEffect(
              support,
              effect,
              allNumeric ? "additive" : "qualitative",
              { asPercent: allNumeric },
            ),
          ),
        }),
      );
    }
  }

  // Speed
  if (
    evaluation.speedFeel.breakdown.length > 0 &&
    Math.abs(evaluation.speedFeel.speedPercentDelta) >= 0.1
  ) {
    const delta = evaluation.speedFeel.speedPercentDelta;
    const hasMoreSpeed = evaluation.speedFeel.breakdown.some(
      (entry) => entry.glossaryKey === "moreSpeed",
    );
    const hasLessSpeed = evaluation.speedFeel.breakdown.some(
      (entry) => entry.glossaryKey === "lessSpeed",
    );
    const glossaryKey: ScalingGlossaryKey =
      delta > 0
        ? hasMoreSpeed
          ? "moreSpeed"
          : "increasedSpeed"
        : hasLessSpeed
          ? "lessSpeed"
          : "reducedSpeed";

    buckets.push(
      buildBucket({
        id: "speed",
        glossaryKey,
        tone: delta > 0 ? "positive" : "negative",
        valueKind: "signedPercent",
        numericValue: delta,
        valueDisplay: formatSignedPercentValue(delta),
        contributors: evaluation.speedFeel.breakdown.map(fromFactorContribution),
      }),
    );
  }

  // Area of Effect
  const areaEntries = evaluation.aoeClear.breakdown.filter(
    (entry) => entry.category === "area",
  );
  if (areaEntries.length > 0) {
    const delta = evaluation.aoeClear.areaPercentDelta;
    const hasQualitativeArea = areaEntries.some(
      (entry) => entry.mode === "qualitative",
    );
    if (Math.abs(delta) >= 0.1) {
      buckets.push(
        buildBucket({
          id: "area",
          glossaryKey: delta > 0 ? "areaOfEffect" : "lessArea",
          tone: delta > 0 ? "positive" : "negative",
          valueKind: "signedPercent",
          numericValue: delta,
          valueDisplay: formatSignedPercentValue(delta),
          contributors: areaEntries.map(fromFactorContribution),
        }),
      );
    } else if (hasQualitativeArea) {
      buckets.push(
        buildBucket({
          id: "area",
          glossaryKey: "areaOfEffect",
          tone: "positive",
          valueKind: "qualitative",
          contributors: areaEntries.map(fromFactorContribution),
        }),
      );
    }
  }

  // Additional Projectiles
  if (projectileEntries.length > 0) {
    const totalProj = projectileEntries.reduce(
      (sum, { effect }) => sum + (effect.value ?? 1),
      0,
    );
    if (totalProj > 0) {
      buckets.push(
        buildBucket({
          id: "additionalProjectiles",
          glossaryKey: "additionalProjectiles",
          tone: "positive",
          valueKind: "signedInteger",
          numericValue: totalProj,
          valueDisplay: formatSignedIntegerValue(totalProj),
          contributors: projectileEntries.map(({ support, effect }) =>
            fromSupportEffect(support, effect, "additive"),
          ),
        }),
      );
    }
  }

  // Chain (integer count only when every contributor is a flat chain count)
  if (chainEntries.length > 0) {
    const allFlatChainCount = chainEntries.every(
      ({ effect }) =>
        effect.value !== undefined &&
        effect.value > 0 &&
        (effect.statId === undefined
          ? effect.value <= 10
          : CHAIN_COUNT_STAT_RE.test(effect.statId)),
    );
    const totalChains = allFlatChainCount
      ? chainEntries.reduce((sum, { effect }) => sum + (effect.value ?? 0), 0)
      : 0;
    buckets.push(
      buildBucket({
        id: "chain",
        glossaryKey: "chain",
        tone: "positive",
        valueKind:
          allFlatChainCount && totalChains > 0
            ? "signedInteger"
            : "qualitative",
        ...(allFlatChainCount && totalChains > 0
          ? {
              numericValue: totalChains,
              valueDisplay: formatSignedIntegerValue(totalChains),
            }
          : {}),
        contributors: chainEntries.map(({ support, effect }) =>
          fromSupportEffect(
            support,
            effect,
            allFlatChainCount ? "additive" : "qualitative",
          ),
        ),
      }),
    );
  }

  // Fork
  if (forkEntries.length > 0) {
    buckets.push(
      buildBucket({
        id: "fork",
        glossaryKey: "fork",
        tone: "positive",
        valueKind: "qualitative",
        contributors: forkEntries.map(({ support, effect }) =>
          fromSupportEffect(support, effect, "qualitative"),
        ),
      }),
    );
  }

  // Pierce (qualitative because PoE2 pierce mixes % chance & conditional bonuses)
  if (pierceEntries.length > 0) {
    buckets.push(
      buildBucket({
        id: "pierce",
        glossaryKey: "pierce",
        tone: "positive",
        valueKind: "qualitative",
        contributors: pierceEntries.map(({ support, effect }) =>
          fromSupportEffect(support, effect, "qualitative"),
        ),
      }),
    );
  }

  // Main effects without a number that could be summed up
  for (const kind of [
    "additionalHits", "additionalUses", "higherLimit", "fasterDetonation",
    "remnantEffect", "additionalRemnants", "remnantPickupRange", "remnantsForAllies",
    "remnantBuff",
  ] as const) {
    const contributors = evaluation.resolvedSupports.flatMap((support) =>
      support.effects
        .filter((effect) => effect.kind === kind)
        .map((effect) => fromSupportEffect(support, effect, "qualitative")),
    );
    if (contributors.length === 0) continue;
    buckets.push(
      buildBucket({
        id: kind, glossaryKey: kind,
        tone: kind === "remnantsForAllies" ? "tradeoff" : "positive",
        valueKind: "qualitative", contributors,
      }),
    );
  }

  // Aftershock / Splash
  if (aftershockEntries.length > 0) {
    buckets.push(
      buildBucket({
        id: "aftershock",
        glossaryKey: "aftershock",
        tone: "positive",
        valueKind: "qualitative",
        contributors: aftershockEntries.map(({ support, effect }) =>
          fromSupportEffect(support, effect, "qualitative"),
        ),
      }),
    );
  }

  // Mana Multiplier / Efficiency
  if (
    evaluation.costsAndTradeoffs.manaBreakdown.length > 0 &&
    Math.abs(evaluation.costsAndTradeoffs.manaPercentDelta) >= 0.1
  ) {
    const manaDelta = evaluation.costsAndTradeoffs.manaPercentDelta;
    buckets.push(
      buildBucket({
        id: "mana",
        glossaryKey: manaDelta > 0 ? "manaMultiplier" : "manaEfficiency",
        tone: manaDelta > 0 ? "tradeoff" : "positive",
        valueKind: "signedPercent",
        numericValue: manaDelta,
        valueDisplay: formatSignedPercentValue(manaDelta),
        contributors: evaluation.costsAndTradeoffs.manaBreakdown.map(
          fromFactorContribution,
        ),
      }),
    );
  }

  // Added Cooldown
  if (evaluation.costsAndTradeoffs.addedCooldowns.length > 0) {
    const cooldowns = evaluation.costsAndTradeoffs.addedCooldowns;
    const singleDurationMs =
      cooldowns.length === 1 ? cooldowns[0]?.durationMs : undefined;
    const hasExactSeconds =
      singleDurationMs !== undefined && singleDurationMs > 0;
    const seconds = hasExactSeconds ? roundTo(singleDurationMs / 1000, 1) : 0;

    buckets.push(
      buildBucket({
        id: "addedCooldown",
        glossaryKey: "addedCooldown",
        tone: "tradeoff",
        valueKind: hasExactSeconds ? "durationSeconds" : "qualitative",
        ...(hasExactSeconds
          ? {
              numericValue: seconds,
              valueDisplay: formatDurationSecondsValue(seconds),
            }
          : {}),
        contributors: cooldowns.map((cd) => ({
          supportId: cd.supportId,
          supportName: cd.supportName,
          mode: "qualitative",
          ...(cd.durationMs !== undefined ? { numericValue: cd.durationMs } : {}),
          label: cd.label,
          ...(cd.statId ? { statId: cd.statId } : {}),
        })),
      }),
    );
  }

  // Control & Synergy buckets (always qualitative to avoid mixing buildup % and procs)
  const controlBuckets: readonly (
    | "armourBreak"
    | "ailmentBuildup"
    | "stunBuildup"
    | "chargeGeneration"
  )[] = ["armourBreak", "ailmentBuildup", "stunBuildup", "chargeGeneration"];

  for (const controlKind of controlBuckets) {
    const matches = evaluation.controlSynergy.effects.filter(
      (effect) => effect.kind === controlKind,
    );
    if (matches.length > 0) {
      buckets.push(
        buildBucket({
          id: controlKind,
          glossaryKey: controlKind,
          tone: "positive",
          valueKind: "qualitative",
          contributors: matches.map((entry) => ({
            supportId: entry.supportId,
            supportName: entry.supportName,
            mode: "qualitative",
            ...(entry.value !== undefined ? { numericValue: entry.value } : {}),
            label: entry.label,
            ...(entry.statId ? { statId: entry.statId } : {}),
          })),
        }),
      );
    }
  }

  // Combo Payoff
  if (comboPayoffEntries.length > 0) {
    buckets.push(
      buildBucket({
        id: "comboPayoff",
        glossaryKey: "comboPayoff",
        tone: "positive",
        valueKind: "qualitative",
        contributors: comboPayoffEntries.map(({ support, effect }) =>
          fromSupportEffect(support, effect, "qualitative"),
        ),
      }),
    );
  }

  // Accuracy
  if (accuracyEntries.length > 0) {
    const allNumeric = accuracyEntries.every(
      ({ effect }) => effect.value !== undefined && effect.value > 0,
    );
    const totalAcc = allNumeric
      ? roundTo(
          accuracyEntries.reduce(
            (sum, { effect }) => sum + (effect.value ?? 0),
            0,
          ),
          1,
        )
      : 0;
    buckets.push(
      buildBucket({
        id: "accuracy",
        glossaryKey: "accuracy",
        tone: "positive",
        valueKind:
          allNumeric && totalAcc > 0 ? "signedPercent" : "qualitative",
        ...(allNumeric && totalAcc > 0
          ? {
              numericValue: totalAcc,
              valueDisplay: formatSignedPercentValue(totalAcc),
            }
          : {}),
        contributors: accuracyEntries.map(({ support, effect }) =>
          fromSupportEffect(
            support,
            effect,
            allNumeric ? "additive" : "qualitative",
            { asPercent: allNumeric },
          ),
        ),
      }),
    );
  }

  // Central restriction drawbacks (non-numeric, non-mana, non-cooldown)
  for (const drawbackKind of RESTRICTION_DRAWBACK_KINDS) {
    const matches = evaluation.costsAndTradeoffs.drawbacks.filter(
      (drawback) => drawback.kind === drawbackKind,
    );
    if (matches.length > 0) {
      buckets.push(
        buildBucket({
          id: drawbackKind as MechanicSummaryBucketId,
          glossaryKey: drawbackKind,
          tone: "tradeoff",
          valueKind: "qualitative",
          contributors: matches.map((entry) => ({
            supportId: entry.supportId,
            supportName: entry.supportName,
            mode: "qualitative",
            ...(entry.value !== undefined ? { numericValue: entry.value } : {}),
            label: entry.label,
            ...(entry.statId ? { statId: entry.statId } : {}),
          })),
        }),
      );
    }
  }

  // Comfort / Utility buckets (low priority — naturally overflow unless utility-focused)
  const comfortKinds: readonly (
    | "duration"
    | "cooldownRecovery"
    | "leechRecovery"
    | "defense"
  )[] = ["duration", "cooldownRecovery", "leechRecovery", "defense"];

  for (const comfortKind of comfortKinds) {
    const matches = evaluation.speedFeel.comfortEffects.filter(
      (effect) => effect.kind === comfortKind,
    );
    if (matches.length === 0) continue;

    const isSummablePercentKind =
      comfortKind === "duration" || comfortKind === "cooldownRecovery";
    const allNumeric =
      isSummablePercentKind &&
      matches.every((entry) => entry.value !== undefined && entry.value > 0);
    const totalPercent = allNumeric
      ? roundTo(
          matches.reduce((sum, entry) => sum + (entry.value ?? 0), 0),
          1,
        )
      : 0;

    buckets.push(
      buildBucket({
        id: comfortKind,
        glossaryKey: comfortKind,
        tone: "neutral",
        valueKind:
          allNumeric && totalPercent > 0 ? "signedPercent" : "qualitative",
        ...(allNumeric && totalPercent > 0
          ? {
              numericValue: totalPercent,
              valueDisplay: formatSignedPercentValue(totalPercent),
            }
          : {}),
        contributors: matches.map((entry) => ({
          supportId: entry.supportId,
          supportName: entry.supportName,
          mode: allNumeric ? "additive" : "qualitative",
          ...(entry.value !== undefined ? { numericValue: entry.value } : {}),
          ...(allNumeric && entry.value !== undefined
            ? { percentDelta: entry.value }
            : {}),
          label: entry.label,
          ...(entry.statId ? { statId: entry.statId } : {}),
        })),
      }),
    );
  }

  buckets.sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    return a.id.localeCompare(b.id, "en");
  });

  return {
    variantId: evaluation.variantId,
    variantName: evaluation.variantName,
    socketCount: evaluation.socketCount,
    buckets,
  };
}

/**
 * Evaluates a `SupportVariant` via `evaluateSupportVariant` and summarizes its
 * active scaling & mechanics into deterministically ordered, compact buckets.
 */
export function summarizeVariantMechanics(
  variant: SupportVariant,
  supports:
    | readonly SupportDefinition[]
    | ReadonlyMap<string, SupportDefinition>,
  options: EvaluateSupportVariantOptions = {},
): VariantMechanicsSummary {
  const evaluation = evaluateSupportVariant(variant, supports, options);
  return summarizeVariantEvaluationMechanics(evaluation);
}

const BUCKET_SHORT_LABELS: Readonly<
  Record<
    MechanicSummaryBucketId,
    Readonly<Record<SupportedLocale, string>>
  >
> = {
  hitDamage: { en: "More Dmg", de: "Mehr Dmg" },
  gemLevel: { en: "Gem Lvl", de: "Gem-Stufe" },
  addedDamage: { en: "Extra", de: "Extra" },
  penetration: { en: "Pen", de: "Pen." },
  crit: { en: "Crit", de: "Krit" },
  damageOverTime: { en: "DoT", de: "DoT" },
  enemyDamageTaken: { en: "Enemy damage taken", de: "Schaden am Ziel" },
  projectileModifier: { en: "Projectile", de: "Projektil" },
  reloadSpeed: { en: "Reload", de: "Nachladen" },
  increasedDamage: { en: "Inc. Dmg", de: "Erh. Dmg" },
  speed: { en: "Speed", de: "Tempo" },
  area: { en: "AoE", de: "AoE" },
  additionalProjectiles: { en: "Proj", de: "Proj." },
  chain: { en: "Chain", de: "Kette" },
  fork: { en: "Fork", de: "Gabeln" },
  pierce: { en: "Pierce", de: "Durchb." },
  aftershock: { en: "Aftershock", de: "Nachbeben" },
  additionalHits: { en: "Extra Hits", de: "Mehr Treffer" },
  additionalUses: { en: "Extra Uses", de: "Mehr Einsätze" },
  higherLimit: { en: "Limit", de: "Limit" },
  fasterDetonation: { en: "Detonation", de: "Zündung" },
  remnantEffect: { en: "Remnant Effect", de: "Überrest-Wirkung" },
  additionalRemnants: { en: "Extra Remnants", de: "Mehr Überreste" },
  remnantPickupRange: { en: "Pickup Range", de: "Einsammelreichweite" },
  remnantsForAllies: { en: "Remnants for Allies", de: "Überreste für Verbündete" },
  remnantBuff: { en: "Remnant Buff", de: "Überrest-Stärkung" },
  mana: { en: "Mana", de: "Mana" },
  addedCooldown: { en: "CD", de: "CD" },
  armourBreak: { en: "Armour Break", de: "Rüstungsbr." },
  ailmentBuildup: { en: "Ailment", de: "Beeintr." },
  stunBuildup: { en: "Stun", de: "Betäub." },
  chargeGeneration: { en: "Charges", de: "Ladungen" },
  comboPayoff: { en: "Payoff", de: "Payoff" },
  accuracy: { en: "Accuracy", de: "Treffsich." },
  cannotDealDamageType: { en: "Dmg Lock", de: "Typ-Sperre" },
  cannotInflictAilment: { en: "No Ailment", de: "Keine Beeintr." },
  consumesResource: { en: "Consumes", de: "Verbraucht" },
  limitRestriction: { en: "Limit", de: "Limit" },
  usageCondition: { en: "Condition", de: "Bedingung" },
  duration: { en: "Duration", de: "Dauer" },
  cooldownRecovery: { en: "CDR", de: "Abkl.-Reg." },
  leechRecovery: { en: "Recovery", de: "Erholung" },
  defense: { en: "Defense", de: "Defensive" },
};

/**
 * Formats a `MechanicSummaryBucket` into compact localized pill copy
 * (e.g. `×1.42 More Dmg`, `+1 Gem Lvl`, `+25% Extra`, `-10% Speed`, `+35% Mana`).
 */
export function formatMechanicSummaryBucket(
  bucket: MechanicSummaryBucket,
  locale: SupportedLocale,
): FormattedMechanicSummaryBucket {
  let shortLabel = BUCKET_SHORT_LABELS[bucket.id][locale];

  // Use accurate sign-specific label for negative hit damage (`Less Dmg` / `Red. Dmg`)
  if (bucket.id === "hitDamage" && bucket.tone === "negative") {
    if (bucket.glossaryKey === "reducedDamage") {
      shortLabel = locale === "de" ? "Verr. Dmg" : "Red. Dmg";
    } else {
      shortLabel = locale === "de" ? "Weniger Dmg" : "Less Dmg";
    }
  } else if (bucket.id === "addedDamage" && bucket.valueKind === "qualitative") {
    shortLabel = locale === "de" ? "Extra-Dmg" : "Extra Dmg";
  } else if (bucket.id === "addedCooldown" && bucket.valueKind === "qualitative") {
    shortLabel = locale === "de" ? "Cooldown" : "Cooldown";
  }

  const valueText = bucket.valueDisplay;
  const pillText = valueText ? `${valueText} ${shortLabel}` : shortLabel;

  return {
    ...(valueText !== undefined ? { valueText } : {}),
    shortLabel,
    pillText,
  };
}
