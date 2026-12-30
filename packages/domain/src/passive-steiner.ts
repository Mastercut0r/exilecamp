/**
 * Node-weighted Steiner tree solver behind `passive-route.ts`.
 *
 * All owned nodes are contracted into one super root (cost 0), every other node costs one
 * point. Ties between equally cheap trees are broken by the total route quality of the nodes
 * and then by the smaller node ranks. All three criteria are packed into one exact integer
 * per node, so comparing plain numbers compares them lexicographically.
 */

/** Up to this many targets the solver is exact (Dreyfus-Wagner), above it is heuristic. */
export const MAX_EXACT_TARGETS = 9;

/** Highest per-node quality accepted by `createSteinerGraph`. */
export const MAX_NODE_QUALITY = 1000;

// Rank sums stay below 2^21, quality sums below 2^19 and point totals below 2^13 for every
// realistic route, so all sums fit into the 53 exact bits of a double.
const QUALITY_UNIT = 2 ** 21;
const POINT_UNIT = 2 ** 40;

export interface SteinerGraph {
  readonly nodeCount: number;
  /** Index of the contracted super root. */
  readonly root: number;
  readonly offsets: Int32Array;
  readonly edges: Int32Array;
  readonly weights: Float64Array;
}

export interface SteinerSolution {
  /** Sorted node indices without the root. */
  readonly nodes: readonly number[];
  readonly exact: boolean;
}

export function createSteinerGraph(
  adjacency: readonly (readonly number[])[],
  root: number,
  quality: (node: number) => number = () => 0,
): SteinerGraph {
  const nodeCount = adjacency.length;
  const offsets = new Int32Array(nodeCount + 1);
  const edges: number[] = [];
  const weights = new Float64Array(nodeCount);
  for (let node = 0; node < nodeCount; node += 1) {
    offsets[node] = edges.length;
    for (const neighbor of adjacency[node]!) edges.push(neighbor);
    weights[node] =
      node === root
        ? 0
        : POINT_UNIT + (MAX_NODE_QUALITY - quality(node)) * QUALITY_UNIT + node;
  }
  offsets[nodeCount] = edges.length;
  return { nodeCount, root, offsets, edges: Int32Array.from(edges), weights };
}

function toPoints(cost: number): number {
  return Math.floor(cost / POINT_UNIT);
}

/**
 * Finalizes `cost` (seeded with finite start values) to the cheapest cost per node.
 *
 * Every step costs exactly one point, so nodes can be settled point by point without a
 * priority queue. Only the root is free: it is settled last within its point layer.
 * With `stopAt`, propagation ends once the layer containing one of those nodes is settled.
 */
function propagate(
  graph: SteinerGraph,
  cost: Float64Array,
  previous: Int32Array,
  stopAt?: ReadonlySet<number>,
): void {
  const { nodeCount, root, offsets, edges, weights } = graph;
  const layers: number[][] = [];
  const settled = new Uint8Array(nodeCount);
  const enqueue = (node: number) => {
    const points = toPoints(cost[node]!);
    (layers[points] ??= []).push(node);
  };
  const settle = (node: number) => {
    settled[node] = 1;
    const base = cost[node]!;
    for (let e = offsets[node]!; e < offsets[node + 1]!; e += 1) {
      const next = edges[e]!;
      const candidate = base + weights[next]!;
      const current = cost[next]!;
      if (candidate < current) {
        cost[next] = candidate;
        previous[next] = node;
        if (current === Infinity || toPoints(candidate) < toPoints(current)) {
          enqueue(next);
        }
      }
    }
  };

  for (let node = 0; node < nodeCount; node += 1) {
    if (cost[node]! < Infinity) enqueue(node);
  }
  for (let points = 0; points < layers.length; points += 1) {
    const layer = layers[points];
    if (!layer) continue;
    let foundStop = false;
    // `layer` may still receive the root while it is being processed.
    for (let i = 0; i < layer.length; i += 1) {
      const node = layer[i]!;
      if (node === root || settled[node] === 1) continue;
      settle(node);
      if (stopAt?.has(node)) foundStop = true;
    }
    if (
      settled[root] === 0 &&
      cost[root]! < Infinity &&
      toPoints(cost[root]!) === points
    ) {
      settle(root);
    }
    if (foundStop) return;
  }
}

