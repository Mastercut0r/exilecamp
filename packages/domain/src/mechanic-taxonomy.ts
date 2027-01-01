import { MECHANIC_TAGS, type MechanicTag } from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";

export const MECHANIC_ROLES = [
  "comboPayoff",
  "hybridResource",
  "standaloneEffect",
] as const;
export type MechanicRole = (typeof MECHANIC_ROLES)[number];

export interface MechanicTaxonomyEntry {
  readonly mechanic: MechanicTag;
  readonly role: MechanicRole;
  /**
   * True when producing this mechanic provides immediate standalone value
   * without requiring a dedicated consumer (`standaloneEffect` & `hybridResource`).
   */
  readonly hasStandaloneValue: boolean;
  /**
   * True when this mechanic is primarily a combo currency or trigger whose main
   * purpose is being consumed by a payoff (`comboPayoff`).
   */
  readonly expectsConsumer: boolean;
  /** Human-readable localized mechanic name (`en` baseline, `de` localized). */
  readonly label: LocalizedText;
  /**
   * Concise, player-friendly explanation of the mechanic's standalone effect
   * or combo purpose (`en` baseline, `de` localized).
   */
  readonly summary: LocalizedText;
  /** Former names in the app. The search still finds the mechanic by them, they are never shown. */
  readonly searchAliases: readonly string[];
}

interface RawMechanicTaxonomyInput {
  readonly role: MechanicRole;
  readonly label: LocalizedText;
  readonly summary: LocalizedText;
  readonly searchAliases?: readonly string[];
}

const RAW_MECHANIC_TAXONOMY: Readonly<
  Record<MechanicTag, RawMechanicTaxonomyInput>
