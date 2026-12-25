import { describe, expect, it } from "vitest";
import { convertBuilds } from "./convert.js";
import overrides from "./fixtures/reference-overrides.json";
import references from "./fixtures/references.json";
import { sampleManifestSchema } from "./schema.js";

describe("synthetic reference corpus", () => {
  const { cases } = sampleManifestSchema.parse(references);

  it("keeps the ten editorial IDs stable and separate from private data", () => {
    const ids = Array.from({ length: 10 }, (_, i) => "case-" + String(i + 1).padStart(6, "0"));
    expect(cases.map(c => c.caseId)).toEqual(ids);
    expect(overrides.map(c => c.caseId)).toEqual(ids);
    for (const c of cases) {
      expect(c.source).toBe("synthetic");
      expect(c.observed.treeNodeIds).toBeUndefined();
      expect(c.observed.ascendancy).toBeNull();
      expect(c.patch).toBe("1.0");
      const roles = overrides.find(row => row.caseId === c.caseId)!.roles;
      const known = c.observed.groups.filter(g => g.gems[0]?.id);
      expect(roles.map(r => r.groupId), c.caseId).toEqual(known.map(g => g.groupId));
    }
  });

  it("covers distinct hosts and keeps the negative and missing evidence explicit", () => {
    const hosts = cases.slice(0, 8).map(c => c.observed.groups.map(g => g.gems[0]?.id));
    const anchors = ["WolfShred", "LightningArrow", "Boneshatter", "Arc", "EssenceDrain",
      "SkeletalArsonist", "CastOnCriticalStrike", "ShockwaveTotem"];
    anchors.forEach((id, i) => expect(hosts[i]).toContain(id));
    expect(overrides[8]?.focusTags).toContain("Ranged");
    expect(cases[8]?.observed.groups[0]?.gems).toEqual([{ socket: 1, enabled: true, id: "WolfShred" }]);
    expect(cases[9]?.derived.unresolved).toEqual([{ groupId: 2, socket: 1, reason: "unknown" }]);
    expect(overrides[9]?.focusTags).toEqual([]);
  });

  it("converts offline both with and without editorial intent", () => {
    for (const edits of [[], overrides]) {
      const result = convertBuilds(references, edits);
      expect([...result.plans.keys()]).toEqual(cases.map(c => c.caseId));
      expect(result.report.results.map(r => r.status)).toEqual([...Array(9).fill("complete"), "partial"]);
    }
  });
});
