import type {
  GeneratedDatasetMeta,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import type { SkillRole } from "./build-plan.js";
import {
  evaluateSupportCardDisplay,
  findDuplicateEffectLabelsAcrossStats,
  hasTechnicalPlaceholderEffectLabel,
  resolveSupportCardDescription,
  shouldShowRankingStageAttribution,
  type SupportCardDisplayDecision,
  type SupportEffectDisplayFallbackReason,
} from "./support-card-display.js";
import { getCompatibleSupports } from "./support-compatibility.js";
import {
  exploreCompatibleSupports,
  isGenericRankingReason,
  type ExploredSupportGroup,
  type ExploredSupportVariant,
} from "./support-explorer.js";

export interface DuplicateStatLabelEntry {
  readonly supportId: string;
  readonly name: string;
  readonly labels: readonly string[];
}

export interface SupportAuditSampleReport {
  readonly supportId: string;
  readonly name: string;
  readonly contextSkillId: string;
  readonly contextSkillName: string;
  readonly role: SkillRole;
  readonly effectsMode: "structured" | "descriptionFallback";
  readonly effectFallbackReasons: readonly SupportEffectDisplayFallbackReason[];
  readonly duplicateStatLabels: readonly string[];
  readonly displayedRankingReasonCode?: string;
  readonly suppressedGenericReasonCodes: readonly string[];
  readonly showsStageAttributionFromRankingVariant: boolean;
  readonly descriptionDeAvailable: boolean;
  readonly descriptionEnAvailable: boolean;
}

export interface SupportCardCatalogAuditReport {
  readonly datasetMeta?: GeneratedDatasetMeta;
  readonly scope: {
    readonly totalSupports: number;
    readonly regularSupports: number;
    readonly lineageSupports: number;
    readonly evaluatedWithCompatibleSkill: number;
    readonly evaluatedStaticOnly: number;
    readonly representativeSkillCount: number;
    readonly rolesEvaluated: readonly SkillRole[];
  };
  readonly localizations: {
    readonly missingEnDescriptionIds: readonly string[];
    readonly missingDeDescriptionIds: readonly string[];
    readonly missingDeNameIds: readonly string[];
    readonly englishFallbackUsedForDeIds: readonly string[];
    readonly missingBothLocalesDescriptionIds: readonly string[];
  };
  /**
   * Review signal (Prüfhinweis), not an automatic error: supports that carry
   * identical effect labels across multiple distinct `statId`s.
   */
  readonly duplicateLabelsAcrossStats: readonly DuplicateStatLabelEntry[];
  readonly notices: {
    readonly genericRankingReasonsInScoringIds: readonly string[];
    readonly genericRankingReasonsDisplayedIds: readonly string[];
    readonly specificPreferredOverGenericIds: readonly string[];
    readonly stageAttributionShownPairCount: number;
    readonly stageAttributionSuppressedPairCount: number;
  };
  readonly fallbacks: {
    readonly structuredCardIds: readonly string[];
    readonly descriptionFallbackWithEffectsIds: readonly string[];
    readonly descriptionFallbackWithoutEffectsIds: readonly string[];
    readonly fallbackReasonCounts: Readonly<
      Record<SupportEffectDisplayFallbackReason, number>
    >;
    readonly technicalPlaceholdersDisplayedIds: readonly string[];
    readonly duplicateStatLabelsDisplayedIds: readonly string[];
  };
  readonly uncheckedContexts: {
    readonly supportsWithoutCompatibleSkills: readonly {
      readonly supportId: string;
      readonly name: string;
      readonly requireSkillTypes: readonly string[];
    }[];
    readonly notEvaluatedScopes: readonly string[];
  };
  readonly samples: readonly SupportAuditSampleReport[];
}

const AUDIT_ROLES: readonly SkillRole[] = ["payoff", "clear", "setup", "utility"];

function sortIds(ids: Iterable<string>): string[] {
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b, "en"));
}

