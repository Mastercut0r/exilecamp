import type { SupportedLocale } from "@poe2-planner/domain";

/**
 * German display texts for the effects and drawbacks of supports.
 *
 * The generated data carries one English `label` each. The domain groups, compares and searches by
 * it, so it stays the key and is translated only where it is shown. Names follow
 * `data/generated/keywords.json`. A label is translated completely or stays English, a test lists
 * those that do.
 */

type Terms = Readonly<Record<string, string>>;

const DAMAGE_TYPES: Terms = {
  Physical: "physischer Schaden",
  Fire: "Feuerschaden",
  Cold: "Kälteschaden",
  Lightning: "Blitzschaden",
  Chaos: "Chaosschaden",
};

/** Used after "von" and "auf". */
const AILMENTS: Terms = {
  Ignite: "Entzünden",
  Poison: "Gift",
  Bleed: "Bluten",
  Bleeding: "Bluten",
  Shock: "Schock",
  Freeze: "Einfrieren",
  Chill: "Unterkühlen",
  Blind: "Blenden",
  Exposure: "Anfälligkeit",
  Pin: "Festsetzen",
  Stun: "Betäubung",
  Ailment: "Beeinträchtigungen",
  "Damaging Ailment": "schädigenden Beeinträchtigungen",
};

/** What a percentage changes. `gender` selects the ending of "erhöht" and "verringert". */
const SUBJECTS: Readonly<
  Record<string, { readonly text: string; readonly gender: "m" | "f" }>
> = {
  Damage: { text: "Schaden", gender: "m" },
  "Hit Damage": { text: "Trefferschaden", gender: "m" },
  "Elemental Damage": { text: "Elementarschaden", gender: "m" },
  "Cold & Fire Damage": { text: "Kälte- und Feuerschaden", gender: "m" },
  "Cold & Lightning Damage": { text: "Kälte- und Blitzschaden", gender: "m" },
  "Fire & Lightning Damage": { text: "Feuer- und Blitzschaden", gender: "m" },
  "Maximum Physical Damage": { text: "maximaler physischer Schaden", gender: "m" },
  "Projectile Damage": { text: "Projektilschaden", gender: "m" },
  "Forked Projectile Damage": { text: "Schaden aufgegabelter Projektile", gender: "m" },
  "Spectral Projectile Damage": { text: "Schaden von Spektralprojektilen", gender: "m" },
  "Non-Spectral Projectile Damage": {
    text: "Schaden nicht spektraler Projektile",
    gender: "m",
  },
  "Melee Damage": { text: "Nahkampfschaden", gender: "m" },
  "Minion Damage": { text: "Kreaturenschaden", gender: "m" },
  "Non-Command Minion Damage": {
    text: "Kreaturenschaden außerhalb von Befehlen",
    gender: "m",
  },
  "Aftershock Damage": { text: "Schaden von Nachbeben", gender: "m" },
  "Offering Spell Damage": { text: "Schaden von Zaubern an Opfergaben", gender: "m" },
  "Mimic Spell Damage": { text: "Zauberschaden der Imitation", gender: "m" },
  "Damage over Time": { text: "Schaden über Zeit", gender: "m" },
  "non-Ailment Damage over Time": {
    text: "Schaden über Zeit ohne Beeinträchtigungen",
    gender: "m",
  },
  Speed: { text: "Geschwindigkeit", gender: "f" },
  "Critical Hit Chance": { text: "kritische Trefferchance", gender: "f" },
  "Critical Damage Bonus": { text: "Bonus für kritische Treffer", gender: "m" },
  "Skill Effect Duration": { text: "Effektdauer des Skills", gender: "f" },
  "Skill Effect and Ailment Duration": {
    text: "Dauer von Skill-Effekten und Beeinträchtigungen",
    gender: "f",
  },
  "Shock Chance": { text: "Chance auf Schock", gender: "f" },
  "Poison Duration": { text: "Dauer von Gift", gender: "f" },
  "Curse Duration": { text: "Dauer von Flüchen", gender: "f" },
  "Detonation Time": { text: "Detonationszeit", gender: "f" },
  Chains: { text: "Verkettungen", gender: "f" },
};

