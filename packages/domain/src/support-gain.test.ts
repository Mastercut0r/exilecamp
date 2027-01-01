import { describe, expect, it } from "vitest";
import rawSkillLevels from "../../../data/generated/skill-levels.json";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type {
  GeneratedSkillLevelsDataset,
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
} from "./data-types.js";
import type { SkillFocus } from "./skill-categorization.js";
import { buildSkillLevelIndex } from "./skill-levels.js";
import { exploreCompatibleMetaSocketSkills } from "./meta-skill-sockets.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { buildTargetSkillProfile, toStandaloneSkill } from "./support-ranking.js";
import {
  amplifiesOwnDamage,
  computeDamageFactor,
  estimateGemLevelGain,
  grantsSkillIndependentBonus,
} from "./support-gain.js";
import { collectBuildGainBuffs, readOwnBuffGainSources } from "./damage-gain-sources.js";
import { evaluateSupportVariant } from "./variant-comparison.js";
import { summarizeVariantEvaluationMechanics } from "./variant-mechanics-summary.js";
import { normalizeVariantToRadarProfile } from "./variant-radar.js";

const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const supportsByName = new Map(supports.map((entry) => [entry.name, entry]));
const skillLevels = buildSkillLevelIndex(
  rawSkillLevels as unknown as GeneratedSkillLevelsDataset,
);

function skill(id: string) {
  const found = skills.find((entry) => entry.id === id);
  if (!found) throw new Error(`Skill ${id} missing`);
  return found;
}

function supportByName(name: string) {
  const found = supportsByName.get(name);
  if (!found) throw new Error(`Support ${name} missing`);
  return found;
}

