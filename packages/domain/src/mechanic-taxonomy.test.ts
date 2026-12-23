import { describe, expect, it } from "vitest";
import { MECHANIC_TAGS, type MechanicTag } from "./data-types.js";
import {
  getMechanicRole,
  getMechanicSummary,
  getMechanicTaxonomy,
  isComboPayoffMechanic,
  isStandaloneValueMechanic,
  MECHANIC_ROLES,
  MECHANIC_TAXONOMY,
  type MechanicRole,
} from "./mechanic-taxonomy.js";

const EXPECTED_COMBO_PAYOFF: readonly MechanicTag[] = [
  "Corpse",
  "EnduranceCharge",
  "FrenzyCharge",
  "Infusion",
  "Mark",
  "Parried",
  "PowerCharge",
];

const EXPECTED_HYBRID_RESOURCE: readonly MechanicTag[] = [
  "ArmourBreak",
  "Bleed",
  "Freeze",
  "Ignite",
  "Rage",
  "Shock",
  "Stun",
];

const EXPECTED_STANDALONE_EFFECT: readonly MechanicTag[] = [
  "Blind",
  "Chill",
  "Curse",
  "Daze",
  "Detonate",
  "Empower",
  "Exposure",
  "Glory",
  "Hinder",
  "Maim",
  "Pin",
  "Poison",
];

describe("MECHANIC_TAXONOMY", () => {
  it("covers all 26 MechanicTags with deterministic role metadata and EN/DE texts", () => {
    const taxonomyKeys = Object.keys(MECHANIC_TAXONOMY).sort((a, b) =>
      a.localeCompare(b, "en"),
    );
    expect(taxonomyKeys).toEqual([...MECHANIC_TAGS]);
    expect(taxonomyKeys).toHaveLength(26);

    for (const mechanic of MECHANIC_TAGS) {
      const entry = getMechanicTaxonomy(mechanic);
      expect(entry.mechanic).toBe(mechanic);
      expect(MECHANIC_ROLES).toContain(entry.role);
      expect(entry.label.en.trim().length).toBeGreaterThan(0);
      expect(entry.label.de?.trim().length ?? 0).toBeGreaterThan(0);
      expect(entry.summary.en.trim().length).toBeGreaterThan(10);
      expect(entry.summary.de?.trim().length ?? 0).toBeGreaterThan(10);

      // Role flags must be consistent
      expect(entry.hasStandaloneValue).toBe(entry.role !== "comboPayoff");
      expect(entry.expectsConsumer).toBe(entry.role === "comboPayoff");
      expect(isStandaloneValueMechanic(mechanic)).toBe(entry.hasStandaloneValue);
      expect(isComboPayoffMechanic(mechanic)).toBe(entry.expectsConsumer);
      expect(getMechanicRole(mechanic)).toBe(entry.role);
    }
  });

  it("maps every mechanic to its exact expected taxonomy role", () => {
    const byRole = (role: MechanicRole): MechanicTag[] =>
      MECHANIC_TAGS.filter((tag) => getMechanicRole(tag) === role).sort((a, b) =>
        a.localeCompare(b, "en"),
      );

    expect(byRole("comboPayoff")).toEqual(EXPECTED_COMBO_PAYOFF);
    expect(byRole("hybridResource")).toEqual(EXPECTED_HYBRID_RESOURCE);
    expect(byRole("standaloneEffect")).toEqual(EXPECTED_STANDALONE_EFFECT);
  });

  it("resolves localized summaries in EN and DE for key mechanics", () => {
    expect(getMechanicSummary("Exposure", "en")).toMatch(/resistance/i);
    expect(getMechanicSummary("Exposure", "de")).toMatch(/resistenz/i);
    expect(getMechanicSummary("Chill", "en")).toMatch(/slows/i);
    expect(getMechanicSummary("Chill", "de")).toMatch(/verlangsamt/i);
    expect(getMechanicSummary("Empower", "en")).toMatch(/enhances/i);
    expect(getMechanicSummary("Empower", "de")).toMatch(/verstärkt/i);
    expect(getMechanicSummary("Rage", "en")).toMatch(/attack damage/i);
    expect(getMechanicSummary("Rage", "de")).toMatch(/angriffsschaden/i);
  });
});
