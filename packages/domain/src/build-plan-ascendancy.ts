import type { AscendancyPick, BuildPlan } from "./build-plan-types.js";

function withPicks(plan: BuildPlan, picks: readonly AscendancyPick[]): BuildPlan {
  const { ascendancyPlan: _previous, ...rest } = plan;
  return picks.length > 0 ? { ...rest, ascendancyPlan: { picks } } : rest;
}

/**
 * Appends an ascendancy node to the plan. A node that is already planned keeps its position and
 * only gets the option, `undefined` keeps its option and `null` removes it.
 * Returns the original plan for no-ops and invalid IDs.
 */
export function setAscendancyPick(
  plan: BuildPlan,
  nodeId: number,
  choiceId?: number | null,
): BuildPlan {
  const isId = (id: number) => Number.isInteger(id) && id >= 0;
  if (!isId(nodeId) || (choiceId != null && !isId(choiceId))) return plan;
  const picks = plan.ascendancyPlan?.picks ?? [];
  const current = picks.find((pick) => pick.nodeId === nodeId);
  if (current && (choiceId === undefined || (choiceId ?? undefined) === current.choiceId)) {
    return plan;
  }
  const pick: AscendancyPick = { nodeId, ...(choiceId != null ? { choiceId } : {}) };
  return withPicks(
    plan,
    current ? picks.map((other) => (other === current ? pick : other)) : [...picks, pick],
  );
}

/** Returns the original plan if none of the nodes is planned. */
export function removeAscendancyPicks(
  plan: BuildPlan,
  nodeIds: readonly number[],
): BuildPlan {
  const picks = plan.ascendancyPlan?.picks ?? [];
  const kept = picks.filter(({ nodeId }) => !nodeIds.includes(nodeId));
  return kept.length === picks.length ? plan : withPicks(plan, kept);
}

/** Moves a planned node to `index` (clamped). Returns the original plan for no-ops. */
export function moveAscendancyPick(
  plan: BuildPlan,
  nodeId: number,
  index: number,
): BuildPlan {
  const picks = plan.ascendancyPlan?.picks ?? [];
  const from = picks.findIndex((pick) => pick.nodeId === nodeId);
  if (from < 0 || !Number.isInteger(index)) return plan;
  const to = Math.min(picks.length - 1, Math.max(0, index));
  if (to === from) return plan;
  const others = picks.filter((_pick, i) => i !== from);
  return withPicks(plan, [...others.slice(0, to), picks[from]!, ...others.slice(to)]);
}
