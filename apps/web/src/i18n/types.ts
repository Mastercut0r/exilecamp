import type {
  DamagePartBonus,
  EffectCondition,
  ElementalDamageType,
  EternalMarkKind,
  HeraldAttackPartKind,
  PassiveResourceSource,
  ProfileFocusStatus,
  ProfilePlausibilityFindingCode,
  ProfilePlausibilityStatus,
  ProfileSection,
} from "@poe2-planner/domain";
import type { KillExplosionValues } from "./kill-explosion";

export interface UiMessages {
  readonly appSubtitle: string;
  readonly header: {
    readonly buildSelectorLabel: string;
    readonly buildSelectorPlaceholder: string;
    readonly newBuild: string;
    readonly importExport: string;
    readonly importOnly: string;
    readonly languageLabel: string;
    readonly menuTitle: string;
    readonly openMenu: string;
    readonly closeMenu: string;
    readonly moveToTop: string;
    readonly moveToSide: string;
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
    readonly editProfileButton: string;
    readonly treeMarkedSuffix: string;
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
  readonly passiveNotable: {
    readonly keystoneLabel: string;
    readonly drawbackLabel: string;
    readonly reasonHeading: string;
    readonly conditionMet: string;
    readonly conditionSituational: string;
    readonly conditionMissing: string;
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
    readonly ascendancyHint: string;
    readonly submitCreate: string;
    readonly cancel: string;
  };
  readonly profile: {
    readonly searchHint: string;
    readonly orientation: Record<ProfileFocusStatus, string>;
    readonly coach: {
      readonly show: string;
      readonly one: string;
      readonly keep: string;
      readonly open: string;
      readonly apply: string;
      readonly undo: string;
      readonly done: string;
      readonly secondaryProjectileMelee: (
        skillName: string,
        hasFrozenFragments: boolean,
      ) => string;
      readonly noDirectCatalogDamage: (
        archetypeLabel: string,
        damageLabel: string,
      ) => string;
      readonly source: string;
      readonly KEEP_IDENTITY: string;
      readonly SWITCH_IDENTITY: string;
      readonly ADD_DAMAGE: string;
      readonly REDUCE_SPREAD: string;
      readonly add: string;
      readonly remove: string;
    };
    readonly overview: {
      readonly mechanics: string;
      readonly focus: string;
      readonly treeSource: string;
      readonly ascendancySource: string;
      readonly trigger: Record<PassiveResourceSource["trigger"], string>;
      readonly typical: string;
      readonly active: string;
      readonly option: string;
      readonly plausibility: Record<ProfilePlausibilityStatus, string>;
      readonly spread: Record<ProfileFocusStatus, string>;
      readonly findings: Record<ProfilePlausibilityFindingCode, string>;
    };
    readonly sectionTitle: string;
    readonly savedLocallyBadge: string;
    readonly notSavedBadge: string;
    readonly schemaLabel: string;
    readonly buildNameLabel: string;
    readonly classLabel: string;
    readonly ascendancyLabel: string;
    readonly ascendancyNone: string;
    readonly ascendancyHint: string;
    readonly ascendancyHintAction: string;
    readonly ascendancyChosenHint: string;
    readonly ascendancyChosenAction: string;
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
    readonly copyError: string;
    readonly noActiveBuildToExport: string;
    readonly importHint: string;
    readonly uploadFileButton: string;
    readonly pasteLabel: string;
    readonly pastePlaceholder: string;
    readonly importButton: string;
    readonly errorHeading: string;
    readonly fileReadError: string;
    readonly importSuccessToast: (count: number) => string;
    readonly backupImported: (count: number) => string;
    readonly backupPresentTitle: string;
    readonly backupPresentHint: string;
    readonly backupProblems: string;
    readonly backupEmpty: string;
    readonly backupBuildPosition: (position: number) => string;
    readonly backupLines: (lines: string, count: number) => string;
    readonly backupWholeLine: string;
    readonly backupImportedInstead: (line: number) => string;
    readonly backupOlderTitle: string;
    readonly backupOlderHint: string;
    readonly backupAddOlder: (count: number) => string;
    readonly backupOlderAdded: string;
    readonly close: string;
  };
  readonly errorView: {
    readonly appTitle: string;
    readonly appDescription: string;
    readonly tabTitle: string;
    readonly tabDescription: string;
    readonly reloadButton: string;
    readonly exportButton: string;
    readonly exportHint: string;
    readonly exportStarted: string;
    readonly exportEmpty: string;
    readonly exportFailed: string;
    readonly technicalDetails: string;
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
    readonly ascendancyHint: string;
    readonly ascendancyHintAction: string;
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
    readonly grantedByAscendancy: string;
    readonly ungrantedSkill: string;
    readonly ungrantedSkillAction: string;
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
    readonly selectVariantToEditAriaPrefix: string;
    readonly adoptAsActiveButton: string;
    readonly emptyVariantsHint: string;
    readonly singleVariantCompareHint: string;
    readonly limitReachedHint: string;
    readonly noSupportsInVariant: string;
    readonly dimDamageConditionalHint: string;
    readonly dimDamageWhyToggleOpen: string;
    readonly detailsToggleOpen: string;
    readonly detailsToggleClose: string;
    readonly detailsFeelNotesHeading: string;
    readonly detailsTradeoffsHeading: string;
    readonly dimDamageHitLabel: string;
    readonly dimDamageSpeedLabel: string;
    readonly dimDamageQualitativeHeading: string;
    readonly dimDamageShare: (percent: number) => string;
    readonly dimControlClosesGapBadge: string;
    readonly dimCostsCooldownPrefix: string;
    readonly dimCostsBuildConflictHeading: string;
    readonly dimCostsBuildConflictExact: string;
    readonly dimCostsBuildConflictFamily: string;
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
    readonly editingVariantEmptyHint: string;
    readonly openGapsBannerPrefix: string;
    readonly openGapsBannerSuffix: string;
    readonly socketBarHeading: string;
    readonly socketLimitLabel: string;
    readonly socketsUsedSuffix: string;
    readonly clearAllSocketsButton: string;
    readonly emptySocketSlotLabel: string;
    readonly overSocketLimitWarning: string;
    readonly combinedManaLabel: string;
    readonly searchPlaceholder: string;
    readonly clearSearch: string;
    readonly desiredEffectsLabel: string;
    readonly clearDesiredEffectsButton: string;
    readonly moreFiltersLabel: string;
    readonly moreFiltersShowAria: string;
    readonly moreFiltersHideAria: string;
    readonly moreFiltersUntieredOffBadge: string;
    readonly resetMoreFiltersButton: string;
    readonly resetAllFiltersButton: string;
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
    readonly categoryAllMatches: string;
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
    readonly matchesProfileBadgePrefix: string;
    readonly fillsGapBadgePrefix: string;
    readonly addsProducesPrefix: string;
    readonly swiftExample: {
      readonly compactValue: (value: number) => string;
      readonly trigger: string;
      readonly title: string;
      readonly assumptions: string;
      readonly without: string;
      readonly sustained: (bonus: string) => string;
    };
    readonly lunarDurationExample: {
      readonly durationEffectLabel: (value: number) => string;
      readonly trigger: string;
      readonly title: (skillName: string, supportName: string) => string;
      readonly leadHighlightModifier: (gemModifier: string) => string;
      readonly leadConnector: string;
      readonly leadAfterAdded: (perRageSeconds: string) => string;
      readonly multipleSourcesNote: (
        supportName: string,
        gemModifier: string,
        variantTotal: string,
      ) => string;
      readonly tableHeaderRage: string;
      readonly tableHeaderWithoutGem: string;
      readonly tableHeaderWithGem: string;
      readonly tableHeaderGain: string;
      readonly takeawayLead: (rage: number, relativeGain: string) => string;
      readonly takeawayExplanation: (skillName: string) => string;
      readonly stageTwoVsOnePrefix: string;
      readonly footnoteStageOne: (minRage: number, maxRage: number) => string;
      readonly footnoteStageTwo: string;
    };
    readonly effectCondition: Readonly<Record<
      Exclude<
        EffectCondition["kind"],
        | "rageGain"
        | "rageSpend"
        | "timedChaos"
        | "fireInfusionRing"
        | "eternalMark"
        | "heavyStunEnduranceCharge"
        | "heavyStunDamageBuff"
        | "killExplosion"
        | "fullArmourBreakEnduranceCharge"
        | "heraldConvertedAttackPart"
        | "hitOnlyPartOverDoT"
        | "lowLifeHitDamage"
      >,
      (skill: string, value: number) => string
    >> & {
      readonly timedChaos: (skill: string, value: number, lessDuration: number, projectileHit: boolean) => string;
      readonly fireInfusionRing: (skill: string, value: number, fixedFirebolts: number) => string;
      readonly rageGain: (skill: string, gain: number, attackSpeed?: number) => string;
      readonly rageSpend: (skill: string, damage: number, cost: number, skipChance?: number) => string;
      readonly eternalMark: (skill: string, markKind: EternalMarkKind, durationSeconds?: number) => string;
      readonly heavyStunEnduranceCharge: (
        skill: string,
        hasKnockback: boolean,
        state: "proven" | "uncertain" | "blocked",
      ) => string;
      readonly heavyStunDamageBuff: (
        skill: string,
        /** Empty if no skill of the gem can cause a stun. */
        triggeredBy: readonly string[],
        value: number,
        bonus: "gainAsPhysical" | "moreSpellDamage",
        durationSeconds: number,
        state: "proven" | "uncertain" | "blocked",
      ) => string;
      readonly killExplosion: (
        triggeredBy: readonly string[],
        explosion: KillExplosionValues,
      ) => string;
      readonly fullArmourBreakEnduranceCharge: (
        skill: string,
        breaksArmourFromPhysicalDamage: boolean,
        targetHasPhysicalHit: boolean,
        state: "proven" | "uncertain" | "blocked",
      ) => string;
      readonly heraldConvertedAttackPart: (
        skill: string,
        value: number,
        partKind: HeraldAttackPartKind,
        convertedTo: ElementalDamageType,
        conversionPercent: number,
        bonus: DamagePartBonus,
      ) => string;
      readonly hitOnlyPartOverDoT: (
        skill: string,
        value: number,
        bonus: DamagePartBonus,
      ) => string;
      readonly lowLifeHitDamage: (
        skill: string,
        thresholdPercent: number,
        targetLowLifeMoreDamage?: number,
        selfLowLifeMoreDamage?: number,
      ) => string;
    };
    readonly eternalMarkCoreEffectLabel: string;
    readonly coreEffectsHeading: string;
    readonly tradeoffsHeading: string;
    readonly curatedNoteHeading: string;
    readonly usedInOtherSlotPrefix: string;
    readonly usedInOtherSlotFamilyNote: string;
    readonly socketedBadge: string;
    readonly previewStageBadge: string;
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
    /** Label for secondary skills without a name of their own. */
    readonly targetScopeUnnamedSecondary: string;
    readonly targetScopeSecondaryOnly: (main: string, secondary: string) => string;
    readonly targetScopeMainAndSecondary: (main: string, secondary: string) => string;
    readonly targetScopeMainWithoutSecondary: (main: string) => string;
    readonly rankingReasonKindProvenConflict: string;
    readonly rankingReasonKindLocalConflict: string;
    readonly rankingReasonKindLocalTradeoff: string;
    readonly rankingReasonKindOpenCondition: string;
    readonly rankingReasonKindConditionalSynergy: string;
    readonly rankingReasonKindProvenSynergy: string;
    readonly rankingReasonKindDirectBenefit: string;
    readonly rankingReasonTargetMainPrefix: string;
    readonly rankingReasonTargetSocketedPrefix: string;
    readonly rankingReasonStageAttributionPrefix: string;
    readonly rankingReasonStageAttributionLineagePrefix: string;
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
    readonly recommendedSlotsPrefix: string;
    readonly moreSlotsSingular: string;
    readonly moreSlotsPlural: string;
    readonly hideMoreSlots: string;
    readonly otherCompatibleSlotsLabel: string;
    readonly spiritSlotTag: string;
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
    readonly producedByLabel: string;
    readonly slotMechanicsHeading: string;
    readonly slotProducesPrefix: string;
    readonly slotConsumesPrefix: string;
    readonly slotMissingPrefix: string;
    readonly slotSelfTarget: string;
    readonly slotViaSupportSuffix: string;
    readonly chargesToAllies: (passive: string) => string;
    readonly chargesSwapped: (
      passive: string,
      swaps: readonly { readonly gained: string; readonly insteadOf: string }[],
    ) => string;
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
    readonly coreEffectsHeading: string;
    readonly coreEffectsLevelRange: string;
    /** Before the name of the skill that a further skill belongs to. */
    readonly partOfSkillPrefix: string;
    readonly qualityEffectsHeading: string;
    readonly moreCoreEffectsSuffix: string;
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
    readonly jumpToSupportAriaPrefix: string;
    readonly jumpToSupportClickHint: string;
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
    readonly damageShare: (percent: number) => string;
    readonly conditionalHint: string;
  };
  readonly boardAssessment: {
    readonly before: string;
    readonly after: string;
    readonly alternatives: string;
    readonly checkSource: string;
    readonly pick: string;
    readonly goals: string;
    readonly mechanics: string;
    readonly empty: string;
    readonly noGoals: string;
    readonly quiet: string;
    readonly evidenced: string;
    readonly open: string;
    readonly unknown: string;
    readonly conditional: string;
    readonly met: string;
    readonly conflict: string;
    readonly unassessable: string;
    readonly primary: string;
    readonly links: string;
    readonly customTag: string;
    readonly missingData: string;
    readonly unmodeledDefense: string;
    readonly noSource: string;
    readonly application: string;
    readonly trigger: string;
    readonly requires: string;
    readonly switch: string;
    readonly excludes: string;
    readonly optional: string;
    readonly socketedSkill: string;
    readonly support: string;
    readonly skill: string;
    readonly absent: string;
    readonly slot: string;
    readonly jump: string;
    readonly possible: string;
  };
  readonly storage: {
    readonly saveErrorBanner: string;
    readonly unreadableTitle: string;
    readonly unreadableSecured: string;
    readonly unreadableNotSecured: string;
    readonly unreadableDownload: string;
    readonly unreadableDeleteBackup: string;
    readonly unreadableDeleteRaw: string;
    readonly unreadableDeletePrompt: string;
    readonly unreadableClose: string;
    readonly unreadableDeletedToast: string;
    readonly buildCreatedToast: string;
    readonly buildDuplicatedToast: string;
    readonly buildDeletedToast: string;
    readonly setupSkillAddedToastPrefix: string;
    readonly setupSkillAddedToastSuffix: string;
    readonly grantedSkillAddedToastSuffix: string;
    readonly variantActivatedToastPrefix: string;
    readonly variantActivatedToastSuffix: string;
  };
  readonly footer: {
    readonly disclaimer: string;
    readonly licenseLabel: string;
    readonly githubLabel: string;
  };
}
