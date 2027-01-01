import { describe, expect, it } from "vitest";
import {
  MAX_EXACT_TARGETS,
  createSteinerGraph,
  finishSteps,
  solveSteinerTree as solveInSteps,
  type SteinerGraph,
} from "./passive-steiner.js";

/** Square grid with the root in a corner. */
function makeGrid(size: number) {
  const adjacency: number[][] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const neighbors: number[] = [];
      if (y > 0) neighbors.push((y - 1) * size + x);
      if (x > 0) neighbors.push(y * size + x - 1);
      if (x < size - 1) neighbors.push(y * size + x + 1);
      if (y < size - 1) neighbors.push((y + 1) * size + x);
      adjacency.push(neighbors);
    }
  }
  return createSteinerGraph(adjacency, 0);
}

const solveSteinerTree = (graph: SteinerGraph, targets: readonly number[]) =>
  finishSteps(solveInSteps(graph, targets));

describe("solveSteinerTree", () => {
  it("stays close to the optimum just beyond the exact range", () => {
    const size = 14;
    const graph = makeGrid(size);
    let seed = 219;
    const random = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    let optimum = 0;
    let approximated = 0;
    for (let round = 0; round < 12; round += 1) {
      const targets = new Set<number>();
      while (targets.size < MAX_EXACT_TARGETS) {
        targets.add(1 + random(size * size - 1));
      }
      const sorted = [...targets].sort((a, b) => a - b);
      const exact = solveSteinerTree(graph, sorted);
      expect(exact.exact).toBe(true);
      // A node on the exact route adds no cost, so the optimum with ten targets is known.
      const onRoute = exact.nodes.find((node) => !targets.has(node))!;
      const approximation = solveSteinerTree(
        graph,
        [...sorted, onRoute].sort((a, b) => a - b),
      );
      expect(approximation.exact).toBe(false);
      expect(approximation.nodes.length).toBeGreaterThanOrEqual(
        exact.nodes.length,
      );
      optimum += exact.nodes.length;
      approximated += approximation.nodes.length;
    }
    expect(approximated / optimum).toBeLessThan(1.03);
  });

  it("terminates when a target cannot be reached", () => {
    const isolated = 13;
    const adjacency = Array.from({ length: isolated + 1 }, (_, node) =>
      node === isolated
        ? []
        : [node - 1, node + 1].filter((next) => next >= 0 && next < isolated),
    );
    const graph = createSteinerGraph(adjacency, 0);
    const reachable = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(solveSteinerTree(graph, [...reachable, isolated]).nodes).toEqual(
      reachable,
    );
  });
});
