import {
  EMPOWERED_ATTACKS,
  IMMOBILISED_STATE,
  IMMOBILISING_MECHANICS,
  MECHANIC_TAGS,
  getFocusTagLabel,
  type MechanicTag,
  type PassiveCondition,
  type PassiveDamageGain,
  type PassiveEnemyState,
  type PassiveFitReason,
  type PassiveReasonCode,
  type PassiveSkillTopic,
  type PassiveUtility,
  type PassiveVerdictKind,
  type SharedPassivePurpose,
  type SupportedLocale,
  type SurvivalPillar,
} from "@poe2-planner/domain";
import { getMechanicLabel } from "./mechanics";
import { quoteStatText, type GermanStatTexts } from "./stat-texts";

export interface PassivePlannerCopy {
  readonly title: string;
  readonly offenseTitle: string;
  readonly loading: string;
  readonly errorTitle: string;
  readonly errorText: string;
  readonly reload: string;
  readonly summaryMarked: (count: number) => string;
  readonly summaryPoints: (points: number, exact: boolean) => string;
  readonly summaryUnreachable: (count: number) => string;
  readonly filterLabel: string;
  readonly allSkills: string;
  readonly multiSkillTitle: string;
  readonly multiSkillSubtitle: string;
  readonly comboTitle: (mechanic: string) => string;
  readonly comboPrepares: (
    skills: readonly string[],
    mechanic: string,
  ) => string;
  readonly comboProfits: (skills: readonly string[]) => string;
  readonly skillTitle: (skill: string) => string;
  readonly survivalTitle: string;
  readonly goalSubtitle: string;
  readonly noGoalsHint: string;
  readonly noGoalsAction: string;
  readonly noSkillsHint: string;
  readonly noSkillsAction: string;
  readonly noFitsHint: string;
  readonly noGoalFitsHint: string;
  readonly wouldFitTitle: (count: number) => string;
  readonly showMore: (remaining: number) => string;
  readonly helpsSkills: (count: number, total: number) => string;
  readonly forGoals: (goals: readonly string[]) => string;
  readonly generallyUseful: string;
  readonly generallyUsefulTitle: (count: number) => string;
  readonly markLabel: (name: string) => string;
  readonly must: string;
  readonly nice: string;
  readonly points: (points: number) => string;
  readonly pointsHint: string;
  readonly pointsPending: string;
  readonly pointsUnavailable: string;
  readonly onRoute: string;
  readonly owned: string;
  readonly noPath: string;
  readonly anointOnly: string;
  readonly recipe: string;
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly searchClear: string;
  readonly searchTitle: string;
  readonly searchCount: (count: number) => string;
  readonly searchEmpty: (query: string) => string;
  readonly searchNoSkills: string;
  readonly verdicts: Readonly<Record<PassiveVerdictKind, string>>;
  /** `quotes` come from `quoteStatText`. */
  readonly drawback: (quotes: readonly string[]) => string;
  /** `purpose` comes from `describeAlternativePurpose`. */
  readonly alternativesTitle: (purpose: string, count: number) => string;
  readonly alternativesPending: string;
  readonly mark: string;
}

export function joinList(
  items: readonly string[],
  locale: SupportedLocale,
  type: Intl.ListFormatType = "conjunction",
): string {
  return new Intl.ListFormat(locale, { type }).format(items);
}

/** One name for it in the suggestions, in the search, and in the ascendancies. */
export const GENERALLY_USEFUL: Readonly<Record<SupportedLocale, string>> = {
  de: "Allgemein nützlich",
  en: "Generally useful",
};

