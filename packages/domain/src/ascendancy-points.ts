import type { AscendancyPick, BuildPlan } from "./build-plan-types.js";
import type { PassiveChoiceRequirement, PassiveNode } from "./data-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";

/** Points after each of the four trials. They are separate from the points of the main tree. */
export const ASCENDANCY_POINT_STAGES = [2, 4, 6, 8] as const;
export const MAX_ASCENDANCY_POINTS = 8 as const;

/** "Manifold Master" adds a third weapon set and allows one free Weapon Mastery for each set. */
const MAX_NODES_PER_WEAPON_SETS = 3;

export type AscendancyPickStatus =
  /** Allocated with its path. */
  | "planned"
  /** Reachable, but not with the points the earlier picks leave over. Takes no points. */
  | "overLimit"
  /** Not in the tree data, e.g. after a patch. */
  | "unknownNode"
  /** Belongs to another ascendancy, or none is chosen. */
  | "otherAscendancy"
  /** Main tree, start of an ascendancy or placeholder. */
  | "notSelectable"
  /** Needs another option than the chosen one. */
  | "choiceConflict"
  /** Every weapon set already has a Weapon Mastery. */
  | "weaponSetLimit"
  | "unreachable";

export interface AscendancyPlanNode {
  readonly nodeId: number;
  readonly cost: 0 | 1;
}

export interface AscendancyPlanStep {
  /** The picked node. */
  readonly nodeId: number;
  readonly status: AscendancyPickStatus;
  /**
   * What this pick adds to the earlier ones, in the order of allocation: its path, itself and the
   * chosen option if that is a node of its own. For "overLimit" what it would add.
   */
  readonly nodes: readonly AscendancyPlanNode[];
  /** Points of `nodes`. */
  readonly cost: number;
}

export interface AscendancyPointPlan {
  /** One step per pick, in the same order. */
  readonly steps: readonly AscendancyPlanStep[];
  /** Points of all planned picks with their paths. */
  readonly cost: number;
  /** All allocated nodes in the order of allocation. */
  readonly nodes: readonly AscendancyPlanNode[];
  /**
   * Node ID -> chosen option (`PassiveChoice.id`) of the allocated nodes. Contains options that
   * follow from a pick, e.g. Brinerot from "Deadly Current".
   */
  readonly choiceIds: ReadonlyMap<number, number>;
  /** Allocated nodes whose option is still open, also if the saved option is unknown. */
  readonly openChoiceNodeIds: readonly number[];
}

export interface PlanAscendancyPointsInput {
  readonly tree: AscendancyNodeSource;
  readonly ascendancyName: string | undefined;
  /** In the order of allocation, each node at most once. */
  readonly picks: readonly AscendancyPick[];
  /** `Infinity` gives the cost of any selection. */
  readonly pointLimit?: number;
}

/** What the points need of a tree, so that the nodes of a single ascendancy are enough. */
export interface AscendancyNodeSource {
  readonly dataset: { readonly nodes: readonly AscendancyPointNode[] };
  readonly getNodeById: (nodeId: number) => AscendancyPointNode | undefined;
}

export type AscendancyPointNode = Pick<
  PassiveNode,
  | "id"
  | "kind"
  | "neighbors"
  | "ascendancyName"
  | "decorative"
  | "unlock"
  | "classVariants"
  | "choices"
  | "choiceRequirement"
  | "freeAllocate"
  | "onePerWeaponSet"
>;

interface AscendancyTree {
  readonly startNodeId: number;
  readonly nodesById: ReadonlyMap<number, AscendancyPointNode>;
  /** Option with a node of its own -> node with the choice. */
  readonly choiceNodeIdByOption: ReadonlyMap<number, number>;
  /** Filled by `listWays`. */
  readonly waysByNodeId: Map<number, readonly (readonly number[])[]>;
}

const TREES_BY_INDEX = new WeakMap<
  AscendancyNodeSource,
  Map<string, AscendancyTree | undefined>
>();

/**
 * Name of the ascendancy whose nodes are used. "Abyssal Lich" has no nodes of its own and changes
 * some of those of Lich.
 */
