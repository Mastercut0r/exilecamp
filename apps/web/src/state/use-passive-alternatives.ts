import {
  MAX_PASSIVE_ALTERNATIVES,
  createPassiveAlternatives,
  pickPassiveAlternatives,
  type BuildPlan,
  type PassiveAlternative,
  type PassiveTreeIndex,
  type PassiveVerdict,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PassiveDiscovery } from "./passive-discovery";
import type { PassiveRouteView } from "./use-passive-route";

export interface PassiveAlternativesView {
  /** `pending`: it is known that there are some, but not yet which ones come first. */
  readonly status: "pending" | "ready";
  /** How many there are once the comparison is done. */
  readonly count: number;
  /** Points are missing while they are not known for the current route. */
  readonly entries: readonly (PassiveAlternative & {
    readonly points?: number;
  })[];
}

/** Longest time the verdicts are prepared without a pause. */
const SLICE_MS = 10;
const NO_CANDIDATES: ReadonlyMap<number, readonly PassiveAlternative[]> =
  new Map();

/**
 * Better matches for the visible search hits with a weak verdict. They are compared with the
 * verdicts of all passives, so those are prepared in short steps as soon as somebody searches.
 */
export function usePassiveAlternativeCandidates(
  tree: PassiveTreeIndex,
  build: BuildPlan,
  discovery: PassiveDiscovery,
  /** Changes with everything in `build` that the verdicts depend on. */
  getVerdict: (nodeId: number) => PassiveVerdict | undefined,
  hitNodeIds: readonly number[],
): ReadonlyMap<number, readonly PassiveAlternative[]> {
  const [preparedFor, setPreparedFor] = useState<typeof getVerdict>();
  const isPrepared = preparedFor === getVerdict;
  const isNeeded = hitNodeIds.length > 0;
  useEffect(() => {
    if (isPrepared || !isNeeded) return;
    const nodeIds = discovery.fits.keys();
    const prepare = () => {
      const end = performance.now() + SLICE_MS;
      while (performance.now() < end) {
        const { value, done } = nodeIds.next();
        if (done) return setPreparedFor(() => getVerdict);
        getVerdict(value);
      }
      timer = window.setTimeout(prepare);
    };
    let timer = window.setTimeout(prepare);
    return () => window.clearTimeout(timer);
  }, [isPrepared, isNeeded, discovery, getVerdict]);

  const findAlternatives = useMemo(
    () =>
      createPassiveAlternatives({
        tree,
        buildPlan: build,
        fits: discovery.fits,
        survival: discovery.survival,
        getVerdict,
      }),
    [tree, discovery, getVerdict],
  );
  const marks = build.passivePlan?.marks;
  const hitKey = hitNodeIds.join();
  return useMemo(() => {
    if (!isPrepared || hitNodeIds.length === 0) return NO_CANDIDATES;
    const marked = new Set((marks ?? []).map((mark) => mark.nodeId));
    return new Map(
      hitNodeIds
        .map((nodeId) => [nodeId, findAlternatives(nodeId, marked)] as const)
        .filter(([, candidates]) => candidates.length > 0),
    );
  }, [isPrepared, findAlternatives, marks, hitKey]);
}

/**
 * Names the alternatives of every hit only once all their points are known. Until then the last ones
 * stay, so nobody marks a notable that was swapped a moment before the click.
 */
export function usePassiveAlternatives(
  candidatesByHit: ReadonlyMap<number, readonly PassiveAlternative[]>,
  /** Alternatives of an earlier build are not kept. */
  discovery: PassiveDiscovery,
  { getExtraPoints, isMeasured }: PassiveRouteView,
): ReadonlyMap<number, PassiveAlternativesView> {
  const lastRef = useRef<{
    readonly discovery: PassiveDiscovery;
    readonly views: ReadonlyMap<number, PassiveAlternativesView>;
  }>(undefined);
  const last =
    lastRef.current?.discovery === discovery ? lastRef.current.views : undefined;

  const views = new Map<number, PassiveAlternativesView>();
  for (const [hitNodeId, candidates] of candidatesByHit) {
    const previous = last?.get(hitNodeId);
    const count = Math.min(candidates.length, MAX_PASSIVE_ALTERNATIVES);
    let view: PassiveAlternativesView;
    if (candidates.every(({ nodeId }) => isMeasured(nodeId))) {
      view = {
        status: "ready",
        count,
        entries: pickPassiveAlternatives(candidates, getExtraPoints).map(
          (entry) => ({
            ...entry,
            points: getExtraPoints(entry.nodeId) ?? undefined,
          }),
        ),
      };
    } else {
      // Without those marked meanwhile. The points belong to the previous route.
      const entries = (previous?.entries ?? []).flatMap(({ nodeId }) =>
        candidates.filter((candidate) => candidate.nodeId === nodeId),
      );
      view = { status: entries.length > 0 ? "ready" : "pending", count, entries };
    }
    // Keeps memoized cards from re-rendering while nothing changes.
    views.set(
      hitNodeId,
      previous && JSON.stringify(previous) === JSON.stringify(view)
        ? previous
        : view,
    );
  }
  useEffect(() => {
    lastRef.current = { discovery, views };
  });
  return views;
}
