import {
  SURVIVAL_DEFENSE_GOALS,
  assessPassives,
  assessSurvival,
  buildPassiveConditionContext,
  isActiveSurvivalFit,
  isPrimarilyDefensiveNode,
  type BuildPlan,
  type ComboCatalog,
  type PassiveFit,
  type PassiveGroup,
  type PassiveTreeIndex,
  type SurvivalCoverage,
  type SurvivalFit,
} from "@poe2-planner/domain";

/** Cards shown per group before "Show more". */
export const INITIAL_CARD_COUNT = 6;
/** Every defensive goal has its own group, so one row each is enough. */
export const INITIAL_GOAL_CARD_COUNT = 3;
export const MORE_CARD_COUNT = 12;

export interface PassiveDiscovery {
  readonly fits: ReadonlyMap<number, PassiveFit>;
  readonly survival: ReadonlyMap<number, SurvivalFit>;
  /** Offensive groups in display order: several skills, combos, single skills. */
  readonly groups: readonly PassiveGroup[];
  readonly survivalNodeIds: readonly number[];
  readonly wouldFitNodeIds: readonly number[];
}

export function getSelectedDefenseGoals(focusTags: readonly string[]): string[] {
  return SURVIVAL_DEFENSE_GOALS.filter((goal) => focusTags.includes(goal));
}

export interface SurvivalGoalGroups {
  readonly goals: readonly {
    readonly goal: string;
    readonly nodeIds: readonly number[];
  }[];
  /** Useful for survival, but not for a selected goal. */
  readonly generalNodeIds: readonly number[];
}

/**
 * Lists every survival node once. A node that serves several goals goes to the goal with the
 * fewest matches. Marks play no role, so cards never move while marking.
 */
export function groupSurvivalByGoal(
  { survivalNodeIds, survival }: Pick<PassiveDiscovery, "survivalNodeIds" | "survival">,
  goals: readonly string[],
): SurvivalGoalGroups {
  const servesGoal = (nodeId: number, goal: string) =>
    survival.get(nodeId)?.matchedGoals.includes(goal) ?? false;
  const matchCount = new Map(
    goals.map((goal) => [
      goal,
      survivalNodeIds.filter((nodeId) => servesGoal(nodeId, goal)).length,
    ]),
  );
  const scarcestFirst = [...goals].sort(
    (a, b) => matchCount.get(a)! - matchCount.get(b)!,
  );
  const goalOf = new Map(
    survivalNodeIds.map((nodeId) => [
      nodeId,
      scarcestFirst.find((goal) => servesGoal(nodeId, goal)),
    ]),
  );
  return {
    goals: goals.map((goal) => ({
      goal,
      nodeIds: survivalNodeIds.filter((nodeId) => goalOf.get(nodeId) === goal),
    })),
    generalNodeIds: survivalNodeIds.filter(
      (nodeId) => goalOf.get(nodeId) === undefined,
    ),
  };
}

export interface SurvivalGap {
  /** The first open defensive goal. Missing when only the overall share is low. */
  readonly goal?: string;
  /** Best ranked passives that would help, without marked and owned ones. */
  readonly candidateNodeIds: readonly number[];
  /** Would marking this passive help? Never true for marked and owned ones. */
  readonly isClosedBy: (nodeId: number) => boolean;
}

const MAX_GAP_CANDIDATES = 3;

