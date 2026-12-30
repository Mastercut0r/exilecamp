import {
  SURVIVAL_DEFENSE_GOALS,
  assessPassives,
  assessSurvival,
  buildPassiveConditionContext,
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

/** Moves the best node of every otherwise missing goal into the initially visible cards. */
export function keepGoalsVisible(
  nodeIds: readonly number[],
  goals: readonly string[],
  survival: ReadonlyMap<number, SurvivalFit>,
): readonly number[] {
  const servesGoal = (nodeId: number, goal: string) =>
    survival.get(nodeId)?.matchedGoals.includes(goal) ?? false;
  const visible = nodeIds.slice(0, INITIAL_CARD_COUNT);
  const rest = nodeIds.slice(INITIAL_CARD_COUNT);
  for (const goal of goals) {
    if (visible.some((nodeId) => servesGoal(nodeId, goal))) continue;
    const incoming = rest.findIndex((nodeId) => servesGoal(nodeId, goal));
    if (incoming === -1) continue;
    // Replace the lowest ranked card that is not the only one for another goal.
    const isReplaceable = (nodeId: number) =>
      goals.every(
        (other) =>
          !servesGoal(nodeId, other) ||
          visible.some((id) => id !== nodeId && servesGoal(id, other)),
      );
    const outgoing = visible.lastIndexOf(
      [...visible].reverse().find(isReplaceable) ?? -1,
    );
    if (outgoing === -1) continue;
    const [added] = rest.splice(incoming, 1);
    const [removed] = visible.splice(outgoing, 1);
    visible.push(added!);
    rest.unshift(removed!);
  }
  return [...visible, ...rest];
}

export interface SurvivalGap {
  /** The first open defensive goal. Missing when only the overall share is low. */
  readonly goal?: string;
  /** Best ranked passives that would help, without marked and owned ones. */
  readonly candidateNodeIds: readonly number[];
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
  const candidateNodeIds = discovery.survivalNodeIds
    .filter((nodeId) => {
      const fit = discovery.survival.get(nodeId);
      return (
        fit !== undefined &&
        !taken.has(nodeId) &&
        !tree.getNodeById(nodeId)?.anointOnly &&
        fit.conflictsWithGoals.length === 0 &&
        (goal === undefined || fit.matchedGoals.includes(goal))
      );
    })
    .slice(0, MAX_GAP_CANDIDATES);
  return { ...(goal !== undefined ? { goal } : {}), candidateNodeIds };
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
  const context = buildPassiveConditionContext(buildPlan, catalog);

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

  const survivalNodeIds = keepGoalsVisible(
    survival.rankedNodeIds.filter((nodeId) => !inGroups.has(nodeId)),
    getSelectedDefenseGoals(buildPlan.focusTags),
    survival.fits,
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
 * are listed under the selected skill. Survival is never filtered.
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
    wouldFitNodeIds: discovery.wouldFitNodeIds.filter(helpsSlot),
  };
}
