import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

const usesJsdom = ({ moduleId }: TestSpecification) =>
  /^\uFEFF?\/\/ @vitest-environment jsdom/.test(readFileSync(moduleId, "utf8"));

/**
 * Vitest runs all files of one environment before the next. The jsdom files take longest, so
 * they go first. Otherwise a few of them keep running at the end while most workers are idle.
 */
class JsdomFirstSequencer extends BaseSequencer {
  override async sort(files: TestSpecification[]) {
    const sorted = await super.sort(files);
    return [
      ...sorted.filter(usesJsdom),
      ...sorted.filter((file) => !usesJsdom(file)),
    ];
  }
}

// One shared worker pool for all packages: faster than one Vitest run per package.
export default defineConfig({
  test: {
    projects: ["packages/*", "apps/*"],
    sequence: { sequencer: JsdomFirstSequencer },
  },
});
