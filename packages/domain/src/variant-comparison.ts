import {
  getActiveSupportVariant,
  type BuildPlan,
  type SkillRole,
  type SupportVariant,
} from "./build-plan.js";
import type {
  MechanicTag,
  ScalingGlossaryKey,
  SupportDefinition,
  SupportDrawback,
  SupportDrawbackKind,
  SupportEffectKind,
  SupportEffectSummary,
} from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import {
  validateSupportSetup,
  type SkillCompatibilityInput,
  type SupportSetupValidationResult,
} from "./support-compatibility.js";

export type FactorContributionCategory =
  | "hitDamage"
  | "speed"
  | "mana"
  | "area"
  | "clear"
  | "control";

export type FactorContributionMode =
  | "multiplicative"
  | "additive"
  | "qualitative";

/**
 * Transparent breakdown entry showing how a single support contributes to an
 * orientation factor ("Why +24%?").
 */
export interface FactorContribution {
  readonly supportId: string;
  readonly supportName: string;
  readonly category: FactorContributionCategory;
  readonly mode: FactorContributionMode;
  readonly percentDelta?: number;
  readonly multiplier?: number;
  readonly label: string;
  readonly statId?: string;
  readonly glossaryKey?: ScalingGlossaryKey;
  readonly isConditional?: boolean;
}

export interface VariantSupportEffectRef {
  readonly supportId: string;
  readonly supportName: string;
  readonly kind: SupportEffectKind;
  readonly value?: number;
  readonly label: string;
  readonly statId?: string;
}

export interface DamageOrientationProfile {
  /** Explicitly marks this factor as a transparent heuristic, never an exact PoB DPS sim. */
  readonly isApproximation: true;
  /** Combined DPS tendency multiplier (`hitMultiplier * speedMultiplier`), rounded to 4 decimals. */
  readonly combinedMultiplier: number;
  /** Combined DPS tendency delta in percent (e.g. `24.5` for `+24.5%`), rounded to 1 decimal. */
  readonly combinedPercentDelta: number;
  /** Pure hit-damage multiplier (`moreDamage` / `lessDamage` only). */
  readonly hitMultiplier: number;
  /** Hit-damage delta in percent, rounded to 1 decimal. */
  readonly hitPercentDelta: number;
  /** Speed multiplier contributing to the DPS tendency (`moreSpeed` / `lessSpeed` / `increasedSpeed`). */
  readonly speedMultiplier: number;
  /** Speed delta in percent, rounded to 1 decimal. */
  readonly speedPercentDelta: number;
  /** True when at least one numeric contributor depends on a combat condition. */
  readonly hasConditionalModifiers: boolean;
  /** Per-support breakdown of all numeric contributors to `combinedMultiplier`. */
  readonly breakdown: readonly FactorContribution[];
  /** Non-multiplicative damage effects (`crit`, `penetration`, `addedDamage`, `increasedDamage`, `comboPayoff`) listed qualitatively without invented weights. */
  readonly qualitativeNotes: readonly VariantSupportEffectRef[];
}

export type FeelRating = "slower" | "neutral" | "faster" | "snappy";

export interface CuratedFeelNote {
  readonly supportId: string;
  readonly supportName: string;
  readonly feelSummary?: LocalizedText;
  readonly curatedNotes?: LocalizedText;
}

export interface SpeedFeelProfile {
  /** Effective speed orientation multiplier (e.g. `1.15` for `+15%`, `0.9` for `-10%`). */
  readonly speedMultiplier: number;
  /** Speed delta in percent, rounded to 1 decimal. */
  readonly speedPercentDelta: number;
  /** Coarse rating for compact UI badges. */
  readonly rating: FeelRating;
  /** Per-support breakdown of speed modifiers. */
  readonly breakdown: readonly FactorContribution[];
  /** Curated playstyle/feel notes from `data/curated/supports.yaml`. */
  readonly feelNotes: readonly CuratedFeelNote[];
  /** Utility/comfort effects improving gameplay feel (duration, cooldown recovery, recovery/leech, defense, mana efficiency). */
  readonly comfortEffects: readonly VariantSupportEffectRef[];
}

export type ClearRating = "reduced" | "neutral" | "improved" | "strong";

export interface AoeClearProfile {
  /** Net Area of Effect percentage delta (`areaOfEffect` positives + `lessArea` negatives). */
  readonly areaPercentDelta: number;
  readonly additionalProjectiles: number;
  readonly chains: number;
  readonly pierces: number;
  readonly hasFork: boolean;
  readonly hasAftershockOrSplash: boolean;
  /**
   * Compact transparent clear orientation score (`0` = neutral, negative = tighter AoE,
   * positive = broader pack coverage) for bars and cross-variant deltas.
   */
  readonly score: number;
  readonly rating: ClearRating;
  /** Per-support breakdown of AoE & clear contributors (including `lessArea` penalties). */
  readonly breakdown: readonly FactorContribution[];
}

export interface VariantMechanicContribution {
  readonly mechanic: MechanicTag;
  readonly supportIds: readonly string[];
}

