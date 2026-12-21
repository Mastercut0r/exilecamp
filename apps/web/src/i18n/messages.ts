import type { SupportedLocale } from "@poe2-planner/domain";

export interface UiMessages {
  readonly appTitle: string;
  readonly appSubtitle: string;
  readonly header: {
    readonly buildSelectorLabel: string;
    readonly newBuild: string;
    readonly importExport: string;
    readonly importOnly: string;
    readonly languageLabel: string;
    readonly noBuildsYet: string;
  };
  readonly startscreen: {
    readonly badge: string;
    readonly heading: string;
    readonly description: string;
    readonly createCardTitle: string;
    readonly createCardSubtitle: string;
    readonly orImportTitle: string;
    readonly orImportDescription: string;
    readonly openImportButton: string;
  };
  readonly createForm: {
    readonly modalTitle: string;
    readonly nameLabel: string;
    readonly namePlaceholder: string;
    readonly nameRequiredError: string;
    readonly classLabel: string;
    readonly ascendancyLabel: string;
    readonly ascendancyNone: string;
    readonly submitCreate: string;
    readonly cancel: string;
  };
  readonly profile: {
    readonly sectionTitle: string;
    readonly savedLocallyBadge: string;
    readonly schemaLabel: string;
    readonly buildNameLabel: string;
    readonly classLabel: string;
    readonly ascendancyLabel: string;
    readonly ascendancyNone: string;
    readonly duplicateBuild: string;
    readonly exportJson: string;
    readonly deleteBuild: string;
    readonly deleteConfirmPrompt: string;
    readonly deleteConfirmAction: string;
    readonly cancel: string;
    readonly activeTagsHeading: string;
    readonly activeTagsEmpty: string;
    readonly removeTagAriaPrefix: string;
    readonly clearAllTags: string;
    readonly pickerHeading: string;
    readonly pickerHint: string;
    readonly customTagBadge: string;
  };
  readonly importExport: {
    readonly modalTitle: string;
    readonly tabImport: string;
    readonly tabExport: string;
    readonly exportHint: string;
    readonly downloadButton: string;
    readonly copyButton: string;
    readonly copiedFeedback: string;
    readonly noActiveBuildToExport: string;
    readonly importHint: string;
    readonly uploadFileButton: string;
    readonly pasteLabel: string;
    readonly pastePlaceholder: string;
    readonly importButton: string;
    readonly errorHeading: string;
    readonly fileReadError: string;
    readonly importSuccessToast: string;
    readonly close: string;
  };
  readonly macroPlaceholder: {
    readonly badge: string;
    readonly title: string;
    readonly description: string;
    readonly readyProfileLabel: string;
    readonly noTagsSelected: string;
  };
  readonly storage: {
    readonly saveErrorBanner: string;
    readonly buildCreatedToast: string;
    readonly buildDuplicatedToast: string;
    readonly buildDeletedToast: string;
  };
}

