import { describe, expect, it } from "vitest";
import { parseSkillsLua } from "./lua-ast.js";
import {
  buildSkillLevelTable,
  serializeSkillLevelsDataset,
} from "./skill-level-tables.js";

function tableFor(lua: string) {
  const effect = parseSkillsLua(lua).get("Sample");
  if (!effect) throw new Error("Sample effect missing");
  return buildSkillLevelTable(effect);
}

describe("skill level tables (#229)", () => {
  it("merges statSet rows over skill rows and reads a missing multiplier as 100%", () => {
    expect(
      tableFor(`
skills["Sample"] = {
  name = "Sample",
  levels = {
    [1] = { baseMultiplier = 0.93, cooldown = 8, storedUses = 1, cost = { Mana = 10, }, },
    [2] = { cooldown = 8, storedUses = 1, cost = { Mana = 12, }, },
    [3] = { baseMultiplier = 1.08, attackSpeedMultiplier = -25, cooldown = 7.5, storedUses = 1, cost = { Mana = 14, }, },
  },
  statSets = {
    [1] = {
      label = "Strike",
      stats = { "extra_beams", "is_area_damage", },
      levels = {
        [1] = { 4, statInterpolation = { 1, }, actorLevel = 1, },
        [2] = { 4, statInterpolation = { 1, }, actorLevel = 3, },
        [3] = { 5, statInterpolation = { 1, }, actorLevel = 6, },
      },
    },
    [2] = {
      label = "Shards",
      stats = { "shard_count", },
      levels = {
        [1] = { 3, baseMultiplier = 0.30000001192093, statInterpolation = { 1, }, actorLevel = 1, },
      },
    },
  },
}
`),
    ).toEqual({
      effectId: "Sample",
      maxLevel: 3,
      cooldownSeconds: [8, 8, 7.5],
      storedUses: 1,
      manaCost: [10, 12, 14],
      attackSpeedModifierPercent: [0, 0, -25],
      parts: [
        {
          label: "Strike",
          damageMultiplier: [0.93, 1, 1.08],
          // The flag-only stat has no value and stays out of the table.
          stats: [{ id: "extra_beams", values: [4, 4, 5] }],
        },
        {
          label: "Shards",
          // The single row sets stats for all levels, its multiplier only level 1.
          damageMultiplier: [0.3, 1, 1.08],
          stats: [{ id: "shard_count", values: 3 }],
        },
      ],
    });
  });

  it("adds up a stat listed repeatedly in one statSet", () => {
    const table = tableFor(`
skills["Sample"] = {
  levels = { [1] = { }, [2] = { }, },
  statSets = {
    [1] = {
      label = "Ignite",
      stats = { "fire_damage", "projectiles", "fire_damage", "projectiles", },
      levels = {
        [1] = { 10, 0, 100, 3, statInterpolation = { 1, 1, 1, 1, }, actorLevel = 1, },
        [2] = { 12, 0, 120, 3, statInterpolation = { 1, 1, 1, 1, }, actorLevel = 3, },
      },
    },
  },
}
`);
    expect(table?.parts[0]?.stats).toEqual([
      { id: "fire_damage", values: [110, 132] },
      { id: "projectiles", values: 3 },
    ]);
  });

  it("keeps item skills on one fixed level, rejects gaps and skips effects without levels", () => {
    expect(
      tableFor(`skills["Sample"] = { levels = { [8] = { cooldown = 2, }, }, statSets = { }, }`),
    ).toEqual({ effectId: "Sample", maxLevel: 8, cooldownSeconds: 2, parts: [] });
    expect(() =>
      tableFor(`skills["Sample"] = { levels = { [1] = { }, [3] = { }, }, statSets = { }, }`),
    ).toThrow('"Sample" has a gap');
    expect(tableFor(`skills["Sample"] = { statSets = { }, }`)).toBeUndefined();
  });

  it("writes one valid JSON line per table", () => {
    const dataset = {
      meta: { schemaVersion: 1 as const, sourceRepo: "r", sourceRef: "dev", treeVersion: "1_0" },
      tables: [
        { effectId: "A", maxLevel: 1, parts: [] },
        { effectId: "B", maxLevel: 1, parts: [] },
      ],
    };
    const text = serializeSkillLevelsDataset(dataset);
    expect(JSON.parse(text)).toEqual(dataset);
    expect(text.split("\n").filter((line) => line.startsWith('{"effectId"'))).toHaveLength(2);
  });
});