export interface ControlSynergyProfile {
  /** Deterministically sorted unique mechanics newly produced by supports (`addsProduces`). */
  readonly addedProduces: readonly MechanicTag[];
  /** Deterministically sorted unique mechanics newly consumed by supports (`addsConsumes`). */
  readonly addedConsumes: readonly MechanicTag[];
  readonly producesBreakdown: readonly VariantMechanicContribution[];
  readonly consumesBreakdown: readonly VariantMechanicContribution[];
  /** Structured control, ailment, armour break, stun, charge, and trigger effects. */
  readonly effects: readonly VariantSupportEffectRef[];
  /** Compact transparent control & synergy orientation score (`0` = none). */
  readonly score: number;
  /** Per-support breakdown of control & synergy contributions. */
  readonly breakdown: readonly FactorContribution[];
}

export interface VariantDrawbackEntry {
  readonly supportId: string;
  readonly supportName: string;
  readonly kind: SupportDrawbackKind;
  readonly value?: number;
  readonly label: string;
  readonly statId?: string;
}

export interface VariantCooldownEntry {
  readonly supportId: string;
  readonly supportName: string;
  readonly durationMs?: number;
  readonly label: string;
  readonly statId?: string;
}

export interface CostsAndTradeoffsProfile {
  /** Combined multiplicative mana multiplier across supports (`product(1 + manaMultiplier / 100)`). */
  readonly manaMultiplier: number;
  /** Combined mana cost delta in percent (e.g. `56` for `+56%`, `-10` for `-10%`). */
  readonly manaPercentDelta: number;
  /** Per-support breakdown of mana cost multipliers / reductions. */
  readonly manaBreakdown: readonly FactorContribution[];
  /** Cooldowns or periodic intervals added by supports (e.g. Fist of War 6s interval). */
  readonly addedCooldowns: readonly VariantCooldownEntry[];
  /** Non-mana drawbacks across supports (penalties, restrictions, resource consumption, cooldowns). */
  readonly drawbacks: readonly VariantDrawbackEntry[];
  /** All drawbacks across supports including `manaMultiplier` entries. */
  readonly allDrawbacks: readonly VariantDrawbackEntry[];
  /** Count of non-mana drawbacks plus 1 when net mana cost increases (`manaPercentDelta > 0`). */
  readonly tradeOffCount: number;
}

export type BuildSupportConflictKind = "exactDuplicate" | "sameGemFamily";

export interface BuildSupportConflictTarget {
  readonly slotId: string;
  readonly role: SkillRole;
  readonly skillId?: string;
  readonly activeVariantId?: string;
  readonly conflictingSupportId: string;
  readonly conflictingSupportName: string;
  readonly kind: BuildSupportConflictKind;
}

export interface BuildSupportConflict {
  readonly supportId: string;
  readonly supportName: string;
  readonly gemFamily: string;
  /** `"exactDuplicate"` if any other active slot uses the exact same support ID; otherwise `"sameGemFamily"`. */
  readonly kind: BuildSupportConflictKind;
  /** Other active skill slots in the build already using this support or `gemFamily`. */
  readonly conflictingSlots: readonly BuildSupportConflictTarget[];
}

export interface BuildActiveSupportUsageEntry {
  readonly supportId: string;
  readonly supportName: string;
  readonly gemFamily: string;
  readonly slotId: string;
  readonly role: SkillRole;
  readonly skillId?: string;
  readonly activeVariantId?: string;
}

export interface BuildConflictContext {
  readonly plan: Pick<BuildPlan, "skillSlots">;
  /** Slot ID of the variant being evaluated (excluded from self-conflict). */
  readonly currentSlotId: string;
}

export interface EvaluateSupportVariantOptions {
  /** Optional active skill used to run RPN / `gemFamily` setup validation (`S2.1`). */
  readonly skill?: SkillCompatibilityInput;
  /** Optional build context used to detect build-wide support conflicts in other active slots. */
  readonly buildContext?: BuildConflictContext;
}

export interface SupportVariantEvaluation {
  readonly variantId: string;
  readonly variantName: string;
  readonly supportIds: readonly string[];
  readonly resolvedSupports: readonly SupportDefinition[];
  readonly unknownSupportIds: readonly string[];
  readonly socketCount: number;
  readonly setupValidation?: SupportSetupValidationResult;
  readonly damage: DamageOrientationProfile;
  readonly speedFeel: SpeedFeelProfile;
  readonly aoeClear: AoeClearProfile;
  readonly controlSynergy: ControlSynergyProfile;
  readonly costsAndTradeoffs: CostsAndTradeoffsProfile;
  readonly buildConflicts: readonly BuildSupportConflict[];
}

export interface VariantComparisonDelta {
  /** Difference in combined damage percent delta vs. baseline (percentage points). */
  readonly damagePercentPoints: number;
  /** Relative damage change vs. baseline (`(variant / baseline - 1) * 100`, in %). */
  readonly relativeDamagePercent: number;
  /** Difference in speed percent delta vs. baseline (percentage points). */
  readonly speedPercentPoints: number;
  /** Difference in AoE/Clear score vs. baseline. */
  readonly aoeClearScoreDelta: number;
  /** Difference in Control/Synergy score vs. baseline. */
  readonly controlSynergyScoreDelta: number;
  /** Difference in combined mana cost delta vs. baseline (percentage points). */
  readonly manaPercentPoints: number;
  /** Mechanics added in this variant's `addedProduces` that are not in baseline. */
  readonly gainedProduces: readonly MechanicTag[];
  /** Mechanics present in baseline's `addedProduces` that are missing in this variant. */
  readonly lostProduces: readonly MechanicTag[];
}

