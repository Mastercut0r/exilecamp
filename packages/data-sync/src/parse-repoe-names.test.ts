import { describe, expect, it } from "vitest";
import {
  cleanSupportDescriptionText,
  parseGermanGemNames,
  parseGermanPassiveNames,
  parseGermanSkillNames,
  parseGermanSupportDescriptions,
} from "./parse-repoe-names.js";

describe("German RePoE names", () => {
  it("cleans PoE 2 support text markup and resolves German support descriptions", () => {
    expect(
      cleanSupportDescriptionText(
        "Unterstützt [Mark|Mal]-Fertigkeiten, wodurch diese bei ihrer ersten\n[MarkActivate|Aktivierung] nicht [Consume|verbraucht] werden.",
      ),
    ).toBe(
      "Unterstützt Mal-Fertigkeiten, wodurch diese bei ihrer ersten Aktivierung nicht verbraucht werden.",
    );
    expect(
      cleanSupportDescriptionText(
        "Kann keine Fertigkeiten unterstützen, die von Minion|Kreaturen] benutzt werden.",
      ),
    ).toBe("Kann keine Fertigkeiten unterstützen, die von Kreaturen benutzt werden.");

    const data = {
      first: {
        grants_skills: ["SupportEternalMarkPlayer"],
        support_text:
          "Unterstützt [Mark|Mal]-Fertigkeiten, wodurch diese bei ihrer ersten [MarkActivate|Aktivierung] nicht [Consume|verbraucht] werden.",
      },
      conflictA: {
        grants_skills: ["SharedEffect"],
        support_text: "Variante A",
      },
      conflictB: {
        grants_skills: ["SharedEffect"],
        support_text: "Variante B",
      },
    };
    const gems = [
      { gemId: "pobId", grantedEffectId: "SupportEternalMarkPlayer" },
      { gemId: "unknown", grantedEffectId: "SharedEffect" },
      { gemId: "conflictA", grantedEffectId: "SharedEffect" },
    ];
    expect(parseGermanSupportDescriptions(JSON.stringify(data), gems)).toEqual(
      new Map([
        [
          "pobId",
          "Unterstützt Mal-Fertigkeiten, wodurch diese bei ihrer ersten Aktivierung nicht verbraucht werden.",
        ],
        ["conflictA", "Variante A"],
      ]),
    );
  });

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

  it("indexes German skill names by effect ID without runtime placeholders", () => {
    const skill = (display_name: string | null) => ({ active_skill: { display_name } });
    const names = parseGermanSkillNames(JSON.stringify({
      WolfLunarBlessingBeamAttackPlayer: skill("Mondstrahl"),
      CommandPackleaderPlayer: skill("Befehligen: {0}"),
      Unnamed: skill(null),
      SomeSupport: { active_skill: null },
    }));
    expect(names).toEqual(new Map([
      ["WolfLunarBlessingBeamAttackPlayer", "Mondstrahl"],
      ["CommandPackleaderPlayer", "Befehligen"],
    ]));
  });

  it("indexes named passives by numeric node ID", () => {
    const passives = {
      12: { is_notable: true, name: "Effizientes Töten" },
      13: { is_notable: false, name: "Stärke" },
      14: { is_notable: true, name: " " },
    };
    expect(parseGermanPassiveNames(JSON.stringify({ passives })))
      .toEqual(new Map([[12, "Effizientes Töten"], [13, "Stärke"]]));
  });
});