> = {
  ArmourBreak: {
    role: "hybridResource",
    label: { en: "Armour Break", de: "Rüstungsbruch" },
    summary: {
      en: "Reduces enemy Armour (Fully Broken Armour makes enemies take increased Physical damage) and can also be consumed by payoff skills.",
      de: "Reduziert gegnerische Rüstung (vollständig gebrochene Rüstung erhöht erlittenen physischen Schaden) und kann zusätzlich von Payoff-Skills verbraucht werden.",
    },
  },
  Bleed: {
    role: "hybridResource",
    label: { en: "Bleed", de: "Blutung" },
    summary: {
      en: "Inflicts Physical damage over time (stronger while enemies move) and can also fuel Bleed-consuming payoffs.",
      de: "Verursacht physischen Schaden über Zeit (stärker bei Bewegung) und kann zusätzlich Blutung-Payoffs speisen.",
    },
  },
  Blind: {
    role: "standaloneEffect",
    label: { en: "Blind", de: "Blenden" },
    summary: {
      en: "Reduces affected enemies' Accuracy automatically, making their Attacks miss more often.",
      de: "Verringert automatisch die Treffsicherheit betroffener Gegner, sodass ihre Angriffe häufiger verfehlen.",
    },
  },
  Chill: {
    role: "standaloneEffect",
    label: { en: "Chill", de: "Unterkühlung" },
    summary: {
      en: "Slows affected enemies' Action Speed (movement, attacks, and casts) automatically.",
      de: "Verlangsamt die Aktionsgeschwindigkeit betroffener Gegner (Bewegung, Angriffe und Zauber) automatisch.",
    },
  },
  Corpse: {
    role: "comboPayoff",
    label: { en: "Corpse", de: "Leiche" },
    summary: {
      en: "Combo resource from defeated enemies or corpse skills, consumed by detonators, offerings, and minion skills.",
      de: "Kombo-Ressource aus besiegten Gegnern oder Leichen-Skills – wird von Detonations-, Opfer- und Diener-Skills verbraucht.",
    },
  },
  Curse: {
    role: "standaloneEffect",
    label: { en: "Curse", de: "Fluch" },
    summary: {
      en: "Applies a hex debuff that weakens enemies (such as lowering resistances, damage, or speed) on its own.",
      de: "Belegt Gegner mit einem Fluch-Debuff, der sie eigenständig schwächt (z. B. Resistenzen, Schaden oder Tempo senkt).",
    },
  },
  Daze: {
    role: "standaloneEffect",
    label: { en: "Daze", de: "Benommenheit" },
    summary: {
      en: "Increases the Stun buildup enemies take from subsequent hits automatically.",
      de: "Erhöht automatisch den Betäubungs-Aufbau (Stun Buildup), den Gegner durch nachfolgende Treffer erleiden.",
    },
  },
  Detonate: {
    role: "standaloneEffect",
    label: { en: "Detonate", de: "Detonation" },
    summary: {
      en: "Triggers delayed payloads such as grenades, fissures, gas clouds, or lodged spears to explode immediately.",
      de: "Löst verzögerte Effekte wie Granaten, Spalten, Gaswolken oder Speere sofort zur Explosion aus.",
    },
  },
  Electrocute: {
    role: "standaloneEffect",
    label: { en: "Electrocute", de: "Elektrisieren" },
    summary: {
      en: "Interrupts enemies and immobilises them for a few seconds once enough buildup from Lightning hits is reached.",
      de: "Unterbricht Gegner und macht sie für einige Sekunden handlungsunfähig, sobald Blitztreffer genug aufgebaut haben.",
    },
  },
  Empower: {
    role: "standaloneEffect",
    label: { en: "Empower", de: "Ermächtigung" },
    summary: {
      en: "Enhances your next attacks or skills with bonus damage or extra effects automatically.",
      de: "Verstärkt deine nächsten Angriffe oder Skills automatisch mit Bonusschaden oder Zusatzeffekten.",
    },
  },
  EnduranceCharge: {
    role: "comboPayoff",
    label: { en: "Endurance Charge", de: "Widerstands-Ladung" },
    searchAliases: ["Ausdauer-Ladung"],
    summary: {
      en: "Consumable Charge resource used by totems, payoff skills, or optional Warcry cooldown bypasses.",
      de: "Verbrauchbare Ladungs-Ressource für Totems, Payoff-Skills oder optionale Warcry-Cooldown-Bypässe.",
    },
  },
  Exposure: {
    role: "standaloneEffect",
    label: { en: "Exposure", de: "Anfälligkeit" },
    summary: {
      en: "Lowers affected enemies' Elemental Resistance, directly increasing your elemental damage.",
      de: "Senkt die Elementarresistenz betroffener Gegner und erhöht direkt deinen Elementarschaden.",
    },
  },
  Freeze: {
    role: "hybridResource",
    label: { en: "Freeze", de: "Einfrieren" },
    summary: {
      en: "Completely immobilizes enemies for crowd control and can also be consumed or shattered by Cold payoffs.",
      de: "Friert Gegner vollständig ein (starke Kontrolle) und kann zusätzlich von Kälte-Payoffs verbraucht oder zersplittert werden.",
    },
  },
  FrenzyCharge: {
    role: "comboPayoff",
    label: { en: "Frenzy Charge", de: "Raserei-Ladung" },
    summary: {
      en: "Consumable Charge resource spent by Bow, Spear, and Strike skills for extra projectiles, repeats, or bursts.",
      de: "Verbrauchbare Ladungs-Ressource, die Bogen-, Speer- und Strike-Skills für zusätzliche Projektile, Wiederholungen oder Explosionen ausgeben.",
    },
  },
  Glory: {
    role: "standaloneEffect",
    label: { en: "Glory", de: "Ruhm" },
    summary: {
      en: "Builds up through combat triggers to unlock high-impact skills once full.",
      de: "Baut sich im Kampf auf, um bei voller Ladung besonders starke Skills freizuschalten.",
    },
  },
  Hinder: {
    role: "standaloneEffect",
    label: { en: "Hinder", de: "Lähmen" },
    searchAliases: ["Behinderung"],
    summary: {
      en: "Reduces affected enemies' Movement Speed automatically.",
      de: "Verringert die Bewegungsgeschwindigkeit betroffener Gegner automatisch.",
    },
  },
  Ignite: {
    role: "hybridResource",
    label: { en: "Ignite", de: "Entzünden" },
    summary: {
      en: "Deals Fire damage over time on its own and can also be consumed by Fire payoffs.",
      de: "Verursacht eigenständig Feuerschaden über Zeit und kann zusätzlich von Feuer-Payoffs verbraucht werden.",
    },
  },
  Infusion: {
    role: "comboPayoff",
    label: { en: "Infusion", de: "Infusion" },
    summary: {
      en: "Elemental remnant currency picked up to empower compatible spells with enhanced effects.",
      de: "Elementare Remnant-Ressource, die passende Zauber beim Verbrauch deutlich verstärkt.",
    },
  },
  Maim: {
    role: "standaloneEffect",
    label: { en: "Maim", de: "Verstümmeln" },
    summary: {
      en: "Slows enemies' Movement Speed and reduces their Evasion automatically.",
      de: "Verlangsamt die Bewegungsgeschwindigkeit von Gegnern und senkt automatisch ihr Ausweichen.",
    },
  },
  Mark: {
    role: "comboPayoff",
    label: { en: "Mark", de: "Mal" },
    summary: {
      en: "Target debuff designed to be activated or consumed by follow-up hits for bursts, debuffs, or charges.",
      de: "Ziel-Debuff, der durch Folgetreffer aktiviert oder verbraucht wird, um Explosionen, Effekte oder Ladungen auszulösen.",
    },
  },
  Parried: {
    role: "comboPayoff",
    label: { en: "Parried", de: "Pariert" },
    summary: {
      en: "Vulnerability window created by parrying, consumed by counterattacks for bursts or Frenzy Charges.",
      de: "Durch Parieren erzeugtes Verwundbarkeits-Fenster, das Gegenangriffe für Explosionen oder Raserei-Ladungen verbrauchen.",
    },
  },
  Pin: {
    role: "standaloneEffect",
    label: { en: "Pin", de: "Festsetzen" },
    searchAliases: ["Festnageln"],
    summary: {
      en: "Immobilizes enemies in place, preventing them from moving.",
      de: "Setzt Gegner an Ort und Stelle fest und verhindert jede Bewegung.",
    },
  },
  Poison: {
    role: "standaloneEffect",
    label: { en: "Poison", de: "Gift" },
    summary: {
      en: "Deals Chaos damage over time that bypasses Energy Shield.",
      de: "Verursacht Chaosschaden über Zeit, der Energieschild umgeht.",
    },
  },
  PowerCharge: {
    role: "comboPayoff",
    label: { en: "Power Charge", de: "Energie-Ladung" },
    searchAliases: ["Kraft-Ladung"],
    summary: {
      en: "Consumable Charge resource spent by payoff skills and totems for extra damage, projectiles, or buffs.",
      de: "Verbrauchbare Ladungs-Ressource, die Payoff-Skills und Totems für Bonusschaden, Projektile oder Buffs ausgeben.",
    },
  },
  Rage: {
    role: "hybridResource",
    label: { en: "Rage", de: "Rausch" },
    searchAliases: ["Wut"],
    summary: {
      en: "Passively increases your Attack damage per stack and can also be spent by Rage payoffs.",
      de: "Erhöht passiv deinen Angriffsschaden pro Stapel und kann zusätzlich von Rausch-Payoffs ausgegeben werden.",
    },
  },
  Shock: {
    role: "hybridResource",
    label: { en: "Shock", de: "Schock" },
    summary: {
      en: "Causes enemies to take increased damage from all sources and can also be consumed by Lightning payoffs.",
      de: "Lässt Gegner erhöhten Schaden aus allen Quellen erleiden und kann zusätzlich von Blitz-Payoffs verbraucht werden.",
    },
  },
  Stun: {
    role: "hybridResource",
    label: { en: "Stun", de: "Betäubung" },
    summary: {
      en: "Interrupts and immobilizes enemies (Heavy Stun / Primed for Stun) and can also trigger Stun payoffs.",
      de: "Unterbricht und betäubt Gegner (Heavy Stun / Primed for Stun) und kann zusätzlich Stun-Payoffs auslösen.",
    },
  },
};

