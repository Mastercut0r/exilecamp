import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import { countWork } from "./__fixtures__/count-work.js";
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
import {
  assessPassives,
  buildPassiveConditionContext,
  parsePassiveStatLine,
  type PassiveFit,
} from "./passive-fit.js";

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

describe("parsePassiveStatLine (target, sign, drawback, and domain table tests)", () => {
  const wolfContext = buildPassiveConditionContext(
    REFERENCE_WOLF_BUILD,
    realCatalog,
    treeIndex,
  );

  it.each([
    // Drawbacks or defensive self-effects that must NEVER grant offensive benefits
    {
      label: "Forthcoming / Near at Hand (ambiguous reduced duration -> neither benefit nor drawback)",
      raw: "16% reduced Skill Effect Duration",
      expectedDomain: "utility",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    {
      label: "Biting Frost (reduced Freeze Duration on Enemies -> drawback, never enables/payoff)",
      raw: "20% reduced Freeze Duration on Enemies",
      expectedDomain: "drawback",
      expectedDrawback: true,
      expectOffensiveEffects: false,
    },
    {
      label: "Roil (reduced Spell Area Damage -> drawback, never direct)",
      raw: "10% reduced Spell Area Damage",
      expectedDomain: "drawback",
      expectedDrawback: true,
      expectOffensiveEffects: false,
    },
    {
      label: "Pain Attunement (Hits against you more crit -> drawback, never direct)",
      raw: "Hits against you have 50% more Critical Damage Bonus",
      expectedDomain: "drawback",
      expectedDrawback: true,
      expectOffensiveEffects: false,
    },
    {
      label: "Bone Armour (Take -150 Physical Damage from Hits -> defensive, never direct)",
      raw: "Take -150 Physical Damage from Hits while you have Defiler",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    // Benefits that must NEVER be marked as drawbacks
    {
      label: "Marked for Sickness (Enemies you Mark take 10% increased Damage -> offensive benefit)",
      raw: "Enemies you Mark take 10% increased Damage",
      expectedDomain: "offensive",
      expectedDrawback: false,
      expectOffensiveEffects: true,
    },
    {
      label: "Eternal Agony (Enemies Pinned by you deal 25% reduced Damage -> defensive benefit)",
      raw: "Enemies Pinned by you deal 25% reduced Damage",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    {
      label: "Desensitisation (Hits against you reduced crit -> defensive benefit)",
      raw: "Hits against you have 25% reduced Critical Damage Bonus",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    {
      label: "Unbreakable (50% reduced Armour Break taken -> defensive benefit)",
      raw: "50% reduced Armour Break taken",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    // Previously missed drawbacks
    {
      label: "Core of the Guardian / Apostle of Decay (reduced maximum Energy Shield -> drawback)",
      raw: "20% reduced maximum Energy Shield",
      expectedDomain: "drawback",
      expectedDrawback: true,
      expectOffensiveEffects: false,
    },
    // Defensive enemy/self protections that must NEVER be marked as drawbacks
    {
      label: "Pin their Motivation (Enemies Pinned by you cannot deal Critical Hits -> defensive)",
      raw: "Enemies Pinned by you cannot deal Critical Hits",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    {
      label: "Staunch Deflection (Deflected Hits cannot inflict Bleeding on you -> defensive)",
      raw: "Deflected Hits cannot inflict Bleeding on you",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    {
      label: "Bulwark (Take 30% less Damage from Hits while Dodge Rolling -> defensive)",
      raw: "Take 30% less Damage from Hits while Dodge Rolling",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
    {
      label: "Fated End (Targets Cursed by you have 50% reduced Life Regeneration Rate -> defensive)",
      raw: "Targets Cursed by you have 50% reduced Life Regeneration Rate",
      expectedDomain: "defensive",
      expectedDrawback: false,
      expectOffensiveEffects: false,
    },
  ])("$label", ({ raw, expectedDomain, expectedDrawback, expectOffensiveEffects }) => {
    const parsed = parsePassiveStatLine(raw, 0, wolfContext);
    expect(parsed.domain).toBe(expectedDomain);
    expect(parsed.isDrawback).toBe(expectedDrawback);
    if (expectOffensiveEffects) {
      expect(parsed.offensiveEffects.length).toBeGreaterThan(0);
    } else {
      expect(parsed.offensiveEffects).toHaveLength(0);
    }
  });
});

describe("drawbacks (#259)", () => {
  const context = buildPassiveConditionContext(REFERENCE_WOLF_BUILD, realCatalog, treeIndex);
  // Without PoB2's reading only the text patterns are left. Both have to agree.
  const textOnly = { ...context, statEffects: undefined };

  it.each([
    ["Never deal Critical Hits", true],
    ["-10% to all Elemental Resistances", true],
    ["You have no Spirit", true],
    ["Energy Shield does not Recharge", true],
    ["You deal no Damage over Time", true],
    ["50% reduced bonuses gained from Equipped Focus", true],
    ["No inherent Mana Regeneration", true],
    ["30% less effects of Rage", true],
    ["10% reduced Flask Charges used", false],
    ["4% reduced Flask Charges used from Mana Flasks", false],
    ["Enemies you Curse are Hindered, with 15% reduced Movement Speed", false],
    ["-1 second to base Energy Shield Recharge delay", false],
  ])("%s: %s", (raw, expected) => {
    for (const lineContext of [context, textOnly]) {
      const line = parsePassiveStatLine(raw, 0, lineContext);
      expect(line.isDrawback).toBe(expected);
      if (expected) expect(line).toMatchObject({ domain: "drawback", offensiveEffects: [] });
    }
  });

  it("does not recommend a passive for what it takes away", () => {
    // Its other lines do not help this build, "You deal no Damage over Time" hurts it.
    const withering = treeIndex.dataset.nodes.find(
      ({ name }) => name === "Withering Disintegration",
    )!;
    const { fits } = assessPassives({
      tree: treeIndex,
      catalog: realCatalog,
      buildPlan: {
        ...REFERENCE_WOLF_BUILD,
        skillSlots: [{ id: "a", role: "payoff", skillId: "EssenceDrain", variants: [] }],
      },
    });
    expect(fits.get(withering.id)?.benefits ?? []).toEqual([]);
  });
});

describe("lines of ascendancy notables (#319)", () => {
  const context = buildPassiveConditionContext(REFERENCE_WOLF_BUILD, realCatalog, treeIndex);
  const kinds = (raw: string) =>
    parsePassiveStatLine(raw, 0, context).offensiveEffects.map(({ kind }) => kind);

  it("does not take leech for damage", () => {
    expect(kinds("20% of Spell Damage Leeched as Life")).toEqual([]);
    expect(kinds("20% increased Spell Damage")).toEqual(["spellDamage"]);
  });

  it("reads the attribute that a gem has to require", () => {
    expect(
      parsePassiveStatLine("+2 to Level of all Skills with a Strength requirement", 0, context)
        .offensiveEffects,
    ).toEqual([expect.objectContaining({ kind: "skillLevel", requiredAttribute: "str" })]);
  });

  it("knows that not every target is close enough", () => {
    const line = (suffix: string) =>
      parsePassiveStatLine(
        `Projectiles deal 20% more Hit damage${suffix}`,
        0,
        context,
      );
    expect(JSON.stringify(line(" to targets in the first 3.5 metres of their movement"))).toContain(
      "situational",
    );
    expect(JSON.stringify(line(""))).not.toContain("situational");
  });
});

describe("passive-fit (real PoE 2 1.0 tree.json & catalog)", () => {
  it("ranks Spirit of the Wolf, Swift Claw, and Perpetual Freeze in the top 15 of their respective groups (and reports exact ranks)", () => {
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

    const flatScoreIds = getRankedActiveNodeIds(result.fits);
    const groupedFlatIds = result.groups.flatMap((g) => g.nodeIds);

    const reportRank = (id: number, list: readonly number[]) => {
      const idx = list.indexOf(id);
      return idx >= 0 ? idx + 1 : -1;
    };

    console.info(
      `[passive-fit] Ranks — Spirit of the Wolf (3348): score=#${reportRank(3348, flatScoreIds)}, grouped=#${reportRank(3348, groupedFlatIds)}, multiSkill=#${reportRank(3348, multiSkill!.nodeIds)} | ` +
        `Swift Claw (32353): score=#${reportRank(32353, flatScoreIds)}, grouped=#${reportRank(32353, groupedFlatIds)}, multiSkill=#${reportRank(32353, multiSkill!.nodeIds)} | ` +
        `Perpetual Freeze (2863): score=#${reportRank(2863, flatScoreIds)}, grouped=#${reportRank(2863, groupedFlatIds)}, freezeCombo=#${reportRank(2863, freezeCombo!.nodeIds)}`,
    );

    // Unified definition: all three stand in the first 15 of the grouped output (and top 3 of their own group)
    const groupedTop15 = groupedFlatIds.slice(0, 15);
    expect(groupedTop15).toContain(3348);
    expect(groupedTop15).toContain(32353);
    expect(groupedTop15).toContain(2863);
    expect(multiSkill!.nodeIds.slice(0, 15)).toContain(3348);
    expect(multiSkill!.nodeIds.slice(0, 15)).toContain(32353);
    expect(freezeCombo!.nodeIds.slice(0, 15)).toContain(2863);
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

  it("classifies Wolf's Claw and Recently/past-seconds notables as situational (not demoted to wouldFit)", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const situationalNotables: readonly [string, number][] = [
      ["Wolf's Claw", 57921],
      ["Echoing Frost", 5257],
      ["Blessing of the Moon", 48925],
      ["Moment of Truth", 17548],
      ["Unyielding", 10774],
    ];

    for (const [name, nodeId] of situationalNotables) {
      const fit = result.fits.get(nodeId);
      expect(fit?.status, `${name} (${nodeId})`).toBe("situational");
      expect(
        fit?.conditions.some(
          (c) => c.kind === "timeWindow" && c.state === "situational",
        ),
        `${name} (${nodeId}) timeWindow condition`,
      ).toBe(true);
    }

    // Finish the Job (61601): has both an open clause ("against high alert enemies")
    // and a situational clause ("against enemies that are on low life"), each with a displayable value
    const finishTheJob = result.fits.get(61601);
    expect(finishTheJob?.status).toBe("situational");
    const openCond = finishTheJob?.conditions.find((c) => c.state === "open");
    const sitCond = finishTheJob?.conditions.find(
      (c) => c.state === "situational",
    );
    expect(openCond?.value).toBeTruthy();
    expect(sitCond?.value).toBeTruthy();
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

  it("never classifies notables with unknown or unmet conditions as fits, and enforces non-empty conditions on conditional benefit lines", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    const mustNotBeFits: readonly [string, number][] = [
      ["Throne of Blades", 53600],
      ["Hunter", 48617],
      ["Finality", 51867],
      ["Dispatch Foes", 58939],
      ["Frostwalker", 48699],
      ["Sitting Duck", 12906],
      ["Incendiary", 62310],
      ["Silent Steps", 13724],
    ];

    for (const [name, nodeId] of mustNotBeFits) {
      const fit = result.fits.get(nodeId);
      expect(fit, `${name} (${nodeId})`).toBeDefined();
      expect(fit?.status, `${name} (${nodeId}) must not be fits`).not.toBe(
        "fits",
      );
    }

    // Tree-wide invariant: no benefiting stat line containing a conditional clause may have empty conditions
    const clauseRe = /\b(?:while|if|when|against|after|during|per|for\s+(?:each|every))\b/i;
    const benignNonConditionalRe = /\bper\s+second\b/i;
    const wolfCtx = buildPassiveConditionContext(
      REFERENCE_WOLF_BUILD,
      realCatalog,
      treeIndex,
    );

    const violations: string[] = [];
    for (const fit of result.fits.values()) {
      if (fit.benefits.length === 0) continue;
      const node = treeIndex.getNodeById(fit.nodeId);
      if (!node) continue;
      const benefitLineIndices = new Set(fit.benefits.map((b) => b.statIndex));
      for (const statIndex of benefitLineIndices) {
        const stat = node.stats[statIndex];
        if (!stat) continue;
        const stripped = stat.replace(benignNonConditionalRe, " ");
        if (!clauseRe.test(stripped)) continue;
        const parsed = parsePassiveStatLine(stat, statIndex, wolfCtx);
        if (parsed.conditions.length === 0) {
          violations.push(`${node.id} ${node.name}: "${stat}"`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("enforces skill-type and melee scope constraints (Roil and Greatsword)", () => {
    const wolfResult = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });
    const bowResult = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_BOW_BUILD,
      catalog: realCatalog,
    });

    // Roil (60269): line 0 = "10% reduced Spell Area Damage" (drawback), line 1 = "Spell Skills have 25% increased Area of Effect"
    // Must give zero benefits to pure Attack slots in both Wolf and Bow builds
    const roilWolf = wolfResult.fits.get(60269);
    expect(roilWolf?.benefits).toHaveLength(0);
    expect(roilWolf?.drawbacks).toContain(0);

    const roilBow = bowResult.fits.get(60269);
    expect(
      roilBow?.benefits.some(
        (b) => b.skillId === "LightningArrow" || b.skillId === "LightningRod",
      ),
    ).toBe(false);

    // Greatsword (10048), Shockwaves (1087), Press the Advantage (45013): Two Handed Melee Weapons -> must NOT fit Bow Ranger
    for (const [name, id] of [
      ["Greatsword", 10048],
      ["Shockwaves", 1087],
      ["Press the Advantage", 45013],
    ] as const) {
      const fit = bowResult.fits.get(id);
      expect(fit?.status, `${name} on Bow build`).not.toBe("fits");
      expect(fit?.status, `${name} on Bow build`).not.toBe("situational");
    }
  });

  it("collects matchedGoals only from effective benefiting lines (Left Hand of Darkness has no Physical)", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });

    // Left Hand of Darkness (19644): line 0 = Attacks Gain Chaos, line 1 = Minions Physical Damage Reduction
    const leftHand = result.fits.get(19644);
    expect(leftHand).toBeDefined();
    expect(leftHand?.matchedGoals).not.toContain("Physical");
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

  it("swaps relative order of a Cold notable vs an equal-weight Physical notable when primaryDamage switches", () => {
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

    // Dangerous Blossom (7128): "Gain 10% of Damage as Extra Physical Damage" (weight 8, Physical)
    // Wild Storm (7809): "Gain 4% of Damage as Extra Lightning Damage", "Gain 4% of Damage as Extra Cold Damage" (weight 8, Cold)
    const physOrder = getRankedActiveNodeIds(physicalResult.fits);
    const coldOrder = getRankedActiveNodeIds(coldResult.fits);

    expect(physOrder.indexOf(7128)).toBeLessThan(physOrder.indexOf(7809));
    expect(coldOrder.indexOf(7809)).toBeLessThan(coldOrder.indexOf(7128));
  });

  it("incorporates active support variant mechanics into combo detection and notable benefits", () => {
    // Baseline Wolf build has no ArmourBreak producer
    const baseline = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_WOLF_BUILD,
      catalog: realCatalog,
    });
    // Breakage (21453): "Break 60% increased Armour", "10% chance to Defend with 200% of Armour"
    expect(baseline.fits.get(21453)?.benefits).toHaveLength(0);

    // Socket ArmourBreakSupportTwo ("Armour Break II", addsProduces: ["ArmourBreak", "EnduranceCharge"]) into Lunar Assault
    const withArmourBreakSupport = {
      ...REFERENCE_WOLF_BUILD,
      skillSlots: REFERENCE_WOLF_BUILD.skillSlots.map((slot) =>
        slot.id === "slot-lunar-assault"
          ? {
              ...slot,
              activeVariantId: "var-ab",
              variants: [
                {
                  id: "var-ab",
                  name: "Armour Break Setup",
                  supportIds: ["ArmourBreakSupportTwo"],
                },
              ],
            }
          : slot,
      ),
    };

    const withSupport = assessPassives({
      tree: treeIndex,
      buildPlan: withArmourBreakSupport,
      catalog: realCatalog,
    });

    const breakageFit = withSupport.fits.get(21453);
    expect(breakageFit?.status).toBe("fits");
    expect(
      breakageFit?.benefits.some(
        (b) => b.slotId === "slot-lunar-assault" && b.role === "enables",
      ),
    ).toBe(true);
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
    // Only entries by hand that do not depend on skills, e.g. Iron Reflexes (#272).
    for (const nodeId of result.wouldFit) {
      const entry = realTree.curatedPassives!.find((curated) => curated.nodeId === nodeId)!;
      expect(entry.requires ?? entry.helps?.skills, entry.name).toBeUndefined();
    }
    for (const fit of result.fits.values()) {
      expect(fit.status).not.toBe("fits");
      expect(fit.status).not.toBe("situational");
      expect(fit.benefits).toHaveLength(0);
    }
  });

  it("generalizes cleanly to a non-shapeshift Bow Ranger build with concrete positive and negative checks", () => {
    const result = assessPassives({
      tree: treeIndex,
      buildPlan: REFERENCE_BOW_BUILD,
      catalog: realCatalog,
    });

    expect(result.groups.length).toBeGreaterThan(0);

    // Wolf shapeshift notables must be wouldFit (missing form)
    const spiritOfWolf = result.fits.get(3348);
    expect(spiritOfWolf?.status).toBe("wouldFit");
    expect(
      spiritOfWolf?.conditions.some(
        (c) => c.kind === "form" && c.state === "missing",
      ),
    ).toBe(true);

    // Two-Handed Melee weapon notable Greatsword must NOT fit Bow Ranger
    expect(result.fits.get(10048)?.status).not.toBe("fits");
    expect(result.fits.get(10048)?.status).not.toBe("situational");

    // Concrete Bow/Lightning/Projectile notables fit and appear in top results
    const top20Ids = getRankedActiveNodeIds(result.fits).slice(0, 20);
    const top20Nodes = top20Ids.map((id) => treeIndex.getNodeById(id)!);
    expect(
      top20Nodes.some((n) =>
        n.stats.some((s) => /\b(?:bow|quiver|lightning|projectile)\b/i.test(s)),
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

  it("reports the unknown notable ratio and evaluates the full tree without repeated work", () => {
    const assess = () =>
      assessPassives({
        tree: treeIndex,
        buildPlan: REFERENCE_WOLF_BUILD,
        catalog: realCatalog,
      });
    // The first run fills the caches, later ones in the app profit from them.
    const result = assess();
    const work = countWork(assess);

    let total = 0;
    let unknownCount = 0;
    for (const fit of result.fits.values()) {
      total += 1;
      if (fit.status === "unknown") unknownCount += 1;
    }
    const unknownPct = ((unknownCount / total) * 100).toFixed(2);
    const regexRunsPerNode = work.regexRuns / total;
    const listEntriesPerNode = work.listEntries / total;
    console.info(
      `[passive-fit] Evaluated ${total} main-tree notables/keystones | per node: ${regexRunsPerNode.toFixed(1)} regex runs, ${listEntriesPerNode.toFixed(1)} list entries | unknown: ${unknownCount}/${total} (${unknownPct}%)`,
    );

    expect(total).toBeGreaterThan(1000);
    // Twice the work of January 2027 (8 and 130). Reading every line anew takes about 350 regex runs.
    expect(regexRunsPerNode).toBeLessThan(16);
    expect(listEntriesPerNode).toBeLessThan(260);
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
