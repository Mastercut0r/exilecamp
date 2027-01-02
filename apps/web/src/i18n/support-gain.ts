import type {
  DamageGainSource,
  LocalizedText,
  SupportAreaGain,
  SupportGain,
  SupportGainClass,
  SupportGainReason,
  SupportedLocale,
} from "@poe2-planner/domain";
import { resolveLocalizedText } from "@poe2-planner/domain";

type Texts<Key extends string> = Readonly<
  Record<SupportedLocale, Readonly<Record<Key, string>>>
>;

const CLASS_LABELS: Texts<SupportGainClass> = {
  en: {
    high: "Large gain",
    medium: "Medium gain",
    low: "Small gain",
    none: "Hardly any gain",
    unquantified: "Gain not quantifiable",
    independent: "General bonus",
  },
  de: {
    high: "Großer Gewinn",
    medium: "Mittlerer Gewinn",
    low: "Kleiner Gewinn",
    none: "Kaum Gewinn",
    unquantified: "Gewinn nicht bezifferbar",
    independent: "Allgemeiner Bonus",
  },
};

const REASON_TEXTS: Texts<SupportGainReason> = {
  en: {
    damage: "More damage.",
    conditionalDamage: "More damage, but only under a condition.",
    penetration: "Penetrates resistances, so it depends on the enemy.",
    rage: "Generates Rage, which raises attack damage.",
    netLessDamage: "Less damage overall.",
    gemLevel: "A higher gem level raises this skill's damage.",
    gemLevelBreakpoint:
      "From level 20, the higher gem level raises the damage and adds another beam or projectile.",
    buffDuration: "The effect lasts longer.",
    buffUptime: "The buff is active more often.",
    cooldown: "The skill is ready more often.",
    repeatInterval: "The effect repeats more often.",
    speed: "The skill is used faster.",
    cooldownLimitedSpeed: "Faster to use, but the cooldown limits the benefit.",
    area: "Hits a larger area.",
    control: "Strengthens control or status effects.",
    cost: "Lowers the cost.",
    additionalUses: "Grants additional uses.",
    additionalHits: "Hits more often or reaches more enemies.",
    higherLimit: "More of it can be active at once.",
    fasterDetonation: "Detonates sooner.",
    strongerRemnants: "Makes the Remnants stronger.",
    additionalRemnants: "Creates more Remnants.",
    remnantPickupRange: "Remnants can be collected from further away.",
    remnantsForAllies: "No gain for you: the Remnants affect Allies in your Presence instead.",
    remnantBuff: "Collecting a Remnant grants you a buff that makes cooldowns recover faster.",
    killExplosion:
      "Helps against groups, because slain enemies explode. The skill itself does not get stronger.",
    survival: "Helps with survival or comfort.",
    unprovenTrigger:
      "More damage only if this skill meets the trigger itself.",
  },
  de: {
    damage: "Mehr Schaden.",
    conditionalDamage: "Mehr Schaden, aber nur unter einer Bedingung.",
    penetration: "Durchdringt Widerstände, hängt also vom Gegner ab.",
    rage: "Erzeugt Rausch, der den Angriffsschaden erhöht.",
    netLessDamage: "Unterm Strich weniger Schaden.",
    gemLevel: "Eine höhere Stufe erhöht den Schaden dieses Skills.",
    gemLevelBreakpoint:
      "Ab Stufe 20 bringt die höhere Stufe mehr Schaden und einen weiteren Strahl oder ein weiteres Projektil.",
    buffDuration: "Die Wirkung hält länger.",
    buffUptime: "Die Stärkung ist öfter aktiv.",
    cooldown: "Der Skill ist öfter bereit.",
    repeatInterval: "Die Wirkung wiederholt sich öfter.",
    speed: "Der Skill wird schneller ausgeführt.",
    cooldownLimitedSpeed:
      "Schneller ausgeführt, aber die Abklingzeit begrenzt den Nutzen.",
    area: "Trifft eine größere Fläche.",
    control: "Verstärkt Kontrolle oder Beeinträchtigungen.",
    cost: "Senkt die Kosten.",
    additionalUses: "Gibt zusätzliche Einsätze.",
    additionalHits: "Trifft öfter oder erreicht mehr Gegner.",
    higherLimit: "Davon kann mehr gleichzeitig aktiv sein.",
    fasterDetonation: "Zündet früher.",
    strongerRemnants: "Macht die Überreste stärker.",
    additionalRemnants: "Erzeugt mehr Überreste.",
    remnantPickupRange: "Überreste lassen sich aus größerer Entfernung einsammeln.",
    remnantsForAllies:
      "Kein Gewinn für dich: Die Überreste wirken stattdessen auf Verbündete in deiner Präsenz.",
    remnantBuff:
      "Beim Einsammeln eines Überrests erhältst du eine Stärkung, durch die sich Abklingzeiten schneller erholen.",
    killExplosion:
      "Hilft gegen Gruppen, weil getötete Gegner explodieren. Der Skill selbst wird nicht stärker.",
    survival: "Hilft beim Überleben oder beim Komfort.",
    unprovenTrigger:
      "Mehr Schaden nur, wenn dieser Skill den Auslöser selbst schafft.",
  },
};

