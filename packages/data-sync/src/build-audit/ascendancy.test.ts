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

const plan = (ascendancyName: string, skillIds: readonly string[]): BuildPlan => {
  const empty = createEmptyBuildPlan({ id: "sample", name: "Sample", className: "Druid" });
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
    const wolf = ["WolfShred", "WolfPounce"];
    const result = measureAscendancySuggestions(
      [
        plan("Shaman", wolf),
        plan("Oracle", [...wolf, "AscendancyAlignFate", "AscendancyMomentOfVulnerability"]),
        // Not measurable
        plan("Nobody", wolf),
      ],
      tree,
      { skills, supports },
    );
    expect(result).toMatchObject({ builds: 2, random: 1 });
    // Both plans look the same now, so exactly one of two played ascendancies is named.
    expect(result.withoutGranted.expected).toBe(1);
    expect(result.withGranted.expected).toBeGreaterThan(1);
  });
});