interface SubsetTable {
  /** `costs[mask][node]`: cheapest tree joining the terminals in `mask` with `node`. */
  readonly costs: readonly Float64Array[];
  /** `-1`: terminal itself, `>= 0`: previous node, `<= -2`: join of subset `-(value + 2)`. */
  readonly previous: readonly Int32Array[];
}

/** Dreyfus-Wagner over all subsets of `terminals`. */
function buildSubsetTable(
  graph: SteinerGraph,
  terminals: readonly number[],
): SubsetTable {
  const { nodeCount, weights } = graph;
  const costs: Float64Array[] = [new Float64Array(0)];
  const previous: Int32Array[] = [new Int32Array(0)];

  for (let mask = 1; mask < 1 << terminals.length; mask += 1) {
    const cost = new Float64Array(nodeCount).fill(Infinity);
    const prev = new Int32Array(nodeCount).fill(-1);
    const lowestBit = mask & -mask;

    if (mask === lowestBit) {
      const terminal = terminals[31 - Math.clz32(mask)]!;
      cost[terminal] = weights[terminal]!;
    } else {
      // Each unordered split is visited once: `part` always holds the lowest terminal.
      for (let part = (mask - 1) & mask; part > 0; part = (part - 1) & mask) {
        if ((part & lowestBit) === 0) continue;
        const a = costs[part]!;
        const b = costs[mask ^ part]!;
        for (let node = 0; node < nodeCount; node += 1) {
          // Both halves contain `node`, but it is only paid once.
          const joined = a[node]! + b[node]! - weights[node]!;
          if (joined < cost[node]!) {
            cost[node] = joined;
            prev[node] = -(part + 2);
          }
        }
      }
    }

    propagate(graph, cost, prev);
    costs.push(cost);
    previous.push(prev);
  }

  return { costs, previous };
}

function solveExact(
  graph: SteinerGraph,
  targets: readonly number[],
): readonly number[] {
  const table = buildSubsetTable(graph, targets);
  const nodes = new Set<number>();
  const pending: [mask: number, node: number][] = [
    [(1 << targets.length) - 1, graph.root],
  ];
  while (pending.length > 0) {
    const [mask, node] = pending.pop()!;
    if (node !== graph.root) nodes.add(node);
    const step = table.previous[mask]![node]!;
    if (step >= 0) {
      pending.push([mask, step]);
    } else if (step <= -2) {
      const part = -(step + 2);
      pending.push([part, node], [mask ^ part, node]);
    }
  }
  return [...nodes].sort((a, b) => a - b);
}

/** Breadth-first spanning tree over `nodes`, starting at the root. */
export function buildSpanningParents(
  graph: SteinerGraph,
  nodes: ReadonlySet<number>,
): Map<number, number> {
  const parents = new Map<number, number>();
  const queue = [graph.root];
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head]!;
    for (let e = graph.offsets[node]!; e < graph.offsets[node + 1]!; e += 1) {
      const next = graph.edges[e]!;
      if (next === graph.root || !nodes.has(next) || parents.has(next)) continue;
      parents.set(next, node);
      queue.push(next);
    }
  }
  return parents;
}

/** Drops every branch that no longer leads to a target. */
function prune(
  graph: SteinerGraph,
  nodes: ReadonlySet<number>,
  targets: ReadonlySet<number>,
): Set<number> {
  const parents = buildSpanningParents(graph, nodes);
  const kept = new Set<number>();
  for (const target of targets) {
    let node = target;
    while (node !== graph.root && parents.has(node) && !kept.has(node)) {
      kept.add(node);
      node = parents.get(node)!;
    }
  }
  return kept;
}

/** Cheapest connections from the existing tree to the closest of `wanted`. */
function searchFromTree(
  graph: SteinerGraph,
  tree: ReadonlySet<number>,
  wanted?: ReadonlySet<number>,
): { readonly cost: Float64Array; readonly previous: Int32Array } {
  const cost = new Float64Array(graph.nodeCount).fill(Infinity);
  const previous = new Int32Array(graph.nodeCount).fill(-1);
  cost[graph.root] = 0;
  for (const node of tree) cost[node] = 0;
  propagate(graph, cost, previous, wanted);
  return { cost, previous };
}