const COPY: Readonly<Record<SupportedLocale, PassivePlannerCopy>> = {
  de: {
    title: "Notables für deinen Build",
    offenseTitle: "Schaden & Skills",
    loading: "Passiver Baum wird geladen …",
    errorTitle: "Der passive Baum konnte nicht geladen werden",
    errorText: "Prüfe deine Verbindung und lade die Seite neu. Dein Build bleibt gespeichert.",
    reload: "Seite neu laden",
    summaryMarked: (count) => `${count} gemerkt`,
    summaryPoints: (points, exact) =>
      `${exact ? "" : "ca. "}${points} ${points === 1 ? "Punkt" : "Punkte"} gesamt`,
    summaryUnreachable: (count) => `${count} ohne Weg im Baum`,
    filterLabel: "Notables nach Skill filtern",
    allSkills: "Alle Skills",
    multiSkillTitle: "Stärkt mehrere deiner Skills",
    multiSkillSubtitle: "Hilft mindestens der Hälfte deiner Skills",
    comboTitle: (mechanic) => `Deine ${mechanic}-Kombo`,
    comboPrepares: (skills, mechanic) =>
      `${joinList(skills, "de")} ${skills.length === 1 ? "bereitet" : "bereiten"} ${mechanic} vor.`,
    comboProfits: (skills) =>
      `${joinList(skills, "de")} ${skills.length === 1 ? "profitiert" : "profitieren"} davon.`,
    skillTitle: (skill) => `Für ${skill}`,
    survivalTitle: "Überleben",
    goalSubtitle: "Defensivziel aus deinem Build-Profil",
    noGoalsHint:
      "Dein Profil enthält noch kein Defensivziel. Wähle eines, damit die Vorschläge besser zu dir passen.",
    noGoalsAction: "Defensivziel wählen",
    noSkillsHint:
      "Noch keine Skills im Build. Füge welche hinzu, um passende Notables für sie zu sehen.",
    noSkillsAction: "Zum Makro-Board",
    noFitsHint: "Für diese Auswahl gibt es keine passenden Notables.",
    noGoalFitsHint: "Für dieses Ziel gibt es keine weiteren passenden Notables.",
    wouldFitTitle: (count) => `Würde passen, wenn … (${count})`,
    showMore: (remaining) => `Mehr anzeigen (noch ${remaining})`,
    helpsSkills: (count, total) =>
      `Hilft ${count} von ${total} ${total === 1 ? "Skill" : "Skills"}`,
    forGoals: (goals) =>
      `Für ${goals.length === 1 ? "dein Ziel" : "deine Ziele"} ${joinList(goals, "de")}`,
    generallyUseful: GENERALLY_USEFUL.de,
    generallyUsefulTitle: (count) => `${GENERALLY_USEFUL.de} (${count})`,
    markLabel: (name) => `${name} merken`,
    must: "Muss",
    nice: "Wäre schön",
    points: (points) => `+${points} ${points === 1 ? "Punkt" : "Punkte"}`,
    pointsHint: "Zusätzliche Punkte zu deiner aktuellen Route",
    pointsPending: "Punkte werden berechnet",
    pointsUnavailable: "Punkte konnten nicht berechnet werden",
    onRoute: "Auf deiner Route",
    owned: "Schon geskillt",
    noPath: "Kein Weg im Baum",
    anointOnly: "Nur per Salbung",
    recipe: "Rezept",
    searchLabel: "Notable oder Keystone nach Namen suchen",
    searchPlaceholder: "Notable nach Namen suchen …",
    searchClear: "Suche leeren",
    searchTitle: "Suchergebnisse",
    searchCount: (count) =>
      count === 0 ? "Keine Treffer" : count === 1 ? "1 Treffer" : `${count} Treffer`,
    searchEmpty: (query) =>
      `Kein Notable und kein Keystone heißt so ähnlich wie „${query}“. Durchsucht werden nur Namen, keine Wirkungen.`,
    searchNoSkills:
      "Dein Build hat noch keine Skills. Ob ein Notable zu ihnen passt, kann der Planer erst danach beurteilen.",
    verdicts: {
      fits: "Passt gut",
      partial: "Passt teilweise",
      useful: GENERALLY_USEFUL.de,
      wouldFit: "Würde passen, wenn …",
      unknown: "Nicht beurteilbar",
      noFit: "Passt nicht",
    },
    drawback: (quotes) => `Nachteil: ${quotes.join(", ")}`,
    alternativesTitle: (purpose, count) =>
      `Für ${purpose} ${count === 1 ? "passt" : "passen"} besser:`,
    alternativesPending: "Passendere Alternativen werden verglichen …",
    mark: "Merken",
  },
  en: {
    title: "Notables for your build",
    offenseTitle: "Damage & Skills",
    loading: "Loading passive tree …",
    errorTitle: "The passive tree could not be loaded",
    errorText: "Check your connection and reload the page. Your build stays saved.",
    reload: "Reload page",
    summaryMarked: (count) => `${count} marked`,
    summaryPoints: (points, exact) =>
      `${exact ? "" : "approx. "}${points} ${points === 1 ? "point" : "points"} total`,
    summaryUnreachable: (count) => `${count} without a tree path`,
    filterLabel: "Filter notables by skill",
    allSkills: "All skills",
    multiSkillTitle: "Boosts several of your skills",
    multiSkillSubtitle: "Helps at least half of your skills",
    comboTitle: (mechanic) => `Your ${mechanic} combo`,
    comboPrepares: (skills, mechanic) =>
      `${joinList(skills, "en")} ${skills.length === 1 ? "sets" : "set"} up ${mechanic}.`,
    comboProfits: (skills) =>
      `${joinList(skills, "en")} ${skills.length === 1 ? "benefits" : "benefit"} from it.`,
    skillTitle: (skill) => `For ${skill}`,
    survivalTitle: "Survival",
    goalSubtitle: "Defensive goal from your build profile",
    noGoalFitsHint: "There are no other matching notables for this goal.",
    noGoalsHint:
      "Your profile has no defensive goal yet. Pick one so these suggestions fit you better.",
    noGoalsAction: "Pick a defensive goal",
    noSkillsHint:
      "There are no skills in this build yet. Add some to see notables that support them.",
    noSkillsAction: "Go to Macro Board",
    noFitsHint: "There are no fitting notables for this selection.",
    wouldFitTitle: (count) => `Would fit if … (${count})`,
    showMore: (remaining) => `Show more (${remaining} left)`,
    helpsSkills: (count, total) =>
      `Helps ${count} of ${total} ${total === 1 ? "skill" : "skills"}`,
    forGoals: (goals) =>
      `For your ${joinList(goals, "en")} ${goals.length === 1 ? "goal" : "goals"}`,
    generallyUseful: GENERALLY_USEFUL.en,
    generallyUsefulTitle: (count) => `${GENERALLY_USEFUL.en} (${count})`,
    markLabel: (name) => `Mark ${name}`,
    must: "Must have",
    nice: "Nice to have",
    points: (points) => `+${points} ${points === 1 ? "point" : "points"}`,
    pointsHint: "Additional points on top of your current route",
    pointsPending: "Calculating points",
    pointsUnavailable: "Points could not be calculated",
    onRoute: "On your route",
    owned: "Already allocated",
    noPath: "No tree path",
    anointOnly: "Anoint only",
    recipe: "Recipe",
    searchLabel: "Search notables and keystones by name",
    searchPlaceholder: "Search notables by name …",
    searchClear: "Clear search",
    searchTitle: "Search results",
    searchCount: (count) =>
      count === 0 ? "No results" : count === 1 ? "1 result" : `${count} results`,
    searchEmpty: (query) =>
      `No notable or keystone has a name like “${query}”. Only names are searched, not effects.`,
    searchNoSkills:
      "Your build has no skills yet. The planner can only tell whether a notable fits them once you add some.",
    verdicts: {
      fits: "Good fit",
      partial: "Partial fit",
      useful: GENERALLY_USEFUL.en,
      wouldFit: "Would fit if …",
      unknown: "Cannot be judged",
      noFit: "Does not fit",
    },
    drawback: (quotes) => `Drawback: ${quotes.join(", ")}`,
    alternativesTitle: (purpose, count) =>
      `Better ${count === 1 ? "match" : "matches"} for ${purpose}:`,
    alternativesPending: "Comparing better matches …",
    mark: "Mark",
  },
};

