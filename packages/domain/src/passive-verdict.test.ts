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
import { assessPassives } from "./passive-fit.js";
import { assessSurvival } from "./passive-survival.js";
import {
  PASSIVE_VERDICTS,
  createPassiveVerdicts,
  normalizePassiveQuery,
  searchPassivesByName,
  type PassiveVerdict,
} from "./passive-verdict.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};
const mainNodes = dataset.nodes.filter(
  (node) =>
    !node.ascendancyName && (node.kind === "notable" || node.kind === "keystone"),
);

function judge(buildPlan: BuildPlan) {
  const input = { tree, buildPlan, catalog };
  const getVerdict = createPassiveVerdicts({
    ...input,
    fits: assessPassives(input).fits,
    survival: assessSurvival(input).fits,
  });
  return {
    getVerdict,
    byName: (name: string): PassiveVerdict =>
      getVerdict(mainNodes.find((node) => node.name === name)!.id)!,
    search: (query: string) =>
      searchPassivesByName(tree, buildPlan.meta.className, query, getVerdict),
  };
}

const wolf = judge(REFERENCE_WOLF_BUILD);
const bow = judge(REFERENCE_BOW_BUILD);
const noSkills = judge({ ...REFERENCE_WOLF_BUILD, skillSlots: [] });
const noGoals = judge({ ...REFERENCE_WOLF_BUILD, focusTags: [] });

const codes = ({ reasons }: PassiveVerdict) => reasons.map(({ code }) => code);
const paramsOf = ({ reasons }: PassiveVerdict, code: string) =>
  reasons.find((reason) => reason.code === code)?.params;
const nameOf = (nodeId: number) => tree.getNodeById(nodeId)!.name;

describe("createPassiveVerdicts", () => {
  it.each([
    // Offense
    ["wolf", wolf, "Spirit of the Wolf", "fits", ["passive.supportsSkills"]],
    ["bow", bow, "Quick Fingers", "fits", ["passive.supportsSkills"]],
    // A selected defensive goal
    ["wolf", wolf, "Defiance", "fits", ["survival.supportsPillar", "survival.matchesGoal"]],
    ["bow", bow, "Blur", "fits", ["survival.supportsPillar", "survival.matchesGoal"]],
    // Only at times
    ["wolf", wolf, "Voracious", "partial", ["passive.supportsSkills", "verdict.atTimes"]],
    // Good defence, but not a goal
    ["wolf", wolf, "Pure Energy", "partial", ["survival.supportsPillar", "verdict.notYourGoal"]],
    ["bow", bow, "Pure Energy", "partial", ["survival.supportsPillar", "verdict.notYourGoal"]],
    // Something is missing
    ["wolf", wolf, "Quick Fingers", "wouldFit", ["passive.missingCondition"]],
    ["bow", bow, "Swift Claw", "wouldFit", ["passive.missingCondition"]],
    ["wolf", wolf, "Fulmination", "wouldFit", ["verdict.needsMechanic"]],
    // Not for this build
    ["wolf", wolf, "Turn the Clock Forward", "noFit", ["verdict.unusedSkills"]],
    ["bow", bow, "Growing Swarm", "noFit", ["verdict.unusedSkills"]],
    // Not understood
    ["wolf", wolf, "Wellspring", "unknown", ["verdict.unknown"]],
    ["bow", bow, "Wellspring", "unknown", ["verdict.unknown"]],
  ] as const)("%s: judges %s as %s", (_build, { byName }, name, kind, expected) => {
    const verdict = byName(name);
    expect(verdict.verdict).toBe(kind);
    expect(codes(verdict)).toEqual(expect.arrayContaining([...expected]));
  });

  it("gives every notable and keystone exactly one verdict with a reason", () => {
    for (const { getVerdict } of [wolf, bow, noSkills, noGoals]) {
      for (const { id } of mainNodes) {
        const verdict = getVerdict(id)!;
        expect(PASSIVE_VERDICTS).toContain(verdict.verdict);
        expect(verdict.reasons.length).toBeGreaterThan(0);
        const names = verdict.reasons.filter(({ code }) =>
          code.startsWith("verdict.unused"),
        );
        // "Does not fit" always names what is missing.
        if (verdict.verdict === "noFit") expect(names.length).toBeGreaterThan(0);
        if (codes(verdict).includes("verdict.unknown")) {
          expect(verdict.verdict).toBe("unknown");
        }
      }
    }
  });

  it("judges only notables and keystones of the main tree", () => {
    const ascendancy = dataset.nodes.find((node) => node.ascendancyName)!;
    const small = dataset.nodes.find((node) => !mainNodes.includes(node) && !node.ascendancyName)!;
    expect(wolf.getVerdict(ascendancy.id)).toBeUndefined();
    expect(wolf.getVerdict(small.id)).toBeUndefined();
  });

  it("names what a passive boosts and the build lacks", () => {
    expect(paramsOf(bow.byName("Climate Change"), "verdict.unusedDamage")).toEqual({
      topics: "damage.Cold",
    });
    expect(paramsOf(bow.byName("Admonisher"), "verdict.unusedSkills")).toEqual({
      topics: "skill.warcry",
    });
  });

  it("does not claim a benefit for skills the effect does not reach", () => {
    // The rating credits the bow skills with these.
    for (const name of ["Urgent Call", "Bestial Rage"]) {
      expect(bow.byName(name).verdict).toBe("noFit");
    }
    expect(bow.byName("Primed to Explode").verdict).toBe("wouldFit");
    const slots = wolf.byName("Apocalypse").purpose.slotIds;
    expect(slots).toEqual(["slot-herald-of-ice"]);
  });

  it("never misses what only a further skill of a gem brings", () => {
    // Pounce summons wolves.
    const verdict = wolf.byName("Growing Swarm");
    expect(verdict.verdict).toBe("unknown");
    expect(codes(verdict)).toContain("verdict.usableTopics");
  });

  it("keeps the verdict and names a line it does not understand", () => {
    const verdict = wolf.byName("Constricting");
    expect(verdict.verdict).toBe("fits");
    expect(paramsOf(verdict, "verdict.openLines")).toEqual({
      lines: "Debuffs you inflict have 5% increased Slow Magnitude",
    });
  });

  it("states drawbacks and harmed goals next to any verdict", () => {
    const technique = bow.byName("Resolute Technique");
    expect(technique.verdict).toBe("fits");
    expect(technique.drawbackStatIndexes).toEqual([1]);
    expect(wolf.byName("Chaos Inoculation").conflictsWithGoals).toEqual(["Life"]);
    expect(noGoals.byName("Chaos Inoculation").conflictsWithGoals).toEqual([]);
  });

  it("gives both reasons when a passive helps offense and survival", () => {
    expect(codes(wolf.byName("Volcanic Skin"))).toEqual([
      "passive.supportsSkills",
      "survival.supportsPillar",
    ]);
  });

  it("explains locked passives", () => {
    const verdict = wolf.byName("Relinquish Your Life");
    expect(verdict.verdict).toBe("wouldFit");
    expect(paramsOf(verdict, "passive.missingCondition")).toMatchObject({
      kind: "ascendancy",
    });
  });

  it("never rejects anything while the build has no skills", () => {
    const verdicts = mainNodes.map(({ id }) => noSkills.getVerdict(id)!);
    expect(verdicts.map(({ verdict }) => verdict)).not.toContain("noFit");
    expect(codes(noSkills.byName("Spirit of the Wolf"))).toContain(
      "verdict.noSkills",
    );
    expect(noSkills.byName("Defiance").verdict).toBe("fits");
  });

  it("asks for a defensive goal instead of denying one", () => {
    const verdict = noGoals.byName("Pure Energy");
    expect(verdict.verdict).toBe("partial");
    expect(codes(verdict)).toContain("verdict.noGoals");
    expect(codes(verdict)).not.toContain("verdict.notYourGoal");
  });

  it("tells what a passive is for, even if it does not fit", () => {
    expect(bow.byName("Growing Swarm").purpose.topics).toEqual(["skill.minion"]);
    expect(bow.byName("Pure Energy").purpose.pillars).toEqual(["energyShield"]);
  });
});

