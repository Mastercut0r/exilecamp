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
  readonly macroBoard: {
    readonly sectionTitle: string;
    readonly sectionSubtitle: string;
    readonly skillsAssignedLabel: string;
    readonly createDefaultSlotsButton: string;
    readonly fillMissingRolesButton: string;
    readonly emptyBoardHeading: string;
    readonly emptyBoardDescription: string;
    readonly addAndPickSkill: string;
    readonly addEmptySlot: string;
    readonly emptyRoleHint: string;
    readonly emptySlotLabel: string;
    readonly chooseSkillButton: string;
    readonly changeSkillButton: string;
    readonly clearSkillButton: string;
    readonly removeSlotButton: string;
    readonly removeSlotAria: string;
    readonly roleSelectAria: string;
    readonly optimizeSupportsButton: string;
    readonly supportsSummaryHeading: string;
    readonly noSupportsYet: string;
    readonly supportsCountSuffix: string;
    readonly unknownSkillWarning: string;
    readonly spiritUnit: string;
    readonly optimizeSupportsNoticePrefix: string;
    readonly optimizeSupportsNoticeSuffix: string;
  };
  readonly comboOverview: {
    readonly sectionTitle: string;
    readonly activeCombosBadgeSingular: string;
    readonly activeCombosBadgePlural: string;
    readonly missingSetupsBadgeSingular: string;
    readonly missingSetupsBadgePlural: string;
    readonly allSetupsCoveredBadge: string;
    readonly quietStateHint: string;
    readonly activeLinksHeading: string;
    readonly selfComboBadge: string;
    readonly viaSupportPrefix: string;
    readonly missingSetupsHeading: string;
    readonly missingSetupPrefix: string;
    readonly neededByLabel: string;
    readonly suggestedSkillsHeading: string;
    readonly addSetupSkillTitlePrefix: string;
    readonly matchesProfileShort: string;
    readonly noSkillSuggestions: string;
    readonly suggestedSupportsHeading: string;
    readonly fitsSlotsPrefix: string;
    readonly alreadyUsedBadge: string;
    readonly lineageBadge: string;
    readonly tierPrefix: string;
    readonly noSupportSuggestions: string;
    readonly slotMechanicsHeading: string;
    readonly slotProducesPrefix: string;
    readonly slotConsumesPrefix: string;
    readonly slotMissingPrefix: string;
    readonly slotSelfTarget: string;
    readonly slotViaSupportSuffix: string;
  };
  readonly skillPicker: {
    readonly modalTitlePrefix: string;
    readonly activeProfilePrefix: string;
    readonly noProfileTagsHint: string;
    readonly searchPlaceholder: string;
    readonly clearSearch: string;
    readonly step1Heading: string;
    readonly step1Hint: string;
    readonly matchesProfileBadge: string;
    readonly skillsCountSuffix: string;
    readonly backToArchetypes: string;
    readonly allSubforms: string;
    readonly damageTypeLabel: string;
    readonly allDamageTypes: string;
    readonly resultsHeading: string;
    readonly noResultsTitle: string;
    readonly noResultsHint: string;
    readonly searchAllSkillsButton: string;
    readonly resetFiltersButton: string;
    readonly currentSkillBadge: string;
    readonly selectSkillAction: string;
    readonly close: string;
  };
  readonly storage: {
    readonly saveErrorBanner: string;
    readonly buildCreatedToast: string;
    readonly buildDuplicatedToast: string;
    readonly buildDeletedToast: string;
    readonly defaultSlotsCreatedToast: string;
    readonly setupSkillAddedToastPrefix: string;
    readonly setupSkillAddedToastSuffix: string;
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
  macroBoard: {
    sectionTitle: "Macro Role Board",
    sectionSubtitle:
      "Organize your build loop by role and pick skills in 2–3 clicks. Add or remove slots freely.",
    skillsAssignedLabel: "skills assigned",
    createDefaultSlotsButton: "Create 5 Standard Role Slots",
    fillMissingRolesButton: "Fill Missing Roles",
    emptyBoardHeading: "Start mapping out your gameplay loop",
    emptyBoardDescription:
      "Create all 5 standard role slots with one click, or pick a skill directly in any role below.",
    addAndPickSkill: "+ Pick Skill",
    addEmptySlot: "+ Empty Slot",
    emptyRoleHint: "No slot in this role yet.",
    emptySlotLabel: "Empty skill slot",
    chooseSkillButton: "+ Choose Skill",
    changeSkillButton: "Change",
    clearSkillButton: "Clear",
    removeSlotButton: "Remove",
    removeSlotAria: "Remove slot",
    roleSelectAria: "Skill slot role",
    optimizeSupportsButton: "Optimize Supports",
    supportsSummaryHeading: "Active Supports",
    noSupportsYet: "No supports configured yet",
    supportsCountSuffix: "Supports",
    unknownSkillWarning: "Skill not found in current dataset",
    spiritUnit: "Spirit",
    optimizeSupportsNoticePrefix: "Support workbench for",
    optimizeSupportsNoticeSuffix: "is coming in S4.1.",
  },
  comboOverview: {
    sectionTitle: "Combo Loop & Synergies",
    activeCombosBadgeSingular: "active combo",
    activeCombosBadgePlural: "active combos",
    missingSetupsBadgeSingular: "missing setup",
    missingSetupsBadgePlural: "missing setups",
    allSetupsCoveredBadge: "All setups covered",
    quietStateHint:
      "No Producer → Consumer combo links or open setup requirements detected yet. Add payoff/setup skills or mechanic-adding supports to see live synergies.",
    activeLinksHeading: "Active Producer → Consumer Links",
    selfComboBadge: "Self-Combo",
    viaSupportPrefix: "via",
    missingSetupsHeading: "Open Setup Gaps",
    missingSetupPrefix: "Missing Setup:",
    neededByLabel: "Needed by:",
    suggestedSkillsHeading: "Suggested Setup Skills (1-click add to Setup)",
    addSetupSkillTitlePrefix: "Add to Setup / Generator:",
    matchesProfileShort: "Profile",
    noSkillSuggestions: "No additional setup skills available for this mechanic.",
    suggestedSupportsHeading: "Compatible Producer Supports",
    fitsSlotsPrefix: "Fits:",
    alreadyUsedBadge: "In Build",
    lineageBadge: "Lineage",
    tierPrefix: "T",
    noSupportSuggestions:
      "No RPN-compatible support adds this mechanic to your current skills.",
    slotMechanicsHeading: "Combo Mechanics",
    slotProducesPrefix: "Produces",
    slotConsumesPrefix: "Consumes",
    slotMissingPrefix: "Missing",
    slotSelfTarget: "Self",
    slotViaSupportSuffix: "Support",
  },
  skillPicker: {
    modalTitlePrefix: "Choose Skill ·",
    activeProfilePrefix: "Profile focus:",
    noProfileTagsHint: "No focus tags active — all archetypes shown equally.",
    searchPlaceholder: "Search skills by name, tag, weapon or mechanic...",
    clearSearch: "Clear",
    step1Heading: "1. Pick an Archetype or Form",
    step1Hint:
      "Options matching your build profile are highlighted first. Every archetype remains selectable.",
    matchesProfileBadge: "Matches Profile",
    skillsCountSuffix: "skills",
    backToArchetypes: "← All Archetypes",
    allSubforms: "All",
    damageTypeLabel: "Damage Type",
    allDamageTypes: "All",
    resultsHeading: "Matching Skills",
    noResultsTitle: "No skills match the current filter combination.",
    noResultsHint:
      "Try clearing the damage type filter or searching across all skills.",
    searchAllSkillsButton: "Search all skills",
    resetFiltersButton: "Reset filters",
    currentSkillBadge: "Current",
    selectSkillAction: "Select",
    close: "Close",
  },
  storage: {
    saveErrorBanner:
      "Could not save changes to browser storage (localStorage may be full or disabled).",
    buildCreatedToast: "Build created.",
    buildDuplicatedToast: "Build duplicated.",
    buildDeletedToast: "Build deleted.",
    defaultSlotsCreatedToast: "Standard role slots added.",
    setupSkillAddedToastPrefix: "Added",
    setupSkillAddedToastSuffix: "to Setup / Generator.",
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
  macroBoard: {
    sectionTitle: "Makro-Rollen-Board",
    sectionSubtitle:
      "Ordne deine Skills klaren Rollen zu und finde passende Skills in 2–3 Klicks. Slots sind frei hinzufüg- und entfernbar.",
    skillsAssignedLabel: "Skills belegt",
    createDefaultSlotsButton: "Standard-5-Rollen anlegen",
    fillMissingRolesButton: "Fehlende Rollen ergänzen",
    emptyBoardHeading: "Entwirf deinen Gameplay-Loop",
    emptyBoardDescription:
      "Lege mit einem Klick alle 5 Standard-Rollen-Slots an oder wähle direkt einen Skill in einer Rolle unten.",
    addAndPickSkill: "+ Skill wählen",
    addEmptySlot: "+ Leerer Slot",
    emptyRoleHint: "Noch kein Slot in dieser Rolle.",
    emptySlotLabel: "Leerer Skill-Slot",
    chooseSkillButton: "+ Skill wählen",
    changeSkillButton: "Wechseln",
    clearSkillButton: "Leeren",
    removeSlotButton: "Entfernen",
    removeSlotAria: "Slot entfernen",
    roleSelectAria: "Rolle des Skill-Slots",
    optimizeSupportsButton: "Supports optimieren",
    supportsSummaryHeading: "Aktive Supports",
    noSupportsYet: "Noch keine Supports konfiguriert",
    supportsCountSuffix: "Supports",
    unknownSkillWarning: "Skill im aktuellen Datensatz nicht gefunden",
    spiritUnit: "Spirit",
    optimizeSupportsNoticePrefix: "Support-Workbench für",
    optimizeSupportsNoticeSuffix: "folgt in S4.1.",
  },
  comboOverview: {
    sectionTitle: "Kombo-Loop & Synergien",
    activeCombosBadgeSingular: "aktive Kombo",
    activeCombosBadgePlural: "aktive Kombos",
    missingSetupsBadgeSingular: "fehlendes Setup",
    missingSetupsBadgePlural: "fehlende Setups",
    allSetupsCoveredBadge: "Alle Setups abgedeckt",
    quietStateHint:
      "Noch keine Producer → Consumer-Verbindungen oder offenen Setup-Lücken erkannt. Ergänze Setup-/Payoff-Skills oder passende Supports für Live-Synergien.",
    activeLinksHeading: "Aktive Producer → Consumer-Verbindungen",
    selfComboBadge: "Eigen-Kombo",
    viaSupportPrefix: "über",
    missingSetupsHeading: "Offene Setup-Lücken",
    missingSetupPrefix: "Fehlendes Setup:",
    neededByLabel: "Benötigt von:",
    suggestedSkillsHeading: "Passende Setup-Skills (1-Klick in Setup übernehmen)",
    addSetupSkillTitlePrefix: "Zu Setup / Generator hinzufügen:",
    matchesProfileShort: "Profil",
    noSkillSuggestions: "Keine weiteren Setup-Skills für diese Mechanik verfügbar.",
    suggestedSupportsHeading: "Kompatible Supports (Info & Ziel-Slots)",
    fitsSlotsPrefix: "Passt in:",
    alreadyUsedBadge: "Im Build",
    lineageBadge: "Lineage",
    tierPrefix: "T",
    noSupportSuggestions:
      "Kein RPN-kompatibler Support fügt diese Mechanik deinen aktuellen Skills hinzu.",
    slotMechanicsHeading: "Kombo-Mechaniken",
    slotProducesPrefix: "Erzeugt",
    slotConsumesPrefix: "Nutzt",
    slotMissingPrefix: "Fehlt",
    slotSelfTarget: "Selbst",
    slotViaSupportSuffix: "Support",
  },
  skillPicker: {
    modalTitlePrefix: "Skill wählen ·",
    activeProfilePrefix: "Profil-Fokus:",
    noProfileTagsHint:
      "Keine Fokus-Tags aktiv – alle Archetypen gleichrangig angezeigt.",
    searchPlaceholder: "Skill suchen nach Name, Tag, Waffe oder Mechanik...",
    clearSearch: "Leeren",
    step1Heading: "1. Archetyp oder Form wählen",
    step1Hint:
      "Zum Build-Profil passende Optionen sind hervorgehoben. Alle anderen bleiben frei wählbar.",
    matchesProfileBadge: "Passt zum Profil",
    skillsCountSuffix: "Skills",
    backToArchetypes: "← Alle Archetypen",
    allSubforms: "Alle",
    damageTypeLabel: "Schadenstyp",
    allDamageTypes: "Alle",
    resultsHeading: "Passende Skills",
    noResultsTitle: "Keine Skills für diese Filterkombination gefunden.",
    noResultsHint:
      "Setze den Schadenstyp-Filter zurück oder suche über alle Skills.",
    searchAllSkillsButton: "In allen Skills suchen",
    resetFiltersButton: "Filter zurücksetzen",
    currentSkillBadge: "Aktiv",
    selectSkillAction: "Auswählen",
    close: "Schließen",
  },
  storage: {
    saveErrorBanner:
      "Änderungen konnten nicht im Browser-Speicher gesichert werden (localStorage evtl. voll oder blockiert).",
    buildCreatedToast: "Build angelegt.",
    buildDuplicatedToast: "Build dupliziert.",
    buildDeletedToast: "Build gelöscht.",
    defaultSlotsCreatedToast: "Standard-Rollen-Slots angelegt.",
    setupSkillAddedToastPrefix: "Übernommen:",
    setupSkillAddedToastSuffix: "in Setup / Generator.",
  },
};

export function getUiMessages(locale: SupportedLocale): UiMessages {
  return locale === "de" ? DE_MESSAGES : EN_MESSAGES;
}
