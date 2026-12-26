import type {
  LocalizedText,
  SkillCoreEffectGroup,
  StatValue,
} from "@poe2-planner/domain";
import { GENERIC_STAT_TRANSLATION_SCOPES } from "./config.js";
import type { RawQualityStat, RawSkillStatSet } from "./lua-ast.js";

export interface RepoeStatValueHandler {
  readonly type: "noop" | "int" | "string" | "relational";
  readonly addend?: number | null;
  readonly divisor?: number | null;
  readonly multiplier?: number | null;
  readonly precision?: number | null;
  readonly fixed?: boolean | null;
  readonly values?: Readonly<Record<string, string>> | null;
}

export interface RepoeStatCondition {
  readonly min: number | null;
  readonly max: number | null;
  readonly negated: boolean | null;
}

export interface RepoeStatVariant {
  readonly condition: readonly RepoeStatCondition[];
  readonly format: readonly string[];
  readonly index_handlers: readonly (readonly string[])[];
  readonly string: string;
}

export interface RepoeStatTranslationEntry {
  readonly ids: readonly string[];
  readonly hidden?: boolean | null;
  readonly English?: readonly RepoeStatVariant[] | null;
  readonly German?: readonly RepoeStatVariant[] | null;
}

interface MergedTranslationEntry {
  readonly ids: readonly string[];
  readonly hidden: boolean;
  readonly english: readonly RepoeStatVariant[];
  readonly german: readonly RepoeStatVariant[];
}

interface ScopeIndex {
  readonly entriesByStatId: ReadonlyMap<string, readonly MergedTranslationEntry[]>;
}

export interface StatTranslationCatalog {
  readonly handlers: Readonly<Record<string, RepoeStatValueHandler>>;
  readonly scopes: ReadonlyMap<string, ScopeIndex>;
}

const GENERIC_SCOPE_SET = new Set<string>(GENERIC_STAT_TRANSLATION_SCOPES);

const DEFAULT_FALLBACK_CHAIN: readonly string[] = [
  "skill_stat_descriptions",
  "active_skill_gem_stat_descriptions",
  "gem_stat_descriptions",
  "meta_gem_stat_descriptions",
  "stat_descriptions",
];

const META_FALLBACK_CHAIN: readonly string[] = [
  "meta_gem_stat_descriptions",
  "skill_stat_descriptions",
  "active_skill_gem_stat_descriptions",
  "gem_stat_descriptions",
  "stat_descriptions",
];

/**
 * Maps a PoB2 `statDescriptionScope` name to its English and German RePoE relative paths.
 * Nested statset scopes such as `spark_statset_0` live at `spark/statset_0.json` in RePoE.
 */
export function mapScopeToRepoePaths(scope: string): {
  readonly en: string;
  readonly de: string;
  readonly isGeneric: boolean;
} {
  if (GENERIC_SCOPE_SET.has(scope)) {
    return {
      en: `data/stat_translations/${scope}.json`,
      de: `data/German/stat_translations/${scope}.json`,
      isGeneric: true,
    };
  }
  const mapped = scope.replace(/_(statset_\d+)$/, "/$1");
  return {
    en: `data/stat_translations/specific_skill_stat_descriptions/${mapped}.json`,
    de: `data/German/stat_translations/specific_skill_stat_descriptions/${mapped}.json`,
    isGeneric: false,
  };
}

function buildScopeIndex(
  enEntries: readonly RepoeStatTranslationEntry[],
  deEntries: readonly RepoeStatTranslationEntry[],
): ScopeIndex {
  const deQueues = new Map<string, RepoeStatTranslationEntry[]>();
  for (const deEntry of deEntries) {
    const key = deEntry.ids.join("|");
    const list = deQueues.get(key);
    if (list) {
      list.push(deEntry);
    } else {
      deQueues.set(key, [deEntry]);
    }
  }

  const entriesByStatId = new Map<string, MergedTranslationEntry[]>();
  for (const enEntry of enEntries) {
    const key = enEntry.ids.join("|");
    const deEntry = deQueues.get(key)?.shift();
    const merged: MergedTranslationEntry = {
      ids: enEntry.ids,
      hidden: Boolean(enEntry.hidden) || Boolean(deEntry?.hidden),
      english: enEntry.English ?? [],
      german: deEntry?.German ?? enEntry.German ?? [],
    };
    for (const statId of merged.ids) {
      const bucket = entriesByStatId.get(statId);
      if (bucket) {
        bucket.push(merged);
      } else {
        entriesByStatId.set(statId, [merged]);
      }
    }
  }

  return { entriesByStatId };
}

