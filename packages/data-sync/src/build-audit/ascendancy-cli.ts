import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildPassiveTreeIndex,
  parseBuildPlanJson,
  selectProfilePassives,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
  type GeneratedTreeDataset,
} from "@poe2-planner/domain";
import { measureAscendancySuggestions } from "./ascendancy.js";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

async function readGenerated<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(join(root, "data/generated", name), "utf8")) as T;
}

async function main(args: string[]) {
  const [input] = args;
  if (!input || args.length !== 1) {
    console.error("Usage: pnpm builds:ascendancy <directory of builds:convert>");
    return 2;
  }
  try {
    const dir = resolve(root, input);
    const files = (await readdir(dir)).filter((name) => /^case-\d{6}\.json$/.test(name)).sort();
    if (files.length === 0) throw new Error();
    const plans = await Promise.all(
      files.map(async (name) => {
        const result = parseBuildPlanJson(await readFile(join(dir, name), "utf8"));
        if (!result.ok) throw new Error();
        return result.buildPlan;
      }),
    );
    const [tree, { skills }, { supports }] = await Promise.all([
      readGenerated<GeneratedTreeDataset>("tree.json"),
      readGenerated<GeneratedSkillsDataset>("skills.json"),
      readGenerated<GeneratedSupportsDataset>("supports.json"),
    ]);
    console.log(
      JSON.stringify(
        measureAscendancySuggestions(plans, buildPassiveTreeIndex(tree), {
          skills,
          supports,
          passives: selectProfilePassives(tree.nodes),
        }),
        null,
        2,
      ),
    );
    return 0;
  } catch {
    // Details may contain sensitive input.
    console.error("Measurement failed. Check the directory.");
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
