import type { SkillDefinition } from "@poe2-planner/domain";
import { keepExplainedTerms } from "./parse-passive-texts.js";
import { stripPoeStatMarkup } from "./stat-translator.js";

type SkillTexts = Readonly<
  Record<string, { readonly active_skill?: { readonly description?: string | null } | null }>
>;

/** Labels per term id in lower case, as the descriptions of one language use them. */
type TermLabels = ReadonlyMap<string, ReadonlySet<string>>;

const TERM_RE = /\[([^|\]]+)(?:\|([^\]]+))?\]/g;

const toPlainText = (text: string) => stripPoeStatMarkup(text).replace(/\s+/g, " ").trim();
const readNumbers = (text: string) => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).sort().join();
const countSentences = (text: string) => text.match(/[.!?](?=\s|$)/g)?.length ?? 0;
/** The game and PoB2 sometimes disagree about "its" and "it's". */
const ignoreApostrophes = (text: string) => text.replace(/['’]/g, "");

const listTerms = (text: string) =>
  [...text.matchAll(TERM_RE)].map(
    ([, id, label = id]) => [id!.trim(), label!.trim().toLowerCase()] as const,
  );

function collectTermLabels(texts: SkillTexts): TermLabels {
  const labels = new Map<string, Set<string>>();
  for (const { active_skill } of Object.values(texts)) {
    for (const [id, label] of listTerms(active_skill?.description ?? "")) {
      labels.set(id, (labels.get(id) ?? new Set()).add(label));
    }
  }
  return labels;
}

/** Whether `text` names all marked terms of `other`, the same text in the other language. */
function namesTermsOf(other: string, text: string, labels: TermLabels): boolean {
  const marked = new Set(listTerms(text).map(([id]) => id));
  const plain = toPlainText(text).toLowerCase();
  return listTerms(other).every(
    ([id]) => marked.has(id) || [...(labels.get(id) ?? [])].some((label) => plain.includes(label)),
  );
}

/**
 * Skill ID -> German description of the game, with explained terms as `[Id|label]`.
 *
 * Some German texts describe a skill as it was in an older patch. So a text only counts if the
 * English one of the same source reads like that of PoB2, and if both have the same numbers, name the
 * same terms, and the German one has no sentence less.
 */
export function buildGermanSkillDescriptions(
  skills: readonly Pick<SkillDefinition, "id" | "grantedEffectId" | "description">[],
  englishJson: string,
  germanJson: string,
): Record<string, string> {
  const english = JSON.parse(englishJson) as SkillTexts;
  const german = JSON.parse(germanJson) as SkillTexts;
  const englishLabels = collectTermLabels(english);
  const germanLabels = collectTermLabels(german);

  const descriptions: [id: string, german: string][] = [];
  for (const { id, grantedEffectId, description } of skills) {
    const en = english[grantedEffectId]?.active_skill?.description ?? "";
    const de = german[grantedEffectId]?.active_skill?.description ?? "";
    const plainEn = toPlainText(en);
    const plainDe = toPlainText(de);
    if (
      !plainEn ||
      !plainDe ||
      plainDe === plainEn ||
      ignoreApostrophes(plainEn) !== ignoreApostrophes(toPlainText(description)) ||
      readNumbers(plainEn) !== readNumbers(plainDe) ||
      countSentences(plainDe) < countSentences(plainEn) ||
      !namesTermsOf(en, de, germanLabels) ||
      !namesTermsOf(de, en, englishLabels)
    ) {
      continue;
    }
    const text = keepExplainedTerms(de).replace(/\s+/g, " ").trim();
    // Broken markup or a value that only the game knows.
    if (!/[[\]{}|]/.test(toPlainText(text))) descriptions.push([id, text]);
  }
  return Object.fromEntries(descriptions.sort(([a], [b]) => (a < b ? -1 : 1)));
}
