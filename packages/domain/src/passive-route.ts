import type {
  BuildPlan,
  PassiveMark,
  PassiveMarkPriority,
} from "./build-plan-types.js";
import {
  computePassiveTreeBfs,
  isUnlockSatisfied,
  type PassiveTreeBfsResult,
  type PassiveTreeIndex,
} from "./notable-advisor.js";
import type { PassiveFit } from "./passive-fit.js";
import {
  MAX_EXACT_TARGETS,
  MAX_NODE_QUALITY,
  buildSpanningParents,
  createSteinerGraph,
  finishSteps,
  measureDistancesFromTree,
  solveSteinerTree,
  solveWithEachAdded,
  solveWithEachRemoved,
  type SteinerGraph,
  type Steps,
} from "./passive-steiner.js";
import {
  SURVIVAL_GUIDE,
  isActiveSurvivalFit,
  isRelevantSurvivalFit,
  type SurvivalCoverage,
  type SurvivalFit,
} from "./passive-survival.js";

// ---------------------------------------------------------------------------
// Public Contract (#205)
// ---------------------------------------------------------------------------

export type { Steps };

export interface PassiveRouteStep {
  readonly nodeId: number;
  readonly priority: PassiveMarkPriority;
  /** Recommended order, 1..n. */
  readonly order: number;
  /** Points needed on top of all previous steps, at least 1. */
  readonly addedPoints: number;
  readonly cumulativePoints: number;
}

export type PassiveRouteUnreachableReason =
  | "anointOnly"
  | "locked"
  | "noPath"
  | "unknownNode";

export interface PassiveRoute {
  readonly totalPoints: number;
  /** Class start and/or imported nodes, all available as starting points at no cost. */
  readonly rootNodeIds: readonly number[];
  /** All new nodes, sorted by ID. */
  readonly nodeIds: readonly number[];
  /** Tree structure: parent of every new node. Roots have no entry. */
  readonly parentById: ReadonlyMap<number, number>;
  readonly steps: readonly PassiveRouteStep[];
  readonly alreadyOwned: readonly number[];
  readonly unreachable: readonly {
    readonly nodeId: number;
    readonly reason: PassiveRouteUnreachableReason;
  }[];
  /** `false` when the route is a close approximation (more than 9 targets). */
  readonly exact: boolean;
}

export interface PassiveRouteProgress {
  /** Reached targets in recommended order (without `alreadyOwned`). */
  readonly reachedNodeIds: readonly number[];
  readonly usedPoints: number;
  readonly next?: { readonly nodeId: number; readonly missingPoints: number };
}

export type PassiveRouteHint =
  | { readonly kind: "onTheWay"; readonly nodeId: number }
  | {
      readonly kind: "cheapAddition";
      readonly nodeId: number;
      readonly extraPoints: number;
      readonly forGoal?: string;
    }
  | {
      readonly kind: "saving";
      readonly nodeId: number;
      readonly savedPoints: number;
    };

export interface PlanPassiveRouteInput {
  readonly tree: PassiveTreeIndex;
  readonly buildPlan: BuildPlan;
  readonly fits: ReadonlyMap<number, PassiveFit>;
  readonly survival: ReadonlyMap<number, SurvivalFit>;
}

export interface SuggestRouteHintsInput extends PlanPassiveRouteInput {
  /** Result of `planPassiveRoute` for the same input. */
  readonly route: PassiveRoute;
  /** Result of `evaluateSurvivalCoverage` for the marked and allocated nodes. */
  readonly coverage: SurvivalCoverage;
}

/** Adjustable UX heuristics, not game rules. */
export const PASSIVE_ROUTE_GUIDE = {
  maxOffenseStreak: 2, // after 2 offensive targets in a row, a survival target follows
  maxHints: 5,
  maxExtraPoints: 3,
  maxExtraPointsForGoal: 5, // for goals that are still "open" or "thin"
  minSavedPoints: 2,
} as const;

