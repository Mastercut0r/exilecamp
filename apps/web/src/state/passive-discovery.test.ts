import { buildPassiveTreeIndex, type SurvivalFit } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import { POE2_SKILLS } from "virtual:poe2-skills";
import { POE2_SUPPORTS } from "virtual:poe2-supports";
import { POE2_TREE } from "virtual:poe2-tree";
import { REFERENCE_WOLF_BUILD } from "../../../../packages/domain/src/__fixtures__/reference-builds";
import {
  INITIAL_CARD_COUNT,
  discoverPassives,
  filterDiscoveryBySlot,
  keepGoalsVisible,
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

  it("shows both defensive goals among the first cards", () => {
    const first = discovery.survivalNodeIds.slice(0, INITIAL_CARD_COUNT);
    expect(first).toHaveLength(6);
    const goals = first.flatMap(
      (nodeId) => discovery.survival.get(nodeId)!.matchedGoals,
    );
    expect(goals).toEqual(expect.arrayContaining(["Life", "Armour"]));
  });

  it("filters offense by skill and leaves survival untouched", () => {
    const view = filterDiscoveryBySlot(discovery, "slot-shred");
    expect(view.groups.length).toBeGreaterThan(0);
    for (const nodeId of [
      ...view.groups.flatMap((group) => group.nodeIds),
      ...view.wouldFitNodeIds,
    ]) {
      expect(
        discovery.fits.get(nodeId)!.benefits.map((benefit) => benefit.slotId),
      ).toContain("slot-shred");
    }
    for (const group of view.groups) {
      if (group.kind === "skill") expect(group.slotId).toBe("slot-shred");
    }
    expect(view.survivalNodeIds).toBe(discovery.survivalNodeIds);
  });
});

describe("keepGoalsVisible", () => {
  const fits = (goals: Readonly<Record<number, string[]>>) =>
    new Map(
      Object.entries(goals).map(([id, matchedGoals]) => [
        Number(id),
        { matchedGoals } as unknown as SurvivalFit,
      ]),
    );

  it("moves the best node of a missing goal up and loses none", () => {
    const survival = fits({
      1: ["Life"], 2: ["Life"], 3: ["Life"], 4: ["Life"],
      5: ["Life"], 6: ["Life"], 7: ["Life"], 8: ["Armour"], 9: ["Armour"],
    });
    expect(
      keepGoalsVisible([1, 2, 3, 4, 5, 6, 7, 8, 9], ["Life", "Armour"], survival),
    ).toEqual([1, 2, 3, 4, 5, 8, 6, 7, 9]);
  });

  it("never removes the only card of another goal", () => {
    const survival = fits({
      1: [], 2: [], 3: [], 4: [], 5: [], 6: ["Life"], 7: ["Armour"],
    });
    expect(
      keepGoalsVisible([1, 2, 3, 4, 5, 6, 7], ["Life", "Armour"], survival),
    ).toEqual([1, 2, 3, 4, 6, 7, 5]);
  });
});
