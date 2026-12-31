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
  PassiveNode,
} from "./data-types.js";
import { buildPassiveTreeIndex } from "./notable-advisor.js";
import {
  createPassiveDamageGains,
  readIncreasedDamage,
} from "./passive-damage-gain.js";
import type { PassiveRoute } from "./passive-route.js";

const dataset = rawTreeData as unknown as GeneratedTreeDataset;
const catalog: ComboCatalog = {
  skills: (rawSkillsData as unknown as GeneratedSkillsDataset).skills,
  supports: (rawSupportsData as unknown as GeneratedSupportsDataset).supports,
};
const template = dataset.nodes.find((node) => node.kind === "small")!;
const NODE = 1;

const withSkills = (...skillIds: string[]): BuildPlan => ({
  ...REFERENCE_BOW_BUILD,
  skillSlots: skillIds.map((skillId) => ({
    id: skillId,
    role: "payoff",
    skillId,
    variants: [],
  })),
});
const withSkill = (skillId: string) => withSkills(skillId);
/** Arctic Howl freezes, but as a warcry it deals no damage worth rating. */
const shred = withSkills("WolfArcticHowl", "WolfShred");
const fireball = withSkill("Fireball");
const comet = withSkill("Comet");
const fallingThunder = withSkill("FallingThunder");

interface Setup {
  readonly build?: BuildPlan;
  /** Stat lines of the passive in question. */
  readonly own: readonly string[];
  /** Stat lines of the route, one node each. */
  readonly route?: readonly string[];
  readonly imported?: readonly string[];
  readonly isOnRoute?: boolean;
}

function measure({
  build = shred,
  own,
  route = [],
  imported = [],
  isOnRoute = false,
}: Setup) {
  const nodes: PassiveNode[] = [];
  const add = (id: number, stats: readonly string[]) => {
    const { classVariants: _none, ascendancyName: _main, ...plain } = template;
    nodes.push({ ...plain, id, name: `Node ${id}`, stats });
    return id;
  };
  add(NODE, own);
  const routeIds = route.map((line, index) => add(100 + index, [line]));
  const importedNodeIds = imported.map((line, index) => add(200 + index, [line]));
  const tree = buildPassiveTreeIndex({ ...dataset, nodes });
  const buildPlan = { ...build, meta: { ...build.meta, importedNodeIds } };
  const planned = {
    nodeIds: isOnRoute ? [NODE, ...routeIds] : routeIds,
  } as unknown as PassiveRoute;
  return createPassiveDamageGains({ tree, buildPlan, catalog, route: planned })(NODE);
}

const single = (setup: Setup) => {
  const gains = measure(setup);
  expect(gains).toHaveLength(1);
  return gains[0]!;
};
const LIFE = "10% increased maximum Life";
const BEAR = "50% increased Damage against Immobilised Enemies while Shapeshifted";

describe("readIncreasedDamage (#279)", () => {
  it("agrees with PoB2 on value and skills for every line both understand", () => {
    const scopeFlags = ["Attack", "Spell", "Melee", "Projectile", "Area"];
    let compared = 0;
    for (const [text, effects] of Object.entries(dataset.statEffects!)) {
      const line = readIncreasedDamage(text);
      if (!line || line === "unclear") continue;
      expect(effects, text).toHaveLength(1);
      const { name, type, value, actor, flags = [], skillTypes = [] } = effects[0]!;
      expect({ type, value, actor }, text).toEqual({
        type: "INC",
        value: line.value,
        actor: undefined,
      });
      expect(name, text).toBe(`${line.damageType ?? ""}Damage`);
      expect([...line.skillTypes], text).toEqual(skillTypes);
      const scopes = scopeFlags.filter((flag) =>
        (line.scopes as readonly string[]).includes(flag.toLowerCase()),
      );
      const known = scopeFlags.filter((flag) => flags.includes(flag));
      // PoB2 stores "with Bows" as a flag of the weapon, without "Attack".
      expect(line.weapon ? scopes.filter((s) => s !== "Attack") : scopes, text).toEqual(
        known,
      );
      compared += 1;
    }
    expect(compared).toBeGreaterThan(150);
  });

  it("understands every line of the tree that lowers the player's damage", () => {
    const lines = dataset.nodes.flatMap((node) => [
      ...node.stats,
      ...Object.values(node.classVariants ?? {}).flatMap(({ stats }) => stats ?? []),
    ]);
    const unclear = lines.filter(
      (line) => /\breduced\b/i.test(line) && readIncreasedDamage(line) === "unclear",
    );
    expect(unclear).toEqual([]);
  });

  it.each([
    "20% more Damage",
    "20% increased Critical Damage Bonus",
    "Gain 10% of Damage as Extra Cold Damage",
    "Damage Penetrates 10% Cold Resistance",
    "10% increased Attack Speed",
    "Minions deal 20% increased Damage",
    "Enemies you Mark take 10% increased Damage",
    "20% increased Chaos Damage over Time",
    "15% increased Stun Buildup with Melee Damage",
  ])("has no value for: %s", (line) => {
    expect(readIncreasedDamage(line)).toBeUndefined();
    expect(measure({ own: [line], route: ["20% increased Damage"] })).toEqual([]);
  });

  it.each([
    "2% increased Damage per 10 Strength",
    "10% increased Damage for each different Warcry you've used Recently",
    "Empowered Attacks deal 20% increased Damage",
    "10% increased Damage with Plant Skills",
  ])("is unclear about: %s", (line) => {
    expect(readIncreasedDamage(line)).toBe("unclear");
    // Neither as the only line nor next to a clear one, whose value alone would be too low.
    expect(measure({ own: [line], route: [LIFE] })).toEqual([]);
    expect(measure({ own: ["20% increased Damage", line], route: [LIFE] })).toEqual([]);
    // Left out of the sum, which only makes the bound higher.
    expect(single({ own: ["20% increased Damage"], route: [line] }).fromRoute).toBe(0);
  });
});

