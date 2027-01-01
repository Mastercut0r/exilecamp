import type { PassiveNode } from "@poe2-planner/domain";
import { beforeAll, describe, expect, it } from "vitest";
import { resolveSyncConfig } from "./config.js";
import {
  buildDescribedSkills,
  loadCuratedData,
  parseCuratedGrantedSkillsYaml,
  validateCuratedReferences,
  type LoadedCuratedData,
} from "./curated.js";

const entry = (name: string, rest = 'source: "https://example.com"') =>
  `{ name: { en: ${name}, de: ${name} }, description: { en: "Text", de: "Text" }, ${rest} }`;
const parse = (...entries: string[]) =>
  parseCuratedGrantedSkillsYaml(
    ["schemaVersion: 1", "skills:", ...entries.map((text) => `  - ${text}`)].join("\n"),
  );

describe("granted-skills.yaml (#385)", () => {
  let curated: LoadedCuratedData;
  beforeAll(async () => {
    curated = await loadCuratedData(resolveSyncConfig([]).curatedDir);
  });

  it("needs both languages, a source, and each skill only once", () => {
    expect(() => parse(entry("A"))).not.toThrow();
    expect(() => parse(entry("A").replace(", de: A", ""))).toThrow();
    expect(() => parse(entry("A", 'source: "a friend"'))).toThrow();
    expect(() => parse(entry("A"), entry("A"))).toThrow(/Duplicate skill name/);
  });

  it("sorts entries regardless of their order in the file", () => {
    expect(buildDescribedSkills(parse(entry("B"), entry("A"))).map(({ name }) => name)).toEqual([
      "A",
      "B",
    ]);
  });

  it("reports texts that are no longer needed", () => {
    const validate = (stats: readonly string[], describedSkillNames: readonly string[] = []) =>
      validateCuratedReferences({
        curated: {
          supports: { schemaVersion: 1, supports: {} },
          combos: { schemaVersion: 1, skills: {} },
          translationsDe: curated.translationsDe,
          scalingGlossary: curated.scalingGlossary,
          profileRules: { schemaVersion: 1, rules: {} },
          passives: { schemaVersion: 1, passives: [] },
          grantedSkills: parse(entry("A")),
        },
        validSkillIds: new Set(Object.keys(curated.translationsDe.skills)),
        validSupportIds: new Set(Object.keys(curated.translationsDe.supports)),
        describedSkillNames: new Set(describedSkillNames),
        passiveNodes: [{ id: 1, name: "N", stats }] as Partial<PassiveNode>[] as PassiveNode[],
      });
    expect(() => validate(["Grants Skill: A"])).not.toThrow();
    expect(() => validate(["Grants Skill: B"])).toThrow(/No passive grants the skill.*"A"/);
    expect(() => validate(["Grants Skill: A"], ["A"])).toThrow(/PoB2 now describes.*"A"/);
  });
});