const EN_MESSAGES: UiMessages = {
  appTitle: "PoE 2 Build & Support Planner",
  appSubtitle: "Hybrid Macro & Micro Workbench",
  header: {
    buildSelectorLabel: "Active build",
    newBuild: "New Build",
    importExport: "Import / Export",
    importOnly: "Import JSON",
    languageLabel: "Language",
    noBuildsYet: "No builds yet",
  },
  startscreen: {
    badge: "100% Client-Side · No Account Required",
    heading: "Plan your Path of Exile 2 build with clarity",
    description:
      "Start with a class and focus tags. Everything saves automatically in your browser and exports cleanly as versioned JSON.",
    createCardTitle: "Create your first build",
    createCardSubtitle: "Pick a name, class, and optional ascendancy to begin.",
    orImportTitle: "Already have a build file?",
    orImportDescription:
      "Import a previously exported JSON build plan (schema v1) to continue right where you left off.",
    openImportButton: "Import Build JSON",
  },
  createForm: {
    modalTitle: "Create New Build",
    nameLabel: "Build Name",
    namePlaceholder: "e.g. Frost Wolf Druid",
    nameRequiredError: "Please enter a build name.",
    classLabel: "Class",
    ascendancyLabel: "Ascendancy (optional)",
    ascendancyNone: "Undecided / None",
    submitCreate: "Create Build",
    cancel: "Cancel",
  },
  profile: {
    sectionTitle: "Build Profile",
    savedLocallyBadge: "Saved locally",
    schemaLabel: "Schema",
    buildNameLabel: "Build Name",
    classLabel: "Class",
    ascendancyLabel: "Ascendancy",
    ascendancyNone: "None",
    duplicateBuild: "Duplicate",
    exportJson: "Export JSON",
    deleteBuild: "Delete",
    deleteConfirmPrompt: "Delete this build permanently from local storage?",
    deleteConfirmAction: "Yes, delete",
    cancel: "Cancel",
    activeTagsHeading: "Active Focus Tags",
    activeTagsEmpty:
      "No focus tags selected yet. Click any tags below to guide skill, support, and notable suggestions without locking options out.",
    removeTagAriaPrefix: "Remove focus tag",
    clearAllTags: "Clear all",
    pickerHeading: "Choose Focus Tags",
    pickerHint:
      "Click to toggle tags on or off. Tags prioritize suggestions and never restrict your choices.",
    customTagBadge: "Custom",
  },
  importExport: {
    modalTitle: "Import & Export Build JSON",
    tabImport: "Import JSON",
    tabExport: "Export JSON",
    exportHint:
      "Versioned JSON (schema v1) containing your build profile, focus tags, and skill setup.",
    downloadButton: "Download .json",
    copyButton: "Copy JSON",
    copiedFeedback: "Copied!",
    noActiveBuildToExport: "Create or select a build first to export it.",
    importHint:
      "Upload a .json build file or paste JSON below. Invalid files are rejected safely.",
    uploadFileButton: "Choose .json File",
    pasteLabel: "Or paste Build JSON",
    pastePlaceholder: '{\n  "schemaVersion": 1,\n  "id": "...",\n  ...\n}',
    importButton: "Import Build",
    errorHeading: "Could not import build JSON:",
    fileReadError: "Could not read the selected file.",
    importSuccessToast: "Build imported successfully.",
    close: "Close",
  },
  macroPlaceholder: {
    badge: "Coming in S3.2",
    title: "Macro Skill & Combo Board",
    description:
      "Your active build profile and focus tags will automatically pre-sort skill suggestions and highlight Producer → Consumer combos here.",
    readyProfileLabel: "Active profile context:",
    noTagsSelected: "No focus tags selected yet",
  },
  storage: {
    saveErrorBanner:
      "Could not save changes to browser storage (localStorage may be full or disabled).",
    buildCreatedToast: "Build created.",
    buildDuplicatedToast: "Build duplicated.",
    buildDeletedToast: "Build deleted.",
  },
};

