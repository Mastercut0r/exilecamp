import { parseBuildPlanJson } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { auditBuilds } from "./audit.js";
import { convertBuilds } from "./convert.js";
import overrides from "./fixtures/reference-overrides.json";
import references from "./fixtures/references.json";

// Reviewed intent in docs/BUILD_SAMPLES.md. Keep exact plausibility grades advisory.
const checks = [
  { caseId: "case-000001", active: 2, spirit: 1, reserved: 30, focus: "focused",
    finding: "COMBINED_PRIMARY_SKILL_SUPPORTED:Wolf+Cold+Melee" },
  { caseId: "case-000002", active: 1, spirit: 0, reserved: 0, focus: "focused",
    finding: "COMBAT_STYLE_DAMAGE_SUPPORTED:Lightning+Ranged" },
  { caseId: "case-000003", active: 1, spirit: 0, reserved: 0, focus: "open",
    finding: "MECHANIC_SOURCE_SUPPORTED:Stun" },
  { caseId: "case-000004", active: 2, spirit: 0, reserved: 0, focus: "focused",
    finding: "COMBAT_STYLE_DAMAGE_SUPPORTED:Lightning+Spell" },
  { caseId: "case-000005", active: 1, spirit: 0, reserved: 0, focus: "focused",
    finding: "COMBAT_STYLE_DAMAGE_SUPPORTED:Chaos+Spell" },
  { caseId: "case-000006", active: 0, spirit: 1, reserved: 90, focus: "focused",
    finding: "ARCHETYPE_DAMAGE_SUPPORTED:Minion+Fire" },
  { caseId: "case-000007", active: 1, spirit: 1, reserved: 100, focus: "focused",
    finding: "COMBAT_STYLE_DAMAGE_SUPPORTED:Lightning+Spell" },
  { caseId: "case-000008", active: 1, spirit: 0, reserved: 0, focus: "open" },
  { caseId: "case-000009", active: 1, spirit: 0, reserved: 0, focus: "focused" },
  { caseId: "case-000010", active: 0, spirit: 1, reserved: 30, focus: "open" },
];

describe("reviewed offline references", () => {
  const { cases } = auditBuilds(references, overrides);
  const { plans } = convertBuilds(references, overrides);

  it.each(checks)("$caseId preserves profile evidence and board layout", expected => {
    const { caseId, focus, finding } = expected;
    const row = cases.find(c => c.caseId === caseId)!;
    const intent = overrides.find(c => c.caseId === caseId)!;
    const plan = readPlan(caseId);
    expect(plan.focusTags).toEqual(intent.focusTags);
    expect(plan.skillSlots.map(({ id, role }) => ({ id, role }))).toEqual(
      intent.roles.map(({ groupId, role }) => ({ id: "slot-" + groupId, role })),
    );
    for (const stage of ["profile", "board"] as const) {
      const coach = row[stage]!;
      expect(coach.focus, stage + " focus").toBe(focus);
      if (finding) {
        const evidence = coach.findings.find(f => f.id === finding);
        expect(evidence, stage + " " + finding).toMatchObject({ severity: "supported" });
        if (stage === "board") expect(evidence?.activeSlots).toContain(caseId === "case-000004" ? "slot-2" : "slot-1");
      }
      if (caseId === "case-000009") {
        expect(coach.findings).toEqual(expect.arrayContaining([
          expect.objectContaining({ id: "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED:Wolf+Ranged", severity: "mismatch" }),
          expect.objectContaining({ id: "ARCHETYPE_DAMAGE_UNSUPPORTED:Wolf+Fire", severity: "gap" }),
          expect.objectContaining({ id: "MECHANIC_SOURCE_UNRESOLVED:Shock", severity: "gap" }),
        ]));
      }
      if (caseId === "case-000010") expect(coach.plausibility).toBe("open");
    }
    for (const key of ["active", "spirit", "reserved"] as const) {
      expect(row.macro[key], key).toBe(expected[key]);
    }
    expect(row.macro.triggerSockets).toBe(caseId === "case-000007" ? 1 : 0);
    expect(row.macro.lost).toEqual(caseId === "case-000010" ? [2] : []);
  });

  function readPlan(caseId: string) {
    const parsed = parseBuildPlanJson(plans.get(caseId)!);
    if (!parsed.ok) throw new Error(caseId + " invalid plan");
    return parsed.buildPlan;
  }

  it("case-000001 connects Lunar Assault to Shred through Freeze", () => {
    expect(cases.find(c => c.caseId === "case-000001")?.macro.combos).toContainEqual({
      producerSlotId: "slot-1", consumerSlotId: "slot-2", mechanic: "Freeze",
    });
  });

  it("case-000002 retains Rapid Attacks on Lightning Arrow", () => {
    expect(cases.find(c => c.caseId === "case-000002")?.links).toMatchObject([
      { groupId: 1, from: 2, to: 1, kind: "supports", compatible: true },
    ]);
    expect(readPlan("case-000002").skillSlots).toMatchObject([
      { skillId: "LightningArrow", variants: [{ supportIds: ["RapidAttacksSupport"] }] },
    ]);
  });

  it("case-000007 keeps Arc and Controlled Destruction together and Spark separate", () => {
    expect(cases.find(c => c.caseId === "case-000007")?.links).toMatchObject([
      { groupId: 2, from: 1, to: 2, kind: "triggers", compatible: true },
      { groupId: 2, from: 3, to: 1, kind: "supports", compatible: true },
    ]);
    expect(readPlan("case-000007").skillSlots).toMatchObject([
      { skillId: "Spark", variants: [{ supportIds: [] }] },
      { skillId: "CastOnCriticalStrike", variants: [
        { socketedSkillIds: ["Arc"], supportIds: ["ControlledDestructionSupport"] },
      ] },
    ]);
  });

  it("case-000010 preserves the missing host as an unresolved socket", () => {
    expect(cases.find(c => c.caseId === "case-000010")?.omissions).toContainEqual({
      groupId: 2, socket: 1, reasons: ["unresolved"],
    });
  });
});
