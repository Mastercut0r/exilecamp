import {
  type PassiveRouteUnreachableReason,
  type SupportedLocale,
  type SurvivalCoverage,
} from "@poe2-planner/domain";

type GoalLevel = SurvivalCoverage["goals"][number]["level"];

export interface PassiveRouteCopy {
  readonly title: string;
  readonly empty: string;
  readonly calculating: string;
  readonly errorTitle: string;
  readonly errorText: string;
  readonly retry: string;
  readonly recalculating: string;
  readonly markedTitle: string;
  readonly limitLabel: string;
  readonly limitFieldLabel: string;
  readonly noLimit: string;
  readonly points: (points: number) => string;
  readonly reachedAll: (total: number, points: number) => string;
  readonly reachedSome: (reached: number, total: number) => string;
  /** Surrounds the notable: "Next: <notable>, 12 points to go." */
  readonly nextBefore: string;
  readonly nextAfter: (missing: number) => string;
  readonly approximate: string;
  readonly planLabel: string;
  readonly start: string;
  readonly yourTree: readonly [string, string];
  readonly legend: string;
  readonly legendOnTheWay: string;
  readonly legendLimit: string;
  readonly reached: string;
  readonly notReached: string;
  readonly onTheWay: string;
  readonly listTitle: (count: number) => string;
  readonly cumulative: (points: number) => string;
  readonly unreachableTitle: string;
  readonly ownedTitle: string;
  readonly unreachableReasons: Readonly<
    Record<PassiveRouteUnreachableReason, string>
  >;
  readonly unknownNode: (nodeId: number) => string;
  /** With an imported tree the texts tell allocated and marked notables apart. */
  readonly offense: (count: number, hasImportedTree: boolean) => string;
  readonly survival: (count: number, hasImportedTree: boolean) => string;
  readonly balanceTitle: string;
  readonly levels: Readonly<Record<GoalLevel, string>>;
  /** "2 allocated, 1 marked", at least one of them is not 0. */
  readonly coverageSources: (allocated: number, marked: number) => string;
  readonly noGoals: string;
  readonly gapGoal: (goal: string, hasImportedTree: boolean) => string;
  readonly gapShare: (survival: number, total: number) => string;
  readonly gapSuggestion: string;
  readonly gapPending: string;
  readonly gapNoSuggestion: string;
  readonly hintsTitle: string;
  readonly hintsPending: string;
  readonly hintFree: string;
  readonly hintFreeText: string;
  readonly hintCheap: (points: number, goal?: string) => string;
  readonly hintCheapText: string;
  readonly hintGoalText: (goal: string) => string;
  readonly hintSaving: (points: number) => string;
  readonly hintSavingText: string;
  readonly mark: string;
  readonly remove: string;
  readonly removeLabel: (name: string) => string;
  readonly reset: string;
  readonly resetPrompt: (count: number, hasLimit: boolean) => string;
  readonly resetConfirm: string;
  readonly cancel: string;
  readonly mapTitle: string;
  readonly mapLabel: string;
  readonly mapPrompt: string;
  readonly mapHighlighted: string;
  readonly mapClear: string;
  readonly mapGroup: (count: number) => string;
}

const pointsDe = (n: number) => `${n} ${n === 1 ? "Punkt" : "Punkte"}`;
const pointsEn = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;

const notablesDe = (n: number) => `${n} ${n === 1 ? "Notable" : "Notables"}`;
const notablesEn = (n: number) => `${n} ${n === 1 ? "notable" : "notables"}`;
const joinSources = (allocated: number, marked: number, words: readonly [string, string]) =>
  [allocated > 0 && `${allocated} ${words[0]}`, marked > 0 && `${marked} ${words[1]}`]
    .filter(Boolean)
    .join(", ");