export function getPassivePlannerCopy(
  locale: SupportedLocale,
): PassivePlannerCopy {
  return COPY[locale];
}

// ---------------------------------------------------------------------------
// Reason Codes (#204, #211)
// ---------------------------------------------------------------------------

const PILLAR_LABELS: Readonly<
  Record<SurvivalPillar, Readonly<Record<SupportedLocale, string>>>
> = {
  lifePool: { de: "maximales Leben", en: "maximum Life" },
  recovery: { de: "Lebensrückgewinnung", en: "Life recovery" },
  armour: { de: "Rüstung", en: "Armour" },
  evasion: { de: "Ausweichen", en: "Evasion" },
  energyShield: { de: "Energieschild", en: "Energy Shield" },
  block: { de: "Blocken", en: "Block" },
  resistance: { de: "Widerstände", en: "resistances" },
  stability: { de: "Standfestigkeit", en: "resilience to Stun and ailments" },
  mitigation: { de: "Schadensminderung", en: "damage mitigation" },
};

type Localized = Readonly<Record<SupportedLocale, string>>;

const SKILL_TOPIC_LABELS: Readonly<Record<PassiveSkillTopic, Localized>> = {
  allies: { de: "Verbündete", en: "allies" },
  area: { de: "Flächenwirkung", en: "area effects" },
  attack: { de: "Angriffe", en: "Attacks" },
  aura: { de: "Auren", en: "Auras" },
  ballista: { de: "Ballisten", en: "Ballistas" },
  banner: { de: "Banner", en: "Banners" },
  buriedBlade: {
    de: "Skills, die vergrabene Klingen erzeugen",
    en: "skills that create Buried Blades",
  },
  channelling: { de: "kanalisierte Skills", en: "Channelling skills" },
  coldInfusion: {
    de: "Skills, die Kälteinfusionen verbrauchen",
    en: "skills that consume Cold Infusions",
  },
  combo: { de: "Kombo-Skills", en: "Combo skills" },
  command: { de: "Befehls-Skills", en: "Command skills" },
  companion: { de: "Gefährten", en: "Companions" },
  cooldown: { de: "Skills mit Abklingzeit", en: "skills with a cooldown" },
  damageOverTime: { de: "Schaden über Zeit", en: "Damage over Time" },
  damagingSpell: { de: "Zauber mit Schaden", en: "damaging Spells" },
  darkness: { de: "Skills, die Dunkelheit nutzen", en: "skills that use Darkness" },
  detonatable: {
    de: "Skills, die sich zünden lassen",
    en: "skills that can be detonated",
  },
  detonator: { de: "Detonatoren", en: "Detonators" },
  duration: { de: "Skills mit Wirkungsdauer", en: "skills with a duration" },
  empoweredAttack: { de: "ermächtigte Angriffe", en: "Empowered Attacks" },
  energy: { de: "Skills, die Energie erzeugen", en: "skills that generate Energy" },
  fireInfusion: {
    de: "Skills, die Feuerinfusionen verbrauchen",
    en: "skills that consume Fire Infusions",
  },
  fissure: { de: "Skills, die Spalten erzeugen", en: "skills that create Fissures" },
  fragment: { de: "Fragmente", en: "Fragments" },
  glory: { de: "Skills, die Ruhm verbrauchen", en: "skills that require Glory" },
  grenade: { de: "Granaten", en: "Grenades" },
  hazard: { de: "Gefahrenbereiche", en: "Hazards" },
  herald: { de: "Herolde", en: "Heralds" },
  impale: { de: "Skills, die aufspießen", en: "skills that Impale" },
  infusion: {
    de: "Skills, die Elementarinfusionen verbrauchen",
    en: "skills that consume Elemental Infusions",
  },
  invocation: { de: "Beschwörungsfertigkeiten", en: "Invocation Skills" },
  lightningInfusion: {
    de: "Skills, die Blitzinfusionen verbrauchen",
    en: "skills that consume Lightning Infusions",
  },
  limitedElemental: {
    de: "Elementar-Skills mit einem Maximum",
    en: "Elemental Skills with a Limit",
  },
  melee: { de: "Nahkampf", en: "Melee" },
  metaBuff: {
    de: "dauerhafte Meta-Skills wie „Zaubern bei kritischem Treffer“",
    en: "persistent Meta Skills such as Cast on Critical",
  },
  minion: { de: "Kreaturen", en: "Minions" },
  moltenFissure: {
    de: "Skills, die geschmolzene Spalten erzeugen",
    en: "skills that create Molten Fissures",
  },
  offering: { de: "Opfergaben", en: "Offerings" },
  orb: { de: "Sphären-Fertigkeiten", en: "Orb Skills" },
  plant: { de: "Pflanzen-Skills", en: "Plant skills" },
  projectile: { de: "Projektile", en: "Projectiles" },
  ranged: { de: "Fernkampf", en: "ranged attacks" },
  remnant: { de: "Skills, die Überreste erzeugen", en: "skills that create Remnants" },
  repeatableSpell: {
    de: "wiederholbare oder kaskadierbare Zauber",
    en: "Repeatable or Cascadable Spells",
  },
  sandDisk: { de: "Sandscheiben", en: "Sand Disks" },
  shade: { de: "Skills, die Schatten erzeugen", en: "skills that create Shades" },
  slam: { de: "Slams", en: "Slams" },
  spell: { de: "Zauber", en: "Spells" },
  stealth: { de: "Verstohlenheit", en: "Stealth" },
  stormOrPlantSpell: { de: "Sturm- und Pflanzenzauber", en: "Storm and Plant Spells" },
  strike: { de: "Strikes", en: "Strikes" },
  totem: { de: "Totems", en: "Totems" },
  trap: { de: "Fallen", en: "Traps" },
  warcry: { de: "Kriegsschreie", en: "Warcries" },
};

