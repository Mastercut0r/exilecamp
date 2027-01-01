import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serializeManifest } from "./schema.js";

export interface CliIo {
  readonly stdout: (chunk: string) => void;
  readonly stderr: (chunk: string) => void;
}

const defaultIo: CliIo = {
  stdout: (chunk) => process.stdout.write(chunk),
  stderr: (chunk) => process.stderr.write(chunk),
};

export async function runSchemaCli(
  args: readonly string[],
  io: CliIo = defaultIo,
): Promise<number> {
  if (args.length !== 1) {
    io.stderr("Usage: tsx src/build-audit/cli.ts <manifest.json>\n");
    return 2;
  }
  let raw: string;
  try {
    raw = await readFile(args[0]!, "utf8");
  } catch {
    io.stderr("Cannot read manifest.\n");
    return 3;
  }
  try {
    io.stdout(serializeManifest(JSON.parse(raw)));
    return 0;
  } catch {
    // JSON and Zod diagnostics may contain sensitive input or field names.
    io.stderr("Invalid build sample manifest.\n");
    return 4;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = await runSchemaCli(process.argv.slice(2));
}