/**
 * Beyond the exact range every hint needs its own route calculation, so only the most
 * promising candidates are recomputed.
 */
const MAX_RECOMPUTED = { onTheWay: 3, cheapAddition: 6, saving: 3 } as const;

// ---------------------------------------------------------------------------
// Fit Quality
// ---------------------------------------------------------------------------

/** Maps scores to 1..MAX_NODE_QUALITY by dense rank. Equal scores share a quality. */
function rankQualities(
  scores: readonly (readonly [nodeId: number, score: number])[],
): Map<number, number> {
  const distinct = [...new Set(scores.map(([, score]) => score))].sort(
    (a, b) => a - b,
  );
  const qualityByScore = new Map(
    distinct.map((score, i) => [
      score,
      Math.ceil(((i + 1) / distinct.length) * MAX_NODE_QUALITY),
    ]),
  );
  return new Map(
    scores.map(([nodeId, score]) => [nodeId, qualityByScore.get(score)!]),
  );
}

/**
 * Comparable quality of every fitting passive. Offensive (#204) and survival (#211) scores use
 * different scales, so each is ranked on its own and a node keeps its better placement.
 * Nodes that weaken a selected defensive goal never count as fitting.
 */
function buildFitQualities(input: PlanPassiveRouteInput): Map<number, number> {
  const { fits, survival, buildPlan } = input;
  const weakensGoal = (nodeId: number) =>
    (survival.get(nodeId)?.conflictsWithGoals.length ?? 0) > 0;

  const offenseScores: [number, number][] = [];
  for (const [nodeId, fit] of fits) {
    if (fit.status !== "fits" && fit.status !== "situational") continue;
    if (!weakensGoal(nodeId)) offenseScores.push([nodeId, fit.score]);
  }
  const survivalScores: [number, number][] = [];
  for (const [nodeId, fit] of survival) {
    if (!isRelevantSurvivalFit(fit, buildPlan.focusTags)) continue;
    if (!weakensGoal(nodeId)) survivalScores.push([nodeId, fit.score]);
  }

  const qualities = rankQualities(offenseScores);
  for (const [nodeId, quality] of rankQualities(survivalScores)) {
    qualities.set(nodeId, Math.max(quality, qualities.get(nodeId) ?? 0));
  }
  return qualities;
}

// ---------------------------------------------------------------------------
// Route Graph
// ---------------------------------------------------------------------------

interface RouteGraph {
  readonly graph: SteinerGraph;
  readonly bfs: PassiveTreeBfsResult;
  /** Node IDs by graph index. Index 0 is the contracted root. */
  readonly nodeIds: readonly number[];
  readonly indexById: ReadonlyMap<number, number>;
}

/**
 * Graph of all nodes the character may enter. Reachability comes from
 * `computePassiveTreeBfs`, which already excludes locked and decorative nodes, foreign class
 * starts, and Ascendancy islands.
 */
function buildRouteGraph(
  input: PlanPassiveRouteInput,
  qualities: ReadonlyMap<number, number>,
): RouteGraph {
  const { tree, buildPlan } = input;
  const bfs = computePassiveTreeBfs(tree, {
    allocatedNodeIds: buildPlan.meta.importedNodeIds,
    className: buildPlan.meta.className,
    ascendancyName: buildPlan.meta.ascendancyName,
  });

  const newNodeIds = tree.dataset.nodes
    .map((node) => node.id)
    .filter((nodeId) => (bfs.getDistance(nodeId) ?? 0) > 0)
    .sort((a, b) => a - b);
  const nodeIds = [-1, ...newNodeIds];
  const indexById = new Map(newNodeIds.map((nodeId, i) => [nodeId, i + 1]));

  const rootNeighbors = new Set<number>();
  const adjacency = nodeIds.map((nodeId, index): number[] => {
    if (index === 0) return [];
    const neighbors = new Set<number>();
    for (const neighborId of tree.getNodeById(nodeId)!.neighbors) {
      if (bfs.getDistance(neighborId) === 0) {
        neighbors.add(0);
        rootNeighbors.add(index);
      } else {
        const neighbor = indexById.get(neighborId);
        if (neighbor !== undefined) neighbors.add(neighbor);
      }
    }
    return [...neighbors].sort((a, b) => a - b);
  });
  adjacency[0] = [...rootNeighbors].sort((a, b) => a - b);

  return {
    graph: createSteinerGraph(
      adjacency,
      0,
      (index) => qualities.get(nodeIds[index]!) ?? 0,
    ),
    bfs,
    nodeIds,
    indexById,
  };
}

