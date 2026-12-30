import type {
  GeneratedTreeDataset,
  PassiveNode,
  PassiveUnlock,
} from "./data-types.js";

export interface PassiveTreeBfsOptions {
  readonly allocatedNodeIds?: readonly number[];
  readonly plannedNodeIds?: readonly number[];
  readonly className?: string;
  readonly ascendancyName?: string;
  readonly startNodeId?: number;
}

export interface PassiveTreeBfsPath {
  readonly anchorNodeId: number;
  readonly pathNodeIds: readonly number[];
}

export interface PassiveTreeBfsResult {
  /** Sorted, deduplicated distance-0 BFS seed node IDs. */
  readonly sourceNodeIds: readonly number[];
  /** Total number of nodes visited (including sources). */
  readonly reachableCount: number;
  /** Exact passive point distance from the nearest source (`0` for sources, `undefined` if unreachable). */
  readonly getDistance: (nodeId: number) => number | undefined;
  /** Reconstructs the shortest path for a reachable node (`pathNodeIds.length === distance`). */
  readonly getPath: (nodeId: number) => PassiveTreeBfsPath | undefined;
}

interface InternalTreeIndex {
  readonly dataset: GeneratedTreeDataset;
  readonly nodes: readonly PassiveNode[];
  readonly nodeCount: number;
  readonly idToIndex: ReadonlyMap<number, number>;
  readonly classStartByLowerName: ReadonlyMap<string, number>;
  /** Flat CSR-like adjacency arrays for allocation-free BFS. */
  readonly neighborOffsets: Int32Array;
  readonly neighborIndices: Int32Array;
  /** 1 for `classStart`, `ascendancy`, `ascendancyStart`, and `decorative` (never stepped into during BFS). */
  readonly blockedForTraversal: Uint8Array;
  /** 1 for `ascendancy` and `ascendancyStart` (never seeded into BFS). */
  readonly isAscendancy: Uint8Array;
  /** 1 for `classStart`. */
  readonly isClassStart: Uint8Array;
  /** 1 for `decorative` (`isOnlyImage`) nodes (never seeded into BFS). */
  readonly isDecorative: Uint8Array;
}

export interface PassiveTreeIndex {
  readonly dataset: GeneratedTreeDataset;
  readonly nodeCount: number;
  readonly classStartByName: ReadonlyMap<string, number>;
  readonly getNodeById: (nodeId: number) => PassiveNode | undefined;
  readonly getClassStartNodeId: (className: string) => number | undefined;
}

const INTERNAL_BY_PUBLIC_INDEX = new WeakMap<
  PassiveTreeIndex,
  InternalTreeIndex
>();
const CACHED_INDEX_BY_DATASET = new WeakMap<
  GeneratedTreeDataset,
  PassiveTreeIndex
>();

/**
 * Builds a reusable, dense-indexed representation of `GeneratedTreeDataset` for
 * sub-millisecond repeated Multi-Source BFS queries and passive evaluation.
 */
export function buildPassiveTreeIndex(
  dataset: GeneratedTreeDataset,
): PassiveTreeIndex {
  const nodes = dataset.nodes;
  const nodeCount = nodes.length;
  const idToIndex = new Map<number, number>();
  const blockedForTraversal = new Uint8Array(nodeCount);
  const isAscendancy = new Uint8Array(nodeCount);
  const isClassStart = new Uint8Array(nodeCount);
  const isDecorative = new Uint8Array(nodeCount);

  let totalEdges = 0;
  for (let i = 0; i < nodeCount; i += 1) {
    const node = nodes[i]!;
    idToIndex.set(node.id, i);
    totalEdges += node.neighbors.length;
    if (node.kind === "classStart") {
      blockedForTraversal[i] = 1;
      isClassStart[i] = 1;
    } else if (
      node.kind === "ascendancy" ||
      node.kind === "ascendancyStart"
    ) {
      blockedForTraversal[i] = 1;
      isAscendancy[i] = 1;
    }
    if (node.decorative === true) {
      blockedForTraversal[i] = 1;
      isDecorative[i] = 1;
    }
  }

  const neighborOffsets = new Int32Array(nodeCount + 1);
  const neighborIndices = new Int32Array(totalEdges);
  let cursor = 0;

  for (let i = 0; i < nodeCount; i += 1) {
    neighborOffsets[i] = cursor;
    const neighbors = nodes[i]!.neighbors;
    for (let j = 0; j < neighbors.length; j += 1) {
      const nbIdx = idToIndex.get(neighbors[j]!);
      if (nbIdx !== undefined) {
        neighborIndices[cursor] = nbIdx;
        cursor += 1;
      }
    }
  }
  neighborOffsets[nodeCount] = cursor;

  const classStartByName = new Map<string, number>();
  const classStartByLowerName = new Map<string, number>();
  for (const cls of dataset.classes) {
    classStartByName.set(cls.name, cls.startNodeId);
    classStartByLowerName.set(cls.name.toLowerCase(), cls.startNodeId);
  }

  const internal: InternalTreeIndex = {
    dataset,
    nodes,
    nodeCount,
    idToIndex,
    classStartByLowerName,
    neighborOffsets,
    neighborIndices,
    blockedForTraversal,
    isAscendancy,
    isClassStart,
    isDecorative,
  };

  const publicIndex: PassiveTreeIndex = {
    dataset,
    nodeCount,
    classStartByName,
    getNodeById: (nodeId: number) => {
      const idx = idToIndex.get(nodeId);
      return idx === undefined ? undefined : nodes[idx];
    },
    getClassStartNodeId: (className: string) =>
      classStartByLowerName.get(className.trim().toLowerCase()),
  };

  INTERNAL_BY_PUBLIC_INDEX.set(publicIndex, internal);
  return publicIndex;
}

