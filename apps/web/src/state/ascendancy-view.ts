import {
  ASCENDANCY_POINT_STAGES,
  assessAscendancyNodes,
  buildPassiveConditionContext,
  findDrawbackStatIndexes,
  getAscendancyStage,
  planAscendancyPoints,
  resolvePassiveNodeForClass,
  type AscendancyNodeFit,
  type AscendancyPick,
  type AscendancyPickStatus,
  type AscendancyPointPlan,
  type AssessAscendancyInput,
  type PassiveNode,
  type PassiveTreeIndex,
} from "@poe2-planner/domain";

/** The node as the ascendancy sees it. A chosen option replaces name, icon, and effect. */
export function resolveAscendancyNode(
  tree: PassiveTreeIndex,
  ascendancyName: string,
  nodeId: number,
  choiceId?: number,
): PassiveNode | undefined {
  const rawNode = tree.getNodeById(nodeId);
  if (!rawNode) return undefined;
  const node = resolvePassiveNodeForClass(rawNode, ascendancyName);
  const choice = node.choices?.find(({ id }) => id === choiceId);
  if (!choice) return node;
  const { localizedName: _ofNode, ...rest } = node;
  return {
    ...rest,
    name: choice.name,
    ...(choice.localizedName ? { localizedName: choice.localizedName } : {}),
    stats: choice.stats,
    ...(choice.iconFile ? { iconFile: choice.iconFile } : {}),
  };
}

/** One notable, or one option of it, with what the comparison and the plan say about it. */
export interface AscendancyNodeView {
  readonly fit: AscendancyNodeFit;
  readonly node: PassiveNode;
  /** Only for an option: the notable that offers it. */
  readonly choiceNode?: PassiveNode;
  /** From the start, including the way. */
  readonly points: number;
  /** Other notables that have to be taken first. */
  readonly pathNotables: readonly PassiveNode[];
  /** Downsides of small nodes on the way. */
  readonly pathDrawbacks: readonly string[];
}

/** What an ascendancy offers. Cheap notables first, so the order never depends on the build. */
export function listAscendancyNodes(
  input: AssessAscendancyInput,
  ascendancyName: string,
): AscendancyNodeView[] {
  const { tree, buildPlan, catalog } = input;
  const context = buildPassiveConditionContext(buildPlan, catalog, tree);
  return assessAscendancyNodes(input, ascendancyName)
    .map((fit): AscendancyNodeView => {
      const { nodeId, choiceId } = fit;
      const plan = planAscendancyPoints({
        tree,
        ascendancyName,
        picks: [{ nodeId, ...(choiceId !== undefined ? { choiceId } : {}) }],
      });
      const path = plan.nodes
        .filter((step) => step.nodeId !== nodeId && step.nodeId !== choiceId)
        .map(
          (step) =>
            resolveAscendancyNode(
              tree,
              ascendancyName,
              step.nodeId,
              plan.choiceIds.get(step.nodeId),
            )!,
        );
      return {
        fit,
        node: resolveAscendancyNode(tree, ascendancyName, nodeId, choiceId)!,
        ...(choiceId !== undefined
          ? { choiceNode: resolveAscendancyNode(tree, ascendancyName, nodeId)! }
          : {}),
        points: plan.cost,
        pathNotables: path.filter(({ ascendancyNotable }) => ascendancyNotable),
        pathDrawbacks: path
          .filter(({ ascendancyNotable }) => !ascendancyNotable)
          .flatMap(({ stats }) =>
            findDrawbackStatIndexes(stats, context).map((index) => stats[index]!),
          ),
      };
    })
    .sort((a, b) => a.points - b.points);
}

export type AscendancyPickOption =
  | { readonly kind: "picked" }
  /** Taken anyway on the way to another pick. */
  | { readonly kind: "onPath" }
  /** `isSwitch`: replaces another option of the same notable. */
  | { readonly kind: "available"; readonly cost: number; readonly isSwitch: boolean }
  | { readonly kind: "tooExpensive"; readonly cost: number }
  /** Picks that would no longer work, or that rule this one out. */
  | { readonly kind: "blocked"; readonly byNodeIds: readonly number[] }
  | {
      readonly kind: "impossible";
      readonly status: Exclude<AscendancyPickStatus, "planned" | "overLimit">;
    };

/** What a click on a notable or option can do to the plan. */
export function getPickOption(
  {
    tree,
    ascendancyName,
    picks,
    plan,
  }: {
    readonly tree: PassiveTreeIndex;
    readonly ascendancyName: string;
    readonly picks: readonly AscendancyPick[];
    /** Of `picks`. */
    readonly plan: AscendancyPointPlan;
  },
  nodeId: number,
  choiceId?: number,
): AscendancyPickOption {
  const current = picks.find((pick) => pick.nodeId === nodeId);
  const isThisOption =
    choiceId === undefined ||
    current?.choiceId === choiceId ||
    plan.choiceIds.get(nodeId) === choiceId;
  if (isThisOption) {
    if (current) return { kind: "picked" };
    if (plan.nodes.some((step) => step.nodeId === nodeId)) return { kind: "onPath" };
  }

  const wanted: AscendancyPick = {
    nodeId,
    ...(choiceId !== undefined ? { choiceId } : {}),
  };
  const next = planAscendancyPoints({
    tree,
    ascendancyName,
    picks: current
      ? picks.map((pick) => (pick === current ? wanted : pick))
      : [...picks, wanted],
  });
  const step = next.steps.find((entry) => entry.nodeId === nodeId)!;
  if (step.status === "overLimit") return { kind: "tooExpensive", cost: step.cost };
  if (step.status !== "planned") {
    const choiceNodeId = tree.getNodeById(nodeId)?.choiceRequirement?.nodeId;
    return step.status === "choiceConflict" && choiceNodeId !== undefined
      ? { kind: "blocked", byNodeIds: [choiceNodeId] }
      : { kind: "impossible", status: step.status };
  }
  const byNodeIds = plan.steps
    .filter(
      (before, index) =>
        before.status === "planned" && next.steps[index]!.status !== "planned",
    )
    .map((before) => before.nodeId);
  return byNodeIds.length > 0
    ? { kind: "blocked", byNodeIds }
    : {
        kind: "available",
        cost: step.cost,
        isSwitch: current?.choiceId !== undefined,
      };
}

export interface AscendancyStageView {
  readonly points: number;
  /** Nodes that join with this stage, in the order of allocation. */
  readonly nodeIds: readonly number[];
}

/** The plan after 2, 4, 6, and 8 points. Every node stands in the first stage that has it. */
export function listAscendancyStages(
  tree: PassiveTreeIndex,
  plan: AscendancyPointPlan,
): AscendancyStageView[] {
  // An option with a node of its own already shows as its notable.
  const shown = new Set(
    plan.nodes.flatMap(({ nodeId }) =>
      (tree.getNodeById(nodeId)?.choices ?? [])
        .filter(({ ownNode }) => ownNode)
        .map(({ id }) => id),
    ),
  );
  return ASCENDANCY_POINT_STAGES.map((points) => {
    const nodeIds = getAscendancyStage(plan, points).nodeIds.filter((id) => !shown.has(id));
    for (const id of nodeIds) shown.add(id);
    return { points, nodeIds };
  });
}
