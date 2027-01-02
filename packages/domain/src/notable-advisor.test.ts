import { describe, expect, it } from "vitest";
import rawTreeData from "../../../data/generated/tree.json";
import type { GeneratedTreeDataset, PassiveNode } from "./data-types.js";
import {
  buildPassiveTreeIndex,
  computePassiveTreeBfs,
} from "./notable-advisor.js";

const realTree = rawTreeData as unknown as GeneratedTreeDataset;

function makeSyntheticTree(nodes: readonly PassiveNode[]): GeneratedTreeDataset {
  return {
    meta: {
      schemaVersion: 1,
      sourceRepo: "test/synthetic",
      sourceRef: "test",
      treeVersion: "test",
    },
    classes: [
      { name: "Druid", startNodeId: 1, ascendancies: ["Shaman"] },
      { name: "Warrior", startNodeId: 2, ascendancies: ["Titan"] },
    ],
    bounds: { minX: 0, maxX: 100, minY: 0, maxY: 100 },
    nodes,
  };
}

describe("notable-advisor (synthetic Multi-Source BFS pathing)", () => {
  it("computes exact Multi-Source BFS distances, paths, and shrinks distances with plannedNodeIds", () => {
    const tree = makeSyntheticTree([
      {
        id: 1,
        name: "DRUID",
        kind: "classStart",
        classesStart: ["Druid"],
        stats: [],
        neighbors: [10, 20],
        x: 0,
        y: 0,
      },
      {
        id: 10,
        name: "Travel A",
        kind: "small",
        stats: ["+5 Intelligence"],
        neighbors: [1, 11],
        x: 10,
        y: 0,
      },
      {
        id: 11,
        name: "Frostbite Core",
        kind: "notable",
        stats: ["25% increased Cold Damage", "20% increased Freeze Buildup"],
        neighbors: [10, 12],
        x: 20,
        y: 0,
      },
      {
        id: 12,
        name: "Travel B",
        kind: "small",
        stats: ["+5 Intelligence"],
        neighbors: [11, 13],
        x: 30,
        y: 0,
      },
      {
        id: 13,
        name: "Permafrost Keystone",
        kind: "keystone",
        stats: ["30% more Cold Damage against Frozen Enemies"],
        neighbors: [12],
        x: 40,
        y: 0,
      },
      {
        id: 20,
        name: "Travel C",
        kind: "small",
        stats: ["+5 Strength"],
        neighbors: [1, 21],
        x: 0,
        y: 10,
      },
      {
        id: 21,
        name: "Iron Bark",
        kind: "notable",
        stats: ["30% increased Armour"],
        neighbors: [20],
        x: 0,
        y: 20,
      },
    ]);

    const initial = computePassiveTreeBfs(tree, { className: "Druid" });
    expect(initial.sourceNodeIds).toEqual([1]);
    expect(initial.getDistance(11)).toBe(2);
    expect(initial.getPath(11)).toEqual({
      anchorNodeId: 1,
      pathNodeIds: [10, 11],
    });
    expect(initial.getDistance(13)).toBe(4);
    expect(initial.getPath(13)).toEqual({
      anchorNodeId: 1,
      pathNodeIds: [10, 11, 12, 13],
    });

    // Plan the path to Frostbite Core (10, 11): Permafrost Keystone drops from 4 -> 2, anchored at 11
    const afterPlanning = computePassiveTreeBfs(tree, {
      className: "Druid",
      plannedNodeIds: [10, 11],
    });
    expect(afterPlanning.sourceNodeIds).toEqual([1, 10, 11]);
    expect(afterPlanning.getDistance(11)).toBe(0);
    expect(afterPlanning.getDistance(13)).toBe(2);
    expect(afterPlanning.getPath(13)).toEqual({
      anchorNodeId: 11,
      pathNodeIds: [12, 13],
    });
  });

  it("never traverses foreign classStart nodes or Ascendancy islands (even if Ascendancy nodes are allocated)", () => {
    const tree = makeSyntheticTree([
      {
        id: 1,
        name: "DRUID",
        kind: "classStart",
        classesStart: ["Druid"],
        stats: [],
        neighbors: [10, 100],
        x: 0,
        y: 0,
      },
      {
        id: 2,
        name: "WARRIOR",
        kind: "classStart",
        classesStart: ["Warrior"],
        stats: [],
        neighbors: [10, 11],
        x: 20,
        y: 0,
      },
      {
        id: 10,
        name: "Shared Border Small",
        kind: "small",
        stats: [],
        neighbors: [1, 2, 14],
        x: 10,
        y: 0,
      },
      {
        id: 11,
        name: "Far Notable",
        kind: "notable",
        stats: ["30% increased Fire Damage"],
        neighbors: [2, 16],
        x: 30,
        y: 0,
      },
      {
        id: 14,
        name: "Detour 1",
        kind: "small",
        stats: [],
        neighbors: [10, 15],
        x: 10,
        y: 10,
      },
      {
        id: 15,
        name: "Detour 2",
        kind: "small",
        stats: [],
        neighbors: [14, 16],
        x: 20,
        y: 10,
      },
      {
        id: 16,
        name: "Detour 3",
        kind: "small",
        stats: [],
        neighbors: [15, 11],
        x: 30,
        y: 10,
      },
      {
        id: 100,
        name: "Shaman",
        kind: "ascendancyStart",
        ascendancyName: "Shaman",
        stats: [],
        neighbors: [1, 101],
        x: -10,
        y: 0,
      },
      {
        id: 101,
        name: "Shaman Node 1",
        kind: "ascendancy",
        ascendancyName: "Shaman",
        stats: ["40% increased Fire Damage"],
        neighbors: [100, 102],
        x: -20,
        y: 0,
      },
      {
        id: 102,
        name: "Shaman Node 2",
        kind: "ascendancy",
        ascendancyName: "Shaman",
        stats: ["50% increased Fire Damage"],
        neighbors: [101],
        x: -30,
        y: 0,
      },
    ]);

    const bfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      allocatedNodeIds: [1, 101, 2],
    });
    expect(bfs.sourceNodeIds).toEqual([1]);
    expect(bfs.getDistance(11)).toBe(5);
    expect(bfs.getPath(11)).toEqual({
      anchorNodeId: 1,
      pathNodeIds: [10, 14, 15, 16, 11],
    });
    expect(bfs.getDistance(2)).toBeUndefined();
    expect(bfs.getDistance(100)).toBeUndefined();
    expect(bfs.getDistance(101)).toBeUndefined();
    expect(bfs.getDistance(102)).toBeUndefined();
  });

  it("blocks unlock-constrained nodes and decorative nodes until requirements are met", () => {
    const tree = makeSyntheticTree([
      {
        id: 1,
        name: "DRUID",
        kind: "classStart",
        classesStart: ["Druid"],
        stats: [],
        neighbors: [10, 20, 30],
        x: 0,
        y: 0,
      },
      {
        id: 10,
        name: "Oracle Locked Notable",
        kind: "notable",
        stats: ["20% increased Cold Damage"],
        neighbors: [1],
        x: 10,
        y: 0,
        unlock: { ascendancyName: "Oracle", nodeIds: [5571] },
      },
      {
        id: 20,
        name: "Multi-Node Locked Notable",
        kind: "notable",
        stats: ["30% increased Fire Damage"],
        neighbors: [1],
        x: 0,
        y: 10,
        unlock: { nodeIds: [100, 101] },
      },
      {
        id: 30,
        name: "Decorative Mastery",
        kind: "small",
        decorative: true,
        stats: [],
        neighbors: [1, 31],
        x: -10,
        y: 0,
      },
      {
        id: 31,
        name: "Behind Decorative",
        kind: "notable",
        stats: ["20% increased Armour"],
        neighbors: [30],
        x: -20,
        y: 0,
      },
      {
        id: 100,
        name: "Req A",
        kind: "small",
        stats: [],
        neighbors: [],
        x: 50,
        y: 50,
      },
      {
        id: 101,
        name: "Req B",
        kind: "small",
        stats: [],
        neighbors: [],
        x: 60,
        y: 50,
      },
      {
        id: 5571,
        name: "The Unseen Path",
        kind: "ascendancy",
        ascendancyName: "Oracle",
        stats: [],
        neighbors: [],
        x: -50,
        y: -50,
      },
    ]);

    const baseBfs = computePassiveTreeBfs(tree, { className: "Druid" });
    expect(baseBfs.getDistance(10)).toBeUndefined();
    expect(baseBfs.getDistance(20)).toBeUndefined();
    expect(baseBfs.getDistance(30)).toBeUndefined();
    expect(baseBfs.getDistance(31)).toBeUndefined();

    const oracleBfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      ascendancyName: "Oracle",
    });
    expect(oracleBfs.getDistance(10)).toBe(1);
    expect(oracleBfs.getDistance(20)).toBeUndefined();

    const allocatedOracleBfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      allocatedNodeIds: [5571],
    });
    expect(allocatedOracleBfs.getDistance(10)).toBe(1);

    const partialBfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      allocatedNodeIds: [100],
    });
    expect(partialBfs.getDistance(20)).toBeUndefined();

    const fullBfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      allocatedNodeIds: [100, 101],
    });
    expect(fullBfs.getDistance(20)).toBe(1);
  });
});

