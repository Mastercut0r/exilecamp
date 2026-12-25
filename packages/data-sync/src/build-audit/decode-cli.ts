import { readFile, stat } from "node:fs/promises";
import { decodeSnapshot } from "./decode.js";
import { serializeManifest } from "./schema.js";

async function main(args: string[]) {
  if (args.length !== 1) {
    console.error("Usage: tsx src/build-audit/decode-cli.ts <snapshot.json>");
    return 2;
  }
  let raw: string;
  try {
    const file = args[0]!;
    const info = await stat(file);
    if (!info.isFile() || info.size > 64 * 1024 * 1024) throw new Error();
    raw = await readFile(file, "utf8");
  } catch {
    console.error("Unreadable or oversized snapshot.");
    return 3;
  }
  try {
    const { cases, report } = decodeSnapshot(JSON.parse(raw));
    console.error(JSON.stringify(report));
    if (cases.length) process.stdout.write(serializeManifest({ schemaVersion: 1, cases }));
    return cases.length === report.results.length ? 0 : 5;
  } catch {
    console.error("Invalid snapshot.");
    return 4;
  }
}

process.exitCode = await main(process.argv.slice(2));
