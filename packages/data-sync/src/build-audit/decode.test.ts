import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { decodeSnapshot } from "./decode.js";
import { serializeManifest } from "./schema.js";

// `--import tsx` is resolved from the working directory.
const packageDir = fileURLToPath(new URL("../..", import.meta.url));

function encode(xml: string) {
  return deflateSync(xml).toString("base64url");
}

function build(skills: string, tree = "") {
  return encode(`<PathOfBuilding2>
    <Build className="Sorceress" ascendClassName="Stormweaver" level="85"/>
    <Notes>sentinel</Notes>${tree}<Skills activeSkillSet="8">${skills}</Skills>
  </PathOfBuilding2>`);
}

function snapshot(...codes: string[]) {
  return {
    schemaVersion: 1,
    cases: codes.map((code, index) => ({
      schemaVersion: 1, caseId: "case-" + String(index + 1).padStart(6, "0"),
      source: "synthetic", league: "unknown", patch: "unknown",
      snapshot: "2026-01-01T00:00:00Z", code,
    })),
  };
}

function run(...codes: string[]) {
  return decodeSnapshot(snapshot(...codes));
}

describe("PoB2 snapshot decoding", () => {
  it("writes only valid cases to stdout and safe diagnostics to stderr on partial failure", () => {
    const dir = mkdtempSync(join(tmpdir(), "decode-"));
    try {
      const path = join(dir, "sentinel.json");
      const cli = fileURLToPath(new URL("./decode-cli.ts", import.meta.url));
      const code = build('<Skill><Gem nameSpec="Arc"/></Skill>');
      writeFileSync(path, JSON.stringify(snapshot("sentinel!", code)));
      const result = spawnSync(process.execPath, ["--import", "tsx", cli, path], { cwd: packageDir, encoding: "utf8" });
      expect(result.status).toBe(5);
      expect(result.stdout).toBe(serializeManifest({ schemaVersion: 1, cases: run("sentinel!", code).cases }));
      expect(JSON.parse(result.stderr).results[0]).toEqual({ caseId: "case-000001", error: "base64url" });
      expect(result.stdout + result.stderr).not.toContain("sentinel");
      expect(result.stdout + result.stderr).not.toContain(code);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    // Starting Node processes takes many times longer on a busy machine.
  }, 60_000);

  it("keeps the active set, trigger order, duplicate sockets and independent enable flags", () => {
    const code = build(`
      <SkillSet id="8">
        <Skill label="sentinel">
          <Gem nameSpec="Cast on Critical"/>
          <Gem nameSpec="Arc"/><Gem nameSpec="Arc"/>
          <Gem enabled="false" nameSpec="Rapid Attacks I"/>
        </Skill>
        <Skill enabled="false"><Gem nameSpec="Arc"/></Skill>
      </SkillSet>
      <SkillSet id="1"><Skill><Gem nameSpec="sentinel"/></Skill></SkillSet>`,
      '<Tree activeSpec="2"><Spec nodes="9"/><Spec nodes="2,1,2"/></Tree>');
    const { cases, report } = run(code);
    expect(cases[0]?.observed).toEqual({
      class: "Sorceress", ascendancy: "Stormweaver", level: 85, treeNodeIds: [2, 1],
      groups: [
        { groupId: 1, enabled: true, gems: [
          { socket: 1, enabled: true, id: "CastOnCriticalStrike", name: "Cast on Critical" },
          { socket: 2, enabled: true, id: "Arc", name: "Arc" },
          { socket: 3, enabled: true, id: "Arc", name: "Arc" },
          { socket: 4, enabled: false, id: "RapidAttacksSupport", name: "Rapid Attacks I" },
        ], links: [
          { from: 1, to: 2, kind: "triggers" }, { from: 1, to: 3, kind: "triggers" },
          { from: 4, to: 1, kind: "supports" },
        ] },
        { groupId: 2, enabled: false, gems: [
          { socket: 1, enabled: true, id: "Arc", name: "Arc" },
        ], links: [] },
      ],
    });
    expect(report.totals).toMatchObject({ skills: { matched: 3, total: 3 }, supports: { total: 0 } });
    expect(serializeManifest({ schemaVersion: 1, cases })).not.toContain("sentinel");
  });

  it("prefers IDs, keeps tier suffixes separate from level and normalizes escaped names", () => {
    const result = run(build(`<Skill>
      <Gem skillId="SparkPlayer" nameSpec="Arc"/>
      <Gem variantId="RapidAttacksSupportTwo" nameSpec="Rapid Attacks I" level="1"/>
      <Gem nameSpec=" rapid  ATTACKS I " level="20"/>
      <Gem nameSpec="Uul-Netol&amp;apos;s Embrace"/>
      <Gem nameSpec="Uul-Netol&apos;s Embrace"/>
      <Gem nameSpec="Uul-Netol&#x2019;s Embrace"/>
      <Gem gemId="Metadata/Items/Gems/SkillGemRapidAttacksSupport"/>
    </Skill>`));
    const observed = result.cases[0]!.observed;
    expect(observed.treeNodeIds).toBeUndefined();
    expect(observed.groups[0]!.gems.map(gem => gem.name)).toEqual([
      "Spark", "Rapid Attacks II", "Rapid Attacks I", undefined,
      "Uul-Netol's Embrace", "Uul-Netol's Embrace", "Rapid Attacks I",
    ]);
  });

  it("reports unresolved sockets without copying names and sums only enabled gems", () => {
    const code = build(`<Skill><Gem nameSpec="Spark"/><Gem nameSpec="Rapid Attacks"/>
      <Gem skillId="SupportMissing" nameSpec="sentinel"/><Gem nameSpec="sentinel"/>
      <Gem variantId="Arc" skillId="SparkPlayer" nameSpec="Arc"/>
      <Gem enabled="false" nameSpec="sentinel"/></Skill>`);
    const result = run(code, build('<Skill><Gem nameSpec="Arc"/><Gem nameSpec="Rapid Attacks I"/></Skill>'));
    expect(result.cases[0]?.derived.unresolved.map(entry => entry.reason))
      .toEqual(["ambiguous", "ambiguous", "unknown", "unknown", "ambiguous", "unknown"]);
    expect(result.report.results[0]?.counts).toMatchObject({
      skills: { matched: 0, total: 2 }, supports: { matched: 0, total: 2 },
    });
    expect(result.report.totals).toEqual({
      skills: { matched: 1, total: 3 }, supports: { matched: 1, total: 3 },
      unknown: 2, ambiguous: 3, unclassified: 1,
    });
    expect(JSON.stringify(result)).not.toContain("sentinel");
  });

  it("isolates malformed, oversized, DTD and missing-set cases", () => {
    const result = run("sentinel!", "AAAA", "A".repeat(1048577), encode("x".repeat(4194305)),
      encode('<!DOCTYPE PathOfBuilding2 SYSTEM "file:///sentinel"><PathOfBuilding2/>'),
      encode("<PathOfBuilding2>"), build('<SkillSet id="1"><Skill><Gem/></Skill></SkillSet>'),
      build('<Skill><Gem nameSpec="Arc"/></Skill>'));
    expect(result.report.results.map(entry => entry.error)).toEqual([
      "base64url", "zlib", "code-limit", "xml-limit", "invalid-xml", "invalid-xml",
      "no-selected-groups", undefined,
    ]);
    expect(result.cases.map(entry => entry.caseId)).toEqual(["case-000008"]);
    expect(JSON.stringify(result)).not.toContain("sentinel");
  });
});
