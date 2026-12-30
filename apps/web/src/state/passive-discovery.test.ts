import { buildPassiveTreeIndex, type SurvivalFit } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import {
  INITIAL_GOAL_CARD_COUNT,
  discoverPassives,
  filterDiscoveryBySlot,
  groupSurvivalByGoal,
} from "./passive-discovery";

const tree = buildPassiveTreeIndex(POE2_TREE);
const discovery = discoverPassives(tree, REFERENCE_WOLF_BUILD, {
  skills: POE2_SKILLS,
  supports: POE2_SUPPORTS,
});
const names = (nodeIds: readonly number[] = []) =>
  nodeIds.map((nodeId) => tree.getNodeById(nodeId)!.name);

describe("discoverPassives (reference build)", () => {
  it("puts the reference notables into the expected areas", () => {
    const groupOf = (kind: string) =>
      discovery.groups.find((group) => group.kind === kind)?.nodeIds;
    expect(names(groupOf("multiSkill"))).toContain("Spirit of the Wolf");
    expect(
      names(
        discovery.groups.find(
          (group) => group.kind === "combo" && group.mechanic === "Freeze",
        )?.nodeIds,
      ),
    ).toContain("Perpetual Freeze");
    expect(names(discovery.survivalNodeIds)).toContain("Resilient Soul");
    expect(names(discovery.wouldFitNodeIds)).toContain("Hidden Forms");
  });

  it("orders the groups: several skills, combos, single skills", () => {
    const kinds = discovery.groups.map((group) => group.kind);
    expect([...new Set(kinds)]).toEqual(["multiSkill", "combo", "skill"]);
    expect(kinds).toEqual(
      [...kinds].sort(
        (a, b) =>
          ["multiSkill", "combo", "skill"].indexOf(a) -
          ["multiSkill", "combo", "skill"].indexOf(b),
      ),
    );
  });

  it("lists every node only once", () => {
    const all = [
      ...discovery.groups.flatMap((group) => group.nodeIds),
      ...discovery.survivalNodeIds,
      ...discovery.wouldFitNodeIds,
    ];
    expect(new Set(all).size).toBe(all.length);
  });

  it("groups survival by goal without losing or repeating a node", () => {
    const { goals, generalNodeIds } = groupSurvivalByGoal(discovery, [
      "Life",
      "Armour",
    ]);
    expect(goals.map(({ goal }) => goal)).toEqual(["Life", "Armour"]);
    for (const { nodeIds } of goals) {
      expect(nodeIds.length).toBeGreaterThanOrEqual(INITIAL_GOAL_CARD_COUNT);
    }
    const all = [...goals.flatMap(({ nodeIds }) => nodeIds), ...generalNodeIds];
    expect(all).toHaveLength(discovery.survivalNodeIds.length);
    expect(new Set(all)).toEqual(new Set(discovery.survivalNodeIds));
  });

  it("filters offense by skill and leaves survival untouched", () => {
    const view = filterDiscoveryBySlot(discovery, "slot-shred");
    expect(view.groups.length).toBeGreaterThan(0);
    const helpsShred = (nodeId: number) =>
      discovery.fits
        .get(nodeId)!
        .benefits.some((benefit) => benefit.slotId === "slot-shred");
    for (const nodeId of view.groups.flatMap((group) => group.nodeIds)) {
      expect(helpsShred(nodeId)).toBe(true);
    }
    const survivalWouldFit = discovery.wouldFitNodeIds.filter(
      (nodeId) => discovery.survival.get(nodeId)?.status === "wouldFit",
    );
    expect(survivalWouldFit.some((nodeId) => !helpsShred(nodeId))).toBe(true);
    expect(view.wouldFitNodeIds).toEqual(
      expect.arrayContaining(survivalWouldFit),
    );
    expect(view.wouldFitNodeIds.length).toBeLessThan(
      discovery.wouldFitNodeIds.length,
    );
    for (const nodeId of view.wouldFitNodeIds) {
      expect(helpsShred(nodeId) || survivalWouldFit.includes(nodeId)).toBe(true);
    }
    for (const group of view.groups) {
      if (group.kind === "skill") expect(group.slotId).toBe("slot-shred");
    }
    expect(view.survivalNodeIds).toBe(discovery.survivalNodeIds);
  });
});

describe("groupSurvivalByGoal", () => {
  const survival = new Map(
    Object.entries({
      1: ["Life", "Armour"],
      2: ["Life"],
      3: [],
      4: ["Armour"],
      5: ["Life"],
    }).map(([id, matchedGoals]) => [
      Number(id),
      { matchedGoals } as unknown as SurvivalFit,
    ]),
  );
  const nodes = { survival, survivalNodeIds: [1, 2, 3, 4, 5] };

  it("puts a node with several goals into the goal with the fewest matches", () => {
    expect(groupSurvivalByGoal(nodes, ["Life", "Armour"])).toEqual({
      goals: [
        { goal: "Life", nodeIds: [2, 5] },
        { goal: "Armour", nodeIds: [1, 4] },
      ],
      generalNodeIds: [3],
    });
  });

  it("treats everything as general without a goal and keeps goals without a match", () => {
    expect(groupSurvivalByGoal(nodes, [])).toEqual({
      goals: [],
      generalNodeIds: [1, 2, 3, 4, 5],
    });
    expect(groupSurvivalByGoal(nodes, ["Block"]).goals).toEqual([
      { goal: "Block", nodeIds: [] },
    ]);
  });
});
