import { stripStatTextMarks, type SupportedLocale } from "@poe2-planner/domain";

/** `GeneratedTreeDataset.germanStatTexts`, loaded together with the tree. */
export type GermanStatTexts = Readonly<Record<string, string>>;

const textsInLowerCase = new WeakMap<GermanStatTexts, ReadonlyMap<string, string>>();

/** Some conditions reach the cards in lower case. */
function findGermanStatText(text: string, germanTexts: GermanStatTexts): string | undefined {
  const exact = germanTexts[text];
  if (exact !== undefined) return exact;
  let index = textsInLowerCase.get(germanTexts);
  if (!index) {
    index = new Map(
      Object.entries(germanTexts).map(([english, german]) => [english.toLowerCase(), german]),
    );
    textsInLowerCase.set(germanTexts, index);
  }
  return index.get(text.toLowerCase());
}

/**
 * Stat line or condition in quotation marks, in the chosen language if the game has a certain
 * counterpart. Without one, all of it stays English.
 */
export function quoteStatText(
  text: string,
  locale: SupportedLocale,
  germanTexts: GermanStatTexts | undefined,
): string {
  if (locale !== "de") return `“${text}”`;
  const german = germanTexts && findGermanStatText(text, germanTexts);
  return `„${german === undefined ? text : stripStatTextMarks(german)}“`;
}