export function resolveAscendancyTreeName(
  dataset: AscendancyNodeSource["dataset"],
  ascendancyName: string,
): string | undefined {
  const wanted = ascendancyName.trim().toLowerCase();
  const nodes = dataset.nodes.filter(({ ascendancyName: name }) => name);
  return (
    nodes.find((node) => node.ascendancyName!.toLowerCase() === wanted) ??
    nodes.find((node) =>
      Object.keys(node.classVariants ?? {}).some(
        (name) => name.toLowerCase() === wanted,
      ),
    )
  )?.ascendancyName;
}

function getAscendancyTree(
  tree: AscendancyNodeSource,
  ascendancyName: string | undefined,
): AscendancyTree | undefined {
  if (!ascendancyName) return undefined;
  let trees = TREES_BY_INDEX.get(tree);
  if (!trees) {
    trees = new Map();
    TREES_BY_INDEX.set(tree, trees);
  }
  if (!trees.has(ascendancyName)) {
    trees.set(ascendancyName, buildAscendancyTree(tree, ascendancyName));
  }
  return trees.get(ascendancyName);
}

function buildAscendancyTree(
  { dataset }: AscendancyNodeSource,
  ascendancyName: string,
): AscendancyTree | undefined {
  const treeName = resolveAscendancyTreeName(dataset, ascendancyName);
  const nodes = dataset.nodes.filter(
    (node) => treeName !== undefined && node.ascendancyName === treeName,
  );
  const start = nodes.find(({ kind }) => kind === "ascendancyStart");
  if (!start) return undefined;
  return {
    startNodeId: start.id,
    nodesById: new Map(nodes.map((node) => [node.id, node])),
    choiceNodeIdByOption: new Map(
      nodes.flatMap(({ id, choices = [] }) =>
        choices
          .filter(({ ownNode }) => ownNode)
          .map((choice) => [choice.id, id] as const),
      ),
    ),
    waysByNodeId: new Map(),
  };
}

function isSelectable(node: AscendancyPointNode): boolean {
  const isPlaceholder =
    node.choiceRequirement && node.choiceRequirement.choiceId === undefined;
  return node.kind === "ascendancy" && !node.decorative && !isPlaceholder;
}

function getRequiredChoice(
  ascendancy: AscendancyTree,
  nodeId: number,
): PassiveChoiceRequirement | undefined {
  const choiceNodeId = ascendancy.choiceNodeIdByOption.get(nodeId);
  return choiceNodeId === undefined
    ? ascendancy.nodesById.get(nodeId)?.choiceRequirement
    : { nodeId: choiceNodeId, choiceId: nodeId };
}

/**
 * All ways from the start to a node without detours, as nodes in the order of allocation. A node
 * with `unlock` also needs the ways to those nodes. The trees have at most two loops, so there are
 * only a few ways.
 */
function listWays(
  ascendancy: AscendancyTree,
  targetId: number,
): readonly (readonly number[])[] {
  const cached = ascendancy.waysByNodeId.get(targetId);
  if (cached) return cached;

  const { nodesById, startNodeId } = ascendancy;
  const paths: number[][] = [];
  const visit = (nodeId: number, path: readonly number[]) => {
    for (const neighborId of nodesById.get(nodeId)!.neighbors) {
      const neighbor = nodesById.get(neighborId);
      if (!neighbor || !isSelectable(neighbor)) continue;
      if (path.includes(neighborId)) continue;
      const next = [...path, neighborId];
      if (neighborId === targetId) paths.push(next);
      else visit(neighborId, next);
    }
  };
  visit(startNodeId, []);

  const ways = paths.flatMap((path) =>
    path.reduce<readonly (readonly number[])[]>(
      (current, nodeId) => {
        const requiredIds = nodesById.get(nodeId)!.unlock?.nodeIds ?? [];
        const unlocked = requiredIds.reduce(
          (before, requiredId) =>
            before.flatMap((way) =>
              listWays(ascendancy, requiredId).map((other) => [...way, ...other]),
            ),
          current,
        );
        return unlocked.map((way) => [...way, nodeId]);
      },
      [[]],
    ),
  );
  const uniqueWays = ways.map((way) => [...new Set(way)]);
  ascendancy.waysByNodeId.set(targetId, uniqueWays);
  return uniqueWays;
}

/** One of several equally cheap allocations of the picks so far. */
interface Allocation {
  readonly nodeIds: ReadonlySet<number>;
  /** What each pick added, or would add if it is over the limit. */
  readonly added: readonly (readonly AscendancyPlanNode[])[];
}

