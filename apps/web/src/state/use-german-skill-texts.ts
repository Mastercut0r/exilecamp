import type { SupportedLocale } from "@poe2-planner/domain";
import { useEffect, useState } from "react";

/** Skill ID -> German description, see `GeneratedSkillsDataset.germanDescriptions`. */
export type GermanSkillTexts = Readonly<Record<string, string>>;

const loadGermanSkillTexts = async (): Promise<GermanSkillTexts> =>
  (await import("virtual:poe2-german-skill-texts")).POE2_GERMAN_SKILL_TEXTS;

/** `undefined` in the English app, until the texts are there, and if they cannot be loaded. */
export function useGermanSkillTexts(
  locale: SupportedLocale,
  load: () => Promise<GermanSkillTexts> = loadGermanSkillTexts,
): GermanSkillTexts | undefined {
  const [texts, setTexts] = useState<GermanSkillTexts>();
  const isNeeded = locale === "de" && !texts;

  useEffect(() => {
    if (!isNeeded) return;
    let isCancelled = false;
    load().then(
      (loaded) => {
        if (!isCancelled) setTexts(loaded);
      },
      (error: unknown) => console.error(error),
    );
    return () => {
      isCancelled = true;
    };
  }, [isNeeded, load]);

  return locale === "de" ? texts : undefined;
}
