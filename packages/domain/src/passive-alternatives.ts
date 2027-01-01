import type { BuildPlan } from "./build-plan-types.js";
import {
  computePassiveTreeBfs,
  type PassiveTreeIndex,
} from "./notable-advisor.js";
import type { PassiveFit } from "./passive-fit.js";
import type { PassiveTopic } from "./passive-reach.js";
import {
  getSelectedSurvivalGoals,
  getSurvivalGoalOfPillar,
  type SurvivalFit,
  type SurvivalPillar,
} from "./passive-survival.js";
import {
  PASSIVE_VERDICTS,
  type PassiveVerdict,
  type PassiveVerdictKind,
} from "./passive-verdict.js";

// ---------------------------------------------------------------------------
// Public Contract (#250)
// ---------------------------------------------------------------------------

/** What a passive and its alternative have in common. */
export type SharedPassivePurpose =
  | { readonly kind: "pillar"; readonly pillar: SurvivalPillar }
  | { readonly kind: "topic"; readonly topic: PassiveTopic }
  | { readonly kind: "skills"; readonly slotIds: readonly string[] };

export interface PassiveAlternative {
  readonly nodeId: number;
  readonly purpose: SharedPassivePurpose;
  /** Alternatives with the same tier are equally good. Fewer extra points then decide. */
  readonly tier: number;
}

export interface PassiveAlternativesInput {
  readonly tree: PassiveTreeIndex;
  readonly buildPlan: BuildPlan;
  readonly fits: ReadonlyMap<number, PassiveFit>;
  readonly survival: ReadonlyMap<number, SurvivalFit>;
  /** See `createPassiveVerdicts`. */
  readonly getVerdict: (nodeId: number) => PassiveVerdict | undefined;
}

export const MAX_PASSIVE_ALTERNATIVES = 2;
/**
 * One more than is shown, so that fewer points can decide. Every candidate costs a route
 * calculation of its own, see `EXTRA_POINTS_BATCH_LIMIT`.
 */
const MAX_CANDIDATES = MAX_PASSIVE_ALTERNATIVES + 1;

/** `useful` is no weak verdict, and `unknown` leaves nothing to compare. */
const WEAK_VERDICTS: ReadonlySet<PassiveVerdictKind> = new Set([
  "partial",
  "wouldFit",
  "noFit",
]);
/** Would fit or cannot be judged: no good advice, even where it is a step up from `noFit`. */
const HELPFUL_VERDICTS: ReadonlySet<PassiveVerdictKind> = new Set([
  "fits",
  "partial",
  "useful",
]);

// ---------------------------------------------------------------------------
// Alternatives
// ---------------------------------------------------------------------------

const rankOf = (kind: PassiveVerdictKind) => PASSIVE_VERDICTS.indexOf(kind);

/**
 * Finds passives that serve the same purpose as one with a weak verdict, but have a better verdict.
 * Best first, up to three, see `pickPassiveAlternatives`. A shared type of defence, damage type, or
 * mechanic says more than a shared skill, which nearly every offensive passive helps.
 */