const DAMAGE_LABELS_DE: Readonly<Record<string, string>> = {
  Physical: "physischen Schaden",
  Elemental: "Elementarschaden",
  Cold: "Kälteschaden",
  Fire: "Feuerschaden",
  Lightning: "Blitzschaden",
  Chaos: "Chaosschaden",
};

/** As they appear after "Verbessert" / "Improves" and "Betrifft" / "Affects". */
const UTILITY_LABELS: Readonly<Record<PassiveUtility, Localized>> = {
  mana: { de: "Mana", en: "Mana" },
  movementSpeed: { de: "Bewegungstempo", en: "Movement Speed" },
  attributes: { de: "Attribute", en: "attributes" },
  flasks: { de: "Fläschchen", en: "Flasks" },
  charms: { de: "Phiolen", en: "Charms" },
  spirit: { de: "Willen", en: "Spirit" },
  presence: { de: "deine Präsenz", en: "your Presence" },
  lightRadius: { de: "Lichtradius", en: "Light Radius" },
};

const LOWERED_GOALS_DE: Readonly<Record<string, string>> = {
  Life: "dein Leben",
  Armour: "deine Rüstung",
  Evasion: "dein Ausweichen",
  EnergyShield: "deinen Energieschild",
  Block: "dein Blocken",
};

/** Weapons and forms as they appear after "You would need" / "Du bräuchtest". */
const REQUIREMENT_LABELS: Readonly<
  Record<string, Readonly<Record<SupportedLocale, string>>>
> = {
  Axe: { de: "eine Axt", en: "an Axe" },
  Bow: { de: "einen Bogen", en: "a Bow" },
  Claw: { de: "eine Klaue", en: "a Claw" },
  Crossbow: { de: "eine Armbrust", en: "a Crossbow" },
  Dagger: { de: "einen Dolch", en: "a Dagger" },
  DualWield: { de: "zwei Waffen gleichzeitig", en: "two weapons at once" },
  Flail: { de: "einen Flegel", en: "a Flail" },
  Mace: { de: "einen Streitkolben", en: "a Mace" },
  OneHanded: { de: "eine Einhandwaffe", en: "a One-Handed weapon" },
  Quarterstaff: { de: "einen Kampfstab", en: "a Quarterstaff" },
  Quiver: { de: "einen Köcher", en: "a Quiver" },
  Spear: { de: "einen Speer", en: "a Spear" },
  Staff: { de: "einen Stab", en: "a Staff" },
  Sword: { de: "ein Schwert", en: "a Sword" },
  Talisman: { de: "einen Talisman", en: "a Talisman" },
  TwoHanded: { de: "eine Zweihandwaffe", en: "a Two-Handed weapon" },
  Unarmed: { de: "leere Hände statt einer Waffe", en: "empty hands" },
  Wand: { de: "einen Zauberstab", en: "a Wand" },
  Wolf: { de: "einen Skill in Werwolf-Gestalt", en: "a Wolf form skill" },
  Bear: { de: "einen Skill in Bärengestalt", en: "a Bear form skill" },
  Wyvern: { de: "einen Skill in Lindwurm-Gestalt", en: "a Wyvern form skill" },
  Demon: { de: "die Dämonenform", en: "Demon form" },
  Shapeshift: {
    de: "einen Skill in Tiergestalt",
    en: "a Shapeshift skill",
  },
};

/** "eine Axt, eine Klaue oder ein Schwert" */
export const describeAnyWeapon = (
  weapons: readonly string[],
  locale: SupportedLocale,
): string =>
  joinList(
    weapons.map((weapon) => REQUIREMENT_LABELS[weapon]?.[locale] ?? weapon),
    locale,
    "disjunction",
  );

const MET_LABELS: Readonly<
  Record<string, Readonly<Record<SupportedLocale, string>>>
> = {
  Shapeshift: { de: "Tiergestalt", en: "Shapeshifted" },
  Wolf: { de: "Werwolf-Gestalt", en: "Wolf form" },
  Bear: { de: "Bärengestalt", en: "Bear form" },
  Wyvern: { de: "Lindwurm-Gestalt", en: "Wyvern form" },
  Demon: { de: "Dämonenform", en: "Demon form" },
};

/** Enemies in a state, after "Wirkt nur bei" / "Only works on". */
const ENEMY_STATE_LABELS: Readonly<
  Record<string, Readonly<Record<SupportedLocale, string>>>
> = {
  ArmourBreak: {
    de: "Gegnern mit vollständig gebrochener Rüstung",
    en: "enemies with Fully Broken Armour",
  },
  Bleed: { de: "blutenden Gegnern", en: "Bleeding enemies" },
  Blind: { de: "geblendeten Gegnern", en: "Blinded enemies" },
  Chill: { de: "unterkühlten Gegnern", en: "Chilled enemies" },
  Curse: { de: "verfluchten Gegnern", en: "Cursed enemies" },
  Daze: { de: "benommenen Gegnern", en: "Dazed enemies" },
  Electrocute: { de: "elektrisierten Gegnern", en: "Electrocuted enemies" },
  Exposure: { de: "Gegnern mit Anfälligkeit", en: "enemies with Exposure" },
  Freeze: { de: "eingefrorenen Gegnern", en: "Frozen enemies" },
  Hinder: { de: "gelähmten Gegnern", en: "Hindered enemies" },
  Ignite: { de: "entzündeten Gegnern", en: "Ignited enemies" },
  [IMMOBILISED_STATE]: {
    de: "immobilisierten Gegnern",
    en: "Immobilised enemies",
  },
  Maim: { de: "verstümmelten Gegnern", en: "Maimed enemies" },
  Mark: { de: "markierten Gegnern", en: "Marked enemies" },
  Parried: { de: "parierten Gegnern", en: "Parried enemies" },
  Pin: { de: "festgesetzten Gegnern", en: "Pinned enemies" },
  Poison: { de: "vergifteten Gegnern", en: "Poisoned enemies" },
  Shock: { de: "geschockten Gegnern", en: "Shocked enemies" },
  Stun: { de: "betäubten Gegnern", en: "Stunned enemies" },
};