describe("searchPassivesByName", () => {
  it("treats blank input as no search", () => {
    expect(normalizePassiveQuery("  \t ")).toBe("");
    expect(wolf.search("")).toEqual([]);
    expect(wolf.search("   ")).toEqual([]);
  });

  it("ignores case, extra spaces, and the kind of apostrophe", () => {
    const expected = wolf.search("Kaom's Blessing");
    expect(expected).toHaveLength(1);
    expect(wolf.search("  kaom’s   BLESSING ")).toEqual(expected);
  });

  it("finds German and English names", () => {
    const node = mainNodes.find(
      ({ name, localizedName }) =>
        localizedName?.de && localizedName.de !== name && name === "Defiance",
    )!;
    expect(wolf.search(node.localizedName!.de!)).toContain(node.id);
    expect(wolf.search("defiance")).toContain(node.id);
  });

  it("searches neither effects nor small or ascendancy passives", () => {
    expect(wolf.search("increased")).toEqual([]);
    const allowed = new Set(mainNodes.map(({ id }) => id));
    expect(wolf.search("a").every((id) => allowed.has(id))).toBe(true);
  });

  it("uses the name the own class sees", () => {
    expect(wolf.search("Natural Essence")).toEqual([5777]);
    expect(wolf.search("Deadly Swarm")).toEqual([]);
    expect(bow.search("Deadly Swarm")).toEqual([5777]);
  });

  it("lists exact names first, then beginnings, then the rest", () => {
    expect(nameOf(bow.search("blur")[0]!)).toBe("Blur");
    for (const query of ["sp", "storm", "st"]) {
      const names = bow.search(query).map((id) => {
        const node = tree.getNodeById(id)!;
        return [node.name, node.localizedName?.de ?? ""].some((name) =>
          name.toLowerCase().startsWith(query),
        );
      });
      expect(names.lastIndexOf(true)).toBeLessThan(
        names.includes(false) ? names.indexOf(false) : names.length,
      );
    }
  });

  it("shows both passives with the same name, the better verdict first", () => {
    for (const name of ["Devastation", "Strike True"]) {
      const ids = wolf.search(name).filter((id) => nameOf(id) === name);
      expect(ids).toHaveLength(2);
      const [first, second] = ids.map((id) =>
        PASSIVE_VERDICTS.indexOf(wolf.getVerdict(id)!.verdict),
      );
      expect(first! < second! || (first === second && ids[0]! < ids[1]!)).toBe(true);
    }
  });
});
