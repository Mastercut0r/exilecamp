import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import realCodes from "./__fixtures__/pob-codes.json";
import { parseBuildPlanJson, serializeBuildPlanJson } from "./build-plan.js";
import type {
  GeneratedTreeDataset,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  collectPlannedNotableIds,
  collectPlannedPassiveBonuses,
} from "./passive-gain-sources.js";
import { assessSurvival, evaluateSurvivalCoverage } from "./passive-survival.js";
import { decodePobCode, parsePobXml } from "./pob-code.js";
import {
  importPobBuild,
  type PobImport,
  type PobImportCatalog,
  type PobImportNote,
} from "./pob-import.js";

const catalog: PobImportCatalog = {
  tree: buildPassiveTreeIndex(rawTreeData as unknown as GeneratedTreeDataset),
  skills: rawSkillsData.skills as unknown as readonly SkillDefinition[],
  supports: rawSupportsData.supports as unknown as readonly SupportDefinition[],
};

const importXml = (xml: string) =>
  importPobBuild(parsePobXml(xml), catalog, {
    buildId: "build-1",
    name: "Import",
    variantName: "Standard",
  });

function importIssue(issue: number): PobImport {
  const { code } = realCodes.find(({ source }) => source.endsWith(`/${issue}`))!;
  return importXml(inflateSync(decodePobCode(code)).toString());
}

function getNote<K extends PobImportNote["kind"]>({ notes }: PobImport, kind: K) {
  return notes.find((note) => note.kind === kind) as
    | (PobImportNote & { kind: K })
    | undefined;
}

const getSkillIds = ({ plan }: PobImport) => plan.skillSlots.map(({ skillId }) => skillId);
const getMainTags = ({ focusTags }: PobImport) =>
  focusTags.filter(({ isMain }) => isMain).map(({ tagId }) => tagId);

/** Written by hand, unlike the codes in `pob-codes.json`. */
function importSynthetic({
  build = 'className="Witch" level="9"',
  nodes = "",
  skills = "",
}: {
  build?: string;
  nodes?: string;
  skills?: string;
}) {
  return importXml(
    `<PathOfBuilding2><Build ${build}/><Tree activeSpec="1"><Spec nodes="${nodes}"/></Tree><Skills activeSkillSet="1"><SkillSet id="1">${skills}</SkillSet></Skills></PathOfBuilding2>`,
  );
}

describe("importPobBuild with real codes", () => {
  it.each([
    [2841, "Duelist", "Master at Arms", 54, 70, 4],
    [3029, "Duelist", "Knight", 95, 132, 8],
    [3116, "Witch", "Blood Mage", 97, 162, 8],
  ])(
    "reads character and nodes of issue %i",
    (issue, className, ascendancyName, level, nodeCount, ascendancyPoints) => {
      const result = importIssue(issue);
      expect(result.plan.meta).toMatchObject({ className, ascendancyName, level });
      expect(result.plan.meta.importedNodeIds).toHaveLength(nodeCount);
      expect(result.ascendancyPointCount).toBe(ascendancyPoints);
    },
  );

  it.each(realCodes)("creates a plan that can be saved from $source", ({ source }) => {
    const { plan } = importIssue(Number(source.split("/").at(-1)));
    const parsed = parseBuildPlanJson(serializeBuildPlanJson(plan));
    expect(parsed).toMatchObject({ ok: true });
    // Only suggested, not set.
    expect(plan.focusTags).toEqual([]);
  });

  it("brings the allocated notables to supports and defensive goals (#366)", () => {
    const plan = { ...importIssue(3029).plan, focusTags: ["Armour", "Evasion"] };
    const { importedNodeIds } = plan.meta;
    const notableIds = collectPlannedNotableIds(catalog.tree, plan, catalog);
    expect(notableIds).toHaveLength(24);
    const bonuses = collectPlannedPassiveBonuses(catalog.tree, plan, catalog);
    expect(bonuses.attackIncrease).toBeGreaterThan(0);
    expect(bonuses.mechanicUses.map(({ notable }) => notable.en)).toContain("Giantslayer");

    const { fits } = assessSurvival({ tree: catalog.tree, buildPlan: plan, catalog });
    const { goals } = evaluateSurvivalCoverage(
      [],
      fits,
      plan.focusTags,
      undefined,
      importedNodeIds,
    );
    expect(goals).toMatchObject([
      { goal: "Armour", level: "thin", markedNodeIds: [] },
      { goal: "Evasion", level: "thin", markedNodeIds: [] },
    ]);
    for (const { allocatedNodeIds } of goals) {
      expect(allocatedNodeIds).toHaveLength(1);
      expect(importedNodeIds).toContain(allocatedNodeIds[0]);
    }
  });

  it("accounts for every allocated node", () => {
    for (const { code } of realCodes) {
      const pob = parsePobXml(inflateSync(decodePobCode(code)).toString());
      const result = importPobBuild(pob, catalog, {
        buildId: "b",
        name: "n",
        variantName: "v",
      });
      const known = new Set([
        ...result.plan.meta.importedNodeIds,
        ...(getNote(result, "unknownNodes")?.nodeIds ?? []),
      ]);
      const rest = pob
        .tree!.nodeIds.filter((id) => !known.has(id))
        .map((id) => catalog.tree.getNodeById(id)!.kind);
      expect(
        rest.filter((kind) => !["classStart", "ascendancyStart", "ascendancy"].includes(kind)),
      ).toEqual([]);
    }
  });

  it("reads the skills once and marks those of the ascendancy", () => {
    const result = importIssue(2841);
    const skillIds = getSkillIds(result);
    expect(skillIds).toEqual(expect.arrayContaining(["Cyclone", "HeraldOfBlood"]));
    expect(new Set(skillIds).size).toBe(skillIds.length);
    expect(
      result.plan.skillSlots.filter((slot) => slot.grantedByAscendancy),
    ).toHaveLength(1);
    expect(getNote(result, "generatedSkills")).toBeDefined();
  });

  it("suggests focus tags from the stats of the nodes", () => {
    expect(getMainTags(importIssue(3116)).sort()).toEqual(
      ["Area", "Chaos", "Crit", "EnergyShield", "Life", "Spell"].sort(),
    );
  });

  it("names other trees and skill sets, weapon sets and an old tree", () => {
    const result = importIssue(3116);
    expect(getNote(result, "otherTrees")).toMatchObject({ count: 2 });
    expect(getNote(result, "otherSkillSets")).toMatchObject({
      count: 2,
      title: "Late Endgame",
    });
    expect(getNote(result, "weaponSets")?.counts).toEqual([24, 24]);
    expect(getNote(importIssue(1642), "otherTreeVersion")?.version).toBe("0_4");
  });

  it("names nodes and gems that no longer exist", () => {
    const result = importIssue(494);
    expect(getNote(result, "unknownNodes")?.nodeIds).toHaveLength(12);
    expect(getNote(result, "unknownNodes")?.nodeIds).toContain(24321);
    expect(getNote(result, "unknownGems")?.names).toContainEqual({ en: "Arcane Tempo" });
  });

  it("keeps chosen options of the ascendancy and names those of the main tree", () => {
    const result = importIssue(3029);
    expect(result.plan.ascendancyPlan?.picks).toEqual(
      expect.arrayContaining([
        { nodeId: 36189, choiceId: 55212 },
        { nodeId: 52121, choiceId: 48839 },
      ]),
    );
    expect(getNote(result, "nodeChoices")?.names.length).toBeGreaterThan(0);
  });
});

