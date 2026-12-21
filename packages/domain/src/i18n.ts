export const SUPPORTED_LOCALES = ["en", "de"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = "en";

export interface LocalizedText {
  readonly en: string;
  readonly de?: string;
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
