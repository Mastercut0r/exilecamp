import {
  INGAME_GLOSSARY_TERMS,
  INLINE_INGAME_KEYWORD_RULES,
  quoteCondition,
  resolveKeywordReferenceAlias,
  type PassiveNode,
} from "@poe2-planner/domain";
import {
  stripPoeStatMarkup,
  type RepoeStatTranslationEntry,
  type RepoeStatValueHandler,
  type RepoeStatVariant,
} from "./stat-translator.js";

/** An English sentence of the game with its German counterpart, both with `{0}` for the values. */
interface StatTemplate {
  /** Matches the English lines. Captures the values in the order of `slots`. */
  readonly pattern: RegExp;
  readonly slots: readonly number[];
  readonly german: string;
}

/** Templates by `toKey` of their English lines. */
type TemplateIndex = ReadonlyMap<string, readonly StatTemplate[]>;

export interface StatTextSource {
  readonly enJson: string;
  readonly deJson: string;
}

const PLACEHOLDER_RE = /\{(\d+)\}/g;
const NUMBER_RE = /[+-]?\d+(?:\.\d+)?/g;
const VALUE_PATTERN = "([+-]?\\d+(?:\\.\\d+)?)";

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Same for all lines that only differ in their numbers. */
const toKey = (text: string) =>
  text.replace(PLACEHOLDER_RE, "0").replace(NUMBER_RE, "#").replace(/[+-]#/g, "#");

/** Lines like those in `PassiveNode.stats`, which have no bullets. */
function splitLines(text: string): string[] {
  return text
    .split(/\r?\n|\\n/)
    .map((line) => line.trim().replace(/^•\s*/, "").replace(/\s{2,}/g, " "))
    .filter((line) => line.length > 0);
}

/** Terms that `GameText` explains in English lines. The others would only clutter the text. */
const EXPLAINED_KEYWORD_IDS: ReadonlySet<string> = new Set([
  ...Object.keys(INGAME_GLOSSARY_TERMS),
  ...INLINE_INGAME_KEYWORD_RULES.map(({ keywordId }) => resolveKeywordReferenceAlias(keywordId)),
]);

/**
 * Keeps the references to explained terms as `[Id|label]` and turns all others into plain text. The
 * game often marks only a part of a compound, e.g. `[Freeze|Einfrierungs]aufbau`.
 */
export function keepExplainedTerms(text: string): string {
  return text
    .replace(/\[([^|\]]+)(?:\|([^\]]+))?\]/g, (_all, id: string, label = id) => {
      const keywordId = resolveKeywordReferenceAlias(id);
      return EXPLAINED_KEYWORD_IDS.has(keywordId) ? `[${keywordId}|${label}]` : label;
    })
    .replace(
      /([\p{L}\p{N}]*)\[([^|\]]+)\|([^\]]+)\]([\p{L}\p{N}]*)/gu,
      (_all, before: string, id: string, label: string, after: string) =>
        `[${id}|${before}${label}${after}]`,
    );
}

/** The German variant for the same values: same conditions, same number format. */
function findGermanVariant(
  english: readonly RepoeStatVariant[],
  german: readonly RepoeStatVariant[],
  variant: RepoeStatVariant,
): RepoeStatVariant | undefined {
  const toCase = ({ condition, format, index_handlers }: RepoeStatVariant) =>
    JSON.stringify([condition, format, index_handlers]);
  const wanted = toCase(variant);
  const isSame = (other: RepoeStatVariant) => toCase(other) === wanted;
  const matches = german.filter(isSame);
  return matches.length === 1 && english.filter(isSame).length === 1 ? matches[0] : undefined;
}

function buildTemplateIndex(
  { enJson, deJson }: StatTextSource,
  handlers: Readonly<Record<string, RepoeStatValueHandler>>,
): TemplateIndex {
  const germanByIds = new Map<string, RepoeStatTranslationEntry[]>();
  for (const entry of JSON.parse(deJson) as RepoeStatTranslationEntry[]) {
    const key = entry.ids.join("|");
    germanByIds.set(key, [...(germanByIds.get(key) ?? []), entry]);
  }

  const index = new Map<string, StatTemplate[]>();
  for (const entry of JSON.parse(enJson) as RepoeStatTranslationEntry[]) {
    const german = germanByIds.get(entry.ids.join("|"))?.shift()?.German ?? [];
    const english = entry.English ?? [];
    for (const variant of entry.hidden ? [] : english) {
      const germanVariant = findGermanVariant(english, german, variant);
      if (!germanVariant) continue;
      const enLines = splitLines(stripPoeStatMarkup(variant.string));
      const deLines = splitLines(germanVariant.string);
      if (enLines.length === 0 || enLines.length !== deLines.length) continue;

      const text = enLines.join("\n");
      const slots = [...text.matchAll(PLACEHOLDER_RE)].map(([, slot]) => Number(slot));
      // These values stand for words, which differ between the languages.
      const hasWords = slots.some((slot) =>
        variant.index_handlers[slot]?.some((name) => handlers[name]?.type === "relational"),
      );
      if (hasWords) continue;
      const pattern = text
        .split(/\{\d+\}/)
        .map(escapeRegExp)
        .join(VALUE_PATTERN);
      const key = toKey(text);
      index.set(key, [
        ...(index.get(key) ?? []),
        {
          pattern: new RegExp(`^${pattern}$`),
          slots,
          german: keepExplainedTerms(deLines.join("\n")),
        },
      ]);
    }
  }
  return index;
}

