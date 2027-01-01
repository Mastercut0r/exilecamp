import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import { REFERENCE_BOW_BUILD } from "./__fixtures__/reference-builds.js";
import { assessAscendancyNodes } from "./ascendancy-fit.js";
import { assessAscendancy } from "./ascendancy-suggestion.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const tree = buildPassiveTreeIndex(dataset);
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};
const idOf = (name: string) => catalog.skills.find((skill) => skill.name === name)!.id;

const makePlan = (skillNames: readonly string[], focusTags: readonly string[] = []): BuildPlan => ({
  ...REFERENCE_BOW_BUILD,
  focusTags: [...focusTags],
  skillSlots: skillNames.map((name) => ({
    id: name,
    role: "payoff" as const,
    skillId: idOf(name),
    variants: [],
  })),
});

function rate(
  ascendancyName: string,
  name: string,
  skillNames: readonly string[],
  focusTags?: readonly string[],
  index = tree,
) {
  const buildPlan = makePlan(skillNames, focusTags);
  return assessAscendancyNodes({ tree: index, buildPlan, catalog }, ascendancyName).find(
    ({ nodeId, choiceId }) => {
      const node = resolvePassiveNodeForClass(index.getNodeById(nodeId)!, ascendancyName);
      return (node.choices?.find(({ id }) => id === choiceId) ?? node).name === name;
    },
  )!;
}