const getEnemyStateLabel = (value: string, locale: SupportedLocale): string =>
  ENEMY_STATE_LABELS[value]?.[locale] ??
  (locale === "de" ? `Gegnern mit „${value}“` : `enemies with “${value}”`);

function isMechanicTag(value: string): value is MechanicTag {
  return (MECHANIC_TAGS as readonly string[]).includes(value);
}

function describeMissing(
  kind: string,
  value: string | undefined,
  { locale, germanStatTexts }: ReasonContext,
): string {
  const de = locale === "de";
  const need = (what: string) =>
    de ? `Du bräuchtest ${what}.` : `You would need ${what}.`;
  switch (kind as PassiveCondition["kind"]) {
    case "form":
    case "weapon":
      return need(
        REQUIREMENT_LABELS[value ?? ""]?.[locale] ??
          value ??
          (de ? "eine andere Waffe" : "a different weapon"),
      );
    case "shield":
      return need(de ? "einen Schild" : "a Shield");
    case "totem":
      return need(de ? "ein Totem im Build" : "a Totem in your build");
    case "minion":
      return need(de ? "Kreaturen im Build" : "Minions in your build");
    case "companion":
      return need(
        de ? "einen Gefährten im Build" : "a Companion in your build",
      );
    case "ascendancy":
      if (value) {
        return de
          ? `Nur mit der Aszendenz ${value}.`
          : `Only with the ${value} Ascendancy.`;
      }
      return de
        ? "Erst nach dem Freischalten durch andere Knoten."
        : "Only after other passives unlock it.";
    case "timeWindow":
    case "state":
      if (value === EMPOWERED_ATTACKS) {
        return de
          ? "In deinem Build ermächtigt noch nichts deine Angriffe."
          : "Nothing in your build Empowers your attacks yet.";
      }
      if (value === IMMOBILISED_STATE || (value && isMechanicTag(value))) {
        const mechanic = joinList(
          (value === IMMOBILISED_STATE ? IMMOBILISING_MECHANICS : [value]).map(
            (id) => getMechanicLabel(id, locale),
          ),
          locale,
          "disjunction",
        );
        return de
          ? `Dein Build erzeugt noch nicht: ${mechanic}.`
          : `Your build does not create this yet: ${mechanic}.`;
      }
      return value
        ? de
          ? `Hängt ab von: ${quoteStatText(value, locale, germanStatTexts)}.`
          : `Depends on: ${quoteStatText(value, locale, germanStatTexts)}.`
        : de
          ? "Hängt von einer offenen Bedingung ab."
          : "Depends on an open condition.";
  }
}

export interface ReasonContext {
  readonly locale: SupportedLocale;
  /** Localized names of the skills this node helps. */
  readonly skillNames: readonly string[];
  readonly skillNameBySlotId?: ReadonlyMap<string, string>;
  /** Quotes stay English without it. */
  readonly germanStatTexts?: GermanStatTexts;
}

type ReasonText = (
  params: PassiveFitReason["params"],
  context: ReasonContext,
) => string;

function describeSkills({ locale, skillNames }: ReasonContext): string {
  const extra = skillNames.length - 3;
  return joinList(
    extra > 1
      ? [
          ...skillNames.slice(0, 3),
          locale === "de" ? `${extra} weitere Skills` : `${extra} more skills`,
        ]
      : skillNames,
    locale,
  );
}

const describeSituation: ReasonText = ({ condition = "" }, { locale, germanStatTexts }) => {
  const quote = quoteStatText(condition, locale, germanStatTexts);
  return locale === "de" ? `nur zeitweise aktiv (${quote})` : `only active at times (${quote})`;
};

const describeGoal: ReasonText = ({ goal = "" }, { locale }) =>
  locale === "de"
    ? `Passt zu deinem Ziel ${getFocusTagLabel(goal, locale)}.`
    : `Matches your ${getFocusTagLabel(goal, locale)} goal.`;

const describeMissingReason: ReasonText = ({ kind = "", value }, context) =>
  describeMissing(kind, value, context);

const describePillars = (pillar: string, locale: SupportedLocale): string =>
  joinList(
    pillar
      .split(",")
      .map((id) => PILLAR_LABELS[id as SurvivalPillar]?.[locale] ?? id),
    locale,
  );

const describeAtTimes = (
  condition: string,
  { locale, germanStatTexts }: ReasonContext,
): string =>
  `${locale === "de" ? "Wirkt nur bedingt" : "Only works conditionally"}: ${quoteStatText(condition, locale, germanStatTexts)}.`;

const describeUtilities = (utilities: string, locale: SupportedLocale): string =>
  joinList(
    utilities
      .split(",")
      .map((id) => UTILITY_LABELS[id as PassiveUtility]?.[locale] ?? id),
    locale,
  );

