import { describe, expect, it } from "vitest";
import rawSkillLevels from "../../../data/generated/skill-levels.json";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type {
  GeneratedSkillLevelsDataset,
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  MechanicTag,
} from "./data-types.js";
import type { SkillFocus } from "./skill-categorization.js";
import { buildSkillLevelIndex } from "./skill-levels.js";
import { grantsSkillIndependentBonus } from "./support-gain.js";
import { exploreCompatibleSupports } from "./support-explorer.js";

/**
 * Yardstick for the support ranking, independent of its scores.
 *
 * Sources:
 * - "PO": socket decisions and feedback from play, recorded in #160
 * - "Calculation": docs/SUPPORT_EVIDENCE.md, sections "Mondsegen × +1 Stufe"
 *   and "Eigener Gain-Buff"
 */

const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const skillLevels = buildSkillLevelIndex(
  rawSkillLevels as unknown as GeneratedSkillLevelsDataset,
);
const skillsById = new Map(skills.map((skill) => [skill.id, skill]));

function rank(
  skillId: string,
  role: SkillFocus,
  options: {
    readonly focusTags?: readonly string[];
    readonly missingMechanics?: readonly MechanicTag[];
    readonly lineage?: "include";
    /** Skill of the reference build that is left out. */
    readonly without?: string;
  } = {},
) {
  const skill = skillsById.get(skillId);
  if (!skill) throw new Error(`Skill ${skillId} missing`);
  const focusTags = options.focusTags ?? REFERENCE_WOLF_BUILD.focusTags;
  const plan = {
    ...REFERENCE_WOLF_BUILD,
    focusTags,
    skillSlots: [
      ...REFERENCE_WOLF_BUILD.skillSlots.filter(
        (slot) => slot.skillId !== skillId && slot.skillId !== options.without,
      ),
      { id: "slot-current", role, skillId, variants: [] },
    ],
  };
  const { groups } = exploreCompatibleSupports(skill, role, supports, {
    focusTags,
    skillLevels,
    buildContext: { plan, currentSlotId: "slot-current", skillsById },
    ...(options.missingMechanics ? { missingMechanics: options.missingMechanics } : {}),
    ...(options.lineage ? { lineage: options.lineage } : {}),
  });
  return {
    groups,
    /** 1-based rank of the family. */
    of(gemFamily: string): number {
      const position = groups.findIndex((group) => group.gemFamily === gemFamily);
      if (position < 0) throw new Error(`${gemFamily} is not offered for ${skillId}`);
      return position + 1;
    },
  };
}

