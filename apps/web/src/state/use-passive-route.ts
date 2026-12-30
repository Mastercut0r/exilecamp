import {
  EXTRA_POINTS_BATCH_LIMIT,
  findPassivesOnTheWay,
  measureExtraPoints,
  planPassiveRoute,
  suggestRouteHints,
  type BuildPlan,
  type PassiveRoute,
  type PassiveRouteHint,
  type PassiveTreeIndex,
  type SurvivalCoverage,
} from "@poe2-planner/domain";
import { useEffect, useState } from "react";
import type { PassiveDiscovery } from "./passive-discovery";

interface RouteCalculation {
  readonly key: string;
  readonly route: PassiveRoute;
  readonly onTheWayNodeIds: readonly number[];
  /** `null`: not reachable by a tree path. */
  readonly extraPoints: ReadonlyMap<number, number | null>;
}

interface HintResult {
  readonly route: PassiveRoute;
  readonly coverage: SurvivalCoverage;
  readonly hints: readonly PassiveRouteHint[];
}

export interface PassiveRouteView {
  /** Last finished route. Stays visible while a new one is calculated. */
  readonly route: PassiveRoute | undefined;
  /** Fitting passives on `route` that are not marked. */
  readonly onTheWayNodeIds: readonly number[];
  /** Hints of the last finished calculation. */
  readonly hints: readonly PassiveRouteHint[];
  /** `undefined` while pending, so outdated numbers are never shown. */
  readonly getExtraPoints: (nodeId: number) => number | null | undefined;
}

function getRouteKey(build: BuildPlan): string {
  return JSON.stringify([
    build.passivePlan?.marks ?? [],
    build.meta.importedNodeIds,
    build.meta.className,
    build.meta.ascendancyName,
  ]);
}

const NO_NODE_IDS: readonly number[] = [];
const NO_HINTS: readonly PassiveRouteHint[] = [];

/**
 * Calculates the route and the extra points of the visible cards after painting, so marking a
 * card responds immediately. Work is split into tasks that keep the page responsive.
 */
export function usePassiveRoute(
  tree: PassiveTreeIndex,
  build: BuildPlan,
  discovery: PassiveDiscovery,
  coverage: SurvivalCoverage,
  visibleNodeIds: readonly number[],
  /** First of the given nodes whose card is on screen. Must be a stable reference. */
  findOnScreen: (nodeIds: readonly number[]) => number | undefined,
): PassiveRouteView {
  const key = getRouteKey(build);
  const [calculation, setCalculation] = useState<RouteCalculation>();
  const current = calculation?.key === key ? calculation : undefined;

  useEffect(() => {
    if (current) return;
    const timer = window.setTimeout(() => {
      const input = {
        tree,
        buildPlan: build,
        fits: discovery.fits,
        survival: discovery.survival,
      };
      const route = planPassiveRoute(input);
      setCalculation({
        key,
        route,
        onTheWayNodeIds: findPassivesOnTheWay({ ...input, route }),
        extraPoints: new Map(),
      });
    });
    return () => window.clearTimeout(timer);
    // `key` covers everything in `build` that affects the route.
  }, [key, current, tree, discovery]);

  const [hintResult, setHintResult] = useState<HintResult>();
  const missing = current
    ? visibleNodeIds.filter((nodeId) => !current.extraPoints.has(nodeId))
    : [];
  const missingKey = missing.join();
  const hintsPending =
    current !== undefined &&
    (hintResult?.route !== current.route || hintResult.coverage !== coverage);

  // One task per run: cards on screen first, then the hints, then all other cards.
  useEffect(() => {
    if (!current || (missing.length === 0 && !hintsPending)) return;
    const timer = window.setTimeout(() => {
      const { route } = current;
      const input = {
        tree,
        buildPlan: build,
        fits: discovery.fits,
        survival: discovery.survival,
        route,
      };
      // Below the limit, all nodes cost the same as one: later "Show more" is then instant.
      const isBatch = route.steps.length < EXTRA_POINTS_BATCH_LIMIT;
      // Asked anew for every task, so the order follows the user while scrolling.
      const onScreen = isBatch ? missing[0] : findOnScreen(missing);
      if (onScreen === undefined && hintsPending) {
        const hints = suggestRouteHints({ ...input, coverage });
        setHintResult({ route, coverage, hints });
        return;
      }

      const nodeIds = isBatch
        ? [...discovery.fits.keys()]
        : [onScreen ?? missing[0]!];
      const measured = measureExtraPoints({ ...input, nodeIds });
      setCalculation((latest) =>
        latest?.key === key
          ? {
              ...latest,
              extraPoints: new Map([
                ...latest.extraPoints,
                ...nodeIds.map(
                  (nodeId) => [nodeId, measured.get(nodeId) ?? null] as const,
                ),
              ]),
            }
          : latest,
      );
    });
    return () => window.clearTimeout(timer);
  }, [key, current, missingKey, hintsPending, tree, discovery, coverage, findOnScreen]);

  return {
    route: calculation?.route,
    onTheWayNodeIds: calculation?.onTheWayNodeIds ?? NO_NODE_IDS,
    hints: hintResult?.hints ?? NO_HINTS,
    getExtraPoints: (nodeId) => current?.extraPoints.get(nodeId),
  };
}