/** Attaches the cheapest of `candidates` to `tree` and returns it. */
function attachCheapest(
  graph: SteinerGraph,
  tree: Set<number>,
  candidates: ReadonlySet<number>,
): number {
  const { cost, previous } = searchFromTree(graph, tree, candidates);
  let best = -1;
  for (const candidate of candidates) {
    if (
      best === -1 ||
      cost[candidate]! < cost[best]! ||
      (cost[candidate]! === cost[best]! && candidate < best)
    ) {
      best = candidate;
    }
  }
  for (let node = best; node !== -1 && node !== graph.root; ) {
    tree.add(node);
    node = previous[node]!;
  }
  return best;
}

function sumWeights(graph: SteinerGraph, nodes: ReadonlySet<number>): number {
  let sum = 0;
  for (const node of nodes) sum += graph.weights[node]!;
  return sum;
}

/** Minimum spanning tree (Prim) over `hubs`, as children per hub position. */
function buildHubTree(
  hubs: readonly number[],
  distances: readonly Int32Array[],
): { readonly children: readonly (readonly number[])[]; readonly points: number } {
  const children: number[][] = hubs.map(() => []);
  const closest = hubs.map((hub) => distances[0]![hub]!);
  const parent = hubs.map(() => 0);
  const open = new Set(hubs.keys());
  open.delete(0);
  let points = 0;
  while (open.size > 0) {
    let next = -1;
    for (const i of open) {
      if (next === -1 || closest[i]! < closest[next]!) next = i;
    }
    open.delete(next);
    points += closest[next]!;
    children[parent[next]!]!.push(next);
    for (const i of open) {
      const distance = distances[next]![hubs[i]!]!;
      if (distance < closest[i]!) {
        closest[i] = distance;
        parent[i] = next;
      }
    }
  }
  return { children, points };
}

/** Number of steps from `from` to every node. */
function countSteps(graph: SteinerGraph, from: number): Int32Array {
  const steps = new Int32Array(graph.nodeCount).fill(graph.nodeCount);
  steps[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head]!;
    for (let e = graph.offsets[node]!; e < graph.offsets[node + 1]!; e += 1) {
      const next = graph.edges[e]!;
      if (steps[next] !== graph.nodeCount) continue;
      steps[next] = steps[node]! + 1;
      queue.push(next);
    }
  }
  return steps;
}

/**
 * Finds junctions that are no targets themselves but shorten the overall network (iterated
 * 1-Steiner): as long as it helps, the node with the largest saving becomes an extra hub.
 */
function findJunctions(
  graph: SteinerGraph,
  targets: readonly number[],
): readonly number[] {
  // The root is always part of the tree, so points equal the steps between connected hubs.
  const hubs = [graph.root, ...targets];
  const distances = hubs.map((hub) => countSteps(graph, hub));

  // Three branches can only meet at a node with at least three neighbors.
  const crossings: number[] = [];
  for (let node = 0; node < graph.nodeCount; node += 1) {
    if (graph.offsets[node + 1]! - graph.offsets[node]! >= 3) crossings.push(node);
  }

  const junctions: number[] = [];
  for (;;) {
    const { children, points } = buildHubTree(hubs, distances);
    let candidate = 0;
    let total = 0;
    // Inserts `candidate` into the spanning tree: every cycle this closes loses its longest
    // edge. Returns the longest edge still connecting the subtree with the candidate.
    const insert = (hub: number): number => {
      let link = distances[hub]![candidate]!;
      for (const child of children[hub]!) {
        const childLink = insert(child);
        const edge = distances[hub]![hubs[child]!]!;
        total += Math.min(childLink, edge);
        link = Math.min(link, Math.max(childLink, edge));
      }
      return link;
    };

    let best = -1;
    let bestTotal = points;
    for (const crossing of crossings) {
      candidate = crossing;
      total = 0;
      const lastLink = insert(0);
      total += lastLink;
      if (total < bestTotal) {
        best = candidate;
        bestTotal = total;
      }
    }
    if (best === -1) return junctions;
    junctions.push(best);
    hubs.push(best);
    distances.push(countSteps(graph, best));
  }
}