export interface ComparedSupportVariant {
  readonly evaluation: SupportVariantEvaluation;
  readonly isBaseline: boolean;
  readonly deltaFromBaseline: VariantComparisonDelta;
}

export interface SupportVariantComparison {
  readonly slotId?: string;
  readonly baselineVariantId?: string;
  readonly variants: readonly ComparedSupportVariant[];
}

export interface CompareSupportVariantsOptions
  extends EvaluateSupportVariantOptions {
  /**
   * Baseline variant ID used for delta calculations.
   * Defaults to the active variant of `buildContext.currentSlotId` (when present
   * in `variants`), or otherwise the first variant in `variants`.
   */
  readonly baselineVariantId?: string;
}

const QUALITATIVE_DAMAGE_KINDS = new Set<SupportEffectKind>([
  "increasedDamage",
  "accuracy",
  "damageOverTime",
  "enemyDamageTaken",
  "addedDamage",
  "penetration",
  "crit",
  "comboPayoff",
]);

const COMFORT_EFFECT_KINDS = new Set<SupportEffectKind>([
  "duration",
  "cooldownRecovery",
  "reloadSpeed",
  "manaEfficiency",
  "leechRecovery",
  "defense",
]);

const CONTROL_SYNERGY_EFFECT_KINDS = new Set<SupportEffectKind>([
  "ailmentBuildup",
  "armourBreak",
  "stunBuildup",
  "chargeGeneration",
  "trigger",
]);

const AILMENT_OR_STUN_BUILDUP_STAT_RE =
  /(?:_|^)(stun|freeze|chill|shock|ignite|electrocute|pin|daze)_(multiplier|damage)/i;

const CRIT_MULTIPLIER_STAT_RE = /critical_damage_multiplier/i;

const RESTRICTED_OFF_TYPE_LESS_DAMAGE_STAT_RE =
  /(fire_and_lightning|cold_and_lightning|cold_and_fire|steel_infusion_elemental|non_command_skills|advancing_assault_projectile|retreating_assault_melee)_damage/i;

const CONDITIONAL_STAT_RE =
  /(_vs_|_if_|_while_|_when_|_per_|_recently|_after_|_against_|_from_distance|consume_enemy_|_on_low_life|_on_full_life|_on_heavy_stunning|_weapon_set_)/i;

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

function toSupportsMap(
  supports: readonly SupportDefinition[] | ReadonlyMap<string, SupportDefinition>,
): ReadonlyMap<string, SupportDefinition> {
  if (supports instanceof Map) {
    return supports;
  }
  const map = new Map<string, SupportDefinition>();
  for (const support of supports as readonly SupportDefinition[]) {
    map.set(support.id, support);
  }
  return map;
}

function isConditionalContribution(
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

function isAilmentOrStunBuildupStat(statId?: string): boolean {
  return statId !== undefined && AILMENT_OR_STUN_BUILDUP_STAT_RE.test(statId);
}

function isCritMultiplierStat(statId?: string): boolean {
  return statId !== undefined && CRIT_MULTIPLIER_STAT_RE.test(statId);
}

function isRestrictedOffTypeLessDamage(statId?: string): boolean {
  return (
    statId !== undefined &&
    RESTRICTED_OFF_TYPE_LESS_DAMAGE_STAT_RE.test(statId)
  );
}

function isReducedRatherThanLess(drawback: SupportDrawback): boolean {
  return /\breduced\b/i.test(drawback.label);
}

function classifyFeelRating(speedMultiplier: number): FeelRating {
  if (speedMultiplier < 0.95) {
    return "slower";
  }
  if (speedMultiplier >= 1.2) {
    return "snappy";
  }
  if (speedMultiplier >= 1.05) {
    return "faster";
  }
  return "neutral";
}

function classifyClearRating(score: number): ClearRating {
  if (score < 0) {
    return "reduced";
  }
  if (score === 0) {
    return "neutral";
  }
  if (score >= 8) {
    return "strong";
  }
  return "improved";
}

function makeEffectRef(
  support: SupportDefinition,
  effect: SupportEffectSummary,
  overrideKind?: SupportEffectKind,
): VariantSupportEffectRef {
  return {
    supportId: support.id,
    supportName: support.name,
    kind: overrideKind ?? effect.kind,
    ...(effect.value !== undefined ? { value: effect.value } : {}),
    label: effect.label,
    ...(effect.statId ? { statId: effect.statId } : {}),
  };
}

function addMechanicContributor(
  map: Map<MechanicTag, string[]>,
  mechanic: MechanicTag,
  supportId: string,
): void {
  const existing = map.get(mechanic);
  if (existing) {
    if (!existing.includes(supportId)) {
      existing.push(supportId);
    }
  } else {
    map.set(mechanic, [supportId]);
  }
}

function toSortedMechanicContributions(
  map: Map<MechanicTag, string[]>,
): readonly VariantMechanicContribution[] {
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([mechanic, supportIds]) => ({
      mechanic,
      supportIds: [...supportIds],
    }));
}

/**
 * Lists all active support usages across every skill slot in a `BuildPlan`
 * (using each slot's currently active `SupportVariant`).
 */
