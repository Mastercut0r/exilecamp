import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  resolvePassiveNodeForClass,
  type GeneratedSkillsDataset,
  type GeneratedTreeDataset,
  type PassiveNode,
} from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import {
  buildAscendancyCoverage,
  findAscendancyDataGaps,
  formatAscendancyReport,
  resolveGrantedSkills,
} from "./ascendancy-report.js";
import { REPO_ROOT } from "./config.js";

const node = (extra: Partial<PassiveNode>) =>
  ({ kind: "ascendancy", ascendancyName: "Lich", stats: [], ...extra }) as PassiveNode;

const makeTree = (nodes: PassiveNode[], extra: Partial<GeneratedTreeDataset> = {}) =>
  ({
    classes: [{ name: "Witch", startNodeId: 1, ascendancies: ["Abyssal Lich", "Lich"] }],
    nodes,
    ...extra,
  }) as unknown as GeneratedTreeDataset;

async function readGenerated<T>(fileName: string): Promise<T> {
  const file = path.join(REPO_ROOT, "data", "generated", fileName);
  return JSON.parse(await readFile(file, "utf8")) as T;
}

describe("resolveGrantedSkills", () => {
  const skills = [
    { id: "Shadows", name: "Into the Shadows" },
    { id: "TwinA", name: "Twin" },
    { id: "TwinB", name: "Twin" },
  ];

  it("finds the skill by name in nodes, variants and options", () => {
    const line = "Grants Skill: Into The Shadows";
    for (const source of [
      node({ stats: [line] }),
      node({ classVariants: { "Abyssal Lich": { stats: [line] } } }),
      node({ choices: [{ id: 1, name: "Option", stats: [line] }] }),
    ]) {
      expect(resolveGrantedSkills([source], skills)).toEqual({ [line]: "Shadows" });
    }
  });

  it("leaves unknown and ambiguous names open", () => {
    const stats = ["Grants Skill: Twin", "Grants Skill: Missing", "Grants Unravelling"];
    expect(resolveGrantedSkills([node({ stats })], skills)).toEqual({});
  });
});