export function buildStatTranslationCatalog(params: {
  readonly handlersJson: string;
  readonly scopeRawFiles: ReadonlyMap<
    string,
    { readonly en?: string; readonly de?: string }
  >;
}): StatTranslationCatalog {
  const handlers = JSON.parse(params.handlersJson) as Record<
    string,
    RepoeStatValueHandler
  >;
  const scopes = new Map<string, ScopeIndex>();

  for (const [scopeName, files] of params.scopeRawFiles) {
    const enEntries = files.en
      ? (JSON.parse(files.en) as RepoeStatTranslationEntry[])
      : [];
    const deEntries = files.de
      ? (JSON.parse(files.de) as RepoeStatTranslationEntry[])
      : [];
    if (enEntries.length > 0 || deEntries.length > 0) {
      scopes.set(scopeName, buildScopeIndex(enEntries, deEntries));
    }
  }

  return { handlers, scopes };
}

function matchesCondition(value: number, cond: RepoeStatCondition | undefined): boolean {
  if (!cond) return true;
  const geMin = cond.min === null || value >= cond.min;
  const leMax = cond.max === null || value <= cond.max;
  const inBounds = geMin && leMax;
  return cond.negated ? !inBounds : inBounds;
}

function matchesVariant(
  values: readonly number[],
  variant: RepoeStatVariant,
): boolean {
  for (let i = 0; i < variant.condition.length; i += 1) {
    const value = values[i] ?? 0;
    if (!matchesCondition(value, variant.condition[i])) {
      return false;
    }
  }
  return true;
}

function variantFitsPresentStats(
  variant: RepoeStatVariant,
  presentMask: readonly boolean[],
): boolean {
  let usesAtLeastOnePresent = false;
  for (let i = 0; i < presentMask.length; i += 1) {
    const fmt = variant.format[i] ?? "#";
    const isIgnored = fmt === "ignore";
    if (presentMask[i]) {
      if (!isIgnored) {
        usesAtLeastOnePresent = true;
      }
    } else if (!isIgnored && variant.string.includes(`{${i}}`)) {
      // Variant would render a placeholder for an absent (0) stat
      return false;
    }
  }
  return usesAtLeastOnePresent || presentMask.every((p) => !p);
}

function selectVariant(
  variants: readonly RepoeStatVariant[],
  valuesLv1: readonly number[],
  valuesLv20: readonly number[],
  presentMask: readonly boolean[],
): RepoeStatVariant | undefined {
  // Pass 1: exact match on both levels AND only formats stats that are actually present
  for (const variant of variants) {
    if (
      matchesVariant(valuesLv1, variant) &&
      matchesVariant(valuesLv20, variant) &&
      variantFitsPresentStats(variant, presentMask)
    ) {
      return variant;
    }
  }
  // Pass 2: exact match on both levels (fallback for rules where a 0-stat is still rendered)
  for (const variant of variants) {
    if (matchesVariant(valuesLv1, variant) && matchesVariant(valuesLv20, variant)) {
      return variant;
    }
  }
  // Pass 3: match on Lv. 20 (preferring clean present-stat fit)
  for (const variant of variants) {
    if (
      matchesVariant(valuesLv20, variant) &&
      variantFitsPresentStats(variant, presentMask)
    ) {
      return variant;
    }
  }
  for (const variant of variants) {
    if (matchesVariant(valuesLv20, variant)) {
      return variant;
    }
  }
  // Pass 4: match on Lv. 1
  for (const variant of variants) {
    if (matchesVariant(valuesLv1, variant)) {
      return variant;
    }
  }
  return undefined;
}

interface FormattedScalar {
  readonly kind: "number" | "text";
  readonly num: number;
  readonly text: string;
}

