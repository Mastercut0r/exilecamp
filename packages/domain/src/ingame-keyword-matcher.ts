import type { SupportedLocale } from "./i18n.js";
import { INGAME_GLOSSARY_TERMS } from "./ingame-keyword-terms.js";
import {
  resolveKeywordReferenceAlias,
  type IngameKeywordCollection,
} from "./ingame-keywords.js";

export type InlineIngameKeywordSegment =
  | {
      readonly kind: "text";
      readonly text: string;
    }
  | {
      readonly kind: "keyword";
      readonly text: string;
      readonly keywordId: string;
    };

interface InlineKeywordRule {
  readonly keywordId: string;
  readonly phrases: Readonly<Record<SupportedLocale, readonly string[]>>;
}

/**
 * Curated, high-signal phrase table for recognizing fixed PoE 2 combat states
 * and gameplay mechanics inside localized prose (support descriptions, effect
 * conditions, and curated notes).
 *
 * Intentionally excludes overly generic words (e.g. "Hit", "Attack", "Cold")
 * so descriptions stay readable and only genuine PoE 2 rule terms receive
 * inline dotted underlines.
 *
 * German entries include common inflected forms (case/gender/number/participle)
 * so phrases like "bei Zielen mit niedrigem Leben" or "schwer betäubte Ziele"
 * match reliably without brittle stemmers.
 */
