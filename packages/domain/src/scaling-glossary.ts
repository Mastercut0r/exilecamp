import type {
  ScalingGlossaryCategory,
  ScalingGlossaryEntry,
  ScalingGlossaryKey,
  SupportDrawback,
  SupportEffectSummary,
} from "./data-types.js";
import { resolveLocalizedText, type SupportedLocale } from "./i18n.js";
import type { FactorContribution } from "./variant-comparison.js";

export interface ResolvedScalingGlossaryEntry {
  readonly key: ScalingGlossaryKey;
  readonly category: ScalingGlossaryCategory;
  readonly categoryLabel: string;
  readonly title: string;
  readonly summary: string;
  readonly ruleOfThumb?: string;
}

export type ScalingGlossaryCollection =
  | readonly ScalingGlossaryEntry[]
  | ReadonlyMap<ScalingGlossaryKey, ScalingGlossaryEntry>;

const CATEGORY_LABELS: Readonly<
  Record<ScalingGlossaryCategory, Readonly<Record<SupportedLocale, string>>>
> = {
  multiplicative: {
    en: "Multiplicative",
    de: "Multiplikativ",
  },
  additive: {
    en: "Additive",
    de: "Additiv",
  },
  baseScaling: {
    en: "Base Scaling",
    de: "Basis-Skalierung",
  },
  mechanic: {
    en: "Mechanic",
    de: "Mechanik",
  },
  tradeoff: {
    en: "Trade-off",
    de: "Trade-off",
  },
};

const ACCURACY_STAT_RE = /accura[cr]y/i;
const ACCURACY_LABEL_RE = /\baccuracy\b/i;
const REDUCED_LABEL_RE = /\breduced\b/i;
const FINAL_STAT_RE = /_final\b/i;
const ADDITIVE_PERCENT_STAT_RE = /_\+%/;
const GEM_LEVEL_STAT_RE = /gem_level_\+/i;
const GEM_LEVEL_LABEL_RE = /skill gem level/i;

function isReducedStatOrLabel(label: string, statId?: string): boolean {
  if (REDUCED_LABEL_RE.test(label)) {
    return true;
  }
  if (
    statId !== undefined &&
    ADDITIVE_PERCENT_STAT_RE.test(statId) &&
    !FINAL_STAT_RE.test(statId)
  ) {
    return true;
  }
  return false;
}

export function getScalingGlossaryCategoryLabel(
  category: ScalingGlossaryCategory,
  locale: SupportedLocale,
): string {
  return CATEGORY_LABELS[category][locale];
}

export function buildScalingGlossaryIndex(
  entries: readonly ScalingGlossaryEntry[],
): ReadonlyMap<ScalingGlossaryKey, ScalingGlossaryEntry> {
  const map = new Map<ScalingGlossaryKey, ScalingGlossaryEntry>();
  for (const entry of entries) {
    map.set(entry.key, entry);
  }
  return map;
}

function getGlossaryEntryByKey(
  key: ScalingGlossaryKey,
  glossary: ScalingGlossaryCollection,
): ScalingGlossaryEntry | undefined {
  if (glossary instanceof Map) {
    return glossary.get(key);
  }
  return (glossary as readonly ScalingGlossaryEntry[]).find(
    (entry) => entry.key === key,
  );
}

/**
 * Resolves a structured `SupportEffectSummary` to its corresponding
 * `ScalingGlossaryKey` (distinguishing e.g. Accuracy from Increased Damage).
 */
export function resolveEffectGlossaryKey(
  effect: Pick<SupportEffectSummary, "kind" | "label" | "statId" | "value">,
): ScalingGlossaryKey {
  if (
    effect.kind === "increasedDamage" &&
    ((effect.statId !== undefined && ACCURACY_STAT_RE.test(effect.statId)) ||
      ACCURACY_LABEL_RE.test(effect.label))
  ) {
    return "accuracy";
  }

  return effect.kind;
}

/**
 * Resolves a structured `SupportDrawback` to its corresponding
 * `ScalingGlossaryKey`, cleanly separating multiplicative `less` penalties from
 * additive `reduced` penalties.
 */
export function resolveDrawbackGlossaryKey(
  drawback: Pick<SupportDrawback, "kind" | "label" | "statId" | "value">,
): ScalingGlossaryKey {
  if (
    drawback.kind === "lessDamage" &&
    isReducedStatOrLabel(drawback.label, drawback.statId)
  ) {
    return "reducedDamage";
  }

  if (
    drawback.kind === "lessSpeed" &&
    isReducedStatOrLabel(drawback.label, drawback.statId)
  ) {
    return "reducedSpeed";
  }

  return drawback.kind;
}

/**
 * Resolves a `FactorContribution` (used in variant comparison breakdowns) to
 * its `ScalingGlossaryKey`.
 */