const DE_MESSAGES: UiMessages = {
  appTitle: "PoE 2 Build- & Support-Planner",
  appSubtitle: "Hybride Makro- & Mikro-Workbench",
  header: {
    buildSelectorLabel: "Aktives Build",
    newBuild: "Neues Build",
    importExport: "Import / Export",
    importOnly: "JSON importieren",
    languageLabel: "Sprache",
    noBuildsYet: "Noch keine Builds",
  },
  startscreen: {
    badge: "100 % Clientseitig · Kein Account nötig",
    heading: "Plane dein Path-of-Exile-2-Build mit Überblick",
    description:
      "Starte mit Klasse und Fokus-Tags. Alles wird automatisch lokal im Browser gespeichert und lässt sich als versioniertes JSON sichern.",
    createCardTitle: "Erstes Build anlegen",
    createCardSubtitle: "Wähle Name, Klasse und optional eine Ascendancy.",
    orImportTitle: "Schon eine Build-Datei vorhanden?",
    orImportDescription:
      "Importiere einen zuvor exportierten Build-Plan (JSON, Schema v1), um direkt weiterzuarbeiten.",
    openImportButton: "Build-JSON importieren",
  },
  createForm: {
    modalTitle: "Neues Build anlegen",
    nameLabel: "Build-Name",
    namePlaceholder: "z. B. Frost-Wolf-Druide",
    nameRequiredError: "Bitte gib einen Build-Namen ein.",
    classLabel: "Klasse",
    ascendancyLabel: "Ascendancy (optional)",
    ascendancyNone: "Noch offen / Keine",
    submitCreate: "Build anlegen",
    cancel: "Abbrechen",
  },
  profile: {
    sectionTitle: "Build-Profil",
    savedLocallyBadge: "Lokal gespeichert",
    schemaLabel: "Schema",
    buildNameLabel: "Build-Name",
    classLabel: "Klasse",
    ascendancyLabel: "Ascendancy",
    ascendancyNone: "Keine",
    duplicateBuild: "Duplizieren",
    exportJson: "JSON exportieren",
    deleteBuild: "Löschen",
    deleteConfirmPrompt: "Dieses Build dauerhaft aus dem lokalen Speicher löschen?",
    deleteConfirmAction: "Ja, löschen",
    cancel: "Abbrechen",
    activeTagsHeading: "Aktive Fokus-Tags",
    activeTagsEmpty:
      "Noch keine Fokus-Tags aktiv. Klicke unten auf Tags, um Skill-, Support- und Notable-Vorschläge vorzusortieren – ohne Optionen zu sperren.",
    removeTagAriaPrefix: "Fokus-Tag entfernen",
    clearAllTags: "Alle entfernen",
    pickerHeading: "Fokus-Tags auswählen",
    pickerHint:
      "Per Klick aktivieren oder entfernen. Tags priorisieren Vorschläge, schränken aber nichts ein.",
    customTagBadge: "Eigener Tag",
  },
  importExport: {
    modalTitle: "Build-JSON importieren & exportieren",
    tabImport: "JSON importieren",
    tabExport: "JSON exportieren",
    exportHint:
      "Versioniertes JSON (Schema v1) mit Build-Profil, Fokus-Tags und Skill-Konfiguration.",
    downloadButton: ".json herunterladen",
    copyButton: "JSON kopieren",
    copiedFeedback: "Kopiert!",
    noActiveBuildToExport: "Lege zuerst ein Build an oder wähle eines aus.",
    importHint:
      "Lade eine .json-Datei hoch oder füge JSON unten ein. Ungültige Daten werden sicher abgefangen.",
    uploadFileButton: ".json-Datei wählen",
    pasteLabel: "Oder Build-JSON einfügen",
    pastePlaceholder: '{\n  "schemaVersion": 1,\n  "id": "...",\n  ...\n}',
    importButton: "Build importieren",
    errorHeading: "Build-JSON konnte nicht importiert werden:",
    fileReadError: "Die ausgewählte Datei konnte nicht gelesen werden.",
    importSuccessToast: "Build erfolgreich importiert.",
    close: "Schließen",
  },
  macroPlaceholder: {
    badge: "Folgt in S3.2",
    title: "Makro-Skill- & Kombo-Board",
    description:
      "Dein aktives Build-Profil und deine Fokus-Tags sortieren hier künftig Skill-Vorschläge vor und erkennen Producer → Consumer-Kombos.",
    readyProfileLabel: "Aktiver Profil-Kontext:",
    noTagsSelected: "Noch keine Fokus-Tags gewählt",
  },
  storage: {
    saveErrorBanner:
      "Änderungen konnten nicht im Browser-Speicher gesichert werden (localStorage evtl. voll oder blockiert).",
    buildCreatedToast: "Build angelegt.",
    buildDuplicatedToast: "Build dupliziert.",
    buildDeletedToast: "Build gelöscht.",
  },
};

export function getUiMessages(locale: SupportedLocale): UiMessages {
  return locale === "de" ? DE_MESSAGES : EN_MESSAGES;
}
