import { getKillExplosionText } from "./kill-explosion";
import type { UiMessages } from "./types";

export const EN_MESSAGES: UiMessages = {
  appSubtitle: "Path of Exile 2 Build Planner",
  header: {
    buildSelectorLabel: "Active build",
    buildSelectorPlaceholder: "Choose a build",
    newBuild: "New Build",
    importExport: "Import / Export",
    importOnly: "Import",
    languageLabel: "Language",
    menuTitle: "Menu",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    moveToTop: "Show at the top",
    moveToSide: "Collapse to the left",
  },
  navigation: {
    ariaLabel: "Build workspace navigation",
    tabProfile: "Build Profile",
    tabMacro: "Macro Board",
    tabCombos: "Combo Loop",
    tabSupports: "Support Lab",
    tabTree: "Passive Tree",
    profileTagsSingular: "Tag",
    profileTagsPlural: "Tags",
    editProfileButton: "Edit Build Profile",
    treeMarkedSuffix: "marked",
    treeNodesSuffix: "Nodes",
    pulseGapsSingular: "Setup Gap",
    pulseGapsPlural: "Setup Gaps",
    pulseGapsTitle:
      "At least one skill relies on a mechanic (e.g. Freeze or Armour Break) that nothing in your build produces yet. Click to open Combo Loop.",
    pulseCombosSingular: "active synergy",
    pulseCombosPlural: "active synergies",
    pulseOptionalSingular: "optional",
    pulseOptionalPlural: "optional",
    pulseHealthyTooltip:
      "All core Producer → Consumer combo setups in your build are covered with 0 open setup gaps.",
    quickProfileTitle:
      "Current class and active Focus Tags. Click to edit your Build Profile.",
    shortcutHintPrefix: "Key",
    tooltipProfileDesc:
      "Configure build name, class, ascendancy, and Focus Tags that prioritize suggestions.",
    tooltipProfileNoTags: "No Focus Tags selected yet",
    tooltipMacroDesc:
      "Organize active skills & spirit buffs, set support focuses, and review active supports across your build.",
    tooltipMacroSkillsSingular: "skill assigned",
    tooltipMacroSkillsPlural: "skills assigned",
    tooltipMacroNoSkills: "No skills assigned yet",
    tooltipCombosDesc:
      "See your active combo loop, close core setup gaps, explore optional synergies, and inspect active effects.",
    tooltipCombosEmpty: "Assign skills on the Macro Board first",
    tooltipCombosNoneDetected: "No active synergies or setup gaps detected yet",
    tooltipSupportsDesc:
      "Explore compatible support gems, configure 2–5 sockets, and compare up to 3 variants.",
    tooltipSupportsActivePrefix: "Selected skill:",
    tooltipSupportsSocketsSuffix: "supports socketed",
    tooltipSupportsEmpty: "Assign a skill on the Macro Board first",
    tooltipTreeDesc:
      "Discover notables that support your skills and keep you alive, and collect them on your list.",
    supportLabEmptyTitle: "No active skill selected yet",
    supportLabEmptyDescription:
      "Assign at least one active skill on the Macro Board to explore compatible support gems, configure 2–5 sockets, and compare variants.",
    supportLabEmptyCta: "Go to Macro Board",
  },
  passiveNotable: {
    keystoneLabel: "Keystone",
    drawbackLabel: "Drawback",
    reasonHeading: "Why does this fit?",
    conditionMet: "Condition met",
    conditionSituational: "Situational",
    conditionMissing: "Condition not met",
  },
  startscreen: {
    badge: "Saved locally · No account required",
    heading: "Welcome to Exile Camp",
    description:
      "Plan your Path of Exile 2 build. Start with a class or import an existing build from Path of Building 2 or a JSON file.",
    createCardTitle: "Create your first build",
    createCardSubtitle: "Pick a name, class, and optional ascendancy to begin.",
    orImportTitle: "Already have a build?",
    orImportDescription:
      "Take over your character with an export code from Path of Building 2, or import a previously exported JSON build plan (schema v1) to continue right where you left off.",
    openImportButton: "Import Build JSON",
  },
  createForm: {
    modalTitle: "Create New Build",
    nameLabel: "Build Name",
    namePlaceholder: "e.g. Frost Wolf Druid",
    nameRequiredError: "Please enter a build name.",
    classLabel: "Class",
    ascendancyLabel: "Ascendancy (optional)",
    ascendancyNone: "Decide later",
    ascendancyHint:
      "You do not have to decide yet. You can compare the ascendancies of your class in the “Passive Tree” tab, ideally once you have picked skills.",
    submitCreate: "Create Build",
    cancel: "Cancel",
  },
  profile: {
    searchHint: "Your goals highlight matching skills. You can start with no goals and edit them later.",
    orientation: {
      open: "Still open",
      focused: "Clear focus",
      balanced: "Multiple areas of focus",
      scattered: "Multiple areas of focus",
      overloaded: "Multiple areas of focus",
      extreme: "Multiple areas of focus",
    },
    coach: {
      show: "Show alternatives",
      one: "Preview change",
      keep: "Keep anyway",
      open: "Reopen coach",
      apply: "Apply recommendation",
      undo: "Undo",
      done: "Profile updated",
      secondaryProjectileMelee: (skillName, hasFrozenFragments) =>
        hasFrozenFragments
          ? `${skillName} is a melee attack. Its Ice Fragments against frozen enemies do not make it a primary ranged attack.`
          : `${skillName} is a melee attack. Secondary projectiles do not make it a primary ranged attack.`,
      noDirectCatalogDamage: (archetypeLabel, damageLabel) =>
        `No direct ${archetypeLabel} skill in the catalog deals ${damageLabel} damage. Check your gear or conversion.`,
      source: "Check which skill or support actually applies the effect.",
      KEEP_IDENTITY: "Keep your identity and match your other goals to it",
      SWITCH_IDENTITY: "Switch identity for a matching skill",
      ADD_DAMAGE: "Add a matching damage type",
      REDUCE_SPREAD: "Concentrate on fewer goals",
      add: "Add",
      remove: "Remove",
    },
    overview: {
      mechanics: "Mechanical plausibility",
      focus: "Offensive focus",
      treeSource: "Imported passive",
      ascendancySource: "Planned ascendancy",
      trigger: {
        regeneration: "Your Rage regenerates on its own.",
        melee: "Gain Rage on melee hit.",
        ignite: "Gain Rage when your hit ignites a target.",
        totem: "Gain Rage when you summon a totem.",
        bleed: "Gain Rage when you kill a bleeding enemy.",
        hit: "Gain Rage when an enemy hits you.",
        lifeFlask: "Gain Rage when you use a Life Flask.",
        axe: "Gain Rage on melee hit with an axe.",
        frenzy: "Gain Rage on melee hit if you've spent a Frenzy Charge recently.",
        buriedBlade: "Gain Rage on melee hit while a Buried Blade is in your Presence.",
        stun: "Gain an Endurance Charge when you Heavy Stun a rare or unique enemy.",
        deflect: "You Deflect a hit and gain a Frenzy Charge if you haven't Deflected recently.",
        infusion: "Gain a Power Charge when you consume an Elemental Infusion.",
      },
      typical: "Typical source",
      active: "Active build",
      option: "Catalog option",
      plausibility: { open: "Still open", supported: "Plausible", conditional: "Conditionally plausible", low: "Low plausibility", contradictory: "Highly contradictory", strong: "Very plausible" },
      spread: { open: "Still open", focused: "Focused", balanced: "Balanced", scattered: "Scattered", overloaded: "Overloaded", extreme: "Extremely overloaded" },
      findings: {
        COMPLEMENTARY_STYLE: "No direct match. A separate setup is possible, but the link is unconfirmed.",
        INDIRECT_EXPOSURE: "Indirect setup only. Frost Bomb applies Elemental Exposure for the follow-up attack.",
        ARCHETYPE_COMBAT_STYLE_UNSUPPORTED: "No skill for this archetype uses this combat style.",
        ARCHETYPE_DAMAGE_UNSUPPORTED: "No skill for this archetype directly matches this damage type.",
        COMBAT_STYLE_DAMAGE_UNSUPPORTED: "No direct skill match for this style and damage type.",
        MECHANIC_SOURCE_UNRESOLVED: "No clear source for this effect in your selection.",
        NO_SINGLE_COMBINED_PRIMARY_SKILL: "No single skill covers all three goals.",
        MULTI_SLOT_SPLIT_PROFILE: "Your goals are split across multiple skills.",
        MECHANIC_EXPLICIT_SOURCE_REQUIRED: "You still need a way to apply this effect, such as a chance to inflict it.",
        MECHANIC_CONSUMER_WITHOUT_ACTIVE_PRODUCER: "A skill uses this effect, but no active source provides it.",
        INSUFFICIENT_CATALOG_DATA: "Too little skill data to check this combination.",
        MISSING_PROFILE_RULE: "No rule is available for this effect.",
        ARCHETYPE_COMBAT_STYLE_SUPPORTED: "A skill matches this combat style.",
        ARCHETYPE_DAMAGE_SUPPORTED: "A skill matches this damage type.",
        COMBAT_STYLE_DAMAGE_SUPPORTED: "A skill combines this style and damage type.",
        COMBINED_PRIMARY_SKILL_SUPPORTED: "One skill covers all three goals.",
        MECHANIC_SOURCE_SUPPORTED: "A matching source can provide this effect.",
        MECHANIC_ACTIVE_ALTERNATIVE_SOURCE: "Your build provides an alternative source.",
        MULTI_SLOT_SYNERGY_SUPPORTED: "Your skills provide and use this effect together.",
      },
    },
    sectionTitle: "Build Profile",
    savedLocallyBadge: "Saved locally",
    notSavedBadge: "Not saved",
    schemaLabel: "Schema",
    buildNameLabel: "Build Name",
    classLabel: "Class",
    ascendancyLabel: "Ascendancy",
    ascendancyNone: "Decide later",
    ascendancyHint:
      "You do not have to decide yet. You can compare the ascendancies of your class in the “Passive Tree” tab, ideally once you have picked skills.",
    ascendancyHintAction: "Compare ascendancies",
    ascendancyChosenHint:
      "Plan how to spend your 8 ascendancy points in the “Passive Tree” tab.",
    ascendancyChosenAction: "Plan points",
    duplicateBuild: "Duplicate",
    exportJson: "Export JSON",
    deleteBuild: "Delete",
    deleteConfirmPrompt: "Delete this build permanently from local storage?",
    deleteConfirmAction: "Yes, delete",
    cancel: "Cancel",
    pickerHeading: "Build goals",
    empty: "Open",
    reset: "Reset section",
    clearAllTags: "Remove all tags",
    next: "Next",
    back: "Back to identity",
    primaryIdentity: "Primary identity",
    primaryDamage: "Primary damage",
    derived: "Suggested",
    explicit: "Your choice",
    removeTagAriaPrefix: "Remove tag",
    customTagBadge: "Custom tags from import",
    guide: {
      identity: {
        question: "How do you want to fight?",
        hint: "A form like Wolf is enough to get started. You can also choose a combat style.",
      },
      damage: {
        question: "Which damage types will you use?",
        hint: "Choose one or more damage types, or leave this open until you pick a skill.",
      },
      synergy: {
        question: "Which effects should work together?",
        hint: "For example, pick Freeze if you want to freeze enemies with cold damage. Add traits that describe your skills.",
      },
      defense: {
        question: "How will you survive hits?",
        hint: "Start with life or energy shield. You can add armour, evasion or other defenses.",
      },
    },
  },
  importExport: {
    modalTitle: "Import & Export Builds",
    tabImport: "Import JSON",
    tabExport: "Export JSON",
    exportHint:
      "Versioned JSON (schema v1) containing your build profile, focus tags, and skill setup.",
    downloadButton: "Download .json",
    copyButton: "Copy JSON",
    copiedFeedback: "Copied!",
    copyError:
      "Could not access the clipboard. The JSON below is selected: copy it manually or download the file.",
    noActiveBuildToExport: "Create or select a build first to export it.",
    importHint:
      "Upload a .json build file or a raw data backup with several builds, or paste JSON below. Invalid builds are rejected safely.",
    uploadFileButton: "Choose .json File",
    pasteLabel: "Or paste Build JSON",
    pastePlaceholder: '{\n  "schemaVersion": 1,\n  "id": "...",\n  ...\n}',
    importButton: "Import Build",
    errorHeading: "Could not import build JSON:",
    fileReadError: "Could not read the selected file.",
    importSuccessToast: (count) =>
      count === 1
        ? "Build imported successfully."
        : `${count} builds imported successfully.`,
    backupImported: (count) =>
      count === 1 ? "1 build imported" : `${count} builds imported`,
    backupPresentTitle: "Already in the planner",
    backupPresentHint:
      "These builds are already there with the same content and were not added again.",
    backupProblems: "Could not be imported",
    backupEmpty: "The file contains no builds.",
    backupBuildPosition: (position) => `Build no. ${position}`,
    backupLines: (lines, count) =>
      `${count === 1 ? "line" : "lines"} ${lines}`,
    backupWholeLine: "Saved builds",
    backupImportedInstead: (line) =>
      `The planner has the readable version from line ${line} instead.`,
    backupOlderTitle: "Older versions with different content",
    backupOlderHint:
      "The file contains these builds more than once. The planner now has the most recent readable version. You can add the older ones as separate builds.",
    backupAddOlder: (count) =>
      count === 1 ? "Add older version" : `Add ${count} older versions`,
    backupOlderAdded: "The older versions were added.",
    close: "Close",
  },
  errorView: {
    appTitle: "The planner could not be displayed",
    appDescription:
      "An unexpected error occurred. Reload the page. If the error comes back, export your builds so that you have a copy.",
    tabTitle: "This tab could not be displayed",
    tabDescription:
      "An unexpected error occurred here. You can keep using the other tabs, or reload the page.",
    reloadButton: "Reload",
    exportButton: "Export builds",
    exportHint:
      "The export contains all builds in one file, exactly as they are stored in this browser.",
    exportStarted: "Download started:",
    exportEmpty: "No builds are stored in this browser.",
    exportFailed:
      "The builds could not be exported. The browser may be blocking storage or downloads.",
    technicalDetails: "Technical details:",
  },
  macroBoard: {
    sectionTitle: "Macro Board",
    sectionSubtitle:
      "Add active skills and persistent spirit buffs freely — each skill is sorted automatically and gets an editable support focus.",
    skillsCountSingular: "Skill",
    skillsCountPlural: "Skills",
    activeCountSuffix: "Active",
    spiritCountSuffix: "Spirit",
    addSkillButton: "+ Add Skill",
    addSpiritSkillButton: "+ Spirit Skill",
    spiritReservedSuffix: "Spirit reserved",
    ascendancyHint:
      "You have not picked an ascendancy yet. You can now compare what the ascendancies of your class do for these skills.",
    ascendancyHintAction: "Compare ascendancies",
    emptyActiveTitle: "No active skills added yet",
    emptyActiveDescription:
      "Add attacks, spells, warcries, marks, or utility skills directly to map out your combat loop.",
    emptySpiritTitle: "No Spirit buffs or persistent skills yet",
    emptySpiritDescription:
      "Add heralds, auras, triggers, or persistent companions — reserved Spirit is summed automatically.",
    emptySlotLabel: "Empty skill slot",
    chooseSkillButton: "+ Choose Skill",
    changeSkillButton: "Change",
    removeSlotButton: "Remove",
    removeSlotAria: "Remove skill",
    focusLabel: "Focus",
    focusSelectAria: "Support focus for this skill",
    optimizeSupportsButton: "Optimize Supports",
    supportsSummaryHeading: "Active Supports",
    noSupportsYet: "No supports configured yet",
    supportsCountSuffix: "Supports",
    variantsCountSingular: "variant",
    variantsCountPlural: "variants",
    activeVariantPrefix: "Active:",
    unknownSkillWarning: "Skill not found in current dataset",
    grantedByAscendancy: "Granted by your ascendancy",
    ungrantedSkill: "Added from your ascendancy. No planned node grants this skill any more.",
    ungrantedSkillAction: "View ascendancy points",
    spiritUnit: "Spirit",
    radarToggleOpen: "Support Profile",
    radarToggleClose: "Hide Support Profile",
  },
  buildSupportOverview: {
    sectionTitle: "Build-Wide Active Supports",
    activeSupportsCountSuffix: "active supports",
    skillsWithSupportsSuffix: "skills configured",
    noConflictsBadge: "No duplicate supports",
    duplicateNoticeSingular: "shared support notice",
    duplicateNoticePlural: "shared support notices",
    sameFamilyTag: "Same gem family",
    exactDuplicateTag: "Used in multiple skills",
    emptyHint:
      "No supports are actively socketed yet. Open any skill in the Support Explorer to build and compare support variants.",
  },
  variantComparison: {
    sectionTitle: "Side-by-Side Variant Comparison",
    sectionSubtitle:
      "Create or duplicate up to 3 named support setups and weigh DPS orientation, feel, clear, synergies, and mana trade-offs side by side.",
    maxVariantsBadgeSuffix: "variants",
    newVariantButton: "+ New Variant",
    newVariantPlaceholder: 'e.g. "Smooth Clear" or "Boss Burst"',
    newVariantCreateAction: "Create",
    duplicateVariantButton: "Duplicate",
    renameVariantButton: "Rename",
    renameSaveButton: "Save",
    deleteVariantButton: "Delete",
    activeInMacroBadge: "Active on Macro Board",
    macroActiveShortBadge: "Macro Active",
    macroUseShortButton: "Use on Macro",
    editingBadge: "Editing",
    selectVariantToEditAriaPrefix: "Edit supports for variant",
    adoptAsActiveButton: "Set as Active",
    emptyVariantsHint:
      "Socket supports below or create your first named variant (e.g. Smooth Clear) to start comparing setups.",
    singleVariantCompareHint:
      "Duplicate this variant or create a second one to compare deltas side by side.",
    limitReachedHint: "Maximum of 3 comparison variants reached for this skill.",
    noSupportsInVariant: "No supports socketed yet",
    dimDamageConditionalHint: "Includes conditional modifiers",
    dimDamageWhyToggleOpen: "Why this factor?",
    detailsToggleOpen: "Details & breakdown",
    detailsToggleClose: "Hide details",
    detailsFeelNotesHeading: "Playstyle & feel notes",
    detailsTradeoffsHeading: "Trade-offs & restrictions",
    dimDamageHitLabel: "Hit Damage",
    dimDamageSpeedLabel: "Speed",
    dimDamageQualitativeHeading: "Qualitative scaling (unweighted)",
    dimDamageShare: (percent) => `applies to ${percent}% of the damage`,
    dimControlClosesGapBadge: "Closes Gap",
    dimCostsCooldownPrefix: "Cooldown:",
    dimCostsBuildConflictHeading: "Already active in another slot:",
    dimCostsBuildConflictExact: "exact duplicate",
    dimCostsBuildConflictFamily: "same family",
    presetNames: ["Smooth Clear", "Boss Burst", "Control / Setup"],
  },
  supportExplorer: {
    backToMacroBoard: "← Back to Macro Board",
    workbenchBadge: "Micro Workbench · Support Explorer",
    roleLabelPrefix: "Focus:",
    focusControlLabel: "Support Focus",
    focusSwitcherAria: "Switch support focus for this skill",
    defaultFocusOptionSuffix: "Default suggestion",
    defaultFocusActiveHint: "Default suggestion",
    defaultFocusPrefix: "Default suggestion:",
    resetFocusButton: "Reset",
    spiritSkillBadge: "Spirit Skill",
    switchSlotLabel: "Skill Slot",
    defaultVariantName: "Default",
    editingVariantContextLabel: "Socketing into",
    editingVariantEmptyHint:
      "Socketing your first support automatically creates the Default variant.",
    openGapsBannerPrefix: "Open build combo gaps:",
    openGapsBannerSuffix:
      "— compatible supports that cover these mechanics are highlighted at the top of Recommended.",
    socketBarHeading: "Socketed Supports",
    socketLimitLabel: "Socket Limit",
    socketsUsedSuffix: "sockets used",
    clearAllSocketsButton: "Clear all",
    emptySocketSlotLabel: "Open Support Socket",
    overSocketLimitWarning:
      "More supports are currently socketed than your selected socket limit. Remove a support or raise the limit to socket additional gems.",
    combinedManaLabel: "Combined Mana Multiplier",
    searchPlaceholder:
      "Search compatible supports by name, tag, effect, or feel note...",
    clearSearch: "Clear",
    desiredEffectsLabel: "Desired Effect",
    clearDesiredEffectsButton: "Clear effects",
    moreFiltersLabel: "More Filters",
    moreFiltersShowAria: "Show more filters (Tier and Lineage)",
    moreFiltersHideAria: "Hide more filters (Tier and Lineage)",
    moreFiltersUntieredOffBadge: "Untiered off",
    resetMoreFiltersButton: "Reset",
    resetAllFiltersButton: "Reset all filters",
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
    categoryAllMatches: "All matches",
    categoryRecommended: "Recommended for Focus",
    categoryDamage: "Damage",
    categoryClearAoe: "Clear / AoE",
    categoryControlSynergy: "Control & Synergy",
    categoryUtilityDefense: "Comfort & Defense",
    stageSelectorLabel: "Gem Stage",
    manaCostPrefix: "Mana",
    manaNoPenalty: "100% Mana (No penalty)",
    tierUntieredBadge: "No Tier",
    lineageBadge: "Lineage",
    matchesProfileBadgePrefix: "Matches Profile:",
    fillsGapBadgePrefix: "Closes Build Gap:",
    addsProducesPrefix: "Adds:",
    swiftExample: {
      compactValue: (value) => `+${value}% more DoT`,
      trigger: "Example",
      title: "Worked example · Damage over time",
      assumptions: "One application runs its full duration without a refresh. Direct hits and character stats are excluded.",
      without: "Without support",
      sustained: (bonus) => "With continuous uptime, " + bonus + " applies to damage over time per second. This does not predict total combat damage.",
    },
    lunarDurationExample: {
      durationEffectLabel: (value) => `+${value}% Duration`,
      trigger: "Example",
      title: (skillName, supportName) => `${skillName} & ${supportName}`,
      leadHighlightModifier: (gemModifier) => `${gemModifier} to base duration`,
      leadConnector: " adds ",
      leadAfterAdded: (perRageSeconds) =>
        ` in this example. The extra ${perRageSeconds} per Rage spent stays unchanged.`,
      multipleSourcesNote: (supportName, gemModifier, variantTotal) =>
        `Contribution of this gem only (${supportName}: ${gemModifier}) — separate from this variant's combined duration total (${variantTotal}).`,
      tableHeaderRage: "Rage",
      tableHeaderWithoutGem: "Without gem",
      tableHeaderWithGem: "With gem",
      tableHeaderGain: "Gain",
      takeawayLead: (rage, relativeGain) =>
        `At ${rage} Rage, that is ${relativeGain} total duration.`,
      takeawayExplanation: (skillName) =>
        `The added time stays the same while ${skillName} already lasts longer with more Rage.`,
      stageTwoVsOnePrefix: "Compared to Stage I, you gain ",
      footnoteStageOne: (minRage, maxRage) =>
        `Example without other duration bonuses. The calculation matches the in-game times observed for Stage I at ${minRage} and ${maxRage} Rage.`,
      footnoteStageTwo:
        "Example without other duration bonuses. Derived from the in-game test with Stage I. Stage II has not been measured separately yet.",
    },
    effectCondition: {
      timedChaos: (skill, value, lessDuration, projectileHit) =>
        `${skill} deals ${value}% more Chaos damage over time. The effect lasts ${lessDuration}% less time.` +
        (projectileHit ? " The projectile’s direct hit damage stays the same even if the debuff is already active." : ""),
      fireInfusionRing: (skill, value, fixedFirebolts) =>
        `${skill} launches ${value} additional projectiles. A ring of ${fixedFirebolts} firebolts forms only if the explosion consumes a Fire Infusion.` +
        (value === 2 && fixedFirebolts === 12 ? " Three fireballs do not guarantee 36 firebolts." : ""),
      coldInfusionNova: (skill, value) =>
        `${skill} launches ${value} additional projectiles, even with a Cold Infusion.`,
      rageGain: (skill, gain, attackSpeed) =>
        `${skill} grants up to ${gain} Rage per melee hit. At maximum Rage you gain no more.` +
        (attackSpeed ? ` Attack speed is increased by ${attackSpeed}% only below maximum Rage.` : ""),
      rageSpend: (skill, damage, cost, skipChance) =>
        `No bonus at ${cost - 1} Rage or less. At ${cost} Rage or more, ${skill} deals ${damage}% more damage and spends ${cost} Rage per use, not per hit.` +
        (skipChance ? ` You have a ${skipChance}% chance to skip spending Rage and keep the bonus.` : ""),
      bleedingTarget: (skill, value) =>
        `${skill} deals ${value}% more physical melee damage only against bleeding targets. An existing bleed is enough. With Bloodlust, ${skill} cannot inflict Bleeding itself.`,
      primedColdExposure: (skill, seconds) =>
        `Cold Exposure lasts ${seconds}s only if ${skill} itself freezes a primed enemy. Hitting an already frozen enemy can empower attacks but does not by itself inflict Exposure.`,
      coldExposure: (skill, seconds) =>
        `Cold Exposure lasts ${seconds}s and requires ${skill} itself to freeze the target. Freeze buildup or an already frozen target alone is not enough.`,
      fireExposure: (skill, seconds) =>
        `Fire Exposure lasts ${seconds}s and requires ${skill} itself to ignite the target. An already ignited target alone is not enough.`,
      lightningExposure: (skill, seconds) =>
        `Lightning Exposure lasts ${seconds}s and requires ${skill} itself to shock the target. An already shocked target alone is not enough.`,
      coldBlocked: (skill, seconds) =>
        `${skill} cannot freeze targets itself, so it cannot trigger ${seconds}s of Cold Exposure even if the target is already frozen.`,
      fireBlocked: (skill, seconds) =>
        `${skill} cannot ignite targets itself, so it cannot trigger ${seconds}s of Fire Exposure even if the target is already ignited.`,
      lightningBlocked: (skill, seconds) =>
        `${skill} cannot shock targets itself, so it cannot trigger ${seconds}s of Lightning Exposure even if the target is already shocked.`,
      selfBlocked: (skill, value) =>
        `${skill} cannot trigger the +${value}% cold damage buff even if the target is already frozen.`,
      selfRequired: (skill, value) =>
        `You gain the +${value}% cold damage buff only if ${skill} freezes the target itself. Freeze buildup alone is not enough.`,
      consumeFrozen: (skill, value) =>
        `${skill} deals ${value}% more damage when the hit consumes Freeze. With this support, ${skill} cannot freeze targets itself.`,
      heraldExplosionConsumeFrozen: (skill, value) =>
        `Applies only to ${skill}'s explosion, not the triggering attack: shattering one enemy alone is not enough — the explosion deals ${value}% more damage to a hit target only when it consumes that target's Freeze (surviving targets lose their Freeze). The explosion already cannot freeze even without this support.`,
      heavyStunEnduranceCharge: (skill, hasKnockback, state) => {
        if (state === "blocked") {
          return `${skill} cannot inflict a Heavy Stun itself, so it cannot trigger the chance for an Endurance Charge.`;
        }
        if (state === "proven") {
          return `You only have a chance to gain an Endurance Charge when ${skill}'s supported hit inflicts a Heavy Stun. The enemy must be Primed for Stun first.`;
        }
        const knockback = hasKnockback ? " Knockback alone is not enough." : "";
        return `You only have a chance to gain an Endurance Charge when ${skill}'s supported hit inflicts a Heavy Stun itself.${knockback}`;
      },
      heavyStunDamageBuff: (skill, triggeredBy, value, bonus, durationSeconds, state) => {
        const effect =
          bonus === "gainAsPhysical"
            ? `${value}% of your damage as extra Physical damage`
            : `${value}% more Spell damage`;
        if (state === "blocked") {
          return `${skill} cannot inflict a Heavy Stun itself, so it cannot trigger the bonus (${effect}).`;
        }
        const names = new Intl.ListFormat("en", { type: "disjunction" }).format(triggeredBy);
        const text = `Only when ${names} inflicts a Heavy Stun, you gain ${effect} for ${durationSeconds}s.`;
        const noHit = triggeredBy.includes(skill)
          ? ""
          : ` ${skill} itself does not hit and cannot trigger this.`;
        return state === "proven"
          ? `${text}${noHit} The enemy must be Primed for Stun first.`
          : `${text}${noHit} Hits build up stun based on their damage.`;
      },
      killExplosion: (triggeredBy, explosion) =>
        getKillExplosionText(triggeredBy, explosion, "en"),
      fullArmourBreakEnduranceCharge: (
        skill,
        breaksArmourFromPhysicalDamage,
        targetHasPhysicalHit,
        state,
      ) => {
        if (state === "blocked") {
          return `${skill} cannot break armour itself, so it cannot trigger the chance for an Endurance Charge.`;
        }
        if (!breaksArmourFromPhysicalDamage) {
          if (state === "proven") {
            return `You only have a chance to gain an Endurance Charge when ${skill} fully breaks an enemy's armour. This stage adds no armour break of its own.`;
          }
          return `For the Endurance Charge chance, ${skill} must fully break enemy armour itself. This stage adds no armour break of its own. ${skill} needs it from another source, e.g. a support.`;
        }
        if (targetHasPhysicalHit) {
          return `This stage breaks armour based on a portion of ${skill}'s physical hit damage. The Endurance Charge chance only triggers when that hit fully breaks the enemy's armour.`;
        }
        return `This stage only breaks armour with physical hit damage. The Endurance Charge chance only triggers when ${skill} fully breaks the armour that way.`;
      },
      eternalMark: (skill, markKind, durationSeconds) => {
        const rest = durationSeconds ? ` (${durationSeconds}s)` : "";
        switch (markKind) {
          case "freezingMark":
            return `On the first Freeze, ${skill} activates without being consumed and stays on the target for its remaining duration${rest}. A second Freeze activates and consumes it—this refreshes the Cold buff rather than stacking it.`;
          case "voltaicMark":
            return `On the first Electrocute, ${skill} activates without being consumed and stays on the target for its remaining duration${rest}. A second Electrocute activates and consumes it—this refreshes the Lightning buff rather than stacking it.`;
          case "snipersMark":
            return `On the first Critical Hit, ${skill} activates without being consumed and stays on the target for its remaining duration${rest}. A second Critical Hit triggers the bonus damage and Frenzy Charge again and consumes it.`;
          case "assassinsMark":
            return `On the first Immobilisation, ${skill} activates without being consumed and stays on the target for its remaining duration${rest}. A second Immobilisation applies Critical Weakness again and consumes it.`;
          case "bloodhoundsMark":
            return `On the first Heavy Stun, ${skill} activates without being consumed and stays on the target (duration pauses during Blood Loss). A second Heavy Stun or death with enough Blood Loss triggers Blood Explosion again and consumes it.`;
          default:
            return `On its first activation, ${skill} triggers without being consumed and stays on the target for its remaining duration${rest}. Only the second activation consumes the Mark.`;
        }
      },
      heraldConvertedAttackPart: (skill, value, partKind, convertedTo, conversionPercent, bonus) => {
        const partNoun = partKind === "bolt" ? "bolt" : "explosion";
        const intro = `${skill}'s ${partNoun} deals Attack damage and converts all (${conversionPercent}%) of its Physical damage to ${convertedTo}.`;
        if (bonus.kind === "gainAsElement") {
          return `${intro} Only this ${partNoun} gains ${value}% of damage as extra ${bonus.gainElement} damage (no bonus to the triggering attack or the whole build, and not a flat total-damage multiplier). The ${bonus.lessPercent}% less ${bonus.lessElements[0]} and ${bonus.lessElements[1]} damage penalty applies only to those damage portions on the ${partNoun}.`;
        }
        return `${intro} Only this ${partNoun} gains ${value}% more Elemental damage — no bonus to the triggering attack or the whole build.`;
      },
      hitOnlyPartOverDoT: (skill, value, bonus) => {
        if (bonus.kind === "gainAsElement") {
          return `Applies only to ${skill}'s direct hit (${value}% of damage as extra ${bonus.gainElement} damage; ${bonus.lessPercent}% less ${bonus.lessElements[0]} and ${bonus.lessElements[1]} damage only on those hit portions) — not to its Damage over Time.`;
        }
        return `Applies only to Elemental damage from ${skill}'s direct hit (${value}% more Elemental damage) — not to its Damage over Time.`;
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
          return `Two independent hit-damage bonuses for ${skill} on Low Life (${thresholdPercent}% or less of each one's maximum Life): ${targetLowLifeMoreDamage}% more hit damage against targets on Low Life, and ${selfLowLifeMoreDamage}% more hit damage while you are on Low Life. Above the threshold, no bonus applies; when both are on Low Life, both conditions can be met.`;
        }
        if (targetLowLifeMoreDamage !== undefined) {
          return `Applies to ${skill} hits: ${targetLowLifeMoreDamage}% more hit damage against targets on Low Life (${thresholdPercent}% or less of their maximum Life). Above that threshold, no bonus applies.`;
        }
        return `Applies to ${skill} hits: ${selfLowLifeMoreDamage ?? 0}% more hit damage while you are on Low Life (${thresholdPercent}% or less of your maximum Life). Above that threshold, no bonus applies.`;
      },
    },
    eternalMarkCoreEffectLabel: "Not Consumed on 1st Activation",
    coreEffectsHeading: "Core Effects",
    tradeoffsHeading: "Trade-offs & Restrictions",
    curatedNoteHeading: "Playstyle & Feel Note",
    usedInOtherSlotPrefix: "Already used in:",
    usedInOtherSlotFamilyNote: "same gem family",
    socketedBadge: "Socketed",
    previewStageBadge: "Preview",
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
    metaSkillBadge: "Meta Skill",
    metaSectionTitle: "Socketable Active Skills",
    metaSectionHintPrefix: "This Meta skill can socket",
    metaSectionHintSuffix:
      "directly into its gem sockets (shares the 2–5 socket limit with supports).",
    metaSearchPlaceholder:
      "Filter compatible active skills (e.g. Freezing Mark)...",
    metaCompatibleCountSuffix: "compatible active skills",
    metaAlreadyInBuildBadge: "Also on Macro Board",
    metaSocketedSkillBadge: "Socketed Skill",
    metaEmptySearchHint: "No compatible active skills match your filter.",
    metaShowAllButtonPrefix: "Show all",
    metaShowLessButton: "Show fewer",
    metaSkillDescriptionTrigger: "Description",
    metaSkillDescriptionAriaPrefix: "Show full description for",
    targetFilterLabel: "Support applies to",
    targetFilterAll: "All",
    targetFilterMainPrefix: "Main:",
    targetFilterSocketed: "Socketed Skills",
    targetScopeAllLabel: "Supports all",
    targetScopeMainOnlyPrefix: "Only",
    targetScopeSocketedOnlyPrefix: "Only",
    targetScopeMixedPrefix: "Supports",
    targetScopeUnnamedSecondary: "this gem's additional skill",
    targetScopeSecondaryOnly: (main, secondary) =>
      `Only affects ${secondary}, not ${main} itself`,
    targetScopeMainAndSecondary: (main, secondary) =>
      `Affects ${main} and ${secondary}`,
    targetScopeMainWithoutSecondary: (main) => `Only affects ${main} itself`,
    rankingReasonKindProvenConflict: "Cannot apply",
    rankingReasonKindLocalConflict: "Conflict",
    rankingReasonKindLocalTradeoff: "Local trade-off",
    rankingReasonKindOpenCondition: "Works under a condition",
    rankingReasonKindConditionalSynergy: "Known prerequisite",
    rankingReasonKindProvenSynergy: "Proven synergy",
    rankingReasonKindDirectBenefit: "Direct fit",
    rankingReasonTargetMainPrefix: "Main skill",
    rankingReasonTargetSocketedPrefix: "Socketed",
    rankingReasonStageAttributionPrefix: "Family rank from Stage",
    rankingReasonStageAttributionLineagePrefix: "Family rank from",
  },
  comboOverview: {
    sectionTitle: "Combo Loop & Synergies",
    sectionSubtitle:
      "See how your skills and supports interlock in combat, close true setup gaps, and review the buffs and debuffs your build applies automatically.",
    emptyTitle: "No skills to analyze yet",
    emptyDescription:
      "Add active skills or Spirit buffs on the Macro Board first to see your active combo loop, open setup gaps, optional synergies, and active effects.",
    activeCombosBadgeSingular: "active synergy",
    activeCombosBadgePlural: "active synergies",
    missingSetupsBadgeSingular: "open setup gap",
    missingSetupsBadgePlural: "open setup gaps",
    optionalSynergiesBadgeSingular: "optional synergy",
    optionalSynergiesBadgePlural: "optional synergies",
    activeEffectsBadgeSingular: "active effect",
    activeEffectsBadgePlural: "active effects",
    unusedResourcesBadgeSingular: "unused combo resource",
    unusedResourcesBadgePlural: "unused combo resources",
    allSetupsCoveredBadge: "All core setups covered",
    quietStateHint:
      "No active combo synergies, open setup gaps, or automatic effects detected yet. Add setup/payoff skills or mechanic-adding supports to see live synergies.",
    activeLinksHeading: "Your Active Combo Loop",
    activeLinksSubtitle:
      "Click any skill node to tune its supports directly in the Support Lab.",
    flowProducerColumn: "Triggers & Setup",
    flowMechanicColumn: "Mechanic",
    flowConsumerColumn: "Payoffs & Effects",
    selfComboBadge: "Self-Combo",
    viaSupportPrefix: "via",
    missingSetupsHeading: "Open Setup Gaps",
    missingSetupsSubtitle:
      "These skills rely on a mechanic that nothing in your build currently produces.",
    missingSetupPrefix: "Missing Setup:",
    neededByLabel: "Needed by:",
    optionalSynergiesHeading: "Optional Synergies & Optimizations",
    optionalSynergiesSubtitle:
      "Nice-to-have bonuses — these skills already work well without them.",
    optionalBadge: "Optional",
    optionalWorksWithoutHint: "Works fine without it",
    optionalExpandAction: "Show options",
    optionalCollapseAction: "Hide options",
    suggestedSkillsHeading: "Add Setup Skill (1-click)",
    addSetupSkillTitlePrefix: "Add to Setup / Generator:",
    matchesProfileShort: "Profile",
    noSkillSuggestions: "No additional setup skills available for this.",
    noWeaponCompatibleSkills: "No matching skill for your current weapon.",
    showWeaponSwapToggle: "Show weapon-swap skills",
    weaponSwapHeading: "Requires weapon swap",
    suggestedSupportsHeading: "Or solve via Compatible Support",
    recommendedSlotsPrefix: "Best fit:",
    moreSlotsSingular: "more skill",
    moreSlotsPlural: "more skills",
    hideMoreSlots: "Show fewer",
    otherCompatibleSlotsLabel: "Other compatible skills:",
    spiritSlotTag: "Spirit",
    openSupportLabAction: "Open in Support Lab",
    alreadyUsedBadge: "In Build",
    lineageBadge: "Lineage",
    tierPrefix: "T",
    noSupportSuggestions:
      "No RPN-compatible support adds this to your current skills.",
    activeEffectsHeading: "Active Buffs, Debuffs & Control",
    activeEffectsSubtitle:
      "Your build applies these effects automatically — no extra consumer needed.",
    hybridResourceNote: "Active passively · optionally consumable",
    appliedByLabel: "Applied by:",
    unusedResourcesHeading: "Unused Combo Resources",
    unusedResourcesSubtitle:
      "Your build generates these combo resources, but no skill spends or triggers them yet.",
    producedByLabel: "Produced by:",
    slotMechanicsHeading: "Combo Mechanics",
    slotProducesPrefix: "Produces",
    slotConsumesPrefix: "Consumes",
    slotMissingPrefix: "Missing",
    slotSelfTarget: "Self",
    slotViaSupportSuffix: "Support",
    chargesToAllies: (passive) => `${passive} gives your Charges to your Allies. You gain none.`,
    chargesSwapped: (passive, swaps) =>
      `With ${passive}, you gain ${swaps.map(({ gained, insteadOf }) => `${gained} instead of ${insteadOf}`).join(" and ")}.`,
  },
  skillPicker: {
    modalTitleAdd: "Add Skill",
    modalTitleAddSpirit: "Add Spirit Skill",
    modalTitleReplace: "Change Skill",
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
    noResultsTitle: "No skills match the current filter combination.",
    noResultsHint:
      "Try clearing the damage type filter or searching across all skills.",
    searchAllSkillsButton: "Search all skills",
    resetFiltersButton: "Reset filters",
    currentSkillBadge: "Current",
    alreadyInBuildBadge: "In Build",
    selectSkillAction: "Select",
    close: "Close",
  },
  radarChart: {
    macroHeading: "Active Support Profile",
    comparisonHeading: "Variant Profile Radar",
    neutralReferenceLabel: "Dashed line = Neutral baseline (0%)",
    neutralShort: "Neutral",
    emptyBaselineHint:
      "Baseline profile — socket supports to shape this skill's strengths and trade-offs.",
    hoverAxisHint: "Hover or select any axis to inspect exact orientation values.",
    activeBadge: "Active",
    editingBadge: "Editing",
    axisDamage: "Damage",
    axisSpeedFeel: "Speed & Feel",
    axisAoeClear: "AoE & Clear",
    axisControlSynergy: "Control & Synergy",
    axisManaComfort: "Mana & Comfort",
    valueManaSuffix: "Mana",
    valueAreaSuffix: "Area",
    valueProjSuffix: "Proj",
    valueChainSuffix: "Chain",
    valuePierceSuffix: "Pierce",
    valueForkLabel: "Fork",
    valueAftershockLabel: "Splash",
    valueScorePrefix: "Score",
    valueQualitativeSuffix: "qual.",
    valueComfortSuffix: "comfort",
    valueTradeoffSingular: "trade-off",
    valueTradeoffPlural: "trade-offs",
    contributorsPrefix: "From:",
    noContributorsForAxis: "No socketed support affects this axis",
    svgAriaPrefix: "5-axis radar chart comparing support profile for",
  },
  socketBar: {
    regionAriaPrefix: "Skill socket bar for",
    activeSkillBadge: "Active Skill",
    coreEffectsHeading: "Core Effects",
    coreEffectsLevelRange: "Lv. 1–20",
    partOfSkillPrefix: "Part of",
    qualityEffectsHeading: "Quality Bonus (20%)",
    moreCoreEffectsSuffix: "more effects",
    emptySocketLabel: "Empty Support Socket",
    emptySocketClickHint: "Click to configure supports",
    emptySocketAria: "Empty support socket — click to configure supports",
    lockedSocketLabel: "Locked Support Socket",
    lockedSocketHint: "Increase Socket Limit to unlock this slot",
    supportsRowLabel: "Supports",
    effectsRowLabel: "Effects",
    unknownSupportLabel: "Unknown support",
    overLimitBadge: "Over socket limit",
    lineageBadge: "Lineage",
    tierPrefix: "Tier",
    manaCostSuffix: "Mana",
    removeSupportAriaPrefix: "Remove support",
    removeSupportClickHint: "Click to remove",
    jumpToSupportAriaPrefix: "Jump to support card",
    jumpToSupportClickHint: "Click to scroll to support card",
    socketedSkillBadge: "Socketed Active Skill",
    removeSocketedSkillAriaPrefix: "Remove socketed skill",
    metaSkillTagPrefix: "Skill",
  },
  scalingTooltip: {
    ruleOfThumbLabel: "Rule of thumb",
    explainAriaPrefix: "Explain",
  },
  keywordTooltip: {
    badgeLabel: "PoE 2",
    explainAriaPrefix: "PoE 2 keyword",
    backButtonLabel: "Back",
    drillDownHint: "Click highlighted terms for details",
    inspectTermAriaPrefix: "Inspect keyword",
  },
  socketSummary: {
    regionAriaLabel: "Active scaling & mechanics summary",
    moreSuffix: "more",
    overflowAriaPrefix: "Show more active mechanics",
    overflowTooltipHeading: "Additional active mechanics",
    contributorsHeading: "Contributing Supports",
    conditionalBadge: "cond.",
    damageShare: (percent) => `applies to ${percent}% of the damage`,
    conditionalHint: "Includes conditional bonuses",
  },
  boardAssessment: {
    before: "Before",
    after: "After",
    alternatives: "Optional profile changes for",
    checkSource:
      "Check which skill, support or item supplies this effect before it is needed.",
    pick: "Find a skill",
    goals: "Goal coverage",
    mechanics: "Mechanical consistency",
    empty: "Add your first skill to check how the build works.",
    noGoals: "No goals selected. You can still add skills.",
    quiet: "No interactions to assess yet.",
    evidenced: "Evidenced",
    open: "Open",
    unknown: "Cannot assess",
    conditional: "Conditional",
    met: "Met",
    conflict: "Conflict",
    unassessable: "Cannot assess",
    primary: "Primary",
    links: "Potential links",
    customTag: "No rule for this custom goal.",
    missingData: "Required build data is missing.",
    unmodeledDefense: "This defense is not modeled yet.",
    noSource: "No source planned yet.",
    application: "Check how the effect is applied.",
    trigger: "Check the trigger.",
    requires: "Requires",
    switch:
      "Casting this setup manually may require a weapon set or form change. Check the sequence.",
    excludes: "This main attack excludes the selected form",
    optional: "Optional effect without a known source",
    socketedSkill: "Socketed skill",
    support: "Support",
    skill: "Skill",
    absent: "Missing from the catalog",
    slot: "Slot",
    jump: "Go to slot",
    possible: "Check trigger and uptime.",
  },
  storage: {
    saveErrorBanner:
      "Could not save changes to browser storage (localStorage may be full or disabled).",
    unreadableTitle: "Saved builds could not be loaded",
    unreadableSecured:
      "The planner cannot read some or all of your saved builds. Their original data is backed up in this browser. This notice comes back on every start until you delete the backup.",
    unreadableNotSecured:
      "The planner cannot read some or all of your saved builds, and backing up their original data failed. The browser storage is probably full. To keep that data, new changes are not being saved. Download the raw data, then delete it here to save again.",
    unreadableDownload: "Download raw data",
    unreadableDeleteBackup: "Delete backup",
    unreadableDeleteRaw: "Delete raw data",
    unreadableDeletePrompt: "Permanently delete the data that could not be read?",
    unreadableClose: "Close",
    unreadableDeletedToast: "Unreadable data deleted.",
    buildCreatedToast: "Build created.",
    buildDuplicatedToast: "Build duplicated.",
    buildDeletedToast: "Build deleted.",
    setupSkillAddedToastPrefix: "Added",
    setupSkillAddedToastSuffix: "with Setup / Generator focus.",
    grantedSkillAddedToastSuffix: "is now on the Macro Board.",
    variantActivatedToastPrefix: "Active variant set to",
    variantActivatedToastSuffix: "— Macro Board & Combo Loop updated.",
  },
  footer: {
    disclaimer:
      "Not affiliated with, endorsed, sponsored, or specifically approved by Grinding Gear Games. Path of Exile 2 and all related content and assets are property of Grinding Gear Games.",
    licenseLabel: "Source code: GPLv3",
    githubLabel: "GitHub",
  },
};
