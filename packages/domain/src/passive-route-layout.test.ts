import { describe, expect, it } from "vitest";
import rawTreeData from "../../../data/generated/tree.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import type { GeneratedTreeDataset } from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { layoutPassiveRoute, type RouteLayout } from "./passive-route-layout.js";
import {
  collectRouteNodeIds,
  findPassivesOnTheWay,
  planPassiveRoute,
  type PassiveRoute,
} from "./passive-route.js";

const tree = buildPassiveTreeIndex(
  rawTreeData as unknown as GeneratedTreeDataset,
);
const noFits = { fits: new Map(), survival: new Map() };

function planRoute(
  nodeIds: readonly number[],
  importedNodeIds: readonly number[] = [],
): PassiveRoute {
  return planPassiveRoute({
    tree,
    buildPlan: {
      ...REFERENCE_WOLF_BUILD,
      meta: { ...REFERENCE_WOLF_BUILD.meta, importedNodeIds },
      passivePlan: {
        marks: nodeIds.map((nodeId) => ({ nodeId, priority: "nice" })),
      },
    },
    ...noFits,
  });
}

/** Reachable main-tree notables, spread over the tree but always the same. */
const NOTABLES = tree.dataset.nodes
  .filter(
    (node) =>
      node.kind === "notable" &&
      !node.ascendancyName &&
      !node.anointOnly &&
      !node.unlock,
  )
  .map((node) => node.id)
  .sort((a, b) => a - b);
const pick = (count: number, offset: number) =>
  Array.from(
    { length: count },
    (_, i) => NOTABLES[(offset + i * 37) % NOTABLES.length]!,
  );

function makeRoute(
  parents: Readonly<Record<number, number>>,
  targets: readonly number[],
  rootNodeIds: readonly number[] = [1],
): PassiveRoute {
  const nodeIds = Object.keys(parents).map(Number);
  return {
    totalPoints: nodeIds.length,
    rootNodeIds,
    nodeIds,
    parentById: new Map(nodeIds.map((id) => [id, parents[id]!])),
    steps: targets.map((nodeId, i) => ({
      nodeId,
      priority: "must",
      order: i + 1,
      addedPoints: 1,
      cumulativePoints: i + 1,
    })),
    alreadyOwned: [],
    unreachable: [],
    exact: true,
  };
}

interface Segment {
  readonly linkFrom: number;
  readonly linkTo: number;
  readonly x1: number;
  readonly x2: number;
  readonly y1: number;
  readonly y2: number;
}

function toSegments(layout: RouteLayout): Segment[] {
  const stopById = new Map(layout.stops.map((stop) => [stop.nodeId, stop]));
  return layout.links.flatMap(({ fromNodeId, toNodeId }) => {
    const from = stopById.get(fromNodeId)!;
    const to = stopById.get(toNodeId)!;
    const base = { linkFrom: fromNodeId, linkTo: toNodeId };
    return [
      {
        ...base,
        x1: from.column,
        x2: from.column,
        y1: Math.min(from.row, to.row),
        y2: Math.max(from.row, to.row),
      },
      { ...base, x1: from.column, x2: to.column, y1: to.row, y2: to.row },
    ];
  });
}