function resolveInternalIndex(
  treeOrIndex: GeneratedTreeDataset | PassiveTreeIndex,
): InternalTreeIndex {
  const maybeExisting = INTERNAL_BY_PUBLIC_INDEX.get(
    treeOrIndex as PassiveTreeIndex,
  );
  if (maybeExisting) return maybeExisting;

  const dataset = treeOrIndex as GeneratedTreeDataset;
  let cachedPublic = CACHED_INDEX_BY_DATASET.get(dataset);
  if (!cachedPublic) {
    cachedPublic = buildPassiveTreeIndex(dataset);
    CACHED_INDEX_BY_DATASET.set(dataset, cachedPublic);
  }
  return INTERNAL_BY_PUBLIC_INDEX.get(cachedPublic)!;
}

interface RawBfsOutput {
  readonly sourceNodeIds: readonly number[];
  readonly reachableCount: number;
  readonly dist: Int32Array;
  readonly parent: Int32Array;
  readonly anchor: Int32Array;
}

/** Whether owned nodes or the chosen Ascendancy allow entering an `unlock`-gated node. */
export function isUnlockSatisfied(
  unlock: PassiveUnlock,
  ownedNodeIds: ReadonlySet<number>,
  normalizedAscendancy: string | undefined,
): boolean {
  if (
    unlock.ascendancyName &&
    normalizedAscendancy &&
    unlock.ascendancyName.toLowerCase() === normalizedAscendancy
  ) {
    return true;
  }
  if (unlock.nodeIds.length === 0) return false;
  for (let i = 0; i < unlock.nodeIds.length; i += 1) {
    if (!ownedNodeIds.has(unlock.nodeIds[i]!)) return false;
  }
  return true;
}