export function getBuildActiveSupportUsage(
  plan: Pick<BuildPlan, "skillSlots">,
  supports:
    | readonly SupportDefinition[]
    | ReadonlyMap<string, SupportDefinition>,
): readonly BuildActiveSupportUsageEntry[] {
  const supportsById = toSupportsMap(supports);
  const usages: BuildActiveSupportUsageEntry[] = [];

  for (const slot of plan.skillSlots) {
    const activeVariant = getActiveSupportVariant(slot);
    if (!activeVariant) {
      continue;
    }

    const seenInSlot = new Set<string>();
    for (const supportId of activeVariant.supportIds) {
      if (seenInSlot.has(supportId)) {
        continue;
      }
      seenInSlot.add(supportId);

      const support = supportsById.get(supportId);
      usages.push({
        supportId,
        supportName: support?.name ?? supportId,
        gemFamily: support?.gemFamily ?? "",
        slotId: slot.id,
        role: slot.role,
        ...(slot.skillId ? { skillId: slot.skillId } : {}),
        activeVariantId: activeVariant.id,
      });
    }
  }

  return usages;
}

/**
 * Detects build-wide support conflicts/notices when a support (exact same ID or
 * another tier within the same `gemFamily`) is already actively socketed in
 * another skill slot of the `BuildPlan`.
 *
 * Inactive variants in other slots and the current slot itself are ignored.
 */
export function detectBuildSupportConflicts(
  supportIds: readonly string[],
  currentSlotId: string,
  plan: Pick<BuildPlan, "skillSlots">,
  supports:
    | readonly SupportDefinition[]
    | ReadonlyMap<string, SupportDefinition>,
): readonly BuildSupportConflict[] {
  const supportsById = toSupportsMap(supports);
  const otherUsages = getBuildActiveSupportUsage(plan, supportsById).filter(
    (entry) => entry.slotId !== currentSlotId,
  );

  if (otherUsages.length === 0 || supportIds.length === 0) {
    return [];
  }

  const conflicts: BuildSupportConflict[] = [];
  const seenCandidateIds = new Set<string>();

  for (const supportId of supportIds) {
    if (seenCandidateIds.has(supportId)) {
      continue;
    }
    seenCandidateIds.add(supportId);

    const support = supportsById.get(supportId);
    const supportName = support?.name ?? supportId;
    const gemFamily = support?.gemFamily ?? "";

    const matchingTargets: BuildSupportConflictTarget[] = [];

    for (const usage of otherUsages) {
      let conflictKind: BuildSupportConflictKind | undefined;

      if (usage.supportId === supportId) {
        conflictKind = "exactDuplicate";
      } else if (gemFamily.length > 0 && usage.gemFamily === gemFamily) {
        conflictKind = "sameGemFamily";
      }

      if (!conflictKind) {
        continue;
      }

      matchingTargets.push({
        slotId: usage.slotId,
        role: usage.role,
        ...(usage.skillId ? { skillId: usage.skillId } : {}),
        ...(usage.activeVariantId
          ? { activeVariantId: usage.activeVariantId }
          : {}),
        conflictingSupportId: usage.supportId,
        conflictingSupportName: usage.supportName,
        kind: conflictKind,
      });
    }

    if (matchingTargets.length === 0) {
      continue;
    }

    matchingTargets.sort((a, b) => {
      if (a.kind !== b.kind) {
        return a.kind === "exactDuplicate" ? -1 : 1;
      }
      const slotCmp = a.slotId.localeCompare(b.slotId, "en");
      if (slotCmp !== 0) {
        return slotCmp;
      }
      return a.conflictingSupportId.localeCompare(b.conflictingSupportId, "en");
    });

    const highestKind: BuildSupportConflictKind = matchingTargets.some(
      (target) => target.kind === "exactDuplicate",
    )
      ? "exactDuplicate"
      : "sameGemFamily";

    conflicts.push({
      supportId,
      supportName,
      gemFamily,
      kind: highestKind,
      conflictingSlots: matchingTargets,
    });
  }

  conflicts.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === "exactDuplicate" ? -1 : 1;
    }
    const nameCmp = a.supportName.localeCompare(b.supportName, "en");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.supportId.localeCompare(b.supportId, "en");
  });

  return conflicts;
}

/**
 * Evaluates a single `SupportVariant` (typically 2–5 supports) across all five
 * comparison dimensions:
 * 1. Relative Damage Orientation Factor (`isApproximation: true`, Hit × Speed + breakdown)
 * 2. Speed & Playstyle Feel (speed multiplier, rating, curated `feelSummary`, comfort effects)
 * 3. AoE & Clear Contribution (area, projectiles, chain/fork/pierce, aftershock/splash)
 * 4. Control & Synergy (added `Produces`/`Consumes`, ailments, armour break, stun, charges)
 * 5. Costs & Trade-offs (combined mana multiplier, cooldowns, downsides)
 *
 * Optionally validates RPN/gemFamily compatibility (`options.skill`) and detects
 * build-wide support conflicts across other active slots (`options.buildContext`).
 */
