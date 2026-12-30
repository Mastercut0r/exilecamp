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
  /** `null`: not reachable by a tree path. `undefined`: the calculation failed. */
  readonly extraPoints: ReadonlyMap<number, number | null | undefined>;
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
  /** Whether `hints` belong to the current build. */
  readonly hintsReady: boolean;
  /** `undefined` while pending, so outdated numbers are never shown. */
  readonly getExtraPoints: (nodeId: number) => number | null | undefined;
  /** Whether the extra points are final. Also true when they could not be calculated. */
  readonly isMeasured: (nodeId: number) => boolean;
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

/** A failed calculation must not keep the others, or the page, waiting. */
function attempt<T>(calculate: () => T): T | undefined {
  try {
    return calculate();
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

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

  const [failure, setFailure] = useState<{
    readonly key: string;
    readonly discovery: PassiveDiscovery;
  }>();
  const hasFailed =
    !current && failure?.key === key && failure.discovery === discovery;

  useEffect(() => {
    if (current || hasFailed) return;
    const timer = window.setTimeout(() => {
      const input = {
        tree,
        buildPlan: build,
        fits: discovery.fits,
        survival: discovery.survival,
      };
      const next = attempt((): RouteCalculation => {
        const route = planPassiveRoute(input);
        return {
          key,
          route,
          onTheWayNodeIds: findPassivesOnTheWay({ ...input, route }),
          extraPoints: new Map(),
        };
      });
      if (next) setCalculation(next);
      else setFailure({ key, discovery });
    });
    return () => window.clearTimeout(timer);
    // `key` covers everything in `build` that affects the route.
  }, [key, current, hasFailed, tree, discovery]);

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
        const hints =
          attempt(() => suggestRouteHints({ ...input, coverage })) ?? NO_HINTS;
        setHintResult({ route, coverage, hints });
        return;
      }

      const nodeIds = isBatch
        ? [...discovery.fits.keys()]
        : [onScreen ?? missing[0]!];
      const measured = attempt(() => measureExtraPoints({ ...input, nodeIds }));
      setCalculation((latest) =>
        latest?.key === key
          ? {
              ...latest,
              extraPoints: new Map([
                ...latest.extraPoints,
                ...nodeIds.map(
                  (nodeId) =>
                    [
                      nodeId,
                      measured && (measured.get(nodeId) ?? null),
                    ] as const,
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
    hints: hasFailed ? NO_HINTS : (hintResult?.hints ?? NO_HINTS),
    hintsReady: hasFailed || (current !== undefined && !hintsPending),
    getExtraPoints: (nodeId) => current?.extraPoints.get(nodeId),
    isMeasured: (nodeId) =>
      hasFailed || (current?.extraPoints.has(nodeId) ?? false),
  };
}