function gain(
  skillId: string,
  supportName: string,
  role: SkillFocus = "payoff",
  withLevels = true,
) {
  const variant = exploreCompatibleSupports(
    skill(skillId),
    role,
    [supportByName(supportName)],
    {
      lineage: "include",
      ...(withLevels ? { skillLevels } : {}),
    },
  )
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

  it("counts more duration only until a damage buff runs all the time (#299)", () => {
    // Both run all the time: 8 of 8 seconds, and 8 seconds with a cooldown of 0.5.
    for (const skillId of ["WolfArcticHowl", "FreezingMark"]) {
      expect(gain(skillId, "Prolonged Duration II", "utility"), skillId).toEqual({
        gainClass: "none",
        primary: { area: "duration", reason: "buffUptime", percent: 0 },
        areas: [{ area: "duration", reason: "buffUptime", percent: 0 }],
      });
    }
  });

  it("does not limit durations that mean something else than a damage buff (#299)", () => {
    // Bloodstalker: 8 s of Stealth, 9 s cooldown. Cooldowns do not recover in Stealth
    // (keyword "Stealth"), so it can never run all the time.
    for (const skillId of [
      "AscendancyBloodstalker", "FrostWall", "AscendancyElementalStorm",
    ]) {
      expect(gain(skillId, "Prolonged Duration II", "utility").areas, skillId).toContainEqual({
        area: "duration", reason: "buffDuration", percent: 35,
      });
    }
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
    expect(gain("ManaRemnants", "Remnant Potency").gainClass).toBe("unquantified");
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

  it("counts a damage type with its share after the skill's own conversion", () => {
    const shares = (id: string, kind: "main" | "secondary" = "main") =>
      Object.fromEntries(buildTargetSkillProfile(skill(id), kind).damageShares);
    expect(shares("ClusterGrenade")).toEqual({ physical: 0.8, fire: 0.2 });
    expect(shares("LunarAssault")).toEqual({ physical: 0.2, cold: 0.8 });
    expect(shares("WolfShred")).toEqual({ physical: 1 });
    // Ammunition uses the values of its shot.
    expect(shares("ExplosiveShot")).toEqual({ physical: 0.7, fire: 0.3 });
    // Converts everything to chaos and gains as much again as fire.
    expect(shares("TearThroughReality")).toEqual({ chaos: 0.5, fire: 0.5 });
    // Each form converts differently, but the data only has the first one.
    expect(shares("GeminiSurge")).toEqual({ cold: 0.5, fire: 0.5 });
  });

  it.each([
    // 80% physical, 20% fire at half, plus 30% gained as physical.
    ["ClusterGrenade", "Brutality II", 20],
    // 80% physical with 30% more, no fire damage left.
    ["ClusterGrenade", "Pure Brutality", 4],
    ["ClusterGrenade", "Elemental Focus", 5],
    // Only the remaining 20% are still physical.
    ["LunarAssault", "Heavy Swing", 7],
    ["LunarAssault", "Brutality II", -10],
    ["LunarAssault", "Elemental Focus", 20],
    ["Spark", "Brutality II", -20],
    ["WolfShred", "Heavy Swing", 35],
    ["WolfCrossSlash", "Elemental Armament II", 0],
  ])("applies typed bonuses and drawbacks of %s × %s", (skillId, name, percent) => {
    const damage = gain(skillId, name).areas.find(({ area }) => area === "damage");
    expect(damage?.percent).toBeCloseTo(percent, 5);
  });

  it("weighs penetration by the damage it works on", () => {
    const share = (id: string) =>
      gain(id, "Elemental Penetration").areas.find(
        ({ reason }) => reason === "penetration",
      )?.share;
    expect(share("ClusterGrenade")).toBeCloseTo(0.2, 5);
    expect(share("LunarAssault")).toBeCloseTo(0.8, 5);
  });

  it("names a cut of a small part a trade-off instead of a conflict", () => {
    const reasons = (skillId: string, name: string, focusTags: readonly string[] = []) =>
      exploreCompatibleSupports(skill(skillId), "payoff", supports, {
        lineage: "include",
        skillLevels,
        focusTags,
      })
        .groups.flatMap((group) => group.variants)
        .find((entry) => entry.support.name === name)!
        .rankingReasons.map(({ kind, code }) => `${kind}:${code}`);
    expect(reasons("ClusterGrenade", "Brutality II")).toContain(
      "localTradeoff:supportCutsPartOfTargetDamage",
    );
    expect(reasons("WolfShred", "Brutality II", ["Cold"])).toContain(
      "localTradeoff:supportCutsFocusDamageType",
    );
    expect(reasons("Spark", "Brutality II")).toContain(
      "provenConflict:supportBlocksTargetDamageType",
    );
  });

  it("never contradicts a proven conflict on the same card", () => {
    // Every skill with locked speed, a spread of conversion skills, plus a spread over all others.
    const hasConversion = (entry: (typeof skills)[number]) =>
      [...entry.constantStats, ...(entry.secondarySkills ?? []).flatMap((s) => s.constantStats)]
        .some(({ id }) => id.includes("_to_convert_to_"));
    const conversionIds = new Set(
      skills.filter(hasConversion).filter((_, i) => i % 6 === 0).map(({ id }) => id),
    );
    const sample = skills.filter(
      (entry, index) =>
        index % 25 === 0 ||
        entry.stats.some((id) => /speed_cannot_be|cast_time_cannot_be/.test(id)) ||
        conversionIds.has(entry.id),
    );
    const contradictions: string[] = [];
    for (const entry of sample) {
      const variants = exploreCompatibleSupports(entry, "payoff", supports, {
        lineage: "include",
        skillLevels,
        focusTags: ["Fire", "Cold"],
      }).groups.flatMap((group) => group.variants);
      for (const { support, gain: result, rankingReasons } of variants) {
        const { area, percent } = result.primary ?? {};
        const codes = rankingReasons.map(({ code }) => code);
        const claimsUnusableSpeed =
          codes.includes("targetBlocksSpeedModification") &&
          area === "speed" &&
          percent !== 0;
        const claimsBlockedDamage =
          codes.includes("supportBlocksTargetDamageType") && result.gainClass !== "none";
        const claimsMissingBenefit =
          codes.includes("directPrimaryDamageMatch") && area === "damage" && percent === 0;
        if (claimsUnusableSpeed || claimsBlockedDamage || claimsMissingBenefit) {
          contradictions.push(`${entry.id} × ${support.name}`);
        }
      }
    }
    expect(sample.length).toBeGreaterThan(35);
    expect(contradictions).toEqual([]);
  }, 20_000);

  it("counts Rage from melee hits as attack damage of unknown size", () => {
    expect(gain("WolfShred", "Rage I")).toMatchObject({
      gainClass: "unquantified",
      primary: { area: "damage", reason: "rage" },
    });
  });

  it("lowers the class when a drawback offsets the benefit", () => {
    const heavySwing = gain("WolfShred", "Heavy Swing");
    expect(heavySwing.primary?.percent).toBeGreaterThan(20);
    expect(
      heavySwing.areas.some(({ area, percent }) => area === "speed" && percent! < 0),
    ).toBe(true);
    expect(heavySwing.gainClass).toBe("medium");
    // With little physical damage left, the lost speed weighs more.
    expect(gain("LunarAssault", "Heavy Swing").gainClass).toBe("none");
  });
});

describe("bonuses that do not depend on the skill (#276)", () => {
  const isIndependent = (name: string) =>
    grantsSkillIndependentBonus(supports.find((support) => support.name === name)!);

  it("tells them from supports that ask for a property of the skill", () => {
    for (const name of ["Mysticism I", "Cool Headed", "Clarity I", "Healing Runes"]) {
      expect(isIndependent(name), name).toBe(true);
    }
    for (const name of [
      "Remnant Potency", "Refraction I", "Cooldown Recovery I", "Last Gasp", "Atziri's Communion",
    ]) {
      expect(isIndependent(name), name).toBe(false);
    }
  });

  it("only covers supports whose description names no other kind of skill", () => {
    const found = supports.filter(grantsSkillIndependentBonus);
    expect(found.length).toBeGreaterThan(15);
    for (const { name, description } of found) {
      expect(description, name).toMatch(/^Supports Persistent Buff Skills, /);
    }
  });

  it("marks them on the card, whatever number they carry", () => {
    expect(gain("GhostDance", "Mysticism I").gainClass).toBe("independent");
    expect(gain("ManaRemnants", "Upwelling I").gainClass).toBe("independent");
  });

  it("counts cooldown recovery for skills that repeat in an interval", () => {
    expect(gain("GhostDance", "Cooldown Recovery I", "utility").primary).toEqual({
      area: "speed",
      reason: "repeatInterval",
      percent: 30,
    });
    // There are no uses to double, only a slower interval.
    expect(gain("GhostDance", "Second Wind I", "utility").gainClass).toBe("none");
  });
});

describe("remnants (#303)", () => {
  it.each([
    ["Remnant Potency", { reason: "strongerRemnants", remnantIncrease: 25 }],
    ["Abundant Remnants II", { reason: "additionalRemnants", remnantIncrease: 35 }],
    ["Harmonic Remnants I", { reason: "remnantPickupRange" }],
    ["Magnetic Remnants", { reason: "remnantPickupRange" }],
    ["Khatal's Rejuvenation", { reason: "remnantBuff" }],
  ])("names what %s does", (name, expected) => {
    const result = gain("ManaRemnants", name, "utility");
    expect(result.gainClass).toBe("unquantified");
    expect(result.areas).toEqual([{ area: "remnants", ...expected }]);
  });

  it("sees no gain for the player if the remnants affect allies instead", () => {
    expect(gain("ManaRemnants", "Selfless Remnants")).toMatchObject({
      gainClass: "none",
      primary: { reason: "remnantsForAllies" },
    });
  });

  it("sees no gain in pickup range where it is already infinite", () => {
    expect(gain("FrostBomb", "Harmonic Remnants I").gainClass).toBe("none");
    expect(gain("LightningWarp", "Harmonic Remnants I").gainClass).toBe("unquantified");
  });
});

describe("extra hits (#275)", () => {
  const area = (skillId: string, supportName: string, role: SkillFocus, name: string) =>
    gain(skillId, supportName, role).areas.find((entry) => entry.area === name);

  it("counts cascades as further targets, never as more damage to one", () => {
    // Area 0.8 × (1 + 2 cascades × 0.5 × 0.8), damage -30% on every target.
    expect(gain("FlameWall", "Spell Cascade", "clear").primary).toEqual({
      area: "area", reason: "additionalHits", percent: 44,
    });
    expect(area("FlameWall", "Spell Cascade", "clear", "damage")).toMatchObject({
      reason: "netLessDamage", percent: -30,
    });
    expect(gain("FlameWall", "Spell Cascade", "payoff").gainClass).toBe("none");
  });

  it("lets extra projectiles hit the same target only where the keywords allow it", () => {
    // Crossbow: 0.75 × (1 + 2 × 0.5). Bow: every enemy is hit once.
    expect(area("ClusterGrenade", "Multishot II", "payoff", "damage")).toMatchObject({
      reason: "additionalHits", percent: 50,
    });
    expect(area("IceShot", "Multishot II", "payoff", "damage")).toMatchObject({
      reason: "netLessDamage", percent: -25,
    });
    // Fired in a circle, not at one target.
    expect(area("ExplosiveShot", "Burst Nova", "payoff", "damage")).toMatchObject({
      reason: "netLessDamage", percent: -50,
    });
  });

  it("measures extra projectiles against those the skill already fires", () => {
    expect(area("IceShot", "Multishot II", "clear", "area")?.percent).toBe(100);
    expect(area("EyeOfWinter", "Multishot II", "clear", "area")?.percent).toBe(5);
  });

  it("applies drawbacks of forked, chained and branching hits only to those", () => {
    expect(area("IceShot", "Fork", "clear", "damage")).toBeUndefined();
    expect(area("IceShot", "Chain I", "clear", "damage")).toBeUndefined();
    // 2 branches × 0.5 × 65% area × 70% damage
    expect(gain("Entangle", "Branching Fissures II", "clear").areas).toEqual([
      { area: "area", reason: "additionalHits", percent: 45.5 },
    ]);
  });

  it("weighs a second explosion against the slower cooldown", () => {
    const areas = gain("ExplosiveGrenade", "Payload").areas;
    expect(areas).toContainEqual({ area: "damage", reason: "additionalHits", percent: 50 });
    expect(areas).toContainEqual({ area: "speed", reason: "cooldown", percent: -70 });
  });

  it("names extra uses, limits and faster detonation without a number", () => {
    expect(gain("AnimusExchange", "Second Wind II").primary?.reason).toBe("additionalUses");
    expect(gain("FrostBomb", "Overabundance II", "setup").primary?.reason).toBe("higherLimit");
    expect(gain("FrostBomb", "Short Fuse I", "setup").primary?.reason).toBe("fasterDetonation");
    expect(gain("IceShot", "Spectral Volley", "clear").primary).toEqual({
      area: "area", reason: "additionalHits",
    });
  });

  it("keeps the hit itself unchanged in the variant comparison", () => {
    const compare = (id: string) => evaluateSupportVariant(
      { id: "v", name: "v", supportIds: [id] }, supports, { skill: skill("IceShot") },
    );
    expect(compare("ForkSupport").damage.hitPercentDelta).toBe(0);
    expect(compare("ForkSupport").aoeClear.hasFork).toBe(true);
    const cascade = evaluateSupportVariant(
      { id: "v", name: "v", supportIds: ["SpellCascadeSupport"] }, supports, { skill: skill("FlameWall") },
    );
    expect(cascade.damage.hitPercentDelta).toBe(-30);
    expect(cascade.aoeClear).toMatchObject({ areaPercentDelta: -20, score: 4 });
  });
});

describe("damage types in the variant comparison", () => {
  const compare = (skillId: string, ...names: string[]) =>
    evaluateSupportVariant(
      {
        id: "v",
        name: "v",
        supportIds: names.map((name) => supports.find((s) => s.name === name)!.id),
      },
      supports,
      { skill: skill(skillId), skillLevels },
    ).damage;

  it("counts bonuses and cuts with the share they work on", () => {
    const swing = compare("LunarAssault", "Heavy Swing");
    expect(swing.hitMultiplier).toBe(1.07);
    expect(swing.breakdown[0]).toMatchObject({
      percentDelta: 35,
      damageShare: 0.2,
      multiplier: 1.07,
    });

    expect(compare("Spark", "Brutality II").hitMultiplier).toBe(0.8);
    expect(compare("ClusterGrenade", "Brutality II").hitMultiplier).toBe(1.2);
    expect(compare("Spark", "Pure Brutality").hitMultiplier).toBe(0);
  });

  it("names no share for bonuses that work on all damage", () => {
    const { breakdown } = compare("FuriousSlam", "Heavy Swing", "Concentrated Area");
    expect(breakdown.map((entry) => entry.damageShare)).toEqual([undefined, undefined, undefined]);
  });

  it("keeps a cut the skill does not notice out of the calculation", () => {
    const { hitMultiplier, breakdown } = compare("Comet", "Cold Attunement");
    expect(hitMultiplier).toBe(1.25);
    expect(breakdown.map((entry) => entry.glossaryKey)).toEqual(["addedDamage"]);
  });

  it("combines supports on the damage left for each type", () => {
    // 0.2 physical * 1.35 + 0.8 cold * 1.25, in any order of the sockets.
    for (const names of [["Heavy Swing", "Elemental Focus"], ["Elemental Focus", "Heavy Swing"]]) {
      const damage = compare("LunarAssault", ...names);
      expect(damage.hitMultiplier).toBe(1.27);
      expect(damage.moreDamageMultiplier).toBe(1.27);
    }
    // The extra fire damage is the only elemental damage of the skill.
    const extra = compare("FuriousSlam", "Fire Attunement", "Elemental Focus");
    expect(extra.hitMultiplier).toBe(1.3125);
    expect(extra.moreDamageMultiplier).toBe(1.05);
    expect(extra.breakdown.find((e) => e.supportName === "Elemental Focus")?.damageShare).toBe(0.2);
  });

  it("leaves a bonus for a secondary skill a note", () => {
    // Only Shred's Ice Fragments deal cold damage.
    const damage = compare("WolfShred", "Elemental Focus");
    expect(damage.hitMultiplier).toBe(1);
    expect(damage.breakdown).toEqual([]);
    expect(damage.qualitativeNotes).toHaveLength(1);
  });

  it("ignores drawbacks that only repeats have", () => {
    for (const name of ["Unleash", "Zarokh's Revolt"]) {
      const damage = compare("Spark", name);
      expect(damage.hitMultiplier).toBe(1);
      expect(damage.breakdown).toEqual([]);
    }
    const { costsAndTradeoffs } = evaluateSupportVariant(
      { id: "v", name: "v", supportIds: ["UnleashSupport"] },
      supports,
      { skill: skill("Spark") },
    );
    expect(costsAndTradeoffs.drawbacks.map(({ label }) => label)).toContain(
      "-50% less Damage on Repeats",
    );
  });

  it("counts a higher maximum damage by its average", () => {
    const { hitMultiplier, breakdown } = compare("FuriousSlam", "Heft");
    expect(hitMultiplier).toBe(1.15);
    expect(breakdown).toMatchObject([
      { percentDelta: 15, label: "+30% more Maximum Physical Damage" },
    ]);
    // Only the 20% physical damage left after the conversion.
    expect(compare("LunarAssault", "Heft").hitMultiplier).toBe(1.03);
  });

  it("agrees with the support cards on real skills", () => {
    const names = [
      "Heavy Swing", "Elemental Focus", "Elemental Armament II", "Brutality I", "Brutality II",
      "Pure Brutality", "Cold Attunement", "Fire Attunement", "Lightning Attunement", "Extraction",
      "Uul-Netol's Embrace", "Heft", "Unleash", "Zarokh's Revolt",
    ];
    const byName = new Map(names.map((name) => [name, supports.find((s) => s.name === name)!]));
    const differences: string[] = [];
    let compared = 0;
    for (const entry of skills) {
      const isConverted = buildTargetSkillProfile(entry, "main").hasKnownConversion;
      if (!isConverted && !["Spark", "Comet", "FuriousSlam", "EssenceDrain"].includes(entry.id)) {
        continue;
      }
      const cards = exploreCompatibleSupports(entry, "payoff", [...byName.values()], {
        lineage: "include",
        skillLevels,
      }).groups.flatMap((group) => group.variants);
      for (const card of cards) {
        // The card then shows the gain of a secondary skill.
        if (entry.secondarySkills?.length) continue;
        const percent = card.gain.areas.find(({ area }) => area === "damage")?.percent ?? 0;
        const { hitPercentDelta } = compare(entry.id, card.support.name);
        compared += 1;
        if (Math.abs(percent - hitPercentDelta) > 0.1) {
          differences.push(`${entry.id} x ${card.support.name}: ${percent} / ${hitPercentDelta}`);
        }
      }
    }
    expect(compared).toBeGreaterThan(100);
    expect(differences).toEqual([]);
  });
});

describe("extra damage from the skill's own buff (#285)", () => {
  const sources = (id: string) => {
    const gem = skill(id);
    const target = buildTargetSkillProfile(
      toStandaloneSkill(gem, gem.secondarySkills![0]!),
      "secondary",
    );
    return readOwnBuffGainSources(gem, target, skillLevels);
  };

  it("reads the buff at the reference level", () => {
    expect(sources("WolfLunarBlessing")).toEqual([
      {
        percent: 59,
        gainedType: "cold",
        types: new Set(),
        origin: "ownBuff",
        skillName: { en: "Lunar Blessing", de: "Mondsegen" },
      },
    ]);
    expect(sources("BlessingOfLunaris")).toMatchObject([{ percent: 53, gainedType: "cold" }]);
    // The same on every level, so it is not part of the level data.
    expect(sources("WalkingCalamity")).toMatchObject([{ percent: 30, gainedType: "fire" }]);
  });

  it("finds none where the bonus is no buff on the secondary skill", () => {
    // Only empowered attacks gain the damage, not the exploding corpses.
    expect(sources("InfernallCry")).toEqual([]);
    expect(sources("WolfShred")).toEqual([]);
    const blessing = skill("WolfLunarBlessing");
    expect(
      readOwnBuffGainSources(blessing, buildTargetSkillProfile(blessing, "main"), skillLevels),
    ).toEqual([]);
  });

  it("adds extra damage up, but multiplies more damage", () => {
    // (1 + 0.59 + 0.25) / 1.59
    expect(gain("WolfLunarBlessing", "Cold Attunement")).toMatchObject({
      gainClass: "medium",
      primary: { area: "damage", percent: 15.723 },
    });
    expect(gain("WolfLunarBlessing", "Elemental Focus")).toMatchObject({
      gainClass: "high",
      primary: { area: "damage", percent: 25 },
    });
  });

  it("applies typed bonuses to the damage the sources already add", () => {
    const factor = (type: "physical" | "cold") =>
      computeDamageFactor(
        [{ percent: 50, types: new Set([type]) }],
        { damageShares: new Map([["physical", 1]]), hasKnownConversion: true, isPrimaryAttack: true },
        [
          {
            percent: 25,
            gainedType: "cold",
            types: new Set(),
            origin: "ownBuff",
            skillName: { en: "Buff" },
          },
        ],
      );
    expect(factor("physical").factor).toBeCloseTo(1.75 / 1.25, 10);
    expect(factor("cold").factor).toBeCloseTo(1.375 / 1.25, 10);
    expect(factor("cold").shares[0]).toBeCloseTo(0.2, 10);
  });
});

describe("extra damage from buffs of other skills in the build (#286)", () => {
  const skillsById = new Map(skills.map((entry) => [entry.id, entry]));
  const context = (skillId: string, others: readonly string[]) => ({
    plan: {
      ...REFERENCE_WOLF_BUILD,
      skillSlots: [skillId, ...others].map((id, index) => ({
        id: `slot-${index}`,
        role: "payoff" as const,
        skillId: id,
        variants: [],
      })),
    },
    currentSlotId: "slot-0",
    skillsById,
  });
  const explore = (
    skillId: string,
    others: readonly string[],
    subset: readonly (typeof supports)[number][] = supports,
  ) =>
    exploreCompatibleSupports(skill(skillId), "payoff", subset, {
      lineage: "include",
      skillLevels,
      buildContext: context(skillId, others),
    });
  const gainIn = (skillId: string, supportName: string, others: readonly string[]) =>
    explore(skillId, others, [supportByName(supportName)])
      .groups.flatMap((group) => group.variants)
      .find((entry) => entry.support.name === supportName)!.gain;
  const compare = (skillId: string, supportNames: readonly string[], others: readonly string[]) =>
    evaluateSupportVariant(
      {
        id: "v",
        name: "v",
        supportIds: supportNames.map(
          (name) => supports.find((support) => support.name === name)!.id,
        ),
      },
      supports,
      { skill: skill(skillId), skillLevels, buildContext: context(skillId, others) },
    ).damage;

  it("averages a buff over its cooldown and skips unproven conditions", () => {
    const buffs = collectBuildGainBuffs(
      { ...context("LunarAssault", skills.map(({ id }) => id)), currentSlotId: "slot-0" },
      skillLevels,
    );
    expect(buffs.map((buff) => [buff.skill.id, buff.reach, buff.gainedType])).toEqual([
      ["BlessingOfLunaris", "spell", "cold"],
      ["WolfLunarBlessing", "all", "cold"],
    ]);
    // 10 of 20 seconds, and 5 + 48 × 0.2 of 22 seconds.
    expect(buffs[0]!.percent).toBeCloseTo(53 / 2, 10);
    expect(buffs[1]!.percent).toBeCloseTo((59 * 14.6) / 22, 10);
  });

  it("makes Elemental Focus gain more than Cold Attunement on Lunar Assault with Lunar Blessing", () => {
    const others = ["WolfLunarBlessing"];
    const buff = (0.59 * 14.6) / 22;
    expect(gainIn("LunarAssault", "Cold Attunement", [])).toMatchObject({
      gainClass: "high",
      primary: { percent: 25 },
    });
    // 80% of its damage is Cold.
    expect(gainIn("LunarAssault", "Elemental Focus", [])).toMatchObject({
      primary: { percent: 20 },
    });

    const attunement = gainIn("LunarAssault", "Cold Attunement", others);
    expect(attunement.gainClass).toBe("medium");
    expect(attunement.primary!.percent).toBeCloseTo(25 / (1 + buff), 2);
    expect(attunement.primary!.reducedBy).toMatchObject([
      { origin: "buildBuff", gainedType: "cold", skillName: { de: "Mondsegen" } },
    ]);
    const focus = gainIn("LunarAssault", "Elemental Focus", others);
    expect(focus.gainClass).toBe("high");
    expect(focus.primary!.percent).toBeCloseTo((25 * (0.8 + buff)) / (1 + buff), 2);
    expect(focus.primary).not.toHaveProperty("reducedBy");

    const focusAndAttunement = ["Cold Attunement", "Elemental Focus"].map(supportByName);
    const score = (family: string, slots: readonly string[]) =>
      explore("LunarAssault", slots, focusAndAttunement).groups.find(
        (group) => group.gemFamily === family,
      )!.recommendationScore;
    // Elemental Focus still ranks lower, because it prevents the skill's own Freeze.
    expect(score("Cold Attunement", others)).toBeLessThan(score("Cold Attunement", []));
    expect(score("Elemental Focus", others)).toBeGreaterThan(score("Elemental Focus", []));
  });

  it("names the skill's own buff as the reason, too", () => {
    expect(gainIn("WolfLunarBlessing", "Cold Attunement", []).primary).toMatchObject({
      percent: 15.723,
      reducedBy: [{ origin: "ownBuff", skillName: { en: "Lunar Blessing" } }],
    });
  });

  it("does not count a second slot with the same skill", () => {
    expect(gainIn("WolfLunarBlessing", "Cold Attunement", ["WolfLunarBlessing"])).toEqual(
      gainIn("WolfLunarBlessing", "Cold Attunement", []),
    );
  });

  it("only counts a spell buff for spells", () => {
    expect(gainIn("LunarAssault", "Cold Attunement", ["BlessingOfLunaris"])).toEqual(
      gainIn("LunarAssault", "Cold Attunement", []),
    );
    expect(gainIn("Comet", "Cold Attunement", ["BlessingOfLunaris"]).primary!.percent).toBeCloseTo(
      25 / 1.265,
      2,
    );
  });

  it("changes nothing without a proven buff in the build", () => {
    for (const id of ["FreezingMark", "WalkingCalamity", "ManaTempest", "WolfShred"]) {
      for (const name of ["Cold Attunement", "Elemental Focus"]) {
        expect(gainIn("LunarAssault", name, [id])).toEqual(gainIn("LunarAssault", name, []));
        expect(compare("LunarAssault", [name], [id])).toEqual(compare("LunarAssault", [name], []));
      }
    }
  });

  it.each([
    ["LunarAssault", ["WolfLunarBlessing"]],
    ["WolfLunarBlessing", []],
    ["Comet", ["BlessingOfLunaris", "WolfLunarBlessing"]],
  ] as const)("agrees with the variant comparison for %s with %j", (skillId, others) => {
    for (const name of ["Cold Attunement", "Elemental Focus"]) {
      const listed = gainIn(skillId, name, others).primary!;
      const compared = compare(skillId, [name], others);
      expect(compared.hitPercentDelta).toBeCloseTo(listed.percent!, 1);
      expect(compared.reducedBy).toEqual(listed.reducedBy);
    }
  });

  it("lets bonuses to Cold work on the extra damage of a physical skill", () => {
    // Shred itself deals none, only its Ice Fragments do.
    const buff = (0.59 * 14.6) / 22;
    expect(compare("WolfShred", ["Elemental Focus"], []).hitPercentDelta).toBe(0);
    const { hitPercentDelta, breakdown } = compare(
      "WolfShred",
      ["Elemental Focus"],
      ["WolfLunarBlessing"],
    );
    expect(hitPercentDelta).toBeCloseTo((25 * buff) / (1 + buff), 1);
    expect(breakdown).toHaveLength(1);
  });
});

describe("bonuses for distance in the variant comparison (#394)", () => {
  const byName = (name: string) => supports.find((support) => support.name === name)!;
  const compare = (skillId: string, ...names: string[]) =>
    evaluateSupportVariant(
      { id: "v", name: "v", supportIds: names.map((name) => byName(name).id) },
      supports,
      { skill: skill(skillId), skillLevels },
    );

  const skillsById = new Map(skills.map((entry) => [entry.id, entry]));
  const compareSocketed = (
    skillId: string,
    socketedSkillIds: readonly string[],
    name: string,
    catalogSlice: readonly (typeof supports)[number][] = [byName(name)],
  ) =>
    evaluateSupportVariant(
      { id: "v", name: "v", supportIds: [byName(name).id], socketedSkillIds },
      catalogSlice,
      {
        skill: skill(skillId),
        skillLevels,
        buildContext: { plan: { skillSlots: [] }, currentSlotId: "slot", skillsById },
      },
    ).damage;

  it("does not count them where the skill does not hit, and says why", () => {
    for (const [skillId, name, code] of [
      ["WolfShred", "Longshot I", "farRangeOnMeleeTarget"],
      ["WolfShred", "Longshot II", "farRangeOnMeleeTarget"],
      ["LightningArrow", "Close Combat I", "closeRangeOnRangedTarget"],
      ["LightningArrow", "Close Combat II", "closeRangeOnRangedTarget"],
    ] as const) {
      const { damage } = compare(skillId, name);
      expect(damage, `${skillId} ${name}`).toMatchObject({
        combinedMultiplier: 1,
        hitMultiplier: 1,
        moreDamageMultiplier: 1,
        hasConditionalModifiers: false,
        breakdown: [],
        qualitativeNotes: [],
        missedBonuses: [
          { supportName: name, reason: { code, target: { skillId, targetKind: "main" } } },
        ],
      });
    }
  });

  it("keeps them where the skill hits", () => {
    for (const [skillId, name, factor] of [
      ["WolfShred", "Close Combat II", 1.3],
      ["LightningArrow", "Longshot II", 1.35],
      ["Earthshatter", "Longshot II", 1.35],
      ["Earthshatter", "Close Combat II", 1.3],
    ] as const) {
      const { damage } = compare(skillId, name);
      expect(damage.hitMultiplier, `${skillId} ${name}`).toBe(factor);
      expect(damage.missedBonuses).toEqual([]);
    }
  });

  it("leaves them out of summary and radar, next to other supports too", () => {
    const evaluation = compare("WolfShred", "Longshot II", "Close Combat II");
    expect(evaluation.damage.hitMultiplier).toBe(1.3);
    const bucket = summarizeVariantEvaluationMechanics(evaluation).buckets.find(
      ({ id }) => id === "hitDamage",
    )!;
    expect(bucket.valueDisplay).toBe("×1.30");
    expect(bucket.contributors.map(({ supportName }) => supportName)).toEqual(["Close Combat II"]);
    expect(
      summarizeVariantEvaluationMechanics(compare("WolfShred", "Longshot II")).buckets.map(
        ({ id }) => id,
      ),
    ).not.toContain("hitDamage");
    expect(normalizeVariantToRadarProfile(compare("WolfShred", "Longshot II")).byKey.damage).toMatchObject({
      contributorSupportIds: [],
      raw: { combinedPercentDelta: 0, hasConditionalModifiers: false, qualitativeCount: 0 },
    });
  });

  it("agrees with the support card for every skill", () => {
    const distanceSupports = ["Longshot I", "Longshot II", "Close Combat I", "Close Combat II"].map(
      byName,
    );
    const setups = skills.flatMap((entry) => [
      { entry, socketed: [] },
      ...exploreCompatibleMetaSocketSkills(entry, skills)
        .skills.filter(({ skill: inner }) => inner.skillTypes.includes("Attack"))
        .filter((_, idx) => idx % 8 === 0)
        .map(({ skill: inner }) => ({ entry, socketed: [inner] })),
    ]);
    let missed = 0;
    let missedSocketed = 0;
    for (const { entry, socketed } of setups) {
      const variants = exploreCompatibleSupports(entry, "payoff", distanceSupports, {
        skillLevels,
        socketedActiveSkills: socketed,
      }).groups.flatMap((group) => group.variants);
      for (const { support, gain: cardGain, primaryRankingReason } of variants) {
        const { missedBonuses } = compareSocketed(entry.id, socketed.map(({ id }) => id), support.name);
        const label = `${entry.name} [${socketed.map(({ name }) => name).join()}]: ${support.name}`;
        expect(missedBonuses.length > 0, label).toBe(cardGain.gainClass === "none");
        if (missedBonuses.length === 0) continue;
        missed += 1;
        missedSocketed += socketed.length;
        expect(missedBonuses[0]!.reason, label).toMatchObject({
          code: primaryRankingReason!.code,
          target: primaryRankingReason!.target,
        });
      }
    }
    expect(missed).toBeGreaterThan(100);
    expect(missedSocketed).toBeGreaterThan(50);
  });

  it("looks at the skill in the sockets of a Meta skill", () => {
    const damage = (socketedSkillId: string) =>
      compareSocketed("AncestralWarriorTotem", [socketedSkillId], "Longshot II");
    expect(damage("Boneshatter").missedBonuses[0]!.reason.target).toMatchObject({
      skillId: "Boneshatter",
      targetKind: "socketed",
    });
    expect(damage("Boneshatter").combinedMultiplier).toBe(1);
    expect(damage("Earthshatter").missedBonuses).toEqual([]);
    expect(damage("Earthshatter").combinedMultiplier).toBe(1.35);
  });

  it("looks at the secondary skill if the support only works on that one", () => {
    // Fortifying Cry itself deals no damage, its Shockwave hits nearby.
    const { damage } = compare("FortifyingCry", "Longshot II");
    expect(damage.combinedMultiplier).toBe(1);
    expect(damage.missedBonuses[0]!.reason.target.targetKind).toBe("secondary");
    expect(compare("FortifyingCry", "Close Combat II").damage.hitMultiplier).toBe(1.3);
  });
});
