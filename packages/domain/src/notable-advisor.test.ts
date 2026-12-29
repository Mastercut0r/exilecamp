import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  addSkillSlot,
  createEmptyBuildPlan,
  setSlotVariantSupports,
} from "./build-plan.js";
import type { ComboCatalog } from "./combo-graph.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
  PassiveNode,
} from "./data-types.js";
import {
  adviseNotables,
  buildPassiveTreeIndex,
  computePassiveTreeBfs,
  getNotableGoalCategoryLabel,
  NOTABLE_GOAL_CATEGORIES,
  resolveNotableAdvisorTags,
} from "./notable-advisor.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";

const realTree = rawTreeData as unknown as GeneratedTreeDataset;
const realSkills = rawSkillsData as unknown as GeneratedSkillsDataset;
const realSupports = rawSupportsData as unknown as GeneratedSupportsDataset;
const realCatalog: ComboCatalog = {
  skills: realSkills.skills,
  supports: realSupports.supports,
};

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

describe("notable-advisor (synthetic graph & scoring rules)", () => {
  it("computes exact Multi-Source BFS distances, paths, and shrinks distances with plannedNodeIds", () => {
    // Graph:
    // 1 (Druid classStart) -- 10 (small) -- 11 (Cold notable) -- 12 (small) -- 13 (Freeze keystone)
    //                      \- 20 (small) -- 21 (Armour notable)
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

    const initial = adviseNotables(tree, {
      className: "Druid",
      tags: ["Cold", "Freeze"],
    });

    expect(initial.sourceNodeIds).toEqual([1]);
    expect(initial.totalReachableTargets).toBe(3);

    const frostbite = initial.recommendations.find((r) => r.nodeId === 11);
    const permafrost = initial.recommendations.find((r) => r.nodeId === 13);
    const ironBark = initial.recommendations.find((r) => r.nodeId === 21);

    expect(frostbite).toBeDefined();
    expect(frostbite?.distance).toBe(2);
    expect(frostbite?.anchorNodeId).toBe(1);
    expect(frostbite?.pathNodeIds).toEqual([10, 11]);
    expect(frostbite?.matchedTags).toEqual(["Cold", "Freeze"]);
    expect(frostbite?.efficiency).toBeCloseTo(
      frostbite!.relevanceScore / frostbite!.distance,
      3,
    );

    expect(permafrost?.distance).toBe(4);
    expect(permafrost?.pathNodeIds).toEqual([10, 11, 12, 13]);
    expect(ironBark?.relevanceScore).toBe(0);
    expect(ironBark?.efficiency).toBe(0);

    // Now plan the path to Frostbite Core (10, 11):
    // - Frostbite Core is no longer recommended (already planned)
    // - Permafrost Keystone drops from distance 4 -> 2, anchored at 11!
    const afterPlanning = adviseNotables(tree, {
      className: "Druid",
      plannedNodeIds: frostbite!.pathNodeIds,
      tags: ["Cold", "Freeze"],
    });

    expect(afterPlanning.sourceNodeIds).toEqual([1, 10, 11]);
    expect(afterPlanning.recommendations.some((r) => r.nodeId === 11)).toBe(
      false,
    );
    const updatedPermafrost = afterPlanning.recommendations.find(
      (r) => r.nodeId === 13,
    );
    expect(updatedPermafrost?.distance).toBe(2);
    expect(updatedPermafrost?.anchorNodeId).toBe(11);
    expect(updatedPermafrost?.pathNodeIds).toEqual([12, 13]);
    expect(updatedPermafrost?.efficiency).toBeGreaterThan(
      permafrost!.efficiency,
    );
  });

  it("never traverses foreign classStart nodes or Ascendancy islands (even if Ascendancy nodes are allocated)", () => {
    // Short illegal shortcut through foreign classStart (2): 1 -> 10 -> 2 -> 11 (3 steps)
    // Valid main-tree detour: 1 -> 10 -> 14 -> 15 -> 16 -> 11 (5 steps)
    // Ascendancy island attached to classStart 1: 1 -> 100 (ascendancyStart) -> 101 (ascendancy) -> 102 (ascendancy)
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

    // Even if an imported PoB2 tree passes an ascendancy node (101) or foreign classStart (2) in allocatedNodeIds:
    const result = adviseNotables(tree, {
      className: "Druid",
      allocatedNodeIds: [1, 101, 2],
      tags: ["Fire"],
    });

    expect(result.sourceNodeIds).toEqual([1]);
    const farNotable = result.recommendations.find((r) => r.nodeId === 11);
    expect(farNotable).toBeDefined();
    expect(farNotable?.distance).toBe(5);
    expect(farNotable?.pathNodeIds).toEqual([10, 14, 15, 16, 11]);
    expect(farNotable?.pathNodeIds).not.toContain(2);

    // No ascendancy nodes ever appear in BFS or recommendations
    const bfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      allocatedNodeIds: [1, 101],
    });
    expect(bfs.getDistance(2)).toBeUndefined();
    expect(bfs.getDistance(100)).toBeUndefined();
    expect(bfs.getDistance(101)).toBeUndefined();
    expect(bfs.getDistance(102)).toBeUndefined();
  });

  it("separates anointOnly notables with recipes and avoids false-positive stat matches", () => {
    const tree = makeSyntheticTree([
      {
        id: 1,
        name: "DRUID",
        kind: "classStart",
        classesStart: ["Druid"],
        stats: [],
        neighbors: [20, 21, 22, 23],
        x: 0,
        y: 0,
      },
      {
        id: 20,
        name: "Shattering Blow",
        kind: "notable",
        stats: ["Break 30% increased Armour"],
        neighbors: [1],
        x: 10,
        y: 0,
      },
      {
        id: 21,
        name: "Arcane Barrier",
        kind: "notable",
        stats: ["25% increased maximum Energy Shield"],
        neighbors: [1],
        x: 0,
        y: 10,
      },
      {
        id: 22,
        name: "Resolute Pact",
        kind: "keystone",
        stats: ["Never deal Critical Hits", "Your Hits can't be Evaded"],
        neighbors: [1],
        x: -10,
        y: 0,
      },
      {
        id: 23,
        name: "Elemental Mastery",
        kind: "notable",
        stats: ["15% increased Elemental Damage"],
        neighbors: [1],
        x: 0,
        y: -10,
      },
      {
        id: 999,
        name: "Secret Anoint",
        kind: "notable",
        anointOnly: true,
        recipe: ["Fear", "Guilt", "Isolation"],
        stats: ["40% increased Cold Damage"],
        neighbors: [],
        x: 50,
        y: 50,
      },
    ]);

    // Defensive Armour query must NOT match "Break 30% increased Armour"
    const armourRes = adviseNotables(tree, {
      className: "Druid",
      tags: ["Armour"],
    });
    expect(
      armourRes.recommendations.find((r) => r.nodeId === 20)?.relevanceScore,
    ).toBe(0);

    // ArmourBreak query MUST match "Break 30% increased Armour"
    const breakRes = adviseNotables(tree, {
      className: "Druid",
      tags: ["ArmourBreak"],
    });
    expect(
      breakRes.recommendations.find((r) => r.nodeId === 20)?.matchedTags,
    ).toEqual(["ArmourBreak"]);

    // Block query must NOT falsely match "Energy Shield"
    const blockRes = adviseNotables(tree, {
      className: "Druid",
      tags: ["Block"],
    });
    expect(
      blockRes.recommendations.find((r) => r.nodeId === 21)?.relevanceScore,
    ).toBe(0);

    // Crit query must NOT boost "Never deal Critical Hits"
    const critRes = adviseNotables(tree, {
      className: "Druid",
      tags: ["Crit"],
    });
    expect(
      critRes.recommendations.find((r) => r.nodeId === 22)?.relevanceScore,
    ).toBe(0);

    // Anoint-only notable is separated with recipe and scored on Cold
    const coldRes = adviseNotables(tree, {
      className: "Druid",
      tags: ["Cold"],
    });
    expect(coldRes.recommendations.some((r) => r.nodeId === 999)).toBe(false);
    expect(coldRes.anointOnly).toHaveLength(1);
    expect(coldRes.anointOnly[0]?.nodeId).toBe(999);
    expect(coldRes.anointOnly[0]?.recipe).toEqual([
      "Fear",
      "Guilt",
      "Isolation",
    ]);
    expect(coldRes.anointOnly[0]?.matchedTags).toEqual(["Cold"]);
    // Direct Cold match (anoint) scores higher than secondary Elemental Damage match (node 23)
    const elemNotable = coldRes.recommendations.find((r) => r.nodeId === 23);
    expect(elemNotable?.relevanceScore).toBeGreaterThan(0);
    expect(coldRes.anointOnly[0]!.relevanceScore).toBeGreaterThan(
      elemNotable!.relevanceScore,
    );
  });

  it("handles missing/invalid seeds cleanly and provides localized goal labels", () => {
    const tree = makeSyntheticTree([
      {
        id: 1,
        name: "DRUID",
        kind: "classStart",
        classesStart: ["Druid"],
        stats: [],
        neighbors: [],
        x: 0,
        y: 0,
      },
      {
        id: 999,
        name: "Anoint Only",
        kind: "notable",
        anointOnly: true,
        recipe: ["Envy", "Greed", "Fear"],
        stats: ["20% increased Maximum Life"],
        neighbors: [],
        x: 10,
        y: 10,
      },
    ]);

    const res = adviseNotables(tree, {
      allocatedNodeIds: [123456789],
      className: "UnknownClass",
      tags: ["Life"],
    });
    expect(res.sourceNodeIds).toEqual([]);
    expect(res.recommendations).toEqual([]);
    expect(res.anointOnly).toHaveLength(1);

    for (const cat of NOTABLE_GOAL_CATEGORIES) {
      expect(getNotableGoalCategoryLabel(cat, "en").length).toBeGreaterThan(0);
      expect(getNotableGoalCategoryLabel(cat, "de").length).toBeGreaterThan(0);
    }
  });

  it("enforces unlock constraints (all nodeIds allocated OR matching ascendancyName) and blocks decorative nodes", () => {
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
        stats: ["30% increased Cold Damage"],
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

    // Without Oracle or allocated unlock nodes: 10, 20, 30, 31 are all unreachable
    const baseBfs = computePassiveTreeBfs(tree, { className: "Druid" });
    expect(baseBfs.getDistance(10)).toBeUndefined();
    expect(baseBfs.getDistance(20)).toBeUndefined();
    expect(baseBfs.getDistance(30)).toBeUndefined();
    expect(baseBfs.getDistance(31)).toBeUndefined();

    // Matching ascendancyName unlocks node 10
    const oracleBfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      ascendancyName: "Oracle",
    });
    expect(oracleBfs.getDistance(10)).toBe(1);
    expect(oracleBfs.getDistance(20)).toBeUndefined();

    // Allocated ascendancy node 5571 also unlocks node 10
    const allocatedOracleBfs = computePassiveTreeBfs(tree, {
      className: "Druid",
      allocatedNodeIds: [5571],
    });
    expect(allocatedOracleBfs.getDistance(10)).toBe(1);

    // Multi-node unlock requires ALL nodeIds to be allocated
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

  it("resolves classVariants via resolvePassiveNodeForClass and scores the class variant in adviseNotables", () => {
    const baseNode: PassiveNode = {
      id: 5777,
      name: "Deadly Swarm",
      localizedName: { en: "Deadly Swarm", de: "Tödlicher Schwarm" },
      kind: "notable",
      stats: ["Minions deal 15% increased Damage"],
      neighbors: [1],
      x: 10,
      y: 0,
      classVariants: {
        Druid: {
          name: "Natural Essence",
          stats: ["16% increased Armour", "16% increased maximum Energy Shield"],
        },
      },
    };

    expect(resolvePassiveNodeForClass(baseNode)).toBe(baseNode);
    expect(resolvePassiveNodeForClass(baseNode, "Witch")).toBe(baseNode);
    const druidNode = resolvePassiveNodeForClass(baseNode, "Druid");
    expect(druidNode.name).toBe("Natural Essence");
    expect(druidNode.localizedName).toEqual({ en: "Natural Essence" });
    expect(druidNode.stats).toEqual([
      "16% increased Armour",
      "16% increased maximum Energy Shield",
    ]);

    const tree = makeSyntheticTree([
      {
        id: 1,
        name: "DRUID",
        kind: "classStart",
        classesStart: ["Druid"],
        stats: [],
        neighbors: [5777],
        x: 0,
        y: 0,
      },
      {
        id: 2,
        name: "WARRIOR",
        kind: "classStart",
        classesStart: ["Warrior"],
        stats: [],
        neighbors: [5777],
        x: 20,
        y: 0,
      },
      { ...baseNode, neighbors: [1, 2] },
    ]);

    const druidRes = adviseNotables(tree, {
      className: "Druid",
      tags: ["Armour"],
    });
    expect(druidRes.recommendations[0]?.node.name).toBe("Natural Essence");
    expect(druidRes.recommendations[0]?.matchedTags).toEqual(["Armour"]);

    const warriorRes = adviseNotables(tree, {
      className: "Warrior",
      tags: ["Armour"],
    });
    expect(warriorRes.recommendations[0]?.node.name).toBe("Deadly Swarm");
    expect(warriorRes.recommendations[0]?.relevanceScore).toBe(0);
  });
});

