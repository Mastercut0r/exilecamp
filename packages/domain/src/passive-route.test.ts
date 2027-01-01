import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import { fastestRunMs } from "./__fixtures__/fastest-run.js";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import {
  setPassiveMark,
  updateBuildPlanMeta,
  type BuildPlan,
  type PassiveMark,
  type PassiveMarkPriority,
} from "./build-plan.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
  PassiveNode,
} from "./data-types.js";
import {
  buildPassiveTreeIndex,
  type PassiveTreeIndex,
} from "./notable-advisor.js";
import { assessPassives, type PassiveFit } from "./passive-fit.js";
import {
  collectAffordableNodeIds,
  collectRouteNodeIds,
  evaluateRouteProgress,
  measureExtraPoints,
  planPassiveRoute,
  suggestRouteHints,
  measureExtraPointsInSteps,
  planPassiveRouteInSteps,
  EXTRA_POINTS_BATCH_LIMIT,
  suggestRouteHintsInSteps,
  type PassiveRoute,
} from "./passive-route.js";
import {
  assessSurvival,
  evaluateSurvivalCoverage,
  type SurvivalFit,
} from "./passive-survival.js";

const realTree = rawTreeData as unknown as GeneratedTreeDataset;
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};
const treeIndex = buildPassiveTreeIndex(realTree);
const DRUID_START = 61525;

function idOf(name: string): number {
  const node = realTree.nodes.find(
    (n) =>
      !n.ascendancyName &&
      (n.kind === "notable" || n.kind === "keystone") &&
      n.name === name,
  );
  if (!node) throw new Error(`Missing notable '${name}'`);
  return node.id;
}

function withMarks(
  plan: BuildPlan,
  marks: readonly PassiveMark[],
  importedNodeIds: readonly number[] = plan.meta.importedNodeIds,
): BuildPlan {
  return {
    ...plan,
    meta: { ...plan.meta, importedNodeIds },
    passivePlan: { marks },
  };
}

function markNames(
  names: readonly string[],
  must: readonly string[] = [],
): PassiveMark[] {
  return names.map((name) => ({
    nodeId: idOf(name),
    priority: must.includes(name) ? "must" : "nice",
  }));
}

const referenceAssessment = {
  fits: assessPassives({
    tree: treeIndex,
    buildPlan: REFERENCE_WOLF_BUILD,
    catalog,
  }).fits,
  survival: assessSurvival({
    tree: treeIndex,
    buildPlan: REFERENCE_WOLF_BUILD,
    catalog,
  }).fits,
};

function planReference(buildPlan: BuildPlan): PassiveRoute {
  return planPassiveRoute({ tree: treeIndex, buildPlan, ...referenceAssessment });
}

function expectValidTree(route: PassiveRoute, tree: PassiveTreeIndex): void {
  const roots = new Set(route.rootNodeIds);
  expect(route.totalPoints).toBe(route.nodeIds.length);
  expect([...route.parentById.keys()].sort((a, b) => a - b)).toEqual(
    route.nodeIds,
  );
  for (const nodeId of route.nodeIds) {
    expect(roots.has(nodeId)).toBe(false);
    // Following the parents always ends at a root: connected and free of cycles.
    const seen = new Set<number>();
    let current = nodeId;
    while (!roots.has(current)) {
      expect(seen.has(current)).toBe(false);
      seen.add(current);
      const parent = route.parentById.get(current)!;
      expect(tree.getNodeById(current)!.neighbors).toContain(parent);
      current = parent;
    }
  }
  const targets = new Set(route.steps.map((step) => step.nodeId));
  const parents = new Set(route.parentById.values());
  for (const nodeId of route.nodeIds) {
    if (!parents.has(nodeId)) expect(targets.has(nodeId)).toBe(true);
  }
  for (const target of targets) expect(route.nodeIds).toContain(target);
  expectAllocationOrder(route);
}

