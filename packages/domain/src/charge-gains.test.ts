import { describe, expect, it } from "vitest";
import rawSkills from "../../../data/generated/skills.json";
import rawSupports from "../../../data/generated/supports.json";
import rawTree from "../../../data/generated/tree.json";
import { evaluateBoardMechanics } from "./board-mechanics.js";
import { createEmptyBuildPlan } from "./build-plan.js";
import {
  collectChargeGains,
  getChargeNotes,
  getGainedMechanics,
  NO_CHARGE_CHANGES,
} from "./charge-gains.js";
import { analyzeMacroCombos } from "./combo-graph.js";
import type {
  GeneratedTreeDataset,
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { exploreCompatibleMetaSocketSkills } from "./meta-skill-sockets.js";
import { evaluateBuildProfileGoalEvidence } from "./profile-goal-evidence.js";
import {
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfilePlausibility,
} from "./profile-plausibility.js";
import { exploreCompatibleSupports } from "./support-explorer.js";
import { compareSupportVariants } from "./variant-comparison.js";

const skills = rawSkills.skills as unknown as readonly SkillDefinition[];
const supports = rawSupports.supports as unknown as readonly SupportDefinition[];
const { nodes } = rawTree as unknown as GeneratedTreeDataset;
const catalog = createProfilePlausibilityCatalogIndex({ skills, supports, passives: nodes });
const skillsById = new Map(skills.map((skill) => [skill.id, skill]));

const CONDUIT = 33979;
const RESONANCE = 25520;
const SHORT_TEMPER = 10201;
const INFUSION_OF_POWER = 59387;
const CRANIAL_IMPACT = 63451;

const ALL: readonly MechanicTag[] = ["EnduranceCharge", "FrenzyCharge", "PowerCharge", "Rage"];
const gainsOf = (...ids: number[]) =>
  collectChargeGains(nodes.filter(({ id }) => ids.includes(id)));

/** Skills are written as "skill" or "skill+support". */
function makePlan(
  board: readonly string[],
  importedNodeIds: readonly number[],
  focusTags: readonly string[] = [],
) {
  const plan = createEmptyBuildPlan({ id: "b", name: "b", className: "Druid" });
  return {
    ...plan,
    focusTags: [...focusTags],
    meta: { ...plan.meta, importedNodeIds: [...importedNodeIds] },
    skillSlots: board.map((entry) => {
      const [skillId = "", ...supportIds] = entry.split("+");
      return {
        id: skillId,
        role: "clear" as const,
        skillId,
        variants: [{ id: "v", name: "v", supportIds }],
        activeVariantId: "v",
      };
    }),
  };
}
const analyze = (board: readonly string[], nodeIds: readonly number[]) =>
  analyzeMacroCombos(makePlan(board, nodeIds), { skills, supports, passives: nodes });
const gapIds = (board: readonly string[], ...nodeIds: number[]) =>
  analyze(board, nodeIds).gaps.map(({ id }) => id);

describe("collectChargeGains (#440)", () => {
  it("reads both keystones of the real tree", () => {
    expect(getGainedMechanics(ALL, NO_CHARGE_CHANGES)).toEqual(ALL);
    expect(getGainedMechanics(ALL, gainsOf(CONDUIT))).toEqual(["Rage"]);
  });

  it("swaps each gain once and never chains", () => {
    const gains = gainsOf(RESONANCE);
    for (const [named, gained] of [
      ["FrenzyCharge", "PowerCharge"],
      ["EnduranceCharge", "FrenzyCharge"],
      ["PowerCharge", "EnduranceCharge"],
    ] as const)
      expect(getGainedMechanics([named], gains)).toEqual([gained]);
  });

  it("leaves you without charges if both are allocated", () => {
    const gains = gainsOf(CONDUIT, RESONANCE);
    expect(getGainedMechanics(ALL, gains)).toEqual(["Rage"]);
    expect(getChargeNotes(["FrenzyCharge"], gains, "missing")).toMatchObject([
      { kind: "toAllies", passive: { name: "Conduit" } },
    ]);
  });

  it("explains only what concerns the charge", () => {
    const gains = gainsOf(RESONANCE);
    const swaps = (role: Parameters<typeof getChargeNotes>[2]) =>
      getChargeNotes(["FrenzyCharge"], gains, role).map(
        (note) => note.kind === "swap" && `${note.insteadOf}>${note.gained}`,
      );
    expect(swaps("gained")).toEqual(["EnduranceCharge>FrenzyCharge"]);
    expect(swaps("named")).toEqual(["FrenzyCharge>PowerCharge"]);
    expect(swaps("missing").sort()).toEqual([
      "EnduranceCharge>FrenzyCharge",
      "FrenzyCharge>PowerCharge",
    ]);
    expect(getChargeNotes(["Rage"], gainsOf(CONDUIT), "missing")).toEqual([]);
    expect(getChargeNotes(["FrenzyCharge"], NO_CHARGE_CHANGES, "missing")).toEqual([]);
  });
});

describe("charges in the combo loop (#440)", () => {
  it("counts neither skills nor supports as a source with Conduit", () => {
    for (const board of [
      ["Disengage", "LightningSpear"],
      ["Engage+FrenzyOnDismemberSupport", "LightningSpear"],
    ]) {
      expect(gapIds(board)).not.toContain("FrenzyCharge");
      const { gaps, links, producedMechanics, unusedResources } = analyze(board, [CONDUIT]);
      const gap = gaps.find(({ id }) => id === "FrenzyCharge");
      expect(gap?.suggestions.skills).toEqual([]);
      expect(gap?.suggestions.supports).toEqual([]);
      expect(links.filter(({ mechanic }) => mechanic === "FrenzyCharge")).toEqual([]);
      expect(producedMechanics).not.toContain("FrenzyCharge");
      expect(unusedResources).toEqual([]);
    }
  });

  it("keeps the other ways to cover a need with Conduit", () => {
    // Raises zombies from a Corpse or a Power Charge.
    const corpses = { ...skillsById.get("Arc")!, id: "Corpses", produces: ["Corpse"] as const };
    const { gaps } = analyzeMacroCombos(
      makePlan(["RaiseZombie"], [CONDUIT]),
      { skills: [...skills, corpses], supports, passives: nodes },
    );
    const suggested = gaps
      .filter(({ mechanics }) => mechanics.includes("Corpse"))
      .flatMap(({ suggestions }) => suggestions.skills.map(({ skill }) => skill.id));
    expect(suggested).toEqual(["Corpses"]);
  });

  it("counts the swapped charge with Resonance, for skills and supports", () => {
    // Frenzy becomes Power.
    expect(gapIds(["Disengage", "LightningSpear"], RESONANCE)).toContain("FrenzyCharge");
    expect(gapIds(["Disengage", "FallingThunder"], RESONANCE)).not.toContain("PowerCharge");
    // Endurance becomes Frenzy.
    expect(gapIds(["Boneshatter", "LightningSpear"], RESONANCE)).not.toContain("FrenzyCharge");
    expect(
      gapIds(["Engage+HeavyStunEnduranceSupportOne", "LightningSpear"], RESONANCE),
    ).not.toContain("FrenzyCharge");
  });

  it("suggests what helps with Resonance", () => {
    const { suggestions } = analyze(["LightningSpear"], [RESONANCE]).gaps.find(
      ({ id }) => id === "FrenzyCharge",
    )!;
    expect(suggestions.skills.length).toBeGreaterThan(0);
    for (const { skill } of suggestions.skills) expect(skill.produces).toContain("EnduranceCharge");
    expect(suggestions.supportFamilies.length).toBeGreaterThan(0);
    for (const { representative, conditionSummary } of suggestions.supportFamilies) {
      expect(representative.addsProduces).toContain("EnduranceCharge");
      expect(conditionSummary.en).toContain("Frenzy Charge");
    }
  });

  it("applies to allocated passives as a source", () => {
    const needsPower = ["FallingThunder", "OrbOfStorms", "Arc"];
    expect(analyze(needsPower, [INFUSION_OF_POWER]).passiveLinks).toMatchObject([
      { mechanic: "PowerCharge", passive: { id: INFUSION_OF_POWER } },
    ]);
    for (const keystone of [CONDUIT, RESONANCE]) {
      const result = analyze(needsPower, [INFUSION_OF_POWER, keystone]);
      expect(result.passiveLinks).toEqual([]);
      expect(result.gaps.map(({ id }) => id)).toContain("PowerCharge");
    }
    const [link] = analyze(["Boneshatter", "FerociousRoar"], [CRANIAL_IMPACT]).links;
    expect(link?.mechanic).toBe("EnduranceCharge");
  });

  it("follows the charge to Short Temper, which needs Frenzy Charges", () => {
    const rage = (board: readonly string[], ...nodeIds: number[]) =>
      analyze(board, [SHORT_TEMPER, ...nodeIds]).producedMechanics.includes("Rage");
    expect(rage(["Disengage", "BloodiedBlade"])).toBe(true);
    expect(rage(["Disengage", "BloodiedBlade"], CONDUIT)).toBe(false);
    expect(rage(["Disengage", "BloodiedBlade"], RESONANCE)).toBe(false);
    expect(rage(["Boneshatter", "BloodiedBlade"])).toBe(false);
    expect(rage(["Boneshatter", "BloodiedBlade"], RESONANCE)).toBe(true);
    // Cranial Impact is the only source of a charge here, and Resonance makes it a Frenzy Charge.
    const stuns = ["BloodiedBlade+CrushingBlowSupport", "RollingSlam"];
    const stunsAtAll = analyze(stuns, []).producedMechanics.includes("Stun");
    expect(stunsAtAll).toBe(true);
    expect(rage(stuns, CRANIAL_IMPACT)).toBe(false);
    expect(rage(stuns, CRANIAL_IMPACT, RESONANCE)).toBe(true);
    expect(rage(stuns, CRANIAL_IMPACT, RESONANCE, CONDUIT)).toBe(false);
  });
});

describe("the same charges everywhere (#440)", () => {
  const board = ["Disengage", "LightningSpear"];

  it("in board mechanics, goals and plausibility", () => {
    for (const [nodeIds, covered] of [
      [[], true],
      [[CONDUIT], false],
      [[RESONANCE], false],
    ] as const) {
      const buildPlan = makePlan(board, nodeIds, ["Charges"]);
      const { findings, links } = evaluateBoardMechanics({
        buildPlan,
        catalog,
        profileRules: [],
      });
      const open = findings.some(
        (finding) =>
          finding.code === "missingSource" && finding.mechanics.includes("FrenzyCharge"),
      );
      expect(open).toBe(!covered);
      expect(links.some(({ mechanic }) => mechanic === "FrenzyCharge")).toBe(covered);

      const plausibility = evaluateBuildProfilePlausibility({
        buildPlan,
        catalog,
        profileRules: [],
      });
      const supported = plausibility.findings.some(
        ({ source, evidence, tagIds }) =>
          source === "activeBuild" &&
          tagIds.includes("Charges") &&
          evidence.activeSkillIds.includes("Disengage"),
      );
      expect(supported).toBe(covered);
    }
    const goal = (nodeIds: readonly number[]) =>
      evaluateBuildProfileGoalEvidence({ buildPlan: makePlan(board, nodeIds, ["Charges"]), catalog })
        .goals[0];
    expect(goal([])?.sources).toMatchObject([{ mechanic: "FrenzyCharge" }]);
    expect(goal([RESONANCE])?.sources).toMatchObject([{ mechanic: "PowerCharge" }]);
    expect(goal([CONDUIT])).toMatchObject({ status: "open", sources: [] });
  });

  it("in the Support Lab, its variants and the sockets of meta skills", () => {
    const lab = (nodeIds: readonly number[]) => {
      const plan = makePlan(["BloodiedBlade", "LightningSpear"], nodeIds);
      const combos = analyzeMacroCombos(plan, { skills, supports, passives: nodes });
      const buildContext = {
        plan,
        currentSlotId: "BloodiedBlade",
        skillsById,
        chargeGains: combos.chargeGains,
      };
      const skill = skillsById.get("BloodiedBlade")!;
      const { groups } = exploreCompatibleSupports(skill, "clear", supports, {
        missingMechanics: combos.missingMechanics,
        buildProducedMechanics: combos.producedMechanics,
        buildContext,
      });
      const variants = compareSupportVariants(
        [{ id: "v", name: "v", supportIds: ["HeavyStunEnduranceSupportOne"] }],
        supports,
        { skill, buildContext },
      );
      const meta = exploreCompatibleMetaSocketSkills(
        skillsById.get("MetaSpellTotem")!,
        [{ ...skillsById.get("Arc")!, produces: ["EnduranceCharge"] }],
        { missingMechanics: combos.missingMechanics, chargeGains: combos.chargeGains },
      );
      return {
        closing: groups
          .filter(({ fillsMissingMechanics }) => fillsMissingMechanics.includes("FrenzyCharge"))
          .map(({ gemFamily }) => gemFamily),
        added: variants.variants[0]?.evaluation.controlSynergy.addedProduces,
        socketed: meta.skills[0]?.fillsMissingMechanics,
      };
    };
    const plain = lab([]);
    expect(plain.closing).toContain("Frenzied Slicing");
    expect(plain.added).toEqual(["EnduranceCharge"]);
    expect(plain.socketed).toEqual([]);
    expect(lab([CONDUIT])).toEqual({ closing: [], added: [], socketed: [] });
    const swapped = lab([RESONANCE]);
    expect(swapped.closing).not.toContain("Frenzied Slicing");
    expect(swapped.added).toEqual(["FrenzyCharge"]);
    expect(swapped.socketed).toEqual(["FrenzyCharge"]);
  });
});
