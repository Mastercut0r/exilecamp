import {
  resolveLocalizedText,
  type LocalizedText,
  type PobImportNote,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { PobReadError } from "../state/read-pob-code";

type NoteText<K extends PobImportNote["kind"]> = (
  note: PobImportNote & { kind: K },
  names: (texts: readonly LocalizedText[]) => string,
) => string;

export interface PobImportCopy {
  readonly tab: string;
  readonly openButton: string;
  readonly hint: string;
  readonly codeLabel: string;
  readonly codePlaceholder: string;
  readonly read: string;
  readonly reading: string;
  readonly errorTitle: string;
  readonly errors: Readonly<Record<PobReadError["code"], (value?: string) => string>>;
  readonly previewTitle: string;
  readonly level: (level: number) => string;
  readonly noLevel: string;
  readonly mainNodes: (count: number) => string;
  readonly ascendancyPoints: (count: number) => string;
  readonly skills: (count: number) => string;
  readonly tagsTitle: string;
  readonly tagsHint: string;
  readonly noTags: string;
  readonly tagNodes: (tag: string, count: number) => string;
  readonly notesTitle: string;
  readonly notes: { readonly [K in PobImportNote["kind"]]: NoteText<K> };
  /** Always true, so it is no `PobImportNote`. */
  readonly neverImported: string;
  readonly back: string;
  readonly create: string;
}

const MAX_LISTED_NODE_IDS = 8;

function listNodeIds(nodeIds: readonly number[]): string {
  const shown = nodeIds.slice(0, MAX_LISTED_NODE_IDS).join(", ");
  const rest = nodeIds.length - MAX_LISTED_NODE_IDS;
  return rest > 0 ? `${shown} (+${rest})` : shown;
}

const listGems = (
  { gems }: PobImportNote & { kind: "incompatibleSupports" | "tooManyGems" },
  names: (texts: readonly LocalizedText[]) => string,
) => gems.map(({ skill, gem }) => `${names([gem])} (${names([skill])})`).join(", ");

const formatVersion = (version: string) => version.replace("_", ".");

const COPY: Readonly<Record<SupportedLocale, PobImportCopy>> = {
  en: {
    tab: "PoB2 code",
    openButton: "Import PoB2 Code",
    hint: "In Path of Building 2, open “Import/Export Build”, choose “Generate” and copy the code. It is read only in your browser. The import always creates a new build.",
    codeLabel: "PoB2 export code",
    codePlaceholder: "eNrtXVtz2zYWfm5+BUcz2X3YWCLAu2…",
    read: "Read code",
    reading: "Reading code …",
    errorTitle: "The code could not be read",
    errors: {
      empty: () => "Paste a PoB2 code first.",
      link: () =>
        "This is a link. The planner does not open links. Open the page, copy the export code there and paste it here.",
      notACode: () =>
        "This is not a PoB2 export code. Codes are one long line of letters and digits and usually start with “eN”.",
      damaged: () =>
        "The code is incomplete or damaged. Copy it again completely, including the last characters.",
      tooLarge: () => "The code contains more data than a PoB2 build. It was not read.",
      pob1: () =>
        "This code is from Path of Building for Path of Exile 1. The planner only reads builds for Path of Exile 2.",
      notPob: () => "The code can be read, but it does not contain a PoB2 build.",
      unknownClass: (name) =>
        `The planner does not know the class “${name}”. Without a class it cannot create a build.`,
      unsupportedBrowser: () =>
        "This browser cannot unpack the code. Please use a current version of Chrome, Edge, Firefox or Safari.",
      treeData: () =>
        "The data of the passive tree could not be loaded. Check your connection and try again.",
      unexpected: () => "An unexpected error occurred while reading the code.",
    },
    previewTitle: "Found in the code",
    level: (level) => `Level ${level}`,
    noLevel: "no level",
    mainNodes: (count) =>
      count === 1 ? "1 passive in the main tree" : `${count} passives in the main tree`,
    ascendancyPoints: (count) =>
      count === 1 ? "1 ascendancy point" : `${count} ascendancy points`,
    skills: (count) => (count === 1 ? "1 skill" : `${count} skills`),
    tagsTitle: "Suggested focus tags",
    tagsHint:
      "Read from the stats of your allocated passives. The number shows how many passives support a tag. You can change the tags here and later in the profile.",
    noTags: "Your allocated passives do not point to any focus tags. You can choose them in the profile.",
    tagNodes: (tag, count) => `${tag}, ${count} passives`,
    notesTitle: "Not imported, or not exactly",
    notes: {
      otherTrees: ({ count, title }) =>
        `The code contains ${count + 1} passive trees. Only the active one${title ? ` (“${title}”)` : ""} was read.`,
      otherSkillSets: ({ count, title }) =>
        `The code contains ${count + 1} skill sets. Only the active one${title ? ` (“${title}”)` : ""} was read.`,
      noTree: () => "The code contains no passive tree.",
      otherTreeVersion: ({ version }) =>
        `The tree is from version ${formatVersion(version)}. Passives may have moved or changed since then.`,
      unknownNodes: ({ nodeIds }) =>
        `${nodeIds.length === 1 ? "1 passive is" : `${nodeIds.length} passives are`} not in the current tree and ${nodeIds.length === 1 ? "is" : "are"} missing: ID ${listNodeIds(nodeIds)}`,
      unknownAscendancy: ({ name }) =>
        `The class has no ascendancy “${name}” in the current data. Choose one in the profile.`,
      weaponSets: ({ counts }) =>
        `Weapon set points (${counts.join(" + ")}): the planner does not tell weapon sets apart and counts all of them as allocated.`,
      ascendancyNodes: ({ names }, list) =>
        `These ascendancy passives do not fit the ascendancy of the build: ${list(names)}`,
      nodeChoices: ({ names }, list) =>
        `The options chosen for these passives are not saved: ${list(names)}`,
      unknownGems: ({ names }, list) =>
        `Not in the current game data, maybe renamed or removed: ${list(names)}`,
      disabledGems: ({ names }, list) => `Disabled in PoB2: ${list(names)}`,
      supportsWithoutSkill: ({ names }, list) =>
        `Supports without a known skill: ${list(names)}`,
      generatedSkills: ({ names }, list) =>
        `Skills that PoB2 adds to every build: ${list(names)}`,
      incompatibleSupports: (note, list) =>
        `By the rules of the planner, these supports do not fit their skill: ${listGems(note, list)}`,
      tooManyGems: (note, list) => `More than five gems in one skill: ${listGems(note, list)}`,
    },
    neverImported: "Never part of the import: items, jewels, gem levels, notes and settings.",
    back: "Back",
    create: "Create build",
  },
  de: {
    tab: "PoB2-Code",
    openButton: "PoB2-Code importieren",
    hint: "Öffne in Path of Building 2 „Import/Export Build“, wähle „Generate“ und kopiere den Code. Er wird nur in deinem Browser gelesen. Der Import legt immer ein neues Build an.",
    codeLabel: "PoB2-Export-Code",
    codePlaceholder: "eNrtXVtz2zYWfm5+BUcz2X3YWCLAu2…",
    read: "Code lesen",
    reading: "Code wird gelesen …",
    errorTitle: "Der Code konnte nicht gelesen werden",
    errors: {
      empty: () => "Füge zuerst einen PoB2-Code ein.",
      link: () =>
        "Das ist ein Link. Der Planer öffnet keine Links. Öffne die Seite, kopiere dort den Export-Code und füge ihn hier ein.",
      notACode: () =>
        "Das ist kein PoB2-Export-Code. Codes sind eine lange Zeile aus Buchstaben und Ziffern und beginnen meist mit „eN“.",
      damaged: () =>
        "Der Code ist unvollständig oder beschädigt. Kopiere ihn noch einmal ganz, auch die letzten Zeichen.",
      tooLarge: () =>
        "Der Code enthält mehr Daten als ein PoB2-Build. Er wurde nicht gelesen.",
      pob1: () =>
        "Dieser Code stammt aus Path of Building für Path of Exile 1. Der Planer liest nur Builds für Path of Exile 2.",
      notPob: () => "Der Code ist lesbar, enthält aber kein PoB2-Build.",
      unknownClass: (name) =>
        `Der Planer kennt die Klasse „${name}“ nicht. Ohne Klasse kann er kein Build anlegen.`,
      unsupportedBrowser: () =>
        "Dieser Browser kann den Code nicht entpacken. Nutze bitte eine aktuelle Version von Chrome, Edge, Firefox oder Safari.",
      treeData: () =>
        "Die Daten des Skillbaums konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.",
      unexpected: () => "Beim Lesen des Codes ist ein unerwarteter Fehler aufgetreten.",
    },
    previewTitle: "Im Code gefunden",
    level: (level) => `Level ${level}`,
    noLevel: "kein Level",
    mainNodes: (count) =>
      count === 1 ? "1 Knoten im Hauptbaum" : `${count} Knoten im Hauptbaum`,
    ascendancyPoints: (count) =>
      count === 1 ? "1 Aszendenzpunkt" : `${count} Aszendenzpunkte`,
    skills: (count) => (count === 1 ? "1 Skill" : `${count} Skills`),
    tagsTitle: "Vorgeschlagene Fokus-Tags",
    tagsHint:
      "Abgeleitet aus den Werten deiner geskillten Knoten. Die Zahl zeigt, wie viele Knoten ein Tag stützen. Du kannst die Tags hier und später im Profil ändern.",
    noTags:
      "Aus deinen geskillten Knoten ergeben sich keine Fokus-Tags. Du kannst sie im Profil wählen.",
    tagNodes: (tag, count) => `${tag}, ${count} Knoten`,
    notesTitle: "Nicht oder nicht genau übernommen",
    notes: {
      otherTrees: ({ count, title }) =>
        `Der Code enthält ${count + 1} Skillbäume. Gelesen wurde nur der aktive${title ? ` („${title}“)` : ""}.`,
      otherSkillSets: ({ count, title }) =>
        `Der Code enthält ${count + 1} Skill-Sets. Gelesen wurde nur das aktive${title ? ` („${title}“)` : ""}.`,
      noTree: () => "Der Code enthält keinen Skillbaum.",
      otherTreeVersion: ({ version }) =>
        `Der Baum stammt aus Version ${formatVersion(version)}. Knoten können seitdem verschoben oder geändert sein.`,
      unknownNodes: ({ nodeIds }) =>
        `${nodeIds.length === 1 ? "1 Knoten fehlt" : `${nodeIds.length} Knoten fehlen`}, weil es ${nodeIds.length === 1 ? "ihn" : "sie"} im aktuellen Baum nicht gibt: ID ${listNodeIds(nodeIds)}`,
      unknownAscendancy: ({ name }) =>
        `Die Klasse hat in den aktuellen Daten keine Aszendenz „${name}“. Wähle eine im Profil.`,
      weaponSets: ({ counts }) =>
        `Punkte für Waffensets (${counts.join(" + ")}): Der Planer unterscheidet Waffensets nicht und zählt alle als geskillt.`,
      ascendancyNodes: ({ names }, list) =>
        `Diese Aszendenzknoten passen nicht zur Aszendenz des Builds: ${list(names)}`,
      nodeChoices: ({ names }, list) =>
        `Die gewählten Optionen dieser Knoten werden nicht gespeichert: ${list(names)}`,
      unknownGems: ({ names }, list) =>
        `Nicht in den aktuellen Spieldaten, vielleicht umbenannt oder entfernt: ${list(names)}`,
      disabledGems: ({ names }, list) => `In PoB2 ausgeschaltet: ${list(names)}`,
      supportsWithoutSkill: ({ names }, list) =>
        `Supports ohne bekannten Skill: ${list(names)}`,
      generatedSkills: ({ names }, list) =>
        `Skills, die PoB2 jedem Build hinzufügt: ${list(names)}`,
      incompatibleSupports: (note, list) =>
        `Diese Supports passen nach den Regeln des Planers nicht zu ihrem Skill: ${listGems(note, list)}`,
      tooManyGems: (note, list) => `Mehr als fünf Gems in einem Skill: ${listGems(note, list)}`,
    },
    neverImported:
      "Nie Teil des Imports: Gegenstände, Juwelen, Gem-Stufen, Notizen und Einstellungen.",
    back: "Zurück",
    create: "Build anlegen",
  },
};

export function getPobImportCopy(locale: SupportedLocale): PobImportCopy {
  return COPY[locale];
}

export function formatPobImportNote(
  note: PobImportNote,
  locale: SupportedLocale,
): string {
  // The compiler cannot relate the kind of the note to the kind of its text.
  const format = COPY[locale].notes[note.kind] as NoteText<PobImportNote["kind"]>;
  return format(note, (texts) =>
    texts.map((text) => resolveLocalizedText(text, locale) ?? text.en).join(", "),
  );
}