export const INLINE_INGAME_KEYWORD_RULES: readonly InlineKeywordRule[] = [
  {
    keywordId: "LowLife",
    phrases: {
      en: ["low life"],
      de: [
        "niedriges Leben",
        "niedrigem Leben",
        "niedrigen Lebens",
        "niedrigen Leben",
      ],
    },
  },
  {
    keywordId: "Recently",
    phrases: {
      en: ["recently"],
      de: ["kürzlich"],
    },
  },
  {
    keywordId: "Surrounded",
    phrases: {
      en: ["surrounded"],
      de: ["umzingelt"],
    },
  },
  {
    keywordId: "AncestralBoost",
    phrases: {
      en: ["ancestral boost", "ancestrally boosted", "ancestrally boost"],
      de: [
        "durch Ahnen verstärkt",
        "durch Ahnen verstärkte",
        "durch Ahnen verstärkten",
        "durch Ahnen verstärkter",
        "durch Ahnen verstärktes",
        "Ahnenverstärkung",
      ],
    },
  },
  {
    keywordId: "CullingStrike",
    phrases: {
      en: [
        "culling strikes",
        "culling strike",
        "culling",
        "culled",
        "culls",
        "cull",
      ],
      de: ["Todesstoß", "Todesstöße", "Todesstößen", "Todesstoßes"],
    },
  },
  {
    keywordId: "Impale",
    phrases: {
      en: ["impaling", "impaled", "impales", "impale"],
      de: [
        "Aufspießen",
        "Aufspießung",
        "Aufspießungen",
        "aufgespießt",
        "aufgespießte",
        "aufgespießten",
        "aufgespießter",
        "aufgespießtes",
        "aufspießt",
      ],
    },
  },
  {
    keywordId: "Guard",
    phrases: {
      en: ["guard"],
      de: ["Wache"],
    },
  },
  {
    keywordId: "Thorns",
    phrases: {
      en: ["thorns damage", "thorns"],
      de: ["Dornenschaden", "Dornen"],
    },
  },
  {
    keywordId: "CriticalWeakness",
    phrases: {
      en: ["critical weakness"],
      de: ["kritische Schwäche", "kritischer Schwäche", "kritischen Schwäche"],
    },
  },
  {
    keywordId: "Withered",
    phrases: {
      en: ["withered", "withering", "withers", "wither"],
      de: [
        "verkümmert",
        "verkümmerte",
        "verkümmerten",
        "verkümmerter",
        "verkümmertes",
        "verkümmern",
      ],
    },
  },
  {
    keywordId: "Intimidate",
    phrases: {
      en: ["intimidated", "intimidating", "intimidates", "intimidate"],
      de: [
        "eingeschüchtert",
        "eingeschüchterte",
        "eingeschüchterten",
        "eingeschüchterter",
        "eingeschüchtertes",
        "einschüchtern",
      ],
    },
  },
  {
    keywordId: "UnholyMight",
    phrases: {
      en: ["unholy might"],
      de: ["unheilige Macht", "unheiliger Macht", "unheiligen Macht"],
    },
  },
  {
    keywordId: "ArmourBreak",
    phrases: {
      en: [
        "fully broken armour",
        "fully breaking armour",
        "broken armour",
        "breaking armour",
        "breaks armour",
        "break armour",
        "armour break",
      ],
      de: [
        "vollständig gebrochene Rüstung",
        "vollständig gebrochener Rüstung",
        "vollständig gebrochenen Rüstung",
        "gebrochene Rüstung",
        "gebrochener Rüstung",
        "gebrochenen Rüstung",
        "Rüstung vollständig brechen",
        "Rüstung brechen",
        "Rüstungsbruch",
      ],
    },
  },
  {
    keywordId: "HeavyStun",
    phrases: {
      en: [
        "heavy stuns",
        "heavy stun",
        "heavily stunned",
        "heavily stunning",
        "heavily stuns",
        "heavily stun",
      ],
      de: [
        "schwere Betäubungen",
        "schwere Betäubung",
        "schwerer Betäubung",
        "schweren Betäubung",
        "schwer betäubt",
        "schwer betäubte",
        "schwer betäubten",
        "schwer betäubter",
        "schwer betäubtes",
        "schwer betäuben",
      ],
    },
  },
  {
    keywordId: "Stun",
    phrases: {
      en: ["stunned", "stunning", "stuns", "stun"],
      de: [
        "Betäubung",
        "Betäubungen",
        "betäubt",
        "betäubte",
        "betäubten",
        "betäubter",
        "betäubtes",
        "betäuben",
      ],
    },
  },
  {
    keywordId: "Rage",
    phrases: {
      en: ["rage"],
      de: ["Rausch"],
    },
  },
  {
    keywordId: "Pinned",
    phrases: {
      en: ["pin buildup", "pinned", "pin"],
      de: [
        "festgesetzt",
        "festgesetzte",
        "festgesetzten",
        "festgesetzter",
        "festgesetztes",
        "Festsetzen",
        "festsetzen",
      ],
    },
  },
  {
    keywordId: "Empowered",
    phrases: {
      en: [
        "empowered skills",
        "empowered attacks",
        "empowered",
        "empowering",
        "empowers",
        "empower",
      ],
      de: [
        "ermächtigte Fertigkeiten",
        "ermächtigten Fertigkeiten",
        "ermächtigte Angriffe",
        "ermächtigten Angriffen",
        "ermächtigt",
        "ermächtigte",
        "ermächtigten",
        "ermächtigter",
        "ermächtigtes",
        "ermächtigen",
      ],
    },
  },
  {
    keywordId: "Exposure",
    phrases: {
      en: ["exposure"],
      de: ["Anfälligkeit"],
    },
  },
  {
    keywordId: "Blind",
    phrases: {
      en: ["blinded", "blinding", "blinds", "blind"],
      de: [
        "geblendet",
        "geblendete",
        "geblendeten",
        "geblendeter",
        "geblendetes",
        "Blenden",
        "blenden",
      ],
    },
  },
  {
    keywordId: "Daze",
    phrases: {
      en: ["dazed", "dazing", "dazes", "daze"],
      de: [
        "Benommenheit",
        "benommen",
        "benommene",
        "benommenen",
        "benommener",
        "benommenes",
      ],
    },
  },
  {
    keywordId: "Presence",
    phrases: {
      en: ["presence"],
      de: ["Präsenz"],
    },
  },
  {
    keywordId: "Maim",
    phrases: {
      en: ["maimed", "maiming", "maims", "maim"],
      de: [
        "verstümmelt",
        "verstümmelte",
        "verstümmelten",
        "verstümmelter",
        "verstümmeltes",
        "Verstümmeln",
        "verstümmeln",
      ],
    },
  },
  {
    keywordId: "Hinder",
    phrases: {
      en: ["hindered", "hindering", "hinders", "hinder"],
      de: [
        "gelähmt",
        "gelähmte",
        "gelähmten",
        "gelähmter",
        "gelähmtes",
        "Lähmen",
        "lähmen",
      ],
    },
  },
  {
    keywordId: "ParriedDebuff",
    phrases: {
      en: ["parried"],
      de: ["Pariert", "parierte", "parierten", "pariertes"],
    },
  },
  {
    keywordId: "Glory",
    phrases: {
      en: ["glory"],
      de: ["Ruhm"],
    },
  },
  {
    keywordId: "ElementalInfusion",
    phrases: {
      en: [
        "elemental infusion",
        "fire infusion",
        "cold infusion",
        "lightning infusion",
      ],
      de: [
        "Elementar-Infusion",
        "Feuer-Infusion",
        "Kälte-Infusion",
        "Blitz-Infusion",
      ],
    },
  },
  {
    keywordId: "Freeze",
    phrases: {
      en: ["freezing", "freezes", "freeze", "frozen"],
      de: [
        "Einfrieren",
        "eingefroren",
        "eingefrorene",
        "eingefrorenen",
        "eingefrorener",
        "eingefrorenes",
      ],
    },
  },
  {
    keywordId: "Immobilised",
    phrases: {
      en: ["immobilised", "immobilise"],
      de: [
        "immobilisiert",
        "immobilisierte",
        "immobilisierten",
        "immobilisierter",
        "immobilisiertes",
      ],
    },
  },
  {
    keywordId: "Electrocute",
    phrases: {
      en: ["electrocuting", "electrocution", "electrocuted", "electrocutes", "electrocute"],
      de: [
        "Elektrisieren",
        "elektrisieren",
        "elektrisiert",
        "elektrisierte",
        "elektrisierten",
        "elektrisierter",
        "elektrisiertes",
      ],
    },
  },
  {
    keywordId: "Chill",
    phrases: {
      en: ["chilling", "chilled", "chills", "chill"],
      de: [
        "Unterkühlung",
        "Unterkühlen",
        "unterkühlt",
        "unterkühlte",
        "unterkühlten",
        "unterkühlter",
        "unterkühltes",
      ],
    },
  },
  {
    keywordId: "Shock",
    phrases: {
      en: ["shocking", "shocked", "shocks", "shock"],
      de: [
        "Schock",
        "geschockt",
        "geschockte",
        "geschockten",
        "geschockter",
        "geschocktes",
        "schocken",
      ],
    },
  },
  {
    keywordId: "Ignite",
    phrases: {
      en: ["igniting", "ignited", "ignites", "ignite"],
      de: [
        "Entzündung",
        "Entzünden",
        "entzündet",
        "entzündete",
        "entzündeten",
        "entzündeter",
        "entzündetes",
      ],
    },
  },
  {
    keywordId: "Bleeding",
    phrases: {
      en: ["bleeding", "bleeds", "bleed"],
      de: [
        "Blutung",
        "Bluten",
        "blutend",
        "blutende",
        "blutenden",
        "blutender",
        "blutendes",
      ],
    },
  },
  {
    keywordId: "Poison",
    phrases: {
      en: ["poisoning", "poisoned", "poisons", "poison"],
      de: [
        "Gift",
        "vergiftet",
        "vergiftete",
        "vergifteten",
        "vergifteter",
        "vergiftetes",
        "vergiften",
      ],
    },
  },
  {
    keywordId: "Charges",
    phrases: {
      en: [
        "endurance charges",
        "endurance charge",
        "frenzy charges",
        "frenzy charge",
        "power charges",
        "power charge",
      ],
      de: [
        "Widerstands-Ladungen",
        "Widerstands-Ladung",
        "Raserei-Ladungen",
        "Raserei-Ladung",
        "Energie-Ladungen",
        "Energie-Ladung",
        "Widerstandsladungen",
        "Widerstandsladung",
        "Rasereiladungen",
        "Rasereiladung",
        "Energieladungen",
        "Energieladung",
      ],
    },
  },
];