export function createPassiveAlternatives({
  tree,
  buildPlan,
  fits,
  survival,
  getVerdict,
}: PassiveAlternativesInput): (
  nodeId: number,
  /** Marked passives. Allocated ones are never suggested anyway. */
  markedNodeIds: ReadonlySet<number>,
) => readonly PassiveAlternative[] {
  const goals = getSelectedSurvivalGoals(buildPlan.focusTags);
  const isGoal = (pillar: SurvivalPillar) => {
    const goal = getSurvivalGoalOfPillar(pillar);
    return goal !== undefined && goals.includes(goal);
  };

  let helpful: readonly PassiveVerdict[] | undefined;
  /** The same for every search, so they are only collected once. */
  const collectHelpful = (): readonly PassiveVerdict[] => {
    const { importedNodeIds, className, ascendancyName } = buildPlan.meta;
    const bfs = computePassiveTreeBfs(tree, {
      allocatedNodeIds: importedNodeIds,
      className,
      ascendancyName,
    });
    const owned = new Set(importedNodeIds);
    return [...fits.keys()]
      .sort((a, b) => a - b)
      .filter((nodeId) => !owned.has(nodeId) && (bfs.getDistance(nodeId) ?? 0) > 0)
      .flatMap((nodeId) => getVerdict(nodeId) ?? [])
      .filter(
        ({ verdict, conflictsWithGoals }) =>
          HELPFUL_VERDICTS.has(verdict) && conflictsWithGoals.length === 0,
      );
  };

  const cache = new Map<number, readonly RankedAlternative[]>();
  const rank = (searched: PassiveVerdict): readonly RankedAlternative[] => {
    const { slotIds, pillars, boosts } = searched.purpose;
    helpful ??= collectHelpful();
    return helpful
      .filter(
        ({ nodeId, verdict }) =>
          nodeId !== searched.nodeId && rankOf(verdict) < rankOf(searched.verdict),
      )
      .flatMap(({ nodeId, verdict, gains }): RankedAlternative[] => {
        const sharedPillars = pillars.filter((id) => gains.pillars.includes(id));
        const sharedTopics = boosts.filter((id) => gains.topics.includes(id));
        const sharedSlotIds = slotIds.filter((id) => gains.slotIds.includes(id));
        const pillar = sharedPillars.find(isGoal) ?? sharedPillars[0];
        const topic = sharedTopics[0];
        let purpose: SharedPassivePurpose;
        if (pillar) purpose = { kind: "pillar", pillar };
        else if (topic) purpose = { kind: "topic", topic };
        else if (sharedSlotIds.length > 0) {
          purpose = { kind: "skills", slotIds: sharedSlotIds };
        } else return [];
        return [
          {
            nodeId,
            purpose,
            order: [
              -(sharedPillars.length + sharedTopics.length),
              rankOf(verdict),
              -sharedSlotIds.length,
            ],
            score:
              (purpose.kind === "pillar" ? survival : fits).get(nodeId)?.score ?? 0,
          },
        ];
      })
      .sort(
        (a, b) =>
          compareOrder(a.order, b.order) || b.score - a.score || a.nodeId - b.nodeId,
      );
  };

  return (nodeId, markedNodeIds) => {
    const searched = getVerdict(nodeId);
    if (!searched || !WEAK_VERDICTS.has(searched.verdict)) return [];
    let ranked = cache.get(nodeId);
    if (!ranked) cache.set(nodeId, (ranked = rank(searched)));
    const candidates = ranked
      .filter((entry) => !markedNodeIds.has(entry.nodeId))
      .slice(0, MAX_CANDIDATES);
    let tier = 0;
    return candidates.map((entry, i) => {
      const previous = candidates[i - 1];
      if (previous && compareOrder(previous.order, entry.order) !== 0) tier += 1;
      return { nodeId: entry.nodeId, purpose: entry.purpose, tier };
    });
  };
}

interface RankedAlternative extends Omit<PassiveAlternative, "tier"> {
  /** Shared purposes, verdict, shared skills. Smaller is better. */
  readonly order: readonly [number, number, number];
  readonly score: number;
}

const compareOrder = (
  a: RankedAlternative["order"],
  b: RankedAlternative["order"],
): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** The ones to show. Among equally good ones, those with fewer extra points come first. */
export function pickPassiveAlternatives(
  candidates: readonly PassiveAlternative[],
  /** `undefined` if the points could not be calculated. */
  getExtraPoints: (nodeId: number) => number | null | undefined,
): readonly PassiveAlternative[] {
  const pointsOf = ({ nodeId }: PassiveAlternative) =>
    getExtraPoints(nodeId) ?? Number.MAX_SAFE_INTEGER;
  // Sorting is stable, so equal points keep the given order.
  return [...candidates]
    .sort((a, b) => a.tier - b.tier || pointsOf(a) - pointsOf(b))
    .slice(0, MAX_PASSIVE_ALTERNATIVES);
}
