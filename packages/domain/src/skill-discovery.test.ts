import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import type { GeneratedSkillsDataset } from "./data-types.js";
import {
  SKILL_ARCHETYPES,
  filterAndRankSkills,
  getKeySkillTags,
  getSkillArchetypeOptions,
  skillMatchesFocusTag,
} from "./skill-discovery.js";

const skillsDataset = rawSkillsData as unknown as GeneratedSkillsDataset;
const allSkills = skillsDataset.skills;

describe("Top-Down Skill Discovery (real PoE 2 skills.json)", () => {
  it("loads all generated skills and populates every top-down archetype", () => {
    expect(allSkills.length).toBeGreaterThan(500);

    const options = getSkillArchetypeOptions(allSkills);
    expect(options).toHaveLength(SKILL_ARCHETYPES.length);

    for (const option of options) {
      expect(option.skillCount).toBeGreaterThan(0);
      for (const sub of option.subforms) {
        expect(sub.skillCount).toBeGreaterThan(0);
      }
    }
  });

  it("highlights Shapeshift and Wolf subform for a Cold Shapeshift Wolf build while keeping all archetypes selectable", () => {
    const options = getSkillArchetypeOptions(allSkills, {
      focusTags: ["Shapeshift", "Wolf", "Cold", "Melee"],
      role: "clear",
    });

    const shapeshift = options.find((opt) => opt.definition.id === "shapeshift");
    const melee = options.find((opt) => opt.definition.id === "melee");
    const minions = options.find((opt) => opt.definition.id === "minionsTotems");
    const allOption = options.find((opt) => opt.definition.id === "all");

    expect(shapeshift?.isHighlighted).toBe(true);
    expect(melee?.isHighlighted).toBe(true);
    expect(minions?.isHighlighted).toBe(false);
    expect(allOption?.skillCount).toBe(allSkills.length);

    // Highlighted archetypes appear before non-highlighted ones, and "all" is last
    const shapeshiftIndex = options.findIndex(
      (opt) => opt.definition.id === "shapeshift",
    );
    const minionsIndex = options.findIndex(
      (opt) => opt.definition.id === "minionsTotems",
    );
    expect(shapeshiftIndex).toBeLessThan(minionsIndex);
    expect(options[options.length - 1]?.definition.id).toBe("all");

    // Bear / Wolf / Wyvern subforms are present and Wolf is highlighted
    const subIds = shapeshift?.subforms.map((sub) => sub.definition.id);
    expect(subIds).toEqual(["bear", "wolf", "wyvern"]);
    const wolfSub = shapeshift?.subforms.find(
      (sub) => sub.definition.id === "wolf",
    );
    const bearSub = shapeshift?.subforms.find(
      (sub) => sub.definition.id === "bear",
    );
    expect(wolfSub?.isHighlighted).toBe(true);
    expect(bearSub?.isHighlighted).toBe(false);
  });

  it("highlights Spirit & Persistent Buffs when picking for the spirit role", () => {
    const options = getSkillArchetypeOptions(allSkills, {
      focusTags: [],
      role: "spirit",
    });

    expect(options[0]?.definition.id).toBe("spiritBuffs");
    expect(options[0]?.isHighlighted).toBe(true);
  });

  it("narrows Shapeshift -> Wolf -> Cold skills in 2-3 funnel steps and ranks profile matches first", () => {
    const wolfSkills = filterAndRankSkills(allSkills, {
      archetypeId: "shapeshift",
      subformId: "wolf",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
      role: "clear",
    });

    expect(wolfSkills.length).toBeGreaterThan(0);
    expect(wolfSkills.length).toBeLessThan(20);
    expect(wolfSkills.every((entry) => entry.skill.tags.includes("wolf"))).toBe(
      true,
    );
    expect(wolfSkills.some((entry) => entry.skill.id === "Stormhunt")).toBe(
      true,
    );

    const coldWolfSkills = filterAndRankSkills(allSkills, {
      archetypeId: "shapeshift",
      subformId: "wolf",
      damageType: "cold",
      focusTags: ["Shapeshift", "Wolf", "Cold"],
    });
    expect(coldWolfSkills.length).toBeGreaterThan(0);
    expect(
      coldWolfSkills.every(
        (entry) =>
          entry.skill.tags.includes("wolf") &&
          entry.skill.tags.includes("cold"),
      ),
    ).toBe(true);
    expect(coldWolfSkills[0]?.isProfileMatch).toBe(true);
  });

  it("supports free-text search across names, tags, and mechanics without locking out non-profile skills", () => {
    const results = filterAndRankSkills(allSkills, {
      archetypeId: "all",
      searchQuery: "maul",
      focusTags: ["Spell", "Lightning"],
    });

    const maul = results.find(
      (entry) => entry.skill.name.toLowerCase() === "maul",
    );
    expect(maul).toBeDefined();
    // Non-matching profile skill is still selectable!
    expect(maul?.isProfileMatch).toBe(false);
  });

  it("matches focus tags against tags, skillTypes, and mechanic relations", () => {
    const bearSkill = allSkills.find((skill) => skill.tags.includes("bear"));
    expect(bearSkill).toBeDefined();
    if (!bearSkill) return;

    expect(skillMatchesFocusTag(bearSkill, "Bear")).toBe(true);
    expect(skillMatchesFocusTag(bearSkill, "Shapeshift")).toBe(true);
  });

  it("selects concise high-signal gameplay tags via getKeySkillTags", () => {
    const bearSlam = allSkills.find(
      (skill) => skill.tags.includes("bear") && skill.tags.includes("slam"),
    );
    expect(bearSlam).toBeDefined();
    if (!bearSlam) return;

    const keyTags = getKeySkillTags(bearSlam, 5);
    expect(keyTags.length).toBeLessThanOrEqual(5);
    expect(keyTags).toContain("shapeshift");
    expect(keyTags).toContain("bear");
    // Raw attribute noise is deprioritized behind gameplay tags
    expect(keyTags).not.toContain("strength");
    expect(keyTags).not.toContain("intelligence");
  });
});
