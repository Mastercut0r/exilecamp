import { DEFAULT_LOCALE, type LocalizedText, type SupportedLocale } from "./i18n.js";
import { matchesGermanName } from "./mechanic-taxonomy.js";

interface WeaponName {
  readonly de: string;
  /** For narrow places. One and two hand weapons share it. */
  readonly short: LocalizedText & { readonly de: string };
}

const MACE = { en: "Mace", de: "Streitkolben" };
const SWORD = { en: "Sword", de: "Schwert" };
const DAGGER = { en: "Dagger", de: "Dolch" };
const SHIELD = { en: "Shield", de: "Schild" };

const toShort = (en: string, de: string): WeaponName => ({ de, short: { en, de } });

/**
 * Values of `SkillDefinition.weaponRequirements`. The German names are those of the game
 * (`item_classes.json`, `keywords.json` and `uniques.json` of the German game data).
 */
const WEAPON_NAMES: Readonly<Record<string, WeaponName>> = {
  "One Hand Mace": { de: "Einhandstreitkolben", short: MACE },
  "Two Hand Mace": { de: "Zweihandstreitkolben", short: MACE },
  "One Hand Sword": { de: "Einhandschwert", short: SWORD },
  "Two Hand Sword": { de: "Zweihandschwert", short: SWORD },
  "Dual Swords": toShort("Dual Swords", "Zwei Schwerter"),
  Dagger: { de: "Dolch", short: DAGGER },
  "Dual Daggers": { de: "Zwei Dolche", short: DAGGER },
  "Dagger & Parrying Shield": {
    de: "Dolch und parierender Schild",
    short: { en: "Dagger & Shield", de: "Dolch & Schild" },
  },
  "Any Shield": { de: "Beliebiger Schild", short: SHIELD },
  "Armoured Shield": { de: "Rüstungsschild", short: SHIELD },
  Bow: toShort("Bow", "Bogen"),
  Crossbow: toShort("Crossbow", "Armbrust"),
  Quarterstaff: toShort("Quarterstaff", "Kampfstab"),
  Spear: toShort("Spear", "Speer"),
  Talisman: toShort("Talisman", "Talisman"),
  Unarmed: toShort("Unarmed", "Unbewaffnet"),
  "The Unborn Lich": toShort("The Unborn Lich", "Der Ungeborene Lich"),
  "Any Martial Weapon": {
    de: "Beliebige Kampfwaffe",
    short: { en: "Martial Weapon", de: "Kampfwaffe" },
  },
  "Any Melee Martial Weapon": {
    de: "Beliebige Nahkampfwaffe",
    short: { en: "Melee Weapon", de: "Nahkampfwaffe" },
  },
  "Any Melee Martial Weapon or Unarmed": {
    de: "Beliebige Nahkampfwaffe oder unbewaffnet",
    short: { en: "Melee / Unarmed", de: "Nahkampf / Unbewaffnet" },
  },
  "Any non-Talisman Martial Weapon": {
    de: "Beliebige Kampfwaffe außer Talisman",
    short: { en: "Non-Talisman Weapon", de: "Kampfwaffe (kein Talisman)" },
  },
  "Any non-Talisman Melee Martial Weapon": {
    de: "Beliebige Nahkampfwaffe außer Talisman",
    short: { en: "Non-Talisman Melee", de: "Nahkampfwaffe (kein Talisman)" },
  },
};

export function getGermanWeaponName(weaponRequirement: string): string | undefined {
  return WEAPON_NAMES[weaponRequirement]?.de;
}

/** One weapon requirement, only for display. The English value stays the key for all rules. */
export function getWeaponLabel(
  weaponRequirement: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return (
    (locale === "de" ? getGermanWeaponName(weaponRequirement) : undefined) ?? weaponRequirement
  );
}

/**
 * Short text for all weapon requirements of a skill, e.g. "Mace" / "Streitkolben" for
 * `["One Hand Mace", "Two Hand Mace"]`.
 */
export function formatWeaponRequirementSummary(
  weaponRequirements: readonly string[],
): LocalizedText | undefined {
  if (weaponRequirements.length === 0) return undefined;
  const labels = weaponRequirements.map(
    (weapon) => WEAPON_NAMES[weapon]?.short ?? { en: weapon, de: weapon },
  );
  const join = (texts: readonly string[]) => [...new Set(texts)].join(" / ");
  return { en: join(labels.map(({ en }) => en)), de: join(labels.map(({ de }) => de)) };
}

/** The names and the words in them that name a weapon, in lower case. "kein Talisman" does not. */
const SEARCH_NAMES: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries(WEAPON_NAMES).map(([weapon, { de, short }]) => {
    const words = short.de
      .replace(/\(.*\)/, "")
      .split(/[\s/&]+/)
      .filter((word) => /^\p{Lu}/u.test(word) && !["Der", "Zwei"].includes(word));
    return [weapon, [de, ...words].map((name) => name.toLowerCase())];
  }),
);

/** The same as `matchesGermanMechanicName` for the weapons of a skill. */
export function matchesGermanWeaponName(
  weaponRequirements: readonly string[],
  searchWord: string,
  locale: SupportedLocale,
): boolean {
  return weaponRequirements.some((weapon) =>
    matchesGermanName(SEARCH_NAMES.get(weapon) ?? [], searchWord, locale),
  );
}