const INDEPENDENT_BONUS_TEXTS: Readonly<Record<SupportedLocale, string>> = {
  en: "Does not depend on this skill. Any other persistent buff provides it, too.",
  de: "Hängt nicht von diesem Skill ab. Jede andere dauerhafte Stärkung gibt ihn genauso.",
};

/** Texts for gains that turn out to be zero or negative. */
const NO_GAIN_TEXTS: Texts<"none" | "negative" | "uptime"> = {
  en: {
    none: "Changes nothing that counts for this skill.",
    negative: "The drawback outweighs the benefit.",
    uptime: "The buff already lasts until the cooldown is over.",
  },
  de: {
    none: "Ändert nichts, was bei diesem Skill zählt.",
    negative: "Der Nachteil überwiegt.",
    uptime: "Die Stärkung hält schon jetzt bis zum Ende der Abklingzeit.",
  },
};

const DAMAGE_TYPE_NAMES: Texts<DamageGainSource["gainedType"]> = {
  en: {
    physical: "Physical", fire: "Fire", cold: "Cold", lightning: "Lightning", chaos: "Chaos",
  },
  de: {
    physical: "physischer Schaden", fire: "Feuer", cold: "Kälte", lightning: "Blitz", chaos: "Chaos",
  },
};

/** One phrase for each skill, the tree and each ascendancy node, with all damage types they grant. */
function describeSources(
  sources: readonly DamageGainSource[],
  locale: SupportedLocale,
): readonly string[] {
  const typesByName = new Map<string, Set<string>>();
  for (const source of sources) {
    const name =
      source.origin === "passiveTree"
        ? TREE_NAMES[locale]
        : source.origin === "ascendancy"
          ? nameAscendancyNodes([source.nodeName], locale)
          : (resolveLocalizedText(source.skillName, locale) ?? source.skillName.en);
    const types = typesByName.get(name) ?? new Set();
    typesByName.set(name, types.add(DAMAGE_TYPE_NAMES[locale][source.gainedType]));
  }
  return [...typesByName].map(([name, types]) => {
    const list = new Intl.ListFormat(locale).format(types);
    return locale === "de"
      ? `${name} schon Schaden als ${list} gibt`
      : `${name} already grants damage as ${list}`;
  });
}

const TREE_NAMES: Readonly<Record<SupportedLocale, string>> = {
  en: "the passive tree",
  de: "der Skillbaum",
};

/** "the ascendancy node Turning of the Seasons" */
function nameAscendancyNodes(
  nodes: readonly LocalizedText[],
  locale: SupportedLocale,
): string {
  const names = [...new Set(nodes.map((node) => resolveLocalizedText(node, locale) ?? node.en))];
  const list = new Intl.ListFormat(locale).format(
    names.map((name) => (locale === "de" ? `„${name}“` : `“${name}”`)),
  );
  const isOne = names.length === 1;
  return locale === "de"
    ? `${isOne ? "der" : "die"} Aszendenzknoten ${list}`
    : `the ascendancy node${isOne ? "" : "s"} ${list}`;
}

/** The tree and ascendancy nodes as the subject of a sentence. */
function nameTreeParts(
  hasTree: boolean,
  nodes: readonly LocalizedText[],
  locale: SupportedLocale,
): { readonly subject: string; readonly isPlural: boolean } {
  const parts = [
    ...(hasTree ? [TREE_NAMES[locale]] : []),
    ...(nodes.length > 0 ? [nameAscendancyNodes(nodes, locale)] : []),
  ];
  return {
    subject: parts.join(locale === "de" ? " und " : " and "),
    isPlural: parts.length > 1 || new Set(nodes.map(({ en }) => en)).size > 1,
  };
}

/**
 * Names the buffs, the tree and the ascendancy nodes if the damage they already give makes a gain
 * noticeably smaller or larger.
 */
