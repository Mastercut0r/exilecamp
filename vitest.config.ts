import { existsSync, readdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  configDefaults,
  defineConfig,
  type TestProjectConfiguration,
} from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));
const JSDOM_DIRECTIVE_PATTERN = /^\uFEFF?\/\/ @vitest-environment jsdom/;
const MODULE_MOCK_PATTERN = /\bvi\.(?:mock|doMock|resetModules)\s*\(/;

interface TestFileMeta {
  readonly jsdom: boolean;
  readonly isolated: boolean;
  readonly lines: number;
}

const testFileMetaCache = new Map<string, TestFileMeta>();

function getTestFileMeta(filePath: string): TestFileMeta {
  const cached = testFileMetaCache.get(filePath);
  if (cached) return cached;

  const content = readFileSync(filePath, "utf8");
  const meta: TestFileMeta = {
    jsdom: JSDOM_DIRECTIVE_PATTERN.test(content),
    isolated: MODULE_MOCK_PATTERN.test(content),
    lines: content.split("\n").length,
  };
  testFileMetaCache.set(filePath, meta);
  return meta;
}

const usesJsdom = ({ moduleId }: TestSpecification) =>
  getTestFileMeta(moduleId).jsdom;

function estimateFileWeight(meta: TestFileMeta): number {
  const factor = meta.isolated ? 10 : meta.jsdom ? 1.5 : 1;
  return meta.lines * factor;
}

function partitionTestFiles(packageDir: string): {
  isolated: string[];
  shared: string[];
} {
  const srcDir = join(ROOT_DIR, packageDir, "src");
  if (!existsSync(srcDir)) return { isolated: [], shared: [] };

  const isolated: string[] = [];
  const shared: string[] = [];
  const walk = (dir: string, relativePrefix: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      const relativePath = posix.join(relativePrefix, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, relativePath);
      } else if (entry.isFile() && /\.test\.tsx?$/.test(entry.name)) {
        if (getTestFileMeta(fullPath).isolated) {
          isolated.push(relativePath);
        } else {
          shared.push(relativePath);
        }
      }
    }
  };

  walk(srcDir, "src");
  isolated.sort();
  shared.sort();
  return { isolated, shared };
}

function buildWorkspaceProjects(
  workspaceRoots: readonly string[],
): TestProjectConfiguration[] {
  const projects: TestProjectConfiguration[] = [];

  for (const workspaceRoot of workspaceRoots) {
    const absWorkspaceRoot = join(ROOT_DIR, workspaceRoot);
    if (!existsSync(absWorkspaceRoot)) continue;
    const packageDirs = readdirSync(absWorkspaceRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => posix.join(workspaceRoot, entry.name))
      .sort();

    for (const packageDir of packageDirs) {
      const configPath = `${packageDir}/vitest.config.ts`;
      const packageJsonPath = `${packageDir}/package.json`;
      if (
        !existsSync(join(ROOT_DIR, configPath)) ||
        !existsSync(join(ROOT_DIR, packageJsonPath))
      ) {
        continue;
      }

      const packageJson = JSON.parse(
        readFileSync(join(ROOT_DIR, packageJsonPath), "utf8"),
      ) as {
        name?: string;
      };
      const projectName = packageJson.name ?? packageDir;
      const { isolated, shared } = partitionTestFiles(packageDir);

      if (isolated.length === 0) {
        projects.push({
          extends: `./${configPath}`,
          root: packageDir,
          test: {
            name: projectName,
            isolate: false,
          },
        });
        continue;
      }

      // Vitest merges `include` arrays when extending a config, so partition via `exclude`.
      if (shared.length > 0) {
        projects.push({
          extends: `./${configPath}`,
          root: packageDir,
          test: {
            name: projectName,
            isolate: false,
            exclude: [...configDefaults.exclude, ...isolated],
          },
        });
      }

      projects.push({
        extends: `./${configPath}`,
        root: packageDir,
        test: {
          name: `${projectName} (isolated)`,
          isolate: true,
          exclude: [...configDefaults.exclude, ...shared],
        },
      });
    }
  }

  return projects;
}