function findUnreachableReason(
  nodeId: number,
  { tree, buildPlan }: PlanPassiveRouteInput,
): PassiveRouteUnreachableReason {
  const node = tree.getNodeById(nodeId);
  if (!node) return "unknownNode";
  if (node.anointOnly) return "anointOnly";
  if (
    node.unlock &&
    !isUnlockSatisfied(
      node.unlock,
      new Set(buildPlan.meta.importedNodeIds),
      buildPlan.meta.ascendancyName?.trim().toLowerCase() || undefined,
    )
  ) {
    return "locked";
  }
  return "noPath";
}

// ---------------------------------------------------------------------------
// Route Planning
// ---------------------------------------------------------------------------

/**
 * Routes with fewer targets answer `measureExtraPoints` for any number of nodes in a single
 * calculation. From here on every node costs its own one, so callers should ask in small steps.
 */
export const EXTRA_POINTS_BATCH_LIMIT = MAX_EXACT_TARGETS;

export interface MeasureExtraPointsInput extends PlanPassiveRouteInput {
  /** Result of `planPassiveRoute` for the same input. */
  readonly route: PassiveRoute;
  readonly nodeIds: readonly number[];
}

/** `measureExtraPointsInSteps` in one go. May take several hundred milliseconds. */
export function measureExtraPoints(
  input: MeasureExtraPointsInput,
): ReadonlyMap<number, number> {
  return finishSteps(measureExtraPointsInSteps(input));
}

/**
 * Points the recalculated route needs on top of the current one when each of `nodeIds` is added
 * on its own. Nodes that cannot be reached by the tree path are missing from the result.
 */
export function* measureExtraPointsInSteps(
  input: MeasureExtraPointsInput,
): Steps<ReadonlyMap<number, number>> {
  const { route, nodeIds } = input;
  const { graph, bfs, indexById } = buildRouteGraph(
    input,
    buildFitQualities(input),
  );
  yield;
  const extraPoints = new Map<number, number>();
  const onRoute = new Set(route.nodeIds);
  const candidates: number[] = [];
  for (const nodeId of new Set(nodeIds)) {
    if (onRoute.has(nodeId) || bfs.getDistance(nodeId) === 0) {
      extraPoints.set(nodeId, 0);
    } else if (indexById.has(nodeId)) {
      candidates.push(nodeId);
    }
  }
  const totals = yield* solveWithEachAdded(
    graph,
    route.steps
      .map((step) => indexById.get(step.nodeId)!)
      .sort((a, b) => a - b),
    candidates.map((nodeId) => indexById.get(nodeId)!),
  );
  candidates.forEach((nodeId, i) => {
    // An approximated route can even get shorter with one more target.
    extraPoints.set(nodeId, Math.max(0, totals[i]! - route.totalPoints));
  });
  return extraPoints;
}

/** New nodes between `nodeId` (inclusive) and the already taken part of the route. */
function collectMissingPath(
  nodeId: number,
  parentById: ReadonlyMap<number, number>,
  taken: ReadonlySet<number>,
): number[] {
  const path: number[] = [];
  let current: number | undefined = nodeId;
  while (
    current !== undefined &&
    parentById.has(current) &&
    !taken.has(current)
  ) {
    path.push(current);
    current = parentById.get(current);
  }
  return path;
}

