import { describe, expect, it } from "vitest";
import { getUiMessages } from "./messages";

const text = (locale: "de" | "en") =>
  getUiMessages(locale).supportExplorer.effectCondition.heavyStunDamageBuff;

describe("damage buff after a Heavy Stun (#311)", () => {
  it("names value, duration and the skill that has to stun", () => {
    const de = text("de")("Mondsegen", ["Mondstrahl"], 25, "gainAsPhysical", 5, "uncertain");
    expect(de).toContain("Nur wenn Mondstrahl einen Gegner schwer betäubt");
    expect(de).toContain("5 s lang 25 % deines Schadens zusätzlich als physischen Schaden");
    expect(de).toContain("Mondsegen selbst trifft nicht");

    const en = text("en")("Lunar Blessing", ["Moonbeam"], 25, "gainAsPhysical", 5, "uncertain");
    expect(en).toContain("Only when Moonbeam inflicts a Heavy Stun");
    expect(en).toContain("25% of your damage as extra Physical damage for 5s");
    expect(en).toContain("Lunar Blessing itself does not hit");
  });

  it("says that the enemy must be Primed if the skill can stun on its own", () => {
    const args = ["Boneshatter", ["Boneshatter"], 40, "moreSpellDamage", 8, "proven"] as const;
    expect(text("en")(...args)).toBe(
      "Only when Boneshatter inflicts a Heavy Stun, you gain 40% more Spell damage for 8s. The enemy must be Primed for Stun first.",
    );
    expect(text("de")(...args)).toContain("für Betäubung vorbereitet");
  });

  it("does not promise the bonus if no skill can stun", () => {
    expect(text("en")("Ferocious Roar", [], 25, "gainAsPhysical", 5, "blocked")).toContain(
      "cannot trigger the bonus",
    );
  });
});
