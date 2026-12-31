import { describe, expect, it } from "vitest";
import { createEmptyBuildPlan } from "./build-plan.js";
import type { PassiveNode, GeneratedTreeDataset } from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { suggestFocusTagsFromPassives } from "./passive-focus-tags.js";

/** One node per entry. */
function suggest(statsByNode: readonly (readonly string[])[]) {
  const nodes = statsByNode.map(
    (stats, index) =>
      ({
        id: index + 1,
        name: `Node ${index + 1}`,
        kind: "small",
        stats,
        neighbors: [],
        position: { x: 0, y: 0 },
      }) as unknown as PassiveNode,
  );
  const tree = buildPassiveTreeIndex({
    meta: {},
    classes: [],
    nodes,
  } as unknown as GeneratedTreeDataset);
  const plan = createEmptyBuildPlan({ id: "b", name: "n", className: "Witch" });
  return suggestFocusTagsFromPassives(tree, {
    ...plan,
    meta: { ...plan.meta, importedNodeIds: nodes.map(({ id }) => id) },
  });
}

const repeat = (count: number, ...stats: string[]) =>
  Array.from({ length: count }, () => stats);

describe("suggestFocusTagsFromPassives", () => {
  it("needs three nodes for a tag", () => {
    expect(suggest(repeat(2, "10% increased Cold Damage"))).toEqual([]);
    expect(suggest(repeat(3, "10% increased Cold Damage"))).toContainEqual({
      tagId: "Cold",
      nodeCount: 3,
      isMain: true,
    });
  });

  it("counts a node once per tag", () => {
    const tags = suggest(
      repeat(3, "10% increased Cold Damage", "Damage Penetrates 5% Cold Resistance"),
    );
    expect(tags.find(({ tagId }) => tagId === "Cold")?.nodeCount).toBe(3);
  });

  it("offers weak topics without making them main ones", () => {
    const tags = suggest([
      ...repeat(10, "10% increased Cold Damage"),
      ...repeat(3, "10% increased Fire Damage"),
    ]);
    expect(tags.find(({ tagId }) => tagId === "Cold")?.isMain).toBe(true);
    expect(tags.find(({ tagId }) => tagId === "Fire")).toMatchObject({
      nodeCount: 3,
      isMain: false,
    });
  });

  it("does not read the damage of minions as damage of the player", () => {
    const tagIds = suggest(repeat(4, "Minions deal 10% increased Fire Damage")).map(
      ({ tagId }) => tagId,
    );
    expect(tagIds).toContain("Minion");
    expect(tagIds).not.toContain("Fire");
  });

  it("ignores drawbacks", () => {
    expect(suggest(repeat(4, "10% reduced Cold Damage"))).toEqual([]);
  });

  it("ignores nodes the tree does not have", () => {
    const tree = buildPassiveTreeIndex({
      meta: {},
      classes: [],
      nodes: [],
    } as unknown as GeneratedTreeDataset);
    const plan = createEmptyBuildPlan({ id: "b", name: "n", className: "Witch" });
    expect(
      suggestFocusTagsFromPassives(tree, {
        ...plan,
        meta: { ...plan.meta, importedNodeIds: [1, 2, 3] },
      }),
    ).toEqual([]);
  });
});
