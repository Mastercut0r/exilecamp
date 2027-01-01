import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type {
  GeneratedSkillsDataset,
  GeneratedSupportsDataset,
} from "./data-types.js";
import { auditSupportCardCatalog } from "./support-card-audit.js";

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SKILLS_DATA: GeneratedSkillsDataset = JSON.parse(
  readFileSync(
    resolve(CURRENT_DIR, "../../../data/generated/skills.json"),
    "utf8",
  ),
) as GeneratedSkillsDataset;
const SUPPORTS_DATA: GeneratedSupportsDataset = JSON.parse(
  readFileSync(
    resolve(CURRENT_DIR, "../../../data/generated/supports.json"),
    "utf8",
  ),
) as GeneratedSupportsDataset;

describe("full-catalog support card audit (#189)", () => {
  let cachedReport: ReturnType<typeof auditSupportCardCatalog> | undefined;
  const getReport = () => {
    cachedReport ??= auditSupportCardCatalog(
      SKILLS_DATA.skills,
      SUPPORTS_DATA.supports,
      SUPPORTS_DATA.meta,
    );
    return cachedReport;
  };

  it("covers every support entry dynamically (regular + Lineage) and separates unchecked contexts explicitly", () => {
    const report = getReport();
    expect(report.scope.totalSupports).toBe(SUPPORTS_DATA.supports.length);
    expect(
      report.scope.regularSupports + report.scope.lineageSupports,
    ).toBe(report.scope.totalSupports);
    expect(
      report.scope.evaluatedWithCompatibleSkill +
        report.scope.evaluatedStaticOnly,
    ).toBe(report.scope.totalSupports);
    expect(
      report.fallbacks.structuredCardIds.length +
        report.fallbacks.descriptionFallbackWithEffectsIds.length +
        report.fallbacks.descriptionFallbackWithoutEffectsIds.length,
    ).toBe(report.scope.totalSupports);
    expect(report.uncheckedContexts.notEvaluatedScopes.length).toBeGreaterThan(0);
  });

  it("prevents generic placeholders, raw technical effect placeholders, and duplicate stat labels from reaching card display", () => {
    const report = getReport();
    // 0 generic "Works under a condition" / "Wirkt unter Bedingung" reasons reach card display
    expect(report.notices.genericRankingReasonsDisplayedIds).toEqual([]);
    // 0 technical placeholder labels reach structured card badges
    expect(report.fallbacks.technicalPlaceholdersDisplayedIds).toEqual([]);
    // 0 duplicate labels across distinct stats reach structured card badges
    expect(report.fallbacks.duplicateStatLabelsDisplayedIds).toEqual([]);
    // Every support has at least EN description available (no empty fallback section)
    expect(report.localizations.missingBothLocalesDescriptionIds).toEqual([]);
    // Meaningful cards still remain structured (not blindly collapsing the entire catalog)
    expect(report.fallbacks.structuredCardIds.length).toBeGreaterThan(150);
  });

  it("audits Execute III, Fist of War, and Frostfire samples and records duplicate-label review signals separately", () => {
    const report = getReport();
    const duplicateIds = report.duplicateLabelsAcrossStats.map(
      (entry) => entry.supportId,
    );
    expect(duplicateIds).toContain("ExecuteSupportThree");
    expect(duplicateIds).toContain("FistOfWarSupport");
    expect(duplicateIds).toContain("FistOfWarSupportThree");
    expect(duplicateIds).toContain("FrostfireSupport");

    const byId = new Map(report.samples.map((sample) => [sample.supportId, sample]));

    const executeIII = byId.get("ExecuteSupportThree");
    expect(executeIII).toBeDefined();
    expect(executeIII!.effectsMode).toBe("descriptionFallback");
    expect(executeIII!.duplicateStatLabels).toEqual(["+30% more Damage"]);
    expect(executeIII!.displayedRankingReasonCode).toBeUndefined();
    expect(executeIII!.suppressedGenericReasonCodes).toContain(
      "unknownRuntimeCondition",
    );
    expect(executeIII!.descriptionDeAvailable).toBe(true);

    const fistOfWar = byId.get("FistOfWarSupport");
    expect(fistOfWar).toBeDefined();
    expect(fistOfWar!.effectsMode).toBe("descriptionFallback");
    expect(fistOfWar!.duplicateStatLabels).toEqual(["Grants Ancestral Boost"]);
    expect(fistOfWar!.displayedRankingReasonCode).toBeUndefined();
    expect(fistOfWar!.suppressedGenericReasonCodes).toContain(
      "usageOrCooldownCondition",
    );

    const frostfire = byId.get("FrostfireSupport");
    expect(frostfire).toBeDefined();
    expect(frostfire!.effectsMode).toBe("descriptionFallback");
    expect(frostfire!.duplicateStatLabels).toEqual(["+25% more Ignite Effect"]);
    expect(frostfire!.displayedRankingReasonCode).toBe(
      "unprovenSelfTriggerMechanic",
    );
  });
});
