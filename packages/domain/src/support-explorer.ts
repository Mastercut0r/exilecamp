import {
  getActiveSupportVariant,
  type BuildPlan,
  type SkillRole,
} from "./build-plan.js";
import type {
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
  SupportEffectKind,
  SupportIntent,
} from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";
import {
  checkSupportCompatibility,
  getCompatibleSupports,
  groupSupportsByFamily,
  type LineageFilterMode,
  type SupportCompatibilityResult,
  type SupportFilterOptions,
} from "./support-compatibility.js";

export const MIN_SUPPORT_SOCKETS = 2 as const;
export const MAX_SUPPORT_SOCKETS = 5 as const;
export const DEFAULT_SUPPORT_SOCKETS = 5 as const;

export const SUPPORT_EXPLORER_CATEGORIES = [
  "recommended",
  "damage",
  "clearAoe",
  "controlSynergy",
  "utilityDefense",
] as const;
export type SupportExplorerCategory =
  (typeof SUPPORT_EXPLORER_CATEGORIES)[number];

export interface SkillRoleSupportFocus {
  readonly role: SkillRole;
  readonly summary: LocalizedText;
  readonly primaryIntents: readonly SupportIntent[];
  readonly secondaryIntents: readonly SupportIntent[];
}

const ROLE_SUPPORT_FOCUS: Readonly<Record<SkillRole, SkillRoleSupportFocus>> = {
  clear: {
    role: "clear",
    summary: {
      en: "Focus on AoE coverage, projectiles & smooth clear feel",
      de: "Fokus auf AoE-Fläche, Projektile & flüssiges Clear-Spielgefühl",
    },
    primaryIntents: ["clearAoe", "damage"],
    secondaryIntents: ["utilityDefense", "controlSynergy"],
  },
  setup: {
    role: "setup",
    summary: {
      en: "Focus on control, ailments, debuffs & fast application",
      de: "Fokus auf Kontrolle, Ailments, Debuffs & schnelles Auslösen",
    },
    primaryIntents: ["controlSynergy"],
    secondaryIntents: ["utilityDefense", "clearAoe"],
  },
  payoff: {
    role: "payoff",
    summary: {
      en: "Focus on burst damage multipliers & combo payoff",
      de: "Fokus auf Burst-Schadensmultiplikatoren & Kombo-Payoff",
    },
    primaryIntents: ["damage"],
    secondaryIntents: ["controlSynergy", "clearAoe"],
  },
  utility: {
    role: "utility",
    summary: {
      en: "Focus on duration, cooldowns, defense & smooth utility",
      de: "Fokus auf Dauer, Abklingzeit, Defensive & hohen Komfort",
    },
    primaryIntents: ["utilityDefense", "controlSynergy"],
    secondaryIntents: ["clearAoe"],
  },
  spirit: {
    role: "spirit",
    summary: {
      en: "Focus on triggers, persistent utility & reservation value",
      de: "Fokus auf Trigger, dauerhafte Synergien & hohen Nutzwert",
    },
    primaryIntents: ["utilityDefense", "controlSynergy"],
    secondaryIntents: ["damage", "clearAoe"],
  },
};

export function getSkillRoleSupportFocus(
  role: SkillRole,
): SkillRoleSupportFocus {
  return ROLE_SUPPORT_FOCUS[role];
}

export interface SupportBuildUsageRef {
  readonly slotId: string;
  readonly role: SkillRole;
  readonly skillId?: string;
  readonly supportId: string;
  readonly matchKind: "exact" | "gemFamily";
}

export interface SupportExplorerBuildContext {
  readonly plan: BuildPlan;
  readonly currentSlotId: string;
}

export interface SupportExplorerQueryOptions {
  /** Currently socketed support IDs in the active skill slot. */
  readonly socketedSupportIds?: readonly string[];
  /** Controls Lineage support inclusion. Defaults to `"exclude"` (beginner-friendly). */
  readonly lineage?: LineageFilterMode;
  /** Optional minimum support tier (1..5). */
  readonly minTier?: number;
  /** Optional maximum support tier (1..5). */
  readonly maxTier?: number;
  /** Optional explicit allow-list of tiers (e.g. `[1, 2]`). */
  readonly tiers?: readonly number[];
  /**
   * Controls whether regular supports without an explicit tier (`tier === 0`)
   * are kept when a tier filter is active. Defaults to `true`.
   */
  readonly includeUntiered?: boolean;
  /** Free-text search query (matches EN/DE name, family, tags, description, effects, curated notes). */
  readonly searchQuery?: string;
  /** Active UI locale for localized text search. */
  readonly locale?: SupportedLocale;
  /** Open missing combo mechanics in the build (boosts supports with matching `addsProduces`). */
  readonly missingMechanics?: readonly MechanicTag[];
  /** Optional build context used to flag supports already used in other skill slots. */
  readonly buildContext?: SupportExplorerBuildContext;
}