const COPY: Readonly<Record<SupportedLocale, PassiveRouteCopy>> = {
  de: {
    title: "Deine Route",
    empty:
      "Noch nichts gemerkt. Wähle unten bei einem Notable „Muss“ oder „Wäre schön“, dann entsteht hier dein Weg.",
    calculating: "Route wird berechnet …",
    errorTitle: "Route konnte nicht berechnet werden",
    errorText:
      "Deine gemerkten Notables bleiben erhalten. Versuch es erneut oder ändere deine Auswahl.",
    retry: "Erneut versuchen",
    recalculating: "Route wird neu berechnet …",
    markedTitle: "Gemerkte Notables",
    limitLabel: "Verfügbare Punkte",
    limitFieldLabel: "Verfügbare Punkte als Zahl",
    noLimit: "Ohne Limit",
    points: pointsDe,
    reachedAll: (total, points) =>
      total === 1
        ? `Dein Ziel braucht ${pointsDe(points)}.`
        : `Damit erreichst du alle ${total} Ziele. Dafür brauchst du ${pointsDe(points)}.`,
    reachedSome: (reached, total) =>
      `Damit erreichst du ${reached} von ${total}.`,
    nextBefore: "Als Nächstes:",
    nextAfter: (missing) => `, noch ${pointsDe(missing)}.`,
    approximate: "Weg näherungsweise berechnet",
    planLabel: "Streckenplan",
    start: "Start",
    yourTree: ["Dein", "Baum"],
    legend:
      "Jeder kleine Punkt kostet einen Skillpunkt. Die Zahl zeigt, in welcher Reihenfolge du skillst. Rahmen: durchgezogen = Muss, gestrichelt = Wäre schön.",
    legendOnTheWay: "Kleine Icons ohne Zahl passen auch und liegen am Weg.",
    legendLimit: "Hohle Punkte liegen über deinem Limit.",
    reached: "erreicht",
    notReached: "noch nicht erreicht",
    onTheWay: "Am Weg, nicht gemerkt",
    listTitle: (count) => `Route als Liste (${count})`,
    cumulative: (points) => `gesamt ${points}`,
    unreachableTitle: "Ohne Weg im Baum",
    ownedTitle: "Schon geskillt",
    unreachableReasons: {
      anointOnly: "Nur per Salbung erreichbar.",
      locked:
        "Gesperrt. Dafür fehlt die passende Aszendenz oder ein anderer Knoten.",
      noPath: "Von deinem Start führt kein Weg dorthin.",
      unknownNode: "Diesen Knoten gibt es im aktuellen Baum nicht.",
    },
    unknownNode: (nodeId) => `Unbekannter Knoten ${nodeId}`,
    offense: (count, hasImportedTree) =>
      `Angriff: ${hasImportedTree ? `${count} gemerkt` : notablesDe(count)}`,
    survival: (count, hasImportedTree) =>
      `Überleben: ${hasImportedTree ? `${count} gemerkt` : notablesDe(count)}`,
    balanceTitle: "Balance",
    levels: { open: "offen", thin: "noch dünn", covered: "gut abgedeckt" },
    coverageSources: (allocated, marked) =>
      joinSources(allocated, marked, ["geskillt", "gemerkt"]),
    noGoals:
      "Wähle im Profil ein Defensivziel. Dann siehst du hier, wie gut deine Notables es abdecken.",
    gapGoal: (goal, hasImportedTree) =>
      `Für dein Ziel ${goal} ist noch nichts ${hasImportedTree ? "geskillt oder " : ""}gemerkt.`,
    gapShare: (survival, total) =>
      `Bisher ${survival === 1 ? "hilft" : "helfen"} ${survival} von ${total} gemerkten Notables beim Überleben.`,
    gapSuggestion: "Dazu passt:",
    gapPending: "Passendes Notable wird gesucht …",
    gapNoSuggestion: "Im Moment gibt es keinen passenden Vorschlag.",
    hintsTitle: "Hinweise",
    hintsPending: "Passende Hinweise werden gesucht …",
    hintFree: "Kostet nichts extra:",
    hintFreeText: "Liegt schon auf deinem Weg.",
    hintCheap: (points, goal) =>
      goal
        ? `Mehr ${goal} für ${pointsDe(points)}:`
        : `Nur ${pointsDe(points)} mehr:`,
    hintCheapText: "Passt zu deinem Build und liegt nah an deinem Weg.",
    hintGoalText: (goal) =>
      `${goal} ist ein Ziel in deinem Profil und bisher wenig abgedeckt.`,
    hintSaving: (points) => `${pointsDe(points)} sparen ohne:`,
    hintSavingText: "Du hast es nur als „Wäre schön“ gemerkt.",
    mark: "Merken",
    remove: "Entfernen",
    removeLabel: (name) => `${name} entfernen`,
    reset: "Route zurücksetzen",
    resetPrompt: (count, hasLimit) =>
      `${count === 1 ? "Das gemerkte Notable" : `Alle ${count} gemerkten Notables`}${hasLimit ? " und dein Punktelimit" : ""} entfernen?`,
    resetConfirm: "Ja, zurücksetzen",
    cancel: "Abbrechen",
    mapTitle: "Lage im echten Baum",
    mapLabel: "Karte deiner Route",
    mapPrompt: "Klicke auf ein Notable, um es hier zu sehen.",
    mapHighlighted: "Markiert:",
    mapClear: "Markierung aufheben",
    mapGroup: (count) => `${count} Notables an dieser Stelle`,
  },
  en: {
    title: "Your route",
    empty:
      "Nothing marked yet. Pick “Must have” or “Nice to have” on a notable below and your path appears here.",
    calculating: "Calculating route …",
    errorTitle: "The route could not be calculated",
    errorText:
      "Your marked notables are kept. Try again or change your selection.",
    retry: "Try again",
    recalculating: "Calculating the route again …",
    markedTitle: "Marked notables",
    limitLabel: "Available points",
    limitFieldLabel: "Available points as a number",
    noLimit: "No limit",
    points: pointsEn,
    reachedAll: (total, points) =>
      total === 1
        ? `Your target needs ${pointsEn(points)}.`
        : `This reaches all ${total} targets. You need ${pointsEn(points)}.`,
    reachedSome: (reached, total) => `This reaches ${reached} of ${total}.`,
    nextBefore: "Next:",
    nextAfter: (missing) => `, ${pointsEn(missing)} to go.`,
    approximate: "Path is an approximation",
    planLabel: "Route plan",
    start: "Start",
    yourTree: ["Your", "tree"],
    legend:
      "Every small dot costs one skill point. The numbers show the order in which you take the notables. Frame: solid = must have, dashed = nice to have.",
    legendOnTheWay: "Small icons without a number also fit and are on the way.",
    legendLimit: "Hollow dots are beyond your limit.",
    reached: "reached",
    notReached: "not reached yet",
    onTheWay: "On the way, not marked",
    listTitle: (count) => `Route as a list (${count})`,
    cumulative: (points) => `${points} in total`,
    unreachableTitle: "Without a tree path",
    ownedTitle: "Already allocated",
    unreachableReasons: {
      anointOnly: "Only available by anointing.",
      locked:
        "Locked. It needs a specific Ascendancy or another passive first.",
      noPath: "There is no path to it from your start.",
      unknownNode: "This passive does not exist in the current tree.",
    },
    unknownNode: (nodeId) => `Unknown passive ${nodeId}`,
    offense: (count, hasImportedTree) =>
      `Offense: ${hasImportedTree ? `${count} marked` : notablesEn(count)}`,
    survival: (count, hasImportedTree) =>
      `Survival: ${hasImportedTree ? `${count} marked` : notablesEn(count)}`,
    balanceTitle: "Balance",
    levels: { open: "open", thin: "still thin", covered: "well covered" },
    coverageSources: (allocated, marked) =>
      joinSources(allocated, marked, ["allocated", "marked"]),
    noGoals:
      "Pick a defensive goal in your profile to see here how well your notables cover it.",
    gapGoal: (goal, hasImportedTree) =>
      `Nothing is ${hasImportedTree ? "allocated or " : ""}marked for your ${goal} goal yet.`,
    gapShare: (survival, total) =>
      `So far, ${survival} of ${total} marked notables ${survival === 1 ? "helps" : "help"} you survive.`,
    gapSuggestion: "A good match:",
    gapPending: "Looking for a good match …",
    gapNoSuggestion: "There is no good match right now.",
    hintsTitle: "Hints",
    hintsPending: "Looking for hints …",
    hintFree: "No extra cost:",
    hintFreeText: "Already on your path.",
    hintCheap: (points, goal) =>
      goal
        ? `More ${goal} for ${pointsEn(points)}:`
        : `Only ${pointsEn(points)} more:`,
    hintCheapText: "Fits your build and is close to your path.",
    hintGoalText: (goal) =>
      `${goal} is a goal in your profile with little coverage so far.`,
    hintSaving: (points) => `Save ${pointsEn(points)} without:`,
    hintSavingText: "You only marked it as “Nice to have”.",
    mark: "Mark",
    remove: "Remove",
    removeLabel: (name) => `Remove ${name}`,
    reset: "Reset route",
    resetPrompt: (count, hasLimit) =>
      `Remove ${count === 1 ? "the marked notable" : `all ${count} marked notables`}${hasLimit ? " and your point limit" : ""}?`,
    resetConfirm: "Yes, reset",
    cancel: "Cancel",
    mapTitle: "Position in the real tree",
    mapLabel: "Map of your route",
    mapPrompt: "Click a notable to find it here.",
    mapHighlighted: "Highlighted:",
    mapClear: "Clear highlight",
    mapGroup: (count) => `${count} notables at this spot`,
  },
};

export function getPassiveRouteCopy(locale: SupportedLocale): PassiveRouteCopy {
  return COPY[locale];
}