describe("importPobBuild with cases the real codes do not have", () => {
  it("fails without a class it knows", () => {
    expect(() => importSynthetic({ build: 'className="Templar"' })).toThrow(
      expect.objectContaining({ code: "unknownClass", value: "Templar" }),
    );
  });

  it("names an unknown ascendancy and a missing tree", () => {
    const result = importSynthetic({
      build: 'className="Witch" ascendClassName="Necromancer"',
    });
    expect(result.plan.meta.ascendancyName).toBeUndefined();
    expect(getNote(result, "unknownAscendancy")?.name).toBe("Necromancer");
    const withoutTree = importXml(
      '<PathOfBuilding2><Build className="Witch"/></PathOfBuilding2>',
    );
    expect(getNote(withoutTree, "noTree")).toBeDefined();
    expect(withoutTree.focusTags).toEqual([]);
  });

  it("names nodes of another ascendancy", () => {
    const foreign = catalog.tree.dataset.nodes.find(
      (node) => node.kind === "ascendancy" && node.ascendancyName === "Stormweaver",
    )!;
    const result = importSynthetic({ nodes: String(foreign.id) });
    expect(result.plan.ascendancyPlan).toBeUndefined();
    expect(getNote(result, "ascendancyNodes")?.names[0]?.en).toBe(foreign.name);
  });

  it("names disabled gems, supports without a skill and supports that do not fit", () => {
    const spark = catalog.skills.find(({ name }) => name === "Spark")!;
    const arc = catalog.skills.find(({ name }) => name === "Arc")!;
    const melee = catalog.supports.find(({ id }) => id === "ComboFinisherSupport")!;
    const gem = (id: string, name: string, enabled = true) =>
      `<Gem nameSpec="${name}" variantId="${id}" enabled="${enabled}"/>`;
    const result = importSynthetic({
      skills: [
        `<Skill enabled="true">${gem(spark.id, spark.name)}${gem(melee.id, melee.name)}</Skill>`,
        `<Skill enabled="false">${gem(arc.id, arc.name)}</Skill>`,
        `<Skill enabled="true">${gem(melee.id, melee.name)}</Skill>`,
        `<Skill enabled="true"><Gem nameSpec="Made Up Gem"/></Skill>`,
      ].join(""),
    });
    expect(getSkillIds(result)).toEqual([spark.id]);
    expect(getNote(result, "disabledGems")?.names[0]?.en).toBe("Arc");
    expect(getNote(result, "supportsWithoutSkill")?.names[0]?.en).toBe(melee.name);
    expect(getNote(result, "unknownGems")?.names).toEqual([{ en: "Made Up Gem" }]);
    expect(getNote(result, "incompatibleSupports")?.gems).toEqual([
      { skill: spark.localizedName, gem: melee.localizedName },
    ]);
  });

  it("keeps at most five supports and names the others", () => {
    const spark = catalog.skills.find(({ name }) => name === "Spark")!;
    const gems = catalog.supports
      .map(({ id, name }) => `<Gem nameSpec="${name.replace(/[&"<]/g, "")}" variantId="${id}"/>`)
      .slice(0, 63)
      .join("");
    const result = importSynthetic({
      skills: `<Skill enabled="true"><Gem nameSpec="Spark" variantId="${spark.id}"/>${gems}</Skill>`,
    });
    expect(result.plan.skillSlots[0]!.variants[0]!.supportIds).toHaveLength(5);
    expect(getNote(result, "tooManyGems")?.gems.length).toBeGreaterThan(0);
  });
});