export interface ExploredSupportVariant {
  readonly support: SupportDefinition;
  /** Compact stage label for family switcher buttons (e.g. "I", "II", "III", "Lineage", "T2"). */
  readonly stageLabel: string;
  readonly isSocketed: boolean;
  /**
   * Compatibility of this variant alongside all *other* socketed supports
   * (excluding any already-socketed member of the same `gemFamily`, so stage
   * upgrades I -> II -> III can be previewed cleanly).
   */
  readonly compatibilityWithOtherSocketed: SupportCompatibilityResult;
  /** Other slots in the build currently using this exact support or its `gemFamily`. */
  readonly usedInOtherSlots: readonly SupportBuildUsageRef[];
}

export interface ExploredSupportGroup {
  readonly gemFamily: string;
  readonly variants: readonly ExploredSupportVariant[];
  /** Currently socketed variant ID in this family, if any. */
  readonly socketedSupportId?: string;
  /** Initial variant ID to display on the card (socketed variant if present, else first variant). */
  readonly defaultSelectedSupportId: string;
  readonly isLineageOnly: boolean;
  readonly hasLineage: boolean;
  /** Transparent role-aware recommendation score used to rank "Recommended for Role". */
  readonly recommendationScore: number;
  /** Categories this family belongs to (always includes at least one intent category). */
  readonly categories: readonly SupportExplorerCategory[];
  /** Open build combo gaps that at least one variant in this family helps close via `addsProduces`. */
  readonly fillsMissingMechanics: readonly MechanicTag[];
  /** Deduplicated cross-slot usages across other slots in the build. */
  readonly usedInOtherSlots: readonly SupportBuildUsageRef[];
}

export interface SupportExplorerResult {
  /** Number of individual compatible supports matching all active filters & search. */
  readonly totalCompatibleSupports: number;
  /** Number of compatible `gemFamily` groups matching all active filters & search. */
  readonly totalCompatibleFamilies: number;
  /** Total compatible Lineage supports for this skill (ignoring the Lineage toggle, helpful for UI counts). */
  readonly compatibleLineageCount: number;
  /** Total compatible regular untiered (`tier === 0`, non-Lineage) supports for this skill. */
  readonly compatibleUntieredCount: number;
  /** Sorted non-zero tiers available among compatible supports for this skill (e.g. `[1, 2, 3, 4, 5]`). */
  readonly availableTiers: readonly number[];
  /** All matching family groups (sorted by recommendation score desc, then gemFamily asc). */
  readonly groups: readonly ExploredSupportGroup[];
  /** Matching family groups partitioned into the 5 explorer categories. */
  readonly groupsByCategory: Readonly<
    Record<SupportExplorerCategory, readonly ExploredSupportGroup[]>
  >;
  /** Number of family groups in each category. */
  readonly categoryCounts: Readonly<Record<SupportExplorerCategory, number>>;
}

const ROLE_INTENT_WEIGHTS: Readonly<
  Record<SkillRole, Readonly<Record<SupportIntent, number>>>
> = {
  clear: {
    clearAoe: 40,
    damage: 24,
    utilityDefense: 14,
    controlSynergy: 10,
  },
  setup: {
    controlSynergy: 42,
    utilityDefense: 18,
    clearAoe: 14,
    damage: 4,
  },
  payoff: {
    damage: 44,
    controlSynergy: 14,
    clearAoe: 8,
    utilityDefense: 6,
  },
  utility: {
    utilityDefense: 42,
    controlSynergy: 28,
    clearAoe: 10,
    damage: 4,
  },
  spirit: {
    utilityDefense: 34,
    controlSynergy: 28,
    damage: 20,
    clearAoe: 14,
  },
};

const ROLE_BONUS_EFFECT_KINDS: Readonly<
  Record<SkillRole, ReadonlySet<SupportEffectKind>>