describe("support ranking reference cases (#229)", () => {
  it("PO: Shred consumes Lunar Assault's freeze, so Biting Frost beats Ice Bite", () => {
    const shred = rank("WolfShred", "payoff");
    expect(shred.of("Biting Frost")).toBeLessThan(shred.of("Ice Bite"));
  });

  it("PO: Rage is no top pick for the rarely used Cross Slash", () => {
    const crossSlash = rank("WolfCrossSlash", "payoff", {
      focusTags: ["Wolf", "Cold", "Freeze"],
    });
    expect(crossSlash.of("Rage")).toBeGreaterThan(2);
  });

  it.each([[["Cold"]], [["Cold", "Freeze"]]])(
    "PO: Herald of Ice favours direct explosion damage with goals %j",
    (focusTags) => {
      const herald = rank("HeraldOfIce", "payoff", { focusTags });
      for (const family of ["Cold Attunement", "Elemental Armament", "Elemental Focus"]) {
        expect(herald.of(family)).toBeLessThanOrEqual(8);
      }
    },
  );

  it("Calculation: Cooldown Recovery beats +1 level on Lunar Blessing in sustained fights", () => {
    const blessing = rank("WolfLunarBlessing", "utility");
    expect(blessing.of("Cooldown Recovery")).toBeLessThan(blessing.of("Mastery"));
  });

  it("PO: Overpowering Fury is no top pick for Lunar Blessing, which hardly stuns", () => {
    const blessing = rank("WolfLunarBlessing", "utility", { focusTags: ["Physical"] });
    expect(blessing.of("Overpowering Fury")).toBeGreaterThan(10);
  });

  it("PO: Frozen Spite is no top pick for Lunar Blessing, it does not strengthen Moonbeam (#328)", () => {
    for (const role of ["payoff", "clear", "utility"] as const) {
      expect(rank("WolfLunarBlessing", role).of("Frozen Spite")).toBeGreaterThan(10);
    }
    // Setup has fewer fitting supports.
    expect(rank("WolfLunarBlessing", "setup").of("Frozen Spite")).toBeGreaterThan(5);
  });

  it("Rule: explosions on death stay a good pick to clear groups (#328)", () => {
    const position = rank("WolfShred", "clear", { without: "HeraldOfIce" }).of("Frozen Spite");
    expect(position).toBeLessThanOrEqual(5);
    // It needs a frozen enemy to die first, so it is no top pick either.
    expect(position).toBeGreaterThan(1);
  });

  it("Rule: Herald of Ice covers Frozen Spite, so it ranks lower but stays in the list (#329)", () => {
    const find = (skillId: string, role: SkillFocus, without?: string) => {
      const result = rank(skillId, role, without ? { without } : {});
      const group = result.groups.find(({ gemFamily }) => gemFamily === "Frozen Spite")!;
      return { position: result.of("Frozen Spite"), score: group.recommendationScore };
    };
    for (const skillId of ["WolfLunarBlessing", "WolfShred"]) {
      for (const role of ["payoff", "clear", "setup", "utility"] as const) {
        const covered = find(skillId, role);
        const alone = find(skillId, role, "HeraldOfIce");
        expect(covered.score, `${skillId} ${role}`).toBeLessThan(alone.score);
        expect(covered.position, `${skillId} ${role}`).toBeGreaterThan(alone.position);
      }
    }
  });

  it("Calculation: Cooldown Recovery beats Efficiency on Lunar Blessing", () => {
    const blessing = rank("WolfLunarBlessing", "utility");
    expect(blessing.of("Cooldown Recovery")).toBeLessThan(blessing.of("Efficiency"));
  });

  it("Calculation: +1 level beats Efficiency on Lunar Blessing", () => {
    const blessing = rank("WolfLunarBlessing", "utility");
    expect(blessing.of("Mastery")).toBeLessThan(blessing.of("Efficiency"));
  });

  it("Calculation: +1 level is worth more on Arctic Howl (+15%) than on Lunar Assault (+5%)", () => {
    const score = (skillId: string) => {
      const { groups } = rank(skillId, "payoff");
      return groups.find((group) => group.gemFamily === "Mastery")!.recommendationScore;
    };
    expect(score("WolfArcticHowl")).toBeGreaterThan(score("LunarAssault"));
  });

  it("Rule: an unproven trigger never takes first place", () => {
    const [first] = rank("WolfLunarBlessing", "utility").groups;
    expect(first?.rankingReasons.map((reason) => reason.code)).not.toContain(
      "unprovenSelfTriggerMechanic",
    );
  });
});

describe("persistent buffs (#276)", () => {
  const roles = ["payoff", "clear", "setup", "utility"] as const;
  const general = new Set(
    supports.filter(grantsSkillIndependentBonus).map(({ gemFamily }) => gemFamily),
  );
  const cases = [
    ["ManaRemnants", "Remnant Potency"],
    ["ManaRemnants", "Harmonic Remnants"],
    ["GhostDance", "Cooldown Recovery"],
  ] as const;

  it.each(
    cases.flatMap(([skillId, family]) =>
      roles.flatMap((role) =>
        // Goals that match general supports must not lift them past the others.
        [[], ["Cold", "Freeze", "Spell"]].map((focusTags) => [skillId, family, role, focusTags] as const),
      ),
    ),
  )("%s: %s comes before general supports for %s with %j", (skillId, family, role, focusTags) => {
    const ranking = rank(skillId, role, { focusTags });
    const firstGeneral = ranking.groups.findIndex(({ gemFamily }) => general.has(gemFamily));
    expect(firstGeneral).toBeGreaterThan(0);
    expect(ranking.of(family)).toBeLessThanOrEqual(firstGeneral);
  });

  it("recommends the improvements, and general supports where nothing else fits", () => {
    const recommended = (skillId: string) =>
      exploreCompatibleSupports(skillsById.get(skillId)!, "utility", supports, { skillLevels })
        .groupsByCategory.recommended.map(({ gemFamily }) => gemFamily);
    // Only four families improve the buff, so a general one may fill the fifth place.
    expect(recommended("ManaRemnants").slice(0, 4)).toEqual([
      "Remnant Potency", "Abundant Remnants", "Harmonic Remnants", "Magnetism",
    ]);
    expect(recommended("GhostDance")[0]).toBe("Cooldown Recovery");
    expect(recommended("GhostDance")).toContain("Mysticism");
    expect(recommended("AlchemistsBoon")).toContain("Mysticism");
  });
});

