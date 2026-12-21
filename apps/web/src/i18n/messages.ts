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
  };
  readonly supportExplorer: {
    readonly backToMacroBoard: string;
    readonly workbenchBadge: string;
    readonly roleLabelPrefix: string;
    readonly switchSlotLabel: string;
    readonly defaultVariantName: string;
    readonly openGapsBannerPrefix: string;
    readonly openGapsBannerSuffix: string;
    readonly socketBarHeading: string;
    readonly socketLimitLabel: string;
    readonly socketsUsedSuffix: string;
    readonly clearAllSocketsButton: string;
    readonly emptySocketSlotLabel: string;
    readonly removeSocketedAriaPrefix: string;
    readonly overSocketLimitWarning: string;
    readonly combinedManaLabel: string;
    readonly searchPlaceholder: string;
    readonly clearSearch: string;
    readonly compatibleSummarySupports: string;
    readonly compatibleSummaryFamilies: string;
    readonly lineageFilterLabel: string;
    readonly lineageExclude: string;
    readonly lineageInclude: string;
    readonly lineageOnly: string;
    readonly lineageHiddenCountSuffix: string;
    readonly lineageBeginnerHintTitle: string;
    readonly lineageBeginnerHint: string;
    readonly tierFilterLabel: string;
    readonly allTiersLabel: string;
    readonly tierPrefix: string;
    readonly includeUntieredLabel: string;
    readonly untieredBeginnerHintTitle: string;
    readonly untieredBeginnerHint: string;
    readonly categoryRecommended: string;
    readonly categoryDamage: string;
    readonly categoryClearAoe: string;
    readonly categoryControlSynergy: string;
    readonly categoryUtilityDefense: string;
    readonly stageSelectorLabel: string;
    readonly manaCostPrefix: string;
    readonly manaNoPenalty: string;
    readonly tierUntieredBadge: string;
    readonly lineageBadge: string;
    readonly curatedBadge: string;
    readonly fillsGapBadgePrefix: string;
    readonly addsProducesPrefix: string;
    readonly coreEffectsHeading: string;
    readonly tradeoffsHeading: string;
    readonly curatedNoteHeading: string;
    readonly usedInOtherSlotPrefix: string;
    readonly usedInOtherSlotFamilyNote: string;
    readonly socketedBadge: string;
    readonly socketButton: string;
    readonly unsocketButton: string;
    readonly switchStageButtonPrefix: string;
    readonly socketLimitFullButton: string;
    readonly conflictWithSocketedPrefix: string;
    readonly noResultsTitle: string;
    readonly noResultsHint: string;
    readonly matchesInOtherCategoriesPrefix: string;
    readonly resetFiltersButton: string;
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
  },
  supportExplorer: {
    backToMacroBoard: "← Back to Macro Board",
    workbenchBadge: "Micro Workbench · Support Explorer",
    roleLabelPrefix: "Role:",
    switchSlotLabel: "Skill Slot",
    defaultVariantName: "Default",
    openGapsBannerPrefix: "Open build combo gaps:",
    openGapsBannerSuffix:
      "— compatible supports that cover these mechanics are highlighted at the top of Recommended.",
    socketBarHeading: "Socketed Supports",
    socketLimitLabel: "Socket Limit",
    socketsUsedSuffix: "sockets used",
    clearAllSocketsButton: "Clear all",
    emptySocketSlotLabel: "Open Support Socket",
    removeSocketedAriaPrefix: "Remove support",
    overSocketLimitWarning:
      "More supports are currently socketed than your selected socket limit. Remove a support or raise the limit to socket additional gems.",
    combinedManaLabel: "Combined Mana Multiplier",
    searchPlaceholder:
      "Search compatible supports by name, tag, effect, or feel note...",
    clearSearch: "Clear",
    compatibleSummarySupports: "compatible supports",
    compatibleSummaryFamilies: "gem families",
    lineageFilterLabel: "Lineage Supports",
    lineageExclude: "Hidden",
    lineageInclude: "Include All",
    lineageOnly: "Only Lineage",
    lineageHiddenCountSuffix: "hidden",
    lineageBeginnerHintTitle: "What are Lineage Supports?",
    lineageBeginnerHint:
      "Specialized endgame supports that are not available early in the campaign. Hidden by default so beginners only see accessible supports.",
    tierFilterLabel: "Support Tier",
    allTiersLabel: "All Tiers",
    tierPrefix: "Tier",
    includeUntieredLabel: "Include untiered supports (Tier 0)",
    untieredBeginnerHintTitle: "Untiered Supports:",
    untieredBeginnerHint:
      "Some regular supports (e.g. Armour Break, Ruthless) have no explicit tier in PoB2 data. Use this switch to include or exclude them when filtering by tier.",
    categoryRecommended: "Recommended for Role",
    categoryDamage: "Damage",
    categoryClearAoe: "Clear / AoE",
    categoryControlSynergy: "Control & Synergy",
    categoryUtilityDefense: "Comfort & Defense",
    stageSelectorLabel: "Gem Stage",
    manaCostPrefix: "Mana",
    manaNoPenalty: "100% Mana (No penalty)",
    tierUntieredBadge: "No Tier",
    lineageBadge: "Lineage",
    curatedBadge: "Curated Feel",
    fillsGapBadgePrefix: "Closes Build Gap:",
    addsProducesPrefix: "Adds:",
    coreEffectsHeading: "Core Effects",
    tradeoffsHeading: "Trade-offs & Restrictions",
    curatedNoteHeading: "Playstyle & Feel Note",
    usedInOtherSlotPrefix: "Already used in:",
    usedInOtherSlotFamilyNote: "same gem family",
    socketedBadge: "Socketed",
    socketButton: "+ Socket",
    unsocketButton: "Remove",
    switchStageButtonPrefix: "Switch to",
    socketLimitFullButton: "Socket Limit Full",
    conflictWithSocketedPrefix: "Conflicts with:",
    noResultsTitle: "No compatible supports match the current view.",
    noResultsHint:
      "Try another category, clear the search query, or broaden your Lineage / Tier filters.",
    matchesInOtherCategoriesPrefix: "Matches in other categories:",
    resetFiltersButton: "Reset filters",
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
  },
  supportExplorer: {
    backToMacroBoard: "← Zurück zum Makro-Board",
    workbenchBadge: "Mikro-Workbench · Support-Explorer",
    roleLabelPrefix: "Rolle:",
    switchSlotLabel: "Skill-Slot",
    defaultVariantName: "Standard",
    openGapsBannerPrefix: "Offene Kombo-Lücken im Build:",
    openGapsBannerSuffix:
      "– kompatible Supports, die diese Mechaniken liefern, stehen oben unter Empfohlen.",
    socketBarHeading: "Gesockelte Supports",
    socketLimitLabel: "Socket-Limit",
    socketsUsedSuffix: "Sockets belegt",
    clearAllSocketsButton: "Alle entfernen",
    emptySocketSlotLabel: "Freier Support-Socket",
    removeSocketedAriaPrefix: "Support entfernen",
    overSocketLimitWarning:
      "Es sind aktuell mehr Supports gesockelt als dein gewähltes Socket-Limit erlaubt. Entferne Supports oder erhöhe das Limit, um weitere zu sockeln.",
    combinedManaLabel: "Mana-Multiplikator gesamt",
    searchPlaceholder:
      "Kompatible Supports suchen (Name, Tag, Effekt, Spielgefühl-Notiz)...",
    clearSearch: "Leeren",
    compatibleSummarySupports: "kompatible Supports",
    compatibleSummaryFamilies: "Gem-Familien",
    lineageFilterLabel: "Lineage-Supports",
    lineageExclude: "Ausgeblendet",
    lineageInclude: "Alle anzeigen",
    lineageOnly: "Nur Lineage",
    lineageHiddenCountSuffix: "ausgeblendet",
    lineageBeginnerHintTitle: "Was sind Lineage-Supports?",
    lineageBeginnerHint:
      "Spezielle Endgame-Supports, die zu Spielbeginn nicht verfügbar sind – deshalb für Einsteiger standardmäßig ausgeblendet.",
    tierFilterLabel: "Support-Tier",
    allTiersLabel: "Alle Tiers",
    tierPrefix: "Tier",
    includeUntieredLabel: "Supports ohne Tier (Tier 0) einbeziehen",
    untieredBeginnerHintTitle: "Ohne Tier (Tier 0):",
    untieredBeginnerHint:
      "Einzelne reguläre Supports (z. B. Armour Break, Ruthless) besitzen in den PoB2-Daten kein explizites Tier und lassen sich bei aktivem Tier-Filter hier gezielt ein- oder ausschließen.",
    categoryRecommended: "Empfohlen für Rolle",
    categoryDamage: "Schaden",
    categoryClearAoe: "Clear / AoE",
    categoryControlSynergy: "Kontrolle & Synergie",
    categoryUtilityDefense: "Komfort & Defensive",
    stageSelectorLabel: "Gem-Stufe",
    manaCostPrefix: "Mana",
    manaNoPenalty: "100 % Mana (kein Aufschlag)",
    tierUntieredBadge: "Ohne Tier",
    lineageBadge: "Lineage",
    curatedBadge: "Spielgefühl",
    fillsGapBadgePrefix: "Schließt Kombo-Lücke:",
    addsProducesPrefix: "Liefert:",
    coreEffectsHeading: "Kernwirkung",
    tradeoffsHeading: "Trade-offs & Nachteile",
    curatedNoteHeading: "Spielgefühl & Hinweis",
    usedInOtherSlotPrefix: "Bereits genutzt in:",
    usedInOtherSlotFamilyNote: "gleiche Gem-Familie",
    socketedBadge: "Gesockelt",
    socketButton: "+ Sockeln",
    unsocketButton: "Entfernen",
    switchStageButtonPrefix: "Wechseln auf",
    socketLimitFullButton: "Socket-Limit voll",
    conflictWithSocketedPrefix: "Konflikt mit:",
    noResultsTitle: "Keine kompatiblen Supports für diese Ansicht gefunden.",
    noResultsHint:
      "Wechsle die Kategorie, leere die Suche oder passe die Lineage- bzw. Tier-Filter an.",
    matchesInOtherCategoriesPrefix: "Treffer in anderen Kategorien:",
    resetFiltersButton: "Filter zurücksetzen",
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
