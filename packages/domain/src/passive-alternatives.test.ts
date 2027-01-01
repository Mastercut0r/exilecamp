import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  createPassiveAlternatives,
  pickPassiveAlternatives,
  type PassiveAlternative,
} from "./passive-alternatives.js";
import { assessPassives } from "./passive-fit.js";
import { filterBoosts } from "./passive-reach.js";
import { assessSurvival } from "./passive-survival.js";
import { PASSIVE_VERDICTS, createPassiveVerdicts } from "./passive-verdict.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};
const tree = buildPassiveTreeIndex(dataset);
const passives = dataset.nodes.filter(
  (node) =>
    !node.ascendancyName &&
    (node.kind === "notable" || node.kind === "keystone"),
);
const idOf = (name: string) => passives.find((node) => node.name === name)!.id;
const nameOf = (nodeId: number) => tree.getNodeById(nodeId)!.name;
const NO_MARKS: ReadonlySet<number> = new Set();

function setUp(buildPlan: BuildPlan) {
  const { fits } = assessPassives({ tree, buildPlan, catalog });
  const survival = assessSurvival({ tree, buildPlan, catalog }).fits;
  const input = { tree, buildPlan, catalog, fits, survival };
  const getVerdict = createPassiveVerdicts(input);
  const find = createPassiveAlternatives({ ...input, getVerdict });
  return {
    survival,
    getVerdict,
    find: (name: string, marked = NO_MARKS) => find(idOf(name), marked),
    findById: (nodeId: number) => find(nodeId, NO_MARKS),
  };
}
const wolf = setUp(REFERENCE_WOLF_BUILD);
const bow = setUp(REFERENCE_BOW_BUILD);

describe("createPassiveAlternatives", () => {
  it("finds the same type of defence", () => {
    // Regenerates Life only while Surrounded.
    const found = wolf.find("In the Thick of It");
    expect(found.map(({ nodeId }) => nameOf(nodeId))).toContain("Relentless");
    for (const { nodeId, purpose } of found) {
      expect(purpose).toEqual({ kind: "pillar", pillar: "recovery" });
      expect(wolf.getVerdict(nodeId)!.gains.pillars).toContain("recovery");
    }
  });

  it("finds the same damage type", () => {
    // Only after Chilling an enemy.
    for (const { nodeId, purpose } of bow.find("Echoing Frost")) {
      expect(purpose).toEqual({ kind: "topic", topic: "damage.Elemental" });
      expect(tree.getNodeById(nodeId)!.stats.join()).toContain("Elemental");
    }
    expect(bow.find("Echoing Frost")).not.toHaveLength(0);
  });

  it("finds the same skills when nothing more specific is shared", () => {
    const [first] = wolf.find("Tribal Fury");
    expect(first!.purpose).toEqual({
      kind: "skills",
      slotIds: ["slot-lunar-assault", "slot-shred"],
    });
    expect(wolf.getVerdict(first!.nodeId)!.gains.slotIds).toEqual(
      expect.arrayContaining(["slot-lunar-assault", "slot-shred"]),
    );
  });

  it("finds nothing without a shared purpose", () => {
    // The build does nothing with Chaos Damage, and nothing else is known about it.
    expect(wolf.getVerdict(idOf("Event Horizon"))!.verdict).toBe("noFit");
    expect(wolf.find("Event Horizon")).toEqual([]);
  });

  it.each([
    ["wolf", wolf],
    ["bow", bow],
  ])("only suggests what is really better for the %s build", (_, build) => {
    const rank = (nodeId: number) =>
      PASSIVE_VERDICTS.indexOf(build.getVerdict(nodeId)!.verdict);
    let count = 0;
    for (const { id } of passives) {
      const verdict = build.getVerdict(id);
      if (!verdict) continue;
      const found = build.findById(id);
      if (["fits", "useful", "unknown"].includes(verdict.verdict)) {
        expect(found).toEqual([]);
      }
      expect(found.length).toBeLessThanOrEqual(3);
      for (const { nodeId } of found) {
        count += 1;
        expect(rank(nodeId)).toBeLessThan(rank(id));
        expect(["fits", "partial", "useful"]).toContain(
          build.getVerdict(nodeId)!.verdict,
        );
        expect(build.survival.get(nodeId)!.conflictsWithGoals).toEqual([]);
        const node = tree.getNodeById(nodeId)!;
        expect(node.anointOnly ?? false).toBe(false);
        expect(node.neighbors).not.toHaveLength(0);
      }
    }
    expect(count).toBeGreaterThan(100);
  });

  it("leaves out marked and allocated passives", () => {
    const before = wolf.find("In the Thick of It");
    const taken = before[0]!.nodeId;
    const marked = wolf.find("In the Thick of It", new Set([taken]));
    expect(marked.map(({ nodeId }) => nodeId)).not.toContain(taken);
    expect(marked[0]!.nodeId).toBe(before[1]!.nodeId);

    const allocated = setUp({
      ...REFERENCE_WOLF_BUILD,
      meta: { ...REFERENCE_WOLF_BUILD.meta, importedNodeIds: [61525, taken] },
    });
    expect(
      allocated.find("In the Thick of It").map(({ nodeId }) => nodeId),
    ).not.toContain(taken);
  });

  it("always gives the same result", () => {
    const again = setUp(REFERENCE_WOLF_BUILD);
    // Asked in a different order.
    for (const { id } of [...passives].reverse()) {
      if (!again.getVerdict(id)) continue;
      expect(again.findById(id)).toEqual(wolf.findById(id));
    }
  });
});

describe("pickPassiveAlternatives", () => {
  const entry = (nodeId: number, tier: number): PassiveAlternative => ({
    nodeId,
    tier,
    purpose: { kind: "pillar", pillar: "armour" },
  });
  const pick = (
    candidates: readonly PassiveAlternative[],
    points: Readonly<Record<number, number>>,
  ) =>
    pickPassiveAlternatives(candidates, (id) => points[id]).map(
      ({ nodeId }) => nodeId,
    );

  it("lets fewer points decide only between equally good ones", () => {
    const candidates = [entry(1, 0), entry(2, 0), entry(3, 1)];
    expect(pick(candidates, { 1: 9, 2: 4, 3: 1 })).toEqual([2, 1]);
    expect(pick([entry(1, 0), entry(2, 1), entry(3, 1)], { 1: 9, 2: 4, 3: 1 })).toEqual([1, 3]);
  });

  it("keeps the order when the points are unknown", () => {
    expect(pick([entry(3, 0), entry(1, 0), entry(2, 0)], {})).toEqual([3, 1]);
  });
});

describe("filterBoosts", () => {
  it.each([
    ["20% increased Freeze Buildup", ["mechanic.Freeze"]],
    ["40% increased Damage against Frozen Enemies", []],
    ["Gain 15% of Damage as Extra Fire Damage if you've consumed a Frenzy Charge", ["damage.Fire"]],
    ["40% increased Endurance, Frenzy and Power Charge Duration", ["mechanic.FrenzyCharge"]],
    ["Lightning Damage from Hits Contributes to Electrocution Buildup", []],
    ["12% increased Immobilisation Buildup", []],
  ] as const)("%s", (text, expected) => {
    const topics = [
      "mechanic.Freeze",
      "mechanic.FrenzyCharge",
      "damage.Fire",
      "damage.Lightning",
      "skill.attack",
    ] as const;
    expect(filterBoosts(topics, text)).toEqual(expected);
  });
});
