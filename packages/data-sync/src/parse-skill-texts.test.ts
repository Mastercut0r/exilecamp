import { describe, expect, it } from "vitest";
import { buildGermanSkillDescriptions } from "./parse-skill-texts.js";

const toJson = (texts: Readonly<Record<string, string>>) =>
  JSON.stringify(
    Object.fromEntries(
      Object.entries(texts).map(([id, description]) => [id, { active_skill: { description } }]),
    ),
  );

/** German text for one skill. `others` only show how the game names its terms. */
function translate(
  description: string,
  en: string,
  de: string,
  others: { readonly en?: Record<string, string>; readonly de?: Record<string, string> } = {},
) {
  return buildGermanSkillDescriptions(
    [{ id: "Skill", grantedEffectId: "SkillPlayer", description }],
    toJson({ ...others.en, SkillPlayer: en }),
    toJson({ ...others.de, SkillPlayer: de }),
  )["Skill"];
}

describe("buildGermanSkillDescriptions (#458)", () => {
  it("keeps the explained terms, whole words included", () => {
    expect(
      translate(
        "Spend Rage to cause Freeze Buildup for 5 seconds.",
        "Spend [Rage] to cause [Freeze] Buildup for 5 seconds.",
        "Verbraucht [Rage|Rausch], um 5 Sekunden\n[Freeze|Einfrierungs]aufbau zu verursachen.",
      ),
    ).toBe(
      "Verbraucht [Rage|Rausch], um 5 Sekunden [Freeze|Einfrierungsaufbau] zu verursachen.",
    );
  });

  it("stays English if the source describes another patch than PoB2", () => {
    expect(translate("Gain Rage twice.", "Gain [Rage].", "Erhaltet [Rage|Rausch].")).toBeUndefined();
    expect(translate("It's fast.", "Its fast.", "Ist schnell.")).toBe("Ist schnell.");
  });

  it.each([
    ["another number", "Lasts 5 seconds.", "Hält 6 Sekunden an."],
    ["a missing sentence", "Deals damage. Is slow.", "Verursacht Schaden."],
    ["a missing term", "Consumes [Rage] to hit.", "Trifft."],
    ["a further term", "Hits.", "Trifft und verbraucht [Rage|Rausch]."],
    ["no German text", "Hits.", "Hits."],
    ["an empty text", "Hits.", ""],
    ["an open value", "Hits {0}.", "Trifft {0}."],
  ])("stays English with %s", (_case, en, de) => {
    expect(translate(en.replace(/[[\]]/g, ""), en, de)).toBeUndefined();
  });

  it("accepts a term that only one language marks if the other one names it as well", () => {
    const others = {
      en: { Other: "Deals [Fire] damage." },
      de: { Other: "Verursacht [Fire|Feuer]schaden." },
    };
    expect(
      translate("Uses a Fire Infusion.", "Uses a [Fire] Infusion.", "Nutzt eine Feuerinfusion.", others),
    ).toBe("Nutzt eine Feuerinfusion.");
  });

  it("knows a skill only by its effect", () => {
    expect(
      buildGermanSkillDescriptions(
        [{ id: "Skill", grantedEffectId: "Other", description: "Hits." }],
        toJson({ Skill: "Hits." }),
        toJson({ Skill: "Trifft." }),
      ),
    ).toEqual({});
  });
});