/** What a percentage is added to, without "more" or "increased". */
const BONUSES: Terms = {
  "Mana Cost": "Manakosten",
  "Skill Cost": "Skill-Kosten",
  "Critical Hit Chance": "kritische Trefferchance",
  "Critical Damage Bonus": "Bonus für kritische Treffer",
  Duration: "Dauer",
  "Area of Effect": "Wirkungsbereich",
  Accuracy: "Genauigkeit",
  "Armour Break": "Rüstungsbruch",
  "Cooldown Recovery": "Abklingzeit-Rate",
  "Projectile Speed": "Projektilgeschwindigkeit",
  "Reload Speed": "Nachladegeschwindigkeit",
  "Remnant Effect": "Effekt von Überresten",
  "Remnant Pickup Range": "Sammelreichweite für Überreste",
  "Recovery / Leech": "Wiederherstellung / Raub",
  "Recovery / Leech per minute": "Wiederherstellung / Raub pro Minute",
  "Ailment/Control effect": "Effekt von Beeinträchtigungen/Kontrolle",
  "extra/added Damage": "zusätzlicher Schaden",
  "Penetration / Res reduction": "Durchdringung / Senkung von Widerständen",
};

/** Restrictions at the end of a label. */
const LIMITS: Terms = {
  "": "",
  " after Chaining": " nach dem Verketten",
  " after Piercing": " nach dem Durchbohren",
  " per Pierced Target": " pro durchbohrtem Ziel",
  " per Splinter": " pro Splitterung",
  " on Repeats": " bei Wiederholungen",
  " in Weapon Set I": " in Waffenset I",
  " in Weapon Set II": " in Waffenset II",
  " vs. Lower-Life Targets": " gegen Ziele mit niedrigerem Lebensanteil",
  " per second": " pro Sekunde",
};

const PLURALS: Readonly<Record<string, readonly [one: string, many: string]>> = {
  Projectiles: ["Projektil", "Projektile"],
  Chains: ["Verkettung", "Verkettungen"],
  Cascades: ["Kaskade", "Kaskaden"],
  Fissure: ["Spalte", "Spalten"],
  Fissures: ["Spalte", "Spalten"],
  "Branching Fissures": ["abzweigende Spalte", "abzweigende Spalten"],
  "Cooldown Uses": ["Einsatz pro Abklingzeit", "Einsätze pro Abklingzeit"],
  Limit: ["zum Maximum", "zum Maximum"],
  "to Skill Gem Level": ["zur Skill-Gem-Stufe", "zur Skill-Gem-Stufe"],
  "maximum Poison stacks": ["maximaler Gift-Stapel", "maximale Gift-Stapel"],
};

/** Labels without a number. */
const PHRASES: Terms = {
  "Adds a cooldown": "Fügt eine Abklingzeit hinzu",
  "Adds a usage condition": "Fügt eine Nutzungsbedingung hinzu",
  "Generates Charges / Rage": "Erzeugt Ladungen / Rausch",
  "Breaks Armour on Hit": "Bricht Rüstung bei Treffer",
  "Grants Ancestral Boost": "Gewährt Ahnenverstärkung",
  "Double Ancestral Boost Effect": "Doppelter Effekt der Ahnenverstärkung",
  "Strikes Are Ancestrally Boosted": "Schläge sind durch Ahnen verstärkt",
  "Final Strike Is Ancestrally Boosted": "Finaler Schlag ist durch Ahnen verstärkt",
  "Not Consumed on First Activation": "Wird bei der ersten Aktivierung nicht verbraucht",
  "Skill Is Sealed Skill": "Skill wird versiegelt",
  "Projectiles Fork": "Projektile gabeln sich auf",
  "Always Pierces": "Durchbohrt immer",
  "Chains from Shocked Targets": "Verkettet sich von geschockten Zielen",
  "Randomly Forks, Chains or Pierces": "Gabelt sich auf, verkettet sich oder durchbohrt zufällig",
  "Doubles Cooldown Uses": "Verdoppelt die Einsätze pro Abklingzeit",
  "Remnants affect Allies instead of you": "Überreste wirken auf Verbündete statt auf dich",
  "Cooldown Recovery buff when collecting Remnants":
    "Höhere Abklingzeit-Rate beim Einsammeln von Überresten",
  "Hits Ignore Enemy Fire Resistance": "Treffer ignorieren den Feuerwiderstand von Gegnern",
  "Aftershocks Create Jagged Ground": "Nachbeben erzeugen zerklüfteten Boden",
  "Hazards Trigger At End Of Duration Instead":
    "Gefahren lösen stattdessen am Ende ihrer Dauer aus",
  "Never Freeze": "Kann nicht einfrieren",
  "Never Ignite": "Kann nicht entzünden",
  "Never Shock": "Kann nicht schocken",
  "Active Skill Never Freeze Shock Ignite": "Kann nicht einfrieren, schocken oder entzünden",
  "Cannot Break Armour": "Kann keine Rüstung brechen",
  "Cannot Cause Bleeding": "Kann kein Bluten verursachen",
  "Cannot Inflict Blind": "Kann nicht blenden",
  "Cannot Inflict Maim": "Kann nicht verstümmeln",
  "Cannot Inflict Elemental Ailments": "Kann keine elementaren Beeinträchtigungen verursachen",
  "Cannot Pin": "Kann nicht festsetzen",
  "Cannot Apply Parried": "Kann Pariert nicht verursachen",
  "Cannot Cause Stun But Allow Stun Buildup":
    "Kann nicht betäuben, baut aber Betäubung auf",
  "Skill Cannot Generate Frenzy Charges": "Kann keine Raserei-Ladungen erzeugen",
  "Deal No Elemental Damage": "Verursacht keinen Elementarschaden",
  "Deal No Chaos Damage": "Verursacht keinen Chaosschaden",
  "Minions Deal No Damage": "Kreaturen verursachen keinen Schaden",
  "Ground Effects Cannot Trigger": "Bodenflächen können nichts auslösen",
  "Planned Trap Cannot Be Triggered By Enemies": "Gegner können die Falle nicht auslösen",
  "Consumes Freeze on hit": "Verbraucht Einfrieren bei Treffer",
  "Consumes Ignite on hit": "Verbraucht Entzünden bei Treffer",
  "Consumes Shock on hit": "Verbraucht Schock bei Treffer",
  "Consumes Maim on hit": "Verbraucht Verstümmeln bei Treffer",
  "Consumes Parried on hit": "Verbraucht Pariert bei Treffer",
  "Consumes Fully Broken Armour": "Verbraucht vollständig gebrochene Rüstung",
  "Consumes Power Charge": "Verbraucht Energie-Ladung",
  "Consumes Frenzy Charge": "Verbraucht Raserei-Ladung",
  "Consumes Endurance Charge": "Verbraucht Widerstands-Ladung",
};

