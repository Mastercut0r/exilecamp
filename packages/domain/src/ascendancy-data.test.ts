import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import { setPassiveMark, type BuildPlan } from "./build-plan.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { assessPassives } from "./passive-fit.js";
import { isSupportRelevantNotable } from "./passive-gain-sources.js";
import { planPassiveRoute } from "./passive-route.js";
import { assessSurvival } from "./passive-survival.js";
import { createPassiveVerdicts, searchPassivesByName } from "./passive-verdict.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};
const isMain = ({ kind }: { kind: string }) => kind === "notable" || kind === "keystone";
const mainNodes = dataset.nodes.filter(isMain);

/** The tree as it was before #318: ascendancy nodes without details, effects of the main tree only. */
function withoutAscendancyData(): GeneratedTreeDataset {
  const mainLines = new Set(
    mainNodes.flatMap((node) => [
      ...node.stats,
      ...Object.values(node.classVariants ?? {}).flatMap(({ stats }) => stats ?? []),
    ]),
  );
  const { grantedSkills: _grantedSkills, ...rest } = dataset;
  return {
    ...rest,
    nodes: dataset.nodes.map((node) => {
      if (node.kind !== "ascendancy") return node;
      const { ascendancyNotable: _notable, choices: _choices, iconFile: _icon, ...plain } = node;
      return plain;
    }),
    statEffects: Object.fromEntries(
      Object.entries(dataset.statEffects!).filter(([line]) => mainLines.has(line)),
    ),
  };
}

function evaluate(treeDataset: GeneratedTreeDataset, plan: BuildPlan) {
  const tree = buildPassiveTreeIndex(treeDataset);
  const marks = mainNodes
    .filter(({ anointOnly, unlock }) => !anointOnly && !unlock)
    .filter((_node, index) => index % 250 === 0);
  const buildPlan = marks.reduce(
    (current, { id }) => setPassiveMark(current, id, "must"),
    plan,
  );
  const input = { tree, buildPlan, catalog };
  const { fits } = assessPassives(input);
  const survival = assessSurvival(input).fits;
  const getVerdict = createPassiveVerdicts({ ...input, fits, survival });
  return {
    fits: [...fits],
    survival: [...survival],
    verdicts: mainNodes.map(({ id }) => getVerdict(id)),
    search: ["wolf", "life", "critical", "pact"].map((query) =>
      searchPassivesByName(tree, buildPlan.meta.className, query, getVerdict),
    ),
    route: planPassiveRoute({ tree, buildPlan, fits, survival }),
    supportNotables: treeDataset.nodes
      .filter((node) => isSupportRelevantNotable(node, treeDataset.statEffects))
      .map(({ id }) => id),
  };
}

describe("ascendancy data (#318)", () => {
  const before = withoutAscendancyData();

  it.each([
    ["wolf", REFERENCE_WOLF_BUILD],
    ["bow", REFERENCE_BOW_BUILD],
  ])("changes no suggestion, search result or route of the main tree: %s", (_label, plan) => {
    const result = evaluate(dataset, plan);
    expect(result.route.steps.length).toBeGreaterThan(0);
    expect(result.search.every((hits) => hits.length > 0)).toBe(true);
    expect(result).toEqual(evaluate(before, plan));
  });
});
