import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useState } from "react";

const LOCALE_STORAGE_KEY = "poe2-planner:locale:v1";

export function readStoredLocale(): SupportedLocale {
  if (typeof window === "undefined") {
    return DEFAULT_LOCALE;
  }
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (
      raw !== null &&
      (SUPPORTED_LOCALES as readonly string[]).includes(raw)
    ) {
      return raw as SupportedLocale;
    }
  } catch {
    // Ignore storage access errors and fall back to default locale.
  }
  return DEFAULT_LOCALE;
}

export function useLocale(): readonly [
  SupportedLocale,
  (locale: SupportedLocale) => void,
] {
  const [locale, setLocaleState] = useState<SupportedLocale>(() =>
    readStoredLocale(),
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage errors for locale preference.
    }
  }, [locale]);

  return [locale, setLocaleState] as const;
}