function cleanNumberString(value: number, precision?: number | null, fixed?: boolean | null): string {
  const normalized = Object.is(value, -0) ? 0 : value;
  if (precision !== null && precision !== undefined) {
    const fixedStr = normalized.toFixed(precision);
    if (fixed) {
      return fixedStr;
    }
    return String(Number(fixedStr));
  }
  const rounded = Math.round(normalized * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function applyIndexHandlers(
  rawValue: number,
  handlerNames: readonly string[] | undefined,
  handlers: Readonly<Record<string, RepoeStatValueHandler>>,
): FormattedScalar {
  let num = rawValue;
  let lastPrecision: number | null | undefined;
  let lastFixed: boolean | null | undefined;

  for (const name of handlerNames ?? []) {
    const def = handlers[name];
    if (!def) continue;
    if (def.type === "relational" && def.values) {
      const lookup = def.values[String(Math.round(num))];
      if (lookup !== undefined) {
        return { kind: "text", num, text: lookup };
      }
      continue;
    }
    if (def.type === "int") {
      if (def.multiplier !== null && def.multiplier !== undefined) {
        num *= def.multiplier;
      }
      if (def.divisor !== null && def.divisor !== undefined && def.divisor !== 0) {
        num /= def.divisor;
      }
      if (def.addend !== null && def.addend !== undefined) {
        num += def.addend;
      }
      if (def.precision !== null && def.precision !== undefined) {
        lastPrecision = def.precision;
        lastFixed = def.fixed;
      }
    }
  }

  return {
    kind: "number",
    num,
    text: cleanNumberString(num, lastPrecision, lastFixed),
  };
}

/**
 * Strips PoE 2 rich-text markup (`<tag>{inner}`, `[Key|Label]`, `[Key]`) into plain text.
 */
export function stripPoeStatMarkup(raw: string): string {
  let out = raw;
  // Unwrap `<tag>{content}` iteratively to support nested tags
  let prev = "";
  while (out !== prev) {
    prev = out;
    out = out.replace(/<[^<>]+>\{([^{}]*)\}/g, "$1");
  }
  // `[Key|Label]` -> `Label`
  out = out.replace(/\[[^|\]]+\|([^\]]+)\]/g, "$1");
  // `[Key]` -> `Key`
  out = out.replace(/\[([^\]]+)\]/g, "$1");
  return out;
}

/**
 * Splits PoE 2 `@` key/value table syntax and newlines into clean display lines.
 * E.g. `"Initial Pulse Exposure\nExposure per pulse@30%\n2%"` ->
 * `["Initial Pulse Exposure: 30%", "Exposure per pulse: 2%"]`.
 */
export function expandStatLines(raw: string): string[] {
  const cleaned = stripPoeStatMarkup(raw).replace(/\r\n/g, "\n");
  const rawLines: string[] = [];

  const atIdx = cleaned.indexOf("@");
  if (atIdx !== -1 && cleaned.indexOf("@", atIdx + 1) === -1) {
    const left = cleaned
      .slice(0, atIdx)
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const right = cleaned
      .slice(atIdx + 1)
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (left.length > 0 && left.length === right.length) {
      for (let i = 0; i < left.length; i += 1) {
        rawLines.push(`${left[i]}: ${right[i]}`);
      }
    } else {
      for (const line of cleaned.replaceAll("@", ": ").split("\n")) {
        rawLines.push(line);
      }
    }
  } else {
    const splitLines = cleaned
      .replaceAll("@", ": ")
      .split("\n")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    // Re-join soft mid-sentence line wraps (e.g. "...with 30%\nless damage")
    for (const part of splitLines) {
      if (rawLines.length > 0 && /^[a-zäöüß]/.test(part)) {
        rawLines[rawLines.length - 1] = `${rawLines[rawLines.length - 1]} ${part}`;
      } else {
        rawLines.push(part);
      }
    }
  }

  return rawLines
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .filter((line) => line.length > 0);
}

function renderVariantLines(
  variant: RepoeStatVariant,
  valuesLv1: readonly number[],
  valuesLv20: readonly number[],
  handlers: Readonly<Record<string, RepoeStatValueHandler>>,
): string[] {
  const formattedPerIndex: Array<{
    readonly v1: FormattedScalar;
    readonly v20: FormattedScalar;
    readonly isRange: boolean;
    readonly format: string;
  }> = [];

  let rangeCount = 0;
  for (let i = 0; i < variant.format.length; i += 1) {
    const fmt = variant.format[i] ?? "#";
    const v1 = applyIndexHandlers(
      valuesLv1[i] ?? 0,
      variant.index_handlers[i],
      handlers,
    );
    const v20 = applyIndexHandlers(
      valuesLv20[i] ?? 0,
      variant.index_handlers[i],
      handlers,
    );
    const isRange = fmt !== "ignore" && v1.text !== v20.text;
    if (isRange && variant.string.includes(`{${i}}`)) {
      rangeCount += 1;
    }
    formattedPerIndex.push({ v1, v20, isRange, format: fmt });
  }

  let rendered = variant.string;
  for (let i = 0; i < formattedPerIndex.length; i += 1) {
    const item = formattedPerIndex[i]!;
    if (item.format === "ignore") continue;

    let replacement: string;
    if (!item.isRange) {
      if (item.format === "+#" && item.v1.kind === "number" && item.v1.num >= 0) {
        replacement = `+${item.v1.text}`;
      } else {
        replacement = item.v1.text;
      }
    } else {
      const rangeBody = `${item.v1.text}–${item.v20.text}`;
      const wrapParens = rangeCount >= 2;
      if (
        item.format === "+#" &&
        item.v1.kind === "number" &&
        item.v20.kind === "number" &&
        item.v1.num >= 0 &&
        item.v20.num >= 0
      ) {
        replacement = wrapParens ? `+(${rangeBody})` : `+${rangeBody}`;
      } else {
        replacement = wrapParens ? `(${rangeBody})` : rangeBody;
      }
    }

    rendered = rendered.replaceAll(`{${i}}`, replacement);
  }

  // Drop lines with unresolved numeric placeholders (safety guard)
  if (/\{\d+\}/.test(rendered)) {
    return [];
  }

  return expandStatLines(rendered);
}

