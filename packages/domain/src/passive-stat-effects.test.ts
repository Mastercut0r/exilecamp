import { describe, expect, it } from "vitest";
import rawSkillsData from "../../../data/generated/skills.json";
import rawSupportsData from "../../../data/generated/supports.json";
import rawTreeData from "../../../data/generated/tree.json";
import {
  REFERENCE_BOW_BUILD,
  REFERENCE_WOLF_BUILD,
} from "./__fixtures__/reference-builds.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-graph.js";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
  PassiveStatEffect,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  assessPassives,
  buildPassiveConditionContext,
  parsePassiveStatLine,
} from "./passive-fit.js";
import { readPassiveStatEffects } from "./passive-stat-effects.js";
import {
  assessSurvival,
  extractSurvivalPillarsFromLine,
} from "./passive-survival.js";
import { createPassiveVerdicts } from "./passive-verdict.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};

const effect = (
  name: string,
  value: number | boolean = 10,
  extra: Partial<PassiveStatEffect> = {},
): PassiveStatEffect => ({
  name,
  type: typeof value === "boolean" ? "FLAG" : "INC",
  value,
  ...extra,
});

/** Rates a build with a tree whose lines PoB2 interprets as given. */
function rate(
  statEffects: GeneratedTreeDataset["statEffects"],
  buildPlan: BuildPlan = REFERENCE_WOLF_BUILD,
) {
  const tree = buildPassiveTreeIndex({ ...dataset, statEffects });
  const input = { tree, buildPlan, catalog };
  const context = buildPassiveConditionContext(buildPlan, catalog, tree);
  const { fits } = assessPassives(input);
  const survival = assessSurvival(input).fits;
  const getVerdict = createPassiveVerdicts({ ...input, fits, survival });
  const idOf = (name: string) =>
    dataset.nodes.find((n) => n.name === name && !n.ascendancyName)!.id;
  return {
    line: (raw: string) => parsePassiveStatLine(raw, 0, context),
    verdict: (name: string) => getVerdict(idOf(name))!,
    fit: (name: string) => fits.get(idOf(name))!,
    survival: (name: string) => survival.get(idOf(name))!,
  };
}

describe("readPassiveStatEffects (#269)", () => {
  it("stays open if a single effect has no meaning", () => {
    expect(readPassiveStatEffects([effect("SomethingNew")])).toBeUndefined();
    expect(
      readPassiveStatEffects([effect("Life"), effect("SomethingNew")]),
    ).toBeUndefined();
    // Known name, but not with this modifier type
    expect(
      readPassiveStatEffects([effect("Life", 10, { type: "OVERRIDE" })]),
    ).toBeUndefined();
    // Known name, but only for one skill or for thorns
    expect(
      readPassiveStatEffects([effect("Damage", 10, { skillName: "Spark" })]),
    ).toBeUndefined();
    expect(
      readPassiveStatEffects([effect("Damage", 10, { flags: ["Thorns"] })]),
    ).toBeUndefined();
  });

  it.each([
    ["less life", effect("Life", -10), true],
    ["more life", effect("Life", 10), false],
    ["less damage taken", effect("DamageTaken", -10), false],
    ["more damage taken", effect("DamageTaken", 10), true],
    ["no energy shield recharge", effect("NoEnergyShieldRecharge", true), true],
    // Shorter is not always worse
    ["shorter duration", effect("Duration", -10), false],
  ])("%s: tells benefits from drawbacks", (_label, entry, isDrawback) => {
    expect(readPassiveStatEffects([entry])!.isDrawback).toBe(isDrawback);
  });

  it("is no drawback if something else in the line helps", () => {
    const reading = readPassiveStatEffects([effect("Life", -10), effect("Armour")])!;
    expect(reading.isDrawback).toBe(false);
    expect(reading.pillars).toEqual(["armour"]);
  });

  it.each([
    [effect("Damage"), "genericDamage"],
    [effect("Damage", 10, { flags: ["Spell"] }), "spellDamage"],
    [effect("Damage", 10, { flags: ["Attack", "Area"] }), "attackAreaDamage"],
    [effect("Damage", 10, { skillTypes: ["Herald"] }), "herald"],
    [effect("Speed", 10, { flags: ["Attack"] }), "attackSpeed"],
    [effect("DamageTaken", 10, { actor: "enemy" }), "genericDamage"],
  ])("resolves the flags of %j", (entry, kind) => {
    expect(readPassiveStatEffects([entry])!.offense).toEqual([{ kind }]);
  });

  it("reads four lists of shocking damage types as one effect on Shock (#319)", () => {
    const canShock = ["Physical", "Fire", "Cold", "Chaos"].map((type) =>
      effect(`${type}CanShock`, true),
    );
    expect(readPassiveStatEffects(canShock)!.offense).toMatchObject([{ mechanic: "Shock" }]);
    expect(readPassiveStatEffects(canShock.slice(1))).toBeUndefined();
  });

  it("tells limits that hurt from those that help (#319)", () => {
    const limit = (name: string) => readPassiveStatEffects([effect(name, 50, { type: "MAX" })])!;
    expect(limit("EvadeChanceMax").isDrawback).toBe(true);
    expect(limit("PhysicalDamageReductionMax").isDrawback).toBe(true);
    expect(readPassiveStatEffects([effect("BlockEffect", 15)])!.isDrawback).toBe(true);
    expect(
      readPassiveStatEffects([effect("InevitableCriticalHits", true)])!.offense,
    ).toEqual([{ kind: "crit" }]);
  });
});