export function evaluateSupportVariant(
  variant: SupportVariant,
  supports:
    | readonly SupportDefinition[]
    | ReadonlyMap<string, SupportDefinition>,
  options: EvaluateSupportVariantOptions = {},
): SupportVariantEvaluation {
  const supportsById = toSupportsMap(supports);

  const rawResolvedForValidation: SupportDefinition[] = [];
  const resolvedSupports: SupportDefinition[] = [];
  const unknownSupportIds: string[] = [];
  const seenResolvedIds = new Set<string>();

  for (const supportId of variant.supportIds) {
    const support = supportsById.get(supportId);
    if (!support) {
      if (!unknownSupportIds.includes(supportId)) {
        unknownSupportIds.push(supportId);
      }
      continue;
    }
    rawResolvedForValidation.push(support);
    if (!seenResolvedIds.has(support.id)) {
      seenResolvedIds.add(support.id);
      resolvedSupports.push(support);
    }
  }

  const setupValidation = options.skill
    ? validateSupportSetup(options.skill, rawResolvedForValidation)
    : undefined;

  // Dimension 1 & 2 accumulators
  let hitMultiplierRaw = 1;
  let moreSpeedMultiplierRaw = 1;
  let increasedSpeedPercentSum = 0;

  const hitBreakdown: FactorContribution[] = [];
  const speedBreakdown: FactorContribution[] = [];
  const qualitativeDamageNotes: VariantSupportEffectRef[] = [];
  const feelNotes: CuratedFeelNote[] = [];
  const comfortEffects: VariantSupportEffectRef[] = [];

  // Dimension 3 accumulators (AoE / Clear)
  let areaPercentDelta = 0;
  let additionalProjectiles = 0;
  let chains = 0;
  let pierces = 0;
  let hasFork = false;
  let hasAftershockOrSplash = false;
  let aftershockScoreBonus = 0;
  const aoeBreakdown: FactorContribution[] = [];

  // Dimension 4 accumulators (Control / Synergy)
  const producesMap = new Map<MechanicTag, string[]>();
  const consumesMap = new Map<MechanicTag, string[]>();
  const controlEffects: VariantSupportEffectRef[] = [];
  const controlBreakdown: FactorContribution[] = [];

  // Dimension 5 accumulators (Costs / Trade-offs)
  let manaMultiplierRaw = 1;
  const manaBreakdown: FactorContribution[] = [];
  const addedCooldowns: VariantCooldownEntry[] = [];
  const nonManaDrawbacks: VariantDrawbackEntry[] = [];
  const allDrawbacks: VariantDrawbackEntry[] = [];

  for (const support of resolvedSupports) {
    // Curated feel notes
    if (support.feelSummary || support.curatedNotes) {
      feelNotes.push({
        supportId: support.id,
        supportName: support.name,
        ...(support.feelSummary ? { feelSummary: support.feelSummary } : {}),
        ...(support.curatedNotes ? { curatedNotes: support.curatedNotes } : {}),
      });
    }

    // Mana multiplier (PoB2 stores percentage delta, e.g. 20 = +20%, -10 = -10%)
    if (support.manaMultiplier !== 0) {
      const factor = Math.max(0, 1 + support.manaMultiplier / 100);
      manaMultiplierRaw *= factor;
      manaBreakdown.push({
        supportId: support.id,
        supportName: support.name,
        category: "mana",
        mode: "multiplicative",
        percentDelta: support.manaMultiplier,
        multiplier: roundTo(factor, 4),
        label:
          support.manaMultiplier > 0
            ? `+${support.manaMultiplier}% Mana Cost`
            : `${support.manaMultiplier}% Mana Cost`,
        glossaryKey:
          support.manaMultiplier < 0 ? "manaEfficiency" : "manaMultiplier",
      });
    }

    // Added produces / consumes
    for (const mechanic of support.addsProduces) {
      addMechanicContributor(producesMap, mechanic, support.id);
      controlBreakdown.push({
        supportId: support.id,
        supportName: support.name,
        category: "control",
        mode: "qualitative",
        label: `Produces ${mechanic}`,
      });
    }
    for (const mechanic of support.addsConsumes) {
      addMechanicContributor(consumesMap, mechanic, support.id);
    }

    // Structured positive effects
    for (const effect of support.effects) {
      if (effect.kind === "moreDamage") {
        if (isAilmentOrStunBuildupStat(effect.statId)) {
          const buildupKind: SupportEffectKind = /stun/i.test(
            effect.statId ?? "",
          )
            ? "stunBuildup"
            : "ailmentBuildup";
          controlEffects.push(makeEffectRef(support, effect, buildupKind));
          controlBreakdown.push({
            supportId: support.id,
            supportName: support.name,
            category: "control",
            mode: "qualitative",
            ...(effect.value !== undefined
              ? { percentDelta: effect.value }
              : {}),
            label: effect.label,
            ...(effect.statId ? { statId: effect.statId } : {}),
          });
          continue;
        }

        if (isCritMultiplierStat(effect.statId)) {
          qualitativeDamageNotes.push(makeEffectRef(support, effect, "crit"));
          continue;
        }

        if (effect.value !== undefined) {
          const factor = Math.max(0, 1 + effect.value / 100);
          hitMultiplierRaw *= factor;
          const conditional = isConditionalContribution(support, effect.statId);
          hitBreakdown.push({
            supportId: support.id,
            supportName: support.name,
            category: "hitDamage",
            mode: "multiplicative",
            percentDelta: effect.value,
            multiplier: roundTo(factor, 4),
            label: effect.label,
            glossaryKey: "moreDamage",
            ...(effect.statId ? { statId: effect.statId } : {}),
            ...(conditional ? { isConditional: true } : {}),
          });
        } else {
          qualitativeDamageNotes.push(makeEffectRef(support, effect));
        }
        continue;
      }

      if (effect.kind === "gemLevel") {
        if (effect.value !== undefined && effect.value > 0) {
          // Transparent orientation heuristic: +1 Skill Gem Level ≈ +10% base hit scaling
          const estimatedPercent = effect.value * 10;
          const factor = Math.max(0, 1 + estimatedPercent / 100);
          hitMultiplierRaw *= factor;
          const conditional = isConditionalContribution(support, effect.statId);
          hitBreakdown.push({
            supportId: support.id,
            supportName: support.name,
            category: "hitDamage",
            mode: "multiplicative",
            percentDelta: estimatedPercent,
            multiplier: roundTo(factor, 4),
            label: effect.label,
            glossaryKey: "gemLevel",
            ...(effect.statId ? { statId: effect.statId } : {}),
            ...(conditional ? { isConditional: true } : {}),
          });
        } else {
          qualitativeDamageNotes.push(makeEffectRef(support, effect));
        }
        continue;
      }

      if (QUALITATIVE_DAMAGE_KINDS.has(effect.kind)) {
        qualitativeDamageNotes.push(makeEffectRef(support, effect));
        continue;
      }

      if (effect.kind === "moreSpeed" && effect.value !== undefined) {
        const factor = Math.max(0, 1 + effect.value / 100);
        moreSpeedMultiplierRaw *= factor;
        const conditional = isConditionalContribution(support, effect.statId);
        speedBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "speed",
          mode: "multiplicative",
          percentDelta: effect.value,
          multiplier: roundTo(factor, 4),
          label: effect.label,
          glossaryKey: "moreSpeed",
          ...(effect.statId ? { statId: effect.statId } : {}),
          ...(conditional ? { isConditional: true } : {}),
        });
        continue;
      }

      if (effect.kind === "increasedSpeed" && effect.value !== undefined) {
        increasedSpeedPercentSum += effect.value;
        const conditional = isConditionalContribution(support, effect.statId);
        speedBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "speed",
          mode: "additive",
          percentDelta: effect.value,
          multiplier: roundTo(1 + effect.value / 100, 4),
          label: effect.label,
          glossaryKey: "increasedSpeed",
          ...(effect.statId ? { statId: effect.statId } : {}),
          ...(conditional ? { isConditional: true } : {}),
        });
        continue;
      }

      if (effect.kind === "areaOfEffect") {
        const delta = effect.value ?? 0;
        areaPercentDelta += delta;
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "area",
          mode: delta !== 0 ? "additive" : "qualitative",
          ...(delta !== 0 ? { percentDelta: delta } : {}),
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (effect.kind === "projectileModifier") {
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "clear",
          mode: "qualitative",
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (effect.kind === "additionalProjectiles") {
        const count = effect.value ?? 1;
        additionalProjectiles += count;
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "clear",
          mode: "additive",
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (effect.kind === "chain") {
        const count = effect.value ?? 1;
        chains += count;
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "clear",
          mode: "additive",
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (effect.kind === "pierce") {
        const count = effect.value ?? 1;
        pierces += count;
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "clear",
          mode: "additive",
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (effect.kind === "fork") {
        hasFork = true;
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "clear",
          mode: "qualitative",
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (effect.kind === "aftershock") {
        hasAftershockOrSplash = true;
        aftershockScoreBonus += 5;
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "clear",
          mode: "qualitative",
          ...(effect.value !== undefined ? { percentDelta: effect.value } : {}),
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (CONTROL_SYNERGY_EFFECT_KINDS.has(effect.kind)) {
        controlEffects.push(makeEffectRef(support, effect));
        controlBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "control",
          mode: "qualitative",
          ...(effect.value !== undefined ? { percentDelta: effect.value } : {}),
          label: effect.label,
          ...(effect.statId ? { statId: effect.statId } : {}),
        });
        continue;
      }

      if (COMFORT_EFFECT_KINDS.has(effect.kind)) {
        comfortEffects.push(makeEffectRef(support, effect));
      }
    }

    // Drawbacks & penalties
    for (const drawback of support.drawbacks) {
      const entry: VariantDrawbackEntry = {
        supportId: support.id,
        supportName: support.name,
        kind: drawback.kind,
        ...(drawback.value !== undefined ? { value: drawback.value } : {}),
        label: drawback.label,
        ...(drawback.statId ? { statId: drawback.statId } : {}),
      };
      allDrawbacks.push(entry);

      if (drawback.kind !== "manaMultiplier") {
        nonManaDrawbacks.push(entry);
      }

      if (drawback.kind === "addedCooldown") {
        addedCooldowns.push({
          supportId: support.id,
          supportName: support.name,
          ...(drawback.value !== undefined
            ? { durationMs: drawback.value }
            : {}),
          label: drawback.label,
          ...(drawback.statId ? { statId: drawback.statId } : {}),
        });
      }

      if (
        drawback.kind === "lessDamage" &&
        drawback.value !== undefined &&
        !isAilmentOrStunBuildupStat(drawback.statId) &&
        !isRestrictedOffTypeLessDamage(drawback.statId)
      ) {
        const factor = Math.max(0, 1 + drawback.value / 100);
        hitMultiplierRaw *= factor;
        const conditional = isConditionalContribution(support, drawback.statId);
        const reduced = isReducedRatherThanLess(drawback);
        hitBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "hitDamage",
          mode: reduced ? "additive" : "multiplicative",
          percentDelta: drawback.value,
          multiplier: roundTo(factor, 4),
          label: drawback.label,
          glossaryKey: reduced ? "reducedDamage" : "lessDamage",
          ...(drawback.statId ? { statId: drawback.statId } : {}),
          ...(conditional ? { isConditional: true } : {}),
        });
      }

      if (drawback.kind === "lessSpeed" && drawback.value !== undefined) {
        const conditional = isConditionalContribution(support, drawback.statId);
        if (isReducedRatherThanLess(drawback)) {
          increasedSpeedPercentSum += drawback.value;
          speedBreakdown.push({
            supportId: support.id,
            supportName: support.name,
            category: "speed",
            mode: "additive",
            percentDelta: drawback.value,
            multiplier: roundTo(Math.max(0, 1 + drawback.value / 100), 4),
            label: drawback.label,
            glossaryKey: "reducedSpeed",
            ...(drawback.statId ? { statId: drawback.statId } : {}),
            ...(conditional ? { isConditional: true } : {}),
          });
        } else {
          const factor = Math.max(0, 1 + drawback.value / 100);
          moreSpeedMultiplierRaw *= factor;
          speedBreakdown.push({
            supportId: support.id,
            supportName: support.name,
            category: "speed",
            mode: "multiplicative",
            percentDelta: drawback.value,
            multiplier: roundTo(factor, 4),
            label: drawback.label,
            glossaryKey: "lessSpeed",
            ...(drawback.statId ? { statId: drawback.statId } : {}),
            ...(conditional ? { isConditional: true } : {}),
          });
        }
      }

      if (drawback.kind === "lessArea") {
        const delta = drawback.value ?? 0;
        areaPercentDelta += delta;
        aoeBreakdown.push({
          supportId: support.id,
          supportName: support.name,
          category: "area",
          mode: delta !== 0 ? "additive" : "qualitative",
          ...(delta !== 0 ? { percentDelta: delta } : {}),
          label: drawback.label,
          ...(drawback.statId ? { statId: drawback.statId } : {}),
        });
      }
    }
  }

  // Finalize Dimension 1 & 2
  const increasedSpeedFactor = Math.max(0.1, 1 + increasedSpeedPercentSum / 100);
  const speedMultiplierRaw = moreSpeedMultiplierRaw * increasedSpeedFactor;
  const combinedDamageRaw = hitMultiplierRaw * speedMultiplierRaw;

  const hitMultiplier = roundTo(hitMultiplierRaw, 4);
  const hitPercentDelta = roundTo((hitMultiplierRaw - 1) * 100, 1);
  const speedMultiplier = roundTo(speedMultiplierRaw, 4);
  const speedPercentDelta = roundTo((speedMultiplierRaw - 1) * 100, 1);
  const combinedMultiplier = roundTo(combinedDamageRaw, 4);
  const combinedPercentDelta = roundTo((combinedDamageRaw - 1) * 100, 1);

  const damageBreakdown: FactorContribution[] = [
    ...hitBreakdown,
    ...speedBreakdown,
  ];
  const hasConditionalModifiers = damageBreakdown.some(
    (item) => item.isConditional === true,
  );

  // Finalize Dimension 3 (AoE / Clear)
  const aoeScore =
    Math.round(areaPercentDelta / 5) +
    additionalProjectiles * 4 +
    chains * 5 +
    pierces * 2 +
    (hasFork ? 5 : 0) +
    aftershockScoreBonus;

  // Finalize Dimension 4 (Control / Synergy)
  const producesBreakdown = toSortedMechanicContributions(producesMap);
  const consumesBreakdown = toSortedMechanicContributions(consumesMap);
  const addedProduces = producesBreakdown.map((entry) => entry.mechanic);
  const addedConsumes = consumesBreakdown.map((entry) => entry.mechanic);
  const controlScore =
    addedProduces.length * 4 +
    controlEffects.length * 2 +
    addedConsumes.length;

  // Finalize Dimension 5 (Costs & Trade-offs)
  const manaMultiplier = roundTo(manaMultiplierRaw, 4);
  const manaPercentDelta = roundTo((manaMultiplierRaw - 1) * 100, 1);
  const tradeOffCount =
    nonManaDrawbacks.length + (manaPercentDelta > 0 ? 1 : 0);

  // Build-wide conflict check
  const buildConflicts = options.buildContext
    ? detectBuildSupportConflicts(
        variant.supportIds,
        options.buildContext.currentSlotId,
        options.buildContext.plan,
        supportsById,
      )
    : [];

  return {
    variantId: variant.id,
    variantName: variant.name,
    supportIds: [...variant.supportIds],
    resolvedSupports,
    unknownSupportIds,
    socketCount: variant.supportIds.length,
    ...(setupValidation ? { setupValidation } : {}),
    damage: {
      isApproximation: true,
      combinedMultiplier,
      combinedPercentDelta,
      hitMultiplier,
      hitPercentDelta,
      speedMultiplier,
      speedPercentDelta,
      hasConditionalModifiers,
      breakdown: damageBreakdown,
      qualitativeNotes: qualitativeDamageNotes,
    },
    speedFeel: {
      speedMultiplier,
      speedPercentDelta,
      rating: classifyFeelRating(speedMultiplier),
      breakdown: speedBreakdown,
      feelNotes,
      comfortEffects,
    },
    aoeClear: {
      areaPercentDelta: roundTo(areaPercentDelta, 1),
      additionalProjectiles,
      chains,
      pierces,
      hasFork,
      hasAftershockOrSplash,
      score: aoeScore,
      rating: classifyClearRating(aoeScore),
      breakdown: aoeBreakdown,
    },
    controlSynergy: {
      addedProduces,
      addedConsumes,
      producesBreakdown,
      consumesBreakdown,
      effects: controlEffects,
      score: controlScore,
      breakdown: controlBreakdown,
    },
    costsAndTradeoffs: {
      manaMultiplier,
      manaPercentDelta,
      manaBreakdown,
      addedCooldowns,
      drawbacks: nonManaDrawbacks,
      allDrawbacks,
      tradeOffCount,
    },
    buildConflicts,
  };
}