describe("notable-advisor (real PoE 2 1.0 tree.json integration)", () => {
  const treeIndex = buildPassiveTreeIndex(realTree);

  it("reaches 998 notables and 38 keystones from Druid start (61525) without Oracle, matches all 10 reference paths, and unlocks Oracle nodes when Oracle is active (#203)", () => {
    const result = adviseNotables(treeIndex, {
      className: "Druid",
      tags: ["Shapeshift", "Cold", "Melee", "Freeze", "Armour"],
    });

    expect(result.sourceNodeIds).toEqual([61525]);
    expect(result.totalReachableTargets).toBe(998 + 38);
    expect(result.recommendations).toHaveLength(998 + 38);

    const notableCount = result.recommendations.filter(
      (r) => r.kind === "notable",
    ).length;
    const keystoneCount = result.recommendations.filter(
      (r) => r.kind === "keystone",
    ).length;
    expect(notableCount).toBe(998);
    expect(keystoneCount).toBe(38);

    // Every single path must be contiguous and NEVER enter any foreign classStart, Ascendancy, or decorative node
    for (const rec of result.recommendations) {
      expect(rec.distance).toBeGreaterThanOrEqual(1);
      expect(rec.pathNodeIds).toHaveLength(rec.distance);
      expect(rec.pathNodeIds[rec.pathNodeIds.length - 1]).toBe(rec.nodeId);
      expect(rec.anchorNodeId).toBe(61525);

      let prevNode = treeIndex.getNodeById(rec.anchorNodeId);
      expect(prevNode).toBeDefined();
      for (const stepId of rec.pathNodeIds) {
        const stepNode = treeIndex.getNodeById(stepId);
        expect(stepNode).toBeDefined();
        expect(stepNode?.decorative).toBeUndefined();
        expect(stepNode?.kind).not.toBe("classStart");
        expect(stepNode?.kind).not.toBe("ascendancy");
        expect(stepNode?.kind).not.toBe("ascendancyStart");
        expect(prevNode?.neighbors).toContain(stepId);
        prevNode = stepNode;
      }
    }

    // Reference shortest paths from Druid start 61525 (#203)
    const bfs = computePassiveTreeBfs(treeIndex, { className: "Druid" });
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
      expect(
        bfs.getDistance(nodeId),
        `${name} (${nodeId}) distance`,
      ).toBe(expectedDistance);
    }

    // Druid class variant for node 5777 (Natural Essence instead of Deadly Swarm)
    const node5777 = result.recommendations.find((r) => r.nodeId === 5777);
    expect(node5777?.node.name).toBe("Natural Essence");
    expect(node5777?.matchedTags).toContain("Armour");

    // Oracle ascendancy (or allocated 5571) unlocks Oracle notables such as Hidden Forms (479)
    expect(result.recommendations.some((r) => r.nodeId === 479)).toBe(false);
    const oraclePlan = createEmptyBuildPlan({
      id: "druid-oracle",
      name: "Oracle Test",
      className: "Druid",
      ascendancyName: "Oracle",
      focusTags: ["Shapeshift"],
    });
    const oracleResult = adviseNotables(treeIndex, { buildPlan: oraclePlan });
    expect(oracleResult.recommendations.some((r) => r.nodeId === 479)).toBe(true);
    expect(oracleResult.totalReachableTargets).toBeGreaterThan(result.totalReachableTargets);

    // All 17 anoint-only notables are reported separately with non-empty recipes
    expect(result.anointOnly).toHaveLength(17);
    for (const anoint of result.anointOnly) {
      expect(anoint.node.anointOnly).toBe(true);
      expect(anoint.recipe.length).toBeGreaterThan(0);
      expect(
        result.recommendations.some((r) => r.nodeId === anoint.nodeId),
      ).toBe(false);
    }
  });

  it("works consistently across other classes without crossing foreign class starts", () => {
    for (const [className, expectedStart] of [
      ["Warrior", 47175],
      ["Witch", 54447],
      ["Ranger", 50459],
      ["Monk", 44683],
    ] as const) {
      const res = adviseNotables(treeIndex, {
        className,
        tags: ["Life"],
      });
      expect(res.sourceNodeIds).toEqual([expectedStart]);
      expect(res.totalReachableTargets).toBe(998 + 38);
      expect(res.anointOnly).toHaveLength(17);
    }
  });

  it("ranks relevant Druid Shapeshift notables high and supports build-wide vs single-skill focus + live planning", () => {
    let plan = createEmptyBuildPlan({
      id: "druid-shapeshift-test",
      name: "Frost Wolf / Molten Bear Druid",
      className: "Druid",
      ascendancyName: "Shaman",
      focusTags: ["Shapeshift", "Cold", "Melee", "Armour"],
    });
    plan = addSkillSlot(plan, {
      id: "slot-clear",
      role: "clear",
      skillId: "LunarAssault",
    });
    plan = addSkillSlot(plan, {
      id: "slot-payoff",
      role: "payoff",
      skillId: "MoltenCrash",
    });
    plan = setSlotVariantSupports(plan, "slot-clear", undefined, [
      "BitingFrostSupport",
    ]);

    const buildWideTags = resolveNotableAdvisorTags({
      buildPlan: plan,
      catalog: realCatalog,
    });
    expect(buildWideTags.tags).toEqual(
      expect.arrayContaining(["Shapeshift", "Cold", "Freeze", "Rage", "Slam"]),
    );

    const buildWide = adviseNotables(treeIndex, {
      buildPlan: plan,
      catalog: realCatalog,
      maxDistance: 15,
      onlyRelevant: true,
    });
    expect(buildWide.sourceNodeIds).toEqual([61525]);
    expect(buildWide.recommendations.length).toBeGreaterThan(10);
    // Top recommendations should match relevant tags and be sorted by efficiency descending
    for (let i = 1; i < buildWide.recommendations.length; i += 1) {
      expect(buildWide.recommendations[i - 1]!.efficiency).toBeGreaterThanOrEqual(
        buildWide.recommendations[i]!.efficiency,
      );
    }

    // Single-slot focus: Molten Crash (Bear / Fire / Slam / Rage) vs Lunar Assault (Wolf / Cold / Freeze)
    const moltenOnly = adviseNotables(treeIndex, {
      buildPlan: plan,
      catalog: realCatalog,
      slotId: "slot-payoff",
      onlyRelevant: true,
      limit: 10,
    });
    expect(moltenOnly.activeTags).toEqual(
      expect.arrayContaining(["Bear", "Slam", "Rage", "Fire"]),
    );
    expect(moltenOnly.activeTags).not.toContain("Freeze");

    const lunarOnly = adviseNotables(treeIndex, {
      buildPlan: plan,
      catalog: realCatalog,
      slotId: "slot-clear",
      onlyRelevant: true,
      limit: 10,
    });
    expect(lunarOnly.activeTags).toEqual(
      expect.arrayContaining(["Wolf", "Cold", "Freeze"]),
    );
    expect(lunarOnly.activeTags).not.toContain("Rage");

    // Interactive planning: planning the top recommendation removes it and reduces/preserves other distances
    const topPick = buildWide.recommendations[0]!;
    const afterPlan = adviseNotables(treeIndex, {
      buildPlan: plan,
      catalog: realCatalog,
      plannedNodeIds: topPick.pathNodeIds,
    });
    expect(afterPlan.recommendations.some((r) => r.nodeId === topPick.nodeId)).toBe(
      false,
    );
    const secondPick = buildWide.recommendations[1]!;
    const secondAfter = afterPlan.recommendations.find(
      (r) => r.nodeId === secondPick.nodeId,
    );
    if (secondAfter) {
      expect(secondAfter.distance).toBeLessThanOrEqual(secondPick.distance);
    }

    // Filters: keystones only, goal categories
    const keystonesOnly = adviseNotables(treeIndex, {
      buildPlan: plan,
      catalog: realCatalog,
      nodeKind: "keystone",
    });
    expect(keystonesOnly.recommendations).toHaveLength(38);
    expect(
      keystonesOnly.recommendations.every((r) => r.kind === "keystone"),
    ).toBe(true);

    const defenseOnly = adviseNotables(treeIndex, {
      buildPlan: plan,
      catalog: realCatalog,
      goalCategories: ["defense"],
    });
    expect(defenseOnly.recommendations.length).toBeGreaterThan(50);
    expect(
      defenseOnly.recommendations.every((r) =>
        r.goalCategories.includes("defense"),
      ),
    ).toBe(true);
  });

  it("runs full 5,443-node Multi-Source BFS + scoring in < 10 ms", () => {
    // Warm up JIT once before timing
    adviseNotables(treeIndex, {
      className: "Druid",
      tags: ["Shapeshift", "Cold", "Melee", "Freeze", "Armour", "Life"],
    });

    const iterations = 10;
    const start = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      const result = adviseNotables(treeIndex, {
        className: "Druid",
        allocatedNodeIds: [61525],
        tags: [
          "Shapeshift",
          "Bear",
          "Cold",
          "Melee",
          "Slam",
          "Freeze",
          "Rage",
          "Armour",
          "Life",
        ],
      });
      expect(result.totalReachableTargets).toBe(998 + 38);
    }
    const avgBudgetMs = process.env.CI ? 25 : 10;
    const avgMs = (performance.now() - start) / iterations;
    expect(avgMs).toBeLessThan(avgBudgetMs);

    // Also verify a completely fresh index build + query stays fast
    // (shared CI runners have CPU contention jitter, so allow a wider budget there)
    const freshBudgetMs = process.env.CI ? 50 : 10;
    const freshStart = performance.now();
    const freshIndex = buildPassiveTreeIndex(realTree);
    const freshResult = adviseNotables(freshIndex, {
      className: "Druid",
      tags: ["Shapeshift", "Cold", "Melee", "Freeze", "Armour"],
    });
    const freshElapsedMs = performance.now() - freshStart;
    expect(freshResult.totalReachableTargets).toBe(998 + 38);
    expect(freshElapsedMs).toBeLessThan(freshBudgetMs);
  });
});
