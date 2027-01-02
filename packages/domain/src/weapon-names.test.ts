import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import type { GeneratedSkillsDataset, SkillDefinition } from "./data-types.js";
import { exploreCompatibleMetaSocketSkills } from "./meta-skill-sockets.js";
import { filterAndRankSkills } from "./skill-discovery.js";
import {
  formatWeaponRequirementSummary,
  getGermanWeaponName,
  getWeaponLabel,
} from "./weapon-names.js";

const { skills } = rawSkillsData as unknown as GeneratedSkillsDataset;

describe("German weapon names (#458)", () => {
  it("covers every weapon requirement of the catalog", () => {
    const weapons = new Set(skills.flatMap(({ weaponRequirements }) => weaponRequirements));
    expect(weapons.size).toBeGreaterThan(20);
    expect([...weapons].filter((weapon) => !getGermanWeaponName(weapon))).toEqual([]);
  });

  it("uses the names of the game and keeps English as it was", () => {
    expect(getWeaponLabel("Any Melee Martial Weapon", "de")).toBe("Beliebige Nahkampfwaffe");
    expect(getWeaponLabel("Any Melee Martial Weapon", "en")).toBe("Any Melee Martial Weapon");
    expect(getWeaponLabel("Unknown", "de")).toBe("Unknown");
    expect(formatWeaponRequirementSummary(["One Hand Mace", "Two Hand Mace", "Unknown"])).toEqual({
      en: "Mace / Unknown",
      de: "Streitkolben / Unknown",
    });
  });
});

describe("search by German weapons (#458)", () => {
  const search = (searchQuery: string, locale: "de" | "en" = "de") =>
    filterAndRankSkills(skills, { searchQuery, locale }).map(({ skill }) => skill);

  it.each([
    ["Kampfstab", /^Quarterstaff$/],
    ["Armbrust", /^Crossbow$/],
    ["Streitkolben", /Mace$/],
    ["Einhandschwert", /^One Hand Sword$/],
    ["Unbewaffnet", /Unarmed$/],
  ])("finds the skills for %s", (word, weapon) => {
    const expected = skills.filter(({ weaponRequirements }) =>
      weaponRequirements.some((requirement) => weapon.test(requirement)),
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(search(word).map(({ id }) => id).sort()).toEqual(expected.map(({ id }) => id).sort());
  });

  it("finds nothing by words that name no weapon, and English words as before", () => {
    const hasTalisman = ({ tags, weaponRequirements }: SkillDefinition) =>
      tags.includes("shapeshift") || weaponRequirements.join().includes("Talisman");
    expect(search("außer")).toEqual([]);
    expect(search("Talisman").every(hasTalisman)).toBe(true);
    expect(search("Kampfwaffe").length).toBe(search("beliebige Kampfwaffe").length);
    expect(search("Crossbow").map(({ id }) => id)).toContain("ExplosiveGrenade");
    expect(search("Armbrust", "en").length).toBe(search("Armbrust").length);
  });

  it("finds socketable skills as well", () => {
    const meta = skills.find(({ id }) => id === "MirageDeadeye")!;
    const found = exploreCompatibleMetaSocketSkills(meta, skills, {
      locale: "de",
      searchQuery: "Armbrust",
    }).skills;
    expect(found.length).toBeGreaterThan(0);
    for (const { skill } of found) expect(skill.weaponRequirements).toContain("Crossbow");
  });
});