function computeDeltaFromBaseline(
  evaluation: SupportVariantEvaluation,
  baseline: SupportVariantEvaluation,
): VariantComparisonDelta {
  const baselineDamageMult = baseline.damage.combinedMultiplier;
  const relativeDamagePercent =
    baselineDamageMult > 0
      ? roundTo(
          (evaluation.damage.combinedMultiplier / baselineDamageMult - 1) * 100,
          1,
        )
      : 0;

  const baselineProducesSet = new Set(baseline.controlSynergy.addedProduces);
  const currentProducesSet = new Set(evaluation.controlSynergy.addedProduces);

  const gainedProduces = evaluation.controlSynergy.addedProduces.filter(
    (mechanic) => !baselineProducesSet.has(mechanic),
  );
  const lostProduces = baseline.controlSynergy.addedProduces.filter(
    (mechanic) => !currentProducesSet.has(mechanic),
  );

  return {
    damagePercentPoints: roundTo(
      evaluation.damage.combinedPercentDelta -
        baseline.damage.combinedPercentDelta,
      1,
    ),
    relativeDamagePercent,
    speedPercentPoints: roundTo(
      evaluation.speedFeel.speedPercentDelta -
        baseline.speedFeel.speedPercentDelta,
      1,
    ),
    aoeClearScoreDelta: evaluation.aoeClear.score - baseline.aoeClear.score,
    controlSynergyScoreDelta:
      evaluation.controlSynergy.score - baseline.controlSynergy.score,
    manaPercentPoints: roundTo(
      evaluation.costsAndTradeoffs.manaPercentDelta -
        baseline.costsAndTradeoffs.manaPercentDelta,
      1,
    ),
    gainedProduces,
    lostProduces,
  };
}