/**
 * Vitest runs all files of one environment before the next. The jsdom files take longest, so
 * they go first. Otherwise a few of them keep running at the end while most workers are idle.
 *
 * With root `isolate: false`, Vitest recycles workers between `(project, environment)` groups.
 * Sharding whole groups by estimated weight keeps each shard's workers warm with minimal
 * group barriers while still guaranteeing a deterministic partition across all shards.
 */
class JsdomFirstSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]) {
    const shard = this.ctx.config.shard;
    if (!shard) return files;

    const { index, count } = shard;
    type WeightedFile = {
      spec: TestSpecification;
      weight: number;
      relPath: string;
    };
    type FileGroup = {
      key: string;
      files: WeightedFile[];
      weight: number;
    };

    const groupsByKey = new Map<string, FileGroup>();
    for (const spec of files) {
      const meta = getTestFileMeta(spec.moduleId);
      const key = `${spec.project.name}\0${meta.jsdom ? "jsdom" : "node"}`;
      const relPath = relative(this.ctx.config.root, spec.moduleId).replace(
        /\\/g,
        "/",
      );
      const weight = estimateFileWeight(meta);
      let group = groupsByKey.get(key);
      if (!group) {
        group = { key, files: [], weight: 0 };
        groupsByKey.set(key, group);
      }
      group.files.push({ spec, weight, relPath });
      group.weight += weight;
    }

    const groups = [...groupsByKey.values()];
    for (const group of groups) {
      group.files.sort((a, b) =>
        a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0,
      );
    }

    // If more shards than groups are requested, split the heaviest splittable group in two.
    while (groups.length < count) {
      const splittable = groups
        .filter((group) => group.files.length > 1)
        .sort(
          (a, b) =>
            b.weight - a.weight || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
        );
      const heaviest = splittable[0];
      if (!heaviest) break;

      const left: WeightedFile[] = [];
      const right: WeightedFile[] = [];
      heaviest.files.forEach((item, pos) => {
        (pos % 2 === 0 ? left : right).push(item);
      });
      const idx = groups.indexOf(heaviest);
      groups.splice(
        idx,
        1,
        {
          key: `${heaviest.key}#0`,
          files: left,
          weight: left.reduce((sum, item) => sum + item.weight, 0),
        },
        {
          key: `${heaviest.key}#1`,
          files: right,
          weight: right.reduce((sum, item) => sum + item.weight, 0),
        },
      );
    }

    groups.sort(
      (a, b) =>
        b.weight - a.weight || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
    );

    const buckets = Array.from({ length: count }, (_, i) => ({
      shardIndex: i,
      weight: 0,
      specs: [] as TestSpecification[],
    }));

    for (const group of groups) {
      buckets.sort(
        (a, b) => a.weight - b.weight || a.shardIndex - b.shardIndex,
      );
      const target = buckets[0]!;
      target.weight += group.weight;
      target.specs.push(...group.files.map((item) => item.spec));
    }

    return buckets.find((bucket) => bucket.shardIndex === index - 1)?.specs ?? [];
  }

  override async sort(files: TestSpecification[]) {
    // On cold CI runners without Vitest cache, super.sort preserves input order; pre-sorting
    // larger files first starts long suites early inside each project/environment group.
    const bySize = [...files].sort(
      (a, b) =>
        getTestFileMeta(b.moduleId).lines - getTestFileMeta(a.moduleId).lines,
    );
    const sorted = await super.sort(bySize);
    return [
      ...sorted.filter(usesJsdom),
      ...sorted.filter((file) => !usesJsdom(file)),
    ];
  }
}

// One shared worker pool for all packages: faster than one Vitest run per package.
// Root isolate: false keeps workers warm across non-mocked files while isolated projects reset
// their module cache per file and get fresh recycled workers between project groups.
export default defineConfig({
  test: {
    maxWorkers: availableParallelism(),
    isolate: false,
    projects: buildWorkspaceProjects(["packages", "apps"]),
    sequence: { sequencer: JsdomFirstSequencer },
  },
});