/** Mechanics that sound wrong in the singular. */
const MECHANIC_PLURALS: Readonly<Partial<Record<MechanicTag, Localized>>> = {
  Corpse: { de: "Leichen", en: "Corpses" },
  Curse: { de: "Flüche", en: "Curses" },
  EnduranceCharge: { de: "Widerstands-Ladungen", en: "Endurance Charges" },
  FrenzyCharge: { de: "Raserei-Ladungen", en: "Frenzy Charges" },
  Mark: { de: "Male", en: "Marks" },
  PowerCharge: { de: "Energie-Ladungen", en: "Power Charges" },
};

/** Topics arrive as one comma-separated list, e.g. "damage.Fire,damage.Chaos". */
export function describeTopics(
  topics: string,
  locale: SupportedLocale,
  type?: Intl.ListFormatType,
): string {
  const labels = topics.split(",").map((topic) => {
    const [group, id = ""] = topic.split(".");
    if (group === "mechanic" && isMechanicTag(id)) {
      return MECHANIC_PLURALS[id]?.[locale] ?? getMechanicLabel(id, locale);
    }
    if (group === "damage") {
      return locale === "de" ? (DAMAGE_LABELS_DE[id] ?? id) : `${id} Damage`;
    }
    return SKILL_TOPIC_LABELS[id as PassiveSkillTopic]?.[locale] ?? id;
  });
  return joinList(labels, locale, type);
}

const MAX_NAMED_SKILLS = 2;

/** Completes "Better match for ...". */
export function describeAlternativePurpose(
  purpose: SharedPassivePurpose,
  skillNameBySlotId: ReadonlyMap<string, string>,
  locale: SupportedLocale,
): string {
  if (purpose.kind === "pillar") {
    const pillar = describePillars(purpose.pillar, locale);
    return locale === "de" ? `mehr ${pillar}` : `more ${pillar}`;
  }
  if (purpose.kind === "topic") return describeTopics(purpose.topic, locale);
  const names = [
    ...new Set(purpose.slotIds.flatMap((id) => skillNameBySlotId.get(id) ?? [])),
  ];
  if (names.length <= MAX_NAMED_SKILLS) return joinList(names, locale);
  return locale === "de"
    ? `${names.length} deiner Skills`
    : `${names.length} of your skills`;
}

/** Picks the wording for one, two, or more topics. */
const byCount = (list: string, one: string, two: string, more: string) =>
  [one, two][list.split(",").length - 1] ?? more;

const MAX_QUOTED_LINES = 2;

/** The `Record` type makes a new domain code without a text fail the type check. */
export const PASSIVE_REASON_TEXTS: Readonly<
  Record<PassiveReasonCode, ReasonText>
