import { describe, expect, it } from "vitest";
import rawTreeData from "../../../data/generated/tree.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import {
  ASCENDANCY_POINT_STAGES,
  getAscendancyStage,
  planAscendancyPoints,
  previewAscendancyChange,
} from "./ascendancy-points.js";
import {
  setAscendancyPick,
  setPassiveMark,
  setPassivePointLimit,
  updateBuildPlanMeta,
  type AscendancyPick,
  type BuildPlan,
} from "./build-plan.js";
import type { GeneratedTreeDataset } from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { planPassiveRoute } from "./passive-route.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);

const plan = (
  ascendancyName: string | undefined,
  picks: readonly (number | AscendancyPick)[],
  pointLimit?: number,
) =>
  planAscendancyPoints({
    tree,
    ascendancyName,
    picks: picks.map((pick) => (typeof pick === "number" ? { nodeId: pick } : pick)),
    ...(pointLimit !== undefined ? { pointLimit } : {}),
  });
const costs = (result: ReturnType<typeof plan>) => result.steps.map(({ cost }) => cost);
const statuses = (result: ReturnType<typeof plan>) =>
  result.steps.map(({ status }) => status);

// Oracle
const UNSEEN_PATH = 5571;
const ENTWINED_REALITIES = 32905;
const LESSER_HARM = 34313;
const FORCED_OUTCOME = 55135;
const FATEFUL_VISION = 37782;
// Master at Arms
const LESSONS_IN_WAR = 635;
const DEADLY_CURRENT = 2349;
const LIGHTNING_STRIKES = 5252;
const HEAT_MIRAGE = 15479;
const REDBLADE = 19007;
const BRINEROT = 20051;
const TRADITIONS_OF_COMBAT = 34566;
const VAAL_ARTEFACTS = 1718;
const KARUI_ARTEFACTS = 49874;
const MASTERIES = [8478, 13437, 18262, 18378] as const;

