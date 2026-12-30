import type { PassiveRoute } from "./passive-route.js";

export interface RouteLayoutStop {
  readonly nodeId: number;
  /** Points needed from the start to this stop. The root is in column 0. */
  readonly column: number;
  readonly row: number;
  readonly kind: "root" | "point" | "target" | "onTheWay";
}

export interface RouteLayout {
  readonly columns: number;
  readonly rows: number;
  readonly stops: readonly RouteLayoutStop[];
  /** Drawn vertically in the column of `from`, then horizontally in the row of `to`. */
  readonly links: readonly {
    readonly fromNodeId: number;
    readonly toNodeId: number;
  }[];
}

/** A laid out subtree. Rows are relative to the row of its first node. */
interface Block {
  above: number;
  below: number;
  /** Deepest column inside the block. */
  depth: number;
  stops: { nodeId: number; column: number; row: number }[];
}

/**
 * Arranges the route like a transit map. All roots collapse into one stop, represented by the
 * first root ID.
 *
 * Every branch gets its own contiguous block of rows, and all of its stops are to the right of the
 * column it leaves from. Lines therefore never cross. Each target ends its row, which keeps the
 * space to its right free for a label.
 */
export function layoutPassiveRoute(
  route: PassiveRoute,
  onTheWayNodeIds: readonly number[],
): RouteLayout {
  const rootId = route.rootNodeIds[0];
  if (rootId === undefined || route.nodeIds.length === 0) {
    return { columns: 0, rows: 0, stops: [], links: [] };
  }

  const targets = new Set(route.steps.map((step) => step.nodeId));
  const onTheWay = new Set(onTheWayNodeIds);
  const newNodes = new Set(route.nodeIds);
  const childrenById = new Map<number, number[]>();
  const links = [...newNodes]
    .sort((a, b) => a - b)
    .map((nodeId) => {
      const parent = route.parentById.get(nodeId)!;
      const fromNodeId = newNodes.has(parent) ? parent : rootId;
      const siblings = childrenById.get(fromNodeId);
      if (siblings) siblings.push(nodeId);
      else childrenById.set(fromNodeId, [nodeId]);
      return { fromNodeId, toNodeId: nodeId };
    });

  const buildBlock = (nodeId: number, column: number): Block => {
    const branches = (childrenById.get(nodeId) ?? []).map((child) =>
      buildBlock(child, column + 1),
    );
    const block: Block = { above: 0, below: 0, depth: column, stops: [] };

    if (!targets.has(nodeId) && branches.length > 0) {
      // The longest branch continues straight on. On a tie, the lowest ID wins.
      const longest = Math.max(...branches.map((branch) => branch.depth));
      const [main] = branches.splice(
        branches.findIndex((branch) => branch.depth === longest),
        1,
      );
      Object.assign(block, main);
    }
    // Earlier branch points are handled later, so their branches end up further outside.
    for (const branch of branches) {
      const height = branch.above + 1 + branch.below;
      const goesBelow = block.below <= block.above;
      const offset = goesBelow
        ? block.below + 1 + branch.above
        : -(block.above + 1 + branch.below);
      if (goesBelow) block.below += height;
      else block.above += height;
      block.depth = Math.max(block.depth, branch.depth);
      for (const stop of branch.stops) {
        block.stops.push({ ...stop, row: stop.row + offset });
      }
    }
    block.stops.push({ nodeId, column, row: 0 });
    return block;
  };

  const { above, below, depth, stops } = buildBlock(rootId, 0);
  return {
    columns: depth + 1,
    rows: above + 1 + below,
    stops: stops
      .map(
        ({ nodeId, column, row }): RouteLayoutStop => ({
          nodeId,
          column,
          row: row + above,
          kind:
            column === 0
              ? "root"
              : targets.has(nodeId)
                ? "target"
                : onTheWay.has(nodeId)
                  ? "onTheWay"
                  : "point",
        }),
      )
      .sort((a, b) => a.row - b.row || a.column - b.column),
    links,
  };
}