function sumCost(nodes: readonly AscendancyPlanNode[]): number {
  return nodes.reduce((sum, { cost }) => sum + cost, 0);
}

/**
 * Costs of the picked ascendancy nodes with their paths. Every pick is as cheap as possible after
 * the earlier ones. Of equally cheap paths the one that later picks can share wins. The costs follow
 * PoB2: one point per node, free nodes and options that are nodes of their own cost nothing.
 */
export function planAscendancyPoints({
  tree,
  ascendancyName,
  picks,
  pointLimit = MAX_ASCENDANCY_POINTS,
}: PlanAscendancyPointsInput): AscendancyPointPlan {
  const ascendancy = getAscendancyTree(tree, ascendancyName);
  const choiceIds = new Map<number, number>();
  for (const { nodeId, choiceId } of picks) {
    const choices = ascendancy?.nodesById.get(nodeId)?.choices;
    if (choices?.some(({ id }) => id === choiceId)) {
      choiceIds.set(nodeId, choiceId!);
    }
  }

  let allocations: readonly Allocation[] = [{ nodeIds: new Set(), added: [] }];
  let cost = 0;

  const allocate = (pickedId: number): AscendancyPickStatus => {
    const node = tree.getNodeById(pickedId);
    if (!node) return "unknownNode";
    if (!isSelectable(node)) return "notSelectable";
    if (!ascendancy?.nodesById.has(pickedId)) return "otherAscendancy";

    const required = getRequiredChoice(ascendancy, pickedId);
    const chosenId = required && choiceIds.get(required.nodeId);
    if (chosenId !== undefined && chosenId !== required!.choiceId) {
      return "choiceConflict";
    }
    const isChosen = (nodeId: number) => {
      const choice = getRequiredChoice(ascendancy, nodeId);
      return (
        nodeId === pickedId ||
        !choice ||
        choiceIds.get(choice.nodeId) === choice.choiceId
      );
    };

    const ownChoiceId = choiceIds.get(pickedId);
    const targetId =
      ownChoiceId !== undefined && ascendancy.choiceNodeIdByOption.has(ownChoiceId)
        ? ownChoiceId
        : pickedId;
    const ways = listWays(ascendancy, targetId).filter((way) => way.every(isChosen));
    if (ways.length === 0) return "unreachable";

    const getNode = (id: number) => ascendancy.nodesById.get(id)!;
    // Nothing lies behind these nodes, so all allocations have the same ones.
    const { nodeIds: ownedIds } = allocations[0]!;
    if (
      node.onePerWeaponSet &&
      !ownedIds.has(pickedId) &&
      [...ownedIds].filter((id) => getNode(id).onePerWeaponSet).length >=
        MAX_NODES_PER_WEAPON_SETS
    ) {
      return "weaponSetLimit";
    }

    const candidates = allocations.flatMap((allocation) =>
      ways.map((way) => {
        const nodes = way
          .filter((id) => !allocation.nodeIds.has(id))
          .map((id): AscendancyPlanNode => {
            const isFree =
              getNode(id).freeAllocate || ascendancy.choiceNodeIdByOption.has(id);
            return { nodeId: id, cost: isFree ? 0 : 1 };
          });
        return { allocation, nodes, cost: sumCost(nodes) };
      }),
    );
    const lowest = Math.min(...candidates.map((candidate) => candidate.cost));

    if (cost + lowest > pointLimit) {
      allocations = allocations.map((allocation) => {
        const { nodes } = candidates
          .filter((candidate) => candidate.allocation === allocation)
          .reduce((best, next) => (next.cost < best.cost ? next : best));
        return { ...allocation, added: [...allocation.added, nodes] };
      });
      return "overLimit";
    }

    const byNodes = new Map<string, Allocation>();
    for (const candidate of candidates) {
      if (candidate.cost !== lowest) continue;
      const nodeIds = new Set([
        ...candidate.allocation.nodeIds,
        ...candidate.nodes.map(({ nodeId }) => nodeId),
      ]);
      const key = [...nodeIds].sort((a, b) => a - b).join();
      if (byNodes.has(key)) continue;
      byNodes.set(key, {
        nodeIds,
        added: [...candidate.allocation.added, candidate.nodes],
      });
    }
    allocations = [...byNodes.values()];
    cost += lowest;
    if (required?.choiceId !== undefined) {
      choiceIds.set(required.nodeId, required.choiceId);
    }
    return "planned";
  };

  const statuses = picks.map(({ nodeId }) => {
    const status = allocate(nodeId);
    if (status !== "planned" && status !== "overLimit") {
      allocations = allocations.map((allocation) => ({
        ...allocation,
        added: [...allocation.added, []],
      }));
    }
    return status;
  });

  const { nodeIds, added } = allocations[0]!;
  const steps = picks.map(({ nodeId }, index): AscendancyPlanStep => {
    const nodes = added[index]!;
    return { nodeId, status: statuses[index]!, nodes, cost: sumCost(nodes) };
  });
  return {
    steps,
    cost,
    nodes: steps.flatMap(({ status, nodes }) => (status === "planned" ? nodes : [])),
    choiceIds: new Map([...choiceIds].filter(([nodeId]) => nodeIds.has(nodeId))),
    openChoiceNodeIds: [...nodeIds].filter(
      (id) => ascendancy?.nodesById.get(id)?.choices && !choiceIds.has(id),
    ),
  };
}