interface CompiledLocaleMatcher {
  readonly regex: RegExp;
  /** Phrases are in lower case unless `isCaseSensitive`. */
  readonly isCaseSensitive: boolean;
  readonly keywordIdByPhrase: ReadonlyMap<string, string>;
}

const WORD_CHAR_RE = /[\p{L}\p{N}]/u;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isWordChar(char: string | undefined): boolean {
  return char !== undefined && WORD_CHAR_RE.test(char);
}

function buildLocaleMatcher(locale: SupportedLocale): CompiledLocaleMatcher {
  const keywordIdByPhrase = new Map<string, string>();
  const allPhrases: string[] = [];

  for (const rule of INLINE_INGAME_KEYWORD_RULES) {
    const canonicalId = resolveKeywordReferenceAlias(rule.keywordId);
    for (const rawPhrase of rule.phrases[locale]) {
      const normalized = rawPhrase.trim().toLocaleLowerCase(locale);
      if (!normalized || keywordIdByPhrase.has(normalized)) {
        continue;
      }
      keywordIdByPhrase.set(normalized, canonicalId);
      allPhrases.push(normalized);
    }
  }

  return {
    regex: buildPhraseRegex(allPhrases, "giu"),
    isCaseSensitive: false,
    keywordIdByPhrase,
  };
}

