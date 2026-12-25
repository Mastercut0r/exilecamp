import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { normalizedCaseSchema } from "./schema.js";
import { download, FetchFailure, maxBytes } from "./snapshot-http.js";

const { league, patch, snapshot } = normalizedCaseSchema.shape;
const query = z.object({
  source: z.enum(["local", "https"]),
  league,
  patch: patch.default("unknown"),
  snapshot,
  limit: z.coerce.number().int().min(1).max(1000),
  offline: z.boolean().default(false),
  file: z.string().min(1).optional(),
});
type Query = z.infer<typeof query>;

const envelope = z.object({
  league: league.optional(),
  patch: patch.optional(),
  snapshot_version: z.string().regex(/^\d{4}-\d{8}-\d{5}$/).optional(),
  scraped_at: z.iso.datetime({ offset: true }).optional(),
  roster_size: z.int().nonnegative().optional(),
  builds: z.array(z.unknown()),
});
const entry = z.object({ pob_export: z.string() });
const exportCode = z.string().min(8).max(1024 * 1024).regex(/^[A-Za-z0-9_-]+={0,2}$/)
  .refine((value) => value.length % 4 !== 1 && (!value.endsWith("=") || value.length % 4 === 0));
const summary = z.strictObject({
  schemaVersion: z.literal(1),
  source: query.shape.source, league, patch, snapshot, limit: query.shape.limit,
  version: envelope.shape.snapshot_version.unwrap().nullable(),
  population: z.int().nonnegative().nullable(),
  format: z.enum(["codes", "builds"]),
  selection: z.literal("first unique base64url exports in input order"),
  available: z.int().nonnegative(), invalid: z.int().nonnegative(),
  duplicates: z.int().nonnegative(), selected: z.int().nonnegative(),
});

function select(raw: string, q: Query) {
  const text = raw.trim();
  const json = text.startsWith("{") || text.startsWith("[");
  let rows: unknown[];
  let version = null;
  let population = null;
  if (json) {
    let data;
    try {
      data = envelope.parse(JSON.parse(text));
    } catch {
      throw new FetchFailure("Invalid snapshot JSON. Expected builds[].pob_export.");
    }
    if ((data.league && data.league !== q.league) || (data.patch && data.patch !== q.patch) ||
        (data.scraped_at && Date.parse(data.scraped_at) !== Date.parse(q.snapshot))) {
      throw new FetchFailure("Snapshot metadata mismatch. Check league, patch and snapshot.");
    }
    rows = data.builds;
    version = data.snapshot_version ?? null;
    population = data.roster_size ?? null;
  } else {
    rows = text.split(/\r?\n/).filter((line) => line.trim());
  }

  const codes = new Set<string>();
  let invalid = 0;
  let duplicates = 0;
  for (const row of rows) {
    const candidate = json ? entry.safeParse(row).data?.pob_export : row;
    const parsed = exportCode.safeParse(typeof candidate === "string" ? candidate.trim() : null);
    if (!parsed.success) {
      invalid++;
      continue;
    }
    const code = parsed.data.replace(/=+$/, "");
    if (codes.has(code)) duplicates++;
    else codes.add(code);
  }
  const { source, league, patch, snapshot, limit } = q;
  const cases = [...codes].slice(0, limit).map((code, index) => ({
    schemaVersion: 1, caseId: "case-" + String(index + 1).padStart(6, "0"),
    source: "local", league, patch, snapshot, code,
  }));
  const report = summary.parse({
    schemaVersion: 1, source, league, patch, snapshot, limit, version, population,
    format: json ? "builds" : "codes", selection: "first unique base64url exports in input order",
    available: rows.length, invalid, duplicates, selected: cases.length,
  });
  return { report, cases };
}

async function read(path: string) {
  const info = await stat(path);
  if (!info.isFile() || info.size > maxBytes) throw new FetchFailure("Expected a file of at most 16 MiB.");
  return readFile(path, "utf8");
}

export async function fetchBuilds(args: string[], root: string, remote?: string, request = fetch) {
  const { values } = parseArgs({ args, options: {
    source: { type: "string" }, league: { type: "string" }, patch: { type: "string" },
    snapshot: { type: "string" }, limit: { type: "string" }, file: { type: "string" },
    offline: { type: "boolean" },
  } });
  if (values.source === "poe.ninja") {
    throw new FetchFailure("poe.ninja forbids third-party build index, selection and character requests. Use --source local.");
  }
  const parsed = query.safeParse(values);
  if (!parsed.success || (parsed.data.source === "https" && parsed.data.file)) {
    throw new FetchFailure("Expected --source local|https --league NAME --snapshot UTC --limit 1..1000 [--patch VERSION] [--file PATH] [--offline]");
  }
  const q = parsed.data;
  const key = [q.source, q.league.replaceAll(" ", "-"), q.patch, q.snapshot.replaceAll(":", ""), q.limit].join("_");
  const dir = join(root, key);
  const manifest = join(dir, "manifest.json");
  const output = join(dir, "snapshot.json");
  const cached = await readFile(manifest, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (cached !== null) {
    const report = summary.parse(JSON.parse(cached));
    const data = z.strictObject({
      schemaVersion: z.literal(1),
      cases: z.array(z.strictObject({
        schemaVersion: z.literal(1), caseId: normalizedCaseSchema.shape.caseId,
        source: z.literal("local"), league, patch, snapshot, code: exportCode,
      })).min(1).max(q.limit),
    }).parse(JSON.parse(await readFile(output, "utf8")));
    if (data.cases.length !== report.selected ||
        data.cases.some((item, i) => item.caseId !== "case-" + String(i + 1).padStart(6, "0") ||
          item.snapshot !== q.snapshot || item.league !== q.league || item.patch !== q.patch) ||
        report.snapshot !== q.snapshot || report.league !== q.league || report.source !== q.source ||
        report.limit !== q.limit || report.patch !== q.patch) throw new FetchFailure("Invalid cache.");
    if (q.file) {
      const current = select(await read(q.file), q);
      if (JSON.stringify(current.report) !== JSON.stringify(report) ||
          JSON.stringify(current.cases) !== JSON.stringify(data.cases)) {
        throw new FetchFailure("Snapshot already exists with different data.");
      }
    }
    return { ...report, cacheHit: true };
  }

  let raw: string;
  if (q.source === "local") {
    if (!q.file) throw new FetchFailure("Snapshot missing. Supply --file for local import.");
    raw = await read(q.file);
  } else {
    if (q.offline) throw new FetchFailure("Offline snapshot missing.");
    if (!remote) throw new FetchFailure("Set BUILD_SNAPSHOT_URL to an authorized HTTPS snapshot.");
    raw = await download(new URL(remote), request);
  }
  const { report, cases } = select(raw, q);
  if (!cases.length) throw new FetchFailure("No usable exports. Invalid entries: " + report.invalid);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const temporary = await mkdtemp(join(root, ".import-"));
  try {
    const options = { mode: 0o600 };
    await writeFile(join(temporary, "snapshot.json"), JSON.stringify({ schemaVersion: 1, cases }, null, 2) + "\n", options);
    await writeFile(join(temporary, "manifest.json"), JSON.stringify(report, null, 2) + "\n", options);
    await rename(temporary, dir);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  return { ...report, cacheHit: false };
}