describe("ascendancy report", () => {
  it("counts an ascendancy without own nodes with its variants", () => {
    const tree = makeTree(
      [
        node({
          name: "Base",
          ascendancyNotable: true,
          stats: ["open"],
          classVariants: { "Abyssal Lich": { name: "Variant", stats: ["read"] } },
        }),
        node({ name: "Shared", stats: ["read", "open"] }),
      ],
      { statEffects: { read: [] } },
    );
    expect(buildAscendancyCoverage(tree)).toMatchObject([
      { ascendancyName: "Abyssal Lich", interpretedLines: 2, openLines: 1, openNotables: [] },
      { ascendancyName: "Lich", interpretedLines: 1, openLines: 2, openNotables: ["Base"] },
    ]);
  });

  it("counts every line of a sentence that PoB2 only reads as a whole (#326)", () => {
    const tree = makeTree(
      [node({ name: "Base", ascendancyNotable: true, stats: ["10% more", "of it", "Open"] })],
      { statEffects: { "10% more of it": [] } },
    );
    expect(buildAscendancyCoverage(tree)[1]).toMatchObject({
      ascendancyName: "Lich",
      interpretedLines: 2,
      openLines: 1,
      openNotables: [],
    });
  });

  it("counts notables described by hand apart from open ones", () => {
    const tree = makeTree(
      [
        node({
          id: 7,
          name: "Base",
          ascendancyNotable: true,
          stats: ["open"],
          classVariants: { "Abyssal Lich": { name: "Variant", stats: ["other"] } },
        }),
      ],
      { curatedPassives: [{ nodeId: 7, name: "Base", lines: ["open"], fitsWhen: { en: "-" } }] },
    );
    expect(buildAscendancyCoverage(tree)).toMatchObject([
      { ascendancyName: "Abyssal Lich", curatedNotables: [], openNotables: ["Variant"] },
      { ascendancyName: "Lich", curatedNotables: ["Base"], openNotables: [] },
    ]);
  });

  it("covers every ascendancy and names the gaps of the real data", async () => {
    const tree = await readGenerated<GeneratedTreeDataset>("tree.json");
    const { skills } = await readGenerated<GeneratedSkillsDataset>("skills.json");
    const skillIds = new Set(skills.map(({ id }) => id));

    const coverage = buildAscendancyCoverage(tree);
    expect(coverage).toHaveLength(27);
    for (const { ascendancyName, notableCount } of coverage) {
      expect(notableCount, ascendancyName).toBeGreaterThanOrEqual(7);
    }
    expect(formatAscendancyReport(tree).split("\n")).toHaveLength(29);

    expect(Object.keys(tree.grantedSkills!)).toHaveLength(81);
    for (const [line, id] of Object.entries(tree.grantedSkills!)) {
      expect(skillIds.has(id), line).toBe(true);
    }
    const { notablesWithoutIcon, grantsWithoutSkill, namesWithoutGerman } =
      findAscendancyDataGaps(tree);
    // New names belong in data/curated/translations.de.yaml.
    expect(namesWithoutGerman).toEqual([]);
    expect(notablesWithoutIcon).toEqual([]);
    expect(grantsWithoutSkill).toHaveLength(9);
  });

  it("names notables without an icon, skills without a catalog entry and missing German names", () => {
    const german = { en: "English", de: "Deutsch" };
    const tree = makeTree([
      node({
        name: "Translated",
        localizedName: german,
        classVariants: { "Abyssal Lich": { name: "Variant" }, Other: { name: "Translated" } },
        choices: [
          { id: 1, name: "Option", stats: [] },
          { id: 2, name: "Known Option", localizedName: german, stats: [] },
        ],
      }),
      node({ name: "Bare", ascendancyNotable: true, stats: ["Grants Skill: Missing"] }),
      node({ name: "Small" }),
    ]);
    expect(findAscendancyDataGaps(tree)).toEqual({
      notablesWithoutIcon: ["Lich: Bare"],
      grantsWithoutSkill: ["Lich: Missing"],
      namesWithoutGerman: ["Lich: Bare", "Lich: Option", "Lich: Small", "Lich: Variant"],
    });
  });

  it("knows notables, options and variants of the real tree", async () => {
    const { nodes, statEffects } = await readGenerated<GeneratedTreeDataset>("tree.json");
    const ascendancy = nodes.filter(({ kind }) => kind === "ascendancy");
    expect(nodes.filter((n) => n.ascendancyNotable)).toHaveLength(260);
    expect(ascendancy.filter((n) => n.ascendancyNotable)).toHaveLength(260);

    const withChoices = nodes.filter((n) => n.choices);
    expect(new Set(withChoices.map((n) => n.ascendancyName)).size).toBe(9);
    expect(withChoices.every((n) => n.choices!.length > 1 && !n.classVariants)).toBe(true);
    const byName = (name: string) => ascendancy.find((n) => n.name === name)!;
    expect(
      byName("Projectile Proximity Specialisation").choices?.map(({ name }) => name),
    ).toEqual(["Far Shot", "Point Blank"]);
    expect(byName("Path Seeker").choices?.map(({ id, ownNode }) => [id, ownNode])).toEqual([
      [12795, true],
      [57253, true],
    ]);
    expect(byName("Necromantic Conduit").classVariants?.["Abyssal Lich"]?.name).toBe(
      "Umbral Well",
    );

    const german = (node: PassiveNode) => node.localizedName?.de;
    expect(german(byName("Gathering Winds"))).toBe("Heranziehender Sturm");
    // Missing in RePoE, comes from translations.de.yaml
    expect(german(byName("Shaper of Winter"))).toBe("Winterformerin");
    expect(byName("Path Seeker").choices?.map((c) => c.localizedName?.de)).toEqual([
      "Weg der Zauberin",
      "Weg des Kriegers",
    ]);
    expect(byName("Implanted Gems").choices?.[0]?.localizedName).toEqual({
      en: "Bolstering Implants",
      de: "Polsternde Implantate",
    });
    const conduit = byName("Necromantic Conduit");
    expect(german(conduit)).toBe("Nekromantischer Leiter");
    expect(german(resolvePassiveNodeForClass(conduit, "Abyssal Lich"))).toBe("Dunkelbrunnen");
    expect(statEffects).toHaveProperty(["+2 to Level of all Skills with a Strength requirement"]);
  });
});
