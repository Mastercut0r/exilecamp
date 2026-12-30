import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  MechanicTag,
} from "./data-types.js";
import type { SkillFocus } from "./skill-categorization.js";
import { exploreCompatibleSupports } from "./support-explorer.js";

/**
 * Yardstick for the support ranking, independent of its scores.
 *
 * Sources:
 * - "PO": socket decisions and feedback from play, recorded in #160
 * - "Calculation": docs/SUPPORT_EVIDENCE.md, section "Mondsegen × +1 Stufe"
 *
 * `it.fails` marks a known deviation of today's ranking. Vitest reports an
 * error as soon as such a case is met, then change it to `it` (#231).
 */

const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const { supports } = rawSupports as unknown as GeneratedSupportsDataset;
const skillsById = new Map(skills.map((skill) => [skill.id, skill]));

function rank(
  skillId: string,
  role: SkillFocus,
  options: {
    readonly focusTags?: readonly string[];
    readonly missingMechanics?: readonly MechanicTag[];
  } = {},
) {
  const skill = skillsById.get(skillId);
  if (!skill) throw new Error(`Skill ${skillId} missing`);
  const focusTags = options.focusTags ?? REFERENCE_WOLF_BUILD.focusTags;
  const plan = {
    ...REFERENCE_WOLF_BUILD,
    focusTags,
    skillSlots: [
      ...REFERENCE_WOLF_BUILD.skillSlots.filter((slot) => slot.skillId !== skillId),
      { id: "slot-current", role, skillId, variants: [] },
    ],
  };
  const { groups } = exploreCompatibleSupports(skill, role, supports, {
    focusTags,
    buildContext: { plan, currentSlotId: "slot-current", skillsById },
    ...(options.missingMechanics ? { missingMechanics: options.missingMechanics } : {}),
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

  it.fails("Calculation: Cooldown Recovery beats Efficiency on Lunar Blessing", () => {
    const blessing = rank("WolfLunarBlessing", "utility");
    expect(blessing.of("Cooldown Recovery")).toBeLessThan(blessing.of("Efficiency"));
  });

  it.fails("Calculation: +1 level beats Efficiency on Lunar Blessing", () => {
    const blessing = rank("WolfLunarBlessing", "utility");
    expect(blessing.of("Mastery")).toBeLessThan(blessing.of("Efficiency"));
  });

  it.fails("Calculation: +1 level is worth more on Arctic Howl (+15%) than on Lunar Assault (+5%)", () => {
    const score = (skillId: string) => {
      const { groups } = rank(skillId, "payoff");
      return groups.find((group) => group.gemFamily === "Mastery")!.recommendationScore;
    };
    expect(score("WolfArcticHowl")).toBeGreaterThan(score("LunarAssault"));
  });

  it.fails("Rule: an unproven trigger never takes first place among supports for the main skill", () => {
    // Supports that only affect the Moonbeams (#230) are still scored against
    // the main skill, so they must not hide this deviation.
    const first = rank("WolfLunarBlessing", "utility").groups.find((group) =>
      group.variants.some((variant) => variant.supportTargets.supportsMainSkill),
    );
    expect(first).toBeDefined();
    expect(first?.rankingReasons.map((reason) => reason.code)).not.toContain(
      "unprovenSelfTriggerMechanic",
    );
  });
});
