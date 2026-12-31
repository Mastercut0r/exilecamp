import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json";
import rawTree from "../../../data/generated/tree.json";
import { REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import {
  adoptGrantedSkill,
  collectGrantedSkillIds,
  findUngrantedSlots,
} from "./ascendancy-granted-skills.js";
import {
  assignSkillToSlot,
  parseBuildPlanJson,
  removeAscendancyPicks,
  serializeBuildPlanJson,
  setAscendancyPick,
  updateBuildPlanMeta,
  validateBuildPlan,
} from "./build-plan.js";
import type { GeneratedSkillsDataset, GeneratedTreeDataset } from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";

const dataset = rawTree as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const { skills } = rawSkills as unknown as GeneratedSkillsDataset;
const apocalypse = skills.find(({ id }) => id === "Apocalypse")!;
const idOf = (name: string, ascendancyName: string) =>
  dataset.nodes.find(
    (node) => node.name === name && node.ascendancyName === ascendancyName,
  )!.id;
const BRINGER = idOf("Bringer of the Apocalypse", "Shaman");

const planned = setAscendancyPick(REFERENCE_WOLF_BUILD, BRINGER);
const adopted = adoptGrantedSkill(planned, "granted", apocalypse);

describe("skills granted by planned ascendancy nodes (#324)", () => {
  it("lists only skills of nodes that are really planned", () => {
    expect([...collectGrantedSkillIds(tree, planned)]).toEqual(["Apocalypse"]);
    expect(collectGrantedSkillIds(tree, REFERENCE_WOLF_BUILD).size).toBe(0);
    const oracle = updateBuildPlanMeta(planned, { ascendancyName: "Oracle" });
    expect(collectGrantedSkillIds(tree, oracle).size).toBe(0);
  });

  it("follows the chosen option", () => {
    const pathfinder = updateBuildPlanMeta(REFERENCE_WOLF_BUILD, {
      className: "Ranger",
      ascendancyName: "Pathfinder",
    });
    const brew = idOf("Brew Concoction", "Pathfinder");
    const grant = (choiceId?: number) => [
      ...collectGrantedSkillIds(tree, setAscendancyPick(pathfinder, brew, choiceId)),
    ];
    expect(grant()).toEqual([]);
    expect(grant(38004)).toEqual(["AscendancyExplosiveConcoction"]);
    expect(grant(9710)).toEqual(["AscendancyBleedingConcoction"]);
  });

  it("counts nodes on the way, but no skill without an entry in the catalog", () => {
    const ritualist = updateBuildPlanMeta(REFERENCE_WOLF_BUILD, {
      className: "Huntress",
      ascendancyName: "Ritualist",
    });
    const plan = setAscendancyPick(ritualist, idOf("Devotion to the King", "Ritualist"));
    // From "As the Whispers Demand". "Queen's Procession" is not in the catalog.
    expect([...collectGrantedSkillIds(tree, plan)]).toEqual(["RitualSacrifice"]);
  });

  it("adds a marked slot once", () => {
    expect(adopted.skillSlots.at(-1)).toMatchObject({
      id: "granted",
      skillId: "Apocalypse",
      grantedByAscendancy: true,
    });
    expect(adoptGrantedSkill(adopted, "again", apocalypse)).toBe(adopted);
  });

  it("keeps the slot when the node or the ascendancy goes, and reports it", () => {
    const ungranted = (plan: typeof adopted) =>
      findUngrantedSlots(plan, collectGrantedSkillIds(tree, plan)).map(({ id }) => id);
    expect(ungranted(adopted)).toEqual([]);
    const removed = removeAscendancyPicks(adopted, [BRINGER]);
    expect(removed.skillSlots).toBe(adopted.skillSlots);
    expect(ungranted(removed)).toEqual(["granted"]);
    expect(ungranted(updateBuildPlanMeta(adopted, { ascendancyName: "Oracle" }))).toEqual([
      "granted",
    ]);
  });

  it("drops the mark together with the skill", () => {
    const { skillSlots } = assignSkillToSlot(adopted, "granted", "LunarAssault");
    expect(skillSlots.at(-1)).not.toHaveProperty("grantedByAscendancy");
  });

  it("saves the mark and rejects other values", () => {
    expect(parseBuildPlanJson(serializeBuildPlanJson(adopted))).toEqual({
      ok: true,
      buildPlan: adopted,
    });
    const withMark = (grantedByAscendancy: unknown) =>
      validateBuildPlan({
        ...planned,
        skillSlots: [
          { id: "a", role: "clear", skillId: "Apocalypse", variants: [], grantedByAscendancy },
        ],
      });
    const off = withMark(false);
    expect(off.ok && off.buildPlan.skillSlots[0]).not.toHaveProperty("grantedByAscendancy");
    expect(withMark("yes")).toMatchObject({
      ok: false,
      issues: [{ code: "INVALID_SKILL_SLOTS", path: "skillSlots[0].grantedByAscendancy" }],
    });
  });
});
