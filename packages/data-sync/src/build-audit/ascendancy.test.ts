import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  buildPassiveTreeIndex,
  createEmptyBuildPlan,
  type BuildPlan,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
  type GeneratedTreeDataset,
} from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../config.js";
import { measureAscendancySuggestions } from "./ascendancy.js";

async function readGenerated<T>(fileName: string): Promise<T> {
  const file = path.join(REPO_ROOT, "data", "generated", fileName);
  return JSON.parse(await readFile(file, "utf8")) as T;
}

const plan = (
  ascendancyName: string,
  skillIds: readonly string[],
  className = "Druid",
): BuildPlan => {
  const empty = createEmptyBuildPlan({ id: "sample", name: "Sample", className });
  return {
    ...empty,
    meta: { ...empty.meta, ascendancyName },
    skillSlots: skillIds.map((skillId) => ({
      id: `slot-${skillId}`,
      role: "payoff",
      skillId,
      variants: [],
    })),
  };
};

describe("measureAscendancySuggestions", () => {
  it("counts hits against random picks and hides skills that give the answer away", async () => {
    const tree = buildPassiveTreeIndex(await readGenerated<GeneratedTreeDataset>("tree.json"));
    const { skills } = await readGenerated<GeneratedSkillsDataset>("skills.json");
    const { supports } = await readGenerated<GeneratedSupportsDataset>("supports.json");
    const slams = ["Earthquake", "Sunder"];
    const wolf = ["WolfShred", "WolfPounce"];
    const result = measureAscendancySuggestions(
      [
        plan("Titan", slams, "Warrior"),
        plan("Warbringer", slams, "Warrior"),
        // Without the granted skill the planner suggests Shaman.
        plan("Oracle", [...wolf, "AscendancyAlignFate"]),
        // Nothing deals damage, so the planner makes no suggestion.
        plan("Oracle", ["Despair"]),
        // Not measurable
        plan("Nobody", wolf),
      ],
      tree,
      { skills, supports },
    );
    expect(result).toMatchObject({ builds: 4, random: 1.67 });
    expect(result.withoutGranted).toMatchObject({
      sole: 1,
      expected: 1,
      suggested: 3,
      silent: 1,
      random: 1.17,
      needed: 3,
    });
    expect(result.withGranted).toMatchObject({ sole: 2, suggested: 3, silent: 1 });
  });
});