> = {
  "passive.supportsCombo": ({ mechanic = "" }, context) => {
    const label = isMechanicTag(mechanic)
      ? getMechanicLabel(mechanic, context.locale)
      : mechanic;
    const skills = describeSkills(context);
    return context.locale === "de"
      ? `Stärkt deine ${label}-Kombo${skills && ` mit ${skills}`}.`
      : `Strengthens your ${label} combo${skills && ` with ${skills}`}.`;
  },
  "passive.supportsSkills": (_params, context) =>
    context.locale === "de"
      ? `Stärkt ${describeSkills(context)}.`
      : `Boosts ${describeSkills(context)}.`,
  "passive.matchesPrimaryGoal": ({ goal = "" }, { locale }) =>
    locale === "de"
      ? `Passt zu deinem Hauptziel ${getFocusTagLabel(goal, locale)}.`
      : `Matches your primary ${getFocusTagLabel(goal, locale)} goal.`,
  "passive.matchesGoal": describeGoal,
  "passive.situational": describeSituation,
  "passive.alsoAtTimes": (
    { slotIds = "", condition = "" },
    { locale, skillNameBySlotId, germanStatTexts },
  ) => {
    const quote = quoteStatText(condition, locale, germanStatTexts);
    const names = slotIds.split(",").flatMap((id) => skillNameBySlotId?.get(id) ?? []);
    const skills = describeSkills({ locale, skillNames: [...new Set(names)] });
    return locale === "de"
      ? `Stärkt zeitweise auch ${skills} (${quote}).`
      : `At times also boosts ${skills} (${quote}).`;
  },
  "passive.spiritFor": ({ slotIds = "" }, { locale, skillNameBySlotId }) => {
    const names = slotIds.split(",").flatMap((id) => skillNameBySlotId?.get(id) ?? []);
    const skills = describeSkills({ locale, skillNames: [...new Set(names)] });
    return locale === "de"
      ? `Schafft Willen für ${skills || "deine dauerhaften Skills"}.`
      : `Frees up Spirit for ${skills || "your persistent skills"}.`;
  },
  "passive.missingCondition": describeMissingReason,
  "survival.matchesGoal": describeGoal,
  // Several pillars arrive as one comma-separated list, see `buildPassiveCardView`.
  "survival.supportsPillar": ({ pillar = "" }, { locale }) =>
    locale === "de"
      ? `Verbessert ${describePillars(pillar, locale)}.`
      : `Improves ${describePillars(pillar, locale)}.`,
  "survival.conflictsWithGoal": ({ goal = "" }, { locale }) =>
    locale === "de"
      ? `Senkt ${LOWERED_GOALS_DE[goal] ?? getFocusTagLabel(goal, locale)}`
      : `Lowers your ${getFocusTagLabel(goal, locale)}`,
  "survival.situational": describeSituation,
  "survival.missingCondition": describeMissingReason,
  "verdict.atTimes": ({ condition = "" }, context) => describeAtTimes(condition, context),
  "verdict.notYourGoal": (_params, { locale }) =>
    locale === "de"
      ? "Das ist keines deiner Defensivziele."
      : "That is not one of your defensive goals.",
  "verdict.noGoals": (_params, { locale }) =>
    locale === "de"
      ? "Dein Profil hat noch kein Defensivziel."
      : "Your profile has no defensive goal yet.",
  "verdict.wouldSupportPillar": ({ pillar = "" }, { locale }) =>
    locale === "de"
      ? `Könnte helfen bei: ${describePillars(pillar, locale)}.`
      : `Could help with ${describePillars(pillar, locale)}.`,
  // Several mechanics mean that any one of them is enough.
  "verdict.needsMechanic": ({ topics = "" }, { locale }) =>
    locale === "de"
      ? `Setzt ${describeTopics(topics, locale, "disjunction")} voraus. Keiner deiner Skills ist darauf ausgelegt.`
      : `Requires ${describeTopics(topics, locale, "disjunction")}. None of your skills is built for it.`,
  "verdict.dependsOn": ({ condition = "" }, { locale, germanStatTexts }) => {
    const quote = quoteStatText(condition, locale, germanStatTexts);
    const isScaling = /^(?:per|for each)\b/i.test(condition);
    return locale === "de"
      ? `Hängt ab von: ${quote}. ${isScaling ? "Wie stark das bei dir wirkt" : "Ob das bei dir zutrifft"}, weiß der Planer nicht.`
      : `Depends on: ${quote}. The planner cannot tell ${isScaling ? "how much this gives you" : "whether this applies to you"}.`;
  },
  "verdict.unusedDamage": ({ topics = "" }, { locale }) =>
    locale === "de"
      ? `Verstärkt ${describeTopics(topics, locale)}. Deine Skills nutzen ${byCount(topics, "das nicht", "beides nicht", "nichts davon")}.`
      : `Boosts ${describeTopics(topics, locale)}. Your skills ${byCount(topics, "do not use it", "use neither", "use none of them")}.`,
  "verdict.unusedMechanics": ({ topics = "" }, { locale }) =>
    locale === "de"
      ? `Setzt auf ${describeTopics(topics, locale)}. Keiner deiner Skills ist darauf ausgelegt.`
      : `Builds on ${describeTopics(topics, locale)}. None of your skills is built for it.`,
  "verdict.unusedSkills": ({ topics = "" }, { locale }) =>
    locale === "de"
      ? `Stärkt ${describeTopics(topics, locale)}. ${byCount(topics, "Das", "Beides", "All das")} fehlt in deinem Build.`
      : `Boosts ${describeTopics(topics, locale)}. Your build has ${byCount(topics, "none", "neither", "none of them")}.`,
  "verdict.usableTopics": ({ topics = "" }, { locale }) =>
    locale === "de"
      ? `Setzt auf ${describeTopics(topics, locale)}. Das kommt in deinem Build vor, aber ob und wie viel es bringt, kann der Planer noch nicht beurteilen.`
      : `Builds on ${describeTopics(topics, locale)}. That is part of your build, but the planner cannot tell yet whether and how much it helps.`,
  "verdict.improvesUtility": ({ utilities = "", condition }, context) => {
    const { locale } = context;
    const labels = describeUtilities(utilities, locale);
    const limit = condition ? ` ${describeAtTimes(condition, context)}` : "";
    return `${locale === "de" ? "Verbessert" : "Improves"} ${labels}.${limit}`;
  },
  "verdict.unratedUtility": ({ utilities = "" }, { locale }) =>
    locale === "de"
      ? `Betrifft ${describeUtilities(utilities, locale)}. Das bewertet der Planer nicht.`
      : `Affects ${describeUtilities(utilities, locale)}. The planner does not rate this.`,
  "verdict.openLines": ({ lines = "" }, { locale, germanStatTexts }) => {
    const texts = lines.split("\n");
    const rest = texts.length - MAX_QUOTED_LINES;
    const quotes = texts
      .slice(0, MAX_QUOTED_LINES)
      .map((text) => quoteStatText(text, locale, germanStatTexts));
    if (locale === "de") {
      if (rest > 0) quotes.push(`${rest} weitere`);
      return `Offen: ${joinList(quotes, locale)} bewertet der Planer noch nicht.`;
    }
    if (rest > 0) quotes.push(`${rest} more`);
    return `Open: the planner does not rate ${joinList(quotes, locale)} yet.`;
  },
  "verdict.unknown": (_params, { locale }) =>
    locale === "de"
      ? "Diesen Effekt kann der Planer noch nicht deuten."
      : "The planner cannot interpret this effect yet.",
  "verdict.noSkills": (_params, { locale }) =>
    locale === "de"
      ? "Dein Build hat noch keine Skills. Füge sie im Makro-Board hinzu."
      : "Your build has no skills yet. Add them on the Macro Board.",
};

export function describeReason(
  { code, params }: PassiveFitReason,
  context: ReasonContext,
): string {
  return PASSIVE_REASON_TEXTS[code](params, context);
}

/**
 * "Only works on Immobilised enemies. Provided by Lunar Assault (Freeze)." Quotes the stat lines
 * if the passive has others that do not depend on the state.
 */
export function describeEnemyState(
  { value, statIndexes, sources }: PassiveEnemyState,
  stats: readonly string[],
  skillNameBySlotId: ReadonlyMap<string, string>,
  locale: SupportedLocale,
  germanStatTexts?: GermanStatTexts,
): string {
  const de = locale === "de";
  const enemies = getEnemyStateLabel(value, locale);
  const isWholePassive = statIndexes.length === stats.length;
  const quotes = statIndexes.map((index) =>
    quoteStatText(stats[index]!, locale, germanStatTexts),
  );
  const plural = quotes.length > 1;
  const effect = isWholePassive
    ? de
      ? `Wirkt nur bei ${enemies}.`
      : `Only works on ${enemies}.`
    : de
      ? `${joinList(quotes, locale)} ${plural ? "wirken" : "wirkt"} nur bei ${enemies}.`
      : `${joinList(quotes, locale)} only ${plural ? "work" : "works"} on ${enemies}.`;

  const namesOf = (slotIds: readonly string[]) => [
    ...new Set(slotIds.flatMap((id) => skillNameBySlotId.get(id) ?? [])),
  ];
  const named = sources
    .map(({ mechanic, slotIds }) => ({ mechanic, names: namesOf(slotIds) }))
    .filter(({ names }) => names.length > 0);
  if (named.length === 0) return effect;
  const parts = named.map(({ mechanic, names }) => {
    const skills = describeSkills({ locale, skillNames: names });
    // "Frozen enemies ... (Freeze)" would say the same twice.
    return mechanic === value
      ? skills
      : `${skills} (${getMechanicLabel(mechanic, locale)})`;
  });
  const last = parts.pop()!;
  const list =
    parts.length > 0
      ? `${parts.join(", ")} ${de ? "sowie" : "as well as"} ${last}`
      : last;
  if (!de) return `${effect} Provided by ${list}.`;
  const verb = named.length > 1 || named[0]!.names.length > 1 ? "sorgen" : "sorgt";
  return `${effect} Dafür ${verb} ${list}.`;
}

