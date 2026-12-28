import { describe, expect, it } from "vitest";
import rawTreeData from "../../../data/generated/tree.json";
import {
  addPlannedPassiveTarget,
  clearPlannedPassiveTargets,
  createEmptyBuildPlan,
  getPlannedPassiveNodeIds,
  getTotalPlannedPointCount,
  parseBuildPlanJson,
  removePlannedPassiveTarget,
  serializeBuildPlanJson,
  updateBuildPlanMeta,
} from "./build-plan.js";
import type { GeneratedTreeDataset, PassiveNode } from "./data-types.js";
import {
  adviseNotables,
  buildPassiveTreeIndex,
} from "./notable-advisor.js";
import {
  buildNotablePathPreview,
  classifyAnointRelevance,
  classifyNotableEfficiency,
  isAttributeTravelNode,
} from "./notable-advisor-view.js";

const realTree = rawTreeData as unknown as GeneratedTreeDataset;
const realTreeIndex = buildPassiveTreeIndex(realTree);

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

describe("build-plan plannedNodes lifecycle & validation", () => {
  const syntheticTree = makeSyntheticTree([
    {
      id: 1,
      name: "DRUID",
      kind: "classStart",
      classesStart: ["Druid"],
      stats: [],
      neighbors: [10],
      x: 0,
      y: 0,
    },
    {
      id: 10,
      name: "Attribute",
      kind: "small",
      stats: ["+5 to any Attribute"],
      neighbors: [1, 11, 20],
      x: 20,
      y: 0,
    },
    {
      id: 11,
      name: "Frostbite Core",
      kind: "notable",
      stats: ["25% increased Cold Damage"],
      neighbors: [10, 12],
      x: 40,
      y: 0,
    },
    {
      id: 12,
      name: "Cold Small",
      kind: "small",
      stats: ["10% increased Cold Damage"],
      neighbors: [11, 13],
      x: 60,
      y: 0,
    },
    {
      id: 13,
      name: "Glacial Heart",
      kind: "notable",
      stats: ["30% increased Freeze Buildup"],
      neighbors: [12],
      x: 80,
      y: 0,
    },
    {
      id: 20,
      name: "Bark Skin",
      kind: "small",
      stats: ["15% increased Armour"],
      neighbors: [10, 21],
      x: 20,
      y: 30,
    },
    {
      id: 21,
      name: "Ironhide",
      kind: "notable",
      stats: ["40% increased Armour"],
      neighbors: [20],
      x: 40,
      y: 30,
    },
  ]);

  it("plans targets incrementally, sums unique points, and round-trips through Schema v1 JSON", () => {
    let plan = createEmptyBuildPlan({
      id: "build-1",
      name: "Wolf Druid",
      className: "Druid",
      focusTags: ["Cold", "Freeze"],
    });

    expect(plan.plannedNodes).toBeUndefined();
    expect(getTotalPlannedPointCount(plan)).toBe(0);

    // Step 1: plan node 11 via [10, 11] -> +2 pts
    plan = addPlannedPassiveTarget(plan, {
      targetNodeId: 11,
      pathNodeIds: [10, 11],
    });
    expect(plan.plannedNodes).toHaveLength(1);
    expect(plan.plannedNodes?.[0]?.pathNodeIds).toEqual([10, 11]);
    expect(getTotalPlannedPointCount(plan)).toBe(2);

    // Step 2: plan node 21 via [10, 20, 21] -> strips already-planned 10 -> [20, 21] (+2 pts, total 4)
    plan = addPlannedPassiveTarget(plan, {
      targetNodeId: 21,
      pathNodeIds: [10, 20, 21],
    });
    expect(plan.plannedNodes).toHaveLength(2);
    expect(plan.plannedNodes?.[1]?.pathNodeIds).toEqual([20, 21]);
    expect(getPlannedPassiveNodeIds(plan)).toEqual([10, 11, 20, 21]);
    expect(getTotalPlannedPointCount(plan)).toBe(4);

    // Duplicate target is a no-op
    expect(
      addPlannedPassiveTarget(plan, {
        targetNodeId: 11,
        pathNodeIds: [10, 11],
      }),
    ).toBe(plan);

    // Schema v1 JSON round-trip preserves plannedNodes
    const serialized = serializeBuildPlanJson(plan);
    const parsed = parseBuildPlanJson(serialized);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.buildPlan.plannedNodes).toEqual(plan.plannedNodes);
    }
  });

  it("re-routes remaining targets cleanly when removing an earlier step", () => {
    let plan = createEmptyBuildPlan({
      id: "build-2",
      name: "Wolf Druid",
      className: "Druid",
    });

    // Step 1: 11 via [10, 11]
    plan = addPlannedPassiveTarget(plan, {
      targetNodeId: 11,
      pathNodeIds: [10, 11],
    });
    // Step 2: 21 attached to 10 via [20, 21]
    plan = addPlannedPassiveTarget(plan, {
      targetNodeId: 21,
      pathNodeIds: [20, 21],
    });

    // Remove Step 1 (11) -> Step 2 (21) must re-route from class start (1) through [10, 20, 21]
    const afterRemoveFirst = removePlannedPassiveTarget(
      plan,
      11,
      syntheticTree,
    );
    expect(afterRemoveFirst.plannedNodes).toEqual([
      {
        targetNodeId: 21,
        pathNodeIds: [10, 20, 21],
      },
    ]);
    expect(getTotalPlannedPointCount(afterRemoveFirst)).toBe(3);

    // Remove last remaining step -> omits plannedNodes cleanly
    const afterClear = removePlannedPassiveTarget(
      afterRemoveFirst,
      21,
      syntheticTree,
    );
    expect(afterClear.plannedNodes).toBeUndefined();
    expect(getTotalPlannedPointCount(afterClear)).toBe(0);
  });

  it("clears plannedNodes on clearPlannedPassiveTargets and on class change without imported tree", () => {
    let plan = createEmptyBuildPlan({
      id: "build-3",
      name: "Wolf Druid",
      className: "Druid",
    });
    plan = addPlannedPassiveTarget(plan, {
      targetNodeId: 11,
      pathNodeIds: [10, 11],
    });

    expect(clearPlannedPassiveTargets(plan).plannedNodes).toBeUndefined();

    const switchedClass = updateBuildPlanMeta(plan, { className: "Warrior" });
    expect(switchedClass.plannedNodes).toBeUndefined();
  });

  it("rejects malformed plannedNodes in Schema v1 JSON validation", () => {
    const valid = createEmptyBuildPlan({
      id: "build-4",
      name: "Valid",
      className: "Druid",
    });
    const invalidJson = JSON.stringify({
      ...valid,
      plannedNodes: [{ targetNodeId: -5, pathNodeIds: [] }],
    });
    const result = parseBuildPlanJson(invalidJson);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(
        result.issues.some((issue) => issue.code === "INVALID_PLANNED_NODES"),
      ).toBe(true);
    }
  });
});

