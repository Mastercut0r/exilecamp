import { describe, expect, it } from "vitest";
import { createEmptyBuildPlan, type BuildPlan } from "@poe2-planner/domain";
import { rankPlan, summarizeRanking } from "./ranking.js";

const offered = ["A", "B", "C", "D"];
const pick = (family: string, rank: number, lineage = false) => ({ family, rank, lineage });
function ranked(caseId: string, picks: ReturnType<typeof pick>[], role: "clear" | "payoff" = "clear") {
  return { caseId, slots: [{ slotId: "slot-1", role, offered, picks }] };
}

describe("ranking of observed supports", () => {
  it("summarizes ranks per role and keeps lineage and missing supports out", () => {
    const result = summarizeRanking([
      ranked("case-000001", [pick("A", 1), pick("X", 0), pick("L", 0, true)]),
      ranked("case-000002", [pick("D", 4)], "payoff"),
    ]);
    expect(result).toMatchObject({ lineage: 1, notOffered: 1, all: { supports: 2, medianOffered: 4 } });
    expect(result.all.ranking).toEqual({ medianRank: 2.5, position: 0.5, top: { 5: 1, 10: 1, 20: 1 } });
    expect(result.roles.clear?.ranking.position).toBe(0);
    expect(result.roles.payoff?.ranking.position).toBe(1);
  });

  it("compares with the popularity in other builds only", () => {
    const build = (caseId: string, family: string, rank: number) => ranked(caseId, [pick(family, rank)]);
    // Each C build sees two others with C, so C leads alone.
    expect(summarizeRanking([build("case-000001", "C", 3), build("case-000002", "C", 3), build("case-000003", "C", 3)])
      .all.popularity.medianRank).toBe(1);
    // B sees C ahead and ties with A and D (rank 3). C sees one use each of B and C (rank 1.5).
    expect(summarizeRanking([build("case-000001", "B", 2), build("case-000002", "C", 3), build("case-000003", "C", 3)])
      .all.popularity).toMatchObject({ medianRank: 1.5, position: 0.333 });
    // A Lineage variant of the same family is no evidence for the regular one.
    expect(summarizeRanking([build("case-000001", "B", 2), ranked("case-000002", [pick("B", 2, true)])])
      .all.popularity.medianRank).toBe(2.5);
    // Without other builds all four families tie.
    expect(summarizeRanking([build("case-000001", "B", 2)]).all.popularity.medianRank).toBe(2.5);
  });

  it("lists the furthest support of each family once", () => {
    const result = summarizeRanking([
      ranked("case-000001", [pick("C", 3), pick("D", 4)]), ranked("case-000002", [pick("D", 4), pick("B", 2)]),
    ]);
    expect(result.deviations.map(({ caseId, support, rank }) => [caseId, support, rank]))
      .toEqual([["case-000001", 2, 4], ["case-000001", 1, 3], ["case-000002", 2, 2]]);
  });

  it("ranks a slot as if it were empty, so its supports cannot lift each other", () => {
    const plan = (supportIds: string[]): BuildPlan => createEmptyBuildPlan({
      id: "case-000001", name: "case-000001", className: "Ranger", focusTags: ["Ranged"], skillSlots: [{
        id: "slot-1", skillId: "LightningArrow", role: "clear", activeVariantId: "variant-1",
        variants: [{ id: "variant-1", name: "Default", supportIds }],
      }],
    });
    const [alone] = rankPlan(plan(["RapidAttacksSupport"]));
    const [paired] = rankPlan(plan(["RapidAttacksSupport", "MultishotSupport"]));
    expect(alone?.picks[0]?.rank).toBeGreaterThan(0);
    expect(paired?.offered).toEqual(alone?.offered);
    expect(paired?.picks[0]).toEqual(alone?.picks[0]);
    expect(rankPlan(plan([]))).toEqual([]);
  });
});
