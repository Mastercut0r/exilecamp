import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { auditBuilds, compareAudits, highlights } from "./audit.js";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

export interface CliIo {
  readonly stdout: (chunk: string) => void;
  readonly stderr: (chunk: string) => void;
}

const defaultIo: CliIo = {
  stdout: (chunk) => process.stdout.write(chunk),
  stderr: (chunk) => process.stderr.write(chunk),
};

async function readJson(path: string): Promise<unknown> {
  const file = resolve(root, path);
  const info = await stat(file);
  if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new Error();
  return JSON.parse(await readFile(file, "utf8"));
}

async function runParsed(args: readonly string[], io: CliIo): Promise<number> {
  const { positionals, values } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      overrides: { type: "string" }, expect: { type: "string" },
      case: { type: "string" }, previous: { type: "string" },
    },
  });
  const [input, output] = positionals;
  if (!input || !output || positionals.length !== 2 || Object.values(values).includes("")) {
    io.stderr("Usage: pnpm builds:audit <snapshot-or-manifest.json> <new-report.json> [--overrides file] [--expect file] [--previous file] [--case case-000001]\n");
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
  io.stdout(JSON.stringify(report.summary) + "\n");
  if (detail) io.stdout(JSON.stringify(detail) + "\n");
  else if (changes) io.stdout(JSON.stringify({ changed: changes.length, sample: changes.slice(0, 10) }) + "\n");
  else io.stdout(JSON.stringify(highlights(report)) + "\n");
  if (report.summary.plans !== report.summary.total) return 5;
  return report.summary.violations ? 6 : 0;
}

export async function runAuditCli(
  args: readonly string[],
  io: CliIo = defaultIo,
): Promise<number> {
  try {
    return await runParsed(args, io);
  } catch {
    io.stderr("Audit failed. Check input, options and unused report path.\n");
    return 1;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = await runAuditCli(process.argv.slice(2));
}
