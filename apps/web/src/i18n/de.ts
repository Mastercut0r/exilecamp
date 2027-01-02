import { getKillExplosionText } from "./kill-explosion";
import type { UiMessages } from "./types";

export const DE_MESSAGES: UiMessages = {
  appSubtitle: "Build-Planer für Path of Exile 2",
  header: {
    buildSelectorLabel: "Aktives Build",
    buildSelectorPlaceholder: "Build auswählen",
    newBuild: "Neues Build",
    importExport: "Import / Export",
    importOnly: "Importieren",
    languageLabel: "Sprache",
    menuTitle: "Menü",
    openMenu: "Menü öffnen",
    closeMenu: "Menü schließen",
    moveToTop: "Oben anzeigen",
    moveToSide: "Links einklappen",
  },
  navigation: {
    ariaLabel: "Build-Workspace-Navigation",
    tabProfile: "Build-Profil",
    tabMacro: "Makro-Board",
    tabCombos: "Kombo-Loop",
    tabSupports: "Support-Labor",
    tabTree: "Passiver Baum",
    profileTagsSingular: "Tag",
    profileTagsPlural: "Tags",
    editProfileButton: "Build-Profil bearbeiten",
    treeMarkedSuffix: "gemerkt",
    treeNodesSuffix: "Nodes",
    pulseGapsSingular: "Setup-Lücke",
    pulseGapsPlural: "Setup-Lücken",
    pulseGapsTitle:
      "Mindestens ein Skill benötigt eine Mechanik (z. B. Einfrieren oder Rüstungsbruch), die dein Build noch nicht erzeugt. Klick öffnet den Kombo-Loop.",
    pulseCombosSingular: "aktive Synergie",
    pulseCombosPlural: "aktive Synergien",
    pulseOptionalSingular: "optional",
    pulseOptionalPlural: "optional",
    pulseHealthyTooltip:
      "Alle Kern-Setups in deinem Build sind abgedeckt (0 offene Setup-Lücken).",
    quickProfileTitle:
      "Aktuelle Klasse und aktive Fokus-Tags. Klick öffnet das Build-Profil.",
    shortcutHintPrefix: "Taste",
    tooltipProfileDesc:
      "Build-Name, Klasse, Aszendenz und Fokus-Tags verwalten, um Vorschläge vorzusortieren.",
    tooltipProfileNoTags: "Noch keine Fokus-Tags gewählt",
    tooltipMacroDesc:
      "Aktive Skills & Wille-Stärkungen frei zusammenstellen, Support-Fokus wählen und aktive Supports überblicken.",
    tooltipMacroSkillsSingular: "Skill zugewiesen",
    tooltipMacroSkillsPlural: "Skills zugewiesen",
    tooltipMacroNoSkills: "Noch keine Skills zugewiesen",
    tooltipCombosDesc:
      "Aktiven Kombo-Loop sehen, offene Setup-Lücken schließen, optionale Synergien prüfen und aktive Effekte überblicken.",
    tooltipCombosEmpty: "Weise zuerst im Makro-Board Skills zu",
    tooltipCombosNoneDetected: "Noch keine aktiven Synergien oder Setup-Lücken erkannt",
    tooltipSupportsDesc:
      "Kompatible Support-Gems entdecken, 2–5 Sockets bestücken und bis zu 3 Varianten vergleichen.",
    tooltipSupportsActivePrefix: "Gewählter Skill:",
    tooltipSupportsSocketsSuffix: "Supports gesockelt",
    tooltipSupportsEmpty: "Weise zuerst im Makro-Board einen Skill zu",
    tooltipTreeDesc:
      "Notables entdecken, die deine Skills stützen und dich am Leben halten, und auf die Merkliste setzen.",
    supportLabEmptyTitle: "Noch kein aktiver Skill ausgewählt",
    supportLabEmptyDescription:
      "Weise im Makro-Board mindestens einen aktiven Skill zu, um kompatible Support-Gems zu entdecken, 2–5 Sockets zu bestücken und Varianten zu vergleichen.",
    supportLabEmptyCta: "Zum Makro-Board",
  },
  passiveNotable: {
    keystoneLabel: "Keystone",
    drawbackLabel: "Nachteil",
    reasonHeading: "Warum passt das?",
    conditionMet: "Bedingung erfüllt",
    conditionSituational: "Situativ",
    conditionMissing: "Bedingung nicht erfüllt",
  },
  startscreen: {
    badge: "Lokal gespeichert · Kein Konto nötig",
    heading: "Willkommen im Exile Camp",
    description:
      "Plane dein Build für Path of Exile 2. Wähle eine Klasse oder importiere ein bestehendes Build aus Path of Building 2 oder als JSON.",
    createCardTitle: "Erstes Build anlegen",
    createCardSubtitle: "Wähle Name, Klasse und optional eine Aszendenz.",
    orImportTitle: "Schon ein Build vorhanden?",
    orImportDescription:
      "Übernimm deinen Charakter mit einem Export-Code aus Path of Building 2 oder importiere einen zuvor exportierten Build-Plan (JSON, Schema v1), um direkt weiterzuarbeiten.",
    openImportButton: "Build-JSON importieren",
  },
  createForm: {
    modalTitle: "Neues Build anlegen",
    nameLabel: "Build-Name",
    namePlaceholder: "z. B. Frost-Wolf-Druide",
    nameRequiredError: "Bitte gib einen Build-Namen ein.",
    classLabel: "Klasse",
    ascendancyLabel: "Aszendenz (optional)",
    ascendancyNone: "Später entscheiden",
    ascendancyHint:
      "Du musst dich noch nicht festlegen. Im Tab „Passiver Baum“ kannst du die Aszendenzen deiner Klasse vergleichen, am besten mit gewählten Skills.",
    submitCreate: "Build anlegen",
    cancel: "Abbrechen",
  },
  profile: {
    searchHint: "Deine Ziele heben passende Skills hervor. Du kannst ohne Ziele starten und sie später ändern.",
    orientation: {
      open: "Noch offen",
      focused: "Klarer Schwerpunkt",
      balanced: "Mehrere Schwerpunkte",
      scattered: "Mehrere Schwerpunkte",
      overloaded: "Mehrere Schwerpunkte",
      extreme: "Mehrere Schwerpunkte",
    },
    coach: {
      show: "Alternativen anzeigen",
      one: "Änderung ansehen",
      keep: "Trotzdem beibehalten",
      open: "Coach erneut öffnen",
      apply: "Empfehlung übernehmen",
      undo: "Rückgängig",
      done: "Profil geändert",
      secondaryProjectileMelee: (skillName, hasFrozenFragments) =>
        hasFrozenFragments
          ? `${skillName} ist ein Nahkampfangriff. Eisfragmente bei Treffern gegen eingefrorene Gegner machen ihn nicht zum primären Fernkampfangriff.`
          : `${skillName} ist ein Nahkampfangriff. Sekundäre Projektile machen ihn nicht zum primären Fernkampfangriff.`,
      noDirectCatalogDamage: (archetypeLabel, damageLabel) =>
        `Im Katalog fehlt ein direkter ${archetypeLabel}-Skill für ${damageLabel}. Prüfe Ausrüstung oder Umwandlung.`,
      source: "Prüfe, welcher Skill oder Support den Effekt tatsächlich auslöst.",
      KEEP_IDENTITY: "Identität behalten und die übrigen Ziele darauf abstimmen",
      SWITCH_IDENTITY: "Identität für einen passenden Skill wechseln",
      ADD_DAMAGE: "Passende Schadensart ergänzen",
      REDUCE_SPREAD: "Auf weniger Ziele konzentrieren",
      add: "Dazu",
      remove: "Weg",
    },
    overview: {
      mechanics: "Mechanische Plausibilität",
      focus: "Offensiver Fokus",
      treeSource: "Im importierten Baum",
      ascendancySource: "Geplante Aszendenz",
      trigger: {
        regeneration: "Dein Rausch regeneriert sich von selbst.",
        melee: "Nahkampftreffer erzeugen Rausch.",
        ignite: "Du erhältst Rausch, wenn dein Treffer ein Ziel entzündet.",
        totem: "Du erhältst Rausch, wenn du ein Totem beschwörst.",
        bleed: "Du erhältst Rausch, wenn du einen blutenden Gegner tötest.",
        hit: "Du erhältst Rausch, wenn dich ein Gegner trifft.",
        lifeFlask: "Du erhältst Rausch, wenn du ein Lebensfläschchen benutzt.",
        axe: "Nahkampftreffer mit Äxten erzeugen Rausch.",
        frenzy: "Nahkampftreffer erzeugen Rausch, wenn du kürzlich eine Raserei-Ladung verbraucht hast.",
        buriedBlade: "Nahkampftreffer erzeugen Rausch, während eine vergrabene Klinge in deiner Präsenz ist.",
        stun: "Eine schwere Betäubung eines seltenen oder einzigartigen Gegners gewährt eine Widerstands-Ladung.",
        deflect: "Du wendest einen Treffer ab und erhältst eine Raserei-Ladung, wenn du kürzlich keinen abgewendet hast.",
        infusion: "Der Verbrauch einer elementaren Infusion gewährt eine Energie-Ladung.",
      },
      typical: "Typische Quelle",
      active: "Aktiver Build",
      option: "Katalogoption",
      plausibility: { open: "Noch offen", supported: "Plausibel", conditional: "Bedingt plausibel", low: "Geringe Plausibilität", contradictory: "Stark widersprüchlich", strong: "Sehr plausibel" },
      spread: { open: "Noch offen", focused: "Fokussiert", balanced: "Ausgewogen", scattered: "Verstreut", overloaded: "Überladen", extreme: "Extrem überladen" },
      findings: {
        COMPLEMENTARY_STYLE: "Kein Skill im Katalog verbindet diesen Kampfstil direkt mit dem Archetyp. Ein separates Setup ist möglich, die Verbindung bleibt offen.",
        INDIRECT_EXPOSURE: "Nur indirekt als Setup. Frost Bomb verursacht elementare Anfälligkeit für den Folgeangriff.",
        ARCHETYPE_COMBAT_STYLE_UNSUPPORTED: "Kein Skill dieses Archetyps im Katalog nutzt diesen Kampfstil.",
        ARCHETYPE_DAMAGE_UNSUPPORTED: "Kein Skill dieses Archetyps im Katalog passt direkt zum Schadenstyp.",
        COMBAT_STYLE_DAMAGE_UNSUPPORTED: "Kein direkter Skill-Treffer für Kampfstil und Schadenstyp.",
        MECHANIC_SOURCE_UNRESOLVED: "Deine Auswahl lässt keine klare Quelle für diesen Effekt erkennen.",
        NO_SINGLE_COMBINED_PRIMARY_SKILL: "Kein einzelner Skill deckt alle drei Ziele ab.",
        MULTI_SLOT_SPLIT_PROFILE: "Deine Ziele verteilen sich auf mehrere Skills.",
        MECHANIC_EXPLICIT_SOURCE_REQUIRED: "Du brauchst noch eine Möglichkeit, den Effekt auszulösen, etwa eine Chance darauf.",
        MECHANIC_CONSUMER_WITHOUT_ACTIVE_PRODUCER: "Ein Skill nutzt den Effekt, aber eine aktive Quelle fehlt.",
        INSUFFICIENT_CATALOG_DATA: "Für diese Prüfung fehlen Skill-Daten.",
        MISSING_PROFILE_RULE: "Für diesen Effekt fehlt eine Regel.",
        ARCHETYPE_COMBAT_STYLE_SUPPORTED: "Ein Skill passt zum Kampfstil.",
        ARCHETYPE_DAMAGE_SUPPORTED: "Ein Skill passt zum Schadenstyp.",
        COMBAT_STYLE_DAMAGE_SUPPORTED: "Ein Skill verbindet Kampfstil und Schadenstyp.",
        COMBINED_PRIMARY_SKILL_SUPPORTED: "Ein Skill deckt alle drei Ziele ab.",
        MECHANIC_SOURCE_SUPPORTED: "Eine passende Quelle kann den Effekt auslösen.",
        MECHANIC_ACTIVE_ALTERNATIVE_SOURCE: "Dein Build bietet eine alternative Quelle.",
        MULTI_SLOT_SYNERGY_SUPPORTED: "Deine Skills erzeugen und nutzen diesen Effekt gemeinsam.",
      },
    },
    sectionTitle: "Build-Profil",
    savedLocallyBadge: "Lokal gespeichert",
    notSavedBadge: "Nicht gespeichert",
    schemaLabel: "Schema",
    buildNameLabel: "Build-Name",
    classLabel: "Klasse",
    ascendancyLabel: "Aszendenz",
    ascendancyNone: "Später entscheiden",
    ascendancyHint:
      "Du musst dich noch nicht festlegen. Im Tab „Passiver Baum“ kannst du die Aszendenzen deiner Klasse vergleichen, am besten mit gewählten Skills.",
    ascendancyHintAction: "Aszendenzen vergleichen",
    ascendancyChosenHint:
      "Im Tab „Passiver Baum“ planst du, wofür du deine 8 Aszendenzpunkte nutzt.",
    ascendancyChosenAction: "Punkte planen",
    duplicateBuild: "Duplizieren",
    exportJson: "JSON exportieren",
    deleteBuild: "Löschen",
    deleteConfirmPrompt: "Dieses Build dauerhaft aus dem lokalen Speicher löschen?",
    deleteConfirmAction: "Ja, löschen",
    cancel: "Abbrechen",
    pickerHeading: "Build-Ziele",
    empty: "Offen",
    reset: "Bereich zurücksetzen",
    clearAllTags: "Alle Tags entfernen",
    next: "Weiter",
    back: "Zurück zur Identität",
    primaryIdentity: "Hauptidentität",
    primaryDamage: "Hauptschaden",
    derived: "Vorschlag",
    explicit: "Deine Wahl",
    removeTagAriaPrefix: "Tag entfernen",
    customTagBadge: "Importierte eigene Tags",
    guide: {
      identity: {
        question: "Wie möchtest du kämpfen?",
        hint: "Eine Gestalt wie Werwolf reicht für den Einstieg. Einen Kampfstil kannst du ergänzen.",
      },
      damage: {
        question: "Welche Schadensarten willst du nutzen?",
        hint: "Wähle eine oder mehrere Schadensarten oder lass die Frage bis zur Skillwahl offen.",
      },
      synergy: {
        question: "Welche Effekte sollen zusammenspielen?",
        hint: "Wähle zum Beispiel Einfrieren, wenn du Gegner mit Kälteschaden einfrieren willst. Ergänze passende Eigenschaften deiner Fertigkeiten.",
      },
      defense: {
        question: "Wie überstehst du Treffer?",
        hint: "Beginne mit Leben oder Energieschild. Du kannst Rüstung, Ausweichen oder weitere Schutzmechaniken ergänzen.",
      },
    },
  },
  importExport: {
    modalTitle: "Builds importieren & exportieren",
    tabImport: "JSON importieren",
    tabExport: "JSON exportieren",
    exportHint:
      "Versioniertes JSON (Schema v1) mit Build-Profil, Fokus-Tags und Skill-Konfiguration.",
    downloadButton: ".json herunterladen",
    copyButton: "JSON kopieren",
    copiedFeedback: "Kopiert!",
    copyError:
      "Kein Zugriff auf die Zwischenablage. Das JSON unten ist markiert: Kopiere es von Hand oder lade die Datei herunter.",
    noActiveBuildToExport: "Lege zuerst ein Build an oder wähle eines aus.",
    importHint:
      "Lade eine .json-Datei mit einem Build oder eine Rohdaten-Sicherung mit mehreren Builds hoch oder füge JSON unten ein. Ungültige Daten werden sicher abgefangen.",
    uploadFileButton: ".json-Datei wählen",
    pasteLabel: "Oder Build-JSON einfügen",
    pastePlaceholder: '{\n  "schemaVersion": 1,\n  "id": "...",\n  ...\n}',
    importButton: "Build importieren",
    errorHeading: "Build-JSON konnte nicht importiert werden:",
    fileReadError: "Die ausgewählte Datei konnte nicht gelesen werden.",
    importSuccessToast: (count) =>
      count === 1
        ? "Build erfolgreich importiert."
        : `${count} Builds erfolgreich importiert.`,
    backupImported: (count) =>
      count === 1 ? "1 Build importiert" : `${count} Builds importiert`,
    backupPresentTitle: "Schon im Planer",
    backupPresentHint:
      "Diese Builds sind mit gleichem Inhalt schon da und wurden nicht noch einmal angelegt.",
    backupProblems: "Nicht übernommen",
    backupEmpty: "Die Datei enthält keine Builds.",
    backupBuildPosition: (position) => `Build Nr. ${position}`,
    backupLines: (lines, count) =>
      `${count === 1 ? "Zeile" : "Zeilen"} ${lines}`,
    backupWholeLine: "Gespeicherte Builds",
    backupImportedInstead: (line) =>
      `Im Planer steht stattdessen die lesbare Version aus Zeile ${line}.`,
    backupOlderTitle: "Ältere Versionen mit anderem Inhalt",
    backupOlderHint:
      "Diese Builds stehen mehrfach in der Datei. Im Planer steht jetzt die neueste lesbare Version. Die älteren kannst du als eigene Builds hinzufügen.",
    backupAddOlder: (count) =>
      count === 1
        ? "Ältere Version hinzufügen"
        : `${count} ältere Versionen hinzufügen`,
    backupOlderAdded: "Die älteren Versionen wurden hinzugefügt.",
    close: "Schließen",
  },
  errorView: {
    appTitle: "Der Planer konnte nicht angezeigt werden",
    appDescription:
      "Ein unerwarteter Fehler ist aufgetreten. Lade die Seite neu. Kommt der Fehler wieder, exportiere deine Builds, damit du eine Kopie hast.",
    tabTitle: "Dieser Tab konnte nicht angezeigt werden",
    tabDescription:
      "Hier ist ein unerwarteter Fehler aufgetreten. Du kannst die anderen Tabs weiter nutzen oder die Seite neu laden.",
    reloadButton: "Neu laden",
    exportButton: "Builds exportieren",
    exportHint:
      "Der Export enthält alle Builds in einer Datei, genau so, wie sie in diesem Browser gespeichert sind.",
    exportStarted: "Download gestartet:",
    exportEmpty: "In diesem Browser sind keine Builds gespeichert.",
    exportFailed:
      "Die Builds konnten nicht exportiert werden. Vielleicht blockiert der Browser den Speicher oder Downloads.",
    technicalDetails: "Technische Details:",
  },
  macroBoard: {
    sectionTitle: "Makro-Board",
    sectionSubtitle:
      "Füge aktive Skills und dauerhafte Wille-Stärkungen frei hinzu – jeder Skill wird automatisch einsortiert und erhält einen anpassbaren Support-Fokus.",
    skillsCountSingular: "Skill",
    skillsCountPlural: "Skills",
    activeCountSuffix: "Aktiv",
    spiritCountSuffix: "Wille",
    addSkillButton: "+ Skill hinzufügen",
    addSpiritSkillButton: "+ Wille-Skill",
    spiritReservedSuffix: "Wille reserviert",
    ascendancyHint:
      "Du hast noch keine Aszendenz gewählt. Du kannst jetzt vergleichen, was die Aszendenzen deiner Klasse für diese Skills tun.",
    ascendancyHintAction: "Aszendenzen vergleichen",
    emptyActiveTitle: "Noch keine aktiven Skills hinzugefügt",
    emptyActiveDescription:
      "Füge Angriffe, Zauber, Kriegsschreie, Male oder Utility-Skills direkt hinzu, um deinen Kampf-Loop aufzubauen.",
    emptySpiritTitle: "Noch keine Wille-Stärkungen oder dauerhaften Skills",
    emptySpiritDescription:
      "Füge Herolde, Auren, Trigger oder Gefährten hinzu – der reservierte Wille wird automatisch summiert.",
    emptySlotLabel: "Leerer Skill-Slot",
    chooseSkillButton: "+ Skill wählen",
    changeSkillButton: "Wechseln",
    removeSlotButton: "Entfernen",
    removeSlotAria: "Skill entfernen",
    focusLabel: "Fokus",
    focusSelectAria: "Support-Fokus für diesen Skill",
    optimizeSupportsButton: "Supports optimieren",
    supportsSummaryHeading: "Aktive Supports",
    noSupportsYet: "Noch keine Supports konfiguriert",
    supportsCountSuffix: "Supports",
    variantsCountSingular: "Variante",
    variantsCountPlural: "Varianten",
    activeVariantPrefix: "Aktiv:",
    unknownSkillWarning: "Skill im aktuellen Datensatz nicht gefunden",
    grantedByAscendancy: "Von der Aszendenz gewährt",
    ungrantedSkill: "Aus der Aszendenz übernommen. Kein geplanter Knoten gewährt diesen Skill mehr.",
    ungrantedSkillAction: "Aszendenzpunkte ansehen",
    spiritUnit: "Wille",
    radarToggleOpen: "Support-Profil",
    radarToggleClose: "Support-Profil ausblenden",
  },
  buildSupportOverview: {
    sectionTitle: "Build-weite Support-Übersicht",
    activeSupportsCountSuffix: "aktive Supports",
    skillsWithSupportsSuffix: "Skills bestückt",
    noConflictsBadge: "Keine doppelten Supports",
    duplicateNoticeSingular: "Mehrfachbelegung erkannt",
    duplicateNoticePlural: "Mehrfachbelegungen erkannt",
    sameFamilyTag: "Gleiche Gem-Familie",
    exactDuplicateTag: "In mehreren Skills aktiv",
    emptyHint:
      "Noch keine Supports aktiv gesockelt. Öffne einen Skill im Support-Explorer, um Varianten zu bauen und zu vergleichen.",
  },
  variantComparison: {
    sectionTitle: "Side-by-Side Varianten-Vergleich",
    sectionSubtitle:
      "Lege bis zu 3 benannte Support-Varianten an oder dupliziere sie und wäge Schadens-Faktor, Spielgefühl, AoE/Clear, Synergien und Mana-Kosten direkt gegeneinander ab.",
    maxVariantsBadgeSuffix: "Varianten",
    newVariantButton: "+ Neue Variante",
    newVariantPlaceholder: 'z. B. „Smooth Clear“ oder „Boss Burst“',
    newVariantCreateAction: "Anlegen",
    duplicateVariantButton: "Duplizieren",
    renameVariantButton: "Umbenennen",
    renameSaveButton: "Speichern",
    deleteVariantButton: "Löschen",
    activeInMacroBadge: "Aktiv im Makro-Board",
    macroActiveShortBadge: "Makro aktiv",
    macroUseShortButton: "Für Makro",
    editingBadge: "In Bearbeitung",
    selectVariantToEditAriaPrefix: "Supports bearbeiten für Variante",
    adoptAsActiveButton: "Als aktiv übernehmen",
    emptyVariantsHint:
      "Sockle unten Supports ein oder lege deine erste benannte Variante (z. B. Smooth Clear) an, um Varianten zu vergleichen.",
    singleVariantCompareHint:
      "Dupliziere diese Variante oder lege eine zweite an, um Deltas direkt nebeneinander zu vergleichen.",
    limitReachedHint:
      "Maximal 3 Vergleichs-Varianten pro Skill erreicht.",
    noSupportsInVariant: "Noch keine Supports gesockelt",
    dimDamageConditionalHint: "Enthält bedingte Boni",
    dimDamageWhyToggleOpen: "Warum dieser Faktor?",
    detailsToggleOpen: "Details & Aufschlüsselung",
    detailsToggleClose: "Details ausblenden",
    detailsFeelNotesHeading: "Spielgefühl & Hinweise",
    detailsTradeoffsHeading: "Trade-offs & Einschränkungen",
    dimDamageHitLabel: "Treffer-Schaden",
    dimDamageSpeedLabel: "Tempo",
    dimDamageQualitativeHeading: "Qualitative Skalierung (ungewichtet)",
    dimDamageShare: (percent) => `wirkt auf ${percent} % des Schadens`,
    dimControlClosesGapBadge: "Schließt Lücke",
    // "5 s Abklingzeit/Intervall" says it already.
    dimCostsCooldownPrefix: "",
    dimCostsBuildConflictHeading: "Bereits in anderem Slot aktiv:",
    dimCostsBuildConflictExact: "exakt doppelt",
    dimCostsBuildConflictFamily: "gleiche Familie",
    presetNames: ["Smooth Clear", "Boss Burst", "Kontrolle / Setup"],
  },
  supportExplorer: {
    backToMacroBoard: "← Zurück zum Makro-Board",
    workbenchBadge: "Mikro-Workbench · Support-Explorer",
    roleLabelPrefix: "Fokus:",
    focusControlLabel: "Support-Fokus",
    focusSwitcherAria: "Support-Fokus für diesen Skill umschalten",
    defaultFocusOptionSuffix: "Standard-Vorschlag",
    defaultFocusActiveHint: "Standard-Vorschlag",
    defaultFocusPrefix: "Standard-Vorschlag:",
    resetFocusButton: "Zurücksetzen",
    spiritSkillBadge: "Wille-Skill",
    switchSlotLabel: "Skill-Slot",
    defaultVariantName: "Standard",
    editingVariantContextLabel: "Bestücke Variante",
    editingVariantEmptyHint:
      "Beim ersten Sockeln wird automatisch die Standard-Variante angelegt.",
    openGapsBannerPrefix: "Offene Kombo-Lücken im Build:",
    openGapsBannerSuffix:
      "– kompatible Supports, die diese Mechaniken liefern, stehen oben unter Empfohlen.",
    socketBarHeading: "Gesockelte Supports",
    socketLimitLabel: "Socket-Limit",
    socketsUsedSuffix: "Sockets belegt",
    clearAllSocketsButton: "Alle entfernen",
    emptySocketSlotLabel: "Freier Support-Socket",
    overSocketLimitWarning:
      "Es sind aktuell mehr Supports gesockelt als dein gewähltes Socket-Limit erlaubt. Entferne Supports oder erhöhe das Limit, um weitere zu sockeln.",
    combinedManaLabel: "Mana-Multiplikator gesamt",
    searchPlaceholder:
      "Kompatible Supports suchen (Name, Tag, Effekt, Spielgefühl-Notiz)...",
    clearSearch: "Leeren",
    desiredEffectsLabel: "Gewünschte Wirkung",
    clearDesiredEffectsButton: "Wirkungen leeren",
    moreFiltersLabel: "Weitere Filter",
    moreFiltersShowAria: "Weitere Filter einblenden (Tier und Abstammung)",
    moreFiltersHideAria: "Weitere Filter ausblenden (Tier und Abstammung)",
    moreFiltersUntieredOffBadge: "Ohne Tier aus",
    resetMoreFiltersButton: "Zurücksetzen",
    resetAllFiltersButton: "Alle Filter zurücksetzen",
    compatibleSummarySupports: "kompatible Supports",
    compatibleSummaryFamilies: "Gem-Familien",
    lineageFilterLabel: "Abstammungs-Supports",
    lineageExclude: "Ausgeblendet",
    lineageInclude: "Alle anzeigen",
    lineageOnly: "Nur Abstammung",
    lineageHiddenCountSuffix: "ausgeblendet",
    lineageBeginnerHintTitle: "Was sind Abstammungs-Supports?",
    lineageBeginnerHint:
      "Spezielle Endgame-Supports, die zu Spielbeginn nicht verfügbar sind – deshalb für Einsteiger standardmäßig ausgeblendet.",
    tierFilterLabel: "Support-Tier",
    allTiersLabel: "Alle Tiers",
    tierPrefix: "Tier",
    includeUntieredLabel: "Supports ohne Tier (Tier 0) einbeziehen",
    untieredBeginnerHintTitle: "Ohne Tier (Tier 0):",
    untieredBeginnerHint:
      "Einzelne reguläre Supports (z. B. Armour Break, Ruthless) besitzen in den PoB2-Daten kein explizites Tier und lassen sich bei aktivem Tier-Filter hier gezielt ein- oder ausschließen.",
    categoryAllMatches: "Alle Treffer",
    categoryRecommended: "Empfohlen für Fokus",
    categoryDamage: "Schaden",
    categoryClearAoe: "Clear / AoE",
    categoryControlSynergy: "Kontrolle & Synergie",
    categoryUtilityDefense: "Komfort & Defensive",
    stageSelectorLabel: "Gem-Stufe",
    manaCostPrefix: "Mana",
    manaNoPenalty: "100 % Mana (kein Aufschlag)",
    tierUntieredBadge: "Ohne Tier",
    lineageBadge: "Abstammung",
    matchesProfileBadgePrefix: "Passt zum Profil:",
    fillsGapBadgePrefix: "Schließt Kombo-Lücke:",
    addsProducesPrefix: "Liefert:",
    swiftExample: {
      compactValue: (value) => `+${value} % mehr DoT`,
      trigger: "Beispiel",
      title: "Beispielrechnung · Schaden über Zeit",
      assumptions: "Eine Anwendung läuft vollständig ab, ohne Erneuerung. Direkte Treffer und Charakterwerte bleiben außen vor.",
      without: "Ohne Support",
      sustained: (bonus) => "Bei durchgehender Wirkung gelten " + bonus + " für den Zeitschaden pro Sekunde. Daraus lässt sich der Gesamtschaden im Kampf nicht vorhersagen.",
    },
    lunarDurationExample: {
      durationEffectLabel: (value) => `+${value} % Dauer`,
      trigger: "Beispiel",
      title: (skillName, supportName) => `${skillName} & ${supportName}`,
      leadHighlightModifier: (gemModifier) => `${gemModifier} auf die Basisdauer`,
      leadConnector: " ergeben im Beispiel ",
      leadAfterAdded: (perRageSeconds) =>
        `. Die zusätzlichen ${perRageSeconds} je verbrauchtem Rausch bleiben unverändert.`,
      multipleSourcesNote: (supportName, gemModifier, variantTotal) =>
        `Nur Beitrag dieses Gems (${supportName}: ${gemModifier}) – getrennt von der gesamten Dauersumme dieser Variante (${variantTotal}).`,
      tableHeaderRage: "Rausch",
      tableHeaderWithoutGem: "Ohne Gem",
      tableHeaderWithGem: "Mit Gem",
      tableHeaderGain: "Gewinn",
      takeawayLead: (rage, relativeGain) =>
        `Bei ${rage} Rausch sind das ${relativeGain} Gesamtdauer.`,
      takeawayExplanation: (skillName) =>
        `Der Zeitgewinn bleibt gleich, während ${skillName} mit mehr Rausch schon länger hält.`,
      stageTwoVsOnePrefix: "Gegenüber Stufe I gewinnst du ",
      footnoteStageOne: (minRage, maxRage) =>
        `Beispiel ohne weitere Dauerboni. Die Rechnung passt zu den im Spiel beobachteten Zeiten für Stufe I bei ${minRage} und ${maxRage} Rausch.`,
      footnoteStageTwo:
        "Beispiel ohne weitere Dauerboni. Aus dem Spieltest mit Stufe I abgeleitet. Stufe II wurde noch nicht separat gemessen.",
    },
    effectCondition: {
      timedChaos: (skill, value, lessDuration, projectileHit) =>
        `${skill} verursacht ${value} % mehr Chaosschaden über Zeit. Der Effekt dauert ${lessDuration} % kürzer.` +
        (projectileHit ? " Der direkte Schaden des Projektiltreffers bleibt auch bei aktiver Schwächung unverändert." : ""),
      fireInfusionRing: (skill, value, fixedFirebolts) =>
        `Beim Abschuss von ${skill} entstehen ${value} zusätzliche Projektile. Nur wenn die Explosion eine Feuerinfusion verbraucht, entsteht ein Ring mit ${fixedFirebolts} Feuerblitzen.` +
        (value === 2 && fixedFirebolts === 12 ? " Drei Feuerbälle garantieren keine 36 Blitze." : ""),
      coldInfusionNova: (skill, value) =>
        `Beim Abschuss von ${skill} entstehen ${value} zusätzliche Projektile, auch mit Kälteinfusion.`,
      rageGain: (skill, gain, attackSpeed) =>
        `${skill} gewährt pro Nahkampftreffer bis zu ${gain} Rausch. Am Maximum gibt es keinen weiteren Rausch.` +
        (attackSpeed ? ` Nur unter dem Rauschmaximum ist die Angriffsgeschwindigkeit um ${attackSpeed} % erhöht.` : ""),
      rageSpend: (skill, damage, cost, skipChance) =>
        `Mit ${cost - 1} Rausch oder weniger kein Bonus. Ab ${cost} Rausch verursacht ${skill} ${damage} % mehr Schaden und verbraucht ${cost} Rausch pro Einsatz, nicht pro Treffer.` +
        (skipChance ? ` Mit ${skipChance} % Chance entfällt der Verbrauch und der Bonus bleibt.` : ""),
      bleedingTarget: (skill, value) =>
        `${skill} verursacht nur gegen blutende Ziele ${value} % mehr physischen Nahkampfschaden. Eine bestehende Blutung genügt. Mit Blutlust kann ${skill} selbst keine Blutung verursachen.`,
      primedColdExposure: (skill, seconds) =>
        `Nur wenn ${skill} ein vorbereitetes Ziel selbst einfriert, wirkt Kälte-Anfälligkeit für ${seconds} s. Ein Treffer auf ein bereits gefrorenes Ziel kann Angriffe ermächtigen, löst allein aber keine Anfälligkeit aus.`,
      coldExposure: (skill, seconds) =>
        `Nur wenn ${skill} selbst einfriert, wirkt Kälte-Anfälligkeit für ${seconds} s. Einfrierungsaufbau oder ein bereits eingefrorenes Ziel allein reichen nicht.`,
      fireExposure: (skill, seconds) =>
        `Nur wenn ${skill} selbst entzündet, wirkt Feuer-Anfälligkeit für ${seconds} s. Ein bereits entzündetes Ziel allein reicht nicht.`,
      lightningExposure: (skill, seconds) =>
        `Nur wenn ${skill} selbst schockt, wirkt Blitz-Anfälligkeit für ${seconds} s. Ein bereits geschocktes Ziel allein reicht nicht.`,
      coldBlocked: (skill, seconds) =>
        `${skill} kann selbst nicht einfrieren und daher auch an bereits eingefrorenen Zielen keine Kälte-Anfälligkeit für ${seconds} s auslösen.`,
      fireBlocked: (skill, seconds) =>
        `${skill} kann selbst nicht entzünden und daher auch an bereits entzündeten Zielen keine Feuer-Anfälligkeit für ${seconds} s auslösen.`,
      lightningBlocked: (skill, seconds) =>
        `${skill} kann selbst nicht schocken und daher auch an bereits geschockten Zielen keine Blitz-Anfälligkeit für ${seconds} s auslösen.`,
      selfBlocked: (skill, value) =>
        `${skill} kann die Stärkung für +${value} % Kälteschaden auch an bereits eingefrorenen Zielen nicht auslösen.`,
      selfRequired: (skill, value) =>
        `Nur wenn ${skill} selbst einfriert, erhältst du die Stärkung für +${value} % Kälteschaden. Einfrierungsaufbau allein reicht nicht.`,
      consumeFrozen: (skill, value) =>
        `${skill} verursacht ${value} % mehr Schaden, wenn der Treffer eine Einfrierung verbraucht. Mit diesem Support kann ${skill} selbst nicht einfrieren.`,
      heraldExplosionConsumeFrozen: (skill, value) =>
        `Gilt nur für die Explosion von ${skill}, nicht für den auslösenden Angriff: Das Zerschmettern eines Gegners allein reicht nicht — die Explosion verursacht gegen ein getroffenes Ziel nur dann ${value} % mehr Schaden, wenn sie dessen Einfrierung verbraucht (überlebende Ziele verlieren dadurch ihre Einfrierung). Die Explosion kann bereits ohne diesen Support nicht einfrieren.`,
      heavyStunEnduranceCharge: (skill, hasKnockback, state) => {
        if (state === "blocked") {
          return `${skill} kann selbst nicht schwer betäuben und löst die Chance auf eine Widerstands-Ladung daher nicht aus.`;
        }
        if (state === "proven") {
          return `Nur wenn der unterstützte Treffer von ${skill} eine schwere Betäubung auslöst, besteht eine Chance auf eine Widerstands-Ladung. Der Gegner muss dafür für Betäubung vorbereitet sein.`;
        }
        const knockback = hasKnockback ? " Rückstoß allein genügt nicht." : "";
        return `Nur wenn der unterstützte Treffer von ${skill} selbst eine schwere Betäubung auslöst, besteht eine Chance auf eine Widerstands-Ladung.${knockback}`;
      },
      heavyStunDamageBuff: (skill, triggeredBy, value, bonus, durationSeconds, state) => {
        const effect =
          bonus === "gainAsPhysical"
            ? `${value} % deines Schadens zusätzlich als physischen Schaden`
            : `${value} % mehr Zauberschaden`;
        if (state === "blocked") {
          return `${skill} kann selbst nicht schwer betäuben und löst den Bonus (${effect}) daher nicht aus.`;
        }
        const names = new Intl.ListFormat("de", { type: "disjunction" }).format(triggeredBy);
        const text = `Nur wenn ${names} einen Gegner schwer betäubt, erhältst du ${durationSeconds} s lang ${effect}.`;
        const noHit = triggeredBy.includes(skill)
          ? ""
          : ` ${skill} selbst trifft nicht und kann das nicht auslösen.`;
        return state === "proven"
          ? `${text}${noHit} Der Gegner muss dafür für Betäubung vorbereitet sein.`
          : `${text}${noHit} Treffer bauen Betäubung je nach Schaden auf.`;
      },
      killExplosion: (triggeredBy, explosion) =>
        getKillExplosionText(triggeredBy, explosion, "de"),
      fullArmourBreakEnduranceCharge: (
        skill,
        breaksArmourFromPhysicalDamage,
        targetHasPhysicalHit,
        state,
      ) => {
        if (state === "blocked") {
          return `${skill} kann selbst keine Rüstung brechen und löst die Chance auf eine Widerstands-Ladung daher nicht aus.`;
        }
        if (!breaksArmourFromPhysicalDamage) {
          if (state === "proven") {
            return `Nur wenn ${skill} die gegnerische Rüstung vollständig bricht, besteht eine Chance auf eine Widerstands-Ladung. Diese Stufe trägt selbst keinen Rüstungsbruch bei.`;
          }
          return `Für die Chance auf eine Widerstands-Ladung muss ${skill} die gegnerische Rüstung selbst vollständig brechen. Diese Stufe trägt selbst keinen Rüstungsbruch bei. Den braucht ${skill} aus einer anderen Quelle, z. B. einem Support.`;
        }
        if (targetHasPhysicalHit) {
          return `Diese Stufe bricht Rüstung anteilig über den physischen Trefferschaden von ${skill}. Die Chance auf eine Widerstands-Ladung entsteht erst, wenn dieser Treffer die Rüstung vollständig bricht.`;
        }
        return `Diese Stufe bricht Rüstung nur mit physischem Trefferschaden. Die Chance auf eine Widerstands-Ladung entsteht erst, wenn ${skill} damit die Rüstung vollständig bricht.`;
      },
      eternalMark: (skill, markKind, durationSeconds) => {
        const rest = durationSeconds ? ` (${durationSeconds} s)` : "";
        switch (markKind) {
          case "freezingMark":
            return `Beim ersten Einfrieren aktiviert ${skill}, bleibt aber für seine Restdauer${rest} auf dem Ziel. Ein zweites Einfrieren löst erneut aus und verbraucht das Mal – die Kälte-Stärkung erneuert sich dabei nur, statt doppelt zu stapeln.`;
          case "voltaicMark":
            return `Bei der ersten Elektrisierung aktiviert ${skill}, bleibt aber für seine Restdauer${rest} auf dem Ziel. Eine zweite Elektrisierung löst erneut aus und verbraucht das Mal – die Blitz-Stärkung erneuert sich dabei nur, statt doppelt zu stapeln.`;
          case "snipersMark":
            return `Beim ersten kritischen Treffer aktiviert ${skill}, bleibt aber für seine Restdauer${rest} auf dem Ziel. Ein zweiter kritischer Treffer löst Extraschaden und Raserei-Ladung erneut aus und verbraucht das Mal.`;
          case "assassinsMark":
            return `Bei der ersten Immobilisierung aktiviert ${skill}, bleibt aber für seine Restdauer${rest} auf dem Ziel. Eine zweite Immobilisierung wendet Kritische Schwäche erneut an und verbraucht das Mal.`;
          case "bloodhoundsMark":
            return `Bei der ersten schweren Betäubung aktiviert ${skill}, bleibt aber auf dem Ziel (Dauer läuft bei Blutverlust nicht ab). Eine zweite schwere Betäubung oder der Tod mit genug Blutverlust löst die Blutexplosion erneut aus und verbraucht das Mal.`;
          default:
            return `Bei der ersten Aktivierung löst ${skill} aus, ohne verbraucht zu werden, und bleibt für seine Restdauer${rest} auf dem Ziel. Erst die zweite Aktivierung verbraucht das Mal.`;
        }
      },
      heraldConvertedAttackPart: (skill, value, partKind, convertedTo, conversionPercent, bonus) => {
        const elementNoun: Readonly<Record<string, string>> = {
          Cold: "Kälte",
          Fire: "Feuer",
          Lightning: "Blitz",
        };
        const elementDamageNoun: Readonly<Record<string, string>> = {
          Cold: "Kälteschaden",
          Fire: "Feuerschaden",
          Lightning: "Blitzschaden",
        };
        const targetElement = elementNoun[convertedTo] ?? convertedTo;
        const intro =
          partKind === "bolt"
            ? `Der Blitzschlag von ${skill} verursacht Angriffsschaden und wandelt seinen physischen Schaden vollständig (${conversionPercent} %) in ${targetElement} um.`
            : `Die Explosion von ${skill} verursacht Angriffsschaden und wandelt ihren physischen Schaden vollständig (${conversionPercent} %) in ${targetElement} um.`;
        const partRef = partKind === "bolt" ? "dieser Blitzschlag" : "diese Explosion";
        const partGenitive = partKind === "bolt" ? "des Blitzschlags" : "der Explosion";
        if (bonus.kind === "gainAsElement") {
          const gainLabel = elementDamageNoun[bonus.gainElement] ?? bonus.gainElement;
          const lessA = elementNoun[bonus.lessElements[0]] ?? bonus.lessElements[0];
          const lessB = elementDamageNoun[bonus.lessElements[1]] ?? bonus.lessElements[1];
          return `${intro} Nur ${partRef} erhält ${value} % des Schadens als zusätzlichen ${gainLabel} (kein Bonus für den auslösenden Angriff oder den gesamten Build, kein pauschaler Multiplikator für den Gesamtschaden). Der Malus von ${bonus.lessPercent} % weniger ${lessA}- und ${lessB} wirkt nur auf entsprechende Anteile ${partGenitive}.`;
        }
        return `${intro} Nur ${partRef} erhält ${value} % mehr Elementarschaden – kein Bonus für den auslösenden Angriff oder den gesamten Build.`;
      },
      hitOnlyPartOverDoT: (skill, value, bonus) => {
        const elementNoun: Readonly<Record<string, string>> = {
          Cold: "Kälte",
          Fire: "Feuer",
          Lightning: "Blitz",
        };
        const elementDamageNoun: Readonly<Record<string, string>> = {
          Cold: "Kälteschaden",
          Fire: "Feuerschaden",
          Lightning: "Blitzschaden",
        };
        if (bonus.kind === "gainAsElement") {
          const gainLabel = elementDamageNoun[bonus.gainElement] ?? bonus.gainElement;
          const lessA = elementNoun[bonus.lessElements[0]] ?? bonus.lessElements[0];
          const lessB = elementDamageNoun[bonus.lessElements[1]] ?? bonus.lessElements[1];
          return `Gilt nur für den direkten Treffer von ${skill} (${value} % des Schadens als zusätzlichen ${gainLabel}; ${bonus.lessPercent} % weniger ${lessA}- und ${lessB} nur auf entsprechende Trefferanteile) – nicht für den Schaden über Zeit.`;
        }
        return `Gilt nur für Elementarschaden des direkten Treffers von ${skill} (${value} % mehr Elementarschaden) – nicht für den Schaden über Zeit.`;
      },
      lowLifeHitDamage: (
        skill,
        thresholdPercent,
        targetLowLifeMoreDamage,
        selfLowLifeMoreDamage,
      ) => {
        if (
          targetLowLifeMoreDamage !== undefined &&
          selfLowLifeMoreDamage !== undefined
        ) {
          return `Zwei unabhängige Trefferboni für ${skill} bei niedrigem Leben (jeweils ${thresholdPercent} % oder weniger des jeweiligen maximalen Lebens): ${targetLowLifeMoreDamage} % mehr Trefferschaden gegen Ziele mit niedrigem Leben und ${selfLowLifeMoreDamage} % mehr Trefferschaden bei eigenem niedrigem Leben. Über der Schwelle greift kein Bonus; sind beide darunter, können beide Bedingungen erfüllt sein.`;
        }
        if (targetLowLifeMoreDamage !== undefined) {
          return `Gilt für Treffer von ${skill}: ${targetLowLifeMoreDamage} % mehr Trefferschaden gegen Ziele mit niedrigem Leben (${thresholdPercent} % oder weniger ihres maximalen Lebens). Über dieser Schwelle greift kein Bonus.`;
        }
        return `Gilt für Treffer von ${skill}: ${selfLowLifeMoreDamage ?? 0} % mehr Trefferschaden bei eigenem niedrigem Leben (${thresholdPercent} % oder weniger deines maximalen Lebens). Über dieser Schwelle greift kein Bonus.`;
      },
    },
    eternalMarkCoreEffectLabel: "1. Aktivierung verbraucht Mal nicht",
    coreEffectsHeading: "Kernwirkung",
    tradeoffsHeading: "Trade-offs & Nachteile",
    curatedNoteHeading: "Spielgefühl & Hinweis",
    usedInOtherSlotPrefix: "Bereits genutzt in:",
    usedInOtherSlotFamilyNote: "gleiche Gem-Familie",
    socketedBadge: "Gesockelt",
    previewStageBadge: "Vorschau",
    socketButton: "+ Sockeln",
    unsocketButton: "Entfernen",
    switchStageButtonPrefix: "Wechseln auf",
    socketLimitFullButton: "Socket-Limit voll",
    conflictWithSocketedPrefix: "Konflikt mit:",
    noResultsTitle: "Keine kompatiblen Supports für diese Ansicht gefunden.",
    noResultsHint:
      "Wechsle die Kategorie, leere die Suche oder passe die Abstammungs- bzw. Tier-Filter an.",
    matchesInOtherCategoriesPrefix: "Treffer in anderen Kategorien:",
    resetFiltersButton: "Filter zurücksetzen",
    metaSkillBadge: "Meta-Skill",
    metaSectionTitle: "Sockelbare aktive Skills",
    metaSectionHintPrefix: "Dieser Meta-Skill kann sockeln:",
    metaSectionHintSuffix:
      "direkt in seine Gem-Sockets (teilt sich das 2–5-Socket-Limit mit Supports).",
    metaSearchPlaceholder:
      "Kompatible aktive Skills filtern (z. B. Freezing Mark)...",
    metaCompatibleCountSuffix: "kompatible aktive Skills",
    metaAlreadyInBuildBadge: "Auch im Makro-Board",
    metaSocketedSkillBadge: "Gesockelter Skill",
    metaEmptySearchHint: "Keine kompatiblen aktiven Skills für diesen Filter.",
    metaShowAllButtonPrefix: "Alle anzeigen",
    metaShowLessButton: "Weniger anzeigen",
    metaSkillDescriptionTrigger: "Beschreibung",
    metaSkillDescriptionAriaPrefix: "Vollständige Beschreibung anzeigen für",
    targetFilterLabel: "Support wirkt auf",
    targetFilterAll: "Alle",
    targetFilterMainPrefix: "Haupt:",
    targetFilterSocketed: "Gesockelte Skills",
    targetScopeAllLabel: "Unterstützt alle",
    targetScopeMainOnlyPrefix: "Nur",
    targetScopeSocketedOnlyPrefix: "Nur",
    targetScopeMixedPrefix: "Unterstützt",
    targetScopeUnnamedSecondary: "den Zweit-Skill dieser Gemme",
    targetScopeSecondaryOnly: (main, secondary) =>
      `Wirkt nur auf ${secondary}, nicht auf ${main} selbst`,
    targetScopeMainAndSecondary: (main, secondary) =>
      `Wirkt auf ${main} und ${secondary}`,
    targetScopeMainWithoutSecondary: (main) => `Wirkt nur auf ${main} selbst`,
    rankingReasonKindProvenConflict: "Bedingung unerfüllbar",
    rankingReasonKindLocalConflict: "Konflikt",
    rankingReasonKindLocalTradeoff: "Lokaler Trade-off",
    rankingReasonKindOpenCondition: "Wirkt unter Bedingung",
    rankingReasonKindConditionalSynergy: "Bekannte Voraussetzung",
    rankingReasonKindProvenSynergy: "Belegte Synergie",
    rankingReasonKindDirectBenefit: "Direkter Nutzen",
    rankingReasonTargetMainPrefix: "Hauptskill",
    rankingReasonTargetSocketedPrefix: "Eingebettet",
    rankingReasonStageAttributionPrefix: "Familienrang über Stufe",
    rankingReasonStageAttributionLineagePrefix: "Familienrang über",
  },
  comboOverview: {
    sectionTitle: "Kombo-Loop & Synergien",
    sectionSubtitle:
      "Sieh auf einen Blick, wie deine Skills und Supports im Kampf ineinandergreifen, schließe echte Setup-Lücken und überblicke deine automatisch aktiven Effekte.",
    emptyTitle: "Noch keine Skills für die Kombo-Analyse",
    emptyDescription:
      "Füge zuerst aktive Skills oder Wille-Stärkungen auf dem Makro-Board hinzu, um deinen aktiven Kombo-Loop, offene Setup-Lücken, optionale Synergien und aktive Effekte zu sehen.",
    activeCombosBadgeSingular: "aktive Synergie",
    activeCombosBadgePlural: "aktive Synergien",
    missingSetupsBadgeSingular: "offene Setup-Lücke",
    missingSetupsBadgePlural: "offene Setup-Lücken",
    optionalSynergiesBadgeSingular: "optionale Synergie",
    optionalSynergiesBadgePlural: "optionale Synergien",
    activeEffectsBadgeSingular: "aktiver Effekt",
    activeEffectsBadgePlural: "aktive Effekte",
    unusedResourcesBadgeSingular: "ungenutzte Kombo-Ressource",
    unusedResourcesBadgePlural: "ungenutzte Kombo-Ressourcen",
    allSetupsCoveredBadge: "Alle Kern-Setups abgedeckt",
    quietStateHint:
      "Noch keine aktiven Synergien, offenen Setup-Lücken oder automatischen Effekte erkannt. Ergänze Setup-/Payoff-Skills oder passende Supports für Live-Synergien.",
    activeLinksHeading: "Dein aktiver Kombo-Loop",
    activeLinksSubtitle:
      "Klicke auf einen Skill-Knoten, um seine Supports direkt im Support-Labor anzupassen.",
    flowProducerColumn: "Auslöser & Setup",
    flowMechanicColumn: "Mechanik",
    flowConsumerColumn: "Payoffs & Effekte",
    selfComboBadge: "Eigen-Kombo",
    viaSupportPrefix: "über",
    missingSetupsHeading: "Offene Setup-Lücken",
    missingSetupsSubtitle:
      "Diese Skills benötigen eine Mechanik, die dein Build aktuell noch nicht erzeugt.",
    missingSetupPrefix: "Fehlendes Setup:",
    neededByLabel: "Benötigt von:",
    optionalSynergiesHeading: "Optionale Synergien & Optimierungen",
    optionalSynergiesSubtitle:
      "Optionale Boni – diese Skills funktionieren auch ohne problemlos.",
    optionalBadge: "Optional",
    optionalWorksWithoutHint: "Funktioniert auch ohne",
    optionalExpandAction: "Optionen anzeigen",
    optionalCollapseAction: "Optionen ausblenden",
    suggestedSkillsHeading: "Setup-Skill hinzufügen (1-Klick)",
    addSetupSkillTitlePrefix: "Zu Setup / Generator hinzufügen:",
    matchesProfileShort: "Profil",
    noSkillSuggestions: "Keine weiteren Setup-Skills dafür verfügbar.",
    noWeaponCompatibleSkills: "Kein passender Skill für deine aktuelle Waffe.",
    showWeaponSwapToggle: "Auch Waffenwechsel-Skills anzeigen",
    weaponSwapHeading: "Erfordert Waffenwechsel",
    suggestedSupportsHeading: "Oder per kompatiblem Support lösen",
    recommendedSlotsPrefix: "Empfohlen:",
    moreSlotsSingular: "weiterer Skill",
    moreSlotsPlural: "weitere Skills",
    hideMoreSlots: "Weniger anzeigen",
    otherCompatibleSlotsLabel: "Weitere kompatible Skills:",
    spiritSlotTag: "Wille",
    openSupportLabAction: "Im Support-Labor öffnen",
    alreadyUsedBadge: "Im Build",
    lineageBadge: "Abstammung",
    tierPrefix: "T",
    noSupportSuggestions:
      "Kein RPN-kompatibler Support ergänzt das bei deinen aktuellen Skills.",
    activeEffectsHeading: "Aktive Stärkungen, Schwächungen & Kontrolle",
    activeEffectsSubtitle:
      "Diese Effekte wendet dein Build bereits automatisch an – kein zusätzlicher Consumer nötig.",
    hybridResourceNote: "Wirkt passiv · optional konsumierbar",
    appliedByLabel: "Ausgelöst von:",
    unusedResourcesHeading: "Ungenutzte Kombo-Ressourcen",
    unusedResourcesSubtitle:
      "Dein Build erzeugt diese Kombo-Ressourcen, aber noch kein Skill verbraucht oder löst sie aus.",
    producedByLabel: "Erzeugt von:",
    slotMechanicsHeading: "Kombo-Mechaniken",
    slotProducesPrefix: "Erzeugt",
    slotConsumesPrefix: "Nutzt",
    slotMissingPrefix: "Fehlt",
    slotSelfTarget: "Selbst",
    slotViaSupportSuffix: "Support",
    chargesToAllies: (passive) =>
      `${passive} gibt deine Ladungen deinen Verbündeten. Du selbst erhältst keine.`,
    chargesSwapped: (passive, swaps) =>
      `Mit ${passive} erhältst du ${swaps.map(({ gained, insteadOf }) => `${gained} statt ${insteadOf}`).join(" und ")}.`,
  },
  skillPicker: {
    modalTitleAdd: "Skill hinzufügen",
    modalTitleAddSpirit: "Wille-Skill hinzufügen",
    modalTitleReplace: "Skill wechseln",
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
    noResultsTitle: "Keine Skills für diese Filterkombination gefunden.",
    noResultsHint:
      "Setze den Schadenstyp-Filter zurück oder suche über alle Skills.",
    searchAllSkillsButton: "In allen Skills suchen",
    resetFiltersButton: "Filter zurücksetzen",
    currentSkillBadge: "Aktiv",
    alreadyInBuildBadge: "Im Build",
    selectSkillAction: "Auswählen",
    close: "Schließen",
  },
  radarChart: {
    macroHeading: "Aktives Support-Profil",
    comparisonHeading: "Varianten-Profil (Netzdiagramm)",
    neutralReferenceLabel: "Gestrichelte Linie = Neutral-Basis (0 %)",
    neutralShort: "Neutral",
    emptyBaselineHint:
      "Basis-Profil – sockle Supports, um Stärken und Trade-offs dieses Skills zu formen.",
    hoverAxisHint: "Achse hovern oder auswählen für die exakten Orientierungswerte.",
    activeBadge: "Aktiv",
    editingBadge: "Bearb.",
    axisDamage: "Schaden",
    axisSpeedFeel: "Speed & Gefühl",
    axisAoeClear: "AoE & Clear",
    axisControlSynergy: "Kontrolle & Synergie",
    axisManaComfort: "Mana & Komfort",
    valueManaSuffix: "Mana",
    valueAreaSuffix: "Fläche",
    valueProjSuffix: "Proj.",
    valueChainSuffix: "Chain",
    valuePierceSuffix: "Pierce",
    valueForkLabel: "Fork",
    valueAftershockLabel: "Splash",
    valueScorePrefix: "Score",
    valueQualitativeSuffix: "qual.",
    valueComfortSuffix: "Komfort",
    valueTradeoffSingular: "Trade-off",
    valueTradeoffPlural: "Trade-offs",
    contributorsPrefix: "Durch:",
    noContributorsForAxis: "Kein gesockelter Support beeinflusst diese Achse",
    svgAriaPrefix: "5-Achsen-Netzdiagramm des Support-Profils für",
  },
  socketBar: {
    regionAriaPrefix: "Skill-Socket-Leiste für",
    activeSkillBadge: "Aktiver Skill",
    coreEffectsHeading: "Kernwirkung",
    coreEffectsLevelRange: "St. 1–20",
    partOfSkillPrefix: "Gehört zu",
    qualityEffectsHeading: "Qualitätsbonus (20 %)",
    moreCoreEffectsSuffix: "weitere Effekte",
    emptySocketLabel: "Leerer Support-Socket",
    emptySocketClickHint: "Klicken, um Supports zu konfigurieren",
    emptySocketAria: "Leerer Support-Socket – klicken, um Supports zu konfigurieren",
    lockedSocketLabel: "Gesperrter Support-Socket",
    lockedSocketHint: "Socket-Limit erhöhen, um diesen Platz freizuschalten",
    supportsRowLabel: "Supports",
    effectsRowLabel: "Effekte",
    unknownSupportLabel: "Unbekannter Support",
    overLimitBadge: "Über Socket-Limit",
    lineageBadge: "Abstammung",
    tierPrefix: "Tier",
    manaCostSuffix: "Mana",
    removeSupportAriaPrefix: "Support entfernen",
    removeSupportClickHint: "Klicken zum Entfernen",
    jumpToSupportAriaPrefix: "Zur Support-Karte springen",
    jumpToSupportClickHint: "Klicken, um zur Support-Karte zu scrollen",
    socketedSkillBadge: "Gesockelter aktiver Skill",
    removeSocketedSkillAriaPrefix: "Gesockelten Skill entfernen",
    metaSkillTagPrefix: "Skill",
  },
  scalingTooltip: {
    ruleOfThumbLabel: "Faustregel",
    explainAriaPrefix: "Erklärung zu",
  },
  keywordTooltip: {
    badgeLabel: "PoE 2",
    explainAriaPrefix: "PoE-2-Begriff",
    backButtonLabel: "Zurück",
    drillDownHint: "Begriffe anklicken für Details",
    inspectTermAriaPrefix: "Begriff anzeigen",
  },
  socketSummary: {
    regionAriaLabel: "Zusammenfassung aktiver Skalierungs-Mechaniken",
    moreSuffix: "weitere",
    overflowAriaPrefix: "Weitere aktive Mechaniken anzeigen",
    overflowTooltipHeading: "Weitere aktive Mechaniken",
    contributorsHeading: "Beitragende Supports",
    conditionalBadge: "bed.",
    damageShare: (percent) => `wirkt auf ${percent} % des Schadens`,
    conditionalHint: "Enthält bedingte Boni",
  },
  boardAssessment: {
    before: "Vorher",
    after: "Nachher",
    alternatives: "Optionale Profiländerungen für",
    checkSource:
      "Prüfe, welcher Skill, Support oder Gegenstand den Effekt rechtzeitig auslöst.",
    pick: "Skill suchen",
    goals: "Zielerfüllung",
    mechanics: "Mechanische Stimmigkeit",
    empty: "Füge deinen ersten Skill hinzu, um das Zusammenspiel zu prüfen.",
    noGoals: "Keine Ziele gewählt. Du kannst direkt Skills hinzufügen.",
    quiet: "Noch kein Zusammenspiel prüfbar.",
    evidenced: "Belegt",
    open: "Offen",
    unknown: "Nicht beurteilbar",
    conditional: "Bedingt",
    met: "Erfüllt",
    conflict: "Widerspruch",
    unassessable: "Nicht beurteilbar",
    primary: "Primär",
    links: "Mögliche Verbindungen",
    customTag: "Für dieses eigene Ziel fehlt eine Regel.",
    missingData: "Benötigte Plandaten fehlen.",
    unmodeledDefense: "Diese Defensive ist noch nicht modelliert.",
    noSource: "Noch keine Quelle eingeplant.",
    application: "Prüfe, wie der Effekt angewendet wird.",
    trigger: "Prüfe die Auslösung.",
    requires: "Benötigt",
    switch:
      "Der manuelle Setup-Zauber kann einen Waffen- oder Formwechsel erfordern. Prüfe die Reihenfolge.",
    excludes: "Dieser Hauptangriff schließt die gewählte Form aus",
    optional: "Optionaler Effekt ohne bekannte Quelle",
    socketedSkill: "Gesockelter Skill",
    support: "Support",
    skill: "Skill",
    absent: "Fehlt im Katalog",
    slot: "Slot",
    jump: "Zum Slot",
    possible: "Prüfe Auslöser und Dauer.",
  },
  storage: {
    saveErrorBanner:
      "Änderungen konnten nicht im Browser-Speicher gesichert werden (localStorage evtl. voll oder blockiert).",
    unreadableTitle: "Gespeicherte Builds konnten nicht geladen werden",
    unreadableSecured:
      "Der Planer kann deine gespeicherten Builds ganz oder teilweise nicht lesen. Die ursprünglichen Daten sind in diesem Browser gesichert. Dieser Hinweis erscheint bei jedem Start, bis du die Sicherung löschst.",
    unreadableNotSecured:
      "Der Planer kann deine gespeicherten Builds ganz oder teilweise nicht lesen und die ursprünglichen Daten nicht sichern. Vermutlich ist der Browser-Speicher voll. Damit sie erhalten bleiben, werden neue Änderungen nicht gespeichert. Lade die Rohdaten herunter und lösche sie danach hier, um wieder zu speichern.",
    unreadableDownload: "Rohdaten herunterladen",
    unreadableDeleteBackup: "Sicherung löschen",
    unreadableDeleteRaw: "Rohdaten löschen",
    unreadableDeletePrompt: "Nicht lesbare Daten endgültig löschen?",
    unreadableClose: "Schließen",
    unreadableDeletedToast: "Nicht lesbare Daten gelöscht.",
    buildCreatedToast: "Build angelegt.",
    buildDuplicatedToast: "Build dupliziert.",
    buildDeletedToast: "Build gelöscht.",
    setupSkillAddedToastPrefix: "Übernommen:",
    setupSkillAddedToastSuffix: "mit Fokus Setup / Generator.",
    grantedSkillAddedToastSuffix: "steht jetzt im Makro-Board.",
    variantActivatedToastPrefix: "Aktive Variante übernommen:",
    variantActivatedToastSuffix: "– Makro-Board & Kombo-Loop aktualisiert.",
  },
  footer: {
    disclaimer:
      "Nicht verbunden mit, unterstützt, gesponsert oder genehmigt von Grinding Gear Games. Path of Exile 2 sowie alle zugehörigen Inhalte und Assets sind Eigentum von Grinding Gear Games.",
    licenseLabel: "Quellcode: GPLv3",
    githubLabel: "GitHub",
  },
};