export interface AscendancyStage {
  readonly points: number;
  /** Allocated nodes, also those on the way to a pick that needs more points. */
  readonly nodeIds: readonly number[];
  readonly spentPoints: number;
  /** Picks that are allocated by then. */
  readonly reachedPickIds: readonly number[];
  /** All other picks. `AscendancyPlanStep.status` tells whether they come later or never. */
  readonly missingPickIds: readonly number[];
}

/** What is allocated after `points` points if the picks are taken in order. */
export function getAscendancyStage(
  plan: AscendancyPointPlan,
  points: number,
): AscendancyStage {
  const taken = new Set<number>();
  let spentPoints = 0;
  for (const { nodeId, cost } of plan.nodes) {
    if (spentPoints + cost > points) break;
    spentPoints += cost;
    taken.add(nodeId);
  }
  const pickIds = plan.steps.map(({ nodeId }) => nodeId);
  return {
    points,
    nodeIds: [...taken],
    spentPoints,
    reachedPickIds: pickIds.filter((id) => taken.has(id)),
    missingPickIds: pickIds.filter((id) => !taken.has(id)),
  };
}

export interface AscendancyChangeImpact {
  /** Picks of the current ascendancy that the next one does not have. */
  readonly lostPickIds: readonly number[];
  /** Picks that stay but have another name or effect, e.g. from Lich to "Abyssal Lich". */
  readonly changedPickIds: readonly number[];
}

/**
 * What a change of class or ascendancy does to the picks, to be asked before
 * `updateBuildPlanMeta`. That function keeps all picks: those of another ascendancy cost nothing
 * and count again after changing back. An ascendancy that the class does not have counts as none.
 */
export function previewAscendancyChange(
  tree: PassiveTreeIndex,
  plan: BuildPlan,
  next: { readonly className?: string; readonly ascendancyName?: string | null },
): AscendancyChangeImpact {
  const currentName = plan.meta.ascendancyName;
  const wantedName =
    next.ascendancyName === undefined ? currentName : next.ascendancyName?.trim();
  const className = (next.className ?? plan.meta.className).trim().toLowerCase();
  const nextName = tree.dataset.classes
    .find(({ name }) => name.toLowerCase() === className)
    ?.ascendancies.find((name) => name.toLowerCase() === wantedName?.toLowerCase());

  const currentNodes = getAscendancyTree(tree, currentName)?.nodesById;
  const nextNodes = getAscendancyTree(tree, nextName)?.nodesById;
  const getText = (nodeId: number, ascendancyName: string | undefined) => {
    const { name, stats } = resolvePassiveNodeForClass(tree.getNodeById(nodeId)!, ascendancyName);
    return [name, ...stats].join("\n");
  };

  const lostPickIds: number[] = [];
  const changedPickIds: number[] = [];
  for (const { nodeId } of plan.ascendancyPlan?.picks ?? []) {
    if (!currentNodes?.has(nodeId)) continue;
    if (!nextNodes?.has(nodeId)) lostPickIds.push(nodeId);
    else if (getText(nodeId, currentName) !== getText(nodeId, nextName)) {
      changedPickIds.push(nodeId);
    }
  }
  return { lostPickIds, changedPickIds };
}
