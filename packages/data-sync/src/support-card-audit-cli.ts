import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditSupportCardCatalog,
  type GeneratedSkillsDataset,
  type GeneratedSupportsDataset,
} from "@poe2-planner/domain";

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(CURRENT_DIR, "../../..");

const skillsData = JSON.parse(
  readFileSync(resolve(REPO_ROOT, "data/generated/skills.json"), "utf8"),
) as GeneratedSkillsDataset;
const supportsData = JSON.parse(
  readFileSync(resolve(REPO_ROOT, "data/generated/supports.json"), "utf8"),
) as GeneratedSupportsDataset;

const report = auditSupportCardCatalog(
  skillsData.skills,
  supportsData.supports,
  supportsData.meta,
);

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

console.log("=== Support Card Catalog Audit (#189) ===");
console.log(
  `Dataset: ${report.datasetMeta?.sourceRepo ?? "unknown"}@${report.datasetMeta?.sourceRef ?? "?"} (tree ${report.datasetMeta?.treeVersion ?? "?"}, schema v${report.datasetMeta?.schemaVersion ?? "?"})`,
);
console.log(
  `Supports: ${report.scope.totalSupports} total (${report.scope.regularSupports} regular, ${report.scope.lineageSupports} lineage) — ${report.scope.evaluatedWithCompatibleSkill} via compatible skill (${report.scope.representativeSkillCount} skills × ${report.scope.rolesEvaluated.join("/")}), ${report.scope.evaluatedStaticOnly} static-only`,
);
console.log("");
console.log("Localizations:");
console.log(`  Missing EN description:       ${report.localizations.missingEnDescriptionIds.length}`);
console.log(`  Missing DE description:       ${report.localizations.missingDeDescriptionIds.length}`);
console.log(`  Missing DE name:              ${report.localizations.missingDeNameIds.length}`);
console.log(`  DE -> EN fallbacks used:      ${report.localizations.englishFallbackUsedForDeIds.length}`);
console.log(`  Missing both EN & DE desc:    ${report.localizations.missingBothLocalesDescriptionIds.length}`);
console.log("");
console.log("Identical Labels Across Distinct Stats (Prüfhinweis):");
console.log(`  Supports flagged:             ${report.duplicateLabelsAcrossStats.length}`);
for (const entry of report.duplicateLabelsAcrossStats) {
  console.log(`    - ${entry.supportId} (${entry.name}): ${entry.labels.join(", ")}`);
}
console.log("");
console.log("Ranking Notices & Stage Attribution:");
console.log(`  Generic reasons in scoring:   ${report.notices.genericRankingReasonsInScoringIds.length}`);
console.log(`  Generic reasons displayed:    ${report.notices.genericRankingReasonsDisplayedIds.length}`);
console.log(`  Specific preferred over gen.: ${report.notices.specificPreferredOverGenericIds.length}`);
console.log(`  Stage rank notes shown:       ${report.notices.stageAttributionShownPairCount}`);
console.log(`  Stage rank notes suppressed:  ${report.notices.stageAttributionSuppressedPairCount}`);
console.log("");
console.log("Effect Display Fallbacks:");
console.log(`  Structured cards:             ${report.fallbacks.structuredCardIds.length}`);
console.log(`  Fallback (had effects):       ${report.fallbacks.descriptionFallbackWithEffectsIds.length}`);
console.log(`  Fallback (no raw effects):    ${report.fallbacks.descriptionFallbackWithoutEffectsIds.length}`);
console.log(`  Fallback reasons breakdown:   ${JSON.stringify(report.fallbacks.fallbackReasonCounts)}`);
console.log(`  Tech placeholders displayed:  ${report.fallbacks.technicalPlaceholdersDisplayedIds.length}`);
console.log(`  Duplicate labels displayed:   ${report.fallbacks.duplicateStatLabelsDisplayedIds.length}`);
console.log("");
console.log("Spot-Check Samples:");
for (const sample of report.samples) {
  console.log(
    `  - ${sample.supportId} (${sample.name}) on ${sample.contextSkillName} [${sample.role}]: mode=${sample.effectsMode}, reasons=[${sample.effectFallbackReasons.join(", ")}], duplicateLabels=[${sample.duplicateStatLabels.join(", ")}], displayedReason=${sample.displayedRankingReasonCode ?? "none"}, suppressedGeneric=[${sample.suppressedGenericReasonCodes.join(", ")}], stageNote=${sample.showsStageAttributionFromRankingVariant}`,
  );
}
console.log("");
console.log("Unchecked Contexts:");
console.log(`  Supports without compatible skill: ${report.uncheckedContexts.supportsWithoutCompatibleSkills.length}`);
for (const entry of report.uncheckedContexts.supportsWithoutCompatibleSkills) {
  console.log(`    - ${entry.supportId} (${entry.name}) [${entry.requireSkillTypes.join(" ")}]`);
}
for (const scope of report.uncheckedContexts.notEvaluatedScopes) {
  console.log(`  - ${scope}`);
}
