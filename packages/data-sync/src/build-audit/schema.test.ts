import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { normalizedCaseSchema, sampleManifestSchema, serializeManifest } from "./schema.js";

// `--import tsx` is resolved from the working directory.
const packageDir = fileURLToPath(new URL("../..", import.meta.url));

const fixture = fileURLToPath(new URL("./fixtures/sample.json", import.meta.url));
const json = readFileSync(fixture, "utf8");
const manifest = sampleManifestSchema.parse(JSON.parse(json));
const trigger = manifest.cases[1]!;
const group = trigger.observed.groups[0]!;

describe("offline build samples v1", () => {
  it("round-trips both cases byte for byte while preserving group and socket order", () => {
    const first = serializeManifest(manifest);
    expect(first).toBe(json);
    expect(serializeManifest(JSON.parse(first))).toBe(first);
    const reversed = [...manifest.cases].reverse();
    expect(serializeManifest({ cases: reversed, schemaVersion: 1 })).toBe(first);
    expect(reversed[0]).toBe(trigger);
    expect(trigger.observed.groups.map((g) => g.groupId)).toEqual([2, 1]);
    expect(group.links).toEqual([{ from: 1, to: 2, kind: "triggers" }]);
    expect(trigger.derived.unresolved).toHaveLength(1);
  });

  it("rejects unknown versions, duplicate cases and undeclared fields", () => {
    for (const input of [
      { ...manifest, schemaVersion: 2 },
      { ...manifest, cases: [trigger, trigger] },
      { ...manifest, extra: true },
    ]) {
      expect(sampleManifestSchema.safeParse(input).success).toBe(false);
    }
    for (const input of [
      { ...trigger, schemaVersion: 2 },
      { ...trigger, caseId: "invalid" },
      { ...trigger, patch: undefined },
      { ...trigger, source: "invalid" },
      { ...trigger, observed: { ...trigger.observed, items: [] } },
      { ...trigger, derived: { ...trigger.derived, notes: "" } },
      { ...trigger, editorial: { exportCode: "" } },
    ]) {
      expect(normalizedCaseSchema.safeParse(input).success).toBe(false);
    }
  });

  it("checks gem values, local identities and link endpoints", () => {
    const gem = group.gems[0]!;
    for (const change of [
      { groupId: 1 },
      { gems: [...group.gems, gem] },
      { gems: [{ ...gem, name: "invalid" }, group.gems[1]] },
      { gems: [{ ...gem, name: "Arc" }, group.gems[1]] },
      { gems: [{ ...gem, profileUrl: "" }, group.gems[1]] },
      { links: [{ from: 1, to: 3, kind: "triggers" }] },
    ]) {
      const groups = [{ ...group, ...change }, ...trigger.observed.groups.slice(1)];
      expect(normalizedCaseSchema.safeParse({
        ...trigger, observed: { ...trigger.observed, groups },
      }).success).toBe(false);
    }
  });

  it("requires exactly one open mapping per unidentified socket", () => {
    const entry = trigger.derived.unresolved[0]!;
    for (const unresolved of [[], [entry, entry], [entry, { ...entry, socket: 5 }]]) {
      expect(normalizedCaseSchema.safeParse({ ...trigger, derived: { unresolved } }).success)
        .toBe(false);
    }
  });
});

describe("build sample CLI", () => {
  function run(...args: string[]) {
    const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
    return spawnSync(process.execPath, ["--import", "tsx", cli, ...args], { cwd: packageDir, encoding: "utf8" });
  }

  it("returns canonical JSON or a safe error without echoing paths or inputs", () => {
    const dir = mkdtempSync(join(tmpdir(), "build-audit-"));
    const path = join(dir, "sentinel.json");
    try {
      expect(run(fixture)).toMatchObject({ status: 0, stdout: json });
      expect(run().status).toBe(2);
      expect(run(path)).toMatchObject({ status: 3, stdout: "", stderr: "Cannot read manifest.\n" });
      for (const raw of ["sentinel", JSON.stringify({ ...manifest, sentinel: true })]) {
        writeFileSync(path, raw);
        expect(run(path)).toMatchObject({
          status: 4, stdout: "", stderr: "Invalid build sample manifest.\n",
        });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    // Starting Node processes takes many times longer on a busy machine.
  }, 60_000);
});
