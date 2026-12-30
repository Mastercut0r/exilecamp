import { describe, expect, it } from "vitest";
import rawLevels from "../../../data/generated/skill-levels.json";
import rawSkills from "../../../data/generated/skills.json";
import type {
  GeneratedSkillLevelsDataset,
  GeneratedSkillsDataset,
} from "./data-types.js";
import {
  buildSkillLevelIndex,
  compareSkillLevels,
  getLevelValue,
} from "./skill-levels.js";

const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const levels = rawLevels as unknown as GeneratedSkillLevelsDataset;
const index = buildSkillLevelIndex(levels);

function requireSkill(id: string) {
  const skill = skills.find((entry) => entry.id === id);
  if (!skill) throw new Error(`Skill ${id} missing`);
  return skill;
}

/** `kind or statId` -> [from, to] for one gem level step. */
function changesOf(id: string, from = 20, to = 21) {
  return Object.fromEntries(
    compareSkillLevels(requireSkill(id), index, from, to).map((change) => [
      change.statId ?? change.kind,
      [change.from, change.to],
    ]),
  );
}

describe("skill levels and secondary skills (#229)", () => {
  it("covers the buff, the Moonbeam and its extra beam for Lunar Blessing", () => {
    const beam = {
      effectId: "WolfLunarBlessingBeamAttackPlayer",
      isSecondary: true,
      partLabel: "Moonbeam",
    };
    expect(
      compareSkillLevels(requireSkill("WolfLunarBlessing"), index, 20, 21),
    ).toEqual([
      {
        kind: "stat",
        effectId: "WolfLunarBlessingPlayer",
        isSecondary: false,
        partLabel: "Lunar Blessing",
        statId: "wolf_lunar_blessing_all_damage_%_to_gain_as_cold_damage",
        from: 59,
        to: 60,
        isBreakpoint: false,
      },
      {
        kind: "manaCost",
        effectId: "WolfLunarBlessingPlayer",
        isSecondary: false,
        from: 166,
        to: 179,
        isBreakpoint: false,
      },
      { ...beam, kind: "damageMultiplier", from: 2.35, to: 2.51, isBreakpoint: false },
      {
        ...beam,
        kind: "stat",
        statId: "wolf_lunar_blessing_beam_attack_extra_beams_to_trigger",
        from: 5,
        to: 6,
        isBreakpoint: true,
      },
    ]);
    // One level earlier there is no extra beam to gain.
    expect(changesOf("WolfLunarBlessing", 19, 20)).not.toHaveProperty(
      "wolf_lunar_blessing_beam_attack_extra_beams_to_trigger",
    );
  });

  it("matches the audited values for attacks and spells", () => {
    expect(changesOf("LunarAssault")).toMatchObject({ damageMultiplier: [1.25, 1.31] });
    expect(changesOf("WolfArcticHowl")).toMatchObject({
      secondary_minimum_base_cold_damage: [186, 214],
      secondary_maximum_base_cold_damage: [279, 320],
    });
  });

  it("reads the Moonbeam multiplier missing on level 6 as 100%", () => {
    const part = index.get("WolfLunarBlessingBeamAttackPlayer")?.parts[0];
    expect([5, 6, 7].map((level) => getLevelValue(part!.damageMultiplier!, level)))
      .toEqual([0.93, 1, 1.08]);
  });

  it("clamps levels outside the table", () => {
    expect(getLevelValue([10, 20, 30], 0)).toBe(10);
    expect(getLevelValue([10, 20, 30], 99)).toBe(30);
    expect(getLevelValue(7, 99)).toBe(7);
    expect(changesOf("LunarAssault", 40, 41)).toEqual({});
  });

  it("keeps support effects such as Pounce's socket rules out of the secondary skills", () => {
    const ids = (id: string) =>
      (requireSkill(id).secondarySkills ?? []).map((entry) => entry.effectId);
    expect(ids("WolfPounce")).toEqual([
      "WolfPounceMarkPlayer",
      "WolfPounceSummonWolfPlayer",
    ]);
    expect(ids("WolfShred")).toEqual(["IceFragmentsPlayer"]);
    expect(requireSkill("LunarAssault")).not.toHaveProperty("secondarySkills");
  });

  it("has a consistent table for every main and secondary skill effect", () => {
    const effectIds = skills.flatMap((skill) => [
      skill.grantedEffectId,
      ...(skill.secondarySkills ?? []).map((entry) => entry.effectId),
    ]);
    // The one gem whose effect the loaded PoB2 files do not define (sync warning).
    const undefinedInSource = "DestructiveLinkSkeletonBombadierMinion";
    expect(levels.tables.map((table) => table.effectId)).toEqual(
      [...new Set(effectIds)].filter((id) => id !== undefinedInSource).sort(),
    );

    for (const table of levels.tables) {
      for (const part of table.parts) {
        const statIds = part.stats.map((stat) => stat.id);
        expect(new Set(statIds).size, table.effectId).toBe(statIds.length);
      }
      const series = [
        table.cooldownSeconds,
        table.storedUses,
        table.manaCost,
        table.attackSpeedModifierPercent,
        ...table.parts.flatMap((part) => [
          part.damageMultiplier,
          ...part.stats.map((stat) => stat.values),
        ]),
      ];
      for (const entry of series) {
        if (Array.isArray(entry)) expect(entry).toHaveLength(table.maxLevel);
      }
    }
  });
});