/** Allocating step by step from the roots: every step costs points and skips no target. */
function expectAllocationOrder(route: PassiveRoute): void {
  const targets = new Set(route.steps.map((step) => step.nodeId));
  const taken = new Set<number>();
  route.steps.forEach((step, i) => {
    const path: number[] = [];
    let current: number | undefined = step.nodeId;
    while (route.parentById.has(current!) && !taken.has(current!)) {
      path.push(current!);
      current = route.parentById.get(current!);
    }
    expect(path.filter((nodeId) => targets.has(nodeId))).toEqual([step.nodeId]);
    for (const nodeId of path) taken.add(nodeId);
    expect(step.order).toBe(i + 1);
    expect(step.addedPoints).toBe(path.length);
    expect(step.cumulativePoints).toBe(taken.size);
    expect(collectAffordableNodeIds(route, step.cumulativePoints)).toEqual(taken);
  });
  expect(taken.size).toBe(route.totalPoints);

  // Targets on the way are free: all `must` are done after the points they need anyway.
  const must = route.steps.filter((step) => step.priority === "must");
  expect(must.at(-1)?.cumulativePoints ?? 0).toBe(
    collectRouteNodeIds(route, must.map((step) => step.nodeId)).size,
  );
}

const SEVEN = [
  "Perpetual Freeze",
  "Swift Claw",
  "Spirit of the Wolf",
  "Frozen Claw",
  "Blood of the Wolf",
  "Wolf's Claw",
  "Insulating Hide",
];
const EIGHT = [
  "Perpetual Freeze",
  "Swift Claw",
  "Spirit of the Wolf",
  "Frozen Claw",
  "Blood of the Wolf",
  "Insulating Hide",
  "Resilient Soul",
  "Heart Tissue",
];
const SIX = [
  "Spirit of the Wolf",
  "Frozen Claw",
  "Blood of the Wolf",
  "Swift Claw",
  "Sharpened Claw",
  "Primal Rage",
];
const EIGHT_MUST = [
  "Perpetual Freeze",
  "Resilient Soul",
  "Swift Claw",
  "Spirit of the Wolf",
];

