import { readFile } from "node:fs/promises";
import { serializeManifest } from "./schema.js";

async function main(args: string[]): Promise<number> {
  if (args.length !== 1) {
    console.error("Usage: tsx src/build-audit/cli.ts <manifest.json>");
    return 2;
  }
  let raw: string;
  try {
    raw = await readFile(args[0]!, "utf8");
  } catch {
    console.error("Cannot read manifest.");
    return 3;
  }
  try {
    process.stdout.write(serializeManifest(JSON.parse(raw)));
    return 0;
  } catch {
    // JSON and Zod diagnostics may contain sensitive input or field names.
    console.error("Invalid build sample manifest.");
    return 4;
  }
}

process.exitCode = await main(process.argv.slice(2));
