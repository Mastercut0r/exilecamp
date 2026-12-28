import type { GeneratedTreeDataset, PassiveNode } from "./data-types.js";
import {
  buildPassiveTreeIndex,
  type AnointOnlyRecommendation,
  type NotableRecommendation,
  type PassiveTreeIndex,
} from "./notable-advisor.js";

export type NotableEfficiencyTier =
  | "top"
  | "strong"
  | "moderate"
  | "longPath"
  | "neutral";

/**
 * Classifies a reachable notable recommendation into an understandable,
 * transparent value tier based on real PoE 2 efficiency distributions.
 */
export function classifyNotableEfficiency(
  recommendation: Pick<NotableRecommendation, "relevanceScore" | "efficiency">,
): NotableEfficiencyTier {
  if (recommendation.relevanceScore <= 0) {
    return "neutral";
  }
  if (recommendation.efficiency >= 0.2) {
    return "top";
  }
  if (recommendation.efficiency >= 0.12) {
    return "strong";
  }
  if (recommendation.efficiency >= 0.06) {
    return "moderate";
  }
  return "longPath";
}

/**
 * Classifies an anoint-only notable (no travel distance) into a match tier.
 */
export function classifyAnointRelevance(
  anoint: Pick<AnointOnlyRecommendation, "relevanceScore">,
): Exclude<NotableEfficiencyTier, "longPath"> {
  if (anoint.relevanceScore <= 0) {
    return "neutral";
  }
  if (anoint.relevanceScore >= 2.2) {
    return "top";
  }
  if (anoint.relevanceScore >= 1.2) {
    return "strong";
  }
  return "moderate";
}

const ATTRIBUTE_TRAVEL_STAT_RE =
  /^\+\d+\s+to\s+(?:any Attribute|all Attributes|Strength|Dexterity|Intelligence)$/i;

/**
 * Returns true when a passive node is a pure attribute travel node
 * (e.g. "+5 to any Attribute").
 */
export function isAttributeTravelNode(
  node: Pick<PassiveNode, "kind" | "name" | "stats">,
): boolean {
  if (node.kind !== "small") return false;
  if (node.name.trim().toLowerCase() === "attribute") return true;
  return (
    node.stats.length > 0 &&
    node.stats.every((stat) => ATTRIBUTE_TRAVEL_STAT_RE.test(stat.trim()))
  );
}

export type NotablePathNodeRole =
  | "target"
  | "path"
  | "anchor"
  | "planned"
  | "allocated"
  | "context";

export interface NotablePathPreviewNode {
  readonly node: PassiveNode;
  readonly nodeId: number;
  readonly role: NotablePathNodeRole;
  /** 1-based step index along the newly allocated path (`1..distance`), or undefined if not on new path. */
  readonly pathStepIndex?: number;
  readonly cx: number;
  readonly cy: number;
  readonly isAttributeTravel: boolean;
}

export type NotablePathEdgeRole = "path" | "planned" | "context";

export interface NotablePathPreviewEdge {
  readonly id: string;
  readonly fromNodeId: number;
  readonly toNodeId: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly role: NotablePathEdgeRole;
}

export interface NotablePathTravelSummary {
  /** Total new passive points required (equals `recommendation.distance`). */
  readonly totalNewPoints: number;
  /** Number of pure attribute travel nodes along the path (excluding target). */
  readonly attributeNodes: number;
  /** Number of non-attribute small/jewel passive nodes along the path (excluding target). */
  readonly smallPassiveNodes: number;
  /** Number of intermediate notables/keystones crossed before reaching the target. */
  readonly intermediateNotables: number;
}

export interface NotablePathPreview {
  readonly width: number;
  readonly height: number;
  readonly anchorNodeId: number;
  readonly targetNodeId: number;
  readonly nodes: readonly NotablePathPreviewNode[];
  readonly edges: readonly NotablePathPreviewEdge[];
  readonly travelSummary: NotablePathTravelSummary;
}

export interface BuildNotablePathPreviewOptions {
  readonly allocatedNodeIds?: readonly number[];
  readonly plannedNodeIds?: readonly number[];
  readonly className?: string;
  readonly width?: number;
  readonly height?: number;
  readonly padding?: number;
}

const DEFAULT_PREVIEW_WIDTH = 440;
const DEFAULT_PREVIEW_HEIGHT = 270;
const DEFAULT_PREVIEW_PADDING = 34;

function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function isMainTreeVisibleNode(node: PassiveNode): boolean {
  return node.kind !== "ascendancy" && node.kind !== "ascendancyStart";
}