/**
 * Compares 1..N (typically 2–3) `SupportVariant`s for the same skill side by
 * side, evaluating each variant and computing transparent deltas relative to
 * a baseline variant.
 */
export function compareSupportVariants(
  variants: readonly SupportVariant[],
  supports:
    | readonly SupportDefinition[]
    | ReadonlyMap<string, SupportDefinition>,
  options: CompareSupportVariantsOptions = {},
): SupportVariantComparison {
  if (variants.length === 0) {
    return {
      ...(options.buildContext
        ? { slotId: options.buildContext.currentSlotId }
        : {}),
      variants: [],
    };
  }

  const supportsById = toSupportsMap(supports);
  const evaluations = variants.map((variant) =>
    evaluateSupportVariant(variant, supportsById, options),
  );

  // Determine baseline variant:
  // 1. Explicit `options.baselineVariantId` (if present in `variants`)
  // 2. Active variant of `buildContext.currentSlotId` (if present in `variants`)
  // 3. First variant in `variants`
  let baseline: SupportVariantEvaluation | undefined;

  if (options.baselineVariantId !== undefined) {
    baseline = evaluations.find(
      (evaluation) => evaluation.variantId === options.baselineVariantId,
    );
  }

  if (!baseline && options.buildContext) {
    const slot = options.buildContext.plan.skillSlots.find(
      (candidate) => candidate.id === options.buildContext?.currentSlotId,
    );
    const activeVariant = slot ? getActiveSupportVariant(slot) : undefined;
    if (activeVariant) {
      baseline = evaluations.find(
        (evaluation) => evaluation.variantId === activeVariant.id,
      );
    }
  }

  if (!baseline) {
    baseline = evaluations[0];
  }

  const resolvedBaseline = baseline!;

  return {
    ...(options.buildContext
      ? { slotId: options.buildContext.currentSlotId }
      : {}),
    baselineVariantId: resolvedBaseline.variantId,
    variants: evaluations.map((evaluation) => ({
      evaluation,
      isBaseline: evaluation.variantId === resolvedBaseline.variantId,
      deltaFromBaseline: computeDeltaFromBaseline(evaluation, resolvedBaseline),
    })),
  };
}
