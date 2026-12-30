import type {
  GeneratedSkillLevelsDataset,
  LevelSeries,
  SkillDefinition,
  SkillLevelTable,
} from "./data-types.js";

export type SkillLevelIndex = ReadonlyMap<string, SkillLevelTable>;

export type SkillLevelChangeKind =
  | "damageMultiplier"
  | "stat"
  | "cooldown"
  | "storedUses"
  | "manaCost"
  | "attackSpeed";

export interface SkillLevelChange {
  readonly kind: SkillLevelChangeKind;
  /** Effect that changes: the main skill or one of its secondary skills. */
  readonly effectId: string;
  readonly isSecondary: boolean;
  /** Set for changes tied to one statSet, when PoB2 names it. */
  readonly partLabel?: string;
  /** Set when `kind` is `"stat"`. */
  readonly statId?: string;
  readonly from: number;
  readonly to: number;
  /**
   * True when the value stays flat on most levels and jumps on this one, e.g.
   * Lunar Blessing's extra Moonbeam at gem level 21.
   */
  readonly isBreakpoint: boolean;
}

export function buildSkillLevelIndex(
  dataset: GeneratedSkillLevelsDataset,
): SkillLevelIndex {
  return new Map(dataset.tables.map((table) => [table.effectId, table]));
}

/** Levels outside the table use its lowest or highest entry. */
export function getLevelValue(series: LevelSeries, level: number): number {
  if (typeof series === "number") return series;
  const index = Math.min(Math.max(Math.floor(level), 1), series.length) - 1;
  return series[index]!;
}

function isMostlyFlat(series: LevelSeries): boolean {
  if (typeof series === "number") return true;
  const steps = series.length - 1;
  const changes = series.filter(
    (value, index) => index > 0 && value !== series[index - 1],
  ).length;
  return changes < steps / 2;
}

/**
 * Lists every known value that differs between two gem levels, for the main
 * skill first and then its secondary skills. An empty list means that the data
 * shows no change, not that the level is worthless (minion damage, for example,
 * is not part of these tables).
 */
export function compareSkillLevels(
  skill: Pick<SkillDefinition, "grantedEffectId" | "secondarySkills">,
  index: SkillLevelIndex,
  fromLevel: number,
  toLevel: number,
): readonly SkillLevelChange[] {
  const changes: SkillLevelChange[] = [];
  const effectIds = [
    skill.grantedEffectId,
    ...(skill.secondarySkills ?? []).map((secondary) => secondary.effectId),
  ];

  effectIds.forEach((effectId, position) => {
    const table = index.get(effectId);
    if (!table) return;

    const compare = (
      series: LevelSeries | undefined,
      details: Pick<SkillLevelChange, "kind" | "partLabel" | "statId">,
    ) => {
      if (series === undefined) return;
      const from = getLevelValue(series, fromLevel);
      const to = getLevelValue(series, toLevel);
      if (from === to) return;
      changes.push({
        ...details,
        effectId,
        isSecondary: position > 0,
        from,
        to,
        isBreakpoint: isMostlyFlat(series),
      });
    };

    for (const part of table.parts) {
      const partLabel = part.label ? { partLabel: part.label } : {};
      compare(part.damageMultiplier, { kind: "damageMultiplier", ...partLabel });
      for (const stat of part.stats) {
        compare(stat.values, { kind: "stat", statId: stat.id, ...partLabel });
      }
    }
    compare(table.cooldownSeconds, { kind: "cooldown" });
    compare(table.storedUses, { kind: "storedUses" });
    compare(table.manaCost, { kind: "manaCost" });
    compare(table.attackSpeedModifierPercent, { kind: "attackSpeed" });
  });

  return changes;
}
