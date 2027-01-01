import { describe, expect, it } from "vitest";
import { MECHANIC_TAGS } from "./data-types.js";
import {
  getMechanicRole,
  getMechanicTaxonomy,
  isComboPayoffMechanic,
  isStandaloneValueMechanic,
  isEnglishMechanicWord,
  matchesGermanMechanicName,
  matchesMechanicName,
  MECHANIC_ROLES,
  MECHANIC_TAXONOMY,
} from "./mechanic-taxonomy.js";

describe("MECHANIC_TAXONOMY", () => {
  it("covers all 27 MechanicTags with deterministic role metadata and EN/DE texts", () => {
    const taxonomyKeys = Object.keys(MECHANIC_TAXONOMY).sort((a, b) =>
      a.localeCompare(b, "en"),
    );
    expect(taxonomyKeys).toEqual([...MECHANIC_TAGS]);
    expect(taxonomyKeys).toHaveLength(27);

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
});

describe("names of mechanics in searches (#409)", () => {
  it("finds a mechanic by tag, English name, German name and former names", () => {
    for (const [mechanic, words] of [
      ["PowerCharge", ["powercharge", "power", "charge", "energie-ladung", "kraft-ladung"]],
      ["Pin", ["pin", "festsetzen", "festnageln"]],
      ["Hinder", ["hinder", "lähmen", "behinderung"]],
      ["Stun", ["stun", "betäubung"]],
    ] as const) {
      for (const word of words) {
        expect(matchesMechanicName([mechanic], word, "en"), word).toBe(true);
        expect(matchesMechanicName([mechanic], word, "de"), word).toBe(true);
      }
    }
    expect(matchesMechanicName(["ArmourBreak"], "stun", "de")).toBe(false);
  });

  it("knows the English names that are no German ones", () => {
    for (const word of ["stun", "pin", "hinder"]) {
      expect(isEnglishMechanicWord(word), word).toBe(true);
    }
    for (const word of ["detonat", "infusion", "schaden", "stu"]) {
      expect(isEnglishMechanicWord(word), word).toBe(false);
    }
  });

  it("matches German names from the start of a word", () => {
    for (const word of ["energie-ladung", "energie", "ladung", "kraft-ladung"]) {
      expect(matchesGermanMechanicName(["PowerCharge"], word, "en")).toBe(true);
      expect(matchesGermanMechanicName(["PowerCharge"], word, "de")).toBe(true);
    }
    expect(matchesGermanMechanicName(["ArmourBreak"], "stun", "de")).toBe(false);
  });

  it("matches unfinished German names in German only", () => {
    expect(matchesGermanMechanicName(["Hinder"], "behind", "de")).toBe(true);
    expect(matchesGermanMechanicName(["Hinder"], "behind", "en")).toBe(false);
  });
});
