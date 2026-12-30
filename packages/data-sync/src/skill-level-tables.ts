import type {
  GeneratedSkillLevelsDataset,
  LevelSeries,
  SkillDefinition,
  SkillLevelPart,
  SkillLevelTable,
} from "@poe2-planner/domain";
import type { RawSkillEffect, RawSkillLevel, RawSkillStatSet } from "./lua-ast.js";

/** Strips float noise from the Lua export (0.30000001192093 -> 0.3). */
function round(value: number): number {
  return Number(value.toFixed(4));
}

function toSeries(values: readonly number[]): LevelSeries {
  const rounded = values.map(round);
  const first = rounded[0]!;
  return rounded.every((value) => value === first) ? first : rounded;
}

function buildPart(
  set: RawSkillStatSet,
  skillLevels: readonly RawSkillLevel[],
): SkillLevelPart {
  const rowByLevel = new Map((set.levels ?? []).map((row) => [row.level, row]));

  // PoB2 merges the statSet row over the skill row and treats a missing
  // multiplier as 100% (Moonbeam level 6 has none between 93% and 108%).
  const multipliers = skillLevels.map(
    ({ level, baseMultiplier }) =>
      rowByLevel.get(level)?.baseMultiplier ?? baseMultiplier,
  );
  const hasMultiplier = multipliers.some((value) => value !== undefined);

  // PoB2 falls back to the level 1 row when a statSet lists a single row only.
  const rows = skillLevels.map(
    ({ level }) => rowByLevel.get(level) ?? rowByLevel.get(1),
  );
  const valuesById = new Map<string, number[]>();
  set.stats.forEach((id, index) => {
    const values = rows.map((row) => row?.values[index]);
    if (values.every((value) => value === undefined)) return;
    // PoB2 adds up a stat that is listed repeatedly (Solar Orb's Ignite).
    const previous = valuesById.get(id);
    valuesById.set(
      id,
      // A gap within an otherwise valued stat counts as 1 in PoB2.
      values.map((value, row) => (previous?.[row] ?? 0) + (value ?? 1)),
    );
  });
  const stats = [...valuesById].map(([id, values]) => ({
    id,
    values: toSeries(values),
  }));

  return {
    ...(set.label ? { label: set.label } : {}),
    ...(hasMultiplier
      ? { damageMultiplier: toSeries(multipliers.map((value) => value ?? 1)) }
      : {}),
    stats,
  };
}

/** Returns undefined for effects without a level table. */
export function buildSkillLevelTable(
  effect: Pick<RawSkillEffect, "id" | "levels" | "statSets">,
): SkillLevelTable | undefined {
  const { id: effectId, levels, statSets } = effect;
  if (levels.length === 0) return undefined;
  // Skills granted by items can exist on one fixed level only (e.g. level 8).
  const isFixedLevel = levels.length === 1;
  if (!isFixedLevel && levels.some((row, index) => row.level !== index + 1)) {
    throw new Error(`Skill effect "${effectId}" has a gap in its level table.`);
  }

  // PoB2 reads a value missing on single levels as 0.
  const readField = (
    field: "cooldown" | "storedUses" | "manaCost" | "attackSpeedMultiplier",
  ): LevelSeries | undefined => {
    const values = levels.map((row) => row[field]);
    return values.some((value) => value !== undefined)
      ? toSeries(values.map((value) => value ?? 0))
      : undefined;
  };
  const cooldownSeconds = readField("cooldown");
  const storedUses = readField("storedUses");
  const manaCost = readField("manaCost");
  const attackSpeedModifierPercent = readField("attackSpeedMultiplier");

  return {
    effectId,
    maxLevel: levels.at(-1)!.level,
    ...(cooldownSeconds !== undefined ? { cooldownSeconds } : {}),
    ...(storedUses !== undefined ? { storedUses } : {}),
    ...(manaCost !== undefined ? { manaCost } : {}),
    ...(attackSpeedModifierPercent !== undefined
      ? { attackSpeedModifierPercent }
      : {}),
    parts: statSets.map((set) => buildPart(set, levels)),
  };
}

export function buildSkillLevelsDataset(
  meta: GeneratedSkillLevelsDataset["meta"],
  skills: readonly SkillDefinition[],
  effectsById: ReadonlyMap<string, RawSkillEffect>,
): GeneratedSkillLevelsDataset {
  const effectIds = new Set(
    skills.flatMap((skill) => [
      skill.grantedEffectId,
      ...(skill.secondarySkills ?? []).map((secondary) => secondary.effectId),
    ]),
  );
  const tables = [...effectIds].sort().flatMap((id) => {
    const effect = effectsById.get(id);
    const table = effect && buildSkillLevelTable(effect);
    return table ? [table] : [];
  });
  return { meta, tables };
}

/** One line per table keeps the file small and patch diffs readable. */
export function serializeSkillLevelsDataset(
  dataset: GeneratedSkillLevelsDataset,
): string {
  const lines = dataset.tables.map((table) => JSON.stringify(table));
  return `{\n"meta": ${JSON.stringify(dataset.meta)},\n"tables": [\n${lines.join(",\n")}\n]\n}\n`;
}
