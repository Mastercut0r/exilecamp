import {
  buildComparisonRadarProfiles,
  buildLunarBlessingDurationModel,
  compareSupportVariants,
  formatMechanicSummaryBucket,
  getActiveSupportVariant,
  getSkillFocusLabel,
  MAX_SUPPORT_SOCKETS,
  MAX_SUPPORT_VARIANTS,
  PROLONGED_DURATION_STAT_ID,
  resolveDrawbackGlossaryKey,
  resolveEffectGlossaryKey,
  resolveFactorContributionGlossaryKey,
  resolveLocalizedText,
  resolveSkillFocus,
  summarizeVariantEvaluationMechanics,
  type BuildPlan,
  type BuildSkillSlot,
  type ChargeGains,
  type ComparedSupportVariant,
  type MechanicTag,
  type PlannedPassiveBonuses,
  type RadarAxisKey,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { getChangedGainText, getCoveredText } from "../i18n/support-gain";
import { getSupportLabel } from "../i18n/support-labels";
import { formatSupportRankingReason } from "../i18n/support-ranking-reasons";
import { SKILL_LEVEL_INDEX } from "../skill-level-index";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { LunarDurationExampleTrigger } from "./LunarDurationExampleTrigger";
import { ScalingGlossaryBadge } from "./ScalingGlossaryTooltip";
import { SkillSocketBar } from "./SkillSocketBar";
import {
  resolveSupportDisplayName,
  SocketMechanicsSummaryBar,
} from "./SocketMechanicsSummaryBar";
import { VariantRadarChart } from "./VariantRadarChart";
import {
  Button,
  Callout,
  SectionPanel,
  StatusBadge,
  SurfaceCard,
  TextInput,
} from "./ui";

interface SupportVariantComparisonPanelProps {
  readonly build: BuildPlan;
  /** Damage bonuses of the tree plan. Absent without any. */
  readonly plannedPassives?: PlannedPassiveBonuses | undefined;
  readonly slot: BuildSkillSlot;
  readonly skill: SkillDefinition;
  readonly supports: readonly SupportDefinition[];
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly editingVariantId: string | undefined;
  readonly socketLimit?: number;
  readonly missingMechanics: readonly MechanicTag[];
  readonly chargeGains?: ChargeGains;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSelectEditingVariant: (variantId: string) => void;
  readonly onCreateVariant: (name: string) => void;
  readonly onDuplicateVariant: (sourceVariantId: string) => void;
  readonly onRenameVariant: (variantId: string, nextName: string) => void;
  readonly onDeleteVariant: (variantId: string) => void;
  readonly onActivateVariant: (variantId: string) => void;
  readonly onSelectSupportFromVariant?: (
    variantId: string,
    supportId: string,
  ) => void;
  readonly onRemoveSupportFromVariant?: (
    variantId: string,
    supportId: string,
  ) => void;
  readonly onRemoveSocketedSkillFromVariant?: (
    variantId: string,
    skillId: string,
  ) => void;
  readonly connectedExplorer?: ReactNode;
}

interface BridgeLayoutClasses {
  readonly gridCols: string;
  readonly editedCardFrame: string;
  readonly columnBridgeVisible: string;
  readonly nonEditedSpacerVisible: string;
  readonly mobileBridgeVisible: string;
  readonly explorerCornerClass: string;
}

function getBridgeLayoutClasses(
  variantCount: number,
  editingIndex: number,
): BridgeLayoutClasses {
  if (variantCount <= 1) {
    return {
      gridCols: "grid-cols-1",
      editedCardFrame:
        "rounded-t-[var(--radius-card)] rounded-b-none border-x-2 border-t-2 border-b-0",
      columnBridgeVisible: "flex",
      nonEditedSpacerVisible: "hidden",
      mobileBridgeVisible: "hidden",
      explorerCornerClass: "rounded-b-[var(--radius-card)] rounded-t-none",
    };
  }

  if (variantCount === 2) {
    const explorerCornerClass =
      editingIndex === 0
        ? "rounded-[var(--radius-card)] lg:rounded-tl-none"
        : editingIndex === 1
          ? "rounded-[var(--radius-card)] lg:rounded-tr-none"
          : "rounded-[var(--radius-card)]";
    return {
      gridCols: "grid-cols-1 lg:grid-cols-2",
      editedCardFrame:
        "rounded-[var(--radius-card)] border-2 lg:rounded-b-none lg:border-b-0",
      columnBridgeVisible: "hidden lg:flex",
      nonEditedSpacerVisible: "hidden lg:block h-3.5",
      mobileBridgeVisible: "flex lg:hidden",
      explorerCornerClass,
    };
  }

  const explorerCornerClass =
    editingIndex === 0
      ? "rounded-[var(--radius-card)] xl:rounded-tl-none"
      : editingIndex === 2
        ? "rounded-[var(--radius-card)] xl:rounded-tr-none"
        : "rounded-[var(--radius-card)]";
  return {
    gridCols: "grid-cols-1 xl:grid-cols-3",
    editedCardFrame:
      "rounded-[var(--radius-card)] border-2 xl:rounded-b-none xl:border-b-0",
    columnBridgeVisible: "hidden xl:flex",
    nonEditedSpacerVisible: "hidden xl:block h-3.5",
    mobileBridgeVisible: "flex xl:hidden",
    explorerCornerClass,
  };
}

function formatSignedPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const formatted = Number.isInteger(rounded)
    ? rounded.toFixed(0)
    : rounded.toFixed(1);
  if (rounded > 0) return `+${formatted}%`;
  return `${formatted}%`;
}

