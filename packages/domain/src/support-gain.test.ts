import { describe, expect, it } from "vitest";
import rawSkillLevels from "../../../data/generated/skill-levels.json";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import type {
  GeneratedSkillLevelsDataset,
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
} from "./data-types.js";
import type { SkillFocus } from "./skill-categorization.js";
import { buildSkillLevelIndex } from "./skill-levels.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { buildTargetSkillProfile } from "./support-ranking.js";
import { amplifiesOwnDamage, estimateGemLevelGain } from "./support-gain.js";
import { evaluateSupportVariant } from "./variant-comparison.js";

const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const skillLevels = buildSkillLevelIndex(
  rawSkillLevels as unknown as GeneratedSkillLevelsDataset,
);

function skill(id: string) {
  const found = skills.find((entry) => entry.id === id);
  if (!found) throw new Error(`Skill ${id} missing`);
  return found;
}

function gain(
  skillId: string,
  supportName: string,
  role: SkillFocus = "payoff",
  withLevels = true,
) {
  const variant = exploreCompatibleSupports(skill(skillId), role, supports, {
    lineage: "include",
    ...(withLevels ? { skillLevels } : {}),
  })
    .groups.flatMap((group) => group.variants)
    .find((entry) => entry.support.name === supportName);
  if (!variant) throw new Error(`${supportName} is not offered for ${skillId}`);
  return variant.gain;
}

describe("gain of further gem levels", () => {
  it("reads each skill's own values from level 20 to 21", () => {
    const percent = (id: string) => estimateGemLevelGain(id, 1, skillLevels)!.percent;
    expect(percent("WolfArcticHowlPlayer")).toBeCloseTo(15, 0);
    expect(percent("LunarAssaultPlayer")).toBeCloseTo(4.8, 1);
    expect(percent("HeraldOfIcePlayer")).toBeCloseTo(7.7, 1);
  });

  it("puts the extra Moonbeam between one and all beams hitting", () => {
    const moonbeam = estimateGemLevelGain(
      "WolfLunarBlessingBeamAttackPlayer",
      1,
      skillLevels,
    )!;
    expect(moonbeam.hasBreakpoint).toBe(true);
    expect(moonbeam.percent).toBeGreaterThan(6.8);
    expect(moonbeam.percent).toBeLessThan(24.7);
  });

  it("reads a damage range as one value", () => {
    // Slicing Winds grants 2 to 4 damage at level 20 and 3 to 4 at level 21.
    const buff = estimateGemLevelGain("SlicingWindsPlayer", 1, skillLevels);
    expect(buff?.percent).toBeCloseTo((7 / 6 - 1) * 100, 1);
  });

  it("uses a secondary skill's values if the main skill has none", () => {
    const mastery = gain("AncestralCry", "Fire Mastery");
    expect(mastery.primary?.reason).toBe("gemLevel");
    const compared = evaluateSupportVariant(
      { id: "v", name: "v", supportIds: ["FireMasterySupport"] },
      supports,
      { skill: skill("AncestralCry"), skillLevels },
    ).damage.hitPercentDelta;
    expect(Math.round(mastery.primary!.percent!)).toBe(compared);
  });

  it("does not guess without data", () => {
    expect(estimateGemLevelGain("Unknown", 1, skillLevels)).toBeUndefined();
    expect(estimateGemLevelGain("LunarAssaultPlayer", 1, undefined)).toBeUndefined();
    expect(gain("LunarAssault", "Cold Mastery", "payoff", false).gainClass).toBe(
      "unquantified",
    );
  });

  it("uses the same value in the variant comparison", () => {
    const evaluate = (skillId: string) =>
      evaluateSupportVariant(
        { id: "v", name: "v", supportIds: ["ColdMasterySupport"] },
        supports,
        { skill: skill(skillId), skillLevels },
      ).damage;
    expect(evaluate("LunarAssault").hitPercentDelta).toBe(5);
    expect(evaluate("WolfArcticHowl").hitPercentDelta).toBe(15);
    // Only Shred's Ice Fragments gain the level, not its own hits.
    expect(evaluate("WolfShred").hitMultiplier).toBe(1);
    expect(evaluate("WolfShred").qualitativeNotes).toHaveLength(1);
  });
});