export function resolveFactorContributionGlossaryKey(
  contribution: Pick<
    FactorContribution,
    "category" | "mode" | "percentDelta" | "label" | "statId" | "glossaryKey"
  >,
): ScalingGlossaryKey | undefined {
  if (contribution.glossaryKey !== undefined) {
    return contribution.glossaryKey;
  }

  if (contribution.category === "hitDamage") {
    if (
      (contribution.statId !== undefined &&
        GEM_LEVEL_STAT_RE.test(contribution.statId)) ||
      GEM_LEVEL_LABEL_RE.test(contribution.label)
    ) {
      return "gemLevel";
    }
    if (
      contribution.percentDelta !== undefined &&
      contribution.percentDelta < 0
    ) {
      return contribution.mode === "additive" ||
        isReducedStatOrLabel(contribution.label, contribution.statId)
        ? "reducedDamage"
        : "lessDamage";
    }
    return contribution.mode === "additive" ? "increasedDamage" : "moreDamage";
  }

  if (contribution.category === "speed") {
    if (
      contribution.percentDelta !== undefined &&
      contribution.percentDelta < 0
    ) {
      return contribution.mode === "additive" ||
        isReducedStatOrLabel(contribution.label, contribution.statId)
        ? "reducedSpeed"
        : "lessSpeed";
    }
    return contribution.mode === "additive" ? "increasedSpeed" : "moreSpeed";
  }

  if (contribution.category === "mana") {
    return contribution.percentDelta !== undefined &&
      contribution.percentDelta < 0
      ? "manaEfficiency"
      : "manaMultiplier";
  }

  if (contribution.category === "area") {
    return contribution.percentDelta !== undefined &&
      contribution.percentDelta < 0
      ? "lessArea"
      : "areaOfEffect";
  }

  return undefined;
}

/**
 * Resolves a support's numeric mana multiplier delta (e.g. `20` for `+20%`,
 * `-10` for `-10%`, `0` for no penalty) to the appropriate glossary key.
 */
export function resolveManaMultiplierGlossaryKey(
  manaMultiplier: number,
): ScalingGlossaryKey {
  return manaMultiplier < 0 ? "manaEfficiency" : "manaMultiplier";
}

export function resolveLocalizedScalingGlossaryEntry(
  entry: ScalingGlossaryEntry,
  locale: SupportedLocale,
): ResolvedScalingGlossaryEntry {
  const title = resolveLocalizedText(entry.title, locale) ?? entry.title.en;
  const summary =
    resolveLocalizedText(entry.summary, locale) ?? entry.summary.en;
  const ruleOfThumb = resolveLocalizedText(entry.ruleOfThumb, locale);

  return {
    key: entry.key,
    category: entry.category,
    categoryLabel: getScalingGlossaryCategoryLabel(entry.category, locale),
    title,
    summary,
    ...(ruleOfThumb !== undefined ? { ruleOfThumb } : {}),
  };
}

export function lookupScalingGlossaryEntry(
  key: ScalingGlossaryKey | undefined,
  glossary: ScalingGlossaryCollection,
  locale: SupportedLocale,
): ResolvedScalingGlossaryEntry | undefined {
  if (!key) return undefined;
  const entry = getGlossaryEntryByKey(key, glossary);
  if (!entry) return undefined;
  return resolveLocalizedScalingGlossaryEntry(entry, locale);
}

export function lookupEffectGlossaryEntry(
  effect: Pick<SupportEffectSummary, "kind" | "label" | "statId" | "value">,
  glossary: ScalingGlossaryCollection,
  locale: SupportedLocale,
): ResolvedScalingGlossaryEntry | undefined {
  return lookupScalingGlossaryEntry(
    resolveEffectGlossaryKey(effect),
    glossary,
    locale,
  );
}

export function lookupDrawbackGlossaryEntry(
  drawback: Pick<SupportDrawback, "kind" | "label" | "statId" | "value">,
  glossary: ScalingGlossaryCollection,
  locale: SupportedLocale,
): ResolvedScalingGlossaryEntry | undefined {
  return lookupScalingGlossaryEntry(
    resolveDrawbackGlossaryKey(drawback),
    glossary,
    locale,
  );
}

export function lookupFactorContributionGlossaryEntry(
  contribution: Pick<
    FactorContribution,
    "category" | "mode" | "percentDelta" | "label" | "statId" | "glossaryKey"
  >,
  glossary: ScalingGlossaryCollection,
  locale: SupportedLocale,
): ResolvedScalingGlossaryEntry | undefined {
  return lookupScalingGlossaryEntry(
    resolveFactorContributionGlossaryKey(contribution),
    glossary,
    locale,
  );
}