export function getChangedGainText(
  {
    reducedBy = [],
    raisedBy = [],
    reducedByTreeIncrease,
    reducedByTreeUptime,
    reducedByAscendancyIncrease = [],
    reducedByAscendancyUptime = [],
  }: Pick<
    SupportAreaGain,
    | "reducedBy"
    | "raisedBy"
    | "reducedByTreeIncrease"
    | "reducedByTreeUptime"
    | "reducedByAscendancyIncrease"
    | "reducedByAscendancyUptime"
  >,
  locale: SupportedLocale,
): string | undefined {
  const reducing = [...describeSources(reducedBy, locale)];
  if (reducedByTreeIncrease) {
    const { subject, isPlural } = nameTreeParts(true, reducedByAscendancyIncrease, locale);
    reducing.push(
      locale === "de"
        ? `${subject} den Angriffsschaden schon stark ${isPlural ? "erhöhen" : "erhöht"}`
        : `${subject} already ${isPlural ? "increase" : "increases"} attack damage a lot`,
    );
  }
  const raising = describeSources(raisedBy, locale);
  const texts: string[] = [];
  if (reducedByTreeUptime || reducedByAscendancyUptime.length > 0) {
    const { subject, isPlural } = nameTreeParts(
      reducedByTreeUptime === true,
      reducedByAscendancyUptime,
      locale,
    );
    texts.push(
      locale === "de"
        ? `Weniger Gewinn, weil ${subject} die Laufzeit schon ${isPlural ? "verbessern" : "verbessert"}.`
        : `Less gain, because ${subject} already ${isPlural ? "improve" : "improves"} the uptime.`,
    );
  }
  if (reducing.length > 0) {
    texts.push(
      locale === "de"
        ? `Weniger Schadensgewinn, weil ${reducing.join(" und ")}.`
        : `Less damage gain, because ${reducing.join(" and ")}.`,
    );
  }
  if (raising.length > 0) {
    texts.push(
      locale === "de"
        ? `Mehr Schadensgewinn, weil ${raising.join(" und ")}.`
        : `More damage gain, because ${raising.join(" and ")}.`,
    );
  }
  return texts.length > 0 ? texts.join(" ") : undefined;
}

export function getSupportGainLabel(
  gainClass: SupportGainClass,
  locale: SupportedLocale,
): string {
  return CLASS_LABELS[locale][gainClass];
}

/** Main effects a card names even if the drawback outweighs them. */
const NAMED_DESPITE_DRAWBACK: ReadonlySet<SupportGainReason> = new Set([
  "additionalHits", "additionalUses", "higherLimit", "fasterDetonation",
]);

export function getSupportGainText(gain: SupportGain, locale: SupportedLocale): string {
  if (gain.gainClass === "independent") return INDEPENDENT_BONUS_TEXTS[locale];
  const change = gain.areas
    .map((area) => getChangedGainText(area, locale))
    .find((entry) => entry !== undefined);
  return [getMainGainText(gain, locale), change, getCoveredText(gain.coveredBy, locale)]
    .filter((entry) => entry !== undefined)
    .join(" ");
}

/** Names the skills of the build that already do most of what the support does. */
export function getCoveredText(
  coveredBy: readonly LocalizedText[] = [],
  locale: SupportedLocale,
): string | undefined {
  if (coveredBy.length === 0) return undefined;
  const names = new Intl.ListFormat(locale).format(
    coveredBy.map((name) => resolveLocalizedText(name, locale) ?? name.en),
  );
  const isOne = coveredBy.length === 1;
  return locale === "de"
    ? `${names} ${isOne ? "deckt" : "decken"} das weitgehend ab.`
    : `${names} already ${isOne ? "covers" : "cover"} most of this.`;
}

function getMainGainText(
  { gainClass, primary, areas }: SupportGain,
  locale: SupportedLocale,
): string {
  if (gainClass === "none" || !primary) {
    if (primary?.reason === "buffUptime") return NO_GAIN_TEXTS[locale].uptime;
    if (primary?.reason === "remnantsForAllies") return REASON_TEXTS[locale].remnantsForAllies;
    // A gain that still ends up in this class was cancelled out by a drawback.
    const isUnchanged = !primary || Math.abs(primary.percent ?? 1) < 1;
    if (isUnchanged) return NO_GAIN_TEXTS[locale].none;
    const benefit = areas.find(
      ({ reason, percent }) => NAMED_DESPITE_DRAWBACK.has(reason) && (percent ?? 1) > 0,
    );
    return [
      ...(benefit ? [REASON_TEXTS[locale][benefit.reason]] : []),
      NO_GAIN_TEXTS[locale].negative,
    ].join(" ");
  }
  return REASON_TEXTS[locale][primary.reason];
}