> = {
  clear: new Set<SupportEffectKind>([
    "areaOfEffect",
    "additionalProjectiles",
    "chain",
    "fork",
    "pierce",
    "aftershock",
    "moreSpeed",
    "increasedSpeed",
  ]),
  setup: new Set<SupportEffectKind>([
    "ailmentBuildup",
    "armourBreak",
    "stunBuildup",
    "chargeGeneration",
    "moreSpeed",
    "increasedSpeed",
    "areaOfEffect",
  ]),
  payoff: new Set<SupportEffectKind>([
    "moreDamage",
    "comboPayoff",
    "penetration",
    "crit",
    "addedDamage",
  ]),
  utility: new Set<SupportEffectKind>([
    "duration",
    "cooldownRecovery",
    "manaEfficiency",
    "defense",
    "leechRecovery",
  ]),
  spirit: new Set<SupportEffectKind>([
    "trigger",
    "manaEfficiency",
    "defense",
    "ailmentBuildup",
    "duration",
  ]),
};

const RECOMMENDED_SCORE_THRESHOLD = 28;

/**
 * Computes a compact, unambiguous stage/variant label for switching between
 * members of a `gemFamily` (e.g. `"I"`, `"II"`, `"III"`, `"Frantic Rapid Attacks"`,
 * or `"Rigwald's Ferocity · Lineage"`).
 */
export function getSupportVariantStageLabel(
  support: Pick<SupportDefinition, "name" | "tier" | "isLineage">,
  gemFamily?: string,
): string {
  const normalizedFamily = gemFamily?.trim().toLowerCase();
  const romanMatch = /^(.*)\s+(I|II|III|IV|V)$/.exec(support.name);
  if (romanMatch?.[1] && romanMatch[2]) {
    const baseName = romanMatch[1].trim().toLowerCase();
    const numeral = romanMatch[2];
    if (!normalizedFamily || baseName === normalizedFamily) {
      return support.isLineage ? `${numeral} · Lineage` : numeral;
    }
    return support.isLineage ? `${support.name} · Lineage` : support.name;
  }

  if (
    normalizedFamily &&
    support.name.trim().toLowerCase() === normalizedFamily
  ) {
    return support.isLineage ? "Lineage" : "I";
  }

  if (support.isLineage) {
    return `${support.name} · Lineage`;
  }

  return support.name;
}

function buildOtherSlotsUsageIndex(
  buildContext: SupportExplorerBuildContext | undefined,
  supportsById: ReadonlyMap<string, SupportDefinition>,
): {
  readonly bySupportId: ReadonlyMap<string, readonly SupportBuildUsageRef[]>;
  readonly byGemFamily: ReadonlyMap<string, readonly SupportBuildUsageRef[]>;
} {
  const bySupportId = new Map<string, SupportBuildUsageRef[]>();
  const byGemFamily = new Map<string, SupportBuildUsageRef[]>();

  if (!buildContext) {
    return { bySupportId, byGemFamily };
  }

  for (const slot of buildContext.plan.skillSlots) {
    if (slot.id === buildContext.currentSlotId) {
      continue;
    }

    const activeVariant = getActiveSupportVariant(slot);
    if (!activeVariant || activeVariant.supportIds.length === 0) {
      continue;
    }

    for (const supportId of activeVariant.supportIds) {
      const exactRef: SupportBuildUsageRef = {
        slotId: slot.id,
        role: slot.role,
        ...(slot.skillId ? { skillId: slot.skillId } : {}),
        supportId,
        matchKind: "exact",
      };
      const existingExact = bySupportId.get(supportId);
      if (existingExact) {
        existingExact.push(exactRef);
      } else {
        bySupportId.set(supportId, [exactRef]);
      }

      const resolved = supportsById.get(supportId);
      if (resolved && resolved.gemFamily.length > 0) {
        const familyRef: SupportBuildUsageRef = {
          slotId: slot.id,
          role: slot.role,
          ...(slot.skillId ? { skillId: slot.skillId } : {}),
          supportId,
          matchKind: "gemFamily",
        };
        const existingFamily = byGemFamily.get(resolved.gemFamily);
        if (existingFamily) {
          existingFamily.push(familyRef);
        } else {
          byGemFamily.set(resolved.gemFamily, [familyRef]);
        }
      }
    }
  }

  return { bySupportId, byGemFamily };
}

