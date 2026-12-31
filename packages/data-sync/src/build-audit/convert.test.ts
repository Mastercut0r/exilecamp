import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { parseBuildPlanJson, validateBuildPlan } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { convertBuilds } from "./convert.js";
import sample from "./fixtures/sample.json";

// `--import tsx` is resolved from the working directory.
const packageDir = fileURLToPath(new URL("../..", import.meta.url));

function snapshot(...groups: string[][]) {
  const skills = groups.map(ids =>
    "<Skill>" + ids.map(id => '<Gem variantId="' + id + '"/>').join("") + "</Skill>").join("");
  const xml = '<PathOfBuilding2><Build className="Druid" level="70"/><Notes>private</Notes><Skills>' +
    skills + "</Skills></PathOfBuilding2>";
  return { schemaVersion: 1, cases: [{
    schemaVersion: 1, caseId: "case-000001", source: "synthetic", league: "unknown",
    patch: "unknown", snapshot: "2026-01-01T00:00:00Z", code: deflateSync(xml).toString("base64url"),
  }] };
}

function plan(result: ReturnType<typeof convertBuilds>, id = "case-000001") {
  const json = result.plans.get(id)!;
  const parsed = parseBuildPlanJson(json);
  expect(parsed).toEqual(validateBuildPlan(JSON.parse(json)));
  if (!parsed.ok) throw new Error("Invalid plan");
  return parsed.buildPlan;
}

describe("offline build conversion", () => {
  it("preserves metadata, ranged identity and directed links with byte-stable output", () => {
    const result = convertBuilds(sample);
    const repeat = convertBuilds(sample);
    expect([...result.plans]).toEqual([...repeat.plans]);
    expect(JSON.stringify(result.report)).toBe(JSON.stringify(repeat.report));
    expect(plan(result)).toMatchObject({
      meta: { className: "Ranger", ascendancyName: "Deadeye", level: 76, importedNodeIds: [50459] },
      focusTags: ["Ranged"],
      skillSlots: [{ skillId: "LightningArrow", role: "clear", activeVariantId: "variant-1",
        variants: [{ id: "variant-1", supportIds: ["RapidAttacksSupport"] }] }],
    });
    expect(plan(result).profilePriorities).toBeUndefined();
    expect(result.report.results[0]).toMatchObject({ status: "complete", groups: [
      { category: "active", role: { technicalDefault: true } },
    ] });
    expect(result.report.results[1]).toMatchObject({ input: sample.cases[1], status: "partial" });
    expect(plan(result, "case-000002").skillSlots).toHaveLength(1);
  });

  it("keeps duplicate Wolf slots distinct, ignores secondary projectiles and Spirit for identity", () => {
    const result = convertBuilds(snapshot(["WolfShred"], ["HeraldOfIce"], ["WolfShred"]));
    const build = plan(result);
    expect(build.focusTags).toEqual(["Shapeshift", "Wolf", "Melee"]);
    expect(build.skillSlots.map(s => s.id)).toEqual(["slot-1", "slot-2", "slot-3"]);
    expect(build.skillSlots[0]?.role).toEqual(build.skillSlots[2]?.role);
    expect(build.skillSlots.map(s => s.activeVariantId)).toEqual(["variant-1", "variant-2", "variant-3"]);
    expect(result.report.results[0]?.groups[1]).toMatchObject({ category: "spirit" });
  });

  it("resolves spell supports before export and retains rejected sockets in the observation", () => {
    const input = snapshot(["CastOnCriticalStrike", "ControlledDestructionSupport", "Arc", "Arc", "WolfShred"]);
    const result = convertBuilds(input);
    expect(plan(result).skillSlots).toMatchObject([{ variants: [{
      socketedSkillIds: ["Arc"], supportIds: ["ControlledDestructionSupport"],
    }] }]);
    const report = result.report.results[0]!;
    expect(report.status).toBe("partial");
    expect(report.input.observed.groups[0]?.gems).toHaveLength(5);
    expect(report.groups[0]?.omitted.map(o => o.socket)).toEqual([4, 5]);
  });

  it("retains duplicate families, incompatible supports, unlinked skills and unmapped groups for review", () => {
    const result = convertBuilds(snapshot(
      ["LightningArrow", "RapidAttacksSupport", "RapidAttacksSupportTwo", "Arc", "ControlledDestructionSupport"],
      ["private", "Arc"], ["LightningArrow", "RapidAttacksSupport"],
    ));
    const report = result.report.results[0]!;
    expect(report.groups[0]?.omitted.map(o => o.socket).sort()).toEqual([3, 4, 5]);
    expect(report.groups[1]?.omitted).toHaveLength(2);
    expect(report.conflicts[0]?.map(c => c.slotId)).toEqual(["slot-1", "slot-3"]);
    expect(plan(result).skillSlots).toHaveLength(2);
    expect(JSON.stringify(report)).not.toContain("private");
    const rejected = convertBuilds(snapshot(["private"]));
    expect(rejected.plans.size).toBe(0);
    expect(rejected.report.results[0]?.status).toBe("unmapped");
  });

  it("separates strict editorial overrides from suggestions and rejects stale references", () => {
    const edit = { caseId: "case-000001", focusTags: ["Wolf"], roles: [{ groupId: 1, role: "setup" }] };
    const result = convertBuilds(sample, [edit]);
    expect(plan(result)).toMatchObject({ focusTags: ["Wolf"], skillSlots: [{ role: "setup" }] });
    expect(result.report.results[0]).toMatchObject({
      overrides: edit, profile: { suggestions: [{ id: "Ranged", groupIds: [1] }] },
      groups: [{ role: { suggested: "clear", technicalDefault: false } }],
    });
    for (const invalid of [{ focusTags: ["private"] }, { caseId: "case-000009" },
      { roles: [{ groupId: 9, role: "clear" }] }, { extra: "private" }]) {
      expect(() => convertBuilds(sample, [{ ...edit, ...invalid }])).toThrow();
    }
  });

  it("writes standalone plans and safe diagnostics even with decoder failures", () => {
    const dir = mkdtempSync(join(tmpdir(), "convert-"));
    try {
      const file = join(dir, "private.json");
      const out = join(dir, "out");
      const raw = snapshot(["LightningArrow"]);
      raw.cases.push({ ...raw.cases[0]!, caseId: "case-000002", code: "private!" });
      writeFileSync(file, JSON.stringify(raw));
      const cli = fileURLToPath(new URL("./convert-cli.ts", import.meta.url));
      const run = () => spawnSync(process.execPath, ["--import", "tsx", cli, file, out], { cwd: packageDir, encoding: "utf8" });
      const result = run();
      expect(result.status).toBe(5);
      const json = readFileSync(join(out, "case-000001.json"), "utf8");
      expect(parseBuildPlanJson(json).ok).toBe(true);
      const report = readFileSync(join(out, "report.json"), "utf8");
      expect(JSON.parse(report).decoder.results[1].error).toBe("base64url");
      const retry = run();
      expect(retry.status).toBe(1);
      const output = result.stdout + result.stderr + retry.stderr + json + report;
      expect(output).not.toContain("private");
      expect(output).not.toContain(raw.cases[0]!.code);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    // Starting Node processes takes many times longer on a busy machine.
  }, 60_000);
});
