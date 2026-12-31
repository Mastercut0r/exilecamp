import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { auditBuilds, compareAudits, highlights } from "./audit.js";
import sample from "./fixtures/sample.json";
import { sampleManifestSchema } from "./schema.js";

// `--import tsx` is resolved from the working directory.
const packageDir = fileURLToPath(new URL("../..", import.meta.url));

function fixture() {
  const manifest = sampleManifestSchema.parse(sample);
  const first = manifest.cases[0]!;
  return { manifest, first, group: first.observed.groups[0]!, trigger: manifest.cases[1]!.observed.groups[0]! };
}

const caseId = "case-000001";

describe("offline build audit", () => {
  it("checks both coach contexts, mapping, spirit and triggers without leaking plans", () => {
    const report = auditBuilds(sample, [{ caseId, focusTags: ["Ranged", "Lightning"] }], [
      { caseId, active: 1, rejectedSupports: 0 }, { caseId: "case-000002", spirit: 1, triggerSockets: 1 },
    ]);
    expect(report.summary).toMatchObject({
      total: 2, plans: 2, mapping: { complete: 1, partial: 1 }, expectations: 4, violations: 0,
      gems: { total: 5, unresolved: 1 }, supports: { checked: 1, rejected: 0 }, triggers: { checked: 1 },
    });
    expect(report.cases[0]).toMatchObject({ tree: "used", profile: { focus: "focused" }, board: { focus: "focused" } });
    expect(report.cases[0]?.profile?.findings).toContainEqual(expect.objectContaining({ source: "catalogOption" }));
    expect(report.cases[0]?.board?.findings).toContainEqual(expect.objectContaining({
      source: "activeBuild", activeSlots: ["slot-1"],
    }));
    expect(report.cases[1]?.macro.reserved).toBe(100);
    expect(JSON.stringify(report)).not.toMatch(/treeNodeIds|50459|LightningArrow|observed|focusTags|snapshot/);
  });

  it("reports the rank of socketed supports per role without naming gems", () => {
    const { ranking } = auditBuilds(sample).summary;
    const [row] = auditBuilds(sample).cases;
    expect(row?.ranking).toEqual([{ slotId: "slot-1", role: "clear", offered: expect.any(Number), ranks: [expect.any(Number)] }]);
    const { offered, ranks } = row!.ranking[0]!;
    expect(ranking).toMatchObject({
      lineage: 0, notOffered: 0, all: { supports: 1, ranking: { medianRank: ranks[0] } },
      roles: { clear: { supports: 1 } }, deviations: [{ caseId, slotId: "slot-1", support: 1, rank: ranks[0], offered }],
    });
  });

  it("counts lost groups and uncheckable links separately from rejection", () => {
    const { manifest, first, group } = fixture();
    group.gems[0] = { enabled: true, socket: 1 };
    first.derived.unresolved.push({ groupId: 1, socket: 1, reason: "unknown" });
    const report = auditBuilds(manifest);
    expect(report.summary).toMatchObject({ plans: 1, groups: { enabled: 2, lost: 1 },
      supports: { total: 1, checked: 0, rejected: 0 } });
    expect(report.cases[0]).toMatchObject({ mapping: "unmapped", board: null, macro: { lost: [1] } });
  });

  it("keeps rejected observations, distinguishes patch drift and requires explicit expectations", () => {
    const { manifest, first, group } = fixture();
    first.patch = "0.4";
    group.gems[1] = { enabled: true, socket: 2, id: "ControlledDestructionSupport" };
    const report = auditBuilds(manifest);
    expect(report.summary).toMatchObject({ violations: 0, patches: { different: 1 },
      supports: { checked: 1, rejected: 1 } });
    expect(report.cases[0]?.tree).toBe("unverified-patch");
    expect(report.cases[0]?.links[0]?.reasons.length).toBeGreaterThan(0);
    expect(auditBuilds(manifest, [], [{ caseId, rejectedSupports: 0 }]).cases[0]?.violations)
      .toEqual([{ key: "rejectedSupports", expected: 0, actual: 1 }]);
  });

  it("checks supports on embedded spells and detects duplicate trigger sockets", () => {
    const { manifest, trigger } = fixture();
    trigger.gems.push({ socket: 3, enabled: true, id: "ControlledDestructionSupport" },
      { socket: 4, enabled: true, id: "Arc" });
    trigger.links.push({ kind: "supports", from: 3, to: 1 }, { kind: "triggers", from: 1, to: 4 });
    expect(auditBuilds(manifest).summary).toMatchObject({
      supports: { checked: 2, rejected: 0 }, triggers: { checked: 2, rejected: 1, reasons: { alreadySocketed: 1 } },
    });
  });

  it("checks directed setup/payoff evidence only on request", () => {
    const { manifest, first } = fixture();
    first.observed.groups = ["ArmourBreaker", "HighVelocityRounds"].map((id, i) => ({
      groupId: i + 1, enabled: true, gems: [{ id, enabled: true, socket: 1 }], links: [],
    }));
    const combo = { setup: 1, payoff: 2, mechanic: "ArmourBreak" };
    expect(auditBuilds(manifest, [], [{ caseId, combo }]).summary.violations).toBe(0);
    expect(auditBuilds(sample).summary.violations).toBe(0);
    expect(auditBuilds(sample, [], [{ caseId, combo }]).summary.violations).toBe(1);
  });

  it("orders cases, compares serialized reports and limits console notes", () => {
    const { manifest, first } = fixture();
    const previous = JSON.parse(JSON.stringify(auditBuilds(sample)));
    manifest.cases.reverse();
    expect(JSON.stringify(auditBuilds(manifest))).toEqual(JSON.stringify(previous));
    expect(compareAudits(auditBuilds(manifest), previous)).toEqual([]);
    first.observed.treeNodeIds = [99999999];
    expect(compareAudits(auditBuilds(manifest), previous)).toEqual([{ caseId, fields: ["tree"] }]);
    manifest.cases = Array.from({ length: 12 }, (_, i) => ({ ...first, patch: "0.4", caseId: "case-0001" + (10 + i) }));
    expect(highlights(auditBuilds(manifest))).toHaveLength(10);
  });

  it("rejects empty or invalid input, stale checks and invalid comparisons", () => {
    expect(() => auditBuilds({ schemaVersion: 1, cases: [] })).toThrow();
    expect(() => auditBuilds({ ...sample, extra: true })).toThrow();
    expect(() => auditBuilds(sample, [], [{ caseId: "case-999999", spirit: 1 }])).toThrow();
    expect(() => compareAudits(auditBuilds(sample), {})).toThrow();
  });

  it("fails safely for empty data, decoder errors and violated expectations", () => {
    const dir = mkdtempSync(join(tmpdir(), "audit-"));
    try {
      const input = join(dir, "input.json");
      const output = join(dir, "report.json");
      const checks = join(dir, "checks.json");
      const cli = fileURLToPath(new URL("./audit-cli.ts", import.meta.url));
      const run = (...args: string[]) => spawnSync(process.execPath,
        ["--import", "tsx", cli, input, output, ...args], { cwd: packageDir, encoding: "utf8" });
      writeFileSync(input, JSON.stringify({ schemaVersion: 1, cases: [] }));
      expect(run().status).toBe(1);
      writeFileSync(input, JSON.stringify(sample));
      writeFileSync(checks, JSON.stringify([{ caseId, active: 0 }]));
      expect(run("--expect", checks).status).toBe(6);
      const { source, league, patch, snapshot } = sample.cases[0]!;
      writeFileSync(input, JSON.stringify({ schemaVersion: 1, cases: [
        { schemaVersion: 1, caseId, source, league, patch, snapshot, code: "invalid!" },
      ] }));
      const failed = join(dir, "failed.json");
      const result = spawnSync(process.execPath, ["--import", "tsx", cli, input, failed], { cwd: packageDir, encoding: "utf8" });
      expect(result.status).toBe(5);
      expect(result.stdout + result.stderr + readFileSync(failed, "utf8")).not.toContain("invalid!");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    // Starting Node processes takes many times longer on a busy machine.
  }, 60_000);
});