function buildSampleReport(
  supportId: string,
  skill: SkillDefinition | undefined,
  role: SkillRole,
  supports: readonly SupportDefinition[],
): SupportAuditSampleReport | undefined {
  if (!skill) return undefined;
  const result = exploreCompatibleSupports(skill, role, supports, {
    lineage: "include",
  });
  let foundGroup: ExploredSupportGroup | undefined;
  let foundVariant: ExploredSupportVariant | undefined;
  for (const group of result.groups) {
    const match = group.variants.find((v) => v.support.id === supportId);
    if (match) {
      foundGroup = group;
      foundVariant = match;
      break;
    }
  }
  if (!foundGroup || !foundVariant) return undefined;

  const display: SupportCardDisplayDecision =
    foundVariant.cardDisplay ??
    evaluateSupportCardDisplay({
      support: foundVariant.support,
      rankingReasons: foundVariant.rankingReasons,
      ...(foundVariant.primaryRankingReason
        ? { primaryRankingReason: foundVariant.primaryRankingReason }
        : {}),
      ...(foundVariant.effectCondition
        ? { effectCondition: foundVariant.effectCondition }
        : {}),
    });

  const rankingVariant = foundGroup.variants.find(
    (v) => v.support.id === foundGroup!.rankingSupportId,
  );
  const deDesc = resolveSupportCardDescription(foundVariant.support, "de");
  const enDesc = resolveSupportCardDescription(foundVariant.support, "en");

  return {
    supportId: foundVariant.support.id,
    name: foundVariant.support.name,
    contextSkillId: skill.id,
    contextSkillName: skill.name,
    role,
    effectsMode: display.effectsMode,
    effectFallbackReasons: display.effectFallbackReasons,
    duplicateStatLabels: display.duplicateStatLabels,
    ...(display.rankingReason
      ? { displayedRankingReasonCode: display.rankingReason.code }
      : {}),
    suppressedGenericReasonCodes: display.suppressedGenericReasons.map(
      (reason) => reason.code,
    ),
    showsStageAttributionFromRankingVariant: shouldShowRankingStageAttribution(
      foundVariant,
      rankingVariant,
    ),
    descriptionDeAvailable: !deDesc.usedEnglishFallback && !deDesc.missingBothLocales,
    descriptionEnAvailable: !enDesc.missingBothLocales,
  };
}

/**
 * Offline, deterministic full-catalog audit across all supports (including
 * multi-tier stages and Lineage gems) using the domain compatibility and
 * explorer engines.
 */