describe("notable-advisor-view (efficiency tiers & SVG path preview)", () => {
  it("classifies efficiency and anoint relevance into clear tiers", () => {
    expect(
      classifyNotableEfficiency({ relevanceScore: 2.8, efficiency: 0.35 }),
    ).toBe("top");
    expect(
      classifyNotableEfficiency({ relevanceScore: 1.8, efficiency: 0.15 }),
    ).toBe("strong");
    expect(
      classifyNotableEfficiency({ relevanceScore: 1.2, efficiency: 0.08 }),
    ).toBe("moderate");
    expect(
      classifyNotableEfficiency({ relevanceScore: 1.2, efficiency: 0.04 }),
    ).toBe("longPath");
    expect(
      classifyNotableEfficiency({ relevanceScore: 0, efficiency: 0 }),
    ).toBe("neutral");

    expect(classifyAnointRelevance({ relevanceScore: 2.5 })).toBe("top");
    expect(classifyAnointRelevance({ relevanceScore: 1.5 })).toBe("strong");
    expect(classifyAnointRelevance({ relevanceScore: 0.6 })).toBe("moderate");
    expect(classifyAnointRelevance({ relevanceScore: 0 })).toBe("neutral");
  });

  it("detects attribute travel nodes accurately", () => {
    expect(
      isAttributeTravelNode({
        kind: "small",
        name: "Attribute",
        stats: ["+5 to any Attribute"],
      }),
    ).toBe(true);
    expect(
      isAttributeTravelNode({
        kind: "small",
        name: "Cold Damage",
        stats: ["12% increased Cold Damage"],
      }),
    ).toBe(false);
    expect(
      isAttributeTravelNode({
        kind: "notable",
        name: "Attribute",
        stats: ["+20 to Strength"],
      }),
    ).toBe(false);
  });

  it("builds a bounded, aspect-preserving SVG path preview with neighborhood context on real tree.json", () => {
    const result = adviseNotables(realTreeIndex, {
      className: "Druid",
      tags: ["Shapeshift", "Wolf", "Cold", "Freeze"],
      maxDistance: 15,
      limit: 5,
    });
    const topRec = result.recommendations[0];
    expect(topRec).toBeDefined();

    const preview = buildNotablePathPreview(realTreeIndex, topRec!, {
      className: "Druid",
      width: 440,
      height: 270,
      padding: 32,
    });

    expect(preview.anchorNodeId).toBe(topRec!.anchorNodeId);
    expect(preview.targetNodeId).toBe(topRec!.nodeId);
    expect(preview.travelSummary.totalNewPoints).toBe(topRec!.distance);

    const targetNode = preview.nodes.find((n) => n.role === "target");
    const anchorNode = preview.nodes.find((n) => n.role === "anchor");
    const pathNodes = preview.nodes.filter((n) => n.role === "path");
    const contextNodes = preview.nodes.filter((n) => n.role === "context");
    const pathEdges = preview.edges.filter((e) => e.role === "path");

    expect(targetNode?.nodeId).toBe(topRec!.nodeId);
    expect(anchorNode?.nodeId).toBe(topRec!.anchorNodeId);
    expect(pathNodes.length).toBe(topRec!.distance - 1);
    expect(contextNodes.length).toBeGreaterThan(0);
    expect(pathEdges.length).toBe(topRec!.distance);

    // All projected coordinates stay cleanly inside the viewport padding
    for (const node of preview.nodes) {
      expect(node.cx).toBeGreaterThanOrEqual(31.9);
      expect(node.cx).toBeLessThanOrEqual(440 - 31.9);
      expect(node.cy).toBeGreaterThanOrEqual(31.9);
      expect(node.cy).toBeLessThanOrEqual(270 - 31.9);
    }

    // Travel summary counts add up to distance - 1 intermediate steps
    const intermediateTotal =
      preview.travelSummary.attributeNodes +
      preview.travelSummary.smallPassiveNodes +
      preview.travelSummary.intermediateNotables;
    expect(intermediateTotal).toBe(topRec!.distance - 1);
  });
});