function resolveUsageRefsForSupport(
  support: Pick<SupportDefinition, "id" | "gemFamily">,
  usageIndex: ReturnType<typeof buildOtherSlotsUsageIndex>,
): readonly SupportBuildUsageRef[] {
  const result: SupportBuildUsageRef[] = [];
  const seenSlots = new Set<string>();

  for (const ref of usageIndex.bySupportId.get(support.id) ?? []) {
    const key = `${ref.slotId}:${ref.supportId}`;
    if (seenSlots.has(key)) continue;
    seenSlots.add(key);
    result.push(ref);
  }

  if (support.gemFamily.length > 0) {
    for (const ref of usageIndex.byGemFamily.get(support.gemFamily) ?? []) {
      const key = `${ref.slotId}:${ref.supportId}`;
      if (seenSlots.has(key)) continue;
      seenSlots.add(key);
      result.push(ref);
    }
  }

  return result;
}

function matchesSearchQuery(
  gemFamily: string,
  variants: readonly SupportDefinition[],
  rawQuery: string,
  locale: SupportedLocale,
): boolean {
  const trimmed = rawQuery.trim().toLowerCase();
  if (trimmed.length === 0) {
    return true;
  }

  const tokens = trimmed.split(/\s+/).filter((token) => token.length > 0);
  if (tokens.length === 0) {
    return true;
  }

  const parts: string[] = [gemFamily.toLowerCase()];
  for (const variant of variants) {
    parts.push(variant.name.toLowerCase());
    const localizedName = resolveLocalizedText(variant.localizedName, locale);
    if (localizedName) {
      parts.push(localizedName.toLowerCase());
    }
    if (variant.localizedName.de) {
      parts.push(variant.localizedName.de.toLowerCase());
    }
    parts.push(variant.description.toLowerCase());
    parts.push(variant.tagString.toLowerCase());
    for (const tag of variant.tags) {
      parts.push(tag.toLowerCase());
    }
    for (const effect of variant.effects) {
      parts.push(effect.label.toLowerCase());
    }
    for (const drawback of variant.drawbacks) {
      parts.push(drawback.label.toLowerCase());
    }
    for (const mechanic of variant.addsProduces) {
      parts.push(mechanic.toLowerCase());
    }
    if (variant.feelSummary) {
      parts.push(variant.feelSummary.en.toLowerCase());
      if (variant.feelSummary.de) {
        parts.push(variant.feelSummary.de.toLowerCase());
      }
    }
    if (variant.curatedNotes) {
      parts.push(variant.curatedNotes.en.toLowerCase());
      if (variant.curatedNotes.de) {
        parts.push(variant.curatedNotes.de.toLowerCase());
      }
    }
  }

  const haystack = parts.join(" ");
  return tokens.every((token) => haystack.includes(token));
}

function scoreSupportForRole(
  support: SupportDefinition,
  role: SkillRole,
  missingMechanicsSet: ReadonlySet<MechanicTag>,
): {
  readonly score: number;
  readonly fillsMissingMechanics: readonly MechanicTag[];
} {
  let score = 0;

  const intentWeights = ROLE_INTENT_WEIGHTS[role];
  let bestIntentWeight = 0;
  let secondaryIntentBonus = 0;
  for (const intent of support.intents) {
    const weight = intentWeights[intent];
    if (weight > bestIntentWeight) {
      secondaryIntentBonus += Math.floor(bestIntentWeight * 0.25);
      bestIntentWeight = weight;
    } else {
      secondaryIntentBonus += Math.floor(weight * 0.25);
    }
  }
  score += bestIntentWeight + Math.min(secondaryIntentBonus, 12);

  const bonusKinds = ROLE_BONUS_EFFECT_KINDS[role];
  let matchedBonusKinds = 0;
  for (const effect of support.effects) {
    if (bonusKinds.has(effect.kind)) {
      matchedBonusKinds += 1;
    }
  }
  score += Math.min(matchedBonusKinds, 2) * 8;

  if (role === "setup" && support.addsProduces.length > 0) {
    score += 14;
  }

  const fillsMissingMechanics = support.addsProduces.filter((mechanic) =>
    missingMechanicsSet.has(mechanic),
  );
  if (fillsMissingMechanics.length > 0) {
    score += 50 + (fillsMissingMechanics.length - 1) * 15;
  }

  // Role-specific trade-off sensitivity
  if (
    role === "payoff" &&
    support.drawbacks.some((drawback) => drawback.kind === "lessDamage")
  ) {
    score -= 18;
  }
  if (
    role === "clear" &&
    support.drawbacks.some((drawback) => drawback.kind === "lessArea")
  ) {
    score -= 18;
  }

  if (support.isCurated) {
    score += 10;
  }
  if (support.manaMultiplier === 0) {
    score += 4;
  }

  return {
    score,
    fillsMissingMechanics,
  };
}

