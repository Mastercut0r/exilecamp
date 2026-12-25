import { inflateSync } from "node:zlib";
import { z } from "zod";
import { counters, mapGroups } from "./pob-catalog.js";
import { parsePobXml } from "./pob-xml.js";
import { normalizedCaseSchema, type NormalizedCase } from "./schema.js";

const { schemaVersion, caseId, source, league, patch, snapshot } = normalizedCaseSchema.shape;
const input = z.strictObject({
  schemaVersion,
  cases: z.array(z.strictObject({ schemaVersion, caseId, source, league, patch, snapshot, code: z.string() })).min(1),
}).refine(({ cases }) => new Set(cases.map(item => item.caseId)).size === cases.length);

const maxCode = 1024 * 1024;
const maxOutputLength = 4 * 1024 * 1024;

function decode({ code, ...metadata }: z.infer<typeof input>["cases"][number]) {
  if (code.length > maxCode) return { error: "code-limit" };
  if (!/^[\w-]+={0,2}$/.test(code)) return { error: "base64url" };
  const compressed = Buffer.from(code, "base64url");
  if (compressed.toString("base64url") !== code.replace(/=+$/, "") ||
      (code.endsWith("=") && code.length % 4)) return { error: "base64url" };

  let xml: Buffer;
  try {
    const result = inflateSync(compressed, { maxOutputLength, info: true }) as unknown as {
      buffer: Buffer; engine: { bytesWritten: number };
    };
    if (result.engine.bytesWritten !== compressed.length) return { error: "zlib" };
    xml = result.buffer;
  } catch (error) {
    return { error: (error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE" ? "xml-limit" : "zlib" };
  }

  try {
    const { groups, ...character } = parsePobXml(new TextDecoder("utf-8", { fatal: true }).decode(xml));
    if (!groups.length) return { error: "no-selected-groups" };
    const mapped = mapGroups(groups);
    const parsed = normalizedCaseSchema.safeParse({
      ...metadata,
      observed: { ...character, groups: mapped.groups },
      derived: { unresolved: mapped.unresolved },
    });
    if (!parsed.success) return { error: "invalid-observation" };
    return { value: parsed.data, counts: mapped.counts };
  } catch {
    return { error: "invalid-xml" };
  }
}

export function decodeSnapshot(raw: unknown) {
  const validated = input.safeParse(raw);
  if (!validated.success) throw new Error("Invalid snapshot");
  const cases: NormalizedCase[] = [];
  const totals = counters();
  const results = validated.data.cases.map(item => {
    const result = decode(item);
    if (!result.value) return { caseId: item.caseId, error: result.error };
    cases.push(result.value);
    const { counts } = result;
    for (const kind of ["skills", "supports"] as const) {
      totals[kind].matched += counts[kind].matched;
      totals[kind].total += counts[kind].total;
    }
    totals.unclassified += counts.unclassified;
    totals.unknown += counts.unknown;
    totals.ambiguous += counts.ambiguous;
    return { caseId: item.caseId, counts };
  });
  return { cases, report: { results, totals } };
}