function solveHeuristic(
  graph: SteinerGraph,
  targets: readonly number[],
): readonly number[] {
  const targetSet = new Set(targets);
  const { cost: fromRoot } = searchFromTree(graph, new Set());
  const byDistance = [...targets].sort(
    (a, b) => fromRoot[a]! - fromRoot[b]! || a - b,
  );
  const startOrders: readonly (readonly number[])[] = [
    targets,
    [...targets].reverse(),
    byDistance,
    [...byDistance].reverse(),
  ];

  const starts: Set<number>[] = startOrders.map((order) => {
    const tree = new Set<number>();
    for (const target of order) attachCheapest(graph, tree, new Set([target]));
    return tree;
  });
  // Additional starts: always continue with whichever point is closest to the current tree,
  // once with the targets alone and once including shared junctions.
  for (const junctions of [[], findJunctions(graph, targets)]) {
    const tree = new Set<number>();
    const open = new Set([...targets, ...junctions]);
    while (open.size > 0) open.delete(attachCheapest(graph, tree, open));
    starts.push(tree);
  }

  let best: ReadonlySet<number> | undefined;
  let bestCost = Infinity;
  for (const start of starts) {
    let tree = prune(graph, start, targetSet);
    let treeCost = sumWeights(graph, tree);
    for (let improved = true; improved; ) {
      improved = false;
      for (const target of targets) {
        const others = new Set(targetSet);
        others.delete(target);
        const reduced = prune(graph, tree, others);
        attachCheapest(graph, reduced, new Set([target]));
        const candidate = prune(graph, reduced, targetSet);
        const candidateCost = sumWeights(graph, candidate);
        if (candidateCost < treeCost) {
          tree = candidate;
          treeCost = candidateCost;
          improved = true;
        }
      }
    }
    if (treeCost < bestCost) {
      best = tree;
      bestCost = treeCost;
    }
  }
  return [...best!].sort((a, b) => a - b);
}

/**
 * Connects all `targets` with the root. Targets must be distinct, reachable non-root nodes in
 * ascending order, which makes the result independent of the order in which they were marked.
 */
export function solveSteinerTree(
  graph: SteinerGraph,
  targets: readonly number[],
): SteinerSolution {
  if (targets.length === 0) return { nodes: [], exact: true };
  return targets.length <= MAX_EXACT_TARGETS
    ? { nodes: solveExact(graph, targets), exact: true }
    : { nodes: solveHeuristic(graph, targets), exact: false };
}

/** Points of the recomputed route after adding each of `candidates` on its own. */
export function solveWithEachAdded(
  graph: SteinerGraph,
  targets: readonly number[],
  candidates: readonly number[],
): readonly number[] {
  if (candidates.length === 0) return [];
  if (targets.length < MAX_EXACT_TARGETS) {
    // With the root as a terminal, the full subset answers every candidate at once.
    const table = buildSubsetTable(graph, [...targets, graph.root]);
    const full = table.costs[table.costs.length - 1]!;
    return candidates.map((candidate) => toPoints(full[candidate]!));
  }
  return candidates.map(
    (candidate) =>
      solveSteinerTree(
        graph,
        [...targets, candidate].sort((a, b) => a - b),
      ).nodes.length,
  );
}

/** Points of the recomputed route after removing each of `removed` on its own. */
export function solveWithEachRemoved(
  graph: SteinerGraph,
  targets: readonly number[],
  removed: readonly number[],
): readonly number[] {
  if (removed.length === 0) return [];
  if (targets.length > 1 && targets.length <= MAX_EXACT_TARGETS + 1) {
    // Every remaining subset has an exact entry in the same table.
    const { costs } = buildSubsetTable(graph, targets);
    const full = costs.length - 1;
    return removed.map((target) =>
      toPoints(costs[full ^ (1 << targets.indexOf(target))]![graph.root]!),
    );
  }
  return removed.map(
    (target) =>
      solveSteinerTree(
        graph,
        targets.filter((other) => other !== target),
      ).nodes.length,
  );
}

/** Points needed to extend the existing tree to every node, without rerouting it. */
export function measureDistancesFromTree(
  graph: SteinerGraph,
  tree: ReadonlySet<number>,
): (node: number) => number {
  const { cost } = searchFromTree(graph, tree);
  return (node) => toPoints(cost[node]!);
}
