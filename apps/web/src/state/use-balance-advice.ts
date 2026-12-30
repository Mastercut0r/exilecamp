import type { PassiveRouteHint } from "@poe2-planner/domain";
import { useEffect, useRef } from "react";
import type { SurvivalGap } from "./passive-discovery";
import type { PassiveRouteView } from "./use-passive-route";

export interface BalanceAdvice {
  /** `pending`: still calculating and the last suggestion no longer fits. */
  readonly status: "pending" | "ready";
  /** Closes the gap. Points are missing while they are not known for the current route. */
  readonly suggestion?: { readonly nodeId: number; readonly points?: number };
  /** Hints without the suggestion. `undefined` until the first calculation is done. */
  readonly hints?: readonly PassiveRouteHint[];
}

const PENDING: BalanceAdvice = { status: "pending" };

/** `undefined` until no pending calculation can change the result any more. */
function findAdvice(
  gap: SurvivalGap | undefined,
  { hints, hintsReady, isMeasured, getExtraPoints }: PassiveRouteView,
): BalanceAdvice | undefined {
  if (!hintsReady) return undefined;
  if (!gap) return { status: "ready", hints };

  // The hints know the cheapest way to close the gap.
  const hint = hints.find(
    (entry) =>
      entry.kind === "cheapAddition" &&
      gap.goal !== undefined &&
      entry.forGoal === gap.goal &&
      gap.isClosedBy(entry.nodeId),
  );
  let suggestion: BalanceAdvice["suggestion"];
  if (hint?.kind === "cheapAddition") {
    suggestion = { nodeId: hint.nodeId, points: hint.extraPoints };
  } else {
    if (!gap.candidateNodeIds.every(isMeasured)) return undefined;
    const [cheapest] = gap.candidateNodeIds
      .map((nodeId) => ({ nodeId, points: getExtraPoints(nodeId) }))
      .filter(({ points }) => points !== null)
      .sort(
        (a, b) =>
          (a.points ?? Number.MAX_SAFE_INTEGER) -
          (b.points ?? Number.MAX_SAFE_INTEGER),
      );
    suggestion = cheapest && {
      nodeId: cheapest.nodeId,
      points: cheapest.points ?? undefined,
    };
  }
  return {
    status: "ready",
    suggestion,
    hints: hints.filter((entry) => entry.nodeId !== suggestion?.nodeId),
  };
}

/**
 * Suggestion and hints change together, and only once the result is final. Until then the last
 * ones stay, so nobody marks a notable that was swapped a moment before the click.
 */
export function useBalanceAdvice(
  gap: SurvivalGap | undefined,
  routeView: PassiveRouteView,
): BalanceAdvice {
  const lastRef = useRef(PENDING);
  const advice = findAdvice(gap, routeView);
  useEffect(() => {
    if (advice) lastRef.current = advice;
  });
  if (advice) return advice;

  const { suggestion, hints } = lastRef.current;
  return suggestion && gap?.isClosedBy(suggestion.nodeId)
    ? // Its points belong to the previous route.
      { status: "ready", suggestion: { nodeId: suggestion.nodeId }, hints }
    : { status: "pending", hints };
}