describe("planPassiveRoute – reference build", () => {
  it.each([
    [SEVEN, 45],
    [EIGHT, 48],
    [SIX, 35],
  ])("connects %j with the fewest points", (names, points) => {
    const route = planReference(
      withMarks(REFERENCE_WOLF_BUILD, markNames(names)),
    );
    expect(route.totalPoints).toBe(points);
    expect(route.exact).toBe(true);
    expect(route.rootNodeIds).toEqual([DRUID_START]);
    expectValidTree(route, treeIndex);
  });

  it("reaches three must targets with 24 points and names the next one", () => {
    const route = planReference(
      withMarks(REFERENCE_WOLF_BUILD, markNames(EIGHT, EIGHT_MUST)),
    );
    const progress = evaluateRouteProgress(route, 24);
    expect([...progress.reachedNodeIds].sort((a, b) => a - b)).toEqual(
      EIGHT_MUST.slice(0, 3)
        .map(idOf)
        .sort((a, b) => a - b),
    );
    expect(progress.next?.nodeId).toBe(idOf("Spirit of the Wolf"));
    expect(progress.usedPoints).toBe(route.steps[2]!.cumulativePoints);
    expect(route.steps[3]!.cumulativePoints).toBe(
      24 + progress.next!.missingPoints,
    );
    expect(evaluateRouteProgress(route)).toEqual({
      reachedNodeIds: route.steps.map((step) => step.nodeId),
      usedPoints: 48,
    });
  });

  it("prices Hide of the Bear at 3 and Piercing Claw at 0 extra points", () => {
    const total = (names: readonly string[]) =>
      planReference(withMarks(REFERENCE_WOLF_BUILD, markNames(names)))
        .totalPoints;
    expect(total([...EIGHT, "Hide of the Bear"])).toBe(51);
    expect(total([...EIGHT, "Piercing Claw"])).toBe(48);
  });

  it("does not depend on the order of marks or imported nodes", () => {
    const marks = markNames([...EIGHT, "Primal Rage", "Sharpened Claw"], EIGHT_MUST);
    for (const subset of [marks, marks.slice(0, 7)]) {
      const expected = planReference(withMarks(REFERENCE_WOLF_BUILD, subset));
      const orders = [
        [...subset].reverse(),
        [...subset].sort((a, b) => a.nodeId - b.nodeId),
        [...subset.slice(3), ...subset.slice(0, 3)],
      ];
      for (const order of orders) {
        expect(planReference(withMarks(REFERENCE_WOLF_BUILD, order))).toEqual(
          expected,
        );
      }
    }
  });

  it("numbers the wolf example from #264 in the order it is allocated", () => {
    // The tree data uses the base names. In brackets: what a Druid sees.
    const must = [
      "Bestial Rage",
      "Spirit of the Wolf",
      "Piercing Claw",
      "Battle Fever",
      "Primal Rage",
    ];
    const nice = [
      "Devoted Protector", // Bastion of the Forest
      "Bolstering Presence", // Harbinger of Disaster
      "Sharpened Claw",
      "Deadly Swarm", // Natural Essence
      "Swift Claw",
      "Radial Force",
      "Cirel of Tarth's Light",
      "Cruel Fate", // Primal Spirit
      "Hide of the Bear",
      "Blood of the Wolf",
      "Frozen Claw",
      "Sturdy Metal",
      "Relentless",
    ];
    const route = planReference(
      withMarks(REFERENCE_WOLF_BUILD, markNames([...must, ...nice], must)),
    );
    expect(route.totalPoints).toBe(73);
    expectValidTree(route, treeIndex);
    expect(
      route.steps.map((step) => [
        treeIndex.getNodeById(step.nodeId)!.name,
        step.cumulativePoints,
      ]),
    ).toEqual([
      ["Devoted Protector", 5],
      ["Bolstering Presence", 8],
      ["Bestial Rage", 17],
      ["Spirit of the Wolf", 27],
      ["Sharpened Claw", 35],
      ["Piercing Claw", 37],
      ["Battle Fever", 43],
      ["Primal Rage", 47],
      ["Deadly Swarm", 49],
      ["Swift Claw", 50],
      ["Radial Force", 51],
      ["Hide of the Bear", 54],
      ["Cruel Fate", 56],
      ["Cirel of Tarth's Light", 59],
      ["Blood of the Wolf", 62],
      ["Frozen Claw", 64],
      ["Sturdy Metal", 71],
      ["Relentless", 73],
    ]);
    expect(evaluateRouteProgress(route, 30)).toEqual({
      reachedNodeIds: route.steps.slice(0, 4).map((step) => step.nodeId),
      usedPoints: 27,
      next: { nodeId: idOf("Sharpened Claw"), missingPoints: 5 },
    });
  });

  it("keeps marks on class change and starts the new route elsewhere", () => {
    const druid = withMarks(REFERENCE_WOLF_BUILD, markNames(SIX));
    const ranger = updateBuildPlanMeta(druid, {
      className: "Ranger",
      ascendancyName: null,
    });
    expect(ranger.passivePlan).toEqual(druid.passivePlan);
    const route = planReference(ranger);
    expect(route.rootNodeIds).toEqual([
      treeIndex.getClassStartNodeId("Ranger"),
    ]);
    expect(route.steps).toHaveLength(6);
    expectValidTree(route, treeIndex);
  });

  it("uses imported nodes for free, including separate islands", () => {
    const base = planReference(withMarks(REFERENCE_WOLF_BUILD, markNames(SIX)));
    const target = idOf("Primal Rage");
    // Own everything up to one target plus a disconnected node next to another target.
    const owned: number[] = [];
    for (
      let id = base.parentById.get(target)!;
      id !== DRUID_START;
      id = base.parentById.get(id)!
    ) {
      owned.push(id);
    }
    const island = base.parentById.get(idOf("Frozen Claw"))!;
    const plan = withMarks(REFERENCE_WOLF_BUILD, markNames(SIX), [
      ...owned,
      island,
    ]);
    const route = planReference(plan);
    expect(route.steps.find((s) => s.nodeId === target)?.addedPoints).toBe(1);
    expect(route.totalPoints).toBeLessThanOrEqual(
      base.totalPoints - new Set([...owned, island]).size,
    );
    expect(route.parentById.get(idOf("Frozen Claw"))).toBe(island);
    expectValidTree(route, treeIndex);

    const ownedTarget = planReference(
      withMarks(REFERENCE_WOLF_BUILD, markNames(["Primal Rage"]), [target]),
    );
    expect(ownedTarget).toMatchObject({
      totalPoints: 0,
      alreadyOwned: [target],
      steps: [],
    });
  });

  it("lists unreachable marks with their reason", () => {
    const anoint = realTree.nodes.find((n) => n.anointOnly)!.id;
    const locked = realTree.nodes.find(
      (n) => n.unlock?.ascendancyName === "Oracle" && n.kind === "notable",
    )!.id;
    const ascendancy = realTree.nodes.find((n) => n.kind === "ascendancy")!.id;
    const marks = [anoint, locked, ascendancy, 99_999_999].map(
      (nodeId): PassiveMark => ({ nodeId, priority: "must" }),
    );
    const route = planReference(withMarks(REFERENCE_WOLF_BUILD, marks));
    expect(new Map(route.unreachable.map((u) => [u.nodeId, u.reason]))).toEqual(
      new Map([
        [anoint, "anointOnly"],
        [locked, "locked"],
        [ascendancy, "noPath"],
        [99_999_999, "unknownNode"],
      ]),
    );
    expect(route.totalPoints).toBe(0);

    const oracle = planReference(
      withMarks(
        updateBuildPlanMeta(REFERENCE_WOLF_BUILD, { ascendancyName: "Oracle" }),
        [{ nodeId: locked, priority: "must" }],
      ),
    );
    expect(oracle.unreachable).toEqual([]);
    expectValidTree(oracle, treeIndex);
  });

  it("returns an empty route without marks", () => {
    const route = planReference(REFERENCE_WOLF_BUILD);
    expect(route).toMatchObject({
      totalPoints: 0,
      nodeIds: [],
      steps: [],
      alreadyOwned: [],
      unreachable: [],
      exact: true,
    });
    expect(evaluateRouteProgress(route, 20)).toEqual({
      reachedNodeIds: [],
      usedPoints: 0,
    });
    expect(
      suggestRouteHints({
        tree: treeIndex,
        buildPlan: REFERENCE_WOLF_BUILD,
        ...referenceAssessment,
        route,
        coverage: evaluateSurvivalCoverage([], referenceAssessment.survival, []),
      }),
    ).toEqual([]);
  });

  it("never charges for a ninth target that already lies on the route", () => {
    const reachable = realTree.nodes.filter(
      (n) =>
        n.kind === "notable" &&
        !n.ascendancyName &&
        !n.unlock &&
        !n.anointOnly &&
        n.neighbors.length > 0,
    );
    let checked = 0;
    for (let offset = 0; offset < 2; offset += 1) {
      const marks = reachable
        .filter((_, i) => i % 97 === offset * 11)
        .slice(0, 8)
        .map((n): PassiveMark => ({ nodeId: n.id, priority: "nice" }));
      expect(marks).toHaveLength(8);
      const route = planReference(withMarks(REFERENCE_WOLF_BUILD, marks));
      const free = reachable.find(
        (n) =>
          route.nodeIds.includes(n.id) && !marks.some((m) => m.nodeId === n.id),
      );
      if (!free) continue;
      checked += 1;
      const extended = planReference(
        withMarks(REFERENCE_WOLF_BUILD, [
          ...marks,
          { nodeId: free.id, priority: "nice" },
        ]),
      );
      expect(extended.totalPoints).toBe(route.totalPoints);
      expect(extended.exact).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("stays valid with 20 targets", () => {
    const targets = realTree.nodes
      .filter(
        (n) =>
          n.kind === "notable" &&
          !n.ascendancyName &&
          !n.unlock &&
          !n.anointOnly &&
          n.neighbors.length > 0,
      )
      .filter((_, i) => i % 40 === 0)
      .slice(0, 20);
    const route = planReference(
      withMarks(
        REFERENCE_WOLF_BUILD,
        targets.map((n) => ({ nodeId: n.id, priority: "nice" as const })),
      ),
    );
    expect(route.steps).toHaveLength(20);
    expect(route.exact).toBe(false);
    expectValidTree(route, treeIndex);
  });

  it.each([8, 9, 10, 12, 20])(
    "calculates route, extra points and hints for %i targets in short steps",
    (count) => {
      const marks = [...referenceAssessment.fits.values()]
        .filter(({ status, nodeId }) => {
          const node = treeIndex.getNodeById(nodeId)!;
          return (
            status === "fits" &&
            !node.unlock &&
            !node.anointOnly &&
            node.neighbors.length > 0
          );
        })
        .sort((a, b) => b.score - a.score || a.nodeId - b.nodeId)
        .slice(0, count)
        .map(({ nodeId }): PassiveMark => ({ nodeId, priority: "nice" }));
      const buildPlan = withMarks(REFERENCE_WOLF_BUILD, marks);
      const route = planReference(buildPlan);
      expect(route.steps).toHaveLength(count);
      const input = {
        tree: treeIndex,
        buildPlan,
        ...referenceAssessment,
        route,
        coverage: evaluateSurvivalCoverage(
          marks.map((mark) => mark.nodeId),
          referenceAssessment.survival,
          buildPlan.focusTags,
        ),
      };
      const nodeIds =
        count < EXTRA_POINTS_BATCH_LIMIT
          ? [...referenceAssessment.fits.keys()]
          : [...referenceAssessment.fits.keys()].slice(0, 2);
      const calculations = {
        route: () => planPassiveRouteInSteps(input),
        points: () => measureExtraPointsInSteps({ ...input, nodeIds }),
        hints: () => suggestRouteHintsInSteps(input),
      };
      for (const [name, calculate] of Object.entries(calculations)) {
        // Other processes only slow a run down, so the fastest run of each step counts.
        const fastest: number[] = [];
        for (let run = 0; run < 3; run += 1) {
          const steps = calculate();
          for (let i = 0, done = false; !done; i += 1) {
            const start = performance.now();
            done = steps.next().done === true;
            const duration = performance.now() - start;
            fastest[i] = Math.min(fastest[i] ?? Infinity, duration);
          }
        }
        expect(Math.max(...fastest), name).toBeLessThan(40);
      }
    },
    30_000,
  );

  it("solves 8 targets on the real tree quickly", () => {
    const plan = withMarks(REFERENCE_WOLF_BUILD, markNames(EIGHT, EIGHT_MUST));
    planReference(plan);
    expect(fastestRunMs(5, () => planReference(plan))).toBeLessThan(300);
  });
});

// ---------------------------------------------------------------------------
// Synthetic graphs
// ---------------------------------------------------------------------------

const START = 1;

function makeTree(edges: readonly (readonly [number, number])[]): PassiveTreeIndex {
  const neighbors = new Map<number, Set<number>>([[START, new Set()]]);
  for (const [a, b] of edges) {
    if (!neighbors.has(a)) neighbors.set(a, new Set());
    if (!neighbors.has(b)) neighbors.set(b, new Set());
    neighbors.get(a)!.add(b);
    neighbors.get(b)!.add(a);
  }
  const nodes: PassiveNode[] = [...neighbors].map(([id, ids]) => ({
    id,
    name: `Node ${id}`,
    kind: id === START ? "classStart" : "notable",
    stats: [],
    neighbors: [...ids].sort((a, b) => a - b),
    x: 0,
    y: 0,
  }));
  return buildPassiveTreeIndex({
    meta: realTree.meta,
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    classes: [{ name: "Druid", startNodeId: START, ascendancies: [] }],
    nodes,
  });
}

function offenseFit(nodeId: number, score = 100): [number, PassiveFit] {
  return [
    nodeId,
    {
      nodeId,
      status: "fits",
      benefits: [],
      matchedGoals: [],
      conditions: [],
      enemyStates: [],
      drawbacks: [],
      score,
      reasons: [],
    },
  ];
}

function lifeFit(nodeId: number, score = 100): [number, SurvivalFit] {
  return [
    nodeId,
    {
      nodeId,
      status: "fits",
      pillars: ["lifePool"],
      matchedGoals: ["Life"],
      conditions: [],
      enemyStates: [],
      conflictsWithGoals: [],
      drawbacks: [],
      score,
      reasons: [],
    },
  ];
}

function syntheticInput(options: {
  readonly tree: PassiveTreeIndex;
  readonly marks: Readonly<Record<number, PassiveMarkPriority>>;
  readonly imported?: readonly number[];
  readonly fits?: readonly [number, PassiveFit][];
  readonly survival?: readonly [number, SurvivalFit][];
}) {
  let buildPlan: BuildPlan = {
    ...REFERENCE_WOLF_BUILD,
    focusTags: ["Life"],
    meta: {
      ...REFERENCE_WOLF_BUILD.meta,
      importedNodeIds: options.imported ?? [],
    },
  };
  for (const [nodeId, priority] of Object.entries(options.marks)) {
    buildPlan = setPassiveMark(buildPlan, Number(nodeId), priority);
  }
  return {
    tree: options.tree,
    buildPlan,
    fits: new Map(options.fits ?? []),
    survival: new Map(options.survival ?? []),
  };
}

function hintsFor(input: ReturnType<typeof syntheticInput>) {
  return suggestRouteHints({
    ...input,
    route: planPassiveRoute(input),
    coverage: evaluateSurvivalCoverage(
      input.buildPlan.passivePlan!.marks.map((mark) => mark.nodeId),
      input.survival,
      input.buildPlan.focusTags,
      undefined,
      input.buildPlan.meta.importedNodeIds,
    ),
  });
}

/** Smallest number of new nodes that connects all targets, by trying every node subset. */
function solveExhaustively(
  tree: PassiveTreeIndex,
  roots: ReadonlySet<number>,
  targets: readonly number[],
): number {
  const free = tree.dataset.nodes
    .map((n) => n.id)
    .filter((id) => !roots.has(id) && !targets.includes(id));
  let best = Infinity;
  for (let mask = 0; mask < 1 << free.length; mask += 1) {
    const chosen = new Set(targets);
    free.forEach((id, i) => {
      if (mask & (1 << i)) chosen.add(id);
    });
    if (chosen.size >= best) continue;
    const queue = [...roots];
    const seen = new Set(queue);
    while (queue.length > 0) {
      for (const id of tree.getNodeById(queue.pop()!)!.neighbors) {
        if (chosen.has(id) && !seen.has(id)) {
          seen.add(id);
          queue.push(id);
        }
      }
    }
    if (targets.every((id) => seen.has(id))) best = chosen.size;
  }
  return best;
}

describe("planPassiveRoute – synthetic graphs", () => {
  it("matches an exhaustive search on random graphs", () => {
    let seed = 205;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * limit);
    };
    for (let round = 0; round < 60; round += 1) {
      const size = 13;
      const edges: [number, number][] = [];
      for (let id = 2; id <= size; id += 1) edges.push([id, 1 + random(id - 1)]);
      for (let i = 0; i < 6; i += 1) {
        const a = 1 + random(size);
        const b = 1 + random(size);
        if (a !== b) edges.push([a, b]);
      }
      const tree = makeTree(edges);
      const imported = round % 3 === 0 ? [2 + random(size - 1)] : [];
      const roots = new Set([START, ...imported]);
      const targets = new Set<number>();
      while (targets.size < 1 + (round % 5)) {
        const id = 2 + random(size - 1);
        if (!roots.has(id)) targets.add(id);
      }
      const route = planPassiveRoute(
        syntheticInput({
          tree,
          imported,
          marks: Object.fromEntries(
            [...targets].map((id) => [id, id % 2 ? "must" : "nice"]),
          ),
        }),
      );
      expect(route.totalPoints).toBe(
        solveExhaustively(tree, roots, [...targets]),
      );
      expectValidTree(route, tree);
    }
  });

  it("prefers fitting notables, then smaller IDs, among equally cheap routes", () => {
    const tree = makeTree([
      [START, 10],
      [START, 20],
      [10, 30],
      [20, 30],
    ]);
    const marks = { 30: "nice" } as const;
    expect(planPassiveRoute(syntheticInput({ tree, marks })).nodeIds).toEqual([
      10, 30,
    ]);
    expect(
      planPassiveRoute(syntheticInput({ tree, marks, fits: [offenseFit(20)] }))
        .nodeIds,
    ).toEqual([20, 30]);
  });

  it("orders must before nice and inserts survival after two offensive targets", () => {
    // Separate branches of length 1..5 from the start.
    const tree = makeTree([
      [START, 11],
      [START, 21], [21, 22],
      [START, 31], [31, 32], [32, 33],
      [START, 41], [41, 42], [42, 43], [43, 44],
      [START, 51],
    ]);
    const route = planPassiveRoute(
      syntheticInput({
        tree,
        marks: { 11: "must", 22: "must", 33: "must", 44: "must", 51: "nice" },
        survival: [lifeFit(44)],
      }),
    );
    expect(route.steps.map((s) => s.nodeId)).toEqual([11, 22, 44, 33, 51]);
    expect(route.steps.map((s) => s.addedPoints)).toEqual([1, 2, 4, 3, 1]);
  });

  it("takes marked nodes on the way first, whatever their priority", () => {
    // 11 - 12 - 13 - 14 with 13 - 21 - 22 as a branch and 31 next to the path.
    const tree = makeTree([
      [START, 11], [11, 12], [12, 13], [13, 14],
      [13, 21], [21, 22],
      [11, 31],
    ]);
    const input = syntheticInput({
      tree,
      marks: { 11: "nice", 13: "nice", 14: "must", 22: "must", 31: "nice" },
    });
    const route = planPassiveRoute(input);
    expect(
      route.steps.map((s) => [s.nodeId, s.priority, s.addedPoints]),
    ).toEqual([
      [11, "nice", 1],
      [13, "nice", 2],
      [14, "must", 1],
      [22, "must", 2],
      // One point next to the path, but no detour before the last `must`.
      [31, "nice", 1],
    ]);
    expectValidTree(route, tree);

    const reversed = [...input.buildPlan.passivePlan!.marks].reverse();
    expect(
      planPassiveRoute({
        ...input,
        buildPlan: withMarks(input.buildPlan, reversed),
      }),
    ).toEqual(route);
  });

  it("starts at imported nodes and leaves out owned targets", () => {
    const tree = makeTree([
      [START, 11], [11, 12], [12, 13], [13, 14], [14, 15],
    ]);
    const route = planPassiveRoute(
      syntheticInput({
        tree,
        imported: [11, 12],
        marks: { 12: "nice", 14: "nice", 15: "must" },
      }),
    );
    expect(route.alreadyOwned).toEqual([12]);
    expect(route.steps.map((s) => [s.nodeId, s.addedPoints])).toEqual([
      [14, 2],
      [15, 1],
    ]);
    expectValidTree(route, tree);
  });

  it("counts nodes on the way for the survival rule", () => {
    const tree = makeTree([
      [START, 11], [11, 12],
      [START, 21], [21, 22], [22, 23],
      [START, 31], [31, 32], [32, 33], [33, 34],
    ]);
    const orderWith = (survivalIds: readonly number[]) =>
      planPassiveRoute(
        syntheticInput({
          tree,
          marks: { 11: "nice", 12: "must", 23: "must", 34: "must" },
          survival: survivalIds.map((id) => lifeFit(id)),
        }),
      ).steps.map((s) => s.nodeId);
    // 11 and 12 are two offensive targets in a row.
    expect(orderWith([34])).toEqual([11, 12, 34, 23]);
    // A survival target on the way interrupts the streak.
    expect(orderWith([12, 34])).toEqual([11, 12, 23, 34]);
  });

  it("spends the points of a limit exactly in the recommended order", () => {
    const tree = makeTree([
      [START, 11], [11, 12],
      [START, 21], [21, 22], [22, 23],
    ]);
    const route = planPassiveRoute(
      syntheticInput({ tree, marks: { 11: "nice", 12: "must", 23: "must" } }),
    );
    expect(evaluateRouteProgress(route, 1)).toEqual({
      reachedNodeIds: [11],
      usedPoints: 1,
      next: { nodeId: 12, missingPoints: 1 },
    });
    expect(evaluateRouteProgress(route, 3)).toEqual({
      reachedNodeIds: [11, 12],
      usedPoints: 2,
      next: { nodeId: 23, missingPoints: 2 },
    });
    // The third point is the first one on the path to 23.
    expect([...collectAffordableNodeIds(route, 3)]).toEqual([11, 12, 21]);
    expect([...collectAffordableNodeIds(route)]).toEqual([11, 12, 21, 22, 23]);
  });
});

describe("measureExtraPoints", () => {
  it("returns the distance from the start without marks and the real extra with marks", () => {
    const targets = ["Hide of the Bear", "Piercing Claw", "Primal Rage"].map(idOf);
    const anoint = realTree.nodes.find((n) => n.anointOnly)!.id;
    for (const names of [[], EIGHT, [...EIGHT, "Sharpened Claw"]]) {
      const buildPlan = withMarks(REFERENCE_WOLF_BUILD, markNames(names));
      const route = planReference(buildPlan);
      const extra = measureExtraPoints({
        tree: treeIndex,
        buildPlan,
        ...referenceAssessment,
        route,
        nodeIds: [...targets, anoint, DRUID_START],
      });
      expect(extra.has(anoint)).toBe(false);
      expect(extra.get(DRUID_START)).toBe(0);
      for (const nodeId of targets) {
        expect(extra.get(nodeId)).toBe(
          planReference(setPassiveMark(buildPlan, nodeId, "nice")).totalPoints -
            route.totalPoints,
        );
      }
    }
  });
});

describe("suggestRouteHints", () => {
  // 11 -> 12 -> 13 (marked). 12 -> 14 is an offensive, 13 -> 21..25 a survival branch.
  const edges: [number, number][] = [
    [START, 11], [11, 12], [12, 13],
    [12, 14],
    [13, 21], [21, 22], [22, 23], [23, 24], [24, 25],
    [START, 31], [31, 32], [32, 33],
  ];

  it("offers on-the-way, cheap and saving hints without duplicates", () => {
    const input = syntheticInput({
      tree: makeTree(edges),
      marks: { 13: "must", 33: "nice" },
      fits: [offenseFit(11), offenseFit(14), offenseFit(13), offenseFit(24)],
      survival: [lifeFit(25)],
    });
    expect(hintsFor(input)).toEqual([
      { kind: "onTheWay", nodeId: 11 },
      { kind: "cheapAddition", nodeId: 25, extraPoints: 5, forGoal: "Life" },
      { kind: "saving", nodeId: 33, savedPoints: 3 },
      { kind: "cheapAddition", nodeId: 14, extraPoints: 1 },
    ]);
  });

  it("never suggests dropping a survival target its goal still needs", () => {
    const hintsWith = (survivalIds: readonly number[], imported: readonly number[] = []) =>
      hintsFor(
        syntheticInput({
          tree: makeTree(edges),
          imported,
          marks: { 13: "must", 25: "must", 33: "nice" },
          survival: survivalIds.map((id) => lifeFit(id)),
        }),
      ).filter((hint) => hint.kind === "saving");
    expect(hintsWith([25, 33])).toEqual([]);
    expect(hintsWith([13, 25, 33])).toEqual([
      { kind: "saving", nodeId: 33, savedPoints: 3 },
    ]);
    // An allocated notable covers the goal like a marked one.
    expect(hintsWith([11, 25, 33], [11])).toEqual([
      { kind: "saving", nodeId: 33, savedPoints: 3 },
    ]);
  });

  it.each([
    ["within", EIGHT],
    ["beyond", [...EIGHT, "Primal Rage", "Sharpened Claw"]],
  ])("matches recalculated routes on the real tree %s the exact range", (_, names) => {
    const buildPlan = withMarks(
      REFERENCE_WOLF_BUILD,
      markNames(names, EIGHT_MUST),
    );
    const route = planReference(buildPlan);
    const hints = suggestRouteHints({
      tree: treeIndex,
      buildPlan,
      ...referenceAssessment,
      route,
      coverage: evaluateSurvivalCoverage(
        names.map(idOf),
        referenceAssessment.survival,
        buildPlan.focusTags,
      ),
    });
    expect(hints.length).toBeGreaterThan(0);
    expect(hints.length).toBeLessThanOrEqual(5);
    expect(new Set(hints.map((h) => h.nodeId)).size).toBe(hints.length);
    for (const hint of hints) {
      const total = planReference(
        setPassiveMark(
          buildPlan,
          hint.nodeId,
          hint.kind === "saving" ? null : "nice",
        ),
      ).totalPoints;
      const expected =
        hint.kind === "saving"
          ? route.totalPoints - hint.savedPoints
          : hint.kind === "cheapAddition"
            ? route.totalPoints + hint.extraPoints
            : route.totalPoints;
      // Beyond the exact range, an extra target may even reveal a cheaper route.
      if (hint.kind === "onTheWay") {
        expect(total).toBeLessThanOrEqual(expected);
      } else {
        expect(total).toBe(expected);
      }
    }
  });
});