function buildTaxonomyRecord(): Readonly<
  Record<MechanicTag, MechanicTaxonomyEntry>
> {
  const result = {} as Record<MechanicTag, MechanicTaxonomyEntry>;
  for (const mechanic of MECHANIC_TAGS) {
    const raw = RAW_MECHANIC_TAXONOMY[mechanic];
    result[mechanic] = {
      mechanic,
      role: raw.role,
      hasStandaloneValue: raw.role !== "comboPayoff",
      expectsConsumer: raw.role === "comboPayoff",
      label: raw.label,
      summary: raw.summary,
      searchAliases: raw.searchAliases ?? [],
    };
  }
  return result;
}

/**
 * Deterministic taxonomy metadata for all 26 `MechanicTag`s.
 *
 * - `comboPayoff`: primarily Setup -> Payoff currencies/triggers (expects a consumer)
 * - `hybridResource`: immediately useful on its own, and optionally consumable by payoffs
 * - `standaloneEffect`: self-contained buffs, debuffs & control effects (no consumer needed)
 */
export const MECHANIC_TAXONOMY: Readonly<
  Record<MechanicTag, MechanicTaxonomyEntry>
> = buildTaxonomyRecord();

export function getMechanicTaxonomy(
  mechanic: MechanicTag,
): MechanicTaxonomyEntry {
  return MECHANIC_TAXONOMY[mechanic];
}