function expectReadable(layout: RouteLayout, route: PassiveRoute): void {
  const positions = layout.stops.map((stop) => `${stop.column}:${stop.row}`);
  expect(new Set(positions).size).toBe(positions.length);
  expect(layout.stops).toHaveLength(route.nodeIds.length + 1);
  expect(layout.links).toHaveLength(route.nodeIds.length);

  // Collected, because one `expect` per pair of lines takes seconds.
  const crossings: string[] = [];
  const segments = toSegments(layout);
  for (const a of segments) {
    for (const b of segments) {
      // Lines that share a stop may touch.
      if (
        a.linkFrom === b.linkFrom ||
        a.linkFrom === b.linkTo ||
        a.linkTo === b.linkFrom
      ) {
        continue;
      }
      const touches =
        a.x1 <= b.x2 && b.x1 <= a.x2 && a.y1 <= b.y2 && b.y1 <= a.y2;
      if (touches) crossings.push(`${a.linkTo} crosses ${b.linkTo}`);
    }
  }
  expect(crossings).toEqual([]);

  // Nothing is drawn to the right of a target in its row, so labels stay free.
  const targets = layout.stops.filter((stop) => stop.kind === "target");
  expect(targets).toHaveLength(route.steps.length);
  expect(new Set(targets.map((stop) => stop.row)).size).toBe(targets.length);
  for (const target of targets) {
    const blocking = segments.filter(
      (s) =>
        s.x2 > target.column && s.y1 <= target.row && s.y2 >= target.row,
    );
    expect(blocking).toEqual([]);
  }
}

describe("layoutPassiveRoute", () => {
  it.each([
    [1, 0],
    [8, 0],
    [8, 11],
    [20, 0],
    [20, 5],
  ])("stays readable with %i targets (offset %i)", (count, offset) => {
    const route = planRoute(pick(count, offset));
    expect(route.steps).toHaveLength(count);
    const layout = layoutPassiveRoute(route, []);
    expectReadable(layout, route);
    expect(layoutPassiveRoute(route, [])).toEqual(layout);
    expect(layout.rows).toBe(count);
    expect(layout.columns).toBe(
      Math.max(...layout.stops.map((stop) => stop.column)) + 1,
    );
  });

  it("does not depend on the order of the route nodes", () => {
    const parents = { 2: 1, 3: 2, 4: 2, 5: 2, 6: 3 };
    const route = makeRoute(parents, [4, 5, 6]);
    expect(
      layoutPassiveRoute(
        { ...route, nodeIds: [...route.nodeIds].reverse() },
        [],
      ),
    ).toEqual(layoutPassiveRoute(route, []));
  });

  it("gives targets in the middle of a path their own row", () => {
    const route = makeRoute({ 2: 1, 3: 2, 4: 3, 5: 4 }, [3, 5]);
    const layout = layoutPassiveRoute(route, [4]);
    expectReadable(layout, route);
    expect(layout.stops).toEqual([
      { nodeId: 1, column: 0, row: 0, kind: "root" },
      { nodeId: 2, column: 1, row: 0, kind: "point" },
      { nodeId: 3, column: 2, row: 0, kind: "target" },
      { nodeId: 4, column: 3, row: 1, kind: "onTheWay" },
      { nodeId: 5, column: 4, row: 1, kind: "target" },
    ]);
  });

  it("starts several connection points at the same root", () => {
    const route = makeRoute({ 10: 1, 20: 2 }, [10, 20], [1, 2]);
    const layout = layoutPassiveRoute(route, []);
    expectReadable(layout, route);
    expect(layout.stops.filter((stop) => stop.kind === "root")).toHaveLength(1);
    expect(layout.links.map((link) => link.fromNodeId)).toEqual([1, 1]);
  });

  it("returns an empty layout without targets", () => {
    expect(layoutPassiveRoute(planRoute([]), [])).toEqual({
      columns: 0,
      rows: 0,
      stops: [],
      links: [],
    });
  });
});

describe("route helpers", () => {
  it("collects all nodes needed for some of the targets", () => {
    const route = makeRoute({ 2: 1, 3: 2, 4: 2, 5: 4 }, [3, 5]);
    expect([...collectRouteNodeIds(route, [3])].sort()).toEqual([2, 3]);
    expect(collectRouteNodeIds(route, [3, 5]).size).toBe(4);
  });

  it("finds nothing on the way without fitting passives", () => {
    const route = planRoute(pick(8, 0));
    expect(
      findPassivesOnTheWay({
        tree,
        buildPlan: REFERENCE_WOLF_BUILD,
        ...noFits,
        route,
      }),
    ).toEqual([]);
  });
});
