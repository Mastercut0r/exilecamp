import {
  extractIngameKeywordReferences,
  INGAME_GLOSSARY_TERMS,
  INGAME_KEYWORD_SEED_IDS,
  resolveKeywordReferenceAlias,
  type GeneratedDatasetMeta,
  type GeneratedKeywordsDataset,
  type IngameKeywordEntry,
} from "@poe2-planner/domain";

interface RawRepoeKeywordEntry {
  readonly term?: unknown;
  readonly definition?: unknown;
}

export interface ParseRepoeKeywordsOptions {
  readonly meta: GeneratedDatasetMeta;
  readonly sourceRepo: string;
  readonly sourceRef: string;
  /** Optional raw JSON from `repoe-fork/poe2`'s `data/German/keywords.json`. */
  readonly germanKeywordsJson?: string;
  /** Optional custom seed list (defaults to `INGAME_KEYWORD_SEED_IDS`). */
  readonly seedIds?: readonly string[];
  /**
   * Maximum cross-reference expansion depth from seed keywords.
   * Depth 2 pulls in core referenced gameplay concepts (`Ailments`, `Hit`,
   * `Resistances`, `DamagingAilments`, `Presence`, etc.) while keeping deep
   * map/league chains (`MonsterModifiers` -> `ContainsDelirium` -> `MapBoss`)
   * out of the client bundle.
   */
  readonly maxReferenceDepth?: number;
}

function normalizeKeywordDefinition(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Parses `repoe-fork/poe2`'s `data/keywords.json` (`KeywordPopups`) and builds
 * a compact, deterministically sorted `GeneratedKeywordsDataset` containing
 * all seeded mechanics/skill-tag keywords plus their bounded cross-references.
 */
export function parseRepoeKeywords(
  rawKeywordsJson: string,
  options: ParseRepoeKeywordsOptions,
): GeneratedKeywordsDataset {
  const parsed = JSON.parse(rawKeywordsJson) as Record<
    string,
    RawRepoeKeywordEntry | undefined
  >;
  const parsedDe = options.germanKeywordsJson
    ? (JSON.parse(options.germanKeywordsJson) as Record<
        string,
        RawRepoeKeywordEntry | undefined
      >)
    : undefined;

  const maxDepth = options.maxReferenceDepth ?? 2;

  const collected = new Map<string, IngameKeywordEntry>();
  const queue: Array<{ readonly id: string; readonly depth: number }> =
    (options.seedIds ?? INGAME_KEYWORD_SEED_IDS).map((id) => ({
      id: resolveKeywordReferenceAlias(id),
      depth: 0,
    }));
  if (!options.seedIds) {
    // One level less than for the seeds keeps the client bundle small.
    for (const id of Object.keys(INGAME_GLOSSARY_TERMS)) queue.push({ id, depth: 1 });
  }

  while (queue.length > 0) {
    const next = queue.shift()!;
    if (collected.has(next.id)) {
      continue;
    }

    const rawEntry = parsed[next.id];
    if (!rawEntry || typeof rawEntry !== "object") {
      continue;
    }

    const term =
      typeof rawEntry.term === "string" ? rawEntry.term.trim() : "";
    const description =
      typeof rawEntry.definition === "string"
        ? normalizeKeywordDefinition(rawEntry.definition)
        : "";

    if (!term || !description) {
      continue;
    }

    const rawDeEntry = parsedDe?.[next.id];
    const deTerm =
      rawDeEntry && typeof rawDeEntry.term === "string"
        ? rawDeEntry.term.trim()
        : "";
    const deDescription =
      rawDeEntry && typeof rawDeEntry.definition === "string"
        ? normalizeKeywordDefinition(rawDeEntry.definition)
        : "";

    collected.set(next.id, {
      id: next.id,
      term: deTerm ? { en: term, de: deTerm } : { en: term },
      description: deDescription
        ? { en: description, de: deDescription }
        : { en: description },
    });

    if (next.depth < maxDepth) {
      for (const refId of extractIngameKeywordReferences(description)) {
        if (!collected.has(refId)) {
          queue.push({ id: refId, depth: next.depth + 1 });
        }
      }
      if (deDescription) {
        for (const refId of extractIngameKeywordReferences(deDescription)) {
          if (!collected.has(refId)) {
            queue.push({ id: refId, depth: next.depth + 1 });
          }
        }
      }
    }
  }

  const entries = Array.from(collected.values()).sort((a, b) =>
    a.id.localeCompare(b.id, "en"),
  );

  return {
    meta: options.meta,
    sourceRepo: options.sourceRepo,
    sourceRef: options.sourceRef,
    entries,
  };
}
