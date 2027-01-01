import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import { assessAscendancyNodes } from "./ascendancy-fit.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};

const withSkills = (buildPlan: BuildPlan, ...skillIds: readonly string[]): BuildPlan => ({
  ...buildPlan,
  skillSlots: [
    ...buildPlan.skillSlots,
    ...skillIds.map((skillId) => ({
      id: `slot-${skillId}`,
      role: "utility" as const,
      skillId,
      variants: [],
    })),
  ],
});

/** Finds ratings by the name of the notable or option. */
function rate(
  ascendancyName: string,
  buildPlan: BuildPlan = REFERENCE_WOLF_BUILD,
  index = tree,
) {
  const nodes = assessAscendancyNodes({ tree: index, buildPlan, catalog }, ascendancyName);
  return (name: string) =>
    nodes.find(({ nodeId, choiceId }) => {
      const node = tree.getNodeById(nodeId)!;
      return (node.choices?.find(({ id }) => id === choiceId) ?? node).name === name;
    })!;
}

describe("assessAscendancyNodes (#319)", () => {
  it("rates by the rules of main tree notables", () => {
    const { curatedPassives: _none, ...automatic } = dataset;
    const shaman = rate("Shaman", REFERENCE_WOLF_BUILD, buildPassiveTreeIndex(automatic));
    const seasons = shaman("Turning of the Seasons");
    expect(seasons.status).toBe("fits");
    expect(seasons.offense.benefits.length).toBeGreaterThan(0);
    // The build has no Rage.
    const wellspring = shaman("Furious Wellspring");
    expect(wellspring.status).toBe("noFit");
    expect(JSON.stringify(wellspring.verdict)).toContain("mechanic.Rage");
    expect(shaman("Reactive Growth").survival.pillars).toContain("mitigation");
  });

  it("names what it does not understand instead of calling it bad", () => {
    // Entries by hand explain some of these lines.
    const { curatedPassives: _none, ...automatic } = dataset;
    const oracle = rate("Oracle", REFERENCE_WOLF_BUILD, buildPassiveTreeIndex(automatic));
    for (const name of ["The Unseen Path", "Entwined Realities"]) {
      expect(oracle(name)).toMatchObject({ status: "open", openStatIndexes: [0] });
    }
    // Totems do not help the build, but one line is not understood.
    expect(oracle("Unnamed Heartwood")).toMatchObject({ status: "open", openStatIndexes: [1] });
    // "Damage of Enemies Hitting you is Unlucky" protects every build.
    expect(oracle("The Lesser Harm")).toMatchObject({ status: "useful", openStatIndexes: [] });
  });

  it("calls what helps all the time useful, unless it costs something", () => {
    // No goal of the build asks for less damage taken.
    expect(rate("Infernalist")("Altered Flesh").status).toBe("useful");
    // Halves the Evasion of the Body Armour.
    expect(rate("Amazon")("Stalking Panther")).toMatchObject({
      status: "partial",
      verdict: { drawbackStatIndexes: [1] },
    });
  });

  it("names downsides", () => {
    expect(rate("Oracle")("Harmony Within").verdict.drawbackStatIndexes).toEqual([1, 2]);
  });

  it("only hints at skills that leave the animal form", () => {
    const apocalypse = rate("Shaman")("Bringer of the Apocalypse");
    expect(apocalypse.status).toBe("partial");
    expect(apocalypse.grantedSkills).toMatchObject([
      { skillId: "Apocalypse", matchedGoals: ["Cold"], formHint: "leavesFormOnCast" },
    ]);
    expect(rate("Oracle")("Converging Paths").grantedSkills).toMatchObject([
      { name: "Moment of Vulnerability", formHint: "leavesForm" },
    ]);
  });

  it("gives no form hint to a build without animal form", () => {
    const [skill] = rate("Shaman", REFERENCE_BOW_BUILD)("Bringer of the Apocalypse").grantedSkills;
    expect(skill?.skillId).toBe("Apocalypse");
    expect(skill).not.toHaveProperty("formHint");
  });

  it("needs the notable of a skill that the build uses", () => {
    const buildPlan = withSkills(REFERENCE_WOLF_BUILD, "AscendancyAlignFate");
    // The wolf casts no damaging Spells.
    expect(rate("Oracle")("Fateful Vision").status).toBe("wouldFit");
    const fit = rate("Oracle", buildPlan)("Fateful Vision");
    expect(fit.status).toBe("fits");
    expect(fit.grantedSkills[0]?.slotIds).toEqual(["slot-AscendancyAlignFate"]);
  });

  it("names what a granted skill lacks", () => {
    const fits = assessAscendancyNodes(
      { tree, buildPlan: REFERENCE_BOW_BUILD, catalog },
      "Invoker",
    );
    const expression = fits.find(({ grantedSkills }) =>
      grantedSkills.some(({ name }) => name === "Elemental Expression"),
    )!;
    expect(expression.status).toBe("wouldFit");
    expect(expression.grantedSkills[0]).toMatchObject({
      isUseful: false,
      missing: { topics: ["skill.melee"] },
    });
  });

  it("rates every option, but no placeholder", () => {
    for (const { ascendancies } of dataset.classes) {
      for (const name of ascendancies) {
        const nodes = assessAscendancyNodes(
          { tree, buildPlan: REFERENCE_WOLF_BUILD, catalog },
          name,
        );
        expect(nodes.length, name).toBeGreaterThan(0);
        const keys = nodes.map(({ nodeId, choiceId }) => `${nodeId}:${choiceId}`);
        expect(new Set(keys).size, name).toBe(keys.length);
        for (const { nodeId, choiceId } of nodes) {
          const node = tree.getNodeById(nodeId)!;
          expect(node.ascendancyNotable, node.name).toBe(true);
          expect(choiceId !== undefined, node.name).toBe(node.choices !== undefined);
          expect(node.name).not.toMatch(/^Warband: /);
        }
      }
    }
  });

  it("uses the variants of Abyssal Lich and knows no made-up ascendancy", () => {
    const input = { tree, buildPlan: REFERENCE_WOLF_BUILD, catalog };
    // "Lose 5% of maximum Mana per Second", but not on Umbral Well in the same place.
    expect(rate("Lich")("Necromantic Conduit").verdict.drawbackStatIndexes).toEqual([1]);
    expect(rate("Abyssal Lich")("Necromantic Conduit").verdict.drawbackStatIndexes).toEqual([]);
    expect(assessAscendancyNodes(input, "Nobody")).toEqual([]);
  });
});