describe("planAscendancyPoints", () => {
  it("adds the path once", () => {
    const result = plan("Oracle", [ENTWINED_REALITIES, UNSEEN_PATH, LESSER_HARM]);
    expect(costs(result)).toEqual([4, 0, 2]);
    expect(result.cost).toBe(6);
    expect(result.steps[0]!.nodes.map(({ nodeId }) => nodeId)).toEqual([
      11335,
      UNSEEN_PATH,
      47190,
      ENTWINED_REALITIES,
    ]);
    expect(costs(plan("Oracle", [UNSEEN_PATH, ENTWINED_REALITIES]))).toEqual([2, 2]);
  });

  it("keeps what does not fit visible and goes on with the next pick", () => {
    const result = plan("Oracle", [
      ENTWINED_REALITIES,
      FATEFUL_VISION,
      FORCED_OUTCOME,
      LESSER_HARM,
    ]);
    expect(statuses(result)).toEqual(["planned", "planned", "overLimit", "planned"]);
    expect(costs(result)).toEqual([4, 2, 4, 2]);
    expect(result.cost).toBe(8);
    expect(plan("Oracle", [ENTWINED_REALITIES, FORCED_OUTCOME, FATEFUL_VISION], Infinity).cost).toBe(10);
  });

  it("does not charge the free Sanguimancy of Blood Mage", () => {
    const [sanguimancy, sunderTheFlesh, crimsonPower] = [8415, 26383, 31223];
    expect(costs(plan("Blood Mage", [sanguimancy]))).toEqual([0]);
    const result = plan("Blood Mage", [sunderTheFlesh, crimsonPower]);
    expect(costs(result)).toEqual([2, 4]);
    expect(result.nodes[0]).toEqual({ nodeId: sanguimancy, cost: 0 });
  });

  it("charges one point per armour bonus behind the free Smith's Masterwork", () => {
    expect(costs(plan("Smith of Kitava", [110, 8525, 9997]))).toEqual([1, 1, 1]);
  });

  it("needs all three spirits for the free Sacred Unity", () => {
    const [sacredUnity, wildProtector] = [28254, 62743];
    const result = plan("Spirit Walker", [wildProtector, sacredUnity]);
    expect(costs(result)).toEqual([2, 4]);
    expect(result.nodes.at(-1)).toEqual({ nodeId: sacredUnity, cost: 0 });
    expect(statuses(plan("Spirit Walker", [sacredUnity], 5))).toEqual(["overLimit"]);
  });

  it("shares a path between equally cheap ones, whatever the order", () => {
    const [unfurledFinger, mysticAttunement, reducedMana] = [34785, 7068, 58574];
    const result = plan("Ritualist", [mysticAttunement, reducedMana]);
    expect(costs(result)).toEqual([4, 0]);
    expect(plan("Ritualist", [unfurledFinger, reducedMana]).cost).toBe(2);
    expect(plan("Ritualist", [reducedMana, unfurledFinger]).cost).toBe(2);
  });

  it("costs the same in any order for all pairs and triples of notables", () => {
    for (const { ascendancies } of dataset.classes) {
      for (const name of ascendancies) {
        const ids = dataset.nodes
          .filter((n) => n.ascendancyName === name && n.ascendancyNotable && !n.choiceRequirement)
          .map(({ id }) => id);
        const getCost = (picks: number[]) => plan(name, picks, Infinity).cost;
        for (const [i, a] of ids.entries()) {
          for (const [j, b] of ids.slice(0, i).entries()) {
            expect(getCost([a, b]), `${name} ${a} ${b}`).toBe(getCost([b, a]));
            for (const c of ids.slice(0, j)) {
              const expected = getCost([a, b, c]);
              for (const order of [[a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]) {
                expect(getCost(order), `${name} ${order.join()}`).toBe(expected);
              }
            }
          }
        }
      }
    }
  });

  it("reaches every selectable node of every ascendancy", () => {
    for (const { ascendancies } of dataset.classes) {
      for (const name of ascendancies.filter((ascendancy) => ascendancy !== "Abyssal Lich")) {
        for (const node of dataset.nodes) {
          if (node.ascendancyName !== name || node.kind !== "ascendancy") continue;
          const isPlaceholder =
            node.choiceRequirement && node.choiceRequirement.choiceId === undefined;
          expect(statuses(plan(name, [node.id])), `${name} ${node.name}`).toEqual([
            isPlaceholder ? "notSelectable" : "planned",
          ]);
        }
      }
    }
  });

  describe("Master at Arms", () => {
    it("charges one point per node of the chosen warband", () => {
      const result = plan("Master at Arms", [
        { nodeId: LESSONS_IN_WAR, choiceId: BRINEROT },
        DEADLY_CURRENT,
        HEAT_MIRAGE,
        LIGHTNING_STRIKES,
      ]);
      expect(statuses(result)).toEqual(["planned", "planned", "choiceConflict", "planned"]);
      expect(costs(result)).toEqual([2, 1, 0, 1]);
    });

    it("derives the warband from the first pick that needs one", () => {
      const result = plan("Master at Arms", [DEADLY_CURRENT, HEAT_MIRAGE, LESSONS_IN_WAR]);
      expect(statuses(result)).toEqual(["planned", "choiceConflict", "planned"]);
      expect(costs(result)).toEqual([3, 0, 0]);
      expect([...result.choiceIds]).toEqual([[LESSONS_IN_WAR, BRINEROT]]);
      expect(result.openChoiceNodeIds).toEqual([]);
    });

    it("prefers the saved warband to a derived one, also later in the plan", () => {
      const result = plan("Master at Arms", [
        DEADLY_CURRENT,
        { nodeId: LESSONS_IN_WAR, choiceId: REDBLADE },
      ]);
      expect(statuses(result)).toEqual(["choiceConflict", "planned"]);
    });

    it("allows three free Weapon Masteries behind Manifold Master", () => {
      const result = plan("Master at Arms", MASTERIES);
      expect(statuses(result)).toEqual(["planned", "planned", "planned", "weaponSetLimit"]);
      expect(costs(result)).toEqual([2, 0, 0, 0]);
    });

    it("takes a free option that is a node of its own along, but only one", () => {
      const chosen = plan("Master at Arms", [
        { nodeId: TRADITIONS_OF_COMBAT, choiceId: VAAL_ARTEFACTS },
        KARUI_ARTEFACTS,
        VAAL_ARTEFACTS,
      ]);
      expect(statuses(chosen)).toEqual(["planned", "choiceConflict", "planned"]);
      expect(costs(chosen)).toEqual([4, 0, 0]);
      expect(chosen.nodes.at(-1)).toEqual({ nodeId: VAAL_ARTEFACTS, cost: 0 });

      const derived = plan("Master at Arms", [KARUI_ARTEFACTS]);
      expect(derived.cost).toBe(4);
      expect(derived.choiceIds.get(TRADITIONS_OF_COMBAT)).toBe(KARUI_ARTEFACTS);
    });
  });

  it("names nodes with an open or unknown option", () => {
    expect(plan("Master at Arms", [LESSONS_IN_WAR]).openChoiceNodeIds).toEqual([LESSONS_IN_WAR]);
    const unknown = plan("Master at Arms", [{ nodeId: LESSONS_IN_WAR, choiceId: 1 }]);
    expect(statuses(unknown)).toEqual(["planned"]);
    expect(unknown.openChoiceNodeIds).toEqual([LESSONS_IN_WAR]);
    expect(unknown.choiceIds.size).toBe(0);
  });

  it("does not fail on nodes that cannot be planned", () => {
    const [mainNotable, oracleStart, shamanNotable] = [
      dataset.nodes.find(({ kind }) => kind === "notable")!.id,
      42761,
      dataset.nodes.find((n) => n.ascendancyName === "Shaman" && n.ascendancyNotable)!.id,
    ];
    const picks = [999_999, mainNotable, oracleStart, shamanNotable, UNSEEN_PATH];
    const result = plan("Oracle", picks);
    expect(statuses(result)).toEqual([
      "unknownNode",
      "notSelectable",
      "notSelectable",
      "otherAscendancy",
      "planned",
    ]);
    expect(result.cost).toBe(2);
    expect(statuses(plan(undefined, [UNSEEN_PATH]))).toEqual(["otherAscendancy"]);
    expect(statuses(plan("Gone", [UNSEEN_PATH]))).toEqual(["otherAscendancy"]);
  });

  it("uses the nodes of Lich for Abyssal Lich", () => {
    expect(plan("Abyssal Lich", [36696]).cost).toBe(plan("Lich", [36696]).cost);
    expect(plan("Abyssal Lich", [36696]).cost).toBe(3);
  });

  it("counts apart from the point limit of the main tree", () => {
    const mark = dataset.nodes.find(({ name, kind }) => name === "Deadly Swarm" && kind === "notable")!;
    const marked = setPassivePointLimit(setPassiveMark(REFERENCE_WOLF_BUILD, mark.id, "must"), 3);
    const shaman = dataset.nodes.find((n) => n.ascendancyName === "Shaman" && n.ascendancyNotable)!;
    const withPick = setAscendancyPick(marked, shaman.id);
    const input = { tree, fits: new Map(), survival: new Map() };
    expect(planPassiveRoute({ ...input, buildPlan: withPick })).toEqual(
      planPassiveRoute({ ...input, buildPlan: marked }),
    );
    expect(plan("Shaman", withPick.ascendancyPlan!.picks).steps[0]!.status).toBe("planned");
  });
});

describe("getAscendancyStage", () => {
  it("shows the state after each trial", () => {
    const result = plan("Oracle", [ENTWINED_REALITIES, LESSER_HARM, FORCED_OUTCOME, FATEFUL_VISION]);
    const stages = ASCENDANCY_POINT_STAGES.map((points) => getAscendancyStage(result, points));
    expect(stages.map(({ reachedPickIds }) => reachedPickIds)).toEqual([
      [],
      [ENTWINED_REALITIES],
      [ENTWINED_REALITIES, LESSER_HARM],
      [ENTWINED_REALITIES, LESSER_HARM, FORCED_OUTCOME],
    ]);
    expect(stages.map(({ spentPoints }) => spentPoints)).toEqual([2, 4, 6, 8]);
    expect(stages[0]!.nodeIds).toEqual([11335, UNSEEN_PATH]);
    expect(stages[3]!.missingPickIds).toEqual([FATEFUL_VISION]);
  });

  it("includes free nodes with the points that unlock them", () => {
    const result = plan("Master at Arms", MASTERIES);
    expect(getAscendancyStage(result, 2).reachedPickIds).toEqual(MASTERIES.slice(0, 3));
    expect(getAscendancyStage(result, 1).reachedPickIds).toEqual([]);
  });
});

describe("previewAscendancyChange", () => {
  const oracle: BuildPlan = [UNSEEN_PATH, 999_999].reduce(
    (current, id) => setAscendancyPick(current, id),
    updateBuildPlanMeta(REFERENCE_WOLF_BUILD, { ascendancyName: "Oracle" }),
  );

  it("names the picks that a change of ascendancy or class would lose", () => {
    const lost = { lostPickIds: [UNSEEN_PATH], changedPickIds: [] };
    expect(previewAscendancyChange(tree, oracle, { ascendancyName: "Shaman" })).toEqual(lost);
    expect(previewAscendancyChange(tree, oracle, { ascendancyName: null })).toEqual(lost);
    expect(previewAscendancyChange(tree, oracle, { className: "Witch" })).toEqual(lost);
    const none = { lostPickIds: [], changedPickIds: [] };
    expect(previewAscendancyChange(tree, oracle, { ascendancyName: "Oracle" })).toEqual(none);
    expect(previewAscendancyChange(tree, oracle, { className: "Druid" })).toEqual(none);
  });

  it("restores the picks after changing back", () => {
    const shaman = updateBuildPlanMeta(oracle, { ascendancyName: "Shaman" });
    expect(plan("Shaman", shaman.ascendancyPlan!.picks).cost).toBe(0);
    const back = updateBuildPlanMeta(shaman, { ascendancyName: "Oracle" });
    expect(plan("Oracle", back.ascendancyPlan!.picks).cost).toBe(2);
  });

  it("names the picks with another effect as Abyssal Lich", () => {
    const lichNodes = dataset.nodes.filter((n) => n.ascendancyName === "Lich" && n.kind === "ascendancy");
    const changed = lichNodes.find((n) => n.classVariants?.["Abyssal Lich"]?.name)!;
    const same = lichNodes.find((n) => !n.classVariants)!;
    const lich = [changed.id, same.id].reduce(
      (current, id) => setAscendancyPick(current, id),
      updateBuildPlanMeta(REFERENCE_WOLF_BUILD, { className: "Witch", ascendancyName: "Lich" }),
    );
    expect(previewAscendancyChange(tree, lich, { ascendancyName: "Abyssal Lich" })).toEqual({
      lostPickIds: [],
      changedPickIds: [changed.id],
    });
  });
});
