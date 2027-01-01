import {
  getDisplayName,
  getFocusTagLabel,
  type AscendancyGrantedSkill,
  type AscendancyNodeStatus,
  type AscendancyPickStatus,
  type BuildSkillSlot,
  type GrantedSkillFormHint,
  type SkillDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { GENERALLY_USEFUL, describeAnyWeapon, describeTopics, joinList } from "./passive-planner";

const MAX_POINTS = 8;

export interface AscendancyCopy {
  readonly title: string;
  readonly compareIntro: string;
  readonly basis: (skillCount: number, goals: readonly string[]) => string;
  readonly noSkillsTitle: string;
  readonly noSkillsText: (goals: readonly string[]) => string;
  readonly noSkillsAction: string;
  readonly unknownClass: string;
  readonly chosen: string;
  readonly choose: (name: string) => string;
  readonly compare: string;
  readonly backToPlan: string;
  readonly statuses: Readonly<Record<AscendancyNodeStatus, string>>;
  readonly nothingSupports: string;
  readonly otherNodes: (hasOpen: boolean) => string;
  readonly originalText: string;
  readonly optionOf: (name: string) => string;
  readonly points: (points: number) => string;
  readonly fitsWhen: string;
  readonly needs: string;
  readonly drawback: string;
  readonly pathDrawback: string;
  readonly pathNodes: string;
  readonly grants: string;
  readonly adoptSkill: string;
  readonly adoptSkillLabel: (name: string) => string;
  readonly ungrantedTitle: string;
  readonly ungrantedText: (names: readonly string[]) => string;
  readonly ungrantedAction: string;
  readonly planned: (points: number) => string;
  readonly stage: (index: number) => string;
  readonly afterPoints: (points: number) => string;
  readonly stageEmpty: string;
  readonly optionOpen: string;
  readonly picksTitle: string;
  readonly picksHint: string;
  readonly picksEmpty: string;
  readonly nodesTitle: string;
  readonly unknownNode: (id: number) => string;
  readonly pick: (points: number) => string;
  readonly pickLabel: (name: string, points: number) => string;
  readonly switchOption: string;
  readonly switchOptionLabel: (name: string) => string;
  readonly remove: string;
  readonly removeLabel: (name: string) => string;
  readonly earlierLabel: (name: string) => string;
  readonly laterLabel: (name: string) => string;
  readonly onPath: string;
  readonly tooExpensive: (cost: number) => string;
  readonly blockedBy: string;
  readonly pickStatuses: Readonly<
    Record<Exclude<AscendancyPickStatus, "planned" | "overLimit">, string>
  >;
  readonly changeTitle: (target: string) => string;
  readonly changeClassTitle: (className: string) => string;
  readonly changeToNoneTitle: string;
  readonly lostNodes: string;
  readonly lostNodesKept: string;
  readonly changedNodes: string;
  readonly ungrantedAfterChange: (names: readonly string[]) => string;
  readonly changeUnknown: (count: number) => string;
  readonly confirmChange: string;
  readonly keep: string;
}

const deGoals = (goals: readonly string[]) =>
  goals.length === 1 ? "deinem Ziel" : "deinen Zielen";
const dePoints = (points: number) => `${points} ${points === 1 ? "Punkt" : "Punkte"}`;
const enPoints = (points: number) => `${points} ${points === 1 ? "point" : "points"}`;

const COPY: Readonly<Record<SupportedLocale, AscendancyCopy>> = {
  de: {
    title: "Aszendenz",
    compareIntro:
      "Hier siehst du, was die Knoten jeder Aszendenz deiner Klasse für deinen Build tun. Die Reihenfolge ist fest und keine Wertung.",
    basis: (count, goals) =>
      [
        `${count} ${count === 1 ? "Skill" : "Skills"}`,
        ...(goals.length > 0 ? [`Ziele: ${goals.join(", ")}`] : []),
      ].join(" · "),
    noSkillsTitle: "Noch keine Skills im Build",
    noSkillsText: (goals) =>
      goals.length > 0
        ? `Die Hinweise an den Knoten richten sich bisher nur nach ${deGoals(goals)} ${joinList(goals, "de")}.`
        : "Die Hinweise an den Knoten richten sich bisher nur nach den Zielen in deinem Profil. Dort steht noch keines.",
    noSkillsAction: "Skills wählen",
    unknownClass: "Zu dieser Klasse kennt der Planer keine Aszendenzen.",
    chosen: "Gewählt",
    choose: (name) => `${name} wählen`,
    compare: "Aszendenzen vergleichen",
    backToPlan: "Zurück zum Punkteplan",
    statuses: {
      fits: "Passt",
      useful: GENERALLY_USEFUL.de,
      partial: "Passt teilweise",
      wouldFit: "Würde passen, wenn …",
      open: "Wirkung offen",
      noFit: "Hilft hier nicht",
    },
    nothingSupports:
      "Bisher erkennt der Planer hier keinen Knoten, der deinen Build stützt.",
    otherNodes: (hasOpen) =>
      hasOpen ? "Offen oder ohne Nutzen für deinen Build" : "Ohne Nutzen für deinen Build",
    originalText: "Originaltext",
    optionOf: (name) => `Option von ${name}`,
    points: dePoints,
    fitsWhen: "Passt, wenn",
    needs: "Voraussetzung",
    drawback: "Nachteil",
    pathDrawback: "Nachteil auf dem Weg",
    pathNodes: "Der Weg führt über",
    grants: "Gibt dir den Skill",
    adoptSkill: "Skill ins Makro-Board",
    adoptSkillLabel: (name) => `${name} ins Makro-Board übernehmen`,
    ungrantedTitle: "Noch im Makro-Board",
    ungrantedText: (names) =>
      names.length === 1
        ? `Du hast ${names[0]} aus der Aszendenz übernommen. Kein geplanter Knoten gewährt den Skill mehr.`
        : `Du hast ${joinList(names, "de")} aus der Aszendenz übernommen. Kein geplanter Knoten gewährt diese Skills mehr.`,
    ungrantedAction: "Zum Makro-Board",
    planned: (points) => `${points} von ${MAX_POINTS} Punkten geplant`,
    stage: (index) => `${index}. Prüfung`,
    afterPoints: (points) => `Nach ${points} Punkten`,
    stageEmpty: "Noch frei",
    optionOpen: "Option noch offen",
    picksTitle: "Deine Reihenfolge",
    picksHint:
      "In dieser Reihenfolge nimmst du die Knoten. Die Wege dorthin sind schon eingerechnet.",
    picksEmpty: "Noch nichts gemerkt. Merke dir unten die Knoten, die du nehmen willst.",
    nodesTitle: "Knoten dieser Aszendenz",
    unknownNode: (id) => `Unbekannter Knoten (${id})`,
    pick: (points) => `Merken · ${dePoints(points)}`,
    pickLabel: (name, points) => `${name} merken, ${dePoints(points)}`,
    switchOption: "Zu dieser Option wechseln",
    switchOptionLabel: (name) => `Zur Option ${name} wechseln`,
    remove: "Entfernen",
    removeLabel: (name) => `${name} entfernen`,
    earlierLabel: (name) => `${name} früher nehmen`,
    laterLabel: (name) => `${name} später nehmen`,
    onPath: "Liegt schon auf deinem Weg",
    tooExpensive: (cost) => `Braucht ${dePoints(cost)}. So viele hast du nicht mehr frei.`,
    blockedBy: "Das geht nicht zusammen mit",
    pickStatuses: {
      unknownNode: "Diesen Knoten gibt es in den Spieldaten nicht mehr.",
      otherAscendancy: "Gehört zu einer anderen Aszendenz.",
      notSelectable: "Dieser Knoten lässt sich nicht nehmen.",
      choiceConflict: "Passt nicht zur gewählten Option.",
      weaponSetLimit: "Alle Waffensets haben schon eine Meisterschaft.",
      unreachable: "Zu diesem Knoten führt kein Weg.",
    },
    changeTitle: (target) => `Zu ${target} wechseln?`,
    changeClassTitle: (className) => `Zur Klasse ${className} wechseln?`,
    changeToNoneTitle: "Aszendenz wieder offenlassen?",
    lostNodes: "Aus deinem Punkteplan entfallen:",
    lostNodesKept: "Sie bleiben gespeichert und zählen wieder, wenn du zurückwechselst.",
    changedNodes: "Eine andere Wirkung bekommen:",
    ungrantedAfterChange: (names) =>
      `Im Makro-Board ${names.length === 1 ? "bleibt" : "bleiben"} ${joinList(names, "de")}, obwohl dann kein geplanter Knoten ${names.length === 1 ? "den Skill" : "diese Skills"} gewährt.`,
    changeUnknown: (count) =>
      `Dein Punkteplan enthält ${count} Knoten. Welche davon entfallen, konnte der Planer nicht laden.`,
    confirmChange: "Wechseln",
    keep: "Nicht wechseln",
  },
  en: {
    title: "Ascendancy",
    compareIntro:
      "See what the nodes of each ascendancy of your class do for your build. The order is fixed and not a ranking.",
    basis: (count, goals) =>
      [
        `${count} ${count === 1 ? "skill" : "skills"}`,
        ...(goals.length > 0 ? [`Goals: ${goals.join(", ")}`] : []),
      ].join(" · "),
    noSkillsTitle: "No skills in this build yet",
    noSkillsText: (goals) =>
      goals.length > 0
        ? `For now, the notes on the nodes only follow your ${goals.length === 1 ? "goal" : "goals"} ${joinList(goals, "en")}.`
        : "For now, the notes on the nodes only follow the goals in your profile. There are none yet.",
    noSkillsAction: "Pick skills",
    unknownClass: "The planner knows no ascendancies for this class.",
    chosen: "Chosen",
    choose: (name) => `Choose ${name}`,
    compare: "Compare ascendancies",
    backToPlan: "Back to the point plan",
    statuses: {
      fits: "Fits",
      useful: GENERALLY_USEFUL.en,
      partial: "Partly fits",
      wouldFit: "Would fit if …",
      open: "Effect not rated",
      noFit: "Does not help here",
    },
    nothingSupports: "So far, the planner sees no node here that supports your build.",
    otherNodes: (hasOpen) =>
      hasOpen ? "Not rated or of no use to your build" : "Of no use to your build",
    originalText: "Original text",
    optionOf: (name) => `Option of ${name}`,
    points: enPoints,
    fitsWhen: "Fits if",
    needs: "Requires",
    drawback: "Drawback",
    pathDrawback: "Drawback on the way",
    pathNodes: "The way leads through",
    grants: "Grants you the skill",
    adoptSkill: "Skill to Macro Board",
    adoptSkillLabel: (name) => `Add ${name} to the Macro Board`,
    ungrantedTitle: "Still on the Macro Board",
    ungrantedText: (names) =>
      `You added ${joinList(names, "en")} from your ascendancy. No planned node grants ${names.length === 1 ? "this skill" : "these skills"} any more.`,
    ungrantedAction: "Go to the Macro Board",
    planned: (points) => `${points} of ${MAX_POINTS} points planned`,
    stage: (index) => `Trial ${index}`,
    afterPoints: (points) => `After ${points} points`,
    stageEmpty: "Still free",
    optionOpen: "Option still open",
    picksTitle: "Your order",
    picksHint: "You take the nodes in this order. The ways to them are already included.",
    picksEmpty: "Nothing marked yet. Mark the nodes below that you want to take.",
    nodesTitle: "Nodes of this ascendancy",
    unknownNode: (id) => `Unknown node (${id})`,
    pick: (points) => `Mark · ${enPoints(points)}`,
    pickLabel: (name, points) => `Mark ${name}, ${enPoints(points)}`,
    switchOption: "Switch to this option",
    switchOptionLabel: (name) => `Switch to the option ${name}`,
    remove: "Remove",
    removeLabel: (name) => `Remove ${name}`,
    earlierLabel: (name) => `Take ${name} earlier`,
    laterLabel: (name) => `Take ${name} later`,
    onPath: "Already on your way",
    tooExpensive: (cost) => `Needs ${enPoints(cost)}. You do not have that many left.`,
    blockedBy: "This does not work together with",
    pickStatuses: {
      unknownNode: "This node no longer exists in the game data.",
      otherAscendancy: "Belongs to another ascendancy.",
      notSelectable: "This node cannot be taken.",
      choiceConflict: "Does not match the chosen option.",
      weaponSetLimit: "Every weapon set already has a mastery.",
      unreachable: "There is no way to this node.",
    },
    changeTitle: (target) => `Switch to ${target}?`,
    changeClassTitle: (className) => `Switch to the ${className} class?`,
    changeToNoneTitle: "Leave the ascendancy open again?",
    lostNodes: "These nodes drop out of your point plan:",
    lostNodesKept: "They stay saved and count again if you switch back.",
    changedNodes: "These nodes get a different effect:",
    ungrantedAfterChange: (names) =>
      `${joinList(names, "en")} ${names.length === 1 ? "stays" : "stay"} on the Macro Board, although no planned node will grant ${names.length === 1 ? "this skill" : "these skills"} then.`,
    changeUnknown: (count) =>
      `Your point plan has ${count} ${count === 1 ? "node" : "nodes"}. The planner could not load which of them drop out.`,
    confirmChange: "Switch",
    keep: "Do not switch",
  },
};

export function getAscendancyCopy(locale: SupportedLocale): AscendancyCopy {
  return COPY[locale];
}

/** Names of the skills in the slots. A skill missing in the catalog keeps its ID. */
export function listSlotSkillNames(
  slots: readonly BuildSkillSlot[],
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): string[] {
  return slots.flatMap(({ skillId }) => {
    if (skillId === undefined) return [];
    const skill = skillsById.get(skillId);
    return [skill ? getDisplayName(skill, locale) : skillId];
  });
}

/** The rules are game text, see `GrantedSkillFormHint` in the domain. */
const FORM_HINTS: Readonly<
  Record<GrantedSkillFormHint, Readonly<Record<SupportedLocale, string>>>
> = {
  leavesForm: {
    de: "Zum Einsetzen kehrst du kurz in die Menschengestalt zurück. Trägst du einen Talisman, brauchst du dafür ein zweites Waffenset ohne Talisman.",
    en: "Using it briefly returns you to human form. If you wield a Talisman, you need a second weapon set without one.",
  },
  leavesFormOnCast: {
    de: "Zum Einsetzen kehrst du kurz in die Menschengestalt zurück. Trägst du einen Talisman, brauchst du dafür ein zweites Waffenset ohne Talisman. Danach wirkt er auch in Tiergestalt weiter.",
    en: "Using it briefly returns you to human form. If you wield a Talisman, you need a second weapon set without one. Its effect then goes on while Shapeshifted.",
  },
};

const toMechanics = (mechanics: readonly string[]) =>
  mechanics.map((mechanic) => `mechanic.${mechanic}`).join();

/** What a granted skill does for the build and what it lacks, one sentence each. */
export function describeGrantedSkill(
  { slotIds, matchedGoals, enables, usesFromBuild, missing, formHint }: AscendancyGrantedSkill,
  locale: SupportedLocale,
): string[] {
  const de = locale === "de";
  const texts: string[] = [];
  if (slotIds.length > 0) {
    texts.push(de ? "Du hast ihn schon eingeplant." : "It is already part of your build.");
  }
  if (matchedGoals.length > 0) {
    const goals = joinList(
      matchedGoals.map((goal) => getFocusTagLabel(goal, locale)),
      locale,
    );
    texts.push(
      de
        ? `Er passt zu ${deGoals(matchedGoals)} ${goals}.`
        : `It matches your ${goals} ${matchedGoals.length === 1 ? "goal" : "goals"}.`,
    );
  }
  if (enables.length > 0) {
    const mechanics = describeTopics(toMechanics(enables), locale);
    texts.push(
      de
        ? `Er sorgt für ${mechanics}. Das nutzen andere deiner Skills.`
        : `It provides ${mechanics}, which other skills of yours use.`,
    );
  }
  if (usesFromBuild.length > 0) {
    const mechanics = describeTopics(toMechanics(usesFromBuild), locale);
    texts.push(
      de
        ? `Er nutzt ${mechanics}. Dafür sorgen andere deiner Skills.`
        : `It uses ${mechanics}, which other skills of yours provide.`,
    );
  }
  if (missing.weapons.length > 0) {
    const weapons = describeAnyWeapon(missing.weapons, locale);
    texts.push(de ? `Du bräuchtest ${weapons}.` : `You would need ${weapons}.`);
  }
  if (missing.topics.length > 0) {
    const topics = describeTopics(missing.topics.join(), locale, "disjunction");
    texts.push(
      de
        ? `Ausgelöst wird er durch ${topics}. Das fehlt in deinem Build.`
        : `It is triggered by ${topics}, which your build lacks.`,
    );
  }
  if (formHint) texts.push(FORM_HINTS[formHint][locale]);
  return texts;
}
