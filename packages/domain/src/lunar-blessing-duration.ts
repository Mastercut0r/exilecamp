import type {
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";

export const LUNAR_BLESSING_BASE_DURATION_STAT_ID = "base_skill_effect_duration";
export const LUNAR_BLESSING_RAGE_DURATION_STAT_ID =
  "skill_lunar_blessing_extend_buff_by_X_ms_per_rage";
export const PROLONGED_DURATION_STAT_ID =
  "support_more_duration_skill_effect_duration_+%_final";

export const PROLONGED_DURATION_STAGE_ONE_ID = "ProlongedDurationSupport";
export const PROLONGED_DURATION_STAGE_TWO_ID = "ProlongedDurationSupportTwo";

export const LUNAR_BLESSING_EXAMPLE_RAGE_LEVELS = [0, 15, 30, 48] as const;

export interface LunarBlessingDurationRow {
  readonly rage: number;
  readonly rageBonusSeconds: number;
  readonly withoutGemSeconds: number;
  readonly withGemSeconds: number;
  readonly addedSeconds: number;
  /** Unrounded percentage gain over `withoutGemSeconds`; round only for display. */
  readonly relativeGainPercent: number;
  /** Alternative total if the Rage bonus also scaled with the gem modifier. */
  readonly ifRageAlsoScaledSeconds: number;
}

export interface LunarBlessingDurationStageComparison {
  readonly otherSupportId: string;
  readonly otherGemBonusPercent: number;
  readonly otherAddedSeconds: number;
  /** Positive when the active stage adds more seconds than the sibling stage (e.g. +0.25 s for II vs I). */
  readonly deltaSecondsVsOtherStage: number;
}

export interface LunarBlessingDurationModel {
  readonly skillId: string;
  readonly supportId: string;
  readonly gemBonusPercent: number;
  readonly baseDurationSeconds: number;
  readonly bonusSecondsPerRage: number;
  readonly addedBaseSeconds: number;
  readonly rows: readonly LunarBlessingDurationRow[];
  readonly stageComparison?: LunarBlessingDurationStageComparison;
}

function readUniquePositiveStat(
  stats: readonly { readonly id: string; readonly value: number }[],
  statId: string,
): number | undefined {
  const matches = stats.filter((stat) => stat.id === statId);
  if (matches.length !== 1) return undefined;
  const value = matches[0]?.value;
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return value;
}

function readVerifiedProlongedDurationBonus(
  support: SupportDefinition,
): number | undefined {
  if (
    support.id !== PROLONGED_DURATION_STAGE_ONE_ID &&
    support.id !== PROLONGED_DURATION_STAGE_TWO_ID
  ) {
    return undefined;
  }

  const statBonus = readUniquePositiveStat(
    support.constantStats,
    PROLONGED_DURATION_STAT_ID,
  );
  if (statBonus === undefined) return undefined;

  const matchingEffects = support.effects.filter(
    (effect) =>
      effect.kind === "duration" &&
      effect.statId === PROLONGED_DURATION_STAT_ID,
  );
  if (matchingEffects.length !== 1 || matchingEffects[0]?.value !== statBonus) {
    return undefined;
  }

  return statBonus;
}

function findSiblingProlongedDurationSupport(
  supportId: string,
  supportsById: ReadonlyMap<string, SupportDefinition> | undefined,
): SupportDefinition | undefined {
  if (!supportsById) return undefined;
  if (supportId === PROLONGED_DURATION_STAGE_ONE_ID) {
    return supportsById.get(PROLONGED_DURATION_STAGE_TWO_ID);
  }
  if (supportId === PROLONGED_DURATION_STAGE_TWO_ID) {
    return supportsById.get(PROLONGED_DURATION_STAGE_ONE_ID);
  }
  return undefined;
}

export function isProlongedDurationSupportId(supportId: string): boolean {
  return (
    supportId === PROLONGED_DURATION_STAGE_ONE_ID ||
    supportId === PROLONGED_DURATION_STAGE_TWO_ID
  );
}

/**
 * Computes the transparent base-only duration model for Lunar Blessing paired
 * with Prolonged Duration I/II using structured skill and support stats.
 *
 * Returns `undefined` for unrelated duration skills (e.g. Frost Bomb) or when
 * required stats are missing or ambiguous.
 */
export function buildLunarBlessingDurationModel(
  skill: SkillDefinition | undefined,
  support: SupportDefinition | undefined,
  supportsById?: ReadonlyMap<string, SupportDefinition>,
): LunarBlessingDurationModel | undefined {
  if (!skill || !support) return undefined;
  if (!skill.skillTypes.includes("Duration")) return undefined;

  const baseDurationMs = readUniquePositiveStat(
    skill.constantStats,
    LUNAR_BLESSING_BASE_DURATION_STAT_ID,
  );
  const rageDurationMs = readUniquePositiveStat(
    skill.constantStats,
    LUNAR_BLESSING_RAGE_DURATION_STAT_ID,
  );
  if (baseDurationMs === undefined || rageDurationMs === undefined) {
    return undefined;
  }

  const gemBonusPercent = readVerifiedProlongedDurationBonus(support);
  if (gemBonusPercent === undefined) return undefined;

  const baseDurationSeconds = baseDurationMs / 1000;
  const bonusSecondsPerRage = rageDurationMs / 1000;
  const addedBaseSeconds = (baseDurationSeconds * gemBonusPercent) / 100;

  const rows: LunarBlessingDurationRow[] =
    LUNAR_BLESSING_EXAMPLE_RAGE_LEVELS.map((rage) => {
      const rageBonusSeconds = rage * bonusSecondsPerRage;
      const withoutGemSeconds = baseDurationSeconds + rageBonusSeconds;
      const withGemSeconds =
        baseDurationSeconds * (1 + gemBonusPercent / 100) + rageBonusSeconds;
      const addedSeconds = withGemSeconds - withoutGemSeconds;
      const relativeGainPercent = (addedSeconds * 100) / withoutGemSeconds;
      const ifRageAlsoScaledSeconds =
        withoutGemSeconds * (1 + gemBonusPercent / 100);

      return {
        rage,
        rageBonusSeconds,
        withoutGemSeconds,
        withGemSeconds,
        addedSeconds,
        relativeGainPercent,
        ifRageAlsoScaledSeconds,
      };
    });

  const siblingSupport = findSiblingProlongedDurationSupport(
    support.id,
    supportsById,
  );
  const siblingBonus = siblingSupport
    ? readVerifiedProlongedDurationBonus(siblingSupport)
    : undefined;
  const stageComparison: LunarBlessingDurationStageComparison | undefined =
    siblingSupport && siblingBonus !== undefined
      ? {
          otherSupportId: siblingSupport.id,
          otherGemBonusPercent: siblingBonus,
          otherAddedSeconds: (baseDurationSeconds * siblingBonus) / 100,
          deltaSecondsVsOtherStage:
            addedBaseSeconds - (baseDurationSeconds * siblingBonus) / 100,
        }
      : undefined;

  return {
    skillId: skill.id,
    supportId: support.id,
    gemBonusPercent,
    baseDurationSeconds,
    bonusSecondsPerRage,
    addedBaseSeconds,
    rows,
    ...(stageComparison ? { stageComparison } : {}),
  };
}
