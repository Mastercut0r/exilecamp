import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { auditBuilds, compareAudits, highlights } from "./audit.js";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

async function readJson(path: string): Promise<unknown> {
  const file = resolve(root, path);
  const info = await stat(file);
  if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new Error();
  return JSON.parse(await readFile(file, "utf8"));
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      overrides: { type: "string" }, expect: { type: "string" },
      case: { type: "string" }, previous: { type: "string" },
    },
  });
  const [input, output] = positionals;
  if (!input || !output || positionals.length !== 2 || Object.values(values).includes("")) {
    console.error("Usage: pnpm builds:audit <snapshot-or-manifest.json> <new-report.json> [--overrides file] [--expect file] [--previous file] [--case case-000001]");
    return 2;
  }
  const report = auditBuilds(await readJson(input), values.overrides && await readJson(values.overrides),
    values.expect && await readJson(values.expect));
  const changes = values.previous ? compareAudits(report, await readJson(values.previous)) : undefined;
  const detail = [...report.cases, ...report.failed].find(r => r.caseId === values.case);
  if (values.case && !detail) throw new Error();
  const file = resolve(root, output);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ ...report, changes }, null, 2) + "\n", { flag: "wx" });
  console.log(JSON.stringify(report.summary));
  if (detail) console.log(JSON.stringify(detail));
  else if (changes) console.log(JSON.stringify({ changed: changes.length, sample: changes.slice(0, 10) }));
  else console.log(JSON.stringify(highlights(report)));
  if (report.summary.plans !== report.summary.total) return 5;
  return report.summary.violations ? 6 : 0;
}

try {
  process.exitCode = await main();
} catch {
  console.error("Audit failed. Check input, options and unused report path.");
  process.exitCode = 1;
}
