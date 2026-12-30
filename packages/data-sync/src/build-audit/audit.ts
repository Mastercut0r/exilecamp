import { z } from "zod";
import {
  MECHANIC_TAGS, parseBuildPlanJson, PROFILE_FOCUS_STATUSES, PROFILE_PLAUSIBILITY_STATUSES,
} from "@poe2-planner/domain";
import { auditCase, catalogPatch, type AuditCase } from "./audit-case.js";
import { convertBuilds } from "./convert.js";
import { rankPlan, summarizeRanking } from "./ranking.js";
import { normalizedCaseSchema } from "./schema.js";

const { caseId } = normalizedCaseSchema.shape;
const count = z.int().nonnegative();
const expectation = z.strictObject({
  caseId,
  profileFocus: z.enum(PROFILE_FOCUS_STATUSES).optional(),
  boardFocus: z.enum(PROFILE_FOCUS_STATUSES).optional(),
  profilePlausibility: z.enum(PROFILE_PLAUSIBILITY_STATUSES).optional(),
  boardPlausibility: z.enum(PROFILE_PLAUSIBILITY_STATUSES).optional(),
  active: count.optional(), spirit: count.optional(), reserved: count.optional(),
  triggerSockets: count.optional(), rejectedSupports: count.optional(),
  combo: z.strictObject({ setup: z.int().positive(), payoff: z.int().positive(), mechanic: z.enum(MECHANIC_TAGS) }).optional(),
}).refine(row => Object.keys(row).length > 1);

function violations(row: AuditCase, expected: z.infer<typeof expectation> | undefined) {
  if (!expected) return [];
  const { combo } = expected;
  const { active, spirit, reserved, triggerSockets, combos } = row.macro;
  const actual = {
    profileFocus: row.profile?.focus, boardFocus: row.board?.focus,
    profilePlausibility: row.profile?.plausibility, boardPlausibility: row.board?.plausibility,
    active, spirit, reserved, triggerSockets,
    rejectedSupports: row.links.filter(l => l.kind === "supports" && l.compatible === false).length,
    combo: combo && combos.some(l => l.producerSlotId === "slot-" + combo.setup &&
      l.consumerSlotId === "slot-" + combo.payoff && l.mechanic === combo.mechanic) ? combo : null,
  };
  return (Object.keys(actual) as (keyof typeof actual)[]).flatMap(key =>
    expected[key] === undefined || actual[key] === expected[key] ? []
      : [{ key, expected: expected[key], actual: actual[key] ?? null }]);
}

function distribution(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Object.fromEntries([...counts].sort(([a], [b]) => a < b ? -1 : 1));
}

function summarize(rows: AuditCase[]) {
  const links = rows.flatMap(r => r.links);
  function coverage(kind: "supports" | "triggers") {
    const observed = links.filter(l => l.kind === kind);
    const rejected = observed.filter(l => l.compatible === false);
    return {
      total: observed.length, checked: observed.filter(l => l.compatible !== null).length,
      rejected: rejected.length, reasons: distribution(rejected.flatMap(l => [...l.reasons])),
    };
  }
  function statuses(key: "profile" | "board") {
    const assessed = rows.flatMap(r => r[key] ?? []);
    return {
      assessed: assessed.length, focus: distribution(assessed.map(v => v.focus)),
      plausibility: distribution(assessed.map(v => v.plausibility)),
    };
  }
  const unresolved = rows.flatMap(r => r.unresolved);
  return {
    mapping: distribution(rows.map(r => r.mapping)), patches: distribution(rows.map(r => r.patch)),
    trees: distribution(rows.map(r => r.tree)),
    gems: { total: rows.reduce((n, r) => n + r.sockets, 0), unresolved: unresolved.length,
      reasons: distribution(unresolved) },
    groups: { enabled: rows.reduce((n, r) => n + r.macro.groups, 0),
      lost: rows.reduce((n, r) => n + r.macro.lost.length, 0) },
    profile: statuses("profile"), board: statuses("board"),
    supports: coverage("supports"), triggers: coverage("triggers"),
  };
}

