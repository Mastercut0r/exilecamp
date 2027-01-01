import { describe, expect, it } from "vitest";
import type { SecondarySkillDefinition, SkillDefinition } from "./data-types.js";
import {
  buildSkillNameIndex,
  segmentGermanStatText,
  segmentSkillNames,
  stripStatTextMarks,
} from "./skill-name-matcher.js";

const makeSkill = (
  name: string,
  parts: readonly string[] = [],
  description = `${name} does something.`,
) =>
  ({
    id: name.replace(/\W/g, ""),
    name,
    description,
    secondarySkills: parts.map((part) => ({ name: part }) as Partial<SecondarySkillDefinition> as SecondarySkillDefinition),
  }) as Partial<SkillDefinition> as SkillDefinition;

const index = buildSkillNameIndex([
  makeSkill("Herald of Ice"),
  makeSkill("Apocalypse"),
  makeSkill("Conduit of the Stormy Seas", ["Brinerot Arc"]),
  makeSkill("Freezing Trap", ["Ice Fragments"]),
  makeSkill("Escape Shot", ["Ice Fragments"]),
  makeSkill("Buried Blade"),
  makeSkill("Rapid Reposition", [], ""),
], [
  {
    name: "Navira's Well",
    localizedName: { en: "Navira's Well", de: "Naviras Brunnen" },
    localizedDescription: { en: "Bolsters your Energy Shield." },
  },
]);
const linksIn = (text: string, ownSkillId?: string) => {
  const segments = segmentSkillNames(text, index, ownSkillId);
  expect(segments.map((segment) => segment.text).join("")).toBe(text);
  return segments.flatMap((segment) =>
    segment.kind === "skill"
      ? [[segment.text, segment.named.skill.id, segment.named.partName]]
      : [],
  );
};

describe("segmentSkillNames", () => {
  it("finds names inside a sentence, but single words only after “Grants Skill:”", () => {
    expect(linksIn("40% increased Cold Damage while affected by Herald of Ice")).toEqual([
      ["Herald of Ice", "HeraldofIce", undefined],
    ]);
    expect(linksIn("Grants Skill: Apocalypse")).toEqual([
      ["Apocalypse", "Apocalypse", undefined],
    ]);
    expect(linksIn("The Apocalypse is near")).toEqual([]);
    expect(linksIn("Herald of Iceland")).toEqual([]);
    expect(linksIn("Triggers two Brinerot Arcs")).toEqual([
      ["Brinerot Arcs", "ConduitoftheStormySeas", "Brinerot Arc"],
    ]);
  });

  it("names the skill that a further skill belongs to, if there is only one", () => {
    expect(linksIn("Brinerot Arc Chains an additional time")).toEqual([
      ["Brinerot Arc", "ConduitoftheStormySeas", "Brinerot Arc"],
    ]);
    expect(linksIn("Creates Ice Fragments")).toEqual([]);
  });

  it("leaves out the described skill, glossary terms, and skills without an explanation", () => {
    expect(linksIn("Conduit of the Stormy Seas triggers Brinerot Arc", "ConduitoftheStormySeas")).toEqual([]);
    expect(linksIn("+3 to Buried Blade Limit")).toEqual([]);
    expect(linksIn("Grants Skill: Rapid Reposition")).toEqual([]);
    expect(segmentSkillNames("Grants Skill: Ruzhan's Reckoning", index).at(-1)).toEqual({
      kind: "unknownSkill",
      text: "Ruzhan's Reckoning",
    });
  });

  it("finds granted skills that are only described by hand (#385)", () => {
    for (const text of ["Grants Skill: Navira's Well", "Navira's Well has more Cooldown Recovery"]) {
      const found = segmentSkillNames(text, index).find(({ kind }) => kind === "describedSkill");
      expect(found?.text).toBe("Navira's Well");
    }
  });
});

describe("segmentGermanStatText (#207)", () => {
  const herald = {
    ...makeSkill("Herald of Ash"),
    localizedName: { en: "Herald of Ash", de: "Herold der Asche" },
  } as SkillDefinition;
  const ashIndex = buildSkillNameIndex([herald]);
  const segment = (german: string, english: string) => {
    const segments = segmentGermanStatText(german, english, ashIndex);
    expect(segments.map(({ text }) => text).join("")).toBe(stripStatTextMarks(german));
    return segments.map(({ kind, text }) => [kind, text]);
  };

  it("splits at the marked terms", () => {
    expect(segment("Erhaltet [Rage|Rausch], wenn Ihr trefft", "Gain Rage on Hit")).toEqual([
      ["text", "Erhaltet "],
      ["term", "Rausch"],
      ["text", ", wenn Ihr trefft"],
    ]);
  });

  it("finds the skills of the English line, also inflected and with a marked term in the name", () => {
    const english = "Herald of Ash has 30% increased Effect";
    expect(segment("30% erhöhter Effekt des [Herald|Herolds] der Asche", english)).toEqual([
      ["text", "30% erhöhter Effekt des "],
      ["skill", "Herolds der Asche"],
    ]);
    expect(segment("Herold der Asche", "Something else")).toEqual([["text", "Herold der Asche"]]);
    expect(segment("Anderer Name", english)).toEqual([["text", "Anderer Name"]]);
  });
});