describe("remnants (#303)", () => {
  it.each(
    ["ManaRemnants", "AscendancyLifeRemnants", "SiphonElements"].flatMap((skillId) =>
      (["payoff", "clear", "setup", "utility"] as const).map((role) => [skillId, role] as const),
    ),
  )("%s: orders remnant supports by effect for %s", (skillId, role) => {
    const { groups } = rank(skillId, role, { focusTags: [], lineage: "include" });
    const score = (family: string) =>
      groups.find(({ gemFamily }) => gemFamily === family)!.recommendationScore;
    // Scores, because equal ones would fall back to the alphabet.
    expect(score("Remnant Potency")).toBeGreaterThan(score("Abundant Remnants"));
    expect(score("Abundant Remnants")).toBeGreaterThan(score("Harmonic Remnants"));
    expect(score("Selfless Remnants")).toBeLessThan(0);
    // Its buff leaves the Remnants as they are (#309).
    expect(score("Abundant Remnants")).toBeGreaterThan(score("Khatal's Rejuvenation"));
    expect(score("Khatal's Rejuvenation")).toBeGreaterThan(0);
  });

  it("does not recommend remnants for allies", () => {
    const { recommended } = exploreCompatibleSupports(
      skillsById.get("ManaRemnants")!, "utility", supports, { skillLevels },
    ).groupsByCategory;
    expect(recommended.map(({ gemFamily }) => gemFamily)).not.toContain("Selfless Remnants");
  });
});

describe("own gain buff of Lunar Blessing (#285)", () => {
  const roles = ["payoff", "clear", "utility"] as const;

  it.each(roles)("Calculation: Elemental Focus beats Cold Attunement for %s", (role) => {
    const blessing = rank("WolfLunarBlessing", role, { focusTags: ["Cold"] });
    expect(blessing.of("Elemental Focus")).toBeLessThan(blessing.of("Cold Attunement"));
  });

  it.each(
    roles.flatMap((role) =>
      [["Freeze"], ["Cold", "Freeze"], ["Chill"], ["Cold", "Chill"]].map(
        (focusTags) => [role, focusTags] as const,
      ),
    ),
  )("Rule: Elemental Focus prevents the ailment goal for %s with %j", (role, focusTags) => {
    const blessing = rank("WolfLunarBlessing", role, { focusTags });
    expect(blessing.of("Cold Attunement")).toBeLessThan(blessing.of("Elemental Focus"));
  });

  it("Rule: at the same score, more damage comes before extra damage", () => {
    // Without its level values, the buff is unknown and both gain 25%.
    const { groups } = exploreCompatibleSupports(
      skillsById.get("WolfLunarBlessing")!,
      "payoff",
      supports,
      { focusTags: ["Cold"] },
    );
    const position = (family: string) => groups.findIndex((group) => group.gemFamily === family);
    const attunement = position("Cold Attunement");
    const focus = position("Elemental Focus");
    expect(groups[focus]!.recommendationScore).toBe(groups[attunement]!.recommendationScore);
    expect(focus).toBeLessThan(attunement);
  });
});