const NUMBER = String.raw`(\d+(?:\.\d+)?)`;
const LIMIT = `(${Object.keys(LIMITS).sort().reverse().join("|")})`;

function getSubject(subject: string): (typeof SUBJECTS)[string] | undefined {
  const [, ailment, part] = /^(.+) (Effect|Buildup)$/.exec(subject) ?? [];
  const name = AILMENTS[ailment ?? ""];
  return name && part
    ? { text: `${part === "Effect" ? "Effekt" : "Aufbau"} von ${name}`, gender: "m" }
    : SUBJECTS[subject];
}

/** "-20% less Damage" becomes "20 % weniger Schaden", the minus would say it twice. */
function scale(sign: string, value: string, change: string, subject: string): string | undefined {
  const known = getSubject(subject);
  if (!known) return undefined;
  const ending = known.gender === "m" ? "er" : "e";
  const words: Terms = {
    more: `${sign}${value} % mehr`,
    increased: `${sign}${value} % erhöht${ending}`,
    less: `${value} % weniger`,
    reduced: `${value} % verringert${ending}`,
  };
  return `${words[change]} ${known.text}`;
}

function inAccusative(damage: string): string {
  return damage.replace("physischer", "physischen");
}

type Rule = (...parts: readonly string[]) => string | undefined;