describe("gain by area", () => {
  it("measures Lunar Blessing by the damage it adds while it runs", () => {
    expect(amplifiesOwnDamage(skill("WolfLunarBlessing"))).toBe(true);
    expect(amplifiesOwnDamage(skill("LunarAssault"))).toBe(false);
    expect(amplifiesOwnDamage(skill("OverwhelmingPresence"))).toBe(false);

    const cooldown = gain("WolfLunarBlessing", "Cooldown Recovery II", "utility");
    expect(cooldown).toMatchObject({ gainClass: "high", primary: { reason: "buffUptime" } });
    // 35% of 5 s base duration, on top of 9.6 s from Rage.
    const duration = gain("WolfLunarBlessing", "Prolonged Duration II", "utility");
    expect(duration.primary?.reason).toBe("buffDuration");
    expect(duration.primary?.percent).toBeCloseTo(12, 0);
  });

  it("sees no uptime gain once the buff outlasts its cooldown", () => {
    expect(gain("WolfArcticHowl", "Cooldown Recovery II", "utility")).toMatchObject({
      gainClass: "none",
      primary: { reason: "buffUptime", percent: 0 },
    });
  });

  it("values lower costs only for skills that cost mana often", () => {
    expect(gain("LunarAssault", "Efficiency II", "utility").gainClass).toBe("high");
    expect(gain("WolfShred", "Efficiency II").gainClass).toBe("none");
    expect(gain("WolfLunarBlessing", "Efficiency II", "utility").gainClass).toBe("low");
  });

  it("lowers the class for areas the role hardly counts", () => {
    expect(gain("LunarAssault", "Efficiency II", "payoff")).toMatchObject({
      gainClass: "low",
      primary: { reason: "cost" },
    });
  });

  it("does not count bonuses behind an unproven trigger", () => {
    expect(gain("WolfLunarBlessing", "Ice Bite II", "utility")).toMatchObject({
      gainClass: "unquantified",
      primary: { reason: "unprovenTrigger" },
    });
  });

  it("ignores durations of the support's own buff", () => {
    const areas = gain("LunarAssault", "Ice Bite II").areas.map(({ area }) => area);
    expect(areas).not.toContain("duration");
  });

  it("keeps effects without a comparable number visible as unquantified", () => {
    expect(gain("LunarAssault", "Elemental Penetration").gainClass).toBe("unquantified");
    expect(gain("HeraldOfIce", "Thornskin I").gainClass).toBe("unquantified");
  });

  it.each([
    ["Spark", "Brutality II"],
    ["Spark", "Pure Brutality"],
    ["Fireball", "Cold Attunement"],
    ["LunarAssault", "Fire Attunement"],
  ])("sees no gain if the support cuts the damage of %s (%s)", (skillId, name) => {
    const result = gain(skillId, name);
    expect(result.gainClass).toBe("none");
    expect(result.primary).toMatchObject({ area: "damage", reason: "netLessDamage" });
  });

  it("keeps the gain if the cut damage type is not the skill's own", () => {
    expect(gain("WolfShred", "Brutality II").gainClass).toBe("high");
    expect(gain("LunarAssault", "Cold Attunement").gainClass).toBe("high");
    expect(gain("WolfShred", "Heavy Swing").primary?.reason).toBe("damage");
  });

  it("never contradicts a proven conflict on the same card", () => {
    // Every skill with locked speed plus a spread over all others.
    const sample = skills.filter(
      ({ stats }, index) =>
        index % 12 === 0 || stats.some((id) => /speed_cannot_be|cast_time_cannot_be/.test(id)),
    );
    const contradictions: string[] = [];
    for (const entry of sample) {
      const profile = buildTargetSkillProfile(entry, "main");
      const variants = exploreCompatibleSupports(entry, "payoff", supports, {
        lineage: "include",
        skillLevels,
      }).groups.flatMap((group) => group.variants);
      for (const { support, gain: result, rankingReasons } of variants) {
        const { area, percent = 0 } = result.primary ?? {};
        const codes = rankingReasons.map(({ code }) => code);
        const hasSpeedGain = area === "speed" && percent > 0;
        // Skills with several damage types can still win through the others.
        const hasDamageGain =
          area === "damage" &&
          (result.gainClass === "high" || result.gainClass === "medium") &&
          profile.primaryDamageTypes.size === 1;
        if (
          (codes.includes("targetBlocksSpeedModification") && hasSpeedGain) ||
          (codes.includes("supportBlocksTargetDamageType") && hasDamageGain)
        ) {
          contradictions.push(`${entry.id} × ${support.name}`);
        }
      }
    }
    expect(sample.length).toBeGreaterThan(40);
    expect(contradictions).toEqual([]);
  });

  it("counts Rage from melee hits as attack damage of unknown size", () => {
    expect(gain("WolfShred", "Rage I")).toMatchObject({
      gainClass: "unquantified",
      primary: { area: "damage", reason: "rage" },
    });
  });

  it("lowers the class when a drawback offsets the benefit", () => {
    const heavySwing = gain("LunarAssault", "Heavy Swing");
    expect(heavySwing.primary?.percent).toBeGreaterThan(20);
    expect(
      heavySwing.areas.some(({ area, percent }) => area === "speed" && percent! < 0),
    ).toBe(true);
    expect(heavySwing.gainClass).not.toBe("high");
  });
});