describe("createPassiveDamageGains (#279)", () => {
  it.each([
    [0, 50],
    [120, 23],
    [200, 17],
  ])("with %i%% from the route, +50%% adds at most %i%%", (fromRoute, percent) => {
    const gain = single({
      own: [BEAR],
      route: [LIFE, ...(fromRoute > 0 ? [`${fromRoute}% increased Attack Damage`] : [])],
    });
    expect(gain).toMatchObject({
      slotIds: ["WolfShred"],
      fromRoute,
      // Shred is only used in Wolf form, so "while Shapeshifted" is no condition.
      cases: [{ enemyStates: ["Immobilised"], clauses: [] }],
    });
    expect(Math.round(gain.percent)).toBe(percent);
  });

  it("adds up route and imported nodes, but never the passive itself", () => {
    const setup = {
      own: ["50% increased Damage"],
      route: ["10% increased Melee Damage", "15% increased Attack Damage"],
      imported: ["25% increased Damage while Shapeshifted"],
    };
    expect(single(setup).fromRoute).toBe(50);
    expect(single({ ...setup, isOnRoute: true })).toEqual(single(setup));
  });

  it("only counts what applies to the skill", () => {
    const route = [
      "10% increased Damage",
      "20% increased Spell Damage",
      "30% increased Projectile Damage",
      "40% increased Melee Damage",
      "50% increased Damage with Bows",
      "60% increased Damage with Two Handed Weapons",
    ];
    const own = ["20% increased Damage"];
    expect(single({ own, route }).fromRoute).toBe(110);
    expect(single({ own, route, build: fireball }).fromRoute).toBe(60);
    expect(
      single({ own, route, build: withSkill("LightningArrow") }).fromRoute,
    ).toBe(150);
    expect(measure({ own: ["20% increased Spell Damage"], route })).toEqual([]);
  });

  it("leaves out what may only apply to a part of the hit", () => {
    const own = ["20% increased Damage"];
    // The bolt itself is no area damage, and this skill has a melee hit and projectiles.
    expect(
      single({ own, route: ["30% increased Area Damage"], build: fireball }).fromRoute,
    ).toBe(0);
    expect(
      single({ own, route: ["30% increased Melee Damage"], build: fallingThunder }).fromRoute,
    ).toBe(0);
    expect(
      measure({ own: ["30% increased Melee Damage"], route: [LIFE], build: fallingThunder }),
    ).toEqual([]);
  });

  it("only counts bonuses to a damage type next to the same damage", () => {
    const route = ["40% increased Cold Damage", "30% increased Elemental Damage"];
    // Gear can add fire damage, so the cold bonus may not apply to the whole hit.
    expect(single({ own: ["20% increased Damage"], route, build: comet }).fromRoute).toBe(0);
    expect(
      single({ own: ["20% increased Cold Damage"], route, build: comet }).fromRoute,
    ).toBe(70);
    expect(
      single({ own: ["20% increased Elemental Damage"], route, build: comet }).fromRoute,
    ).toBe(30);
    // Lunar Assault converts only a part of its damage to cold.
    expect(
      measure({
        own: ["20% increased Cold Damage"],
        route,
        build: withSkill("LunarAssault"),
      }),
    ).toEqual([]);
  });

  it("counts bonuses with the same condition, or one that holds at the same time", () => {
    const route = [
      "10% increased Damage against Immobilised Enemies",
      "20% increased Damage with Hits against Frozen Enemies",
      "40% increased Attack Damage while Surrounded",
      "80% increased Attack Damage while moving",
    ];
    const fromRoute = (line: string) => single({ own: [line], route }).fromRoute;
    expect(fromRoute("20% increased Damage")).toBe(0);
    expect(fromRoute("20% increased Damage against Immobilised Enemies")).toBe(10);
    // Frozen enemies are always immobilised.
    expect(fromRoute("20% increased Damage with Hits against Frozen Enemies")).toBe(30);
    expect(fromRoute("20% increased Attack Damage while Surrounded")).toBe(40);
    expect(
      single({ own: ["20% increased Attack Damage while Surrounded"], route }).cases,
    ).toEqual([{ enemyStates: [], clauses: ["while Surrounded"] }]);
  });

  it("does not mix up conditions that only share a time window", () => {
    expect(
      single({
        own: ["20% increased Damage if you've Killed Recently"],
        route: ["30% increased Damage if you have Consumed a Corpse Recently"],
      }).fromRoute,
    ).toBe(0);
  });

  it("subtracts reduced damage, even if it is not certain to apply", () => {
    const own = ["35% increased Spell Damage"];
    const gain = single({ own, route: ["30% reduced Damage"], build: fireball });
    expect(gain.fromRoute).toBe(-30);
    expect(gain.percent).toBeCloseTo(50);
    expect(
      single({ own, route: ["10% reduced Spell Area Damage"], build: fireball }).fromRoute,
    ).toBe(-10);
    // The passive's own drawback
    expect(
      single({ own: [...own, "15% reduced Damage"], route: [LIFE], build: fireball }).percent,
    ).toBeCloseTo(20);
    expect(measure({ own: ["30% reduced Damage"], route: [LIFE] })).toEqual([]);
  });

  it("gives one result per condition of the passive, including its other lines", () => {
    const gains = measure({
      own: [
        "20% increased Attack Damage",
        "30% increased Damage with Hits against Frozen Enemies",
      ],
      route: ["100% increased Damage"],
    });
    expect(
      gains.map(({ percent, cases }) => ({ percent, cases })),
    ).toEqual([
      { percent: 10, cases: [{ enemyStates: [], clauses: [] }] },
      { percent: 25, cases: [{ enemyStates: ["Freeze"], clauses: [] }] },
    ]);
  });

  it("lists separate conditions with the same result as cases of one result", () => {
    // "Last Stand"
    const { percent, cases } = single({
      own: [
        "25% increased Attack Damage while Surrounded",
        "25% increased Attack Damage while on Low Life",
      ],
      route: ["25% increased Damage"],
    });
    expect(percent).toBe(20);
    expect(cases.map(({ clauses }) => clauses)).toEqual([
      ["while Surrounded"],
      ["while on Low Life"],
    ]);
  });

  it("shows nothing without a route, a hit, or the required condition", () => {
    const own = ["20% increased Damage"];
    expect(measure({ own })).toEqual([]);
    // Damage over time
    expect(measure({ own, route: [LIFE], build: withSkill("Contagion") })).toEqual([]);
    // Nothing in this build shapeshifts
    expect(measure({ own: [BEAR], route: [LIFE], build: fireball })).toEqual([]);
    // A talisman takes both hands
    expect(
      measure({ own: ["20% increased Attack Damage while Dual Wielding"], route: [LIFE] }),
    ).toEqual([]);
    // Lines of other passives still count for imported nodes alone.
    expect(single({ own, imported: ["25% increased Damage"] }).fromRoute).toBe(25);
  });

  it("groups skills with the same result", () => {
    const gains = measure({
      own: ["20% increased Melee Damage"],
      route: ["100% increased Damage"],
      build: REFERENCE_WOLF_BUILD,
    });
    expect(gains).toHaveLength(1);
    expect(gains[0]!.slotIds).toEqual([
      "slot-lunar-assault",
      "slot-shred",
      "slot-cross-slash",
      "slot-pounce",
    ]);
  });
});