interface StatRange {
  readonly lv1: number;
  readonly lv20: number;
}

function getScopeChain(scope: string | undefined): readonly string[] {
  if (!scope) return DEFAULT_FALLBACK_CHAIN;
  if (scope === "meta_gem_stat_descriptions") {
    return META_FALLBACK_CHAIN;
  }
  if (GENERIC_SCOPE_SET.has(scope)) {
    return [scope, ...DEFAULT_FALLBACK_CHAIN.filter((s) => s !== scope)];
  }
  return [scope, ...DEFAULT_FALLBACK_CHAIN];
}

function translateStatMap(params: {
  readonly statRanges: ReadonlyMap<string, StatRange>;
  readonly statOrder: readonly string[];
  readonly scope: string | undefined;
  readonly catalog: StatTranslationCatalog;
}): LocalizedText[] {
  const chain = getScopeChain(params.scope);
  const consumed = new Set<string>();
  const lines: LocalizedText[] = [];
  const seenEnLines = new Set<string>();

  for (const statId of params.statOrder) {
    if (consumed.has(statId)) continue;
    const ownRange = params.statRanges.get(statId);
    if (!ownRange || (ownRange.lv1 === 0 && ownRange.lv20 === 0)) {
      continue;
    }

    let resolvedInScope = false;

    for (const scopeName of chain) {
      const scopeIndex = params.catalog.scopes.get(scopeName);
      if (!scopeIndex) continue;
      const entries = scopeIndex.entriesByStatId.get(statId);
      if (!entries || entries.length === 0) continue;

      // Prefer entries that cover more of the skill's present stats (e.g. min+max damage pair)
      const sortedEntries = [...entries].sort((a, b) => {
        const aPresent = a.ids.filter((id) => params.statRanges.has(id)).length;
        const bPresent = b.ids.filter((id) => params.statRanges.has(id)).length;
        return bPresent - aPresent;
      });

      for (const entry of sortedEntries) {
        if (entry.hidden) {
          for (const id of entry.ids) {
            if (params.statRanges.has(id)) {
              consumed.add(id);
            }
          }
          resolvedInScope = true;
          break;
        }

        const valuesLv1 = entry.ids.map(
          (id) => params.statRanges.get(id)?.lv1 ?? 0,
        );
        const valuesLv20 = entry.ids.map(
          (id) => params.statRanges.get(id)?.lv20 ?? 0,
        );
        const presentMask = entry.ids.map((id) => params.statRanges.has(id));

        const enVariant = selectVariant(
          entry.english,
          valuesLv1,
          valuesLv20,
          presentMask,
        );
        if (!enVariant) continue;

        const enLines = renderVariantLines(
          enVariant,
          valuesLv1,
          valuesLv20,
          params.catalog.handlers,
        );
        if (enLines.length === 0) continue;

        const deVariant = selectVariant(
          entry.german,
          valuesLv1,
          valuesLv20,
          presentMask,
        );
        const deLines = deVariant
          ? renderVariantLines(
              deVariant,
              valuesLv1,
              valuesLv20,
              params.catalog.handlers,
            )
          : [];

        for (let i = 0; i < enLines.length; i += 1) {
          const enLine = enLines[i]!;
          if (seenEnLines.has(enLine)) continue;
          seenEnLines.add(enLine);
          const deLine =
            deLines.length === enLines.length ? deLines[i] : undefined;
          lines.push(
            deLine && deLine !== enLine ? { en: enLine, de: deLine } : { en: enLine },
          );
        }

        for (const id of entry.ids) {
          if (params.statRanges.has(id)) {
            consumed.add(id);
          }
        }
        resolvedInScope = true;
        break;
      }

      if (resolvedInScope) {
        break;
      }
    }
  }

  return lines;
}