const readNumbers = (text: string) =>
  (text.replace(/\b(?:eight|acht)\b/g, "8").match(/\d+(?:\.\d+)?/g) ?? []).sort().join();

/** German text for exactly this English one. `undefined` if there is none or more than one. */
function translate(text: string, sources: readonly TemplateIndex[]): string | undefined {
  for (const index of sources) {
    /** Plain text -> the version with the most explained terms. */
    const found = new Map<string, string>();
    for (const { pattern, slots, german } of index.get(toKey(text)) ?? []) {
      const values = pattern.exec(text)?.slice(1);
      if (!values) continue;
      const bySlot = new Map(slots.map((slot, i) => [slot, values[i]!]));
      const filled = german.replace(
        PLACEHOLDER_RE,
        (all, slot: string) => bySlot.get(Number(slot)) ?? all,
      );
      if (filled.includes("{")) continue;
      const plain = stripPoeStatMarkup(filled);
      // A few German templates name other fixed values than the English ones.
      if (readNumbers(plain) !== readNumbers(text)) continue;
      const last = found.get(plain);
      if (last === undefined || filled.length > last.length) found.set(plain, filled);
    }
    if (found.size > 0) return found.size === 1 ? [...found.values()][0] : undefined;
  }
  return undefined;
}

/** Start of the German condition for the first word of an English one. */
const GERMAN_CONDITION_STARTS: readonly (readonly [en: RegExp, de: string])[] = [
  [/^(?:if|when|while) on (?:Full|Low) /i, "während|solange|wenn|bei"],
  [/^while stationary\b/i, "im Stand"],
  [/^while\b/i, "während|solange|beim"],
  [/^(?:if|when)\b/i, "wenn|falls|nachdem|sobald|beim|bei"],
  [/^against\b/i, "gegen|bei"],
  [/^after\b/i, "nachdem|nach"],
  [/^during\b/i, "während"],
  [/^per\b/i, "pro"],
  [/^for (?:each|every)\b/i, "für jede[nrsm]?|pro"],
  [/^on kill\b/i, "bei Tötung|beim Töten"],
];

/**
 * The rest of a main clause behind the condition, e.g. "bei Tötung Ansturm zu erhalten". The quote
 * would then say more than the English one.
 */
const MAIN_CLAUSE_RE =
  /^pro Sekunde|(?:verursacht(?! habt)|anwendet|zu erhalten,|, (?:wird|werden|wendet|erleidet|verursachen|um|dass|und ihre) )|(?:zu \p{Ll}+en|nachzuladen| fallen| her| ein|auszulösen|ausrüsten| gewährt|Abklingzeit)$/u;

/** English quotes that are no condition on their own. */
const NO_CONDITION_RE = /^against you (?:have|is)\b/;

/**
 * The German counterpart of `condition`, which ends the English line. Only if it also ends the
 * German one and there is no doubt where it starts.
 */
export function findGermanCondition(condition: string, german: string): string | undefined {
  const starts = GERMAN_CONDITION_STARTS.find(([en]) => en.test(condition))?.[1];
  if (!starts || NO_CONDITION_RE.test(condition)) return undefined;
  const matches = [
    ...german.matchAll(new RegExp(`(?<![\\p{L}\\p{N}|])(?:${starts})(?![\\p{L}\\p{N}])`, "giu")),
  ];
  if (matches.length !== 1) return undefined;
  const start = german.lastIndexOf("[", matches[0]!.index);
  // Never inside `[Id|label]`.
  if (start >= 0 && !german.slice(start, matches[0]!.index).includes("]")) return undefined;
  // "…, wenn Ihr die Haltung benutzt, während Ihr in Bewegung seid" has two conditions.
  if (/, (?:wenn|während|nachdem|sobald|solange) /.test(german.slice(0, matches[0]!.index))) {
    return undefined;
  }
  const found = german.slice(matches[0]!.index);
  const plain = stripPoeStatMarkup(found);
  return readNumbers(plain) === readNumbers(condition) && !MAIN_CLAUSE_RE.test(plain)
    ? found
    : undefined;
}