function runMultiSourceBfs(
  internal: InternalTreeIndex,
  options: PassiveTreeBfsOptions,
): RawBfsOutput {
  const {
    nodeCount,
    nodes,
    idToIndex,
    classStartByLowerName,
    neighborOffsets,
    neighborIndices,
    blockedForTraversal,
    isAscendancy,
    isClassStart,
    isDecorative,
  } = internal;

  const dist = new Int32Array(nodeCount);
  dist.fill(-1);
  const parent = new Int32Array(nodeCount);
  parent.fill(-1);
  const anchor = new Int32Array(nodeCount);
  anchor.fill(-1);
  const queue = new Int32Array(nodeCount);

  const ownClassStartId = options.className
    ? classStartByLowerName.get(options.className.trim().toLowerCase())
    : undefined;
  const normalizedAscendancy =
    options.ascendancyName?.trim().toLowerCase() || undefined;

  // All owned node IDs (including Ascendancy nodes such as 5571 The Unseen Path)
  // count toward unlock requirements, even though Ascendancy nodes are never BFS seeds.
  const ownedNodeIds = new Set<number>();
  const seedIndicesSet = new Set<number>();

  const tryAddSeed = (nodeId: number, allowForeignClassStart: boolean) => {
    const idx = idToIndex.get(nodeId);
    if (idx === undefined) return;
    // Never seed BFS from Ascendancy islands or decorative nodes.
    if (isAscendancy[idx] === 1 || isDecorative[idx] === 1) return;
    // If a class is explicitly known, never seed from a foreign classStart node.
    if (
      !allowForeignClassStart &&
      isClassStart[idx] === 1 &&
      ownClassStartId !== undefined &&
      nodeId !== ownClassStartId
    ) {
      return;
    }
    seedIndicesSet.add(idx);
  };

  if (options.allocatedNodeIds) {
    for (const id of options.allocatedNodeIds) {
      ownedNodeIds.add(id);
      tryAddSeed(id, false);
    }
  }
  if (options.plannedNodeIds) {
    for (const id of options.plannedNodeIds) {
      ownedNodeIds.add(id);
      tryAddSeed(id, false);
    }
  }

  // Own class start is always owned at 0 passive points in PoE 2.
  if (ownClassStartId !== undefined) {
    ownedNodeIds.add(ownClassStartId);
    tryAddSeed(ownClassStartId, true);
  } else if (seedIndicesSet.size === 0 && options.startNodeId !== undefined) {
    ownedNodeIds.add(options.startNodeId);
    tryAddSeed(options.startNodeId, true);
  }

  // Sort seed indices ascending for 100% deterministic BFS tie-breaking.
  const sortedSeedIndices = [...seedIndicesSet].sort((a, b) => a - b);
  const sourceNodeIds: number[] = [];

  let head = 0;
  let tail = 0;
  for (const seedIdx of sortedSeedIndices) {
    dist[seedIdx] = 0;
    parent[seedIdx] = -1;
    anchor[seedIdx] = seedIdx;
    queue[tail] = seedIdx;
    tail += 1;
    sourceNodeIds.push(nodes[seedIdx]!.id);
  }

  while (head < tail) {
    const curIdx = queue[head]!;
    head += 1;
    const nextDist = dist[curIdx]! + 1;
    const curAnchor = anchor[curIdx]!;
    const startEdge = neighborOffsets[curIdx]!;
    const endEdge = neighborOffsets[curIdx + 1]!;

    for (let e = startEdge; e < endEdge; e += 1) {
      const nbIdx = neighborIndices[e]!;
      if (dist[nbIdx] !== -1) continue;
      // Never step into foreign classStart nodes, Ascendancy islands, or decorative nodes.
      if (blockedForTraversal[nbIdx] === 1) continue;
      const nbUnlock = nodes[nbIdx]!.unlock;
      if (
        nbUnlock !== undefined &&
        !isUnlockSatisfied(nbUnlock, ownedNodeIds, normalizedAscendancy)
      ) {
        continue;
      }
      dist[nbIdx] = nextDist;
      parent[nbIdx] = curIdx;
      anchor[nbIdx] = curAnchor;
      queue[tail] = nbIdx;
      tail += 1;
    }
  }

  return {
    sourceNodeIds,
    reachableCount: tail,
    dist,
    parent,
    anchor,
  };
}

function reconstructPath(
  nodes: readonly PassiveNode[],
  dist: Int32Array,
  parent: Int32Array,
  anchor: Int32Array,
  targetIdx: number,
): PassiveTreeBfsPath {
  const distance = dist[targetIdx]!;
  const pathNodeIds = new Array<number>(distance);
  let cur = targetIdx;
  for (let step = distance - 1; step >= 0; step -= 1) {
    pathNodeIds[step] = nodes[cur]!.id;
    cur = parent[cur]!;
  }
  const anchorIdx = anchor[targetIdx]!;
  return {
    anchorNodeId: nodes[anchorIdx]!.id,
    pathNodeIds,
  };
}

/**
 * Runs a Multi-Source BFS over the symmetrized passive skill tree starting from
 * `allocatedNodeIds`, `plannedNodeIds`, and/or the character class start node.
 * Strictly blocks traversal across foreign `classStart` nodes and Ascendancy islands.
 */
export function computePassiveTreeBfs(
  treeOrIndex: GeneratedTreeDataset | PassiveTreeIndex,
  options: PassiveTreeBfsOptions = {},
): PassiveTreeBfsResult {
  const internal = resolveInternalIndex(treeOrIndex);
  const bfs = runMultiSourceBfs(internal, options);

  return {
    sourceNodeIds: bfs.sourceNodeIds,
    reachableCount: bfs.reachableCount,
    getDistance: (nodeId: number) => {
      const idx = internal.idToIndex.get(nodeId);
      if (idx === undefined) return undefined;
      const d = bfs.dist[idx]!;
      return d >= 0 ? d : undefined;
    },
    getPath: (nodeId: number) => {
      const idx = internal.idToIndex.get(nodeId);
      if (idx === undefined) return undefined;
      const d = bfs.dist[idx]!;
      if (d < 0) return undefined;
      return reconstructPath(internal.nodes, bfs.dist, bfs.parent, bfs.anchor, idx);
    },
  };
}
