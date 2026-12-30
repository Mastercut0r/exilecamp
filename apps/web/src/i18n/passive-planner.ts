import {
  MECHANIC_TAGS,
  getFocusTagLabel,
  type MechanicTag,
  type PassiveCondition,
  type PassiveFitReason,
  type PassiveReasonCode,
  type SupportedLocale,
  type SurvivalPillar,
} from "@poe2-planner/domain";
import { getMechanicLabel } from "./mechanics";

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
  readonly survivalForGoals: (goals: readonly string[]) => string;
  readonly survivalGeneral: string;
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
  readonly onRoute: string;
  readonly owned: string;
  readonly noPath: string;
  readonly anointOnly: string;
  readonly recipe: string;
}

function joinList(items: readonly string[], locale: SupportedLocale): string {
  return new Intl.ListFormat(locale, { type: "conjunction" }).format(items);
}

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
    survivalForGoals: (goals) =>
      `Passend zu ${joinList(goals, "de")} aus deinem Build-Profil`,
    survivalGeneral: "Allgemein nützlich, unabhängig von deinem Profil",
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
    generallyUseful: "Allgemein nützlich",
    generallyUsefulTitle: (count) => `Allgemein nützlich (${count})`,
    markLabel: (name) => `${name} merken`,
    must: "Muss",
    nice: "Wäre schön",
    points: (points) => `+${points} ${points === 1 ? "Punkt" : "Punkte"}`,
    pointsHint: "Zusätzliche Punkte zu deiner aktuellen Route",
    pointsPending: "Punkte werden berechnet",
    onRoute: "Auf deiner Route",
    owned: "Schon geskillt",
    noPath: "Kein Weg im Baum",
    anointOnly: "Nur per Salbung",
    recipe: "Rezept",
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
    survivalForGoals: (goals) =>
      `Matches ${joinList(goals, "en")} from your build profile`,
    survivalGeneral: "Generally useful, independent of your profile",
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
    generallyUseful: "Generally useful",
    generallyUsefulTitle: (count) => `Generally useful (${count})`,
    markLabel: (name) => `Mark ${name}`,
    must: "Must have",
    nice: "Nice to have",
    points: (points) => `+${points} ${points === 1 ? "point" : "points"}`,
    pointsHint: "Additional points on top of your current route",
    pointsPending: "Calculating points",
    onRoute: "On your route",
    owned: "Already allocated",
    noPath: "No tree path",
    anointOnly: "Anoint only",
    recipe: "Recipe",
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
  Wolf: { de: "einen Skill in Wolfsform", en: "a Wolf form skill" },
  Bear: { de: "einen Skill in Bärenform", en: "a Bear form skill" },
  Wyvern: { de: "einen Skill in Wyvernform", en: "a Wyvern form skill" },
  Demon: { de: "die Dämonenform", en: "Demon form" },
  Shapeshift: {
    de: "einen Skill in Tiergestalt",
    en: "a Shapeshift skill",
  },
};

const MET_LABELS: Readonly<
  Record<string, Readonly<Record<SupportedLocale, string>>>
> = {
  Shapeshift: { de: "Tiergestalt", en: "Shapeshifted" },
  Wolf: { de: "Wolfsform", en: "Wolf form" },
  Bear: { de: "Bärenform", en: "Bear form" },
  Wyvern: { de: "Wyvernform", en: "Wyvern form" },
  Demon: { de: "Dämonenform", en: "Demon form" },
};

function isMechanicTag(value: string): value is MechanicTag {
  return (MECHANIC_TAGS as readonly string[]).includes(value);
}

function describeMissing(
  kind: string,
  value: string | undefined,
  locale: SupportedLocale,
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
        de ? "einen Begleiter im Build" : "a Companion in your build",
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
      if (value && isMechanicTag(value)) {
        const mechanic = getMechanicLabel(value, locale);
        return de
          ? `Dein Build erzeugt noch nicht: ${mechanic}.`
          : `Your build does not create this yet: ${mechanic}.`;
      }
      return value
        ? de
          ? `Hängt ab von: „${value}“.`
          : `Depends on: “${value}”.`
        : de
          ? "Hängt von einer offenen Bedingung ab."
          : "Depends on an open condition.";
  }
}

export interface ReasonContext {
  readonly locale: SupportedLocale;
  /** Localized names of the skills this node helps. */
  readonly skillNames: readonly string[];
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

const describeSituation: ReasonText = ({ condition }, { locale }) =>
  condition === undefined || condition === "timeWindow"
    ? locale === "de"
      ? "nur zeitweise aktiv"
      : "only active at times"
    : locale === "de"
      ? `nur zeitweise aktiv („${condition}“)`
      : `only active at times (“${condition}”)`;

const describeGoal: ReasonText = ({ goal = "" }, { locale }) =>
  locale === "de"
    ? `Passt zu deinem Ziel ${getFocusTagLabel(goal, locale)}.`
    : `Matches your ${getFocusTagLabel(goal, locale)} goal.`;

const describeMissingReason: ReasonText = ({ kind = "", value }, { locale }) =>
  describeMissing(kind, value, locale);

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
  "passive.missingCondition": describeMissingReason,
  "survival.matchesGoal": describeGoal,
  "survival.supportsPillar": ({ pillar = "" }, { locale }) => {
    // Several pillars arrive as one comma-separated list, see `buildPassiveCardView`.
    const labels = pillar
      .split(",")
      .map((id) => PILLAR_LABELS[id as SurvivalPillar]?.[locale] ?? id);
    return locale === "de"
      ? `Verbessert ${joinList(labels, locale)}.`
      : `Improves ${joinList(labels, locale)}.`;
  },
  "survival.conflictsWithGoal": ({ goal = "" }, { locale }) =>
    locale === "de"
      ? `Senkt ${LOWERED_GOALS_DE[goal] ?? getFocusTagLabel(goal, locale)}`
      : `Lowers your ${getFocusTagLabel(goal, locale)}`,
  "survival.situational": describeSituation,
  "survival.missingCondition": describeMissingReason,
};

export function describeReason(
  { code, params }: PassiveFitReason,
  context: ReasonContext,
): string {
  return PASSIVE_REASON_TEXTS[code](params, context);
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