interface TextBlock {
  readonly en: readonly string[];
  readonly de: readonly string[];
}

/** Sentences of a block in both languages. They go on in a line that starts in lower case. */
function joinSentences({ en, de }: TextBlock): (readonly [en: string, de: string])[] {
  const sentences: [string, string][] = [];
  en.forEach((line, i) => {
    const last = sentences.at(-1);
    if (last && /^[a-z]/.test(line)) {
      last[0] += `\n${line}`;
      last[1] += ` ${de[i]!}`;
    } else {
      sentences.push([line, de[i]!]);
    }
  });
  return sentences;
}

/**
 * English stat line -> German one, for the lines of all nodes, class variants, and options. Explained
 * terms stand as `[Id|label]`. Also has the conditions that the planner quotes ("while Surrounded").
 *
 * A German text only counts if the English one next to it in the same source reads exactly like the
 * line of PoB2. So a source of another patch never changes what a line says.
 */
export function buildGermanStatTexts(
  nodes: readonly PassiveNode[],
  handlersJson: string,
  /** The first one that knows a line counts. */
  sources: readonly StatTextSource[],
): Record<string, string> {
  const handlers = JSON.parse(handlersJson) as Record<string, RepoeStatValueHandler>;
  const indexes = sources.map((source) => buildTemplateIndex(source, handlers));

  const blocks: TextBlock[] = [];
  const untranslated = new Set<string>();
  const seen = new Set<string>();
  for (const node of nodes) {
    if (node.decorative) continue;
    const variants = Object.values(node.classVariants ?? {});
    for (const { stats = [] } of [node, ...variants, ...(node.choices ?? [])]) {
      const key = stats.join("\n");
      if (seen.has(key)) continue;
      seen.add(key);
      for (let start = 0; start < stats.length; ) {
        // A sentence or list of the game may take several lines.
        let end = stats.length;
        let german: string | undefined;
        for (; end > start && german === undefined; end -= 1) {
          german = translate(stats.slice(start, end).join("\n"), indexes);
        }
        if (german === undefined) {
          untranslated.add(stats[start]!);
          start += 1;
        } else {
          const en = stats.slice(start, end + 1);
          blocks.push({ en, de: german.split("\n") });
          start = end + 1;
        }
      }
    }
  }

  // A line that means something else elsewhere stays English, with all lines of its sentence.
  const texts = new Map<string, string>();
  for (let isStable = false; !isStable; ) {
    isStable = true;
    texts.clear();
    for (const { en, de } of blocks) {
      if (en.some((line) => untranslated.has(line))) continue;
      en.forEach((line, i) => {
        const last = texts.get(line);
        if (last === undefined) texts.set(line, de[i]!);
        else if (last !== de[i]) {
          untranslated.add(line);
          isStable = false;
        }
      });
    }
    for (const { en } of blocks) {
      if (!en.some((line) => untranslated.has(line))) continue;
      for (const line of en) {
        if (untranslated.has(line)) continue;
        untranslated.add(line);
        isStable = false;
      }
    }
  }

  /** The planner quotes a sentence over several lines as one text. */
  const joined = new Map<string, string>();
  const conditions = new Map<string, Map<string, number>>();
  for (const [sentence, germanSentence] of blocks.flatMap(joinSentences)) {
    const lines = sentence.split("\n");
    if (lines.some((line) => !texts.has(line))) continue;
    const text = lines.join(" ");
    if (lines.length > 1) joined.set(text, germanSentence);
    const condition = quoteCondition(text, []);
    if (texts.has(condition) || !text.endsWith(` ${condition}`)) continue;
    const german = findGermanCondition(condition, germanSentence);
    if (!german) continue;
    const counts = conditions.get(condition) ?? new Map<string, number>();
    conditions.set(condition, counts.set(german, (counts.get(german) ?? 0) + 1));
  }
  for (const [text, german] of joined) texts.set(text, german);
  for (const [condition, counts] of conditions) {
    const [[german]] = [...counts].sort(
      (a, b) => b[1] - a[1] || a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1),
    ) as [[string, number]];
    texts.set(condition, german);
  }

  return Object.fromEntries([...texts].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