describe("rating with the interpretation of PoB2 (#269)", () => {
  const real = rate(dataset.statEffects);
  const bow = rate(dataset.statEffects, REFERENCE_BOW_BUILD);
  const patternsOnly = rate(undefined);

  it("still reads lines without an interpretation through the patterns", () => {
    const raw = "10% increased maximum Life";
    for (const { line } of [patternsOnly, rate({ [raw]: [effect("SomethingNew")] })]) {
      expect(line(raw).known).toBeUndefined();
      expect(extractSurvivalPillarsFromLine(line(raw))).toEqual(["lifePool"]);
    }
  });

  it("never rejects a passive because a name is not mapped", () => {
    const raw = "Prevent +6% of Damage from Deflected Hits";
    expect(rate({ [raw]: [effect("SomethingNew")] }).verdict("Trained Deflection").verdict).toBe(
      "unknown",
    );
  });

  it("uses the same interpretation in suggestions and search", () => {
    // Not readable with patterns alone
    expect(patternsOnly.fit("Trick Shot").status).toBe("unknown");
    expect(patternsOnly.verdict("Trick Shot").verdict).toBe("unknown");
    expect(bow.fit("Trick Shot").status).toBe("fits");
    expect(bow.verdict("Trick Shot").verdict).toBe("fits");

    expect(bow.survival("Mental Perseverance").pillars).toEqual(["mitigation"]);
    expect(bow.verdict("Mental Perseverance").purpose.pillars).toEqual(["mitigation"]);
  });

  it("keeps the conditions of the text", () => {
    const { conditions, offensiveEffects } = real.line(
      "Enemies you Electrocute have 20% increased Damage taken",
    );
    expect(conditions).toMatchObject([{ kind: "state", value: "Electrocute" }]);
    expect(offensiveEffects).toContainEqual({ kind: "genericDamage" });
    expect(real.line("15% increased Bolt Speed").conditions).toMatchObject([
      { kind: "weapon", value: "Crossbow" },
    ]);
  });

  it("does not trust an interpretation that lost a limit", () => {
    const raw = "60% chance for Lightning Skills to Chain an additional time";
    const { line } = rate({
      [raw]: [effect("ChainChance", 60, { type: "BASE" })],
    });
    expect(line(raw).known).toBeUndefined();
    // Voltaic Mark counts as a buff in PoB2, but the enemy has it.
    expect(bow.fit("Flow of Time").benefits).toEqual([]);
  });

  it("does not credit skills with what only reaches others", () => {
    for (const name of ["Primed to Explode", "Trained Turrets", "Vocal Empowerment"]) {
      expect(bow.fit(name).benefits, name).toEqual([]);
    }
  });
});
