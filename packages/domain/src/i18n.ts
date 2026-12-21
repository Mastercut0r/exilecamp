export const SUPPORTED_LOCALES = ["en", "de"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = "en";

export interface LocalizedText {
  readonly en: string;
  readonly de?: string;
}

export interface LocalizedNamedEntity {
  readonly name: string;
  readonly localizedName?: LocalizedText;
}

export function resolveLocalizedText(
  text: LocalizedText | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string | undefined {
  if (!text) return undefined;
  if (locale === "de" && text.de && text.de.trim().length > 0) {
    return text.de;
  }
  return text.en;
}

export function getDisplayName(
  entity: LocalizedNamedEntity,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return resolveLocalizedText(entity.localizedName, locale) ?? entity.name;
}

/**
 * Matches a search query across canonical English and all available localized names,
 * so players switching game language can always find skills/supports/nodes by either name.
 */
export function matchesLocalizedQuery(
  entity: LocalizedNamedEntity,
  rawQuery: string,
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (query.length === 0) return true;

  if (entity.name.toLowerCase().includes(query)) return true;
  if (entity.localizedName?.en.toLowerCase().includes(query)) return true;
  if (entity.localizedName?.de?.toLowerCase().includes(query)) return true;
  return false;
}