/**
 * Orders the targets the way they are allocated from the start: `must` before `nice`, cheapest
 * first. Other targets on the path to the next one come before it, whatever their priority.
 */
function orderSteps(
  marks: readonly PassiveMark[],
  parentById: ReadonlyMap<number, number>,
  qualities: ReadonlyMap<number, number>,
  survival: ReadonlyMap<number, SurvivalFit>,
): PassiveRouteStep[] {
  const steps: PassiveRouteStep[] = [];
  const taken = new Set<number>();
  const openById = new Map(marks.map((mark) => [mark.nodeId, mark]));
  let offenseStreak = 0;

  const findNextPath = (priority: PassiveMarkPriority) => {
    const open = [...openById.values()].filter(
      (mark) => mark.priority === priority,
    );
    const openSurvival = open.filter((mark) =>
      isActiveSurvivalFit(survival.get(mark.nodeId)),
    );
    const candidates =
      offenseStreak >= PASSIVE_ROUTE_GUIDE.maxOffenseStreak &&
      openSurvival.length > 0
        ? openSurvival
        : open;
    return candidates
      .map(({ nodeId }) => ({
        nodeId,
        path: collectMissingPath(nodeId, parentById, taken),
      }))
      .sort(
        (a, b) =>
          a.path.length - b.path.length ||
          (qualities.get(b.nodeId) ?? 0) - (qualities.get(a.nodeId) ?? 0) ||
          a.nodeId - b.nodeId,
      )[0]?.path;
  };

  for (const priority of ["must", "nice"] as const) {
    let path: number[] | undefined;
    while ((path = findNextPath(priority))) {
      for (const nodeId of path.reverse()) {
        taken.add(nodeId);
        const mark = openById.get(nodeId);
        if (!mark) continue;
        openById.delete(nodeId);
        steps.push({
          nodeId,
          priority: mark.priority,
          order: steps.length + 1,
          addedPoints: taken.size - (steps.at(-1)?.cumulativePoints ?? 0),
          cumulativePoints: taken.size,
        });
        offenseStreak = isActiveSurvivalFit(survival.get(nodeId))
          ? 0
          : offenseStreak + 1;
      }
    }
  }
  return steps;
}

/** `planPassiveRouteInSteps` in one go. May take more than a hundred milliseconds. */
export function planPassiveRoute(input: PlanPassiveRouteInput): PassiveRoute {
  return finishSteps(planPassiveRouteInSteps(input));
}

/**
 * Connects all marked passives with as few new points as possible and recommends an order.
 * The result is derived from the plan and independent of the order of its marks.
 */
export function* planPassiveRouteInSteps(
  input: PlanPassiveRouteInput,
): Steps<PassiveRoute> {
  const { buildPlan, survival, tree } = input;
  const qualities = buildFitQualities(input);
  const { graph, bfs, nodeIds, indexById } = buildRouteGraph(input, qualities);
  yield;
  const imported = new Set(buildPlan.meta.importedNodeIds);
  const marks = [...(buildPlan.passivePlan?.marks ?? [])].sort(
    (a, b) => a.nodeId - b.nodeId,
  );

  const alreadyOwned: number[] = [];
  const unreachable: {
    nodeId: number;
    reason: PassiveRouteUnreachableReason;
  }[] = [];
  const targetMarks: PassiveMark[] = [];
  for (const mark of marks) {
    const { nodeId } = mark;
    if (indexById.has(nodeId)) {
      targetMarks.push(mark);
    } else if (
      bfs.getDistance(nodeId) === 0 ||
      (imported.has(nodeId) && tree.getNodeById(nodeId))
    ) {
      alreadyOwned.push(nodeId);
    } else {
      unreachable.push({ nodeId, reason: findUnreachableReason(nodeId, input) });
    }
  }

  const solution = yield* solveSteinerTree(
    graph,
    targetMarks.map((mark) => indexById.get(mark.nodeId)!),
  );

  const parentById = new Map<number, number>();
  for (const [node, parent] of buildSpanningParents(
    graph,
    new Set(solution.nodes),
  )) {
    const nodeId = nodeIds[node]!;
    parentById.set(
      nodeId,
      parent === graph.root
        ? Math.min(
            ...tree
              .getNodeById(nodeId)!
              .neighbors.filter((id) => bfs.getDistance(id) === 0),
          )
        : nodeIds[parent]!,
    );
  }

  return {
    totalPoints: solution.nodes.length,
    rootNodeIds: [...bfs.sourceNodeIds].sort((a, b) => a - b),
    nodeIds: solution.nodes.map((node) => nodeIds[node]!),
    parentById,
    steps: orderSteps(targetMarks, parentById, qualities, survival),
    alreadyOwned,
    unreachable,
    exact: solution.exact,
  };
}

