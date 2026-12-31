import { describe, expect, it } from "vitest";
import { MECHANIC_TAGS } from "./data-types.js";
import {
  getMechanicRole,
  getMechanicTaxonomy,
  isComboPayoffMechanic,
  isStandaloneValueMechanic,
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