describe("passives rated by hand (#323)", () => {
  it("go before the automatic rating", () => {
    const { curatedPassives: _none, ...automatic } = dataset;
    const without = rate(
      "Martial Artist",
      "Martial Master",
      ["Tempest Bell"],
      [],
      buildPassiveTreeIndex(automatic),
    );
    expect(without).toMatchObject({ status: "open", openStatIndexes: [0, 1] });
    expect(without).not.toHaveProperty("curated");

    const fit = rate("Martial Artist", "Martial Master", ["Tempest Bell"]);
    expect(fit).toMatchObject({ status: "fits", openStatIndexes: [] });
    expect(fit.offense.benefits.map(({ slotId }) => slotId)).toEqual(["Tempest Bell"]);
    expect(fit.curated?.fitsWhen.de).toBeTruthy();
  });

  it("name what the build lacks", () => {
    const fit = rate("Martial Artist", "Martial Master", ["Lightning Arrow"]);
    expect(fit.status).toBe("wouldFit");
    expect(fit.verdict.reasons).toEqual([
      { code: "verdict.unusedSkills", params: { topics: "skill.combo" } },
    ]);
    expect(rate("Lich", "Price of Power", ["Fireball"]).verdict.reasons).toEqual([
      { code: "verdict.needsMechanic", params: { topics: "mechanic.PowerCharge" } },
    ]);
  });

  it("fit only partly if they work at times", () => {
    const fit = rate("Spirit Walker", "Primal Bounty", ["Lightning Arrow"]);
    expect(fit.status).toBe("partial");
    expect(fit.offense.status).toBe("situational");
  });

  it("serve defensive goals of the profile", () => {
    const rateBarrier = (...goals: string[]) =>
      rate("Gemling Legionnaire", "Essence of Virtue", ["Lightning Arrow"], goals);
    expect(rateBarrier("Evasion")).toMatchObject({
      status: "fits",
      survival: { matchedGoals: ["Evasion"] },
    });
    expect(rateBarrier().status).toBe("partial");
  });

  it("serve goals with skills that the catalog does not have", () => {
    const rateFury = (...goals: string[]) =>
      rate("Disciple of Varashta", "Ruzhan's Fury", ["Fireball"], goals);
    expect(rateFury("Fire")).toMatchObject({
      status: "partial",
      offense: { matchedGoals: ["Fire"] },
    });
    expect(rateFury("Cold").status).toBe("wouldFit");
  });

  it("would fit if the benefit depends on equipment, and name the condition", () => {
    const fit = rate("Martial Artist", "Way of the Stonefist", ["Tempest Bell"]);
    expect(fit.status).toBe("wouldFit");
    expect(fit.curated?.fitsWhen.en).toContain("gloves");
    expect(fit.curated?.drawback?.en).toContain("base type");
  });

  it("leave lines open that the entry does not explain", () => {
    expect(rate("Spirit Walker", "Sacred Unity", ["Lightning Arrow"]).openStatIndexes).toEqual([
      1, 2,
    ]);
  });

  it("respect the weapon that a granted skill needs", () => {
    // The bell needs a melee weapon.
    const fit = rate("Martial Artist", "Hollow Resonance Technique", ["Lightning Arrow"]);
    expect(fit.status).toBe("wouldFit");
    expect(fit.grantedSkills[0]?.missing.weapons).toContain("Quarterstaff");
  });

  it("tell Lich and Abyssal Lich apart", () => {
    const skills = ["Bone Offering"];
    expect(rate("Abyssal Lich", "Unwilling Offering", skills).status).toBe("partial");
    expect(rate("Lich", "Blackened Heart", skills).curated?.needs?.en).toContain("Unholy Might");
  });

  it("claim nothing to be missing without skills", () => {
    const fit = rate("Lich", "Price of Power", []);
    expect(fit.status).toBe("wouldFit");
    expect(fit.verdict.reasons).toEqual([{ code: "verdict.noSkills", params: {} }]);
  });

  // #375
  it("are useful if nearly every build gains from them", () => {
    for (const name of ["Wisdom of the Maji", "Avatar of Evolution"]) {
      expect(rate("Shaman", name, ["Fireball"]).status).toBe("useful");
    }
    expect(rate("Shaman", "Avatar of Evolution", []).status).toBe("useful");
    // Only with a Totem.
    expect(rate("Warbringer", "Wooden Wall", ["Ancestral Warrior Totem"]).status).toBe("useful");
    expect(rate("Warbringer", "Wooden Wall", ["Fireball"]).status).toBe("wouldFit");
  });

  it("name the skills that need Spirit", () => {
    const spiritFor = (name: string, ascendancyName: string, skills: readonly string[]) =>
      rate(ascendancyName, name, skills).verdict.reasons.find(
        ({ code }) => code === "passive.spiritFor",
      )?.params.slotIds;
    const skills = ["Fireball", "Herald of Ice", "Skeletal Arsonist"];
    expect(rate("Shaman", "Sacred Flow", skills).status).toBe("fits");
    expect(spiritFor("Sacred Flow", "Shaman", skills)).toBe("Herald of Ice,Skeletal Arsonist");
    // "Persistent Buffs have 50% less Reservation"
    expect(spiritFor("A Solid Plan", "Tactician", skills)).toBe("Herald of Ice");
    // A third of the Life is a high price.
    expect(rate("Infernalist", "Beidat's Will", skills).status).toBe("partial");
    expect(rate("Shaman", "Sacred Flow", ["Fireball"]).status).toBe("wouldFit");
  });

  it("only help persistent Meta Skills if they say so", () => {
    const rateSprings = (...skills: string[]) =>
      rate("Invoker", "The Soul Springs Eternal", skills).status;
    expect(rateSprings("Cast on Critical")).toBe("fits");
    // Pounce is a Meta Skill, but reserves nothing.
    expect(rateSprings("Pounce", "Herald of Ice")).toBe("wouldFit");
  });

  it("can keep the automatic rating and explain it", () => {
    const { curatedPassives: _none, ...automatic } = dataset;
    const without = buildPassiveTreeIndex(automatic);
    const skills = ["Lightning Arrow"];
    const fit = rate("Invoker", "I am the Thunder...", skills);
    const own = rate("Invoker", "I am the Thunder...", skills, [], without);
    expect(fit.status).toBe("fits");
    expect(fit.offense).toEqual(own.offense);
    expect(own.verdict.reasons.map(({ code }) => code)).toContain("verdict.openLines");
    expect(fit.verdict.reasons.map(({ code }) => code)).not.toContain("verdict.openLines");
    expect(fit.openStatIndexes).toEqual([]);
    // What the automatic rating rules out stays ruled out.
    expect(rate("Titan", "Earthbreaker", ["Lightning Arrow"]).status).toBe("noFit");
    // Unless the entry knows better: it breaks Armour by itself, no skill has to.
    expect(rate("Warbringer", "Anvil's Weight", ["Lightning Arrow"]).status).toBe("partial");
  });

  it.each([
    ["spells", ["Fireball", "Herald of Ice"]],
    ["attacks", ["Lightning Arrow", "Earthquake"]],
    ["minions and totems", ["Skeletal Arsonist", "Ancestral Warrior Totem"]],
    ["no damage", ["Despair"]],
    ["no skills", []],
  ])("leave no notable of any ascendancy without an answer: %s", (_name, skills) => {
    const unrated = [
      "verdict.dependsOn",
      "verdict.openLines",
      "verdict.unratedUtility",
      "verdict.usableTopics",
    ];
    const names = dataset.classes.flatMap(({ ascendancies }) => ascendancies);
    expect(names.length).toBeGreaterThan(20);
    for (const ascendancyName of names.map((entry) =>
      typeof entry === "string" ? entry : (entry as { name: string }).name,
    )) {
      const fits = assessAscendancyNodes(
        { tree, buildPlan: makePlan(skills), catalog },
        ascendancyName,
      );
      for (const { nodeId, status, verdict, curated } of fits) {
        const where = `${ascendancyName}: ${tree.getNodeById(nodeId)!.name}`;
        expect(status, where).not.toBe("open");
        // Nodes without a use show their lines anyway.
        const codes = verdict.reasons
          .map(({ code }) => code)
          .filter((code) => status !== "noFit" || code !== "verdict.openLines");
        expect(codes.filter((code) => unrated.includes(code)), where).toEqual([]);
        if (!curated) expect(codes, where).not.toContain("verdict.unknown");
      }
    }
  });

  it("does not call an ascendancy notable useful for a general stat alone (#271)", () => {
    // Ignites, Cooldowns and, next to them, Movement Speed.
    const fit = rate("Master at Arms", "Weapon Mastery: Pinpoint", ["Ember Fusillade"]);
    expect(fit.status).toBe("wouldFit");
  });

  it("count for the comparison of ascendancies", () => {
    const { support, score } = assessAscendancy(
      { tree, buildPlan: makePlan(["Tempest Bell"]), catalog },
      "Martial Artist",
    );
    expect(score).toBeGreaterThan(0);
    expect(support.slotIds).toEqual(["Tempest Bell"]);
  });

  // #336
  it.each([
    ["Stormweaver", "Multiplying Squalls", "Orb of Storms", "Arc"],
    ["Stormweaver", "Storm's Recollection", "Frost Bomb", "Fireball"],
    ["Chronomancer", "Now and Again", "Fireball", "Incinerate"],
    ["Chronomancer", "Unbound Encore", "Frost Bomb", "Spark"],
    ["Titan", "Mountain Splitter", "Earthquake", "Lightning Arrow"],
  ])("%s: %s helps %s, but not %s", (ascendancyName, name, helped, other) => {
    const fit = rate(ascendancyName, name, [helped, other]);
    expect(fit.offense.benefits.map(({ slotId }) => slotId)).toEqual([helped]);
    expect(rate(ascendancyName, name, [other]).status).toBe("wouldFit");
  });

  it("need an Elemental Skill for a higher Limit of Elemental Skills", () => {
    // Bone Cage and other Physical Spells can have a Limit too.
    const physical = catalog.skills.find(
      ({ skillTypes, tags, secondarySkills }) =>
        skillTypes.includes("Limit") &&
        !secondarySkills?.length &&
        !["Fire", "Cold", "Lightning"].some(
          (type) => skillTypes.includes(type) || tags.includes(type.toLowerCase()),
        ),
    )!;
    expect(rate("Stormweaver", "Multiplying Squalls", [physical.name]).status).toBe("wouldFit");
  });

  it("rate each option of a notable by itself", () => {
    const rateBanner = (name: string) =>
      rate("Knight", name, ["War Banner", "Boneshatter"]).status;
    expect(rateBanner("Bannerlord of the Vaal")).toBe("partial");
    expect(rateBanner("Bannerlord of the Karui")).toBe("wouldFit");
    expect(rateBanner("Bannerlord of the Ezomyte")).toBe("wouldFit");
  });

  // #341
  it.each([
    ["Assassin", "Dark Fortune", ["Into The Shadows", "Lightning Arrow"], ["Lightning Arrow"], "skill.stealth"],
    ["Infiltrator", "Target: Maligaro's Workshop", ["Whirling Blades"], ["Whirling Blades"], "skill.impale"],
    ["Infiltrator", "Maligaro's Perfection", ["Bonestorm"], ["Bonestorm"], "skill.impale"],
    ["Infiltrator", "Leave No Trace", ["Gas Arrow", "Fireball"], ["Gas Arrow"], "skill.detonatable"],
  ])("%s: %s fits partly with the right skills", (ascendancyName, name, skills, helped, topic) => {
    const fit = rate(ascendancyName, name, skills);
    expect(fit.status).toBe("partial");
    expect(fit.offense.benefits.map(({ slotId }) => slotId)).toEqual(helped);

    const without = rate(ascendancyName, name, ["Lightning Arrow", "Fireball"]);
    expect(without.status).toBe("wouldFit");
    expect(without.verdict.reasons[0]?.params.topics).toBe(topic);
  });

  it("need something that detonates", () => {
    const fit = rate("Infiltrator", "Leave No Trace", ["Stormblast Bolts"]);
    expect(fit.status).toBe("wouldFit");
    expect(fit.verdict.reasons[0]?.params.topics).toBe("skill.detonator,damage.Fire");
  });

  it("have a text of their own for options with the same name", () => {
    const plan = { tree, buildPlan: makePlan(["Fireball"]), catalog };
    const forge = assessAscendancyNodes(plan, "Infiltrator").filter(
      ({ nodeId }) => tree.getNodeById(nodeId)!.name === "Target: Cadigan's Forge",
    );
    expect(forge).toHaveLength(4);
    expect(new Set(forge.map(({ curated }) => curated?.fitsWhen.en)).size).toBe(4);
    for (const { curated, grantedSkills } of forge) {
      expect(curated?.sources).toContain(`skill:${grantedSkills[0]?.skillId}`);
    }
  });
});