/**
 * Builds a compact, self-contained SVG subgraph for a recommended notable:
 * - Exact shortest path (`anchorNodeId -> ...pathNodeIds`)
 * - Nearby already-owned/planned nodes connected to the anchor (up to 2 hops)
 * - 1-hop main-tree neighborhood around path nodes for spatial orientation
 * - Uniform aspect-preserving projection onto `[padding .. width-padding]` x `[padding .. height-padding]`
 */
export function buildNotablePathPreview(
  treeOrIndex: GeneratedTreeDataset | PassiveTreeIndex,
  recommendation: Pick<
    NotableRecommendation,
    "nodeId" | "anchorNodeId" | "pathNodeIds" | "distance"
  >,
  options: BuildNotablePathPreviewOptions = {},
): NotablePathPreview {
  const index: PassiveTreeIndex =
    "getNodeById" in treeOrIndex
      ? treeOrIndex
      : buildPassiveTreeIndex(treeOrIndex);

  const width = options.width ?? DEFAULT_PREVIEW_WIDTH;
  const height = options.height ?? DEFAULT_PREVIEW_HEIGHT;
  const padding = options.padding ?? DEFAULT_PREVIEW_PADDING;

  const allocatedSet = new Set<number>(options.allocatedNodeIds ?? []);
  const plannedSet = new Set<number>(options.plannedNodeIds ?? []);
  const classStartId = options.className
    ? index.getClassStartNodeId(options.className)
    : undefined;
  if (classStartId !== undefined) {
    allocatedSet.add(classStartId);
  }

  const orderedRouteIds: number[] = [
    recommendation.anchorNodeId,
    ...recommendation.pathNodeIds,
  ];
  const pathStepById = new Map<number, number>();
  recommendation.pathNodeIds.forEach((nodeId, idx) => {
    pathStepById.set(nodeId, idx + 1);
  });

  const includedNodeIds = new Set<number>();
  const addIfVisible = (nodeId: number) => {
    const node = index.getNodeById(nodeId);
    if (!node || !isMainTreeVisibleNode(node)) return;
    includedNodeIds.add(nodeId);
  };

  for (const id of orderedRouteIds) {
    addIfVisible(id);
  }

  // Include 1-hop main-tree neighbors of every route node for spatial context.
  for (const id of orderedRouteIds) {
    const node = index.getNodeById(id);
    if (!node) continue;
    for (const neighborId of node.neighbors) {
      addIfVisible(neighborId);
    }
  }

  // Include up to 2 hops of already owned/planned nodes near the anchor
  // so players clearly see where the new branch attaches to their tree.
  const anchorFrontier: number[] = [recommendation.anchorNodeId];
  const visitedOwned = new Set<number>(anchorFrontier);
  for (let depth = 0; depth < 2; depth += 1) {
    const nextFrontier: number[] = [];
    for (const currentId of anchorFrontier) {
      const node = index.getNodeById(currentId);
      if (!node) continue;
      for (const neighborId of node.neighbors) {
        if (visitedOwned.has(neighborId)) continue;
        if (!allocatedSet.has(neighborId) && !plannedSet.has(neighborId)) {
          continue;
        }
        visitedOwned.add(neighborId);
        addIfVisible(neighborId);
        nextFrontier.push(neighborId);
      }
    }
    anchorFrontier.length = 0;
    anchorFrontier.push(...nextFrontier);
  }

  // Compute bounding box prioritizing the route nodes, expanded to include context nodes.
  const includedNodes: PassiveNode[] = [];
  for (const id of includedNodeIds) {
    const node = index.getNodeById(id);
    if (node) includedNodes.push(node);
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const node of includedNodes) {
    if (node.x < minX) minX = node.x;
    if (node.x > maxX) maxX = node.x;
    if (node.y < minY) minY = node.y;
    if (node.y > maxY) maxY = node.y;
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 1;
    minY = 0;
    maxY = 1;
  }

  const rawSpanX = Math.max(maxX - minX, 1);
  const rawSpanY = Math.max(maxY - minY, 1);
  const innerWidth = Math.max(width - padding * 2, 1);
  const innerHeight = Math.max(height - padding * 2, 1);
  const scale = Math.min(innerWidth / rawSpanX, innerHeight / rawSpanY);

  const offsetX = padding + (innerWidth - rawSpanX * scale) / 2;
  const offsetY = padding + (innerHeight - rawSpanY * scale) / 2;

  const project = (node: PassiveNode) => ({
    cx: Math.round((offsetX + (node.x - minX) * scale) * 10) / 10,
    cy: Math.round((offsetY + (node.y - minY) * scale) * 10) / 10,
  });

  const pathEdgeKeys = new Set<string>();
  for (let i = 0; i < orderedRouteIds.length - 1; i += 1) {
    pathEdgeKeys.add(edgeKey(orderedRouteIds[i]!, orderedRouteIds[i + 1]!));
  }

  const projectedById = new Map<number, { cx: number; cy: number }>();
  const previewNodes: NotablePathPreviewNode[] = [];

  for (const node of includedNodes) {
    const coords = project(node);
    projectedById.set(node.id, coords);

    let role: NotablePathNodeRole;
    if (node.id === recommendation.nodeId) {
      role = "target";
    } else if (pathStepById.has(node.id)) {
      role = "path";
    } else if (node.id === recommendation.anchorNodeId) {
      role = "anchor";
    } else if (plannedSet.has(node.id)) {
      role = "planned";
    } else if (allocatedSet.has(node.id)) {
      role = "allocated";
    } else {
      role = "context";
    }

    const pathStepIndex = pathStepById.get(node.id);
    previewNodes.push({
      node,
      nodeId: node.id,
      role,
      ...(pathStepIndex !== undefined ? { pathStepIndex } : {}),
      cx: coords.cx,
      cy: coords.cy,
      isAttributeTravel: isAttributeTravelNode(node),
    });
  }

  // Deterministic render order: context -> allocated -> planned -> anchor -> path -> target
  const roleRenderOrder: Record<NotablePathNodeRole, number> = {
    context: 0,
    allocated: 1,
    planned: 2,
    anchor: 3,
    path: 4,
    target: 5,
  };
  previewNodes.sort(
    (a, b) =>
      roleRenderOrder[a.role] - roleRenderOrder[b.role] || a.nodeId - b.nodeId,
  );

  // Build deduplicated edges between included nodes.
  const seenEdges = new Set<string>();
  const previewEdges: NotablePathPreviewEdge[] = [];

  for (const node of includedNodes) {
    const fromCoords = projectedById.get(node.id);
    if (!fromCoords) continue;

    for (const neighborId of node.neighbors) {
      if (!includedNodeIds.has(neighborId)) continue;
      const key = edgeKey(node.id, neighborId);
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);

      const toCoords = projectedById.get(neighborId);
      if (!toCoords) continue;

      const fromOwned = allocatedSet.has(node.id) || plannedSet.has(node.id);
      const toOwned =
        allocatedSet.has(neighborId) || plannedSet.has(neighborId);

      let edgeRole: NotablePathEdgeRole;
      if (pathEdgeKeys.has(key)) {
        edgeRole = "path";
      } else if (fromOwned && toOwned) {
        edgeRole = "planned";
      } else {
        edgeRole = "context";
      }

      previewEdges.push({
        id: key,
        fromNodeId: node.id,
        toNodeId: neighborId,
        x1: fromCoords.cx,
        y1: fromCoords.cy,
        x2: toCoords.cx,
        y2: toCoords.cy,
        role: edgeRole,
      });
    }
  }

  const edgeRenderOrder: Record<NotablePathEdgeRole, number> = {
    context: 0,
    planned: 1,
    path: 2,
  };
  previewEdges.sort(
    (a, b) =>
      edgeRenderOrder[a.role] - edgeRenderOrder[b.role] ||
      a.id.localeCompare(b.id),
  );

  // Summarize travel nodes along the newly allocated path (excluding target itself).
  let attributeNodes = 0;
  let smallPassiveNodes = 0;
  let intermediateNotables = 0;

  for (const nodeId of recommendation.pathNodeIds) {
    if (nodeId === recommendation.nodeId) continue;
    const node = index.getNodeById(nodeId);
    if (!node) continue;
    if (node.kind === "notable" || node.kind === "keystone") {
      intermediateNotables += 1;
    } else if (isAttributeTravelNode(node)) {
      attributeNodes += 1;
    } else {
      smallPassiveNodes += 1;
    }
  }

  return {
    width,
    height,
    anchorNodeId: recommendation.anchorNodeId,
    targetNodeId: recommendation.nodeId,
    nodes: previewNodes,
    edges: previewEdges,
    travelSummary: {
      totalNewPoints: recommendation.distance,
      attributeNodes,
      smallPassiveNodes,
      intermediateNotables,
    },
  };
}
