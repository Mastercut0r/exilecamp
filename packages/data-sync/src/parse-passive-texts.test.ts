import type { PassiveNode } from "@poe2-planner/domain";
import { describe, expect, it } from "vitest";
import {
  buildGermanStatTexts,
  findGermanCondition,
  keepExplainedTerms,
} from "./parse-passive-texts.js";

type Variant = readonly [text: string, condition?: object];

const toVariants = (variants: readonly Variant[]) =>
  variants.map(([string, condition = {}]) => ({
    string,
    condition: [condition],
    format: ["#"],
    index_handlers: [[]],
  }));
const entry = (id: string, language: string, ...variants: Variant[]) => ({
  ids: [id],
  [language]: toVariants(variants),
});
const source = (en: readonly object[], de: readonly object[]) => ({
  enJson: JSON.stringify(en),
  deJson: JSON.stringify(de),
});
const node = (stats: readonly string[], more: Partial<PassiveNode> = {}) =>
  ({ id: 1, name: "X", stats, ...more }) as Partial<PassiveNode> as PassiveNode;
const build = (
  nodes: readonly PassiveNode[],
  en: readonly object[],
  de: readonly object[],
) => buildGermanStatTexts(nodes, "{}", [source(en, de)]);

describe("buildGermanStatTexts (#207)", () => {
  const en = [
    entry("rage", "English", ["{0}% increased [Rage] while moving", { min: 1 }], [
      "{0}% reduced [Rage] while moving",
      { max: -1 },
    ]),
  ];
  const de = [
    entry("rage", "German", ["{0}% erhöhter [Rage|Rausch], während Ihr in Bewegung seid", { min: 1 }], [
      "{0}% verringerter [Rage|Rausch], während Ihr in Bewegung seid",
      { max: -1 },
    ]),
  ];

  it("takes the values of the line and the variant for the same case, and derives the condition", () => {
    expect(build([node(["12% reduced Rage while moving"])], en, de)).toEqual({
      "12% reduced Rage while moving":
        "12% verringerter [Rage|Rausch], während Ihr in Bewegung seid",
      "while moving": "während Ihr in Bewegung seid",
    });
  });

  it("covers class variants and options", () => {
    const line = (value: number) => `${value}% increased Rage while moving`;
    const texts = build(
      [
        node([], {
          classVariants: { Druid: { name: "A", stats: [line(1)] } },
          choices: [{ id: 1, name: "B", stats: [line(2)] }],
        } as Partial<PassiveNode>),
      ],
      en,
      de,
    );
    expect(Object.keys(texts)).toEqual([line(1), line(2), "while moving"]);
  });

  it("leaves a line out if the English text of the source differs", () => {
    expect(build([node(["12% increased Fury while moving"])], en, de)).toEqual({});
  });

  it("leaves a line out if the German text has other numbers, several versions, or other cases", () => {
    const stats = [node(["3% more for 6 seconds, up to 60%"])];
    const english = entry("a", "English", ["{0}% more for 6 seconds, up to 60%"]);
    const german = (text: string) => entry("a", "German", [text]);
    expect(build(stats, [english], [german("{0}% mehr für 6 Sekunden, bis zu 60%")])).not.toEqual({});
    expect(build(stats, [english], [german("{0}% mehr für 6 Sekunden, bis zu 100%")])).toEqual({});
    expect(
      build(stats, [english], [entry("a", "German", ["{0}% mehr, 6 und 60", { min: 9 }])]),
    ).toEqual({});
    expect(
      build(
        stats,
        [english, { ...english, ids: ["b"] }],
        [german("{0}% mehr, 6 und 60"), { ...german("{0}% weniger, 6 und 60"), ids: ["b"] }],
      ),
    ).toEqual({});
  });

  it("translates a sentence over several lines completely or not at all", () => {
    const english = [entry("a", "English", ["Deals {0} Damage\nif you moved"])];
    const stats = [node(["Deals 5 Damage", "if you moved"])];
    expect(
      build(stats, english, [entry("a", "German", ["Verursacht {0} Schaden\nwenn Ihr lauft"])]),
    ).toMatchObject({
      "Deals 5 Damage": "Verursacht 5 Schaden",
      "if you moved": "wenn Ihr lauft",
      "Deals 5 Damage if you moved": "Verursacht 5 Schaden wenn Ihr lauft",
    });
    expect(
      build(stats, english, [entry("a", "German", ["Verursacht {0} Schaden, wenn Ihr lauft"])]),
    ).toEqual({});
  });
});

describe("findGermanCondition (#207)", () => {
  it.each([
    ["while Surrounded", "5% mehr Schaden, während [Surrounded|umzingelt]", "während [Surrounded|umzingelt]"],
    ["while on Low Life", "5% mehr Schaden bei niedrigem Leben", "bei niedrigem Leben"],
    ["per 10 Strength", "1 Leben pro 10 Stärke", "pro 10 Stärke"],
    // The rest of the sentence follows, so this is more than the condition.
    ["on Kill", "50% Chance, bei Tötung Ansturm zu erhalten", undefined],
    ["against Marked Enemies", "Bei markierten Gegnern wird mehr Schaden verursacht", undefined],
    // Two conditions.
    ["while Readied", "Weniger Malus, wenn Ihr die Haltung benutzt, während Ihr in Bewegung seid", undefined],
    // Another number.
    ["per 10 Strength", "1 Leben pro 5 Stärke", undefined],
  ])("%s in “%s”", (condition, german, expected) => {
    expect(findGermanCondition(condition, german)).toBe(expected);
  });
});

describe("keepExplainedTerms (#207)", () => {
  it("keeps explained terms with the whole word and drops the others", () => {
    expect(keepExplainedTerms("[Rage|Rausch] und [Attack|Angriff]")).toBe(
      "[Rage|Rausch] und Angriff",
    );
    expect(keepExplainedTerms("[Freeze|Einfrierungs]aufbau")).toBe("[Freeze|Einfrierungsaufbau]");
  });
});
