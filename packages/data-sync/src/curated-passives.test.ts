import type { PassiveNode } from "@poe2-planner/domain";
import { beforeAll, describe, expect, it } from "vitest";
import { resolveSyncConfig } from "./config.js";
import {
  buildCuratedPassives,
  loadCuratedData,
  parseCuratedPassivesYaml,
  validateCuratedReferences,
  type LoadedCuratedData,
} from "./curated.js";

const parse = (entry: string) =>
  parseCuratedPassivesYaml(`schemaVersion: 1\npassives:\n  - { ${entry} }`);

const VALID = 'nodeId: 1, name: A, lines: [x], fitsWhen: { en: "Text" }';

describe("passives.yaml (#323)", () => {
  let curated: LoadedCuratedData;
  beforeAll(async () => {
    curated = await loadCuratedData(resolveSyncConfig([]).curatedDir);
  });

  it("accepts an entry with only an English text", () => {
    expect(parse(VALID).passives).toHaveLength(1);
  });

  it.each([
    ["no English text", 'nodeId: 1, name: A, lines: [x], fitsWhen: { de: "Text" }'],
    ["no lines", 'nodeId: 1, name: A, fitsWhen: { en: "Text" }'],
    ["an unknown topic", `${VALID}, requires: [[skill.dance]]`],
    ["an unknown goal", `${VALID}, helps: { goals: [Dance] }`],
    ["help that names nothing", `${VALID}, helps: { atTimes: true }`],
    ["a source nobody can look up", `${VALID}, sources: ["a friend"]`],
    ["an unknown field", `${VALID}, dps: 5`],
  ])("rejects %s", (_case, entry) => {
    expect(() => parse(entry)).toThrow();
  });

  it("rejects two entries for the same node and name", () => {
    expect(() =>
      parseCuratedPassivesYaml(`schemaVersion: 1\npassives:\n  - { ${VALID} }\n  - { ${VALID} }`),
    ).toThrow(/Duplicate entry/);
  });

  it("tells options with the same name apart by choiceId", () => {
    const options = [2, 3].map((id) => `  - { ${VALID}, choiceId: ${id} }`);
    const file = (...lines: string[]) =>
      parseCuratedPassivesYaml(["schemaVersion: 1", "passives:", ...lines].join("\n"));
    expect(buildCuratedPassives(file(options[1]!, options[0]!)).map((e) => e.choiceId)).toEqual([
      2, 3,
    ]);
    expect(() => file(options[0]!, options[0]!)).toThrow(/Duplicate entry.*option 2/);
  });

  it("sorts entries regardless of their order in the file", () => {
    const [entry] = parse(VALID).passives;
    const file = (...ids: number[]) => ({
      schemaVersion: 1 as const,
      passives: ids.map((nodeId) => ({ ...entry!, nodeId })),
    });
    expect(buildCuratedPassives(file(3, 1, 2))).toEqual(buildCuratedPassives(file(1, 2, 3)));
  });

  const validate = (entries: string, nodes: readonly Partial<PassiveNode>[]) =>
    validateCuratedReferences({
      curated: {
        supports: { schemaVersion: 1, supports: {} },
        combos: { schemaVersion: 1, skills: {} },
        translationsDe: { ...curated.translationsDe, skills: {}, supports: {}, nodes: {} },
        scalingGlossary: curated.scalingGlossary,
        profileRules: { schemaVersion: 1, rules: {} },
        passives: parse(entries),
        grantedSkills: { schemaVersion: 1, skills: [] },
      },
      validSkillIds: new Set(["Known"]),
      validSupportIds: new Set(),
      validKeywordIds: new Set(["Combo"]),
      passiveNodes: nodes as readonly PassiveNode[],
    });

  const node = { id: 1, name: "A", stats: ["x"], ascendancyNotable: true } as const;

  const mainNode = { id: 1, name: "A", kind: "notable", stats: ["x"] } as const;

  it("accepts notables and keystones of the main tree (#272)", () => {
    expect(() => validate(VALID, [mainNode])).not.toThrow();
    expect(() => validate(VALID, [{ ...mainNode, kind: "keystone" }])).not.toThrow();
  });

  it("knows nodes, class variants and options", () => {
    expect(() => validate(`${VALID}, sources: ["skill:Known", "keyword:Combo"]`, [node])).not.toThrow();
    expect(() =>
      validate(VALID, [{ ...node, name: "B", classVariants: { Lich: { name: "A", stats: ["x"] } } }]),
    ).not.toThrow();
    expect(() =>
      validate(VALID, [{ ...node, name: "B", choices: [{ id: 2, name: "A", stats: ["x"] }] }]),
    ).not.toThrow();
  });

  it("accepts empty lines only if the data has none", () => {
    const entry = VALID.replace("[x]", "[]");
    expect(() => validate(entry, [{ ...node, stats: [] }])).not.toThrow();
    expect(() => validate(entry, [node])).toThrow(/Missing lines.*1 "A"/);
  });

  const twins = {
    ...node,
    choices: [
      { id: 2, name: "A", stats: ["x"] },
      { id: 3, name: "A", stats: ["y"] },
    ],
  };
  it("checks the lines of exactly the chosen option", () => {
    expect(() => validate(`${VALID}, choiceId: 2`, [twins])).not.toThrow();
  });

  it.each<[string, string, Partial<PassiveNode>[], RegExp]>([
    ["a line of another option", `${VALID}, choiceId: 3`, [twins], /Unknown stat line.*option 3/],
    ["a missing option", `${VALID}, choiceId: 4`, [twins], /Unknown choiceId/],
    ["an option of a node without any", `${VALID}, choiceId: 2`, [node], /Unknown choiceId/],
    ["a missing node", VALID, [], /Unknown nodeId.*1 "A"/],
    ["a renamed node", VALID, [{ ...node, name: "B" }], /Unknown name/],
    ["a changed line", VALID, [{ ...node, stats: ["y"] }], /Unknown stat line.*"x"/],
    [
      "the node around options",
      VALID,
      [{ ...node, choices: [{ id: 2, name: "C", stats: ["x"] }] }],
      /Unknown name/,
    ],
    ["a small node", VALID, [{ ...mainNode, kind: "small" }], /Not a notable or keystone/],
    ["a main tree line that nobody explains", VALID, [{ ...mainNode, stats: ["x", "y"] }], /without explanation.*"y"/],
    ["goals in the main tree", `${VALID}, helps: { goals: [Cold] }`, [mainNode], /helps\.goals/],
    ["Spirit in the main tree", `${VALID}, helps: { spirit: all }`, [mainNode], /helps\.spirit/],
    [
      "keepsRating with helps in the main tree",
      `${VALID}, keepsRating: true, helps: { general: true }`,
      [mainNode],
      /keepsRating with helps/,
    ],
    ["an unknown skill", `${VALID}, sources: ["skill:Nope"]`, [node], /Unknown source.*skill:Nope/],
    ["an unknown keyword", `${VALID}, sources: ["keyword:No"]`, [node], /Unknown source.*keyword:No/],
  ])("reports %s", (_case, entry, nodes, message) => {
    expect(() => validate(entry, nodes)).toThrow(message);
  });

  it("never tells the player what the planner cannot do (#375)", () => {
    for (const { name, fitsWhen, needs, drawback } of curated.passives.passives) {
      for (const text of [fitsWhen, needs, drawback]) {
        expect(`${text?.en} ${text?.de}`, name).not.toMatch(/\bplan(?:n)?er\b/i);
      }
    }
  });

  it("has a German text for every entry", () => {
    for (const { name, fitsWhen, needs, drawback } of curated.passives.passives) {
      for (const text of [fitsWhen, needs, drawback]) {
        if (text) expect(text.de, name).toBeTruthy();
      }
    }
  });
});
