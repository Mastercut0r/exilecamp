import type { BuildPlan, PlannedPassiveTarget } from "./build-plan-types.js";
import type { GeneratedTreeDataset } from "./data-types.js";
import {
  computePassiveTreeBfs,
  type PassiveTreeIndex,
} from "./notable-advisor.js";

/**
 * Returns the deduplicated list of all passive node IDs allocated across
 * `plan.plannedNodes` in step order.
 */
export function getPlannedPassiveNodeIds(
  plan: Pick<BuildPlan, "plannedNodes">,
): number[] {
  const steps = plan.plannedNodes;
  if (!steps || steps.length === 0) return [];

  const seen = new Set<number>();
  const result: number[] = [];

  for (const step of steps) {
    for (const nodeId of step.pathNodeIds) {
      if (seen.has(nodeId)) continue;
      seen.add(nodeId);
      result.push(nodeId);
    }
    if (!seen.has(step.targetNodeId)) {
      seen.add(step.targetNodeId);
      result.push(step.targetNodeId);
    }
  }

  return result;
}

/**
 * Counts how many unique new passive points are committed in `plan.plannedNodes`
 * (excluding any node IDs already present in `plan.meta.importedNodeIds`).
 */
export function getTotalPlannedPointCount(
  plan: Pick<BuildPlan, "meta" | "plannedNodes">,
): number {
  const plannedIds = getPlannedPassiveNodeIds(plan);
  if (plannedIds.length === 0) return 0;

  if (plan.meta.importedNodeIds.length === 0) {
    return plannedIds.length;
  }

  const importedSet = new Set(plan.meta.importedNodeIds);
  let count = 0;
  for (const nodeId of plannedIds) {
    if (!importedSet.has(nodeId)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Appends a user-accepted passive target and its incremental path to `plan.plannedNodes`.
 * Deduplicates against already imported and previously planned nodes so every step stores
 * only the newly added points. Returns `plan` unchanged if the target is already planned
 * or no new valid node IDs remain.
 */
export function addPlannedPassiveTarget(
  plan: BuildPlan,
  target: PlannedPassiveTarget,
): BuildPlan {
  if (!Number.isInteger(target.targetNodeId) || target.targetNodeId < 0) {
    return plan;
  }

  const existingSteps = plan.plannedNodes ?? [];
  if (existingSteps.some((step) => step.targetNodeId === target.targetNodeId)) {
    return plan;
  }

  const owned = new Set<number>(plan.meta.importedNodeIds);
  for (const id of getPlannedPassiveNodeIds(plan)) {
    owned.add(id);
  }
  if (owned.has(target.targetNodeId)) {
    return plan;
  }

  const incrementalPath: number[] = [];
  const seenInStep = new Set<number>();
  for (const nodeId of target.pathNodeIds) {
    if (!Number.isInteger(nodeId) || nodeId < 0) continue;
    if (owned.has(nodeId) || seenInStep.has(nodeId)) continue;
    seenInStep.add(nodeId);
    incrementalPath.push(nodeId);
  }

  if (!seenInStep.has(target.targetNodeId)) {
    incrementalPath.push(target.targetNodeId);
  }

  if (incrementalPath.length === 0) {
    return plan;
  }

  return {
    ...plan,
    plannedNodes: [
      ...existingSteps,
      {
        targetNodeId: target.targetNodeId,
        pathNodeIds: incrementalPath,
      },
    ],
  };
}

/**
 * Removes a planned passive target from `plan.plannedNodes`.
 *
 * When removing an earlier step while subsequent targets remain and `treeOrIndex` is
 * supplied, the remaining targets are cleanly re-routed sequentially from
 * `importedNodeIds` + `className` via Multi-Source BFS so no disconnected travel nodes
 * are left behind.
 */
export function removePlannedPassiveTarget(
  plan: BuildPlan,
  targetNodeId: number,
  treeOrIndex?: GeneratedTreeDataset | PassiveTreeIndex,
): BuildPlan {
  const existingSteps = plan.plannedNodes;
  if (!existingSteps || existingSteps.length === 0) {
    return plan;
  }

  const targetIndex = existingSteps.findIndex(
    (step) => step.targetNodeId === targetNodeId,
  );
  if (targetIndex === -1) {
    return plan;
  }

  const remainingSteps = existingSteps.filter(
    (step) => step.targetNodeId !== targetNodeId,
  );

  if (remainingSteps.length === 0) {
    return clearPlannedPassiveTargets(plan);
  }

  const removedLast = targetIndex === existingSteps.length - 1;
  if (removedLast || !treeOrIndex) {
    return {
      ...plan,
      plannedNodes: remainingSteps,
    };
  }

  // Re-route remaining targets sequentially to keep the planned tree 100% connected.
  const reroutedSteps: PlannedPassiveTarget[] = [];
  const accumulatedPlannedIds: number[] = [];

  for (const step of remainingSteps) {
    const bfs = computePassiveTreeBfs(treeOrIndex, {
      allocatedNodeIds: plan.meta.importedNodeIds,
      plannedNodeIds: accumulatedPlannedIds,
      className: plan.meta.className,
    });

    const resolvedPath = bfs.getPath(step.targetNodeId);
    if (!resolvedPath || resolvedPath.pathNodeIds.length === 0) {
      // Target is already covered by an earlier rerouted path or unreachable.
      continue;
    }

    reroutedSteps.push({
      targetNodeId: step.targetNodeId,
      pathNodeIds: resolvedPath.pathNodeIds,
    });
    for (const nodeId of resolvedPath.pathNodeIds) {
      accumulatedPlannedIds.push(nodeId);
    }
  }

  if (reroutedSteps.length === 0) {
    return clearPlannedPassiveTargets(plan);
  }

  return {
    ...plan,
    plannedNodes: reroutedSteps,
  };
}

/**
 * Clears all accepted planned passive targets from the build plan.
 */
export function clearPlannedPassiveTargets(plan: BuildPlan): BuildPlan {
  if (!plan.plannedNodes || plan.plannedNodes.length === 0) {
    return plan;
  }
  const { plannedNodes: _removed, ...rest } = plan;
  return rest;
}
