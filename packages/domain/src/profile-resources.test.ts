import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
  GeneratedTreeDataset,
} from "./data-types.js";
import {
  createProfilePlausibilityCatalogIndex,
  evaluateBuildProfileOrientation,
  evaluateBuildProfilePlausibility,
} from "./profile-plausibility.js";
import { findPassiveSource, isProfileResourcePassive } from "./profile-resources.js";
import { assessBuildProfile } from "./profile-suggestions.js";

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(CURRENT_DIR, "../../../data/generated");

describe("isProfileResourcePassive", () => {
  it("matches only direct resource generation triggers and excludes increased/max stats", () => {
    expect(
      isProfileResourcePassive({ stats: ["Gain 2 Rage on Melee Hit"] }),
    ).toBe(true);
    expect(
      isProfileResourcePassive({
        stats: [
          "Gain an Endurance Charge when you Heavy Stun a Rare or Unique Enemy",
        ],
      }),
    ).toBe(true);
    expect(
      isProfileResourcePassive({
        stats: [
          "Gain a Power Charge when you consume an Elemental Infusion",
        ],
      }),
    ).toBe(true);
    expect(
      isProfileResourcePassive({
        stats: ["+5 to Maximum Rage", "20% increased Rage Gain"],
      }),
    ).toBe(false);
  });

  it("retains every passive node recognizable by findPassiveSource on real tree.json", () => {
    const tree = JSON.parse(
      readFileSync(resolve(DATA_DIR, "tree.json"), "utf8"),
    ) as GeneratedTreeDataset;
    const filtered = tree.nodes.filter(isProfileResourcePassive);
    expect(filtered.length).toBeGreaterThan(0);

    const allNodeIds = new Set(tree.nodes.map((node) => node.id));
    for (const mechanic of ["Rage", "EnduranceCharge", "PowerCharge"] as const) {
      const fromFull = findPassiveSource(
        tree.nodes,
        new Set([mechanic]),
        new Set(["Melee", "Ignite", "Totem", "Bleed", "Stun"]),
        allNodeIds,
      );
      const fromFiltered = findPassiveSource(
        filtered,
        new Set([mechanic]),
        new Set(["Melee", "Ignite", "Totem", "Bleed", "Stun"]),
        allNodeIds,
      );
      expect(fromFiltered).toEqual(fromFull);
    }
  });
});

describe("evaluateBuildProfileOrientation", () => {
  const skills = (
    JSON.parse(
      readFileSync(resolve(DATA_DIR, "skills.json"), "utf8"),
    ) as GeneratedSkillsDataset
  ).skills;
  const supports = (
    JSON.parse(
      readFileSync(resolve(DATA_DIR, "supports.json"), "utf8"),
    ) as GeneratedSupportsDataset
  ).supports;
  const catalog = createProfilePlausibilityCatalogIndex({ skills, supports });

  it("matches assessBuildProfile focus status for empty-board profiles including partial conversions", () => {
    const cases = [
      [],
      ["Wolf"],
      ["Wolf", "Cold"],
      ["Wolf", "Melee", "Physical", "Cold"],
      ["Wolf", "Ranged", "Fire", "Cold", "Lightning"],
      ["Spell", "Fire", "Cold", "Lightning", "Physical", "Chaos"],
    ];
    for (const focusTags of cases) {
      const lightweight = evaluateBuildProfileOrientation({ focusTags }, catalog);
      const full = assessBuildProfile({
        buildPlan: { focusTags, skillSlots: [] },
        catalog,
        profileRules: [],
      }).focus;
      expect(lightweight).toEqual(full);
    }
  });

  it("records secondary-projectile melee skills on ARCHETYPE_COMBAT_STYLE_UNSUPPORTED findings", () => {
    const plausibility = evaluateBuildProfilePlausibility({
      buildPlan: { focusTags: ["Wolf", "Ranged", "Cold"], skillSlots: [] },
      catalog,
      profileRules: [],
    });
    const wolfRanged = plausibility.findings.find(
      (f) =>
        f.code === "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED" &&
        f.tagIds.includes("Wolf") &&
        f.tagIds.includes("Ranged"),
    );
    expect(wolfRanged?.evidence.secondaryProjectileSkillIds).toEqual([
      "WolfShred",
    ]);
  });
});