function buildPhraseRegex(phrases: readonly string[], flags: string): RegExp {
  // Sort longest phrase first so regex alternation prefers the longest match
  // at any starting position (e.g. "Heavy Stun" before "Stun").
  const sorted = [...phrases].sort(
    (a, b) => b.length - a.length || a.localeCompare(b, "en"),
  );
  return new RegExp(sorted.map(escapeRegExp).join("|"), flags);
}

function buildGlossaryMatcher(): CompiledLocaleMatcher {
  const keywordIdByPhrase = new Map(
    Object.entries(INGAME_GLOSSARY_TERMS).flatMap(([keywordId, phrases]) =>
      phrases.map((phrase) => [phrase, keywordId] as const),
    ),
  );
  return {
    regex: buildPhraseRegex([...keywordIdByPhrase.keys()], "gu"),
    isCaseSensitive: true,
    keywordIdByPhrase,
  };
}

const MATCHERS_BY_LOCALE: Readonly<
  Record<SupportedLocale, readonly CompiledLocaleMatcher[]>
> = {
  en: [buildLocaleMatcher("en"), buildGlossaryMatcher()],
  de: [buildLocaleMatcher("de")],
};

function hasKeywordEntry(
  keywordId: string,
  keywords: IngameKeywordCollection,
): boolean {
  const canonicalId = resolveKeywordReferenceAlias(keywordId);
  if (keywords instanceof Map) {
    return keywords.has(canonicalId);
  }
  return (keywords as readonly { readonly id: string }[]).some(
    (entry) => entry.id === canonicalId,
  );
}

interface CandidateMatch {
  readonly start: number;
  readonly end: number;
  readonly keywordId: string;
}

function findCandidates(
  text: string,
  locale: SupportedLocale,
  matcher: CompiledLocaleMatcher,
  keywords: IngameKeywordCollection,
): readonly CandidateMatch[] {
  const regex = new RegExp(matcher.regex.source, matcher.regex.flags);
  const candidates: CandidateMatch[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const matchedText = match[0];
    if (!matchedText) {
      regex.lastIndex += 1;
      continue;
    }

    const start = match.index;
    const end = start + matchedText.length;

    // Enforce Unicode word boundaries so substrings inside longer words never match
    if (isWordChar(text[start - 1]) || isWordChar(text[end])) {
      // Advance by 1 character on rejected partial match so a later boundary-aligned
      // match inside the same span is not skipped.
      regex.lastIndex = start + 1;
      continue;
    }

    const normalized = matcher.isCaseSensitive
      ? matchedText
      : matchedText.toLocaleLowerCase(locale);
    const keywordId = matcher.keywordIdByPhrase.get(normalized);
    if (!keywordId || !hasKeywordEntry(keywordId, keywords)) {
      continue;
    }

    candidates.push({ start, end, keywordId });
  }

  return candidates;
}

/**
 * Deterministically segments localized prose into plain-text and recognized
 * PoE 2 ingame keyword segments.
 *
 * Guarantees:
 * - Word-boundary safe across Unicode letters/digits (umlauts & `ß` included)
 * - Longest match wins with zero overlaps
 * - Only emits matches whose `keywordId` exists in `keywords`
 * - Preserves original casing and punctuation (`segments.map(s => s.text).join("") === text`)
 */
export function segmentInlineIngameKeywords(
  text: string,
  locale: SupportedLocale,
  keywords: IngameKeywordCollection,
): readonly InlineIngameKeywordSegment[] {
  if (!text) {
    return [];
  }

  const candidates = MATCHERS_BY_LOCALE[locale].flatMap((matcher) =>
    findCandidates(text, locale, matcher, keywords),
  );
  if (candidates.length === 0) {
    return [{ kind: "text", text }];
  }

  // Sort by earliest start, then longest match, then deterministic keywordId
  candidates.sort(
    (a, b) =>
      a.start - b.start ||
      b.end - b.start - (a.end - a.start) ||
      a.keywordId.localeCompare(b.keywordId, "en"),
  );

  const segments: InlineIngameKeywordSegment[] = [];
  let cursor = 0;

  for (const candidate of candidates) {
    if (candidate.start < cursor) {
      continue;
    }

    if (candidate.start > cursor) {
      segments.push({
        kind: "text",
        text: text.slice(cursor, candidate.start),
      });
    }

    segments.push({
      kind: "keyword",
      text: text.slice(candidate.start, candidate.end),
      keywordId: candidate.keywordId,
    });

    cursor = candidate.end;
  }

  if (cursor < text.length) {
    segments.push({
      kind: "text",
      text: text.slice(cursor),
    });
  }

  return segments;
}
