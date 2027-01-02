import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import rawTree from "../../../data/generated/tree.json";
import { REFERENCE_BOW_BUILD, REFERENCE_WOLF_BUILD } from "./__fixtures__/reference-builds.js";
import { assessAscendancyNodes } from "./ascendancy-fit.js";
import { createEmptyBuildPlan } from "./build-plan.js";
import type { BuildPlan } from "./build-plan-types.js";
import { getNamedMechanics } from "./charge-gains.js";
import { getChargeView } from "./charge-views.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { createPassiveAlternatives } from "./passive-alternatives.js";
import { assessPassives } from "./passive-fit.js";
import { assessSurvival } from "./passive-survival.js";
import { createPassiveVerdicts } from "./passive-verdict.js";
import { selectProfilePassives } from "./profile-resources.js";

const dataset = rawTree as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const catalog: ComboCatalog = {
  skills: (rawSkills as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupports as unknown as GeneratedSupportsDataset).supports,
  passives: selectProfilePassives(dataset.nodes),
};

const CONDUIT = 33979;
const RESONANCE = 25520;
/** Maximum charges. */
const ENDURANCE = 5663;
const FERVOUR = 21537;
const OVERFLOWING_POWER = 65204;
const FRENETIC = 40270;
/** Gives a charge itself. */
const INFUSION_OF_POWER = 59387;

const plan = (
  skillIds: readonly string[],
  nodeIds: readonly number[] = [],
  ascendancy?: { className: string; name: string },
): BuildPlan => {
  const build = createEmptyBuildPlan({
    id: "b",
    name: "Charges",
    className: ascendancy?.className ?? "Huntress",
    ...(ascendancy ? { ascendancyName: ascendancy.name } : {}),
    skillSlots: skillIds.map((skillId) => ({ id: skillId, role: "clear", skillId, variants: [] })),
  });
  return { ...build, meta: { ...build.meta, importedNodeIds: [...nodeIds] } };
};

function rate(buildPlan: BuildPlan) {
  const input = { tree, buildPlan, catalog };
  const { fits } = assessPassives(input);
  const survival = assessSurvival(input).fits;
  const getVerdict = createPassiveVerdicts({ ...input, fits, survival });
  return { input, fits, survival, getVerdict };
}

/** The verdict of the search. The suggestions have to agree with it. */
function getVerdicts(buildPlan: BuildPlan, ...nodeIds: number[]) {
  const { fits, getVerdict } = rate(buildPlan);
  return nodeIds.map((nodeId) => {
    const { verdict } = getVerdict(nodeId)!;
    const isSuggested = ["fits", "situational"].includes(fits.get(nodeId)!.status);
    expect(isSuggested, String(nodeId)).toBe(verdict === "fits" || verdict === "partial");
    return verdict;
  });
}

const MAXIMUMS = [ENDURANCE, FERVOUR, OVERFLOWING_POWER];