/** Equal for two inputs with the same route. Calculating it is fast. */
export function getPassiveRouteKey(input: PlanPassiveRouteInput): string {
  const { passivePlan, meta } = input.buildPlan;
  const marks = [...(passivePlan?.marks ?? [])].sort((a, b) => a.nodeId - b.nodeId);
  return JSON.stringify([
    marks.map(({ nodeId, priority }) => [
      nodeId,
      priority,
      isActiveSurvivalFit(input.survival.get(nodeId)),
    ]),
    meta.importedNodeIds,
    meta.className,
    meta.ascendancyName,
    // The ratings only matter through their rank, so most changes of a build keep the route.
    [...buildFitQualities(input)].sort(([a], [b]) => a - b),
  ]);
}

/**
 * Shows what a point limit already covers when following the recommended order.
 * Cheap enough to run on every slider change, the route itself stays untouched.
 */
export function evaluateRouteProgress(
  route: PassiveRoute,
  pointLimit: number = Infinity,
): PassiveRouteProgress {
  const nextIndex = route.steps.findIndex(
    (step) => step.cumulativePoints > pointLimit,
  );
  const next = route.steps[nextIndex];
  const completed = next ? route.steps.slice(0, nextIndex) : route.steps;

  return {
    reachedNodeIds: completed.map((step) => step.nodeId),
    usedPoints: completed.at(-1)?.cumulativePoints ?? 0,
    ...(next
      ? {
          next: {
            nodeId: next.nodeId,
            missingPoints: next.cumulativePoints - pointLimit,
          },
        }
      : {}),
  };
}

/**
 * Route nodes a point limit pays for in the recommended order. Points left after the last reached
 * target already go into the path to the next one.
 */
export function collectAffordableNodeIds(
  route: PassiveRoute,
  pointLimit: number = Infinity,
): ReadonlySet<number> {
  const taken = new Set<number>();
  for (const { nodeId } of route.steps) {
    const path = collectMissingPath(nodeId, route.parentById, taken).reverse();
    for (const id of path) {
      if (taken.size >= pointLimit) return taken;
      taken.add(id);
    }
  }
  return taken;
}

/** Route nodes needed to reach `targetNodeIds`, including the targets themselves. */
export function collectRouteNodeIds(
  route: PassiveRoute,
  targetNodeIds: readonly number[],
): ReadonlySet<number> {
  const taken = new Set<number>();
  for (const nodeId of targetNodeIds) {
    for (const id of collectMissingPath(nodeId, route.parentById, taken)) {
      taken.add(id);
    }
  }
  return taken;
}

/** Fitting passives on the route that are not marked yet, sorted by ID. */
export function findPassivesOnTheWay(
  input: PlanPassiveRouteInput & {
    /** Result of `planPassiveRoute` for the same input. */
    readonly route: PassiveRoute;
  },
): readonly number[] {
  const qualities = buildFitQualities(input);
  const targets = new Set(input.route.steps.map((step) => step.nodeId));
  return input.route.nodeIds.filter(
    (nodeId) => qualities.has(nodeId) && !targets.has(nodeId),
  );
}

