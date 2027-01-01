import {
  EXTRA_POINTS_BATCH_LIMIT,
  findPassivesOnTheWay,
  measureExtraPointsInSteps,
  planPassiveRouteInSteps,
  suggestRouteHintsInSteps,
  type BuildPlan,
  type PassiveRoute,
  type PassiveRouteHint,
  type PassiveTreeIndex,
  type PlanPassiveRouteInput,
  type Steps,
  type SurvivalCoverage,
} from "@poe2-planner/domain";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PassiveDiscovery } from "./passive-discovery";
import { scheduleTask } from "./schedule-task";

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

/** Hints being calculated. Only valid for exactly this route and coverage. */
interface HintJob {
  readonly route: PassiveRoute;
  readonly coverage: SurvivalCoverage;
  readonly steps: Steps<readonly PassiveRouteHint[]>;
}

/** Extra points being calculated. Only valid for exactly this route and discovery. */
interface PointsJob {
  readonly route: PassiveRoute;
  readonly discovery: PassiveDiscovery;
  readonly nodeIds: readonly number[];
  readonly steps: Steps<ReadonlyMap<number, number>>;
}

export interface PassiveRouteView {
  /**
   * Last finished route. Stays visible while a new one is calculated, and is dropped when that
   * fails, because it no longer fits the marks.
   */
  readonly route: PassiveRoute | undefined;
  /** Fitting passives on `route` that are not marked. */
  readonly onTheWayNodeIds: readonly number[];
  /** Set from a failed calculation until the next successful one. */
  readonly failure: "failed" | "recalculating" | undefined;
  readonly retry: () => void;
  /** Hints of the last finished calculation. `undefined` without a route. */
  readonly hints: readonly PassiveRouteHint[] | undefined;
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
/** Otherwise a retry that fails at once would look and sound as if nothing had happened. */
const RETRY_DELAY_MS = 400;

/** Longest time anything is calculated without a pause. Leaves the rest of a frame to the page. */
const SLICE_MS = 10;

/**
 * Continues for one time slice. `undefined`: there is more to do. A failed calculation ends without
 * a `value`, it must not keep the others, or the page, waiting.
 */
function runSlice<T>(steps: Steps<T>): { readonly value?: T } | undefined {
  const end = performance.now() + SLICE_MS;
  try {
    do {
      const step = steps.next();
      if (step.done) return { value: step.value };
    } while (performance.now() < end);
    return undefined;
  } catch (error) {
    console.error(error);
    return {};
  }
}

function* calculateRoute(
  key: string,
  input: PlanPassiveRouteInput,
): Steps<RouteCalculation> {
  const route = yield* planPassiveRouteInSteps(input);
  yield;
  return {
    key,
    route,
    onTheWayNodeIds: findPassivesOnTheWay({ ...input, route }),
    extraPoints: new Map(),
  };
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
    readonly isRetrying: boolean;
  }>();
  const isSameInput = failure?.key === key && failure.discovery === discovery;
  const isRetrying = isSameInput && failure.isRetrying;
  const hasFailed = !current && isSameInput && !isRetrying;
  const retry = useCallback(
    () => setFailure((last) => last && { ...last, isRetrying: true }),
    [],
  );

  useEffect(() => {
    if (current || hasFailed) return;
    const steps = calculateRoute(key, {
      tree,
      buildPlan: build,
      fits: discovery.fits,
      survival: discovery.survival,
    });
    const runTask = () => {
      const result = runSlice(steps);
      if (!result) {
        cancel = scheduleTask(runTask);
        return;
      }
      setCalculation(result.value);
      setFailure(
        result.value ? undefined : { key, discovery, isRetrying: false },
      );
    };
    let cancel = scheduleTask(runTask, isRetrying ? RETRY_DELAY_MS : 0);
    return () => cancel();
    // `key` covers everything in `build` that affects the route.
  }, [key, current, hasFailed, isRetrying, tree, discovery]);

  const [hintResult, setHintResult] = useState<HintResult>();
  const hintJobRef = useRef<HintJob>(undefined);
  const pointsJobRef = useRef<PointsJob>(undefined);
  const missing = current
    ? visibleNodeIds.filter((nodeId) => !current.extraPoints.has(nodeId))
    : [];
  const missingKey = missing.join();
  const hintsPending =
    current !== undefined &&
    (hintResult?.route !== current.route || hintResult.coverage !== coverage);

  // Short tasks: cards on screen first, then the hints, then all other cards.
  useEffect(() => {
    // Calculations for an earlier route or coverage are outdated and never continue.
    if (!hintsPending) hintJobRef.current = undefined;
    const pointsJob = pointsJobRef.current;
    if (
      pointsJob?.route !== current?.route ||
      pointsJob?.discovery !== discovery ||
      !missing.some((nodeId) => pointsJob.nodeIds.includes(nodeId))
    ) {
      pointsJobRef.current = undefined;
    }
    if (!current || (missing.length === 0 && !hintsPending)) return;
    let cancel = scheduleTask(runTask);
    return () => cancel();

    function runTask() {
      if (!current) return;
      const { route } = current;
      const input = {
        tree,
        buildPlan: build,
        fits: discovery.fits,
        survival: discovery.survival,
        route,
      };
      let points = pointsJobRef.current;
      if (!points) {
        // Below the limit, all nodes cost the same as one: later "Show more" is then instant.
        const isBatch = route.steps.length < EXTRA_POINTS_BATCH_LIMIT;
        // Asked anew for every card, so the order follows the user while scrolling.
        const onScreen = isBatch ? missing[0] : findOnScreen(missing);
        if (onScreen === undefined && hintsPending) {
          let hints = hintJobRef.current;
          if (hints?.route !== route || hints.coverage !== coverage) {
            const steps = suggestRouteHintsInSteps({ ...input, coverage });
            hints = { route, coverage, steps };
            hintJobRef.current = hints;
          }
          const result = runSlice(hints.steps);
          if (result) {
            setHintResult({ route, coverage, hints: result.value ?? NO_HINTS });
          }
          // Cards that came on screen meanwhile go first, the hints continue after them.
          else cancel = scheduleTask(runTask);
          return;
        }
        const nodeIds = isBatch
          ? [...discovery.fits.keys()]
          : [onScreen ?? missing[0]!];
        const steps = measureExtraPointsInSteps({ ...input, nodeIds });
        points = { route, discovery, nodeIds, steps };
        pointsJobRef.current = points;
      }

      const result = runSlice(points.steps);
      if (!result) {
        cancel = scheduleTask(runTask);
        return;
      }
      pointsJobRef.current = undefined;
      const { nodeIds } = points;
      const measured = result.value;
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
    }
  }, [key, current, missingKey, hintsPending, tree, discovery, coverage, findOnScreen]);

  return {
    route: calculation?.route,
    onTheWayNodeIds: calculation?.onTheWayNodeIds ?? NO_NODE_IDS,
    failure: failure && (hasFailed ? "failed" : "recalculating"),
    retry,
    hints: calculation && hintResult?.hints,
    hintsReady: hasFailed || (current !== undefined && !hintsPending),
    getExtraPoints: (nodeId) => current?.extraPoints.get(nodeId),
    isMeasured: (nodeId) =>
      hasFailed || (current?.extraPoints.has(nodeId) ?? false),
  };
}