export function getMechanicRole(mechanic: MechanicTag): MechanicRole {
  return MECHANIC_TAXONOMY[mechanic].role;
}

export function isStandaloneValueMechanic(mechanic: MechanicTag): boolean {
  return MECHANIC_TAXONOMY[mechanic].hasStandaloneValue;
}

export function isComboPayoffMechanic(mechanic: MechanicTag): boolean {
  return MECHANIC_TAXONOMY[mechanic].expectsConsumer;
}

export function getMechanicSummary(
  mechanic: MechanicTag,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  return (
    resolveLocalizedText(MECHANIC_TAXONOMY[mechanic].summary, locale) ??
    MECHANIC_TAXONOMY[mechanic].summary.en
  );
}

/** German names a search finds the mechanic by, in lower case, including the former ones. */
function getGermanMechanicNames(mechanic: MechanicTag): readonly string[] {
  const { label, searchAliases } = MECHANIC_TAXONOMY[mechanic];
  return [label.de ?? "", ...searchAliases]
    .filter((name) => name.length > 0)
    .map((name) => name.toLowerCase());
}

/** Tag and English name of the mechanic, in lower case. */
function getEnglishMechanicNames(mechanic: MechanicTag): readonly string[] {
  return [mechanic.toLowerCase(), MECHANIC_TAXONOMY[mechanic].label.en.toLowerCase()];
}

/**
 * Whether a lower-case search word finds one of the mechanics: by any part of the tag or the
 * English name, or by the German name as in `matchesGermanMechanicName`.
 */
export function matchesMechanicName(
  mechanics: readonly MechanicTag[],
  searchWord: string,
  locale: SupportedLocale,
): boolean {
  return (
    mechanics.some((mechanic) =>
      getEnglishMechanicNames(mechanic).some((name) => name.includes(searchWord)),
    ) || matchesGermanMechanicName(mechanics, searchWord, locale)
  );
}

/**
 * Whether a lower-case search word is the English name of a mechanic and no German one.
 * Inside a longer German word it is only a coincidence, e.g. "stun" in "Rüstung".
 */
export function isEnglishMechanicWord(searchWord: string): boolean {
  return (
    MECHANIC_TAGS.some((mechanic) =>
      getEnglishMechanicNames(mechanic).some((name) => name.split(" ").includes(searchWord)),
    ) && !matchesGermanMechanicName(MECHANIC_TAGS, searchWord, "de")
  );
}

/**
 * Whether a lower-case search word is the German name of one of the mechanics, or a word of it.
 * It never matches inside a word, otherwise "stun" finds "Rüstungsbruch". Unfinished words count
 * in German only, so that "behind" does not find Hinder by its former
 * German name in the English app.
 */
export function matchesGermanMechanicName(
  mechanics: readonly MechanicTag[],
  searchWord: string,
  locale: SupportedLocale,
): boolean {
  return mechanics.some((mechanic) =>
    matchesGermanName(getGermanMechanicNames(mechanic), searchWord, locale),
  );
}

/** German names of skill tags that are no mechanics, in lower case. */
const TAG_SEARCH_NAMES: ReadonlyMap<
  string,
  Pick<MechanicTaxonomyEntry, "searchAliases"> & { readonly name: string }
> = new Map([
  [
    "companion",
    {
      name: "gefährten",
      searchAliases: ["begleiter"],
    },
  ],
]);

/** The same as `matchesGermanMechanicName` for the tags of a skill. */
export function matchesGermanTagName(
  tags: readonly string[],
  searchWord: string,
  locale: SupportedLocale,
): boolean {
  return tags.some((tag) => {
    const names = TAG_SEARCH_NAMES.get(tag);
    return (
      names !== undefined &&
      matchesGermanName([names.name, ...names.searchAliases], searchWord, locale)
    );
  });
}

function matchesGermanName(
  names: readonly string[],
  searchWord: string,
  locale: SupportedLocale,
): boolean {
  return names.some((name) =>
    [name, ...name.split("-")].some((word) =>
      locale === "de" ? word.startsWith(searchWord) : word === searchWord,
    ),
  );
}
