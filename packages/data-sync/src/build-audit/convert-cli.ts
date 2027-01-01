import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { convertBuilds } from "./convert.js";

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

export async function runConvertCli(
  args: readonly string[],
  io: CliIo = defaultIo,
): Promise<number> {
  const [input, output, edits] = args;
  if (!input || !output || args.length > 3) {
    io.stderr("Usage: pnpm builds:convert <snapshot-or-manifest.json> <new-directory> [overrides.json]\n");
    return 2;
  }
  try {
    const { plans, report } = convertBuilds(await readJson(input), edits && await readJson(edits));
    const dir = resolve(root, output);
    await mkdir(resolve(dir, ".."), { recursive: true });
    await mkdir(dir);
    for (const [id, json] of plans) await writeFile(join(dir, id + ".json"), json + "\n", { flag: "wx" });
    await writeFile(join(dir, "report.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
    const total = report.decoder?.results.length ?? report.results.length;
    const complete = report.results.filter(result => result.status === "complete").length;
    io.stdout(JSON.stringify({ total, plans: plans.size, complete, partial: plans.size - complete, skipped: total - plans.size }) + "\n");
    return plans.size === total ? 0 : 5;
  } catch {
    io.stderr("Conversion failed. Check input, overrides and unused output directory.\n");
    return 1;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = await runConvertCli(process.argv.slice(2));
}
