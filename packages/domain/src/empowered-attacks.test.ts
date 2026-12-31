import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json" with { type: "json" };
import rawSupports from "../../../data/generated/supports.json" with { type: "json" };
import { REFERENCE_BOW_BUILD, REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { SkillDefinition, SupportDefinition } from "./data-types.js";
import {
  BOOSTING_SUPPORT_IDS,
  collectEmpoweredSlots,
  EMPOWERED_BY_SKILL,
  EMPOWERED_BY_SUPPORT,
} from "./empowered-attacks.js";

const catalog = {
  skills: rawSkills.skills as unknown as SkillDefinition[],
  supports: rawSupports.supports as unknown as SupportDefinition[],
};

/** "WolfShred+VampirismSupport" is a skill with a support. */
const planOf = (...skills: string[]): BuildPlan => ({
  ...REFERENCE_BOW_BUILD,
  skillSlots: skills.map((entry) => {
    const [skillId, ...supportIds] = entry.split("+") as [string, ...string[]];
    return {
      id: skillId,
      role: "payoff" as const,
      skillId,
      activeVariantId: "v",
      variants: [{ id: "v", name: "v", supportIds }],
    };
  }),
});
const empoweredIn = (plan: BuildPlan) => [...collectEmpoweredSlots(plan, catalog).empowered];

describe("collectEmpoweredSlots (#293)", () => {
  it("knows every skill and support that empowers", () => {
    const empowering = catalog.skills
      .filter(({ skillTypes }) => skillTypes.includes("EmpowersOtherSkill"))
      .map(({ id }) => id);
    expect(Object.keys(EMPOWERED_BY_SKILL).sort()).toEqual(empowering.sort());

    const boosting = catalog.supports
      .filter(
        ({ description = "", tags }) =>
          /\bBoost(?:ed)?\b|\bEmpowers that\b/.test(description) && !tags.includes("spell"),
      )
      .map(({ id }) => id);
    expect([...BOOSTING_SUPPORT_IDS, ...Object.keys(EMPOWERED_BY_SUPPORT)].sort()).toEqual(
      boosting.sort(),
    );
  });

  it("leaves out Heralds and skills that are no attacks", () => {
    expect(empoweredIn(REFERENCE_WOLF_BUILD).sort()).toEqual([
      "slot-cross-slash",
      "slot-lunar-assault",
      "slot-pounce",
      "slot-shred",
    ]);
    expect(empoweredIn(REFERENCE_BOW_BUILD).sort()).toEqual([
      "slot-lightning-arrow",
      "slot-lightning-rod",
    ]);
  });

  it.each([
    ["melee only", ["InfernallCry", "WolfShred", "LightningArrow"], ["WolfShred"]],
    ["spells only", ["Unleash", "WolfShred"], []],
    ["no Sustained skills", ["IceTippedArrows", "LightningArrow", "LightningRod"], ["LightningArrow"]],
    ["the shots of the ammunition", ["PrimalBounty", "IceShards", "WolfShred"], ["IceShards"]],
    ["only what the weapon allows", ["TemperWeapon", "WolfShred", "Boneshatter"], ["Boneshatter"]],
    ["no totems", ["WolfArcticHowl", "ShockwaveTotem"], []],
    ["the attack that empowers later ones", ["ViperStrike"], ["ViperStrike"]],
    ["a boosted attack, but no other one", ["WolfShred+VampirismSupport", "LightningArrow"], ["WolfShred"]],
    ["nothing without such a skill", ["WolfShred", "LightningArrow"], []],
  ])("%s", (_name, skills, expected) => {
    expect(empoweredIn(planOf(...skills)).sort()).toEqual(expected);
  });
});