export function auditSupportCardCatalog(
  skills: readonly SkillDefinition[],
  supports: readonly SupportDefinition[],
  datasetMeta?: GeneratedDatasetMeta,
): SupportCardCatalogAuditReport {
  const sortedSupports = [...supports].sort((a, b) =>
    a.id.localeCompare(b.id, "en"),
  );
  const sortedSkills = [...skills].sort((a, b) =>
    a.id.localeCompare(b.id, "en"),
  );

  // 1. Find a deterministic compatible target skill for every support via domain RPN compatibility.
  //    Use a deterministic greedy set cover (largest uncovered support count, tie-broken by skill ID)
  //    so all 655 compatible supports are evaluated across a compact set of real skills in < 1s.
  const compatibleBySkillId = new Map<string, readonly SupportDefinition[]>();
  for (const skill of sortedSkills) {
    compatibleBySkillId.set(
      skill.id,
      getCompatibleSupports(skill, sortedSupports, {
        lineage: "include",
        respectSocketedSupports: false,
      }),
    );
  }

  const representativeSkillBySupportId = new Map<string, SkillDefinition>();
  const uncoveredSupportIds = new Set<string>(sortedSupports.map((s) => s.id));
  while (uncoveredSupportIds.size > 0) {
    let bestSkill: SkillDefinition | undefined;
    let bestCoveredCount = 0;
    for (const skill of sortedSkills) {
      const compatible = compatibleBySkillId.get(skill.id) ?? [];
      let coveredCount = 0;
      for (const support of compatible) {
        if (uncoveredSupportIds.has(support.id)) {
          coveredCount += 1;
        }
      }
      if (coveredCount > bestCoveredCount) {
        bestCoveredCount = coveredCount;
        bestSkill = skill;
      }
    }
    if (!bestSkill || bestCoveredCount === 0) {
      break;
    }
    for (const support of compatibleBySkillId.get(bestSkill.id) ?? []) {
      if (uncoveredSupportIds.has(support.id)) {
        uncoveredSupportIds.delete(support.id);
        representativeSkillBySupportId.set(support.id, bestSkill);
      }
    }
  }

  const representativeSkills = new Map<string, SkillDefinition>();
  for (const skill of representativeSkillBySupportId.values()) {
    representativeSkills.set(skill.id, skill);
  }

  // 2. Localization & static duplicate-stat-label checks across 100% of supports
  const missingEnDescriptionIds: string[] = [];
  const missingDeDescriptionIds: string[] = [];
  const missingDeNameIds: string[] = [];
  const englishFallbackUsedForDeIds: string[] = [];
  const missingBothLocalesDescriptionIds: string[] = [];
  const duplicateLabelsAcrossStats: DuplicateStatLabelEntry[] = [];
  const supportsWithoutCompatibleSkills: {
    readonly supportId: string;
    readonly name: string;
    readonly requireSkillTypes: readonly string[];
  }[] = [];

  for (const support of sortedSupports) {
    const enDesc = (
      support.localizedDescription?.en ??
      support.description ??
      ""
    ).trim();
    const deDesc = (support.localizedDescription?.de ?? "").trim();
    const deName = (support.localizedName?.de ?? "").trim();

    if (!enDesc) missingEnDescriptionIds.push(support.id);
    if (!deDesc) missingDeDescriptionIds.push(support.id);
    if (!deName) missingDeNameIds.push(support.id);

    const resolvedDe = resolveSupportCardDescription(support, "de");
    if (resolvedDe.usedEnglishFallback) {
      englishFallbackUsedForDeIds.push(support.id);
    }
    if (resolvedDe.missingBothLocales) {
      missingBothLocalesDescriptionIds.push(support.id);
    }

    const dupLabels = findDuplicateEffectLabelsAcrossStats(support.effects);
    if (dupLabels.length > 0) {
      duplicateLabelsAcrossStats.push({
        supportId: support.id,
        name: support.name,
        labels: dupLabels,
      });
    }

    if (!representativeSkillBySupportId.has(support.id)) {
      supportsWithoutCompatibleSkills.push({
        supportId: support.id,
        name: support.name,
        requireSkillTypes: support.requireSkillTypes,
      });
    }
  }

  // 3. Context-aware domain evaluation across representative skills and roles
  const genericInScoring = new Set<string>();
  const genericDisplayed = new Set<string>();
  const specificOverGeneric = new Set<string>();
  const structuredCardIds = new Set<string>();
  const descriptionFallbackWithEffectsIds = new Set<string>();
  const descriptionFallbackWithoutEffectsIds = new Set<string>();
  const technicalPlaceholdersDisplayedIds = new Set<string>();
  const duplicateStatLabelsDisplayedIds = new Set<string>();
  const fallbackReasonsBySupportId = new Map<
    string,
    Set<SupportEffectDisplayFallbackReason>
  >();

  const stageAttrShownPairs = new Set<string>();
  const stageAttrSuppressedPairs = new Set<string>();

  // Group supports by gemFamily so each representative skill evaluates only its
  // assigned supports plus their gemFamily siblings (preserving exact family
  // ranking and stage attribution while avoiding redundant evaluations).
  const supportsByFamily = new Map<string, SupportDefinition[]>();
  for (const support of sortedSupports) {
    const familySupports = supportsByFamily.get(support.gemFamily) ?? [];
    familySupports.push(support);
    supportsByFamily.set(support.gemFamily, familySupports);
  }
  const scopedSupportsBySkillId = new Map<string, SupportDefinition[]>();
  for (const [supportId, skill] of representativeSkillBySupportId.entries()) {
    const support = sortedSupports.find((s) => s.id === supportId)!;
    const list = scopedSupportsBySkillId.get(skill.id) ?? [];
    for (const sibling of supportsByFamily.get(support.gemFamily) ?? [support]) {
      if (!list.some((existing) => existing.id === sibling.id)) {
        list.push(sibling);
      }
    }
    scopedSupportsBySkillId.set(skill.id, list);
  }

  for (const skill of representativeSkills.values()) {
    const scopedSupports = scopedSupportsBySkillId.get(skill.id) ?? sortedSupports;
    for (const role of AUDIT_ROLES) {
      const explored = exploreCompatibleSupports(skill, role, scopedSupports, {
        lineage: "include",
      });

      for (const group of explored.groups) {
        const rankingVariant = group.variants.find(
          (v) => v.support.id === group.rankingSupportId,
        );

        for (const variant of group.variants) {
          if (
            representativeSkillBySupportId.get(variant.support.id)?.id !==
            skill.id
          ) {
            continue;
          }

          const display =
            variant.cardDisplay ??
            evaluateSupportCardDisplay({
              support: variant.support,
              rankingReasons: variant.rankingReasons,
              ...(variant.primaryRankingReason
                ? { primaryRankingReason: variant.primaryRankingReason }
                : {}),
              ...(variant.effectCondition
                ? { effectCondition: variant.effectCondition }
                : {}),
            });

          if (variant.rankingReasons.some(isGenericRankingReason)) {
            genericInScoring.add(variant.support.id);
          }
          if (
            display.rankingReason &&
            isGenericRankingReason(display.rankingReason)
          ) {
            genericDisplayed.add(variant.support.id);
          }
          if (display.preferredSpecificOverGeneric) {
            specificOverGeneric.add(variant.support.id);
          }

          // Primary payoff role captures the baseline card display mode per support
          if (role === "payoff") {
            const reasonSet =
              fallbackReasonsBySupportId.get(variant.support.id) ??
              new Set<SupportEffectDisplayFallbackReason>();
            for (const r of display.effectFallbackReasons) {
              reasonSet.add(r);
            }
            fallbackReasonsBySupportId.set(variant.support.id, reasonSet);

            if (display.effectsMode === "structured") {
              structuredCardIds.add(variant.support.id);
              if (
                variant.support.effects.some(hasTechnicalPlaceholderEffectLabel)
              ) {
                technicalPlaceholdersDisplayedIds.add(variant.support.id);
              }
              if (
                findDuplicateEffectLabelsAcrossStats(variant.support.effects)
                  .length > 0
              ) {
                duplicateStatLabelsDisplayedIds.add(variant.support.id);
              }
            } else if (variant.support.effects.length === 0) {
              descriptionFallbackWithoutEffectsIds.add(variant.support.id);
            } else {
              descriptionFallbackWithEffectsIds.add(variant.support.id);
            }
          }

          if (
            rankingVariant &&
            rankingVariant.support.id !== variant.support.id &&
            rankingVariant.recommendationScore > variant.recommendationScore
          ) {
            const pairKey = `${skill.id}:${role}:${group.gemFamily}:${variant.support.id}->${rankingVariant.support.id}`;
            if (shouldShowRankingStageAttribution(variant, rankingVariant)) {
              stageAttrShownPairs.add(pairKey);
            } else {
              stageAttrSuppressedPairs.add(pairKey);
            }
          }
        }
      }
    }
  }

  // Evaluate supports without any compatible skill statically
  for (const entry of supportsWithoutCompatibleSkills) {
    const support = sortedSupports.find((s) => s.id === entry.supportId)!;
    const display = evaluateSupportCardDisplay({
      support,
      rankingReasons: [],
    });
    const reasonSet = new Set<SupportEffectDisplayFallbackReason>(
      display.effectFallbackReasons,
    );
    fallbackReasonsBySupportId.set(support.id, reasonSet);
    if (display.effectsMode === "structured") {
      structuredCardIds.add(support.id);
      if (support.effects.some(hasTechnicalPlaceholderEffectLabel)) {
        technicalPlaceholdersDisplayedIds.add(support.id);
      }
      if (findDuplicateEffectLabelsAcrossStats(support.effects).length > 0) {
        duplicateStatLabelsDisplayedIds.add(support.id);
      }
    } else if (support.effects.length === 0) {
      descriptionFallbackWithoutEffectsIds.add(support.id);
    } else {
      descriptionFallbackWithEffectsIds.add(support.id);
    }
  }

  const fallbackReasonCounts: Record<SupportEffectDisplayFallbackReason, number> = {
    noStructuredEffects: 0,
    duplicateLabelAcrossStats: 0,
    technicalPlaceholderLabel: 0,
    ambiguousGenericLabel: 0,
    unexplainedConditionalStat: 0,
  };
  for (const reasonSet of fallbackReasonsBySupportId.values()) {
    for (const reason of reasonSet) {
      fallbackReasonCounts[reason] += 1;
    }
  }

  // 4. Mandatory spot-check samples
  const crossSlash = sortedSkills.find((s) => s.id === "WolfCrossSlash");
  const compatibleSlam = sortedSkills.find(
    (s) =>
      s.skillTypes.includes("Slam") &&
      s.skillTypes.includes("Attack") &&
      getCompatibleSupports(s, sortedSupports, {
        lineage: "include",
        respectSocketedSupports: false,
      }).some((sup) => sup.id === "FistOfWarSupport"),
  );

  const samples = [
    buildSampleReport("ExecuteSupportThree", crossSlash, "payoff", sortedSupports),
    buildSampleReport("FistOfWarSupport", compatibleSlam, "payoff", sortedSupports),
    buildSampleReport("FistOfWarSupportThree", compatibleSlam, "payoff", sortedSupports),
    buildSampleReport("FrostfireSupport", crossSlash, "payoff", sortedSupports),
  ].filter((sample): sample is SupportAuditSampleReport => sample !== undefined);

  const lineageSupports = sortedSupports.filter((s) => s.isLineage).length;

  return {
    ...(datasetMeta ? { datasetMeta } : {}),
    scope: {
      totalSupports: sortedSupports.length,
      regularSupports: sortedSupports.length - lineageSupports,
      lineageSupports,
      evaluatedWithCompatibleSkill: representativeSkillBySupportId.size,
      evaluatedStaticOnly: supportsWithoutCompatibleSkills.length,
      representativeSkillCount: representativeSkills.size,
      rolesEvaluated: AUDIT_ROLES,
    },
    localizations: {
      missingEnDescriptionIds: sortIds(missingEnDescriptionIds),
      missingDeDescriptionIds: sortIds(missingDeDescriptionIds),
      missingDeNameIds: sortIds(missingDeNameIds),
      englishFallbackUsedForDeIds: sortIds(englishFallbackUsedForDeIds),
      missingBothLocalesDescriptionIds: sortIds(missingBothLocalesDescriptionIds),
    },
    duplicateLabelsAcrossStats,
    notices: {
      genericRankingReasonsInScoringIds: sortIds(genericInScoring),
      genericRankingReasonsDisplayedIds: sortIds(genericDisplayed),
      specificPreferredOverGenericIds: sortIds(specificOverGeneric),
      stageAttributionShownPairCount: stageAttrShownPairs.size,
      stageAttributionSuppressedPairCount: stageAttrSuppressedPairs.size,
    },
    fallbacks: {
      structuredCardIds: sortIds(structuredCardIds),
      descriptionFallbackWithEffectsIds: sortIds(descriptionFallbackWithEffectsIds),
      descriptionFallbackWithoutEffectsIds: sortIds(descriptionFallbackWithoutEffectsIds),
      fallbackReasonCounts,
      technicalPlaceholdersDisplayedIds: sortIds(technicalPlaceholdersDisplayedIds),
      duplicateStatLabelsDisplayedIds: sortIds(duplicateStatLabelsDisplayedIds),
    },
    uncheckedContexts: {
      supportsWithoutCompatibleSkills,
      notEvaluatedScopes: [
        "All pairwise (skill x support x role x focusTags x socketedSupports x buildPlan) combinations beyond one deterministic compatible representative skill per support across the 4 primary roles",
        "Arbitrary Meta-skill socket combinations and passive-tree resource imports",
        "Semantic validation of in-game wording accuracy for all structured effect cards",
      ],
    },
    samples,
  };
}