function buildStatMapFromStatSet(statSet: RawSkillStatSet): {
  readonly statRanges: Map<string, StatRange>;
  readonly statOrder: string[];
} {
  const statRanges = new Map<string, StatRange>();
  const statOrder: string[] = [];

  const record = (id: string, lv1: number, lv20: number) => {
    const existing = statRanges.get(id);
    if (existing) {
      statRanges.set(id, {
        lv1: existing.lv1 + lv1,
        lv20: existing.lv20 + lv20,
      });
    } else {
      statRanges.set(id, { lv1, lv20 });
      statOrder.push(id);
    }
  };

  for (const stat of statSet.constantStats) {
    record(stat.id, stat.value, stat.value);
  }

  for (let i = 0; i < statSet.stats.length; i += 1) {
    const id = statSet.stats[i]!;
    const v1 = statSet.level1Values[i];
    const v20 = statSet.level20Values[i];
    if (v1 === undefined && v20 === undefined) {
      // Flag stat without numeric level entry defaults to 1 in PoB2
      if (!statRanges.has(id)) {
        record(id, 1, 1);
      }
    } else {
      const a = v1 ?? v20 ?? 0;
      const b = v20 ?? v1 ?? 0;
      record(id, a, b);
    }
  }

  return { statRanges, statOrder };
}

export function translateSkillCoreEffects(params: {
  readonly statSets: readonly RawSkillStatSet[];
  readonly qualityStats: readonly RawQualityStat[];
  readonly catalog: StatTranslationCatalog;
}): {
  readonly coreEffects: SkillCoreEffectGroup[];
  readonly qualityEffects: LocalizedText[];
} {
  const coreEffects: SkillCoreEffectGroup[] = [];
  const primaryGroupEnLines = new Set<string>();

  for (let idx = 0; idx < params.statSets.length; idx += 1) {
    const statSet = params.statSets[idx]!;
    const { statRanges, statOrder } = buildStatMapFromStatSet(statSet);
    const rawLines = translateStatMap({
      statRanges,
      statOrder,
      scope: statSet.statDescriptionScope,
      catalog: params.catalog,
    });
    const lines =
      idx === 0
        ? rawLines
        : rawLines.filter((line) => !primaryGroupEnLines.has(line.en));

    if (idx === 0) {
      for (const line of lines) {
        primaryGroupEnLines.add(line.en);
      }
    }

    if (lines.length > 0) {
      coreEffects.push({
        ...(statSet.label ? { label: statSet.label } : {}),
        lines,
      });
    }
  }

  // Quality stats evaluated at 20% quality
  const qualityEffects: LocalizedText[] = [];
  const seenQualityEn = new Set<string>();
  const allStatSetScopes = params.statSets
    .map((s) => s.statDescriptionScope)
    .filter((s): s is string => Boolean(s));

  for (const q of params.qualityStats) {
    const valueAt20 = Math.round(q.perQuality * 20 * 1e6) / 1e6;
    if (valueAt20 === 0) continue;

    const candidateScopes: (string | undefined)[] =
      q.statSetIndices.length > 0
        ? [
            ...q.statSetIndices
              .map((idx) => params.statSets[idx]?.statDescriptionScope)
              .filter((s): s is string => Boolean(s)),
            ...allStatSetScopes,
          ]
        : allStatSetScopes.length > 0
          ? allStatSetScopes
          : [undefined];

    const triedScopes = new Set<string | undefined>();
    for (const scope of candidateScopes) {
      if (triedScopes.has(scope)) continue;
      triedScopes.add(scope);
      const lines = translateStatMap({
        statRanges: new Map([[q.id, { lv1: valueAt20, lv20: valueAt20 }]]),
        statOrder: [q.id],
        scope,
        catalog: params.catalog,
      });
      if (lines.length > 0) {
        for (const line of lines) {
          if (!seenQualityEn.has(line.en)) {
            seenQualityEn.add(line.en);
            qualityEffects.push(line);
          }
        }
        break;
      }
    }
  }

  return { coreEffects, qualityEffects };
}

/**
 * Helper to translate a plain list of constant stats (useful for tests & diagnostics).
 */
export function translateConstantStats(params: {
  readonly constantStats: readonly StatValue[];
  readonly scope?: string;
  readonly catalog: StatTranslationCatalog;
}): LocalizedText[] {
  const statRanges = new Map<string, StatRange>();
  const statOrder: string[] = [];
  for (const s of params.constantStats) {
    statRanges.set(s.id, { lv1: s.value, lv20: s.value });
    statOrder.push(s.id);
  }
  return translateStatMap({
    statRanges,
    statOrder,
    scope: params.scope,
    catalog: params.catalog,
  });
}