describe("ratings with Conduit and Resonance (#454)", () => {
  // Cull the Weak gives Frenzy, Boneshatter Endurance, Killing Palm Power Charges.
  // Echoing Strikes spends Frenzy Charges.
  it("rates passives by the charges you really gain", () => {
    const frenzy = ["CullTheWeak", "EchoingStrikes"];
    expect(getVerdicts(plan(frenzy), ...MAXIMUMS, FRENETIC)).toEqual([
      "noFit", "fits", "noFit", "partial",
    ]);
    expect(getVerdicts(plan(frenzy, [RESONANCE]), ...MAXIMUMS, FRENETIC)).toEqual([
      "noFit", "noFit", "fits", "noFit",
    ]);
    for (const keystones of [[CONDUIT], [CONDUIT, RESONANCE]]) {
      expect(getVerdicts(plan(frenzy, keystones), ...MAXIMUMS, FRENETIC)).toEqual(
        Array(4).fill("noFit"),
      );
    }
  });

  it("keeps the charge that the swap supplies", () => {
    const build = (nodeIds: number[]) => plan(["Boneshatter", "EchoingStrikes"], nodeIds);
    expect(getVerdicts(build([]), ...MAXIMUMS)).toEqual(["fits", "fits", "noFit"]);
    expect(getVerdicts(build([RESONANCE]), ...MAXIMUMS)).toEqual(["noFit", "fits", "noFit"]);
  });

  it("judges a need without a known source as before, except with Conduit", () => {
    const needsOnly = (nodeIds: number[]) => plan(["EchoingStrikes"], nodeIds);
    expect(getVerdicts(needsOnly([RESONANCE]), FERVOUR)).toEqual(["fits"]);
    expect(getVerdicts(needsOnly([CONDUIT]), FERVOUR)).toEqual(["noFit"]);
  });

  it("counts charges from allocated passives", () => {
    // Infusion of Power gives Endurance Charges with Resonance, and no more Power Charges.
    const build = (nodeIds: number[]) =>
      plan(["Comet", "TriggeredMoonbeamFromPowerCharge", "InfernallCry"], nodeIds);
    expect(getVerdicts(build([INFUSION_OF_POWER]), ENDURANCE, OVERFLOWING_POWER)).toEqual([
      "fits", "fits",
    ]);
    expect(
      getVerdicts(build([INFUSION_OF_POWER, RESONANCE]), ENDURANCE, OVERFLOWING_POWER),
    ).toEqual(["fits", "noFit"]);
  });

  it("translates the charge of a passive that gives one itself", () => {
    const build = (nodeIds: number[]) =>
      plan(["Comet", "TriggeredMoonbeamFromPowerCharge", "InfernallCry"], nodeIds);
    const read = (nodeIds: number[]) => {
      const { verdict, gains } = rate(build(nodeIds)).getVerdict(INFUSION_OF_POWER)!;
      return [verdict, gains.slotIds, gains.topics];
    };
    expect(read([])).toEqual([
      "partial", ["TriggeredMoonbeamFromPowerCharge"], ["mechanic.PowerCharge"],
    ]);
    expect(read([RESONANCE])).toEqual([
      "partial", ["InfernallCry"], ["mechanic.EnduranceCharge"],
    ]);
    expect(read([CONDUIT])).toEqual(["noFit", [], []]);
  });

  it("names the keystone as the reason, but only for charges the build has to do with", () => {
    const { getVerdict } = rate(plan(["CullTheWeak", "EchoingStrikes"], [CONDUIT]));
    expect(getVerdict(FERVOUR)!.reasons).toEqual([
      {
        code: "verdict.chargesTaken",
        params: { topics: "mechanic.FrenzyCharge", passive: "Conduit", passiveDe: "Conduit" },
      },
    ]);
    expect(getVerdict(OVERFLOWING_POWER)!.reasons).toEqual([
      { code: "verdict.unusedMechanics", params: { topics: "mechanic.PowerCharge" } },
    ]);
  });

  it("does not recommend charges you do not gain as an alternative", () => {
    const find = (nodeIds: number[]) => {
      const { input, fits, survival, getVerdict } = rate(
        plan(["CullTheWeak", "EchoingStrikes"], nodeIds),
      );
      const find = createPassiveAlternatives({ ...input, fits, survival, getVerdict });
      return [...fits.keys()].flatMap((nodeId) =>
        find(nodeId, new Set()).map(({ purpose }) => (purpose.kind === "topic" ? purpose.topic : "")),
      );
    };
    expect(find([])).toContain("mechanic.FrenzyCharge");
    expect(find([RESONANCE])).not.toContain("mechanic.FrenzyCharge");
    expect(find([CONDUIT]).filter((topic) => topic.endsWith("Charge"))).toEqual([]);
  });

  it.each([
    ["Deadeye", "Ranger", 37336, [CONDUIT, RESONANCE], "fits"],
    // Any charge will do, and the build gains Power Charges with Resonance.
    ["Amazon", "Huntress", 7979, [CONDUIT], "wouldFit"],
  ] as const)("rates the notables of %s alike", (name, className, nodeId, keystones, before) => {
    const read = (nodeIds: number[]) => {
      const buildPlan = plan(["CullTheWeak", "EchoingStrikes"], nodeIds, { className, name });
      const { status, verdict } = assessAscendancyNodes({ tree, buildPlan, catalog }, name).find(
        (fit) => fit.nodeId === nodeId,
      )!;
      return [status, verdict.reasons.some(({ code }) => code === "verdict.chargesTaken")];
    };
    expect(read([])).toEqual([before, false]);
    for (const keystone of keystones) expect(read([keystone])).toEqual(["wouldFit", true]);
  });

  it("follows the swap for granted skills and options of an ascendancy", () => {
    const rateNode = (skills: string[], nodeIds: number[], className: string, name: string, key: number) =>
      assessAscendancyNodes(
        { tree, buildPlan: plan(skills, nodeIds, { className, name }), catalog },
        name,
      ).find((fit) => (fit.choiceId ?? fit.nodeId) === key)!;
    // Hollow Form spends Power Charges, Killing Palm gives them.
    const hollow = (nodeIds: number[]) =>
      rateNode(["KillingPalm"], nodeIds, "Monk", "Martial Artist", 1739).grantedSkills.flatMap(
        ({ usesFromBuild }) => usesFromBuild,
      );
    expect(hollow([])).toEqual(["PowerCharge"]);
    expect(hollow([RESONANCE])).toEqual([]);
    expect(hollow([CONDUIT])).toEqual([]);
    // "Bait and Switch" gives a Frenzy Charge, or a Power Charge with Resonance.
    const bait = (skill: string, nodeIds: number[]) =>
      rateNode([skill], nodeIds, "Warrior", "Master at Arms", 25284).verdict.gains.slotIds;
    expect(bait("EchoingStrikes", [])).toEqual(["EchoingStrikes"]);
    expect(bait("EchoingStrikes", [RESONANCE])).toEqual([]);
    expect(bait("FallingThunder", [RESONANCE])).toEqual(["FallingThunder"]);
    expect(bait("EchoingStrikes", [CONDUIT])).toEqual([]);
  });

  it("rates both keystones as if they were not allocated", () => {
    const skills = ["CullTheWeak", "EchoingStrikes"];
    const read = (nodeIds: number[]) => {
      const { getVerdict, fits, survival } = rate(plan(skills, nodeIds));
      return [CONDUIT, RESONANCE].map((id) => [getVerdict(id), fits.get(id), survival.get(id)]);
    };
    const expected = read([]);
    for (const nodeIds of [[CONDUIT], [RESONANCE], [CONDUIT, RESONANCE]]) {
      expect(read(nodeIds)).toEqual(expected);
    }
  });

  it("changes nothing without the keystones", () => {
    const { passives: _passives, ...withoutPassives } = catalog;
    for (const buildPlan of [REFERENCE_WOLF_BUILD, REFERENCE_BOW_BUILD]) {
      const input = { tree, buildPlan, catalog };
      const unaware = { ...input, catalog: withoutPassives };
      expect(assessPassives(input)).toEqual(assessPassives(unaware));
      expect(assessSurvival(input)).toEqual(assessSurvival(unaware));
    }
  });

  it("finds every passive that gives a charge itself", () => {
    const names = (view: string) =>
      dataset.nodes
        .filter((node) =>
          [node, ...(node.choices ?? [])].some((option) => getChargeView(option) === view),
        )
        .map(({ name }) => name)
        .sort();
    expect(names("named")).toEqual(["Conduit", "Resonance"]);
    expect(names("source")).toEqual([
      "Cranial Impact",
      "Defensive Styles",
      "Infusion of Power",
      "Thaumaturgic Generator",
    ]);
  });
});

it("finds what a source has to name", () => {
  const passive = { id: RESONANCE, name: "Resonance" };
  const swaps = new Map([["FrenzyCharge", { gained: "PowerCharge", passive }]] as const);
  expect(getNamedMechanics(["PowerCharge", "Rage"], { swaps })).toEqual(["FrenzyCharge", "Rage"]);
  // Nothing turns into it, and its own sources give something else.
  expect(getNamedMechanics(["FrenzyCharge"], { swaps })).toEqual([]);
  expect(getNamedMechanics(["FrenzyCharge", "Rage"], { toAllies: passive, swaps })).toEqual(["Rage"]);
});
