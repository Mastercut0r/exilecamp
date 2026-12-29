import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import { createEmptyBuildPlan } from "./build-plan.js";
import type { ComboCatalog } from "./combo-graph.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { assessPassives, type PassiveFit } from "./passive-fit.js";

const realTree = rawTreeData as unknown as GeneratedTreeDataset;
const realSkills = rawSkillsData as unknown as GeneratedSkillsDataset;
const realSupports = rawSupportsData as unknown as GeneratedSupportsDataset;
const realCatalog: ComboCatalog = {
  skills: realSkills.skills,
  supports: realSupports.supports,
};
const treeIndex = buildPassiveTreeIndex(realTree);

function getRankedActiveNodeIds(fits: ReadonlyMap<number, PassiveFit>): number[] {
  return [...fits.values()]
    .filter((f) => f.status === "fits" || f.status === "situational")
    .sort((a, b) => b.score - a.score || a.nodeId - b.nodeId)
    .map((f) => f.nodeId);
}

describe("passive-fit (real PoE 2 1.0 tree.json & catalog)", () => {
  it("ranks Spirit of the Wolf, Swift Claw, and Perpetual Freeze in the top 15 for the reference Wolf build", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const multiSkill = result.groups.find((g) => g.kind === "multiSkill");
    const freezeCombo = result.groups.find(
      (g) => g.kind === "combo" && g.mechanic === "Freeze",
    );
    expect(multiSkill).toBeDefined();
    expect(freezeCombo).toBeDefined();

    // Spirit of the Wolf (3348) & Swift Claw (32353) in top 15 of multiSkill (and flat score)
    const rankedIds = getRankedActiveNodeIds(result.fits);
    const multiTop15 = multiSkill!.nodeIds.slice(0, 15);
    const multiTop15Names = multiTop15.map(
      (id) => treeIndex.getNodeById(id)?.name ?? id,
    );
    expect(rankedIds.slice(0, 15)).toContain(3348);
    expect(multiTop15, `multiSkill top 15: ${multiTop15Names.join(", ")}`).toContain(3348);
    expect(multiTop15, `multiSkill top 15: ${multiTop15Names.join(", ")}`).toContain(32353);
    // Perpetual Freeze (2863) in top 15 of Freeze combo group and grouped display order
    expect(freezeCombo!.nodeIds.slice(0, 15)).toContain(2863);
    expect(result.groups.flatMap((g) => g.nodeIds).slice(0, 15)).toContain(2863);
  });

  it("places Perpetual Freeze in the Freeze combo group with Lunar Assault as producer and Shred as consumer", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const freezeCombo = result.groups.find(
      (g) => g.kind === "combo" && g.mechanic === "Freeze",
    );
    expect(freezeCombo).toBeDefined();
    if (freezeCombo?.kind === "combo") {
      expect(freezeCombo.producerSlotIds).toContain("slot-lunar-assault");
      expect(freezeCombo.consumerSlotIds).toContain("slot-shred");
      expect(freezeCombo.nodeIds).toContain(2863);
    }

    const perpetualFreeze = result.fits.get(2863);
    expect(perpetualFreeze?.status).toBe("fits");
    expect(
      perpetualFreeze?.benefits.some(
        (b) => b.skillId === "LunarAssault" && b.role === "enables",
      ),
    ).toBe(true);
    expect(
      perpetualFreeze?.benefits.some(
        (b) => b.skillId === "WolfShred" && b.role === "payoff",
      ),
    ).toBe(true);
  });

  it("classifies Wolf's Claw as situational (Recently condition)", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const wolfsClaw = result.fits.get(57921);
    expect(wolfsClaw?.status).toBe("situational");
    expect(
      wolfsClaw?.conditions.some(
        (c) => c.kind === "timeWindow" && c.state === "situational",
      ),
    ).toBe(true);
  });

  it("classifies Tasalio's Torrent as wouldFit (Totem) and Hidden Forms as wouldFit (Oracle) until Oracle is active", () => {
    const baseResult = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    // Tasalio's Torrent (43396)
    const tasalio = baseResult.fits.get(43396);
    expect(tasalio?.status).toBe("wouldFit");
    expect(
      tasalio?.conditions.some(
        (c) => c.kind === "totem" && c.state === "missing",
      ),
    ).toBe(true);
    expect(baseResult.wouldFit).toContain(43396);

    // Hidden Forms (479) without Oracle
    const hiddenFormsBase = baseResult.fits.get(479);
    expect(hiddenFormsBase?.status).toBe("wouldFit");
    expect(
      hiddenFormsBase?.conditions.some(
        (c) =>
          c.kind === "ascendancy" &&
          c.value === "Oracle" &&
          c.state === "missing",
      ),
    ).toBe(true);
    expect(baseResult.wouldFit).toContain(479);

    // Hidden Forms (479) WITH Oracle ascendancy
    const oracleBuild = {
      ...REFERENCE_WOLF_BUILD,
      meta: {
        ...REFERENCE_WOLF_BUILD.meta,
        ascendancyName: "Oracle",
      },
    };
    const oracleResult = assessPassives({
      tree: treeIndex,
      buildPlan: oracleBuild,
      catalog: realCatalog,
    });
    const hiddenFormsOracle = oracleResult.fits.get(479);
    expect(hiddenFormsOracle?.status).toBe("fits");
    expect(oracleResult.wouldFit).not.toContain(479);
  });

  it("never classifies Hollow Palm Technique or Mentorship as fits or situational for the Wolf build", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const hollowPalm = result.fits.get(64601);
    const mentorship = result.fits.get(39857);

    expect(hollowPalm).toBeDefined();
    expect(hollowPalm?.status).not.toBe("fits");
    expect(hollowPalm?.status).not.toBe("situational");

    expect(mentorship).toBeDefined();
    expect(mentorship?.status).not.toBe("fits");
    expect(mentorship?.status).not.toBe("situational");
  });

  it("does not award combo benefits to Cold Coat or Chillproof from 'on you' stat lines", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    // Cold Coat (35618): statIndex 0 is "25% increased Freeze Buildup", statIndex 2 is "25% reduced Freeze Duration on you"
    const coldCoat = result.fits.get(35618);
    expect(coldCoat).toBeDefined();
    expect(coldCoat?.benefits.some((b) => b.statIndex === 2)).toBe(false);
    expect(coldCoat?.benefits.some((b) => b.statIndex === 1)).toBe(false);

    // Chillproof (5686): purely defensive (Armour, Freeze Threshold, Chill on you, Armour applies to Cold)
    const chillproof = result.fits.get(5686);
    expect(chillproof).toBeDefined();
    expect(chillproof?.benefits).toHaveLength(0);
    expect(chillproof?.status).toBe("noFit");
  });

  it("visibly changes ranking order when primaryDamage changes (Physical -> Cold)", () => {
    const physicalResult = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });
    const coldResult = assessPassives({
      tree: treeIndex,
      buildPlan: {
        ...REFERENCE_WOLF_BUILD,
        profilePriorities: {
          primaryIdentity: "Wolf",
          primaryDamage: "Cold",
        },
      },
      catalog: realCatalog,
    });

    const physOrder = getRankedActiveNodeIds(physicalResult.fits).slice(0, 40);
    const coldOrder = getRankedActiveNodeIds(coldResult.fits).slice(0, 40);
    expect(coldOrder).not.toEqual(physOrder);
  });

  it("returns empty groups and no fallback recommendations when the build has no skills", () => {
    const emptyBuild = createEmptyBuildPlan({
      id: "empty-skills-build",
      name: "No Skills",
      className: "Druid",
      focusTags: ["Wolf", "Cold", "Freeze"],
    });

    const result = assessPassives({
      tree: treeIndex,
      buildPlan: emptyBuild,
      catalog: realCatalog,
    });

    expect(result.groups).toEqual([]);
    expect(result.wouldFit).toEqual([]);
    for (const fit of result.fits.values()) {
      expect(fit.status).not.toBe("fits");
      expect(fit.status).not.toBe("situational");
      expect(fit.benefits).toHaveLength(0);
    }
  });

  it("generalizes cleanly to a non-shapeshift Bow Ranger build", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_BOW_BUILD,
      catalog: realCatalog,
    });

    expect(result.groups.length).toBeGreaterThan(0);

    // Wolf shapeshift notables must NOT be fits/situational for the Bow Ranger
    const spiritOfWolf = result.fits.get(3348);
    expect(spiritOfWolf?.status).toBe("wouldFit");
    expect(
      spiritOfWolf?.conditions.some(
        (c) => c.kind === "form" && c.state === "missing",
      ),
    ).toBe(true);

    // Top ranked nodes for Bow Ranger should include Bow/Projectile/Lightning/Ranged/Attack notables
    const top20Ids = getRankedActiveNodeIds(result.fits).slice(0, 20);
    const top20Nodes = top20Ids.map((id) => treeIndex.getNodeById(id)!);
    expect(top20Nodes.length).toBeGreaterThanOrEqual(10);
    expect(
      top20Nodes.some((n) =>
        n.stats.some((s) => /bow|projectile|lightning|attack|skill speed/i.test(s)),
      ),
    ).toBe(true);
  });

  it("places every fits/situational node into exactly one group", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const activeIds = new Set(getRankedActiveNodeIds(result.fits));
    const seenInGroups = new Set<number>();

    for (const group of result.groups) {
      for (const id of group.nodeIds) {
        expect(seenInGroups.has(id)).toBe(false);
        seenInGroups.add(id);
        expect(activeIds.has(id)).toBe(true);
      }
    }

    expect(seenInGroups.size).toBe(activeIds.size);
  });

  it("reports the unknown notable ratio and evaluates the full tree in under 50 ms", () => {
    // Warm up JIT
    assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const start = performance.now();
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });
    const elapsedMs = performance.now() - start;

    let total = 0;
    let unknownCount = 0;
    for (const fit of result.fits.values()) {
      total += 1;
      if (fit.status === "unknown") unknownCount += 1;
    }
    const unknownPct = ((unknownCount / total) * 100).toFixed(2);
    console.info(
      `[passive-fit] Evaluated ${total} main-tree notables/keystones in ${elapsedMs.toFixed(2)} ms | unknown: ${unknownCount}/${total} (${unknownPct}%)`,
    );

    expect(total).toBeGreaterThan(1000);
    expect(elapsedMs).toBeLessThan(50);
  });

  it("marks shield-dependent offensive notables as open (wouldFit) when no shield is in the build and is deterministic", () => {
    const first = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });
    const second = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    expect(second.groups).toEqual(first.groups);
    expect(second.wouldFit).toEqual(first.wouldFit);

    const shieldConditionNodes = [...first.fits.values()].filter((f) =>
      f.conditions.some((c) => c.kind === "shield" && c.state === "open"),
    );
    expect(shieldConditionNodes.length).toBeGreaterThan(0);
    let checkedPureShieldOffensive = 0;
    for (const fit of shieldConditionNodes) {
      const node = treeIndex.getNodeById(fit.nodeId);
      if (!node || fit.benefits.length === 0) continue;
      const allBenefitLinesRequireShield = fit.benefits.every((b) =>
        /shield|buckler|blocking/i.test(node.stats[b.statIndex] ?? ""),
      );
      if (allBenefitLinesRequireShield) {
        checkedPureShieldOffensive += 1;
        expect(fit.status).toBe("wouldFit");
      }
    }
    expect(checkedPureShieldOffensive).toBeGreaterThan(0);
  });
});
