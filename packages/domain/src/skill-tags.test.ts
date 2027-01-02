import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import type { GeneratedSkillsDataset, GeneratedSupportsDataset } from "./data-types.js";
import { getFocusTagLabel } from "./focus-tags.js";
import { exploreCompatibleMetaSocketSkills } from "./meta-skill-sockets.js";
import { filterAndRankSkills, SKILL_ARCHETYPES } from "./skill-discovery.js";
import { formatTagString, getGermanTagName, getSkillTagLabel } from "./skill-tags.js";
import { exploreCompatibleSupports } from "./support-explorer.js";

const { skills } = rawSkillsData as unknown as GeneratedSkillsDataset;
const { supports } = rawSupportsData as unknown as GeneratedSupportsDataset;
const splitTags = (tagString: string) => tagString.split(", ").filter(Boolean);

describe("German names of skill tags and gem types (#437)", () => {
  it("covers every gem type and tag of the catalog", () => {
    const names = new Set([
      ...skills.flatMap((skill) => [skill.gemType, ...skill.tags, ...splitTags(skill.tagString)]),
      ...supports.flatMap((support) => [...support.tags, ...splitTags(support.tagString)]),
    ]);
    expect(names.size).toBeGreaterThan(60);
    // The whole app says "Lineage" for these supports, also in the filter and on the same card.
    expect([...names].filter((name) => !getGermanTagName(name)).sort()).toEqual([
      "Lineage",
      "lineage",
    ]);
  });

  it("names tags like the filters and goals", () => {
    expect(getSkillTagLabel("Minion", "de")).toBe(getFocusTagLabel("Minion", "de"));
    for (const archetype of SKILL_ARCHETYPES) {
      for (const { id, label } of archetype.subforms) {
        const tag = id === "meleeArea" ? "area" : id;
        if (["bear", "wolf", "wyvern", "slam", "strike", "area"].includes(tag)) {
          expect(getSkillTagLabel(tag, "de")).toBe(label.de);
        }
      }
    }
  });

  it("uses the names of the game and keeps English as it was", () => {
    expect(formatTagString("AoE, Slam, Strike, Werewolf, Staged", "de")).toBe(
      "Wirkungsbereich, Hieb, Schlag, Werwolf, Phasen",
    );
    expect(formatTagString("AoE, Slam, Strike, Werewolf, Staged", "en")).toBe(
      "AoE, Slam, Strike, Werewolf, Staged",
    );
    expect(formatTagString("", "de")).toBe("");
    expect(getSkillTagLabel("persistent", "en")).toBe("Persistent");
  });
});

describe("search by German tags (#437)", () => {
  const search = (searchQuery: string, locale: "de" | "en" = "de") =>
    filterAndRankSkills(skills, { searchQuery, locale }).map(({ skill }) => skill);

  it.each([
    ["Lindwurm", "wyvern"],
    ["Hazard", "hazard"],
    ["Gefahr", "hazard"],
    ["Dauerhaft", "persistent"],
  ])("finds exactly the skills with the tag: %s", (word, tag) => {
    const withTag = skills.filter((skill) => skill.tags.includes(tag)).map(({ id }) => id);
    expect(withTag.length).toBeGreaterThan(0);
    expect(search(word).map(({ id }) => id)).toEqual(expect.arrayContaining(withTag));
    if (word !== "Hazard") expect(search(word)).toHaveLength(withTag.length);
  });

  it("still finds the former names and never matches inside a German tag", () => {
    expect(search("Schmetterschlag").every((skill) => skill.tags.includes("slam"))).toBe(true);
    expect(search("Schmetterschlag").length).toBeGreaterThan(0);
    // "ereich" is only the end of "Wirkungsbereich".
    expect(search("ereich")).toEqual([]);
  });

  it("finds supports and socketable skills as well", () => {
    const shred = skills.find(({ id }) => id === "WolfShred")!;
    const groups = exploreCompatibleSupports(shred, "payoff", supports, {
      locale: "de",
      searchQuery: "Abrechnung",
    }).groups;
    expect(groups.length).toBeGreaterThan(0);

    const pounce = skills.find(({ id }) => id === "WolfPounce")!;
    const marks = (searchQuery: string) =>
      exploreCompatibleMetaSocketSkills(pounce, skills, { locale: "de", searchQuery }).skills
        .length;
    expect(marks("Stärkung")).toBe(marks("Buff"));
    expect(marks("Stärkung")).toBeGreaterThan(0);
  });
});