// ---------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------

/** Points on the current route that only this target needs. */
function countOwnBranch(nodeId: number, route: PassiveRoute): number {
  const taken = collectRouteNodeIds(
    route,
    route.steps
      .map((step) => step.nodeId)
      .filter((stepNodeId) => stepNodeId !== nodeId),
  );
  return collectMissingPath(nodeId, route.parentById, taken).length;
}

/** `suggestRouteHintsInSteps` in one go. May take several hundred milliseconds. */
export function suggestRouteHints(
  input: SuggestRouteHintsInput,
): readonly PassiveRouteHint[] {
  return finishSteps(suggestRouteHintsInSteps(input));
}

/**
 * Suggests up to five small improvements. Extra and saved points always come from a
 * recalculated route. The kinds alternate, so a short list still shows each of them.
 */
export function* suggestRouteHintsInSteps(
  input: SuggestRouteHintsInput,
): Steps<readonly PassiveRouteHint[]> {
  const { buildPlan, route, survival, coverage } = input;
  if (route.steps.length === 0) return [];

  const qualities = buildFitQualities(input);
  const { graph, nodeIds, indexById } = buildRouteGraph(input, qualities);
  yield;
  const targets = route.steps
    .map((step) => indexById.get(step.nodeId)!)
    .sort((a, b) => a - b);
  const marked = new Set(
    (buildPlan.passivePlan?.marks ?? []).map((mark) => mark.nodeId),
  );
  const onRoute = new Set(route.nodeIds);

  // Goals without enough notables, most urgent first.
  const weakGoals = [
    ...coverage.goals.filter((goal) => goal.level === "open"),
    ...coverage.goals.filter((goal) => goal.level === "thin"),
  ].map((goal) => goal.goal);
  const findWeakGoalRank = (nodeId: number): number => {
    const fit = survival.get(nodeId);
    const rank = isActiveSurvivalFit(fit)
      ? weakGoals.findIndex((goal) => fit.matchedGoals.includes(goal))
      : -1;
    return rank === -1 ? weakGoals.length : rank;
  };

  const suggestions = [...qualities.keys()]
    .filter((nodeId) => indexById.has(nodeId) && !marked.has(nodeId))
    .map((nodeId) => ({
      nodeId,
      quality: qualities.get(nodeId)!,
      goalRank: findWeakGoalRank(nodeId),
    }))
    .sort(
      (a, b) =>
        a.goalRank - b.goalRank || b.quality - a.quality || a.nodeId - b.nodeId,
    );

  let free = suggestions.filter(({ nodeId }) => onRoute.has(nodeId));
  if (targets.length >= MAX_EXACT_TARGETS) {
    // One more target can shift an approximated route. Only promise what stays free.
    free = free.slice(0, MAX_RECOMPUTED.onTheWay);
    const totals = yield* solveWithEachAdded(
      graph,
      targets,
      free.map(({ nodeId }) => indexById.get(nodeId)!),
    );
    free = free.filter((_, i) => totals[i]! <= route.totalPoints);
  }
  const onTheWay = free.map(
    ({ nodeId }): PassiveRouteHint => ({ kind: "onTheWay", nodeId }),
  );

  const servesWeakGoal = (goalRank: number) => goalRank < weakGoals.length;
  const nearby = suggestions
    .filter(({ nodeId }) => !onRoute.has(nodeId))
    .map((entry) => ({
      ...entry,
      index: indexById.get(entry.nodeId)!,
      maxExtraPoints: servesWeakGoal(entry.goalRank)
        ? PASSIVE_ROUTE_GUIDE.maxExtraPointsForGoal
        : PASSIVE_ROUTE_GUIDE.maxExtraPoints,
    }));
  let candidates = nearby;
  if (targets.length >= MAX_EXACT_TARGETS) {
    const measureDistance = measureDistancesFromTree(
      graph,
      new Set(route.nodeIds.map((nodeId) => indexById.get(nodeId)!)),
    );
    const closest = nearby
      .filter((entry) => measureDistance(entry.index) <= entry.maxExtraPoints)
      .sort((a, b) => measureDistance(a.index) - measureDistance(b.index));
    candidates = [true, false]
      .flatMap((forGoal) =>
        closest.filter((entry) => servesWeakGoal(entry.goalRank) === forGoal),
      )
      .slice(0, MAX_RECOMPUTED.cheapAddition);
  }
  const totalsWithAdded = yield* solveWithEachAdded(
    graph,
    targets,
    candidates.map((entry) => entry.index),
  );
  const cheapAdditions = candidates
    .map((entry, i) => ({
      ...entry,
      extraPoints: totalsWithAdded[i]! - route.totalPoints,
    }))
    .filter(
      (entry) =>
        entry.extraPoints >= 1 && entry.extraPoints <= entry.maxExtraPoints,
    )
    .sort(
      (a, b) =>
        a.goalRank - b.goalRank ||
        a.extraPoints - b.extraPoints ||
        b.quality - a.quality ||
        a.nodeId - b.nodeId,
    )
    .map(({ nodeId, extraPoints, goalRank }): PassiveRouteHint => {
      const forGoal = weakGoals[goalRank];
      return {
        kind: "cheapAddition",
        nodeId,
        extraPoints,
        ...(forGoal !== undefined ? { forGoal } : {}),
      };
    });

  const niceNodeIds = new Set(
    route.steps
      .filter((step) => step.priority === "nice")
      .map((step) => step.nodeId),
  );
  // Removing one of these would leave its defensive goal below "covered".
  const neededForGoal = new Set(
    coverage.goals
      .filter(
        ({ markedNodeIds, allocatedNodeIds }) =>
          markedNodeIds.length + allocatedNodeIds.length <= SURVIVAL_GUIDE.coveredFrom,
      )
      .flatMap((goal) => goal.markedNodeIds),
  );
  let removable = targets.filter((index) => {
    const nodeId = nodeIds[index]!;
    return niceNodeIds.has(nodeId) && !neededForGoal.has(nodeId);
  });
  if (targets.length > MAX_EXACT_TARGETS) {
    const branchPoints = new Map(
      removable.map((index) => [index, countOwnBranch(nodeIds[index]!, route)]),
    );
    removable = [...removable]
      .sort((a, b) => branchPoints.get(b)! - branchPoints.get(a)! || a - b)
      .slice(0, MAX_RECOMPUTED.saving);
  }
  const totalsWithRemoved = yield* solveWithEachRemoved(graph, targets, removable);
  const savings = removable
    .map((index, i) => ({
      nodeId: nodeIds[index]!,
      savedPoints: route.totalPoints - totalsWithRemoved[i]!,
    }))
    .filter((entry) => entry.savedPoints >= PASSIVE_ROUTE_GUIDE.minSavedPoints)
    .sort(
      (a, b) =>
        b.savedPoints - a.savedPoints ||
        (qualities.get(a.nodeId) ?? 0) - (qualities.get(b.nodeId) ?? 0) ||
        a.nodeId - b.nodeId,
    )
    .map((entry): PassiveRouteHint => ({ kind: "saving", ...entry }));

  const hints: PassiveRouteHint[] = [];
  const longest = Math.max(
    onTheWay.length,
    cheapAdditions.length,
    savings.length,
  );
  for (let i = 0; i < longest; i += 1) {
    for (const list of [onTheWay, cheapAdditions, savings]) {
      if (list[i]) hints.push(list[i]!);
    }
  }
  return hints.slice(0, PASSIVE_ROUTE_GUIDE.maxHints);
}
