import type { PassiveNode } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import {
  collectPlannerStatLines,
  parseModCache,
  parseModNames,
} from "./parse-mod-cache.js";

const names = parseModNames(`
ModFlag.Attack =	 0x0000000000000001
ModFlag.Projectile = 0x0000000000000400
ModFlag.Bow =	 0x0000000200000000
ModFlag.WeaponMask = 0x0000000200000001
KeywordFlag.Cold =	 0x00000020
SkillType = {
	Attack = 1,
	Herald = 55,
}
`);

const parse = (rows: readonly string[], ...lines: string[]) =>
  parseModCache(rows.join("\n"), lines, names);

const row = (line: string, mods: string, rest = "nil") =>
  `c["${line}"]={${mods},${rest}}`;
const mod = (name: string, value: string | number, extra = "flags=0,keywordFlags=0") =>
  `{[1]={${extra},name="${name}",type="INC",value=${value}}}`;

describe("parseModCache (#269)", () => {
  it("keeps only requested lines that PoB2 interprets completely", () => {
    const rows = [
      row("full", mod("Life", 5)),
      row("not asked for", mod("Life", 5)),
      row("half", mod("Life", 5), '" if you feel like it "'),
      row("not at all", "nil", '"not at all "'),
      row("only spaces left", mod("Mana", -5), '"  "'),
    ];
    expect(
      parse(rows, "half", "only spaces left", "full", "not at all", "absent"),
    ).toEqual({
      full: [{ name: "Life", type: "INC", value: 5 }],
      "only spaces left": [{ name: "Mana", type: "INC", value: -5 }],
    });
  });

  it("lets the last entry of a key win", () => {
    const full = row("a", mod("Life", 5));
    const half = row("a", mod("Life", 5), '" rest "');
    expect(parse([full, row("a", mod("Mana", 7))], "a").a?.[0]?.name).toBe("Mana");
    expect(parse([full, half], "a")).toEqual({});
  });

  it("names flags beyond 32 bits and required skill types", () => {
    const result = parse(
      [
        row("flags", mod("Damage", 5, "flags=8589934593,keywordFlags=32")),
        row(
          "types",
          mod(
            "Damage",
            5,
            '[1]={skillType=55,type="SkillType"},[2]={neg=true,skillType=1,type="SkillType"},flags=0,keywordFlags=0',
          ),
        ),
      ],
      "flags",
      "types",
    );
    expect(result.flags?.[0]?.flags).toEqual(["Attack", "Bow", "Cold"]);
    expect(result.types?.[0]).toMatchObject({
      skillTypes: ["Herald"],
      excludedSkillTypes: ["Attack"],
    });
  });

  it("does not guess unknown flags or skill types", () => {
    expect(
      parse(
        [
          row("flag", mod("Damage", 5, "flags=4096,keywordFlags=0")),
          row("type", mod("Damage", 5, '[1]={skillType=9,type="SkillType"},flags=0')),
        ],
        "flag",
        "type",
      ),
    ).toEqual({});
  });

  it("tells who gets the effect", () => {
    const wrap = (name: string) =>
      `{[1]={flags=0,keywordFlags=0,name="${name}",type="LIST",value={mod=${mod("Damage", 9).slice(5, -1)}}}}`;
    const result = parse(
      [row("minions", wrap("MinionModifier")), row("enemies", wrap("EnemyModifier"))],
      "minions",
      "enemies",
    );
    expect(result.minions).toEqual([
      { name: "Damage", type: "INC", value: 9, actor: "minion" },
    ]);
    expect(result.enemies?.[0]?.actor).toBe("enemy");
  });

  it("keeps chance, damage type and amount of explosions (#326)", () => {
    const explode = (value: string) =>
      `{[1]={flags=0,keywordFlags=0,name="ExplodeMod",type="LIST",value={${value}}}}`;
    const result = parse(
      [
        row("fire", explode('amount=10,keyOfScaledMod="value",type="Fire",value=5')),
        row("unknown amount", explode('keyOfScaledMod="value",type="Fire",value=5')),
      ],
      "fire",
      "unknown amount",
    );
    expect(result).toEqual({
      fire: [
        { name: "ExplodeMod", type: "LIST", value: 5, keyword: "explode:fire", lifePercent: 10 },
      ],
    });
  });

  it("matches lines with quotes and sorts the result", () => {
    const rows = [row("b", mod("Life", 1)), row('a \\"x\\"', mod("Life", 1))];
    expect(Object.keys(parse(rows, "b", 'a "x"'))).toEqual(['a "x"', "b"]);
  });

  it("fails if the format changed", () => {
    expect(() => parse(["return {}"], "a")).toThrow(/no entries/);
    expect(() => parseModNames("")).toThrow(/Global\.lua/);
  });
});

describe("collectPlannerStatLines", () => {
  it("takes notables and keystones of the main tree and all ascendancy nodes with variants and options", () => {
    const node = (kind: string, stat: string, extra = {}) =>
      ({ kind, stats: [stat], ...extra }) as unknown as PassiveNode;
    expect([
      ...collectPlannerStatLines([
        node("notable", "a", { classVariants: { Druid: { stats: ["b"] } } }),
        node("keystone", "c"),
        node("small", "d"),
        node("ascendancy", "e", {
          classVariants: { "Abyssal Lich": { stats: ["f"] } },
          choices: [{ stats: ["g"] }],
        }),
      ]),
    ]).toEqual(["a", "b", "c", "e", "f", "g"]);
  });

  it("adds sentences over several lines, but never joins lines of their own (#326)", () => {
    const collect = (...stats: string[]) => [
      ...collectPlannerStatLines([{ kind: "notable", stats } as unknown as PassiveNode]),
    ];
    expect(collect("10% more", "of it", "Own line")).toEqual([
      "10% more",
      "of it",
      "Own line",
      "10% more of it",
    ]);
    expect(collect("Gains, up to", "50% more")).toContain("Gains, up to 50% more");
    expect(collect("One", "Two")).toEqual(["One", "Two"]);
    expect(collect("Spells:", "deal more", "cost less")).toEqual([
      "Spells:",
      "deal more",
      "cost less",
    ]);
  });
});