/** Basis for every gain, shown once below the list. */
export const DAMAGE_GAIN_COPY: Readonly<
  Record<SupportedLocale, { readonly title: string; readonly note: string }>
> = {
  de: {
    title: "Was der erhöhte Schaden bringt",
    note: "Weitere Boni, z. B. durch Ausrüstung oder für einzelne Schadensarten, verringern den Gewinn.",
  },
  en: {
    title: "What the increased Damage adds",
    note: "Other bonuses, e.g. from gear or for single damage types, make the gain smaller.",
  },
};

/** " against Immobilised enemies", ", as long as “while moving” or “while Surrounded” applies" */
function describeGainCases(
  cases: PassiveDamageGain["cases"],
  locale: SupportedLocale,
  germanStatTexts: GermanStatTexts | undefined,
): string {
  const de = locale === "de";
  const either = (parts: readonly string[]) => joinList(parts, locale, "disjunction");
  const onEnemies = (what: string) => `${de ? "bei" : "against"} ${what}`;
  const asLongAs = (what: string) =>
    de ? `solange ${what} gilt` : `as long as ${what} applies`;
  const parts = cases.map(({ enemyStates, clauses }) => ({
    enemies: joinList(
      enemyStates.map((state) => getEnemyStateLabel(state, locale)),
      locale,
    ),
    quotes: joinList(
      clauses.map((clause) => quoteStatText(clause, locale, germanStatTexts)),
      locale,
    ),
  }));
  if (parts.every(({ enemies }) => enemies === "")) {
    const quotes = parts.map((part) => part.quotes).filter(Boolean);
    return quotes.length > 0 ? `, ${asLongAs(either(quotes))}` : "";
  }
  if (parts.every(({ quotes }) => quotes === "")) {
    return ` ${onEnemies(either(parts.map((part) => part.enemies)))}`;
  }
  const phrases = parts.map(({ enemies, quotes }) =>
    [enemies && onEnemies(enemies), quotes && asLongAs(quotes)]
      .filter(Boolean)
      .join(", "),
  );
  return ` ${either(phrases.filter(Boolean))}`;
}

/**
 * "Shred: at most about 17% more damage against Immobilised enemies. Your route already gives 200%
 * increased Damage for this."
 */
export function describeDamageGain(
  { slotIds, percent, fromRoute, cases }: PassiveDamageGain,
  skillNameBySlotId: ReadonlyMap<string, string>,
  /** The passive is part of the route, so only the other nodes were counted. */
  isOnRoute: boolean,
  locale: SupportedLocale,
  germanStatTexts?: GermanStatTexts,
): string {
  const de = locale === "de";
  const format = (value: number) => (de ? `${value} %` : `${value}%`);
  const skills = describeSkills({
    locale,
    skillNames: [
      ...new Set(slotIds.flatMap((id) => skillNameBySlotId.get(id) ?? [])),
    ],
  });
  // Rounding must not turn a small gain into none.
  const gain = format(Math.max(1, Math.round(percent)));
  const isEach = cases.length > 1;
  const effect = de
    ? `${isEach ? "jeweils " : ""}höchstens rund ${gain} mehr Schaden`
    : `at most about ${gain} more damage${isEach ? " each" : ""}`;
  const condition = describeGainCases(cases, locale, germanStatTexts);

  const amount = format(Math.abs(fromRoute));
  let basis: string;
  if (de) {
    const [source, gives] = isOnRoute
      ? ["Die übrigen Knoten deiner Route", "geben"]
      : ["Deine Route", "gibt"];
    basis =
      fromRoute > 0
        ? `${source} ${gives} dafür schon ${amount} erhöhten Schaden.`
        : fromRoute < 0
          ? `${source} ${gives} dafür ${amount} verringerten Schaden.`
          : `${source} ${gives} dafür noch keinen erhöhten Schaden.`;
  } else {
    const [source, give] = isOnRoute
      ? ["The other nodes of your route", "give"]
      : ["Your route", "gives"];
    basis =
      fromRoute > 0
        ? `${source} already ${give} ${amount} increased Damage for this.`
        : fromRoute < 0
          ? `${source} ${give} ${amount} reduced Damage for this.`
          : `${source} ${give} no increased Damage for this yet.`;
  }
  return `${skills}: ${effect}${condition}. ${basis}`;
}

export function describeMetCondition(
  condition: PassiveCondition,
  locale: SupportedLocale,
): string | undefined {
  const { value } = condition;
  if (value === undefined) return undefined;
  if (isMechanicTag(value)) return getMechanicLabel(value, locale);
  if (MET_LABELS[value]) return MET_LABELS[value][locale];
  // "einen Bogen" -> "Bogen"
  return REQUIREMENT_LABELS[value]?.[locale].replace(
    /^(?:eine[nr]?|ein|an?)\s/i,
    "",
  );
}
