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

  const [hints, setHints] = useState(NO_HINTS);
  const currentRoute = current?.route;

  useEffect(() => {
    if (!currentRoute) return;
    const timer = window.setTimeout(() => {
      setHints(
        suggestRouteHints({
          tree,
          buildPlan: build,
          fits: discovery.fits,
          survival: discovery.survival,
          route: currentRoute,
          coverage,
        }),
      );
    });
    return () => window.clearTimeout(timer);
    // `currentRoute` changes with everything in `build` that affects the hints.
  }, [currentRoute, tree, discovery, coverage]);

  const missing = current
    ? visibleNodeIds.filter((nodeId) => !current.extraPoints.has(nodeId))
    : [];
  const missingKey = missing.join();

  useEffect(() => {
    if (!current || missing.length === 0) return;
    const { route } = current;
    // Below the limit, all nodes cost the same as one: later "Show more" is then instant.
    const nodeIds =
      route.steps.length < EXTRA_POINTS_BATCH_LIMIT
        ? [...discovery.fits.keys()]
        : missing.slice(0, 1);
    const timer = window.setTimeout(() => {
      const measured = measureExtraPoints({
        tree,
        buildPlan: build,
        fits: discovery.fits,
        survival: discovery.survival,
        route,
        nodeIds,
      });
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
  }, [key, current, missingKey, tree, discovery]);

  return {
    route: calculation?.route,
    onTheWayNodeIds: calculation?.onTheWayNodeIds ?? NO_NODE_IDS,
    hints,
    getExtraPoints: (nodeId) => current?.extraPoints.get(nodeId),
  };
}