export function SupportVariantComparisonPanel({
  build,
  plannedPassives,
  slot,
  skill,
  supports,
  skillsById,
  supportsById,
  editingVariantId,
  socketLimit = MAX_SUPPORT_SOCKETS,
  missingMechanics,
  chargeGains,
  locale,
  messages,
  onSelectEditingVariant,
  onCreateVariant,
  onDuplicateVariant,
  onRenameVariant,
  onDeleteVariant,
  onActivateVariant,
  onSelectSupportFromVariant,
  onRemoveSupportFromVariant,
  onRemoveSocketedSkillFromVariant,
  connectedExplorer,
}: SupportVariantComparisonPanelProps) {
  const copy = messages.variantComparison;
  const visibleVariants = useMemo(
    () => slot.variants.slice(0, MAX_SUPPORT_VARIANTS),
    [slot.variants],
  );
  const activeMacroVariant = getActiveSupportVariant(slot);
  const missingMechanicSet = useMemo(
    () => new Set(missingMechanics),
    [missingMechanics],
  );

  const [collapsedDetailsIds, setCollapsedDetailsIds] = useState<
    Readonly<Record<string, boolean>>
  >({});
  const [creatingNew, setCreatingNew] = useState(false);
  const [newVariantName, setNewVariantName] = useState("");
  const [renamingVariantId, setRenamingVariantId] = useState<string | null>(
    null,
  );
  const [renameDraft, setRenameDraft] = useState("");
  const [focusedRadarAxis, setFocusedRadarAxis] = useState<RadarAxisKey | null>(
    null,
  );

  // Reset UI states when switching skill slot
  useEffect(() => {
    setCollapsedDetailsIds({});
    setCreatingNew(false);
    setNewVariantName("");
    setRenamingVariantId(null);
    setRenameDraft("");
    setFocusedRadarAxis(null);
  }, [slot.id]);

  const comparison = useMemo(
    () =>
      compareSupportVariants(visibleVariants, supports, {
        skill,
        skillLevels: SKILL_LEVEL_INDEX,
        buildContext: {
          plan: build,
          currentSlotId: slot.id,
          skillsById,
          passives: plannedPassives,
          chargeGains,
        },
        ...(activeMacroVariant?.id
          ? { baselineVariantId: activeMacroVariant.id }
          : {}),
      }),
    [
      visibleVariants,
      supports,
      skill,
      skillsById,
      build,
      plannedPassives,
      chargeGains,
      slot.id,
      activeMacroVariant?.id,
    ],
  );

  const radarSeries = useMemo(
    () =>
      buildComparisonRadarProfiles(comparison).map((profile) => ({
        profile,
        isActive: activeMacroVariant?.id === profile.variantId,
        isEditing: editingVariantId === profile.variantId,
      })),
    [comparison, activeMacroVariant?.id, editingVariantId],
  );

  const radarHighlightsByVariantId = useMemo(() => {
    if (!focusedRadarAxis) return null;
    const map = new Map<string, ReadonlySet<string>>();
    for (const entry of radarSeries) {
      map.set(
        entry.profile.variantId,
        new Set(entry.profile.byKey[focusedRadarAxis].contributorSupportIds),
      );
    }
    return map;
  }, [focusedRadarAxis, radarSeries]);

  const resolvedSkillName =
    resolveLocalizedText(skill.localizedName, locale) ?? skill.name;

  const canAddMoreVariants = visibleVariants.length < MAX_SUPPORT_VARIANTS;

  function suggestNextPresetName(): string {
    const existingLower = new Set(
      visibleVariants.map((variant) => variant.name.trim().toLowerCase()),
    );
    for (const preset of copy.presetNames) {
      if (!existingLower.has(preset.toLowerCase())) {
        return preset;
      }
    }
    return `Variant ${visibleVariants.length + 1}`;
  }

  function handleSubmitNewVariant(event: React.FormEvent) {
    event.preventDefault();
    const finalName = newVariantName.trim() || suggestNextPresetName();
    onCreateVariant(finalName);
    setNewVariantName("");
    setCreatingNew(false);
  }

  function handleStartRename(variantId: string, currentName: string) {
    setRenamingVariantId(variantId);
    setRenameDraft(currentName);
  }

  function handleSubmitRename(event: React.FormEvent) {
    event.preventDefault();
    if (!renamingVariantId) return;
    const trimmed = renameDraft.trim();
    if (trimmed.length > 0) {
      onRenameVariant(renamingVariantId, trimmed);
    }
    setRenamingVariantId(null);
    setRenameDraft("");
  }

  function toggleVariantDetails(variantId: string) {
    setCollapsedDetailsIds((prev) => ({
      ...prev,
      [variantId]: !prev[variantId],
    }));
  }

  const activeEditingIndex = comparison.variants.findIndex(
    (item) => item.evaluation.variantId === editingVariantId,
  );
  const activeEditingVariantId =
    activeEditingIndex >= 0
      ? comparison.variants[activeEditingIndex]?.evaluation.variantId
      : undefined;
  const hasConnectedExplorer = connectedExplorer !== undefined;
  const bridgeLayout = getBridgeLayoutClasses(
    comparison.variants.length,
    activeEditingIndex,
  );

  return (
    <SectionPanel
      aria-labelledby="variant-comparison-heading"
      data-testid="variant-comparison-panel"
      title={
        <span id="variant-comparison-heading">{copy.sectionTitle}</span>
      }
      subtitle={copy.sectionSubtitle}
      headerMeta={
        <StatusBadge
          variant="meta"
          items={[
            `${visibleVariants.length} / ${MAX_SUPPORT_VARIANTS} ${copy.maxVariantsBadgeSuffix}`,
          ]}
        />
      }
      headerAction={
        canAddMoreVariants ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setCreatingNew((prev) => !prev);
              setNewVariantName(suggestNextPresetName());
            }}
          >
            {copy.newVariantButton}
          </Button>
        ) : (
          <StatusBadge variant="meta" items={[copy.limitReachedHint]} />
        )
      }
    >
      {/* Inline Create Named Variant Bar */}
      {creatingNew && canAddMoreVariants && (
        <SurfaceCard padding="sm" className="mb-4 border-border-brass/70">
          <form
            onSubmit={handleSubmitNewVariant}
            className="flex flex-wrap items-center gap-2"
          >
            <TextInput
              type="text"
              size="sm"
              fullWidth={false}
              value={newVariantName}
              onChange={(event) => setNewVariantName(event.target.value)}
              placeholder={copy.newVariantPlaceholder}
              aria-label={copy.newVariantPlaceholder}
              className="min-w-[200px] flex-1"
            />
            <div className="flex flex-wrap items-center gap-1">
              {copy.presetNames.map((preset) => (
                <Button
                  key={preset}
                  variant="ghost"
                  size="sm"
                  onClick={() => setNewVariantName(preset)}
                >
                  {preset}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Button type="submit" variant="primary" size="sm">
                {copy.newVariantCreateAction}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCreatingNew(false)}
              >
                {messages.profile.cancel}
              </Button>
            </div>
          </form>
        </SurfaceCard>
      )}

      {/* Empty or Comparison Grid + Connected Support Explorer */}
      {comparison.variants.length === 0 ? (
        <>
          <SurfaceCard
            variant="empty"
            padding="md"
            className="py-5 text-center text-xs"
          >
            {copy.emptyVariantsHint}
          </SurfaceCard>
          {hasConnectedExplorer && (
            <div
              data-testid="connected-support-explorer"
              data-connected-variant="none"
              data-connected-column="0"
              className="mt-5 rounded-[var(--radius-card)] border border-border-card bg-[#0e0c09] p-4 sm:p-5"
            >
              {connectedExplorer}
            </div>
          )}
        </>
      ) : (
        <>
          {comparison.variants.length === 1 && (
            <p className="mb-3 text-xs text-ink-muted">
              {copy.singleVariantCompareHint}
            </p>
          )}

          {/* Multi-variant 5-axis SVG Radar Overview (1–3 variants overlaid) */}
          <VariantRadarChart
            series={radarSeries}
            skillName={resolvedSkillName}
            mode="comparison"
            locale={locale}
            messages={messages}
            supportsById={supportsById}
            onFocusedAxisChange={setFocusedRadarAxis}
          />

          <div className="mt-5">
            <div
              className={`grid items-stretch gap-x-5 gap-y-5 ${bridgeLayout.gridCols}`}
            >
              {comparison.variants.map((item, index) => {
                const isEditingCard =
                  editingVariantId === item.evaluation.variantId;
                return (
                  <div
                    key={item.evaluation.variantId}
                    data-testid={`variant-column-${index + 1}`}
                    className="flex flex-col"
                  >
                    <VariantComparisonCard
                      item={item}
                      socketedSkillIds={
                        visibleVariants.find(
                          (v) => v.id === item.evaluation.variantId,
                        )?.socketedSkillIds ?? []
                      }
                      skill={skill}
                      socketLimit={socketLimit}
                      highlightedSupportIds={radarHighlightsByVariantId?.get(
                        item.evaluation.variantId,
                      )}
                      isActiveMacro={
                        activeMacroVariant?.id === item.evaluation.variantId
                      }
                      showMacroToggle={visibleVariants.length > 1}
                      isEditing={isEditingCard}
                      hasConnectedExplorer={hasConnectedExplorer}
                      editedCardFrameClass={bridgeLayout.editedCardFrame}
                      isRenaming={
                        renamingVariantId === item.evaluation.variantId
                      }
                      renameDraft={renameDraft}
                      isDetailsExpanded={
                        !collapsedDetailsIds[item.evaluation.variantId]
                      }
                      canDuplicate={canAddMoreVariants}
                      canDelete={visibleVariants.length > 0}
                      missingMechanicSet={missingMechanicSet}
                      skillsById={skillsById}
                      supportsById={supportsById}
                      locale={locale}
                      messages={messages}
                      onSelectEditing={() =>
                        onSelectEditingVariant(item.evaluation.variantId)
                      }
                      onDuplicate={() =>
                        onDuplicateVariant(item.evaluation.variantId)
                      }
                      onStartRename={() =>
                        handleStartRename(
                          item.evaluation.variantId,
                          item.evaluation.variantName,
                        )
                      }
                      onChangeRenameDraft={setRenameDraft}
                      onSubmitRename={handleSubmitRename}
                      onCancelRename={() => setRenamingVariantId(null)}
                      onDelete={() =>
                        onDeleteVariant(item.evaluation.variantId)
                      }
                      onActivate={() =>
                        onActivateVariant(item.evaluation.variantId)
                      }
                      onSelectSupport={
                        onSelectSupportFromVariant
                          ? (supportId) =>
                              onSelectSupportFromVariant(
                                item.evaluation.variantId,
                                supportId,
                              )
                          : undefined
                      }
                      onRemoveSupport={
                        onRemoveSupportFromVariant
                          ? (supportId) =>
                              onRemoveSupportFromVariant(
                                item.evaluation.variantId,
                                supportId,
                              )
                          : undefined
                      }
                      onRemoveSocketedSkill={
                        onRemoveSocketedSkillFromVariant
                          ? (skillId) =>
                              onRemoveSocketedSkillFromVariant(
                                item.evaluation.variantId,
                                skillId,
                              )
                          : undefined
                      }
                      onToggleDetails={() =>
                        toggleVariantDetails(item.evaluation.variantId)
                      }
                    />

                    {/* Seamless column-aligned tab bridge connecting edited card to Support Explorer */}
                    {hasConnectedExplorer && isEditingCard && (
                      <div
                        aria-hidden="true"
                        data-testid="variant-explorer-bridge"
                        data-bridge-column={index + 1}
                        data-bridge-variant={item.evaluation.variantId}
                        className={`${bridgeLayout.columnBridgeVisible} relative z-10 -mt-px -mb-[2px] h-[17px] border-x-2 border-border-brass bg-[#0e0c09]`}
                      />
                    )}

                    {/* Sibling spacer matches bridge net height (14px) so all cards align cleanly */}
                    {hasConnectedExplorer && !isEditingCard && (
                      <div
                        aria-hidden="true"
                        className={bridgeLayout.nonEditedSpacerVisible}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Stacked/mobile connector line when cards sit vertically above Explorer */}
            {hasConnectedExplorer && activeEditingIndex >= 0 && (
              <div
                aria-hidden="true"
                data-testid="variant-explorer-mobile-bridge"
                className={`${bridgeLayout.mobileBridgeVisible} mt-2 flex-col items-center`}
              >
                <div className="h-3 w-0.5 bg-border-brass" />
              </div>
            )}

            {/* Visually coupled Support Explorer container */}
            {hasConnectedExplorer && (
              <div
                data-testid="connected-support-explorer"
                data-connected-variant={activeEditingVariantId ?? "none"}
                data-connected-column={
                  activeEditingIndex >= 0 ? activeEditingIndex + 1 : 0
                }
                className={`relative p-4 transition-colors sm:p-5 ${
                  activeEditingIndex >= 0
                    ? `${bridgeLayout.explorerCornerClass} border-2 border-border-brass bg-[#0e0c09] shadow-[0_0_28px_-10px_rgba(197,166,100,0.24)]`
                    : "mt-4 rounded-[var(--radius-card)] border border-border-card bg-[#0e0c09]"
                }`}
              >
                {connectedExplorer}
              </div>
            )}
          </div>
        </>
      )}
    </SectionPanel>
  );
}

interface VariantComparisonCardProps {
  readonly item: ComparedSupportVariant;
  readonly socketedSkillIds: readonly string[];
  readonly skill: SkillDefinition;
  readonly socketLimit: number;
  readonly highlightedSupportIds?: ReadonlySet<string>;
  readonly isActiveMacro: boolean;
  readonly showMacroToggle: boolean;
  readonly isEditing: boolean;
  readonly hasConnectedExplorer: boolean;
  readonly editedCardFrameClass: string;
  readonly isRenaming: boolean;
  readonly renameDraft: string;
  readonly isDetailsExpanded: boolean;
  readonly canDuplicate: boolean;
  readonly canDelete: boolean;
  readonly missingMechanicSet: ReadonlySet<MechanicTag>;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSelectEditing: () => void;
  readonly onDuplicate: () => void;
  readonly onStartRename: () => void;
  readonly onChangeRenameDraft: (next: string) => void;
  readonly onSubmitRename: (event: React.FormEvent) => void;
  readonly onCancelRename: () => void;
  readonly onDelete: () => void;
  readonly onActivate: () => void;
  readonly onSelectSupport?: (supportId: string) => void;
  readonly onRemoveSupport?: (supportId: string) => void;
  readonly onRemoveSocketedSkill?: (skillId: string) => void;
  readonly onToggleDetails: () => void;
}

function VariantComparisonCard({
  item,
  socketedSkillIds,
  skill,
  socketLimit,
  highlightedSupportIds,
  isActiveMacro,
  showMacroToggle,
  isEditing,
  hasConnectedExplorer,
  editedCardFrameClass,
  isRenaming,
  renameDraft,
  isDetailsExpanded,
  canDuplicate,
  canDelete,
  missingMechanicSet,
  skillsById,
  supportsById,
  locale,
  messages,
  onSelectEditing,
  onDuplicate,
  onStartRename,
  onChangeRenameDraft,
  onSubmitRename,
  onCancelRename,
  onDelete,
  onActivate,
  onSelectSupport,
  onRemoveSupport,
  onRemoveSocketedSkill,
  onToggleDetails,
}: VariantComparisonCardProps) {
  const copy = messages.variantComparison;
  const { evaluation } = item;
  const changedGainText = getChangedGainText(evaluation.damage, locale);

  const mechanicsSummary = useMemo(
    () => summarizeVariantEvaluationMechanics(evaluation),
    [evaluation],
  );

  const lineageBuildConflicts = useMemo(
    () =>
      evaluation.buildConflicts.flatMap((conflict) => {
        const support = supportsById.get(conflict.supportId);
        if (!support?.isLineage) {
          return [];
        }
        const exactTargets = conflict.conflictingSlots.filter(
          (target) => target.kind === "exactDuplicate",
        );
        if (exactTargets.length === 0) {
          return [];
        }
        return [
          {
            ...conflict,
            kind: "exactDuplicate" as const,
            conflictingSlots: exactTargets,
          },
        ];
      }),
    [evaluation.buildConflicts, supportsById],
  );

  const hasDamageDetails =
    evaluation.damage.breakdown.length > 0 ||
    evaluation.damage.missedBonuses.length > 0 ||
    evaluation.damage.qualitativeNotes.length > 0;
  const resolvedFeelNotes = evaluation.speedFeel.feelNotes
    .map((note) => ({
      supportId: note.supportId,
      supportName: resolveSupportDisplayName(note, supportsById, locale),
      text:
        resolveLocalizedText(note.feelSummary, locale) ??
        resolveLocalizedText(note.curatedNotes, locale),
    }))
    .filter(
      (
        note,
      ): note is { supportId: string; supportName: string; text: string } =>
        Boolean(note.text),
    );
  const hasFeelOrComfort =
    resolvedFeelNotes.length > 0 ||
    evaluation.speedFeel.comfortEffects.length > 0;
  const hasCovered = evaluation.coveredSupports.length > 0;
  const hasDrawbacks = evaluation.costsAndTradeoffs.drawbacks.length > 0;
  const hasInspectableDetails =
    evaluation.supportIds.length > 0 &&
    (hasDamageDetails ||
      hasFeelOrComfort ||
      hasDrawbacks ||
      hasCovered);

  // Editing status ALWAYS owns the outer antique-brass accent frame (browser-tab metaphor)
  // while Macro-Active lives cleanly in the card header (hidden when only 1 variant exists).
  const cardBorderClass = isEditing
    ? `${
        hasConnectedExplorer
          ? editedCardFrameClass
          : "rounded-[var(--radius-card)] border-2"
      } border-border-brass bg-[#0e0c09] shadow-[0_0_24px_-8px_rgba(197,166,100,0.26)]`
    : isActiveMacro && showMacroToggle
      ? "cursor-pointer rounded-[var(--radius-card)] border ui-card-socketed shadow-[0_2px_10px_rgba(0,0,0,0.4)] hover:border-border-brass/75"
      : "cursor-pointer rounded-[var(--radius-card)] border border-border-card bg-surface-card hover:border-border-brass-dim";

  function handleCardClick(event: React.MouseEvent<HTMLElement>) {
    if (isEditing || isRenaming) return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("button, input, form, a, select, textarea, label")
    ) {
      return;
    }
    onSelectEditing();
  }

  function handleCardKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (isEditing || isRenaming) return;
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectEditing();
    }
  }

  return (
    <article
      data-testid={`variant-card-${evaluation.variantId}`}
      data-editing={isEditing ? "true" : "false"}
      data-active-macro={isActiveMacro ? "true" : "false"}
      aria-current={isEditing ? "true" : undefined}
      aria-label={
        !isEditing
          ? `${copy.selectVariantToEditAriaPrefix} ${evaluation.variantName}`
          : undefined
      }
      tabIndex={!isEditing && !isRenaming ? 0 : undefined}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      className={`flex flex-1 flex-col gap-3 p-4 transition-colors ${cardBorderClass}`}
    >
      <div className="space-y-3">
        {/* Card Header: Name, Inline Macro Toggle (when >= 2 variants), Uniform Icon Actions & PoE-2 Socket Bar */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {isRenaming ? (
                <form
                  onSubmit={onSubmitRename}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <TextInput
                    type="text"
                    size="sm"
                    fullWidth={false}
                    value={renameDraft}
                    onChange={(event) => onChangeRenameDraft(event.target.value)}
                    aria-label={copy.renameVariantButton}
                    className="min-w-[120px] flex-1 font-semibold"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    {copy.renameSaveButton}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onCancelRename}
                    className="!w-7 !px-0"
                  >
                    ✕
                  </Button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 className="truncate text-base font-semibold text-ink-primary">
                    {evaluation.variantName}
                  </h3>
                  {showMacroToggle &&
                    (isActiveMacro ? (
                      <StatusBadge
                        variant="socketed"
                        dataTestId={`variant-macro-active-badge-${evaluation.variantId}`}
                        title={copy.activeInMacroBadge}
                      >
                        ★ {copy.macroActiveShortBadge}
                      </StatusBadge>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        data-testid={`variant-macro-activate-${evaluation.variantId}`}
                        onClick={onActivate}
                        title={copy.adoptAsActiveButton}
                        aria-label={`${copy.adoptAsActiveButton}: ${evaluation.variantName}`}
                        className="!h-6 !px-2 text-[11px]"
                      >
                        <span aria-hidden="true">☆</span>
                        <span>{copy.macroUseShortButton}</span>
                      </Button>
                    ))}
                </div>
              )}
            </div>

            {!isRenaming && (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onStartRename}
                  title={copy.renameVariantButton}
                  aria-label={`${copy.renameVariantButton} ${evaluation.variantName}`}
                  className="!h-7 !w-7 !px-0"
                >
                  ✎
                </Button>
                {canDuplicate && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onDuplicate}
                    title={copy.duplicateVariantButton}
                    aria-label={`${copy.duplicateVariantButton} ${evaluation.variantName}`}
                    className="!h-7 !w-7 !px-0"
                  >
                    ⧉
                  </Button>
                )}
                {canDelete && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onDelete}
                    title={copy.deleteVariantButton}
                    aria-label={`${copy.deleteVariantButton} ${evaluation.variantName}`}
                    className="!h-7 !w-7 !px-0 text-accent-crimson hover:!border-accent-crimson/45 hover:!bg-accent-crimson/15 hover:!text-[#ffe8e5]"
                  >
                    ✕
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* PoE-2 Skill Socket Bar */}
          <SkillSocketBar
            skill={skill}
            skillDisplayName={
              resolveLocalizedText(skill.localizedName, locale) ?? skill.name
            }
            supportIds={evaluation.supportIds}
            supportsById={supportsById}
            socketedSkillIds={socketedSkillIds}
            skillsById={skillsById}
            socketCount={socketLimit}
            density="comparison"
            locale={locale}
            messages={messages}
            onSelectSupport={onSelectSupport}
            onRemoveSupport={onRemoveSupport}
            onRemoveSocketedSkill={onRemoveSocketedSkill}
            highlightedSupportIds={highlightedSupportIds}
            emptyHint={copy.noSupportsInVariant}
          />
          <SocketMechanicsSummaryBar
            summary={mechanicsSummary}
            skill={skill}
            supportsById={supportsById}
            density="comparison"
            locale={locale}
            messages={messages}
          />
        </div>

        {/* Compact Key Signals (only rendered when relevant — numeric 5-axis comparison lives in the Radar Chart above) */}
        {(evaluation.controlSynergy.addedProduces.length > 0 ||
          evaluation.costsAndTradeoffs.addedCooldowns.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {evaluation.controlSynergy.addedProduces.map((mechanic) => {
              const closesGap = missingMechanicSet.has(mechanic);
              return (
                <IngameKeywordBadge
                  key={mechanic}
                  mechanic={mechanic}
                  tone={closesGap ? "jade" : "frost"}
                  locale={locale}
                  messages={messages}
                >
                  <span className="inline-flex items-center gap-1">
                    <span>+{getMechanicLabel(mechanic, locale)}</span>
                    {closesGap && (
                      <span className="font-semibold text-accent-jade">
                        · {copy.dimControlClosesGapBadge}
                      </span>
                    )}
                  </span>
                </IngameKeywordBadge>
              );
            })}
            {evaluation.costsAndTradeoffs.addedCooldowns.map((cd, idx) => (
              <span
                key={`${cd.supportId}-${idx}`}
                className="rounded-[var(--radius-chip)] bg-accent-brass/[0.12] px-1.5 py-0.5 text-xs font-medium text-accent-brass-bright"
              >
                {copy.dimCostsCooldownPrefix} {getSupportLabel(cd.label, locale)}
              </span>
            ))}
          </div>
        )}

        {/* Build-Wide Lineage Conflict Notice (Lineage supports only: limit 1 per character in PoE 2) */}
        {lineageBuildConflicts.length > 0 && (
          <Callout
            tone="brass"
            title={copy.dimCostsBuildConflictHeading}
            dataTestId={`variant-lineage-build-conflicts-${evaluation.variantId}`}
          >
            <ul className="space-y-0.5">
              {lineageBuildConflicts.map((conflict) => {
                const targets = conflict.conflictingSlots
                  .map((target) => {
                    const targetSkill = target.skillId
                      ? skillsById.get(target.skillId)
                      : undefined;
                    const focusLabel = getSkillFocusLabel(
                      resolveSkillFocus(target.role, targetSkill),
                      locale,
                    );
                    const skillLabel = targetSkill
                      ? (resolveLocalizedText(
                          targetSkill.localizedName,
                          locale,
                        ) ?? targetSkill.name)
                      : focusLabel;
                    return `${skillLabel} (${focusLabel})`;
                  })
                  .join(", ");
                return (
                  <li key={conflict.supportId}>
                    •{" "}
                    <strong className="text-ink-primary">
                      {resolveSupportDisplayName(conflict, supportsById, locale)}
                    </strong>{" "}
                    → {targets}
                  </li>
                );
              })}
            </ul>
          </Callout>
        )}

        {/* Collapsible Details Drawer: Damage Breakdown ("Why this factor?"), Feel Notes & Trade-offs */}
        {hasInspectableDetails && (
          <div className="pt-0.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={onToggleDetails}
              aria-expanded={isDetailsExpanded}
              data-testid={`variant-details-toggle-${evaluation.variantId}`}
              className="!h-6 !px-1.5 text-xs"
            >
              <span
                aria-hidden="true"
                className="text-xs text-accent-brass-bright"
              >
                {isDetailsExpanded ? "▾" : "▸"}
              </span>
              <span>
                {isDetailsExpanded
                  ? copy.detailsToggleClose
                  : copy.detailsToggleOpen}
              </span>
            </Button>

            {isDetailsExpanded && (
              <SurfaceCard
                padding="sm"
                data-testid={`variant-details-panel-${evaluation.variantId}`}
                className="mt-2 space-y-2.5 text-xs"
              >
                {hasDamageDetails && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      <span>{copy.dimDamageWhyToggleOpen}</span>
                      <span className="font-mono font-normal normal-case text-ink-secondary">
                        {copy.dimDamageHitLabel}{" "}
                        <strong className="text-ink-primary">
                          ×{evaluation.damage.hitMultiplier.toFixed(2)}
                        </strong>{" "}
                        · {copy.dimDamageSpeedLabel}{" "}
                        <strong className="text-ink-primary">
                          ×{evaluation.damage.speedMultiplier.toFixed(2)}
                        </strong>
                      </span>
                    </div>

                    {evaluation.damage.breakdown.length > 0 && (
                      <ul className="space-y-1">
                        {evaluation.damage.breakdown.map((entry, idx) => (
                          <li
                            key={`${entry.supportId}-${entry.label}-${idx}`}
                            className="flex items-start justify-between gap-2 text-ink-secondary"
                          >
                            <span className="min-w-0">
                              <strong className="text-ink-primary">
                                {resolveSupportDisplayName(entry, supportsById, locale)}:
                              </strong>{" "}
                              <ScalingGlossaryBadge
                                glossaryKey={resolveFactorContributionGlossaryKey(
                                  entry,
                                )}
                                inline
                                tone="neutral"
                                locale={locale}
                                messages={messages}
                              >
                                {getSupportLabel(entry.label, locale)}
                              </ScalingGlossaryBadge>
                              {entry.damageShare !== undefined && (
                                <span className="ml-1 text-ink-muted">
                                  ({copy.dimDamageShare(Math.round(entry.damageShare * 100))})
                                </span>
                              )}
                              {entry.isConditional && (
                                <span className="ml-1 rounded-[var(--radius-chip)] bg-accent-brass/[0.15] px-1.5 text-[11px] text-accent-brass-bright">
                                  {messages.socketSummary.conditionalBadge}
                                </span>
                              )}
                            </span>
                            {entry.percentDelta !== undefined && (
                              <span
                                className={`shrink-0 font-mono font-semibold ${
                                  entry.percentDelta >= 0
                                    ? "text-accent-jade"
                                    : "text-accent-crimson"
                                }`}
                              >
                                {formatSignedPercent(entry.percentDelta)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {evaluation.damage.missedBonuses.length > 0 && (
                      <ul
                        data-testid={`variant-missed-bonuses-${evaluation.variantId}`}
                        className="space-y-1"
                      >
                        {evaluation.damage.missedBonuses.map((bonus) => (
                          <li key={bonus.supportId} className="text-ink-secondary">
                            <div className="flex items-start justify-between gap-2">
                              <span className="min-w-0">
                                <strong className="text-ink-primary">
                                  {resolveSupportDisplayName(bonus, supportsById, locale)}:
                                </strong>{" "}
                                <ScalingGlossaryBadge
                                  glossaryKey="moreDamage"
                                  inline
                                  tone="neutral"
                                  locale={locale}
                                  messages={messages}
                                >
                                  {bonus.label}
                                </ScalingGlossaryBadge>
                              </span>
                              <span className="shrink-0 font-mono font-semibold text-ink-muted">
                                {formatSignedPercent(0)}
                              </span>
                            </div>
                            <p className="leading-snug">
                              {formatSupportRankingReason(bonus.reason, locale)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}

                    {changedGainText && (
                      <p
                        data-testid={`variant-changed-gain-${evaluation.variantId}`}
                        className="text-ink-secondary"
                      >
                        {changedGainText}
                      </p>
                    )}

                    {evaluation.damage.qualitativeNotes.length > 0 && (
                      <div className="border-t border-border-hairline pt-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                          {copy.dimDamageQualitativeHeading}
                        </div>
                        <ul className="mt-1 space-y-0.5 text-ink-secondary">
                          {evaluation.damage.qualitativeNotes.map(
                            (note, idx) => (
                              <li key={`${note.supportId}-${idx}`}>
                                •{" "}
                                <strong className="text-ink-primary">
                                  {resolveSupportDisplayName(note, supportsById, locale)}:
                                </strong>{" "}
                                <ScalingGlossaryBadge
                                  glossaryKey={resolveEffectGlossaryKey(note)}
                                  inline
                                  tone="neutral"
                                  locale={locale}
                                  messages={messages}
                                >
                                  {getSupportLabel(note.label, locale)}
                                </ScalingGlossaryBadge>
                              </li>
                            ),
                          )}
                        </ul>
                      </div>
                    )}

                    {evaluation.damage.hasConditionalModifiers && (
                      <p className="text-xs text-accent-brass-bright/90">
                        * {copy.dimDamageConditionalHint}
                      </p>
                    )}
                  </div>
                )}

                {hasCovered && (
                  <ul
                    data-testid={`variant-covered-supports-${evaluation.variantId}`}
                    className={`space-y-1 text-ink-secondary ${
                      hasDamageDetails ? "border-t border-border-hairline pt-2" : ""
                    }`}
                  >
                    {evaluation.coveredSupports.map((covered) => (
                      <li key={covered.supportId} className="leading-snug">
                        <strong className="text-ink-primary">
                          {resolveSupportDisplayName(covered, supportsById, locale)}:
                        </strong>{" "}
                        {getCoveredText(covered.coveredBy, locale)}
                      </li>
                    ))}
                  </ul>
                )}

                {hasFeelOrComfort && (
                  <div
                    className={`space-y-1 ${
                      hasDamageDetails || hasCovered
                        ? "border-t border-border-hairline pt-2"
                        : ""
                    }`}
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      {copy.detailsFeelNotesHeading}
                    </div>
                    {resolvedFeelNotes.length > 0 && (
                      <ul className="space-y-1 text-ink-secondary">
                        {resolvedFeelNotes.map((note) => (
                          <li key={note.supportId} className="leading-snug">
                            <span className="font-semibold text-[#9bd0f0]">
                              {note.supportName}:
                            </span>{" "}
                            {note.text}
                          </li>
                        ))}
                      </ul>
                    )}
                    {evaluation.speedFeel.comfortEffects.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {evaluation.speedFeel.comfortEffects.map(
                          (effect, idx) => {
                            const support = supportsById.get(effect.supportId);
                            const isProlongedDurationEffect =
                              effect.kind === "duration" &&
                              effect.statId === PROLONGED_DURATION_STAT_ID;
                            const lunarModel = isProlongedDurationEffect
                              ? buildLunarBlessingDurationModel(
                                  skill,
                                  support,
                                  supportsById,
                                )
                              : undefined;
                            const lunarOtherStage = lunarModel?.stageComparison
                              ? supportsById.get(
                                  lunarModel.stageComparison.otherSupportId,
                                )
                              : undefined;
                            const durationBucket = mechanicsSummary.buckets.find(
                              (bucket) => bucket.id === "duration",
                            );
                            const variantDurationTotalDisplay =
                              durationBucket &&
                              durationBucket.contributors.length > 1
                                ? formatMechanicSummaryBucket(
                                    durationBucket,
                                    locale,
                                  ).pillText
                                : undefined;
                            const localizedEffectLabel =
                              isProlongedDurationEffect &&
                              effect.value !== undefined
                                ? messages.supportExplorer.lunarDurationExample.durationEffectLabel(
                                    effect.value,
                                  )
                                : getSupportLabel(effect.label, locale);

                            const badge = (
                              <ScalingGlossaryBadge
                                key={`${effect.supportId}-${idx}`}
                                glossaryKey={resolveEffectGlossaryKey(effect)}
                                tone="neutral"
                                locale={locale}
                                messages={messages}
                              >
                                {localizedEffectLabel}
                              </ScalingGlossaryBadge>
                            );

                            if (!lunarModel || !support) {
                              return badge;
                            }

                            return (
                              <span
                                key={`${effect.supportId}-${idx}`}
                                className="inline-flex items-center gap-1"
                              >
                                {badge}
                                <LunarDurationExampleTrigger
                                  key={`lunar-details-${evaluation.variantId}-${support.id}`}
                                  model={lunarModel}
                                  skillName={
                                    resolveLocalizedText(
                                      skill.localizedName,
                                      locale,
                                    ) ?? skill.name
                                  }
                                  supportName={
                                    resolveLocalizedText(
                                      support.localizedName,
                                      locale,
                                    ) ?? support.name
                                  }
                                  otherStageName={
                                    lunarOtherStage
                                      ? (resolveLocalizedText(
                                          lunarOtherStage.localizedName,
                                          locale,
                                        ) ?? lunarOtherStage.name)
                                      : undefined
                                  }
                                  variantDurationTotalDisplay={
                                    variantDurationTotalDisplay
                                  }
                                  locale={locale}
                                  copy={
                                    messages.supportExplorer
                                      .lunarDurationExample
                                  }
                                  dataTestId={`lunar-duration-example-details-${evaluation.variantId}`}
                                />
                              </span>
                            );
                          },
                        )}
                      </div>
                    )}
                  </div>
                )}

                {hasDrawbacks && (
                  <div
                    className={`space-y-1 ${
                      hasDamageDetails || hasCovered || hasFeelOrComfort
                        ? "border-t border-border-hairline pt-2"
                        : ""
                    }`}
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      {copy.detailsTradeoffsHeading}
                    </div>
                    <ul className="space-y-0.5 text-[#f09b95]">
                      {evaluation.costsAndTradeoffs.drawbacks.map(
                        (drawback, idx) => (
                          <li key={`${drawback.supportId}-${idx}`}>
                            •{" "}
                            <span className="text-ink-secondary">
                              {resolveSupportDisplayName(drawback, supportsById, locale)}:
                            </span>{" "}
                            <ScalingGlossaryBadge
                              glossaryKey={resolveDrawbackGlossaryKey(drawback)}
                              inline
                              tone="crimson"
                              locale={locale}
                              messages={messages}
                            >
                              {getSupportLabel(drawback.label, locale)}
                            </ScalingGlossaryBadge>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                )}
              </SurfaceCard>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
