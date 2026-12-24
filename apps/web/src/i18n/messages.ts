import { getFocusTagLabel } from "@poe2-planner/domain";
import type {
  ProfileFocusReasonCode,
  ProfileFocusStatus,
  ProfilePlausibilityFinding,
  ProfilePlausibilityFindingCode,
  ProfilePlausibilityStatus,
  ProfileSection,
  ProfileSkillInteraction,
  SupportedLocale,
} from "@poe2-planner/domain";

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
  readonly navigation: {
    readonly ariaLabel: string;
    readonly tabProfile: string;
    readonly tabMacro: string;
    readonly tabCombos: string;
    readonly tabSupports: string;
    readonly tabTree: string;
    readonly profileTagsSingular: string;
    readonly profileTagsPlural: string;
    readonly treeSoonMeta: string;
    readonly treeNodesSuffix: string;
    readonly pulseGapsSingular: string;
    readonly pulseGapsPlural: string;
    readonly pulseGapsTitle: string;
    readonly pulseCombosSingular: string;
    readonly pulseCombosPlural: string;
    readonly pulseOptionalSingular: string;
    readonly pulseOptionalPlural: string;
    readonly pulseHealthyTooltip: string;
    readonly quickProfileTitle: string;
    readonly shortcutHintPrefix: string;
    readonly tooltipProfileDesc: string;
    readonly tooltipProfileNoTags: string;
    readonly tooltipMacroDesc: string;
    readonly tooltipMacroSkillsSingular: string;
    readonly tooltipMacroSkillsPlural: string;
    readonly tooltipMacroNoSkills: string;
    readonly tooltipCombosDesc: string;
    readonly tooltipCombosEmpty: string;
    readonly tooltipCombosNoneDetected: string;
    readonly tooltipSupportsDesc: string;
    readonly tooltipSupportsActivePrefix: string;
    readonly tooltipSupportsSocketsSuffix: string;
    readonly tooltipSupportsEmpty: string;
    readonly tooltipTreeDesc: string;
    readonly supportLabEmptyTitle: string;
    readonly supportLabEmptyDescription: string;
    readonly supportLabEmptyCta: string;
  };
  readonly passiveTreePreview: {
    readonly sectionTitle: string;
    readonly comingSoonBadge: string;
    readonly heading: string;
    readonly description: string;
    readonly buildContextHeading: string;
    readonly classSummaryLabel: string;
    readonly focusTagsLabel: string;
    readonly focusTagsEmpty: string;
    readonly importedNodesLabel: string;
    readonly importedNodesEmpty: string;
    readonly featureBfsTitle: string;
    readonly featureBfsDescription: string;
    readonly featurePathTitle: string;
    readonly featurePathDescription: string;
    readonly featureSyncTitle: string;
    readonly featureSyncDescription: string;
    readonly editProfileButton: string;
    readonly backToMacroButton: string;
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
    readonly coach: {
      readonly focused: string;
      readonly check: string;
      readonly good: string;
      readonly start: string;
      readonly damage: string;
      readonly wide: string;
      readonly why: string;
      readonly more: string;
      readonly show: string;
      readonly one: string;
      readonly keep: string;
      readonly open: string;
      readonly apply: string;
      readonly undo: string;
      readonly done: string;
      readonly linked: string;
      readonly extra: string;
      readonly gap: string;
      readonly unknown: string;
      readonly spread: string;
      readonly shred: string;
      readonly fire: string;
      readonly source: string;
      readonly KEEP_IDENTITY: string;
      readonly SWITCH_IDENTITY: string;
      readonly ADD_DAMAGE: string;
      readonly REDUCE_SPREAD: string;
      readonly add: string;
      readonly remove: string;
      readonly limit: string;
    };
    readonly overview: {
      readonly mechanics: string;
      readonly focus: string;
      readonly direction: string;
      readonly offensive: string;
      readonly defensive: string;
      readonly explain: string;
      readonly conflicts: (count: number) => string;
      readonly excess: (count: number) => string;
      readonly mechanicsHelp: string;
      readonly planning: string;
      readonly hidePlan: string;
      readonly treeSource: string;
      readonly treeOption: string;
      readonly resourceStage: Record<"profile" | "skills" | "tree", string>;
      readonly trigger: Record<"melee" | "ignite" | "totem" | "bleed" | "hit" | "stun" | "infusion", string>;
      readonly focusHelp: string;
      readonly limits: string;
      readonly noEvidence: string;
      readonly typical: string;
      readonly active: string;
      readonly option: string;
      readonly conversion: string;
      readonly convert: (skill: string, percent: number, from: string, to: string) => string;
      readonly remaining: (percent: number, from: string) => string;
      readonly interactions: string;
      readonly interaction: Record<ProfileSkillInteraction, string>;
      readonly plausibility: Record<ProfilePlausibilityStatus, string>;
      readonly spread: Record<ProfileFocusStatus, string>;
      readonly reasons: Record<ProfileFocusReasonCode, string>;
      readonly findings: Record<ProfilePlausibilityFindingCode, string>;
    };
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
    readonly pickerHeading: string;
    readonly empty: string;
    readonly reset: string;
    readonly clearAllTags: string;
    readonly next: string;
    readonly back: string;
    readonly primaryIdentity: string;
    readonly primaryDamage: string;
    readonly derived: string;
    readonly explicit: string;
    readonly removeTagAriaPrefix: string;
    readonly customTagBadge: string;
    readonly guide: Record<ProfileSection, { question: string; hint: string }>;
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
    readonly skillsCountSingular: string;
    readonly skillsCountPlural: string;
    readonly activeCountSuffix: string;
    readonly spiritCountSuffix: string;
    readonly addSkillButton: string;
    readonly addSpiritSkillButton: string;
    readonly spiritReservedSuffix: string;
    readonly emptyActiveTitle: string;
    readonly emptyActiveDescription: string;
    readonly emptySpiritTitle: string;
    readonly emptySpiritDescription: string;
    readonly emptySlotLabel: string;
    readonly chooseSkillButton: string;
    readonly changeSkillButton: string;
    readonly removeSlotButton: string;
    readonly removeSlotAria: string;
    readonly focusLabel: string;
    readonly focusSelectAria: string;
    readonly optimizeSupportsButton: string;
    readonly supportsSummaryHeading: string;
    readonly noSupportsYet: string;
    readonly supportsCountSuffix: string;
    readonly variantsCountSingular: string;
    readonly variantsCountPlural: string;
    readonly activeVariantPrefix: string;
    readonly unknownSkillWarning: string;
    readonly spiritUnit: string;
    readonly radarToggleOpen: string;
    readonly radarToggleClose: string;
  };
  readonly buildSupportOverview: {
    readonly sectionTitle: string;
    readonly activeSupportsCountSuffix: string;
    readonly skillsWithSupportsSuffix: string;
    readonly noConflictsBadge: string;
    readonly duplicateNoticeSingular: string;
    readonly duplicateNoticePlural: string;
    readonly sameFamilyTag: string;
    readonly exactDuplicateTag: string;
    readonly emptyHint: string;
  };
  readonly variantComparison: {
    readonly sectionTitle: string;
    readonly sectionSubtitle: string;
    readonly maxVariantsBadgeSuffix: string;
    readonly newVariantButton: string;
    readonly newVariantPlaceholder: string;
    readonly newVariantCreateAction: string;
    readonly duplicateVariantButton: string;
    readonly renameVariantButton: string;
    readonly renameSaveButton: string;
    readonly deleteVariantButton: string;
    readonly activeInMacroBadge: string;
    readonly macroActiveShortBadge: string;
    readonly macroUseShortButton: string;
    readonly editingBadge: string;
    readonly baselineBadge: string;
    readonly setAsBaselineButton: string;
    readonly editVariantButton: string;
    readonly selectVariantToEditAriaPrefix: string;
    readonly adoptAsActiveButton: string;
    readonly activeAlreadyButton: string;
    readonly emptyVariantsHint: string;
    readonly singleVariantCompareHint: string;
    readonly limitReachedHint: string;
    readonly noSupportsInVariant: string;
    readonly dimDamageTitle: string;
    readonly dimDamageApproxBadge: string;
    readonly dimDamageConditionalHint: string;
    readonly dimDamageWhyToggleOpen: string;
    readonly dimDamageWhyToggleClose: string;
    readonly detailsToggleOpen: string;
    readonly detailsToggleClose: string;
    readonly detailsFeelNotesHeading: string;
    readonly detailsTradeoffsHeading: string;
    readonly dimDamageHitLabel: string;
    readonly dimDamageSpeedLabel: string;
    readonly dimDamageBreakdownEmpty: string;
    readonly dimDamageQualitativeHeading: string;
    readonly dimSpeedFeelTitle: string;
    readonly dimSpeedRatingSlower: string;
    readonly dimSpeedRatingNeutral: string;
    readonly dimSpeedRatingFaster: string;
    readonly dimSpeedRatingSnappy: string;
    readonly dimAoeClearTitle: string;
    readonly dimAoeRatingReduced: string;
    readonly dimAoeRatingNeutral: string;
    readonly dimAoeRatingImproved: string;
    readonly dimAoeRatingStrong: string;
    readonly dimAoeAreaSuffix: string;
    readonly dimAoeProjSuffix: string;
    readonly dimAoeChainSuffix: string;
    readonly dimAoePierceSuffix: string;
    readonly dimAoeForkBadge: string;
    readonly dimAoeAftershockBadge: string;
    readonly dimAoeNone: string;
    readonly dimControlSynergyTitle: string;
    readonly dimControlProducesLabel: string;
    readonly dimControlClosesGapBadge: string;
    readonly dimControlNone: string;
    readonly dimCostsTradeoffsTitle: string;
    readonly dimCostsManaLabel: string;
    readonly dimCostsNoDrawbacks: string;
    readonly dimCostsCooldownPrefix: string;
    readonly dimCostsBuildConflictHeading: string;
    readonly dimCostsBuildConflictExact: string;
    readonly dimCostsBuildConflictFamily: string;
    readonly deltaVsBaselineSuffix: string;
    readonly deltaSameAsBaseline: string;
    readonly presetNames: readonly [string, string, string];
  };
  readonly supportExplorer: {
    readonly backToMacroBoard: string;
    readonly workbenchBadge: string;
    readonly roleLabelPrefix: string;
    readonly focusControlLabel: string;
    readonly focusSwitcherAria: string;
    readonly defaultFocusOptionSuffix: string;
    readonly defaultFocusActiveHint: string;
    readonly defaultFocusPrefix: string;
    readonly resetFocusButton: string;
    readonly spiritSkillBadge: string;
    readonly switchSlotLabel: string;
    readonly defaultVariantName: string;
    readonly editingVariantContextLabel: string;
    readonly editingVariantQuickSwitchAria: string;
    readonly editingVariantEmptyHint: string;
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
    readonly curatedBadgeTitle: string;
    readonly matchesProfileBadgePrefix: string;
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
    readonly metaSkillBadge: string;
    readonly metaSectionTitle: string;
    readonly metaSectionHintPrefix: string;
    readonly metaSectionHintSuffix: string;
    readonly metaSearchPlaceholder: string;
    readonly metaCompatibleCountSuffix: string;
    readonly metaAlreadyInBuildBadge: string;
    readonly metaSocketedSkillBadge: string;
    readonly metaEmptySearchHint: string;
    readonly metaShowAllButtonPrefix: string;
    readonly metaShowLessButton: string;
    readonly metaSkillDescriptionTrigger: string;
    readonly metaSkillDescriptionAriaPrefix: string;
    readonly targetFilterLabel: string;
    readonly targetFilterAll: string;
    readonly targetFilterMainPrefix: string;
    readonly targetFilterSocketed: string;
    readonly targetScopeAllLabel: string;
    readonly targetScopeMainOnlyPrefix: string;
    readonly targetScopeSocketedOnlyPrefix: string;
    readonly targetScopeMixedPrefix: string;
  };
  readonly comboOverview: {
    readonly sectionTitle: string;
    readonly sectionSubtitle: string;
    readonly emptyTitle: string;
    readonly emptyDescription: string;
    readonly activeCombosBadgeSingular: string;
    readonly activeCombosBadgePlural: string;
    readonly missingSetupsBadgeSingular: string;
    readonly missingSetupsBadgePlural: string;
    readonly optionalSynergiesBadgeSingular: string;
    readonly optionalSynergiesBadgePlural: string;
    readonly activeEffectsBadgeSingular: string;
    readonly activeEffectsBadgePlural: string;
    readonly unusedResourcesBadgeSingular: string;
    readonly unusedResourcesBadgePlural: string;
    readonly unconsumedBadgeSingular: string;
    readonly unconsumedBadgePlural: string;
    readonly allSetupsCoveredBadge: string;
    readonly quietStateHint: string;
    readonly activeLinksHeading: string;
    readonly activeLinksSubtitle: string;
    readonly flowProducerColumn: string;
    readonly flowMechanicColumn: string;
    readonly flowConsumerColumn: string;
    readonly selfComboBadge: string;
    readonly viaSupportPrefix: string;
    readonly missingSetupsHeading: string;
    readonly missingSetupsSubtitle: string;
    readonly missingSetupPrefix: string;
    readonly neededByLabel: string;
    readonly optionalSynergiesHeading: string;
    readonly optionalSynergiesSubtitle: string;
    readonly optionalBadge: string;
    readonly optionalWorksWithoutHint: string;
    readonly optionalExpandAction: string;
    readonly optionalCollapseAction: string;
    readonly suggestedSkillsHeading: string;
    readonly addSetupSkillTitlePrefix: string;
    readonly matchesProfileShort: string;
    readonly noSkillSuggestions: string;
    readonly noWeaponCompatibleSkills: string;
    readonly showWeaponSwapToggle: string;
    readonly weaponSwapHeading: string;
    readonly suggestedSupportsHeading: string;
    readonly fitsSlotsPrefix: string;
    readonly recommendedSlotsPrefix: string;
    readonly moreSlotsSingular: string;
    readonly moreSlotsPlural: string;
    readonly hideMoreSlots: string;
    readonly otherCompatibleSlotsLabel: string;
    readonly spiritSlotTag: string;
    readonly openSupportLabShort: string;
    readonly openSupportLabAction: string;
    readonly alreadyUsedBadge: string;
    readonly lineageBadge: string;
    readonly tierPrefix: string;
    readonly noSupportSuggestions: string;
    readonly activeEffectsHeading: string;
    readonly activeEffectsSubtitle: string;
    readonly hybridResourceNote: string;
    readonly appliedByLabel: string;
    readonly unusedResourcesHeading: string;
    readonly unusedResourcesSubtitle: string;
    readonly unconsumedHeading: string;
    readonly unconsumedSubtitle: string;
    readonly producedByLabel: string;
    readonly slotMechanicsHeading: string;
    readonly slotProducesPrefix: string;
    readonly slotConsumesPrefix: string;
    readonly slotMissingPrefix: string;
    readonly slotSelfTarget: string;
    readonly slotViaSupportSuffix: string;
  };
  readonly skillPicker: {
    readonly modalTitleAdd: string;
    readonly modalTitleAddSpirit: string;
    readonly modalTitleReplace: string;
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
    readonly alreadyInBuildBadge: string;
    readonly selectSkillAction: string;
    readonly close: string;
  };
  readonly radarChart: {
    readonly macroHeading: string;
    readonly comparisonHeading: string;
    readonly neutralReferenceLabel: string;
    readonly neutralShort: string;
    readonly emptyBaselineHint: string;
    readonly hoverAxisHint: string;
    readonly activeBadge: string;
    readonly editingBadge: string;
    readonly axisDamage: string;
    readonly axisSpeedFeel: string;
    readonly axisAoeClear: string;
    readonly axisControlSynergy: string;
    readonly axisManaComfort: string;
    readonly valueManaSuffix: string;
    readonly valueAreaSuffix: string;
    readonly valueProjSuffix: string;
    readonly valueChainSuffix: string;
    readonly valuePierceSuffix: string;
    readonly valueForkLabel: string;
    readonly valueAftershockLabel: string;
    readonly valueScorePrefix: string;
    readonly valueQualitativeSuffix: string;
    readonly valueComfortSuffix: string;
    readonly valueTradeoffSingular: string;
    readonly valueTradeoffPlural: string;
    readonly contributorsPrefix: string;
    readonly noContributorsForAxis: string;
    readonly svgAriaPrefix: string;
  };
  readonly socketBar: {
    readonly regionAriaPrefix: string;
    readonly activeSkillBadge: string;
    readonly emptySocketLabel: string;
    readonly emptySocketClickHint: string;
    readonly emptySocketAria: string;
    readonly lockedSocketLabel: string;
    readonly lockedSocketHint: string;
    readonly supportsRowLabel: string;
    readonly effectsRowLabel: string;
    readonly unknownSupportLabel: string;
    readonly overLimitBadge: string;
    readonly lineageBadge: string;
    readonly tierPrefix: string;
    readonly manaCostSuffix: string;
    readonly removeSupportAriaPrefix: string;
    readonly removeSupportClickHint: string;
    readonly socketedSkillBadge: string;
    readonly removeSocketedSkillAriaPrefix: string;
    readonly metaSkillTagPrefix: string;
  };
  readonly scalingTooltip: {
    readonly ruleOfThumbLabel: string;
    readonly explainAriaPrefix: string;
  };
  readonly keywordTooltip: {
    readonly badgeLabel: string;
    readonly explainAriaPrefix: string;
    readonly backButtonLabel: string;
    readonly drillDownHint: string;
    readonly inspectTermAriaPrefix: string;
  };
  readonly socketSummary: {
    readonly regionAriaLabel: string;
    readonly moreSuffix: string;
    readonly overflowAriaPrefix: string;
    readonly overflowTooltipHeading: string;
    readonly contributorsHeading: string;
    readonly conditionalBadge: string;
    readonly conditionalHint: string;
  };
  readonly storage: {
    readonly saveErrorBanner: string;
    readonly buildCreatedToast: string;
    readonly buildDuplicatedToast: string;
    readonly buildDeletedToast: string;
    readonly defaultSlotsCreatedToast: string;
    readonly setupSkillAddedToastPrefix: string;
    readonly setupSkillAddedToastSuffix: string;
    readonly variantActivatedToastPrefix: string;
    readonly variantActivatedToastSuffix: string;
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
  navigation: {
    ariaLabel: "Build workspace navigation",
    tabProfile: "Build Profile",
    tabMacro: "Macro Board",
    tabCombos: "Combo Loop",
    tabSupports: "Support Lab",
    tabTree: "Passive Tree",
    profileTagsSingular: "Tag",
    profileTagsPlural: "Tags",
    treeSoonMeta: "Soon",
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
      "Milestone 2 preview: Multi-source BFS pathing and Notable recommendations for your build.",
    supportLabEmptyTitle: "No active skill selected yet",
    supportLabEmptyDescription:
      "Assign at least one active skill on the Macro Board to explore compatible support gems, configure 2–5 sockets, and compare variants.",
    supportLabEmptyCta: "Go to Macro Board",
  },
  passiveTreePreview: {
    sectionTitle: "Passive Tree · Notable-Advisor",
    comingSoonBadge: "Milestone 2 · Coming Soon",
    heading: "Passive Tree pathing & Notable-Advisor",
    description:
      "The Passive Tree workspace will recommend high-value Notables & Keystones based on your build's focus tags and active skills — including minimal travel-point cost and interactive planning.",
    buildContextHeading: "Active Build Context Ready for Tree Analysis",
    classSummaryLabel: "Class & Ascendancy",
    focusTagsLabel: "Focus Tags",
    focusTagsEmpty: "None selected yet — add tags in Build Profile",
    importedNodesLabel: "Imported Passive Nodes",
    importedNodesEmpty: "0 (PoB2 import coming in Milestone 2)",
    featureBfsTitle: "Multi-Source BFS Pathing",
    featureBfsDescription:
      "Calculates exact point costs and efficiency per point from your class start or imported PoB2 tree.",
    featurePathTitle: "SVG Path Preview & Pinning",
    featurePathDescription:
      "Inspect shortest travel routes directly in-browser and pin target Notables with live distance recalculation.",
    featureSyncTitle: "Synced with Your Build",
    featureSyncDescription:
      "Automatically reads your Focus Tags and Macro Board skills so recommendations match your real combo loop.",
    editProfileButton: "Edit Build Profile",
    backToMacroButton: "Back to Macro Board",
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
    coach: {
      focused: "A clear focus can still lack a mechanical link.",
      check: "Check these connections",
      good: "These goals work together",
      start: "Choose a form or combat style to start.",
      damage: "Pick a damage type for your main skill.",
      wide: "Several goals compete for focus. Pick one main direction.",
      why: "Why?",
      more: "More findings",
      show: "Show alternatives",
      one: "Preview change",
      keep: "Keep anyway",
      open: "Reopen coach",
      apply: "Apply recommendation",
      undo: "Undo",
      done: "Profile updated",
      linked: "Matching choice",
      extra: "Additional focus",
      gap: "Unresolved link",
      unknown: "Not assessed",
      spread: "These goals share the same focus allowance.",
      shred: "Shred is a melee attack. Its Ice Fragments against frozen enemies do not make it a primary ranged attack.",
      fire: "No direct Wolf skill in the catalog deals Fire damage. Check your gear or conversion.",
      source: "Check which skill or support actually applies the effect.",
      KEEP_IDENTITY: "Keep your identity and match your other goals to it",
      SWITCH_IDENTITY: "Switch identity for a matching skill",
      ADD_DAMAGE: "Add a matching damage type",
      REDUCE_SPREAD: "Concentrate on fewer goals",
      add: "Add",
      remove: "Remove",
      limit: "Gear and other conversions may provide additional options.",
    },
    overview: {
      mechanics: "Mechanical plausibility",
      focus: "Offensive focus",
      direction: "Priorities",
      offensive: "offensive",
      defensive: "defensive",
      explain: "How is this assessment made?",
      conflicts: (count) => `Independent conflicts · ${count}`,
      excess: (count) => `Extra goals · ${count}`,
      mechanicsHelp: "The gauge checks whether skills and sources for your effects support your choices. A catalog match is an option, even if you have not equipped it. The highest rating requires active skills for your damage and confirmed sources for your mechanics.",
      planning: "For your plan",
      hidePlan: "Hide tip",
      treeSource: "Imported passive",
      treeOption: "Passive tree option",
      resourceStage: {
        profile: "Plan a source as you choose skills and passives.",
        skills: "No active skill or support source detected. Check your passive tree.",
        tree: "No source identified in the active skills or imported passives. Check equipment and other conditions.",
      },
      trigger: {
        melee: "Gain Rage on melee hit.",
        ignite: "Gain Rage when your hit ignites a target.",
        totem: "Gain Rage when you summon a totem.",
        bleed: "Gain Rage when you kill a bleeding enemy.",
        hit: "Gain Rage when an enemy hits you.",
        stun: "Gain an Endurance Charge when you Heavy Stun a rare or unique enemy.",
        infusion: "Gain a Power Charge when you consume an Elemental Infusion.",
      },
      focusHelp: "Each form counts together with Shapeshift. A matching skill that converts part of its damage can link two damage types. Control, damage over time, debuffs and resources each have room for one goal. Up to three playstyle traits fit. Defense does not count.",
      limits: "This is a planning aid. It cannot measure damage or account for every item, conversion or special interaction. Missing evidence does not rule out a build.",
      noEvidence: "There is no combination to verify yet.",
      typical: "Typical source",
      active: "Active build",
      option: "Catalog option",
      conversion: "Damage conversion",
      convert: (skill, percent, from, to) => `${skill} converts ${percent}% of its ${from} damage to ${to} damage.`,
      remaining: (percent, from) => `${percent}% remains as ${from} damage.`,
      interactions: "How your skills work together",
      interaction: {
        lunarFreeze: "Lunar Assault builds up Freeze with its hits.",
        howlFreeze: "Arctic Howl freezes enemies primed for Freeze.",
        shredFragments: "Shred triggers Ice Fragments when you attack a frozen enemy.",
        shredCrossSlash: "Attack a frozen enemy with Shred to trigger Ice Fragments. Cross Slash pulls them to the intersection of its two slashes and detonates them.",
        pounceCrossSlash: "Pounce applies a Mark on hit. Hit the marked enemy with both slashes of Cross Slash to activate the Mark and release an extra shockwave.",
        heraldShatter: "Herald of Ice only triggers an explosion when a non-Herald attack hit shatters a frozen enemy.",
        heraldNeedsAttack: "Herald of Ice needs a non-Herald attack hit to shatter a frozen enemy. No such attack is evident in your active skills.",
      },
      plausibility: { open: "Still open", supported: "Plausible", conditional: "Conditionally plausible", low: "Low plausibility", contradictory: "Highly contradictory", strong: "Very plausible" },
      spread: { open: "Still open", focused: "Focused", balanced: "Balanced", scattered: "Scattered", overloaded: "Overloaded", extreme: "Extremely overloaded" },
      reasons: {
        MISSING_IDENTITY: "No identity selected yet.",
        MISSING_DAMAGE: "No damage type selected yet.",
        FOCUSED_WITHIN_ALLOWANCES: "These goals fit one focus.",
        EXCESS_ARCHETYPES: "Multiple archetypes or forms",
        EXCESS_COMBAT_STYLES: "Multiple combat styles",
        EXCESS_DAMAGE_TYPES: "Multiple damage types",
        ALL_DAMAGE_TYPES_SELECTED: "All damage types selected",
        EXCESS_MECHANICS: "Multiple mechanics",
        EXCESS_PLAYSTYLE_TRAITS: "More than three playstyle traits",
      },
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
        hint: "Start with a form or archetype and a combat style. You can combine several.",
      },
      damage: {
        question: "Which damage types will you use?",
        hint: "Start with the damage type of your main skill. Add others if you plan to use them too.",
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
    baselineBadge: "Baseline",
    setAsBaselineButton: "Set as Baseline",
    editVariantButton: "Edit Supports",
    selectVariantToEditAriaPrefix: "Edit supports for variant",
    adoptAsActiveButton: "Set as Active",
    activeAlreadyButton: "✓ Active on Macro Board",
    emptyVariantsHint:
      "Socket supports below or create your first named variant (e.g. Smooth Clear) to start comparing setups.",
    singleVariantCompareHint:
      "Duplicate this variant or create a second one to compare deltas side by side.",
    limitReachedHint: "Maximum of 3 comparison variants reached for this skill.",
    noSupportsInVariant: "No supports socketed yet",
    dimDamageTitle: "Damage Orientation",
    dimDamageApproxBadge: "Orientation",
    dimDamageConditionalHint: "Includes conditional modifiers",
    dimDamageWhyToggleOpen: "Why this factor?",
    dimDamageWhyToggleClose: "Hide breakdown",
    detailsToggleOpen: "Details & breakdown",
    detailsToggleClose: "Hide details",
    detailsFeelNotesHeading: "Playstyle & feel notes",
    detailsTradeoffsHeading: "Trade-offs & restrictions",
    dimDamageHitLabel: "Hit Damage",
    dimDamageSpeedLabel: "Speed",
    dimDamageBreakdownEmpty:
      "No direct multiplicative hit or speed damage modifiers in this setup.",
    dimDamageQualitativeHeading: "Qualitative scaling (unweighted)",
    dimSpeedFeelTitle: "Speed & Feel",
    dimSpeedRatingSlower: "Slower",
    dimSpeedRatingNeutral: "Neutral",
    dimSpeedRatingFaster: "Faster",
    dimSpeedRatingSnappy: "Snappy",
    dimAoeClearTitle: "AoE & Clear",
    dimAoeRatingReduced: "Reduced",
    dimAoeRatingNeutral: "Neutral",
    dimAoeRatingImproved: "Improved",
    dimAoeRatingStrong: "Strong",
    dimAoeAreaSuffix: "Area",
    dimAoeProjSuffix: "Proj",
    dimAoeChainSuffix: "Chain",
    dimAoePierceSuffix: "Pierce",
    dimAoeForkBadge: "Fork",
    dimAoeAftershockBadge: "Aftershock / Splash",
    dimAoeNone: "Baseline AoE & coverage",
    dimControlSynergyTitle: "Control & Synergy",
    dimControlProducesLabel: "New Produces:",
    dimControlClosesGapBadge: "Closes Gap",
    dimControlNone: "No added control or combo mechanics",
    dimCostsTradeoffsTitle: "Mana & Trade-offs",
    dimCostsManaLabel: "Mana Cost",
    dimCostsNoDrawbacks: "No extra trade-offs beyond mana cost",
    dimCostsCooldownPrefix: "Cooldown:",
    dimCostsBuildConflictHeading: "Already active in another slot:",
    dimCostsBuildConflictExact: "exact duplicate",
    dimCostsBuildConflictFamily: "same family",
    deltaVsBaselineSuffix: "vs. base",
    deltaSameAsBaseline: "Same as base",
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
    editingVariantQuickSwitchAria: "Quick-switch variant being edited",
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
    curatedBadge: "Feel Note",
    curatedBadgeTitle: "Contains a hand-written playstyle & feel note",
    matchesProfileBadgePrefix: "Matches Profile:",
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
    unconsumedBadgeSingular: "unused output",
    unconsumedBadgePlural: "unused outputs",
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
    noSkillSuggestions: "No additional setup skills available for this mechanic.",
    noWeaponCompatibleSkills: "No matching skill for your current weapon.",
    showWeaponSwapToggle: "Show weapon-swap skills",
    weaponSwapHeading: "Requires weapon swap",
    suggestedSupportsHeading: "Or solve via Compatible Support",
    fitsSlotsPrefix: "Fits:",
    recommendedSlotsPrefix: "Best fit:",
    moreSlotsSingular: "more skill",
    moreSlotsPlural: "more skills",
    hideMoreSlots: "Show fewer",
    otherCompatibleSlotsLabel: "Other compatible skills:",
    spiritSlotTag: "Spirit",
    openSupportLabShort: "Support Lab",
    openSupportLabAction: "Open in Support Lab",
    alreadyUsedBadge: "In Build",
    lineageBadge: "Lineage",
    tierPrefix: "T",
    noSupportSuggestions:
      "No RPN-compatible support adds this mechanic to your current skills.",
    activeEffectsHeading: "Active Buffs, Debuffs & Control",
    activeEffectsSubtitle:
      "Your build applies these effects automatically — no extra consumer needed.",
    hybridResourceNote: "Active passively · optionally consumable",
    appliedByLabel: "Applied by:",
    unusedResourcesHeading: "Unused Combo Resources",
    unusedResourcesSubtitle:
      "Your build generates these combo resources, but no skill spends or triggers them yet.",
    unconsumedHeading: "Unused Synergy Potential",
    unconsumedSubtitle:
      "Your build already produces these mechanics, but no skill consumes them yet.",
    producedByLabel: "Produced by:",
    slotMechanicsHeading: "Combo Mechanics",
    slotProducesPrefix: "Produces",
    slotConsumesPrefix: "Consumes",
    slotMissingPrefix: "Missing",
    slotSelfTarget: "Self",
    slotViaSupportSuffix: "Support",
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
    resultsHeading: "Matching Skills",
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
    conditionalHint: "Includes conditional bonuses",
  },
  storage: {
    saveErrorBanner:
      "Could not save changes to browser storage (localStorage may be full or disabled).",
    buildCreatedToast: "Build created.",
    buildDuplicatedToast: "Build duplicated.",
    buildDeletedToast: "Build deleted.",
    defaultSlotsCreatedToast: "Standard role slots added.",
    setupSkillAddedToastPrefix: "Added",
    setupSkillAddedToastSuffix: "with Setup / Generator focus.",
    variantActivatedToastPrefix: "Active variant set to",
    variantActivatedToastSuffix: "— Macro Board & Combo Loop updated.",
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
  navigation: {
    ariaLabel: "Build-Workspace-Navigation",
    tabProfile: "Build-Profil",
    tabMacro: "Makro-Board",
    tabCombos: "Kombo-Loop",
    tabSupports: "Support-Labor",
    tabTree: "Passiver Baum",
    profileTagsSingular: "Tag",
    profileTagsPlural: "Tags",
    treeSoonMeta: "Bald",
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
      "Build-Name, Klasse, Ascendancy und Fokus-Tags verwalten, um Vorschläge vorzusortieren.",
    tooltipProfileNoTags: "Noch keine Fokus-Tags gewählt",
    tooltipMacroDesc:
      "Aktive Skills & Spirit-Buffs frei zusammenstellen, Support-Fokus wählen und aktive Supports überblicken.",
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
      "Meilenstein-2-Vorschau: Multi-Source-BFS-Pfadsuche und Notable-Empfehlungen für dein Build.",
    supportLabEmptyTitle: "Noch kein aktiver Skill ausgewählt",
    supportLabEmptyDescription:
      "Weise im Makro-Board mindestens einen aktiven Skill zu, um kompatible Support-Gems zu entdecken, 2–5 Sockets zu bestücken und Varianten zu vergleichen.",
    supportLabEmptyCta: "Zum Makro-Board",
  },
  passiveTreePreview: {
    sectionTitle: "Passiver Baum · Notable-Advisor",
    comingSoonBadge: "Meilenstein 2 · In Planung",
    heading: "Passiver Skillbaum & Notable-Advisor",
    description:
      "Dieser Bereich empfiehlt passende Notables & Keystones auf Basis deiner Fokus-Tags und aktiven Skills – inklusive minimaler Punktkosten inkl. Travel-Nodes und interaktivem Einplanen.",
    buildContextHeading: "Aktiver Build-Kontext für die Baum-Analyse",
    classSummaryLabel: "Klasse & Ascendancy",
    focusTagsLabel: "Fokus-Tags",
    focusTagsEmpty: "Noch keine gewählt – im Build-Profil ergänzen",
    importedNodesLabel: "Importierte Baum-Nodes",
    importedNodesEmpty: "0 (PoB2-Import folgt in Meilenstein 2)",
    featureBfsTitle: "Multi-Source-BFS-Pfadsuche",
    featureBfsDescription:
      "Berechnet exakte Punktkosten und Effizienz pro Punkt ab Klassen-Startknoten oder importiertem PoB2-Baum.",
    featurePathTitle: "SVG-Pfad-Vorschau & Einplanen",
    featurePathDescription:
      "Zeigt kürzeste Wege kompakt im Browser und aktualisiert Distanzen beim Vormerken von Notables live.",
    featureSyncTitle: "Direkt mit dem Build verknüpft",
    featureSyncDescription:
      "Nutzt deine Fokus-Tags und Makro-Board-Skills automatisch, damit Vorschläge exakt zu deinem Kombo-Loop passen.",
    editProfileButton: "Build-Profil bearbeiten",
    backToMacroButton: "Zurück zum Makro-Board",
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
    coach: {
      focused: "Dein Ziel ist klar, aber die Mechaniken greifen noch nicht ineinander.",
      check: "Prüfe diese Verbindungen",
      good: "Diese Ziele passen zusammen",
      start: "Wähle zuerst eine Form oder einen Kampfstil.",
      damage: "Wähle eine Schadensart für deinen Hauptskill.",
      wide: "Mehrere Ziele konkurrieren. Wähle eine Hauptrichtung.",
      why: "Warum?",
      more: "Weitere Befunde",
      show: "Alternativen anzeigen",
      one: "Änderung ansehen",
      keep: "Trotzdem beibehalten",
      open: "Coach erneut öffnen",
      apply: "Empfehlung übernehmen",
      undo: "Rückgängig",
      done: "Profil geändert",
      linked: "Passende Ergänzung",
      extra: "Zusätzlicher Schwerpunkt",
      gap: "Verbindung ungeklärt",
      unknown: "Noch ungeprüft",
      spread: "Diese Ziele teilen sich den Spielraum einer Gruppe.",
      shred: "Shred ist ein Nahkampfangriff. Eisfragmente bei Treffern gegen eingefrorene Gegner machen ihn nicht zum primären Fernkampfangriff.",
      fire: "Im Katalog fehlt ein direkter Wolf-Skill für Feuer. Prüfe Ausrüstung oder Umwandlung.",
      source: "Prüfe, welcher Skill oder Support den Effekt tatsächlich auslöst.",
      KEEP_IDENTITY: "Identität behalten und die übrigen Ziele darauf abstimmen",
      SWITCH_IDENTITY: "Identität für einen passenden Skill wechseln",
      ADD_DAMAGE: "Passende Schadensart ergänzen",
      REDUCE_SPREAD: "Auf weniger Ziele konzentrieren",
      add: "Dazu",
      remove: "Weg",
      limit: "Ausrüstung und weitere Umwandlungen können zusätzliche Wege eröffnen.",
    },
    overview: {
      mechanics: "Mechanische Plausibilität",
      focus: "Offensiver Fokus",
      direction: "Ausrichtung",
      offensive: "offensiv",
      defensive: "defensiv",
      explain: "Wie kommt die Einschätzung zustande?",
      conflicts: (count) => `Unabhängige Konflikte · ${count}`,
      excess: (count) => `Zusätzliche Ziele · ${count}`,
      mechanicsHelp: "Der Tacho prüft, welche Skills und Effektquellen deine Auswahl verbinden. Ein Treffer im Katalog zeigt eine Möglichkeit, auch wenn du den Skill noch nicht nutzt. Für die höchste Stufe brauchst du aktive Skills für deinen Schaden und belegte Quellen für deine Mechaniken.",
      planning: "Für die weitere Planung",
      hidePlan: "Hinweis ausblenden",
      treeSource: "Im importierten Baum",
      treeOption: "Möglichkeit im passiven Baum",
      resourceStage: {
        profile: "Plane eine Quelle bei der Wahl deiner Skills und Passiven ein.",
        skills: "In aktiven Skills und Supports ist keine Quelle erkennbar. Prüfe deinen passiven Baum.",
        tree: "In aktiven Skills und importierten Passiven ist keine Quelle erkennbar. Prüfe Ausrüstung und weitere Bedingungen.",
      },
      trigger: {
        melee: "Nahkampftreffer erzeugen Wut.",
        ignite: "Du erhältst Wut, wenn dein Treffer ein Ziel entzündet.",
        totem: "Du erhältst Wut, wenn du ein Totem beschwörst.",
        bleed: "Du erhältst Wut, wenn du einen blutenden Gegner tötest.",
        hit: "Du erhältst Wut, wenn dich ein Gegner trifft.",
        stun: "Eine schwere Betäubung eines seltenen oder einzigartigen Gegners gewährt eine Ausdauer-Ladung.",
        infusion: "Der Verbrauch einer elementaren Infusion gewährt eine Kraft-Ladung.",
      },
      focusHelp: "Eine Form zählt mit Gestaltwandeln zusammen. Ein passender Skill kann durch teilweise Umwandlung zwei Schadenstypen verbinden. Kontrolle, Schaden über Zeit, Schwächungen und Ressourcen haben jeweils Platz für ein Ziel. Bis zu drei Spielstil-Eigenschaften passen dazu. Defensive zählt nicht mit.",
      limits: "Die Einschätzung hilft bei der Planung. Sie misst keinen Schaden und erfasst nicht alle Gegenstände, Umwandlungen oder Sonderfälle. Fehlende Belege schließen einen Build nicht aus.",
      noEvidence: "Es gibt noch keine Kombination zu prüfen.",
      typical: "Typische Quelle",
      active: "Aktiver Build",
      option: "Katalogoption",
      conversion: "Schadensumwandlung",
      convert: (skill, percent, from, to) =>
        `${skill} wandelt ${percent} % des ${from === "Physical" ? "physischen Schadens" : getFocusTagLabel(from, "de") + "schadens"} in ${getFocusTagLabel(to, "de")} um.`,
      remaining: (percent, from) =>
        `${percent} % bleiben als ${from === "Physical" ? "physischer Schaden" : getFocusTagLabel(from, "de") + "schaden"} erhalten.`,
      interactions: "So spielen deine Skills zusammen",
      interaction: {
        lunarFreeze: "Treffer mit Lunar Assault bauen Einfrieren auf.",
        howlFreeze: "Arctic Howl friert Gegner ein, die bereits auf das Einfrieren vorbereitet sind.",
        shredFragments: "Greifst du einen gefrorenen Gegner mit Shred an, löst du Eisfragmente aus.",
        shredCrossSlash: "Greifst du einen gefrorenen Gegner mit Shred an, löst du Eisfragmente aus. Cross Slash zieht sie zum Schnittpunkt beider Hiebe und lässt sie explodieren.",
        pounceCrossSlash: "Pounce markiert beim Treffer einen Gegner. Treffen ihn beide Hiebe von Cross Slash, aktivierst du das Mal und löst eine zusätzliche Schockwelle aus.",
        heraldShatter: "Herold des Eises löst nur dann eine Explosion aus, wenn ein Angriffstreffer einen gefrorenen Gegner zerschmettert. Der Treffer darf nicht von einem Herold stammen.",
        heraldNeedsAttack: "Für Herold des Eises musst du einen gefrorenen Gegner mit einem Angriffstreffer zerschmettern. In deinen aktiven Skills ist kein passender Angriff außerhalb der Herolde erkennbar.",
      },
      plausibility: { open: "Noch offen", supported: "Plausibel", conditional: "Bedingt plausibel", low: "Geringe Plausibilität", contradictory: "Stark widersprüchlich", strong: "Sehr plausibel" },
      spread: { open: "Noch offen", focused: "Fokussiert", balanced: "Ausgewogen", scattered: "Verstreut", overloaded: "Überladen", extreme: "Extrem überladen" },
      reasons: {
        MISSING_IDENTITY: "Noch keine Identität gewählt.",
        MISSING_DAMAGE: "Noch kein Schadenstyp gewählt.",
        FOCUSED_WITHIN_ALLOWANCES: "Diese Ziele passen in einen Schwerpunkt.",
        EXCESS_ARCHETYPES: "Mehrere Archetypen oder Formen",
        EXCESS_COMBAT_STYLES: "Mehrere Kampfstile",
        EXCESS_DAMAGE_TYPES: "Mehrere Schadenstypen",
        ALL_DAMAGE_TYPES_SELECTED: "Alle Schadenstypen gewählt",
        EXCESS_MECHANICS: "Mehrere Mechaniken",
        EXCESS_PLAYSTYLE_TRAITS: "Mehr als drei Spielstil-Eigenschaften",
      },
      findings: {
        COMPLEMENTARY_STYLE: "Kein Skill im Katalog verbindet diesen Kampfstil direkt mit dem Archetyp. Ein separates Setup ist möglich, die Verbindung bleibt offen.",
        INDIRECT_EXPOSURE: "Nur indirekt als Setup. Frost Bomb erzeugt Elemental Exposure für den Folgeangriff.",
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
        hint: "Starte mit einer Form oder einem Archetyp und einem Kampfstil. Du kannst mehrere kombinieren.",
      },
      damage: {
        question: "Welche Schadensarten willst du nutzen?",
        hint: "Orientiere dich zuerst am Schaden deiner Hauptfertigkeit. Ergänze weitere Arten, wenn du sie nutzen möchtest.",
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
    sectionTitle: "Makro-Board",
    sectionSubtitle:
      "Füge aktive Skills und dauerhafte Spirit-Buffs frei hinzu – jeder Skill wird automatisch einsortiert und erhält einen anpassbaren Support-Fokus.",
    skillsCountSingular: "Skill",
    skillsCountPlural: "Skills",
    activeCountSuffix: "Aktiv",
    spiritCountSuffix: "Spirit",
    addSkillButton: "+ Skill hinzufügen",
    addSpiritSkillButton: "+ Spirit-Skill",
    spiritReservedSuffix: "Spirit reserviert",
    emptyActiveTitle: "Noch keine aktiven Skills hinzugefügt",
    emptyActiveDescription:
      "Füge Angriffe, Zauber, Kriegsschreie, Male oder Utility-Skills direkt hinzu, um deinen Kampf-Loop aufzubauen.",
    emptySpiritTitle: "Noch keine Spirit-Buffs oder dauerhaften Skills",
    emptySpiritDescription:
      "Füge Herolde, Auren, Trigger oder Begleiter hinzu – der reservierte Spirit wird automatisch summiert.",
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
    spiritUnit: "Spirit",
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
    baselineBadge: "Basis",
    setAsBaselineButton: "Als Basis",
    editVariantButton: "Supports bearbeiten",
    selectVariantToEditAriaPrefix: "Supports bearbeiten für Variante",
    adoptAsActiveButton: "Als aktiv übernehmen",
    activeAlreadyButton: "✓ Aktiv im Makro-Board",
    emptyVariantsHint:
      "Sockle unten Supports ein oder lege deine erste benannte Variante (z. B. Smooth Clear) an, um Varianten zu vergleichen.",
    singleVariantCompareHint:
      "Dupliziere diese Variante oder lege eine zweite an, um Deltas direkt nebeneinander zu vergleichen.",
    limitReachedHint:
      "Maximal 3 Vergleichs-Varianten pro Skill erreicht.",
    noSupportsInVariant: "Noch keine Supports gesockelt",
    dimDamageTitle: "Relativer Schadens-Faktor",
    dimDamageApproxBadge: "Orientierungswert",
    dimDamageConditionalHint: "Enthält bedingte Boni",
    dimDamageWhyToggleOpen: "Warum dieser Faktor?",
    dimDamageWhyToggleClose: "Erklärung ausblenden",
    detailsToggleOpen: "Details & Aufschlüsselung",
    detailsToggleClose: "Details ausblenden",
    detailsFeelNotesHeading: "Spielgefühl & Hinweise",
    detailsTradeoffsHeading: "Trade-offs & Einschränkungen",
    dimDamageHitLabel: "Treffer-Schaden",
    dimDamageSpeedLabel: "Tempo",
    dimDamageBreakdownEmpty:
      "Keine direkten multiplikativen Schadens- oder Tempo-Modifikatoren enthalten.",
    dimDamageQualitativeHeading: "Qualitative Skalierung (ungewichtet)",
    dimSpeedFeelTitle: "Speed & Spielgefühl",
    dimSpeedRatingSlower: "Langsamer",
    dimSpeedRatingNeutral: "Neutral",
    dimSpeedRatingFaster: "Schneller",
    dimSpeedRatingSnappy: "Sehr direkt",
    dimAoeClearTitle: "AoE & Clear",
    dimAoeRatingReduced: "Kleiner",
    dimAoeRatingNeutral: "Neutral",
    dimAoeRatingImproved: "Verbessert",
    dimAoeRatingStrong: "Stark",
    dimAoeAreaSuffix: "Fläche",
    dimAoeProjSuffix: "Proj.",
    dimAoeChainSuffix: "Chain",
    dimAoePierceSuffix: "Pierce",
    dimAoeForkBadge: "Fork",
    dimAoeAftershockBadge: "Aftershock / Splash",
    dimAoeNone: "Standard-AoE & Abdeckung",
    dimControlSynergyTitle: "Kontrolle & Synergie",
    dimControlProducesLabel: "Neue Produces:",
    dimControlClosesGapBadge: "Schließt Lücke",
    dimControlNone: "Keine zusätzlichen Kontroll- oder Kombo-Effekte",
    dimCostsTradeoffsTitle: "Mana-Kosten & Trade-offs",
    dimCostsManaLabel: "Mana-Kosten",
    dimCostsNoDrawbacks: "Keine weiteren Trade-offs außer Mana-Kosten",
    dimCostsCooldownPrefix: "Cooldown:",
    dimCostsBuildConflictHeading: "Bereits in anderem Slot aktiv:",
    dimCostsBuildConflictExact: "exakt doppelt",
    dimCostsBuildConflictFamily: "gleiche Familie",
    deltaVsBaselineSuffix: "vs. Basis",
    deltaSameAsBaseline: "Wie Basis",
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
    spiritSkillBadge: "Spirit-Skill",
    switchSlotLabel: "Skill-Slot",
    defaultVariantName: "Standard",
    editingVariantContextLabel: "Bestücke Variante",
    editingVariantQuickSwitchAria: "Schnellwechsel der bearbeiteten Variante",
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
    categoryRecommended: "Empfohlen für Fokus",
    categoryDamage: "Schaden",
    categoryClearAoe: "Clear / AoE",
    categoryControlSynergy: "Kontrolle & Synergie",
    categoryUtilityDefense: "Komfort & Defensive",
    stageSelectorLabel: "Gem-Stufe",
    manaCostPrefix: "Mana",
    manaNoPenalty: "100 % Mana (kein Aufschlag)",
    tierUntieredBadge: "Ohne Tier",
    lineageBadge: "Lineage",
    curatedBadge: "Spielgefühl-Notiz",
    curatedBadgeTitle: "Enthält eine manuell gepflegte Spielgefühl-Notiz",
    matchesProfileBadgePrefix: "Passt zum Profil:",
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
  },
  comboOverview: {
    sectionTitle: "Kombo-Loop & Synergien",
    sectionSubtitle:
      "Sieh auf einen Blick, wie deine Skills und Supports im Kampf ineinandergreifen, schließe echte Setup-Lücken und überblicke deine automatisch aktiven Effekte.",
    emptyTitle: "Noch keine Skills für die Kombo-Analyse",
    emptyDescription:
      "Füge zuerst aktive Skills oder Spirit-Buffs auf dem Makro-Board hinzu, um deinen aktiven Kombo-Loop, offene Setup-Lücken, optionale Synergien und aktive Effekte zu sehen.",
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
    unconsumedBadgeSingular: "ungenutzte Mechanik",
    unconsumedBadgePlural: "ungenutzte Mechaniken",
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
    noSkillSuggestions: "Keine weiteren Setup-Skills für diese Mechanik verfügbar.",
    noWeaponCompatibleSkills: "Kein passender Skill für deine aktuelle Waffe.",
    showWeaponSwapToggle: "Auch Waffenwechsel-Skills anzeigen",
    weaponSwapHeading: "Erfordert Waffenwechsel",
    suggestedSupportsHeading: "Oder per kompatiblem Support lösen",
    fitsSlotsPrefix: "Passt in:",
    recommendedSlotsPrefix: "Empfohlen:",
    moreSlotsSingular: "weiterer Skill",
    moreSlotsPlural: "weitere Skills",
    hideMoreSlots: "Weniger anzeigen",
    otherCompatibleSlotsLabel: "Weitere kompatible Skills:",
    spiritSlotTag: "Spirit",
    openSupportLabShort: "Support-Labor",
    openSupportLabAction: "Im Support-Labor öffnen",
    alreadyUsedBadge: "Im Build",
    lineageBadge: "Lineage",
    tierPrefix: "T",
    noSupportSuggestions:
      "Kein RPN-kompatibler Support fügt diese Mechanik deinen aktuellen Skills hinzu.",
    activeEffectsHeading: "Aktive Buffs, Debuffs & Kontrolle",
    activeEffectsSubtitle:
      "Diese Effekte wendet dein Build bereits automatisch an – kein zusätzlicher Consumer nötig.",
    hybridResourceNote: "Wirkt passiv · optional konsumierbar",
    appliedByLabel: "Ausgelöst von:",
    unusedResourcesHeading: "Ungenutzte Kombo-Ressourcen",
    unusedResourcesSubtitle:
      "Dein Build erzeugt diese Kombo-Ressourcen, aber noch kein Skill verbraucht oder löst sie aus.",
    unconsumedHeading: "Ungenutztes Synergie-Potenzial",
    unconsumedSubtitle:
      "Dein Build erzeugt diese Mechaniken bereits, aber noch kein Skill nutzt sie als Payoff.",
    producedByLabel: "Erzeugt von:",
    slotMechanicsHeading: "Kombo-Mechaniken",
    slotProducesPrefix: "Erzeugt",
    slotConsumesPrefix: "Nutzt",
    slotMissingPrefix: "Fehlt",
    slotSelfTarget: "Selbst",
    slotViaSupportSuffix: "Support",
  },
  skillPicker: {
    modalTitleAdd: "Skill hinzufügen",
    modalTitleAddSpirit: "Spirit-Skill hinzufügen",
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
    resultsHeading: "Passende Skills",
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
    emptySocketLabel: "Leerer Support-Socket",
    emptySocketClickHint: "Klicken, um Supports zu konfigurieren",
    emptySocketAria: "Leerer Support-Socket – klicken, um Supports zu konfigurieren",
    lockedSocketLabel: "Gesperrter Support-Socket",
    lockedSocketHint: "Socket-Limit erhöhen, um diesen Platz freizuschalten",
    supportsRowLabel: "Supports",
    effectsRowLabel: "Effekte",
    unknownSupportLabel: "Unbekannter Support",
    overLimitBadge: "Über Socket-Limit",
    lineageBadge: "Lineage",
    tierPrefix: "Tier",
    manaCostSuffix: "Mana",
    removeSupportAriaPrefix: "Support entfernen",
    removeSupportClickHint: "Klicken zum Entfernen",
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
    conditionalHint: "Enthält bedingte Boni",
  },
  storage: {
    saveErrorBanner:
      "Änderungen konnten nicht im Browser-Speicher gesichert werden (localStorage evtl. voll oder blockiert).",
    buildCreatedToast: "Build angelegt.",
    buildDuplicatedToast: "Build dupliziert.",
    buildDeletedToast: "Build gelöscht.",
    defaultSlotsCreatedToast: "Standard-Rollen-Slots angelegt.",
    setupSkillAddedToastPrefix: "Übernommen:",
    setupSkillAddedToastSuffix: "mit Fokus Setup / Generator.",
    variantActivatedToastPrefix: "Aktive Variante übernommen:",
    variantActivatedToastSuffix: "– Makro-Board & Kombo-Loop aktualisiert.",
  },
};

export function getUiMessages(locale: SupportedLocale): UiMessages {
  return locale === "de" ? DE_MESSAGES : EN_MESSAGES;
}

export function findingReason(
  { code, evidence }: ProfilePlausibilityFinding,
  locale: SupportedLocale,
) {
  const reason = getUiMessages(locale).profile.overview.findings[code];
  const plan = evidence.stylePlan;
  if (!plan) return reason;
  const de = locale === "de";
  const primary = getFocusTagLabel(plan.primary, locale);
  const linked = code === "INDIRECT_EXPOSURE";
  const trigger = plan.supportTrigger && getFocusTagLabel(plan.supportTrigger, locale);
  return [
    de ? `Hauptstil ist ${primary}.` : `Primary style is ${primary}.`,
    reason,
    plan.frostBombOption && !plan.setupPlanned && (de
      ? "Katalogoption · Frost Bomb kann Elemental Exposure auslösen."
      : "Catalog option for an Elemental Exposure setup is Frost Bomb."),
    plan.setupPlanned && !linked && (de
      ? "Frost Bomb ist eingeplant. Ein passender elementarer Angriff fehlt."
      : "Frost Bomb is planned. A matching elemental attack is missing."),
    trigger && (de ? `Der aktive Exposure-Support erfordert ${trigger}.` : `The active Exposure support requires ${trigger}.`),
    plan.talisman ? (de
      ? "Für ein manuelles Setup in Menschengestalt auf ein passendes Waffenset ohne Talisman wechseln, dann zum Talisman zurück."
      : "For a manual human-form setup, switch to a compatible weapon set without a Talisman, then back to the Talisman.")
      : (de ? "Waffenanforderungen beider Skills prüfen." : "Check both skills’ weapon requirements."),
    plan.setupPlanned && (de
      ? "Ungeprüft bleiben Ausrüstung, Gegnerstufe und Treffer während der Exposure nach einem Puls."
      : "Gear, enemy level and hitting during Exposure after a pulse remain unchecked."),
    !linked && !plan.setupPlanned && (de
      ? "Zwei Schadenspfade können zusätzliche Investitionen erfordern."
      : "Scaling two damage paths may require extra investment."),
  ].filter(Boolean).join(" ");
}