export function auditBuilds(input: unknown, edits?: unknown, expectations: unknown = []) {
  const { plans, report } = convertBuilds(input, edits);
  const checks = z.array(expectation).parse(expectations);
  const byId = new Map(checks.map(e => [e.caseId, e]));
  if (byId.size !== checks.length) throw new Error("Duplicate expectations");
  const ranked = new Map([...plans].map(([id, json]) => {
    const parsed = parseBuildPlanJson(json);
    if (!parsed.ok) throw new Error("Invalid plan");
    return [id, rankPlan(parsed.buildPlan)];
  }));
  const cases = report.results.map(result => {
    const row = auditCase(result, plans.get(result.input.caseId));
    // Positions only. Gem names stay in the converted plan.
    const ranking = (ranked.get(row.caseId) ?? []).map(({ slotId, role, offered, picks }) =>
      ({ slotId, role, offered: offered.length, ranks: picks.map(p => p.lineage ? null : p.rank) }));
    const expected = byId.get(row.caseId);
    byId.delete(row.caseId);
    return { ...row, ranking, violations: violations(row, expected) };
  });
  if (byId.size) throw new Error("Unknown case");
  const failed = (report.decoder?.results ?? []).flatMap(r => r.error ? [{ caseId: r.caseId, error: r.error }] : [])
    .sort((a, b) => a.caseId < b.caseId ? -1 : 1);
  const summary = {
    total: cases.length + failed.length, plans: plans.size, failed: failed.length,
    ...summarize(cases), ranking: summarizeRanking([...ranked].map(([id, slots]) => ({ caseId: id, slots }))),
    expectations: checks.reduce((n, e) => n + Object.keys(e).length - 1, 0),
    violations: cases.reduce((n, r) => n + r.violations.length, 0),
  };
  return { schemaVersion: 1, catalogPatch, summary, cases, failed };
}

type Report = ReturnType<typeof auditBuilds>;
const previousSchema = z.object({
  schemaVersion: z.literal(1), catalogPatch: z.string(),
  summary: z.object({ total: z.int().positive() }),
  cases: z.array(z.looseObject({ caseId, mapping: z.enum(["partial", "complete", "unmapped"]),
    macro: z.object({}).passthrough(), links: z.array(z.unknown()), violations: z.array(z.unknown()) })),
  failed: z.array(z.strictObject({ caseId, error: z.string() })),
});

export function compareAudits(report: Report, previous: unknown) {
  const old = previousSchema.parse(previous);
  const prior = new Map([...old.cases, ...old.failed].map(r => [r.caseId, r]));
  if (prior.size !== old.summary.total || prior.size !== old.cases.length + old.failed.length)
    throw new Error("Invalid previous counts");
  const changes: { caseId: string; fields: string[] }[] = [];
  for (const row of [...report.cases, ...report.failed]) {
    const before = prior.get(row.caseId);
    prior.delete(row.caseId);
    const fields = !before ? ["added"] : Object.entries(row).filter(([key, value]) =>
      JSON.stringify(value) !== JSON.stringify(Reflect.get(before, key))).map(([key]) => key);
    if (fields.length) changes.push({ caseId: row.caseId, fields });
  }
  for (const id of prior.keys()) changes.push({ caseId: id, fields: ["removed"] });
  return changes.sort((a, b) => a.caseId < b.caseId ? -1 : 1);
}

export function highlights(report: Report) {
  const notes = report.cases.flatMap(r => {
    const rejected = r.links.filter(l => l.compatible === false);
    const flags = [
      ...r.violations.map(v => v.key), ...new Set(rejected.flatMap(l => l.reasons)),
      ...(r.mapping === "complete" ? [] : [r.mapping]),
      ...(r.patch === "different" ? ["patch"] : []),
      ...(r.board?.findings.filter(f => ["gap", "mismatch"].includes(f.severity)).map(f => f.id) ?? []),
    ];
    return flags.length ? [{ caseId: r.caseId, flags: flags.slice(0, 4), priority: r.violations.length }] : [];
  });
  return [...report.failed, ...notes.sort((a, b) => b.priority - a.priority).map(({ caseId, flags }) =>
    ({ caseId, flags }))].slice(0, 10);
}
