import { MECHANIC_TAGS } from "./data-types.js";
import { FOCUS_TAG_CATALOG } from "./focus-tags.js";
import { DEFAULT_LOCALE, type SupportedLocale } from "./i18n.js";
import { MECHANIC_TAXONOMY, matchesGermanName } from "./mechanic-taxonomy.js";

/** Tags of `tagString` and gem types that PoB2 spells differently from the id of the tag. */
const TAG_ID_BY_SPELLING: Readonly<Record<string, string>> = {
  aoe: "area",
  blocking: "active_blocking",
  staged: "stages",
  werewolf: "wolf",
};

/** As the game names them on gems (`gem_tags.json` of the German game data). */
const GAME_TAG_NAMES_DE: Readonly<Record<string, string>> = {
  active_blocking: "Blockend",
  ammunition: "Munition",
  attack: "Angriff",
  aura: "Aura",
  banner: "Banner",
  bone: "Knochen",
  buff: "Stärkung",
  chaining: "Verkettung",
  command: "Befehl",
  conditional: "Bedingung",
  detonator: "Detonator",
  dexterity: "Geschick",
  duration: "Dauer",
  fragment: "Fragment",
  grenade: "Granate",
  hazard: "Gefahr",
  herald: "Herold",
  intelligence: "Intelligenz",
  invocation: "Beschwörung",
  lineage: "Abstammung",
  link: "Verbindung",
  merging: "Zusammenfügend",
  meta: "Meta",
  nova: "Nova",
  orb: "Sphäre",
  pack: "Rudel",
  payoff: "Abrechnung",
  persistent: "Dauerhaft",
  plant: "Pflanze",
  remnant: "Überrest",
  repeatable: "Wiederholbar",
  stages: "Phasen",
  storm: "Sturm",
  strength: "Stärke",
  sustained: "Anhaltend",
  sword: "Schwert",
  trap: "Falle",
  travel: "Fortbewegung",
  trigger: "Auslöser",
  undead: "Untot",
  wind: "Wind",
};

/** Goals and mechanics come last, so that a tag is called the same as its filter. */
const TAG_NAMES_DE: ReadonlyMap<string, string> = new Map([
  ...Object.entries(GAME_TAG_NAMES_DE),
  ...MECHANIC_TAGS.flatMap((mechanic) => {
    const name = MECHANIC_TAXONOMY[mechanic].label.de;
    return name ? [[mechanic.toLowerCase(), name] as const] : [];
  }),
  ...FOCUS_TAG_CATALOG.flatMap(({ id, label }) =>
    label.de ? [[id.toLowerCase(), label.de] as const] : [],
  ),
]);

/** Former German names, only for the search. */
const TAG_SEARCH_ALIASES: Readonly<
  Record<string, { readonly searchAliases: readonly string[] }>
> = {
  area: {
    searchAliases: ["Fläche"],
  },
  companion: {
    searchAliases: ["Begleiter"],
  },
  slam: {
    searchAliases: ["Schmetterschlag"],
  },
};

/** The German name of a tag or gem type, in any spelling of PoB2. */
export function getGermanTagName(tag: string): string | undefined {
  const spelling = tag.toLowerCase();
  return TAG_NAMES_DE.get(TAG_ID_BY_SPELLING[spelling] ?? spelling);
}

/**
 * Name of a skill tag (`tags`) or of the kind of a skill (`gemType`), only for display. The English
 * values stay the keys for filters, search, and ratings.
 */
export function getSkillTagLabel(tag: string, locale: SupportedLocale = DEFAULT_LOCALE): string {
  return (
    (locale === "de" ? getGermanTagName(tag) : undefined) ??
    tag.charAt(0).toUpperCase() + tag.slice(1)
  );
}

/** The same for the tags of a skill or support as one text, e.g. "AoE, Cold". */
export function formatTagString(
  tagString: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return tagString
    .split(", ")
    .map((tag) => getSkillTagLabel(tag, locale))
    .join(", ");
}

/** The same as `matchesGermanMechanicName` for the tags and the gem type of a skill or support. */
export function matchesGermanTagName(
  tags: readonly string[],
  searchWord: string,
  locale: SupportedLocale,
): boolean {
  return tags.some((tag) => {
    const name = getGermanTagName(tag);
    const names = [...(name ? [name] : []), ...(TAG_SEARCH_ALIASES[tag]?.searchAliases ?? [])];
    return matchesGermanName(
      names.map((entry) => entry.toLowerCase()),
      searchWord,
      locale,
    );
  });
}
