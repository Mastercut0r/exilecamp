import { describe, expect, it } from "vitest";
import type { PassiveNode } from "./data-types.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";

describe("resolvePassiveNodeForClass", () => {
  const baseNode: PassiveNode = {
    id: 5777,
    name: "Deadly Swarm",
    localizedName: { en: "Deadly Swarm", de: "Tödlicher Schwarm" },
    kind: "notable",
    stats: ["Minions deal 15% increased Damage"],
    neighbors: [1, 2],
    x: 100,
    y: 200,
    iconFile: "deadlyswarm.png",
    classVariants: {
      Druid: {
        name: "Natural Essence",
        stats: ["15% increased Spell Damage"],
        iconFile: "naturalessence.png",
      },
      Warrior: {
        stats: ["15% increased Melee Damage"],
      },
    },
  };

  it("applies variant name, stats, and iconFile for matching class", () => {
    const resolved = resolvePassiveNodeForClass(baseNode, "Druid");
    expect(resolved.name).toBe("Natural Essence");
    expect(resolved.iconFile).toBe("naturalessence.png");
    expect(resolved.stats).toEqual(["15% increased Spell Damage"]);
  });

  it("keeps base iconFile when class variant does not override it", () => {
    const resolved = resolvePassiveNodeForClass(baseNode, "Warrior");
    expect(resolved.name).toBe("Deadly Swarm");
    expect(resolved.iconFile).toBe("deadlyswarm.png");
  });

  it("returns original node when class has no variant", () => {
    const resolved = resolvePassiveNodeForClass(baseNode, "Ranger");
    expect(resolved).toBe(baseNode);
  });
});
