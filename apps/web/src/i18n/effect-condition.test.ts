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

describe("explosion of slain enemies (#328)", () => {
  const explosion = (locale: "de" | "en") =>
    getUiMessages(locale).supportExplorer.effectCondition.killExplosion;

  it("names trigger, delay and damage of Frozen Spite", () => {
    const values = {
      state: "Freeze",
      needs: "hit",
      damage: { type: "cold", lifePercent: 10, explosions: 3, delaySeconds: 1.5 },
    } as const;
    expect(explosion("de")(["Mondstrahl"], values)).toBe(
      "Wenn Mondstrahl einen eingefrorenen Gegner tötet, entstehen nach 1,5 s 3 Explosionen mit je 10 % seines maximalen Lebens als Kälteschaden.",
    );
    expect(explosion("en")(["Moonbeam"], values)).toBe(
      "When Moonbeam kills a Frozen enemy, it causes 3 explosions, each dealing 10% of its maximum Life as Cold damage after 1.5s.",
    );
  });

  it("names the chance of Fiery Death", () => {
    const values = {
      state: "Ignite",
      needs: "state",
      damage: { type: "fire", lifePercent: 10, chancePercent: 60 },
    } as const;
    expect(explosion("de")(["Feuerball"], values)).toBe(
      "Wenn ein Gegner stirbt, den Feuerball entzündet hat, entsteht mit 60 % Chance eine Explosion mit 10 % seines maximalen Lebens als Feuerschaden.",
    );
    expect(explosion("en")(["Fireball"], values)).toBe(
      "When an enemy Ignited by Fireball dies, there is a 60% chance of an explosion dealing 10% of its maximum Life as Fire damage.",
    );
  });
});