function compareExploredGroups(
  a: ExploredSupportGroup,
  b: ExploredSupportGroup,
  sortByRecommendation: boolean,
): number {
  if (sortByRecommendation && a.recommendationScore !== b.recommendationScore) {
    return b.recommendationScore - a.recommendationScore;
  }

  const aCurated = a.variants.some((variant) => variant.support.isCurated);
  const bCurated = b.variants.some((variant) => variant.support.isCurated);
  if (!sortByRecommendation && aCurated !== bCurated) {
    return aCurated ? -1 : 1;
  }

  if (a.recommendationScore !== b.recommendationScore) {
    return b.recommendationScore - a.recommendationScore;
  }

  return a.gemFamily.localeCompare(b.gemFamily, "en");
}

/**
 * Context-aware support discovery for a single skill slot in the Micro Workbench:
 * - Strictly uses `packages/domain` RPN compatibility (`getCompatibleSupports`)
 * - Separates Lineage (`include` / `exclude` / `only`) and `includeUntiered`
 * - Groups variants by `gemFamily` (I / II / III) with stage labels
 * - Categorizes & ranks supports by macro role + open build combo gaps
 * - Flags supports already socketed in other slots of the active build
 */
export function exploreCompatibleSupports(
  skill: SkillDefinition,
  role: SkillRole,
  allSupports: readonly SupportDefinition[],
  options: SupportExplorerQueryOptions = {},
): SupportExplorerResult {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const lineageMode: LineageFilterMode = options.lineage ?? "exclude";
  const missingMechanicsSet = new Set<MechanicTag>(
    options.missingMechanics ?? [],
  );

  const supportsById = new Map<string, SupportDefinition>(
    allSupports.map((support) => [support.id, support]),
  );

  const socketedIds = options.socketedSupportIds ?? [];
  const socketedIdSet = new Set(socketedIds);
  const resolvedSocketedSupports: SupportDefinition[] = [];
  for (const id of socketedIds) {
    const resolved = supportsById.get(id);
    if (resolved) {
      resolvedSocketedSupports.push(resolved);
    }
  }

  // First evaluate all base-compatible supports for this skill (ignoring Lineage/tier filters)
  // so we can report accurate available tiers, Lineage counts, and untiered counts.
  const allBaseCompatible = getCompatibleSupports(skill, allSupports, {
    lineage: "include",
    respectSocketedSupports: false,
  });

  let compatibleLineageCount = 0;
  let compatibleUntieredCount = 0;
  const tierSet = new Set<number>();
  for (const support of allBaseCompatible) {
    if (support.isLineage) {
      compatibleLineageCount += 1;
    } else if (support.tier === 0) {
      compatibleUntieredCount += 1;
    } else if (support.tier > 0) {
      tierSet.add(support.tier);
    }
  }
  const availableTiers = [...tierSet].sort((a, b) => a - b);

  // Now apply the active Lineage & Tier filters strictly via S2.1
  const filterOptions: SupportFilterOptions = {
    lineage: lineageMode,
    ...(options.minTier !== undefined ? { minTier: options.minTier } : {}),
    ...(options.maxTier !== undefined ? { maxTier: options.maxTier } : {}),
    ...(options.tiers !== undefined ? { tiers: options.tiers } : {}),
    ...(options.includeUntiered !== undefined
      ? { includeUntiered: options.includeUntiered }
      : {}),
  };

  const filteredCompatible = getCompatibleSupports(skill, allBaseCompatible, {
    ...filterOptions,
    respectSocketedSupports: false,
  });

  const rawFamilyGroups = groupSupportsByFamily(
    filteredCompatible,
    resolvedSocketedSupports,
  );

  const usageIndex = buildOtherSlotsUsageIndex(
    options.buildContext,
    supportsById,
  );

  const exploredGroups: ExploredSupportGroup[] = [];
  let totalCompatibleSupports = 0;

  for (const group of rawFamilyGroups) {
    if (
      options.searchQuery &&
      !matchesSearchQuery(
        group.gemFamily,
        group.supports,
        options.searchQuery,
        locale,
      )
    ) {
      continue;
    }

    totalCompatibleSupports += group.supports.length;

    // Socketed supports excluding any member of this same gemFamily so switching
    // I <-> II <-> III within the family checks compatibility cleanly.
    const otherSocketedOutsideFamily = resolvedSocketedSupports.filter(
      (socketed) =>
        group.gemFamily.length === 0 || socketed.gemFamily !== group.gemFamily,
    );

    const groupUsedInOtherSlots: SupportBuildUsageRef[] = [];
    const seenGroupUsageKeys = new Set<string>();
    const groupMissingMechanics = new Set<MechanicTag>();
    const intentSet = new Set<SupportIntent>();

    let bestVariantScore = Number.NEGATIVE_INFINITY;

    const exploredVariants: ExploredSupportVariant[] = group.supports.map(
      (support) => {
        const isSocketed = socketedIdSet.has(support.id);
        const compatibilityWithOtherSocketed = checkSupportCompatibility(
          skill,
          support,
          otherSocketedOutsideFamily,
        );
        const usedInOtherSlots = resolveUsageRefsForSupport(
          support,
          usageIndex,
        );

        for (const ref of usedInOtherSlots) {
          const key = `${ref.slotId}:${ref.supportId}`;
          if (!seenGroupUsageKeys.has(key)) {
            seenGroupUsageKeys.add(key);
            groupUsedInOtherSlots.push(ref);
          }
        }

        for (const intent of support.intents) {
          intentSet.add(intent);
        }

        const { score, fillsMissingMechanics } = scoreSupportForRole(
          support,
          role,
          missingMechanicsSet,
        );
        if (score > bestVariantScore) {
          bestVariantScore = score;
        }
        for (const mechanic of fillsMissingMechanics) {
          groupMissingMechanics.add(mechanic);
        }

        return {
          support,
          stageLabel: getSupportVariantStageLabel(support, group.gemFamily),
          isSocketed,
          compatibilityWithOtherSocketed,
          usedInOtherSlots,
        };
      },
    );

    if (exploredVariants.length === 0) {
      continue;
    }

    const categories: SupportExplorerCategory[] = [];
    const fillsMissingMechanics = [...groupMissingMechanics];

    const isRecommended =
      bestVariantScore >= RECOMMENDED_SCORE_THRESHOLD ||
      fillsMissingMechanics.length > 0;
    if (isRecommended) {
      categories.push("recommended");
    }

    if (intentSet.size === 0) {
      // Ensure the small number of unclassified supports remain discoverable in the 5 tabs.
      categories.push("utilityDefense");
    } else {
      for (const intent of [
        "damage",
        "clearAoe",
        "controlSynergy",
        "utilityDefense",
      ] as const) {
        if (intentSet.has(intent)) {
          categories.push(intent);
        }
      }
    }

    const defaultSelectedSupportId =
      group.socketedSupportId ?? exploredVariants[0]!.support.id;

    exploredGroups.push({
      gemFamily: group.gemFamily,
      variants: exploredVariants,
      ...(group.socketedSupportId
        ? { socketedSupportId: group.socketedSupportId }
        : {}),
      defaultSelectedSupportId,
      isLineageOnly: group.isLineageOnly,
      hasLineage: group.hasLineage,
      recommendationScore: bestVariantScore,
      categories,
      fillsMissingMechanics,
      usedInOtherSlots: groupUsedInOtherSlots,
    });
  }

  const sortedAllGroups = [...exploredGroups].sort((a, b) =>
    compareExploredGroups(a, b, true),
  );

  const recommended = sortedAllGroups.filter((group) =>
    group.categories.includes("recommended"),
  );
  const damage = exploredGroups
    .filter((group) => group.categories.includes("damage"))
    .sort((a, b) => compareExploredGroups(a, b, false));
  const clearAoe = exploredGroups
    .filter((group) => group.categories.includes("clearAoe"))
    .sort((a, b) => compareExploredGroups(a, b, false));
  const controlSynergy = exploredGroups
    .filter((group) => group.categories.includes("controlSynergy"))
    .sort((a, b) => compareExploredGroups(a, b, false));
  const utilityDefense = exploredGroups
    .filter((group) => group.categories.includes("utilityDefense"))
    .sort((a, b) => compareExploredGroups(a, b, false));

  const groupsByCategory: Record<
    SupportExplorerCategory,
    readonly ExploredSupportGroup[]
  > = {
    recommended,
    damage,
    clearAoe,
    controlSynergy,
    utilityDefense,
  };

  const categoryCounts: Record<SupportExplorerCategory, number> = {
    recommended: recommended.length,
    damage: damage.length,
    clearAoe: clearAoe.length,
    controlSynergy: controlSynergy.length,
    utilityDefense: utilityDefense.length,
  };

  return {
    totalCompatibleSupports,
    totalCompatibleFamilies: exploredGroups.length,
    compatibleLineageCount,
    compatibleUntieredCount,
    availableTiers,
    groups: sortedAllGroups,
    groupsByCategory,
    categoryCounts,
  };
}