describe("notable-advisor (real PoE 2 1.0 tree.json BFS integration)", () => {
  const treeIndex = buildPassiveTreeIndex(realTree);

  it("reaches 998 notables and 38 keystones from Druid start (61525) without Oracle, matches all 10 reference paths, and unlocks Oracle nodes when Oracle is active (#203)", () => {
    const bfs = computePassiveTreeBfs(treeIndex, { className: "Druid" });
    expect(bfs.sourceNodeIds).toEqual([61525]);

    const reachableNotables = realTree.nodes.filter(
      (n) =>
        n.kind === "notable" &&
        !n.ascendancyName &&
        !n.anointOnly &&
        bfs.getDistance(n.id) !== undefined,
    );
    const reachableKeystones = realTree.nodes.filter(
      (n) =>
        n.kind === "keystone" &&
        !n.ascendancyName &&
        bfs.getDistance(n.id) !== undefined,
    );
    expect(reachableNotables).toHaveLength(998);
    expect(reachableKeystones).toHaveLength(38);

    // Every single path must be contiguous and NEVER enter foreign classStart, Ascendancy, or decorative nodes.
    // Collects violations, because one `expect` per step (tens of thousands) takes seconds.
    const forbiddenKinds = new Set(["classStart", "ascendancy", "ascendancyStart"]);
    const violations: string[] = [];
    for (const target of [...reachableNotables, ...reachableKeystones]) {
      const dist = bfs.getDistance(target.id)!;
      const path = bfs.getPath(target.id)!;
      if (
        dist < 1 ||
        path.pathNodeIds.length !== dist ||
        path.pathNodeIds.at(-1) !== target.id ||
        path.anchorNodeId !== 61525
      ) {
        violations.push(`${target.id}: wrong length or end points`);
      }

      let prevNode = treeIndex.getNodeById(path.anchorNodeId);
      for (const stepId of path.pathNodeIds) {
        const stepNode = treeIndex.getNodeById(stepId);
        if (
          !stepNode ||
          stepNode.decorative !== undefined ||
          forbiddenKinds.has(stepNode.kind)
        ) {
          violations.push(`${target.id}: enters forbidden node ${stepId}`);
        }
        if (!prevNode?.neighbors.includes(stepId)) {
          violations.push(`${target.id}: gap before ${stepId}`);
        }
        prevNode = stepNode;
      }
    }
    expect(violations).toEqual([]);

    // Reference shortest paths from Druid start 61525 (#203)
    const referencePaths: readonly [string, number, number][] = [
      ["Perpetual Freeze", 2863, 8],
      ["Insulating Hide", 48649, 8],
      ["Resilient Soul", 13505, 8],
      ["Sharpened Claw", 61703, 12],
      ["Wolf's Claw", 57921, 13],
      ["Swift Claw", 32353, 14],
      ["Heart Tissue", 35966, 14],
      ["Spirit of the Wolf", 3348, 19],
      ["Blood of the Wolf", 49214, 19],
      ["Frozen Claw", 20289, 20],
    ];
    for (const [name, nodeId, expectedDistance] of referencePaths) {
      expect(bfs.getDistance(nodeId), `${name} (${nodeId}) distance`).toBe(
        expectedDistance,
      );
    }

    // Oracle ascendancy unlocks Hidden Forms (479)
    expect(bfs.getDistance(479)).toBeUndefined();
    const oracleBfs = computePassiveTreeBfs(treeIndex, {
      className: "Druid",
      ascendancyName: "Oracle",
    });
    expect(oracleBfs.getDistance(479)).toBeGreaterThanOrEqual(1);
  });

  it("works consistently across other classes without crossing foreign class starts", () => {
    for (const [className, expectedStart] of [
      ["Warrior", 47175],
      ["Witch", 54447],
      ["Ranger", 50459],
      ["Monk", 44683],
    ] as const) {
      const bfs = computePassiveTreeBfs(treeIndex, { className });
      expect(bfs.sourceNodeIds).toEqual([expectedStart]);
      expect(bfs.reachableCount).toBeGreaterThan(2000);
      expect(bfs.getDistance(61525)).toBeUndefined();
    }
  });

  it("looks at every node once per Multi-Source BFS query", () => {
    let reads = 0;
    const nodes = realTree.nodes.map(
      (node) =>
        new Proxy(node, {
          get: (target, key) => {
            reads += 1;
            return Reflect.get(target, key);
          },
        }),
    );
    const index = buildPassiveTreeIndex({ ...realTree, nodes });
    reads = 0;
    const { reachableCount } = computePassiveTreeBfs(index, { className: "Druid" });
    expect(reachableCount).toBeGreaterThan(2000);
    // Locked nodes are looked at again from each neighbor. Building the index anew for a query
    // reads every node several times.
    expect(reads).toBeLessThan(1.5 * nodes.length);
  });
});
