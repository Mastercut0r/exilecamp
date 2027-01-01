import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeSnapshot } from "./decode.js";
import { serializeManifest } from "./schema.js";

export interface CliIo {
  readonly stdout: (chunk: string) => void;
  readonly stderr: (chunk: string) => void;
}

const defaultIo: CliIo = {
  stdout: (chunk) => process.stdout.write(chunk),
  stderr: (chunk) => process.stderr.write(chunk),
};

export async function runDecodeCli(
  args: readonly string[],
  io: CliIo = defaultIo,
): Promise<number> {
  if (args.length !== 1) {
    io.stderr("Usage: tsx src/build-audit/decode-cli.ts <snapshot.json>\n");
    return 2;
  }
  let raw: string;
  try {
    const file = args[0]!;
    const info = await stat(file);
    if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new Error();
    raw = await readFile(file, "utf8");
  } catch {
    io.stderr("Unreadable or oversized snapshot.\n");
    return 3;
  }
  try {
    const { cases, report } = decodeSnapshot(JSON.parse(raw));
    io.stderr(JSON.stringify(report) + "\n");
    if (cases.length) io.stdout(serializeManifest({ schemaVersion: 1, cases }));
    return cases.length === report.results.length ? 0 : 5;
  } catch {
    io.stderr("Invalid snapshot.\n");
    return 4;
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = await runDecodeCli(process.argv.slice(2));
}
