import {
  MAX_PASSIVE_POINT_LIMIT,
  MIN_PASSIVE_POINT_LIMIT,
  type BuildPlan,
  type PassiveMark,
  type PassiveMarkPriority,
  type PassivePlan,
} from "./build-plan-types.js";

/**
 * Sorted by `nodeId`; `undefined` when neither marks nor a limit remain. Sorted input keeps its
 * identity, so changing only the limit does not invalidate anything derived from the marks.
 */
export function normalizePassivePlan(
  marks: readonly PassiveMark[],
  pointLimit: number | undefined,
): PassivePlan | undefined {
  if (marks.length === 0 && pointLimit === undefined) return undefined;
  const isSorted = marks.every(
    (mark, i) => i === 0 || marks[i - 1]!.nodeId <= mark.nodeId,
  );
  return {
    marks: isSorted ? marks : [...marks].sort((a, b) => a.nodeId - b.nodeId),
    ...(pointLimit !== undefined ? { pointLimit } : {}),
  };
}

function withPassivePlan(
  plan: BuildPlan,
  marks: readonly PassiveMark[],
  pointLimit: number | undefined,
): BuildPlan {
  const { passivePlan: _previous, ...rest } = plan;
  const passivePlan = normalizePassivePlan(marks, pointLimit);
  return passivePlan ? { ...rest, passivePlan } : rest;
}

/**
 * Marks a passive node, changes its priority, or removes the mark (`null`).
 * Returns the original plan for no-ops and invalid node IDs.
 */
export function setPassiveMark(
  plan: BuildPlan,
  nodeId: number,
  priority: PassiveMarkPriority | null,
): BuildPlan {
  if (!Number.isInteger(nodeId) || nodeId < 0) return plan;
  const marks = plan.passivePlan?.marks ?? [];
  const current = marks.find((mark) => mark.nodeId === nodeId)?.priority ?? null;
  if (current === priority) return plan;

  const others = marks.filter((mark) => mark.nodeId !== nodeId);
  return withPassivePlan(
    plan,
    priority === null ? others : [...others, { nodeId, priority }],
    plan.passivePlan?.pointLimit,
  );
}

/**
 * Sets the simulated passive point limit (rounded and clamped to 1–200) or removes it (`null`).
 * Returns the original plan for no-ops and non-finite values.
 */
export function setPassivePointLimit(
  plan: BuildPlan,
  limit: number | null,
): BuildPlan {
  if (limit !== null && !Number.isFinite(limit)) return plan;
  const nextLimit =
    limit === null
      ? undefined
      : Math.min(
          MAX_PASSIVE_POINT_LIMIT,
          Math.max(MIN_PASSIVE_POINT_LIMIT, Math.round(limit)),
        );
  if (plan.passivePlan?.pointLimit === nextLimit) return plan;
  return withPassivePlan(plan, plan.passivePlan?.marks ?? [], nextLimit);
}

/** Removes all marks and the point limit. Imported and ascendancy nodes stay. */
export function resetPassivePlan(plan: BuildPlan): BuildPlan {
  return plan.passivePlan ? withPassivePlan(plan, [], undefined) : plan;
}