/** `#` stands for a number, `@` for a restriction. The first rule that gives a text decides. */
const RULES: readonly (readonly [RegExp, Rule])[] = Object.entries<Rule>({
  "([+-]?)#% (more|increased|less|reduced) (.+?)@": (sign, n, change, subject, limit) => {
    const text = scale(sign!, n!, change!, subject!);
    return text && text + LIMITS[limit!];
  },
  "([+-]?#%) (.+)": (amount, _n, bonus) => {
    const text = BONUSES[bonus!];
    return text && `${amount!.replace("%", " %")} ${text}`;
  },
  "(\\+#%) Gain as (\\w+) Damage": (amount, _n, type) => {
    const text = DAMAGE_TYPES[type!];
    return text && `${amount!.replace("%", " %")} als extra ${text}`;
  },
  "(\\+#%) added (\\w+) Damage": (amount, _n, type) => {
    const text = DAMAGE_TYPES[type!];
    return text && `${amount!.replace("%", " %")} zusätzlicher ${text}`;
  },
  "\\+# (minimum|maximum) added (\\w+) Damage": (n, bound, type) => {
    const text = DAMAGE_TYPES[type!];
    return text && `+${n} ${bound === "minimum" ? "minimaler" : "maximaler"} zusätzlicher ${text}`;
  },
  "#% (more )?chance to inflict (\\w+)": (n, more, ailment) => {
    const text = AILMENTS[ailment!];
    return text && `${n} % ${more ? "mehr " : ""}Chance auf ${text}`;
  },
  "Enemies take #% increased (?:(\\w+) )?Damage( per stack)?": (n, type, stacks) => {
    const text = type ? DAMAGE_TYPES[type] : "Schaden";
    return text && `Gegner erleiden ${n} % erhöhten ${inAccusative(text)}${stacks ? " pro Stapel" : ""}`;
  },
  "\\+# (.+)": (n, counted) => {
    const text = PLURALS[counted!];
    return text && `+${n} ${text[n === "1" ? 0 : 1]}`;
  },
  "Minions take \\+?#% (more|less) Damage": (n, change) =>
    `Kreaturen erleiden ${n} % ${change === "more" ? "mehr" : "weniger"} Schaden`,
  "Applies Exposure for #s": (n) => `Verursacht Anfälligkeit für ${n} s`,
  "Applies # stacks of Critical Weakness": (n) => `Verursacht ${n} Stapel kritische Schwäche`,
  "Chilled Ground for #s": (n) => `Unterkühlender Boden für ${n} s`,
  "Shocked Ground for #s": (n) => `Schockender Boden für ${n} s`,
  "Dazed for #s on Critical Hit": (n) => `Du bist bei kritischem Treffer ${n} s benommen`,
  "#s cooldown/interval": (n) => `${n} s Abklingzeit/Intervall`,
  "Spends # Rage": (n) => `Verbraucht ${n} Rausch`,
  "Remnant effect delayed by #s": (n) => `Effekt von Überresten um ${n} s verzögert`,
  "Hazards cannot trigger for #s after creation": (n) =>
    `Gefahren können in den ersten ${n} s nicht auslösen`,
  "Number Of Totems Allowed Is #": (n) => `Höchstens ${n} ${n === "1" ? "Totem" : "Totems"}`,
  "Sacrifice #% Life On Skill Use": (n) => `Opfert ${n} % Leben bei Einsatz`,
  "Consume #% Of Maximum Life Flask Charges On Skill Use": (n) =>
    `Verbraucht bei Einsatz ${n} % der maximalen Lebensfläschchenfüllungen`,
  "Lose #% Of Maximum Rage On Dealing Critical Strike": (n) =>
    `Kritische Treffer kosten ${n} % des maximalen Rauschs`,
  "Gain Corrupted Blood #% Maximum Life On Hit": (n) =>
    `Treffer belegen dich mit verderbtem Blut (${n} % des maximalen Lebens)`,
  "Minion Fire Damage #% Of Maximum Life Taken Per Minute": (n) =>
    `Kreaturen erleiden pro Minute ${n} % ihres maximalen Lebens als Feuerschaden`,
  "#% Aftershock / AoE proc": (n) => `${n} % Chance auf Nachbeben / Flächeneffekt`,
  "Up to # Spectral Projectiles?": (n) =>
    `Bis zu ${n} ${n === "1" ? "Spektralprojektil" : "Spektralprojektile"}`,
  "#% chance to explode twice": (n) => `${n} % Chance, zweimal zu explodieren`,
  "#% chance to Pierce": (n) => `${n} % Chance auf Durchbohren`,
  "#% chance to Chain once from terrain": (n) =>
    `${n} % Chance, sich einmal von Gelände zu verketten`,
  "#% chance to fire # additional Projectiles": (n, count) =>
    `${n} % Chance auf ${count} zusätzliche Projektile`,
  "#% chance to create an additional Remnant": (n) =>
    `${n} % Chance auf einen zusätzlichen Überrest`,
  "#% chance to Shock a nearby enemy on Shock": (n) =>
    `${n} % Chance, bei Schock auch einen Gegner in der Nähe zu schocken`,
  "#% chance to refresh Ignite on Critical Strike": (n) =>
    `${n} % Chance, Entzünden bei kritischem Treffer zu erneuern`,
  "Maximum Critical Hit Chance: #%": (n) => `Maximale kritische Trefferchance: ${n} %`,
}).map(([pattern, rule]) => [
  new RegExp(`^${pattern.replaceAll("#", NUMBER).replace("@", LIMIT)}$`),
  rule,
]);

/** The German text, or `undefined` if the label cannot be translated completely. */
export function translateSupportLabel(label: string): string | undefined {
  const phrase = PHRASES[label];
  if (phrase) return phrase;
  for (const [pattern, rule] of RULES) {
    const match = pattern.exec(label);
    const text = match && rule(...match.slice(1));
    if (text) return text.replace(/(\d)\.(\d)/g, "$1,$2");
  }
  return undefined;
}

/** What the app shows for the label of an effect or a drawback. */
export function getSupportLabel(label: string, locale: SupportedLocale): string {
  return locale === "de" ? (translateSupportLabel(label) ?? label) : label;
}

/** What the app shows for the `stageLabel` of a support, e.g. "II" or "Esh's Radiance · Lineage". */
export function getStageLabel(stageLabel: string, locale: SupportedLocale): string {
  return locale === "de" ? stageLabel.replace(/\bLineage$/, "Abstammung") : stageLabel;
}