/** Without a selected defensive goal there is nothing to measure against, so no gap. */
export function findSurvivalGap(
  coverage: SurvivalCoverage,
  discovery: PassiveDiscovery,
  tree: PassiveTreeIndex,
  takenNodeIds: readonly number[],
): SurvivalGap | undefined {
  if (coverage.goals.length === 0) return undefined;
  const goal = coverage.goals.find((entry) => entry.level === "open")?.goal;
  if (goal === undefined && !coverage.needsMoreSurvival) return undefined;

  const taken = new Set(takenNodeIds);
  const isClosedBy = (nodeId: number) => {
    const fit = discovery.survival.get(nodeId);
    return (
      isActiveSurvivalFit(fit) &&
      !taken.has(nodeId) &&
      !tree.getNodeById(nodeId)?.anointOnly &&
      fit.conflictsWithGoals.length === 0 &&
      (goal === undefined || fit.matchedGoals.includes(goal))
    );
  };
  return {
    ...(goal !== undefined ? { goal } : {}),
    candidateNodeIds: discovery.survivalNodeIds
      .filter(isClosedBy)
      .slice(0, MAX_GAP_CANDIDATES),
    isClosedBy,
  };
}

const GROUP_ORDER: Readonly<Record<PassiveGroup["kind"], number>> = {
  multiSkill: 0,
  combo: 1,
  skill: 2,
};

/** Rates all passives for the build and lists every node exactly once. */
export function discoverPassives(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
): PassiveDiscovery {
  const offense = assessPassives({ tree, buildPlan, catalog });
  const survival = assessSurvival({ tree, buildPlan, catalog });
  const context = buildPassiveConditionContext(buildPlan, catalog, tree);

  // Nodes that serve both sides appear where most of their effects belong.
  const survivalRanked = new Set(survival.rankedNodeIds);
  const groups = offense.groups
    .map((group) => ({
      ...group,
      nodeIds: group.nodeIds.filter(
        (nodeId) =>
          !survivalRanked.has(nodeId) ||
          !isPrimarilyDefensiveNode(tree.getNodeById(nodeId)!, context),
      ),
    }))
    .filter((group) => group.nodeIds.length > 0)
    .sort((a, b) => GROUP_ORDER[a.kind] - GROUP_ORDER[b.kind]);
  const inGroups = new Set(groups.flatMap((group) => group.nodeIds));

  const survivalNodeIds = survival.rankedNodeIds.filter(
    (nodeId) => !inGroups.has(nodeId),
  );

  const shown = new Set([...inGroups, ...survivalNodeIds]);
  const survivalWouldFit = [...survival.fits.values()]
    .filter((fit) => fit.status === "wouldFit")
    .sort((a, b) => b.score - a.score || a.nodeId - b.nodeId)
    .map((fit) => fit.nodeId);

  return {
    fits: offense.fits,
    survival: survival.fits,
    groups,
    survivalNodeIds,
    wouldFitNodeIds: [
      ...new Set([...offense.wouldFit, ...survivalWouldFit]),
    ].filter((nodeId) => !shown.has(nodeId)),
  };
}

/**
 * Narrows the offensive groups to one skill. Nodes from other skills' groups that also help it
 * are listed under the selected skill. Survival is never filtered, also not
 * among the nodes that would fit.
 */
export function filterDiscoveryBySlot(
  discovery: PassiveDiscovery,
  slotId: string | null,
): PassiveDiscovery {
  if (slotId === null) return discovery;
  const helpsSlot = (nodeId: number) =>
    discovery.fits
      .get(nodeId)
      ?.benefits.some((benefit) => benefit.slotId === slotId) ?? false;

  const groups: PassiveGroup[] = [];
  const own: number[] = [];
  const others: number[] = [];
  for (const group of discovery.groups) {
    const nodeIds = group.nodeIds.filter(helpsSlot);
    if (group.kind === "skill") {
      (group.slotId === slotId ? own : others).push(...nodeIds);
    } else if (nodeIds.length > 0) {
      groups.push({ ...group, nodeIds });
    }
  }
  if (own.length + others.length > 0) {
    groups.push({ kind: "skill", slotId, nodeIds: [...own, ...others] });
  }
  return {
    ...discovery,
    groups,
    wouldFitNodeIds: discovery.wouldFitNodeIds.filter(
      (nodeId) =>
        helpsSlot(nodeId) ||
        discovery.survival.get(nodeId)?.status === "wouldFit",
    ),
  };
}
