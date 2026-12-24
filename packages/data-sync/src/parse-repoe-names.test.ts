import { describe, expect, it } from "vitest";
import { parseGermanGemNames, parseGermanNotableNames } from "./parse-repoe-names.js";

describe("German RePoE names", () => {
  it("prefers matching IDs and only falls back to unique primary effects", () => {
    const gem = (display_name: string, ...effects: string[]) => ({
      base_item: { display_name },
      grants_skills: effects,
    });
    const data = {
      first: gem("Eins", "shared", "secondary"),
      second: gem("Zwei", "shared"),
      other: gem("Drei", "primary"),
      blank: gem("  "),
    };
    const gems = [
      { gemId: "first", grantedEffectId: "shared" },
      { gemId: "second", grantedEffectId: "primary" },
      { gemId: "unknown", grantedEffectId: "shared" },
      { gemId: "extra", grantedEffectId: "secondary" },
      { gemId: "blank", grantedEffectId: "missing" },
    ];
    const expected = new Map([["first", "Eins"], ["second", "Drei"]]);
    const reversed = Object.fromEntries(Object.entries(data).reverse());
    for (const entries of [data, reversed]) {
      expect(parseGermanGemNames(JSON.stringify(entries), gems)).toEqual(expected);
    }
  });

  it("indexes only named notables by numeric node ID", () => {
    const passives = {
      12: { is_notable: true, name: "Effizientes Töten" },
      13: { is_notable: false, name: "Stärke" },
      14: { is_notable: true, name: " " },
    };
    expect(parseGermanNotableNames(JSON.stringify({ passives })))
      .toEqual(new Map([[12, "Effizientes Töten"]]));
  });
});
