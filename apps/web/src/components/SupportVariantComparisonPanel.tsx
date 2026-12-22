import {
  buildComparisonRadarProfiles,
  compareSupportVariants,
  getActiveSupportVariant,
  getSkillRoleLabel,
  MAX_SUPPORT_SOCKETS,
  MAX_SUPPORT_VARIANTS,
  resolveDrawbackGlossaryKey,
  resolveEffectGlossaryKey,
  resolveFactorContributionGlossaryKey,
  resolveLocalizedText,
  summarizeVariantEvaluationMechanics,
  type BuildPlan,
  type BuildSkillSlot,
  type ComparedSupportVariant,
  type MechanicTag,
  type RadarAxisKey,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { ScalingGlossaryBadge } from "./ScalingGlossaryTooltip";
import { SkillSocketBar } from "./SkillSocketBar";
import { SocketMechanicsSummaryBar } from "./SocketMechanicsSummaryBar";
import { VariantRadarChart } from "./VariantRadarChart";

interface SupportVariantComparisonPanelProps {
  readonly build: BuildPlan;
  readonly slot: BuildSkillSlot;
  readonly skill: SkillDefinition;
  readonly supports: readonly SupportDefinition[];
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly editingVariantId: string | undefined;
  readonly socketLimit?: number;
  readonly missingMechanics: readonly MechanicTag[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSelectEditingVariant: (variantId: string) => void;
  readonly onCreateVariant: (name: string) => void;
  readonly onDuplicateVariant: (sourceVariantId: string) => void;
  readonly onRenameVariant: (variantId: string, nextName: string) => void;
  readonly onDeleteVariant: (variantId: string) => void;
  readonly onActivateVariant: (variantId: string) => void;
  readonly onRemoveSupportFromVariant?: (
    variantId: string,
    supportId: string,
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
      editedCardFrame: "rounded-t-xl rounded-b-none border-x-2 border-t-2 border-b-0",
      columnBridgeVisible: "flex",
      nonEditedSpacerVisible: "hidden",
      mobileBridgeVisible: "hidden",
      explorerCornerClass: "rounded-b-2xl rounded-t-none",
    };
  }

  if (variantCount === 2) {
    const explorerCornerClass =
      editingIndex === 0
        ? "rounded-2xl lg:rounded-tl-none"
        : editingIndex === 1
          ? "rounded-2xl lg:rounded-tr-none"
          : "rounded-2xl";
    return {
      gridCols: "grid-cols-1 lg:grid-cols-2",
      editedCardFrame: "rounded-xl border-2 lg:rounded-b-none lg:border-b-0",
      columnBridgeVisible: "hidden lg:flex",
      nonEditedSpacerVisible: "hidden lg:block h-6",
      mobileBridgeVisible: "flex lg:hidden",
      explorerCornerClass,
    };
  }

  const explorerCornerClass =
    editingIndex === 0
      ? "rounded-2xl xl:rounded-tl-none"
      : editingIndex === 2
        ? "rounded-2xl xl:rounded-tr-none"
        : "rounded-2xl";
  return {
    gridCols: "grid-cols-1 xl:grid-cols-3",
    editedCardFrame: "rounded-xl border-2 xl:rounded-b-none xl:border-b-0",
    columnBridgeVisible: "hidden xl:flex",
    nonEditedSpacerVisible: "hidden xl:block h-6",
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
  slot,
  skill,
  supports,
  skillsById,
  supportsById,
  editingVariantId,
  socketLimit = MAX_SUPPORT_SOCKETS,
  missingMechanics,
  locale,
  messages,
  onSelectEditingVariant,
  onCreateVariant,
  onDuplicateVariant,
  onRenameVariant,
  onDeleteVariant,
  onActivateVariant,
  onRemoveSupportFromVariant,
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

  const [expandedDetailsIds, setExpandedDetailsIds] = useState<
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
    setExpandedDetailsIds({});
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
        buildContext: {
          plan: build,
          currentSlotId: slot.id,
        },
        ...(activeMacroVariant?.id
          ? { baselineVariantId: activeMacroVariant.id }
          : {}),
      }),
    [visibleVariants, supports, skill, build, slot.id, activeMacroVariant?.id],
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
    setExpandedDetailsIds((prev) => ({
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
    <section
      aria-labelledby="variant-comparison-heading"
      data-testid="variant-comparison-panel"
      className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-black/20 sm:p-6"
    >
      {/* Panel Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="variant-comparison-heading"
              className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg"
            >
              {copy.sectionTitle}
            </h2>
            <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-xs font-mono text-slate-300">
              {visibleVariants.length} / {MAX_SUPPORT_VARIANTS}{" "}
              {copy.maxVariantsBadgeSuffix}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            {copy.sectionSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAddMoreVariants ? (
            <button
              type="button"
              onClick={() => {
                setCreatingNew((prev) => !prev);
                setNewVariantName(suggestNextPresetName());
              }}
              className="rounded-lg border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:border-amber-400 hover:bg-amber-500/25"
            >
              {copy.newVariantButton}
            </button>
          ) : (
            <span className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-400">
              {copy.limitReachedHint}
            </span>
          )}
        </div>
      </div>

      {/* Inline Create Named Variant Bar */}
      {creatingNew && canAddMoreVariants && (
        <form
          onSubmit={handleSubmitNewVariant}
          className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/35 bg-slate-950/85 p-3"
        >
          <input
            type="text"
            value={newVariantName}
            onChange={(event) => setNewVariantName(event.target.value)}
            placeholder={copy.newVariantPlaceholder}
            aria-label={copy.newVariantPlaceholder}
            className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {copy.presetNames.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNewVariantName(preset)}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              {copy.newVariantCreateAction}
            </button>
            <button
              type="button"
              onClick={() => setCreatingNew(false)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-slate-500"
            >
              {messages.profile.cancel}
            </button>
          </div>
        </form>
      )}

      {/* Empty or Comparison Grid + Connected Support Explorer */}
      {comparison.variants.length === 0 ? (
        <>
          <div className="mt-4 rounded-xl border border-dashed border-slate-700/80 bg-slate-950/50 px-4 py-5 text-center text-xs text-slate-400">
            {copy.emptyVariantsHint}
          </div>
          {hasConnectedExplorer && (
            <div
              data-testid="connected-support-explorer"
              data-connected-variant="none"
              data-connected-column="0"
              className="mt-5 rounded-2xl border border-slate-800 bg-slate-950/75 p-4 sm:p-5"
            >
              {connectedExplorer}
            </div>
          )}
        </>
      ) : (
        <>
          {comparison.variants.length === 1 && (
            <p className="mt-3 text-xs text-slate-400">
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

          <div className="mt-4">
            <div
              className={`grid items-stretch gap-x-4 gap-y-4 ${bridgeLayout.gridCols}`}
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
                      skill={skill}
                      socketLimit={socketLimit}
                      highlightedSupportIds={radarHighlightsByVariantId?.get(
                        item.evaluation.variantId,
                      )}
                      isActiveMacro={
                        activeMacroVariant?.id === item.evaluation.variantId
                      }
                      isEditing={isEditingCard}
                      hasConnectedExplorer={hasConnectedExplorer}
                      editedCardFrameClass={bridgeLayout.editedCardFrame}
                      isRenaming={
                        renamingVariantId === item.evaluation.variantId
                      }
                      renameDraft={renameDraft}
                      isDetailsExpanded={Boolean(
                        expandedDetailsIds[item.evaluation.variantId],
                      )}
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
                      onRemoveSupport={
                        onRemoveSupportFromVariant
                          ? (supportId) =>
                              onRemoveSupportFromVariant(
                                item.evaluation.variantId,
                                supportId,
                              )
                          : undefined
                      }
                      onToggleDetails={() =>
                        toggleVariantDetails(item.evaluation.variantId)
                      }
                    />

                    {/* Seamless column-aligned bridge connecting edited card to Support Explorer */}
                    {hasConnectedExplorer && isEditingCard && (
                      <div
                        aria-hidden="true"
                        data-testid="variant-explorer-bridge"
                        data-bridge-column={index + 1}
                        data-bridge-variant={item.evaluation.variantId}
                        className={`${bridgeLayout.columnBridgeVisible} relative z-10 -mt-px -mb-[2px] h-[27px] items-center justify-center border-x-2 border-amber-400/85 bg-slate-950`}
                      >
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                          <span>▾</span>
                        </span>
                      </div>
                    )}

                    {/* Sibling spacer matches bridge net height (24px) so all cards align cleanly */}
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

            {/* Stacked/mobile connector tab when cards sit vertically above Explorer */}
            {hasConnectedExplorer && activeEditingIndex >= 0 && (
              <div
                aria-hidden="true"
                data-testid="variant-explorer-mobile-bridge"
                className={`${bridgeLayout.mobileBridgeVisible} mt-3 flex-col items-center`}
              >
                <div className="h-2.5 w-0.5 bg-amber-400/75" />
                <div className="relative z-10 -mb-[2px] inline-flex items-center gap-1.5 rounded-t-lg border-x-2 border-t-2 border-amber-400/85 bg-slate-950 px-3 py-0.5 text-[10px] font-semibold text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  <span>▾</span>
                </div>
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
                    ? `${bridgeLayout.explorerCornerClass} border-2 border-amber-400/85 bg-slate-950 shadow-[0_0_28px_-10px_rgba(251,191,36,0.28)]`
                    : "mt-4 rounded-2xl border border-slate-800 bg-slate-950/75"
                }`}
              >
                {connectedExplorer}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

interface VariantComparisonCardProps {
  readonly item: ComparedSupportVariant;
  readonly skill: SkillDefinition;
  readonly socketLimit: number;
  readonly highlightedSupportIds?: ReadonlySet<string>;
  readonly isActiveMacro: boolean;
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
  readonly onRemoveSupport?: (supportId: string) => void;
  readonly onToggleDetails: () => void;
}

function VariantComparisonCard({
  item,
  skill,
  socketLimit,
  highlightedSupportIds,
  isActiveMacro,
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
  onRemoveSupport,
  onToggleDetails,
}: VariantComparisonCardProps) {
  const copy = messages.variantComparison;
  const { evaluation } = item;

  const mechanicsSummary = useMemo(
    () => summarizeVariantEvaluationMechanics(evaluation),
    [evaluation],
  );

  const hasDamageDetails =
    evaluation.damage.breakdown.length > 0 ||
    evaluation.damage.qualitativeNotes.length > 0;
  const resolvedFeelNotes = evaluation.speedFeel.feelNotes
    .map((note) => ({
      supportId: note.supportId,
      supportName: note.supportName,
      text:
        resolveLocalizedText(note.feelSummary, locale) ??
        resolveLocalizedText(note.curatedNotes, locale),
    }))
    .filter((note): note is { supportId: string; supportName: string; text: string } =>
      Boolean(note.text),
    );
  const hasFeelOrComfort =
    resolvedFeelNotes.length > 0 ||
    evaluation.speedFeel.comfortEffects.length > 0;
  const hasDrawbacks = evaluation.costsAndTradeoffs.drawbacks.length > 0;
  const hasInspectableDetails =
    evaluation.supportIds.length > 0 &&
    (hasDamageDetails || hasFeelOrComfort || hasDrawbacks);

  // Editing status ALWAYS owns the outer accent frame so it is never masked
  // by the green Macro-Active status (which renders its own top status bar).
  const cardBorderClass = isEditing
    ? `${
        hasConnectedExplorer ? editedCardFrameClass : "rounded-xl border-2"
      } border-amber-400/85 bg-slate-950 shadow-[0_0_24px_-8px_rgba(251,191,36,0.32)]`
    : isActiveMacro
      ? "cursor-pointer rounded-xl border border-emerald-500/55 bg-slate-950/85 shadow-lg shadow-emerald-950/20 hover:border-amber-400/55 hover:bg-slate-950/95"
      : "cursor-pointer rounded-xl border border-slate-800 bg-slate-950/75 hover:border-amber-400/45 hover:bg-slate-950/90";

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

  return (
    <article
      data-testid={`variant-card-${evaluation.variantId}`}
      data-editing={isEditing ? "true" : "false"}
      data-active-macro={isActiveMacro ? "true" : "false"}
      aria-current={isEditing ? "true" : undefined}
      onClick={handleCardClick}
      className={`flex flex-1 flex-col justify-between gap-3.5 p-4 transition ${cardBorderClass}`}
    >
      <div className="space-y-3">
        {/* Independent Macro-Active status banner so Editing (Amber) and Macro-Active (Emerald) never mask each other */}
        {isActiveMacro && (
          <div
            data-testid={`variant-macro-active-strip-${evaluation.variantId}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-emerald-400"
              />
              <span>{copy.activeInMacroBadge}</span>
            </span>
            {isEditing && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-amber-400"
                />
                <span>{copy.editingBadge}</span>
              </span>
            )}
          </div>
        )}

        {/* Card Header: Name, Editing Badge, Inline Rename, Actions & PoE-2 Socket Bar */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {isRenaming ? (
                <form
                  onSubmit={onSubmitRename}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={renameDraft}
                    onChange={(event) => onChangeRenameDraft(event.target.value)}
                    aria-label={copy.renameVariantButton}
                    className="min-w-[120px] flex-1 rounded border border-amber-400 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-100 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded bg-amber-500 px-2 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    {copy.renameSaveButton}
                  </button>
                  <button
                    type="button"
                    onClick={onCancelRename}
                    className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500"
                  >
                    ✕
                  </button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-sm font-semibold text-slate-50">
                    {evaluation.variantName}
                  </h3>
                  {isEditing && !isActiveMacro && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-amber-400"
                      />
                      <span>{copy.editingBadge}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {!isRenaming && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onStartRename}
                  title={copy.renameVariantButton}
                  aria-label={`${copy.renameVariantButton} ${evaluation.variantName}`}
                  className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-400 transition hover:border-slate-600 hover:text-slate-100"
                >
                  ✎
                </button>
                {canDuplicate && (
                  <button
                    type="button"
                    onClick={onDuplicate}
                    title={copy.duplicateVariantButton}
                    className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
                  >
                    {copy.duplicateVariantButton}
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={onDelete}
                    title={copy.deleteVariantButton}
                    aria-label={`${copy.deleteVariantButton} ${evaluation.variantName}`}
                    className="rounded border border-rose-500/25 bg-rose-500/5 px-1.5 py-0.5 text-[10px] text-rose-300 transition hover:border-rose-500/50 hover:bg-rose-500/15"
                  >
                    ✕
                  </button>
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
            socketCount={socketLimit}
            density="comparison"
            locale={locale}
            messages={messages}
            onRemoveSupport={onRemoveSupport}
            highlightedSupportIds={highlightedSupportIds}
            emptyHint={copy.noSupportsInVariant}
          />
          <SocketMechanicsSummaryBar
            summary={mechanicsSummary}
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
                <span
                  key={mechanic}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    closesGap
                      ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-100"
                      : "border-violet-500/40 bg-violet-500/15 text-violet-200"
                  }`}
                >
                  <span>+{getMechanicLabel(mechanic, locale)}</span>
                  {closesGap && (
                    <span className="rounded bg-emerald-950/80 px-1 text-[9px] text-emerald-300">
                      {copy.dimControlClosesGapBadge}
                    </span>
                  )}
                </span>
              );
            })}
            {evaluation.costsAndTradeoffs.addedCooldowns.map((cd, idx) => (
              <span
                key={`${cd.supportId}-${idx}`}
                className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-200"
              >
                {copy.dimCostsCooldownPrefix} {cd.label}
              </span>
            ))}
          </div>
        )}

        {/* Build-Wide Duplicate / Family Conflict Notice (only if active in another slot) */}
        {evaluation.buildConflicts.length > 0 && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/35 px-2.5 py-2 text-[11px] text-amber-100">
            <div className="font-semibold text-amber-200">
              {copy.dimCostsBuildConflictHeading}
            </div>
            <ul className="mt-1 space-y-0.5">
              {evaluation.buildConflicts.map((conflict) => {
                const targets = conflict.conflictingSlots
                  .map((target) => {
                    const targetSkill = target.skillId
                      ? skillsById.get(target.skillId)
                      : undefined;
                    const skillLabel = targetSkill
                      ? (resolveLocalizedText(
                          targetSkill.localizedName,
                          locale,
                        ) ?? targetSkill.name)
                      : getSkillRoleLabel(target.role, locale);
                    return `${skillLabel} (${getSkillRoleLabel(target.role, locale)})`;
                  })
                  .join(", ");
                return (
                  <li key={conflict.supportId}>
                    • <strong>{conflict.supportName}</strong> → {targets}{" "}
                    <span className="text-amber-300/80">
                      (
                      {conflict.kind === "exactDuplicate"
                        ? copy.dimCostsBuildConflictExact
                        : copy.dimCostsBuildConflictFamily}
                      )
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Collapsible Details Drawer: Damage Breakdown ("Why this factor?"), Feel Notes & Trade-offs */}
        {hasInspectableDetails && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={onToggleDetails}
              aria-expanded={isDetailsExpanded}
              data-testid={`variant-details-toggle-${evaluation.variantId}`}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300 transition hover:text-amber-200"
            >
              <span aria-hidden="true" className="text-[10px] text-amber-300">
                {isDetailsExpanded ? "▾" : "▸"}
              </span>
              <span className="underline decoration-slate-600 underline-offset-2 hover:decoration-amber-400/60">
                {isDetailsExpanded
                  ? copy.detailsToggleClose
                  : copy.detailsToggleOpen}
              </span>
            </button>

            {isDetailsExpanded && (
              <div
                data-testid={`variant-details-panel-${evaluation.variantId}`}
                className="mt-2 space-y-2.5 rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-[11px]"
              >
                {hasDamageDetails && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      <span>{copy.dimDamageWhyToggleOpen}</span>
                      <span className="font-mono font-normal normal-case text-slate-300">
                        {copy.dimDamageHitLabel}{" "}
                        <strong className="text-slate-100">
                          ×{evaluation.damage.hitMultiplier.toFixed(2)}
                        </strong>{" "}
                        · {copy.dimDamageSpeedLabel}{" "}
                        <strong className="text-slate-100">
                          ×{evaluation.damage.speedMultiplier.toFixed(2)}
                        </strong>
                      </span>
                    </div>

                    {evaluation.damage.breakdown.length > 0 && (
                      <ul className="space-y-1">
                        {evaluation.damage.breakdown.map((entry, idx) => (
                          <li
                            key={`${entry.supportId}-${entry.label}-${idx}`}
                            className="flex items-start justify-between gap-2 text-slate-300"
                          >
                            <span className="min-w-0">
                              <strong className="text-slate-100">
                                {entry.supportName}:
                              </strong>{" "}
                              <ScalingGlossaryBadge
                                glossaryKey={resolveFactorContributionGlossaryKey(
                                  entry,
                                )}
                                locale={locale}
                                messages={messages}
                                className="text-slate-200"
                              >
                                {entry.label}
                              </ScalingGlossaryBadge>
                              {entry.isConditional && (
                                <span className="ml-1 rounded bg-amber-500/15 px-1 text-[10px] text-amber-200">
                                  cond.
                                </span>
                              )}
                            </span>
                            {entry.percentDelta !== undefined && (
                              <span
                                className={`shrink-0 font-mono font-semibold ${
                                  entry.percentDelta >= 0
                                    ? "text-emerald-300"
                                    : "text-rose-300"
                                }`}
                              >
                                {formatSignedPercent(entry.percentDelta)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {evaluation.damage.qualitativeNotes.length > 0 && (
                      <div className="border-t border-slate-800/80 pt-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          {copy.dimDamageQualitativeHeading}
                        </div>
                        <ul className="mt-1 space-y-0.5 text-slate-300">
                          {evaluation.damage.qualitativeNotes.map((note, idx) => (
                            <li key={`${note.supportId}-${idx}`}>
                              •{" "}
                              <strong className="text-slate-200">
                                {note.supportName}:
                              </strong>{" "}
                              <ScalingGlossaryBadge
                                glossaryKey={resolveEffectGlossaryKey(note)}
                                locale={locale}
                                messages={messages}
                                className="text-slate-200"
                              >
                                {note.label}
                              </ScalingGlossaryBadge>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {evaluation.damage.hasConditionalModifiers && (
                      <p className="text-[10px] text-amber-300/80">
                        * {copy.dimDamageConditionalHint}
                      </p>
                    )}
                  </div>
                )}

                {hasFeelOrComfort && (
                  <div
                    className={`space-y-1 ${
                      hasDamageDetails ? "border-t border-slate-800/80 pt-2" : ""
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {copy.detailsFeelNotesHeading}
                    </div>
                    {resolvedFeelNotes.length > 0 && (
                      <ul className="space-y-1 text-slate-300">
                        {resolvedFeelNotes.map((note) => (
                          <li key={note.supportId} className="leading-snug">
                            <span className="font-semibold text-sky-200">
                              {note.supportName}:
                            </span>{" "}
                            {note.text}
                          </li>
                        ))}
                      </ul>
                    )}
                    {evaluation.speedFeel.comfortEffects.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {evaluation.speedFeel.comfortEffects.map((effect, idx) => (
                          <ScalingGlossaryBadge
                            key={`${effect.supportId}-${idx}`}
                            glossaryKey={resolveEffectGlossaryKey(effect)}
                            locale={locale}
                            messages={messages}
                            className="rounded border border-slate-700/80 bg-slate-950/80 px-1.5 py-0.5 text-[10px] text-slate-300"
                          >
                            {effect.label}
                          </ScalingGlossaryBadge>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {hasDrawbacks && (
                  <div
                    className={`space-y-1 ${
                      hasDamageDetails || hasFeelOrComfort
                        ? "border-t border-slate-800/80 pt-2"
                        : ""
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {copy.detailsTradeoffsHeading}
                    </div>
                    <ul className="space-y-0.5 text-rose-200/90">
                      {evaluation.costsAndTradeoffs.drawbacks.map(
                        (drawback, idx) => (
                          <li key={`${drawback.supportId}-${idx}`}>
                            •{" "}
                            <span className="text-slate-300">
                              {drawback.supportName}:
                            </span>{" "}
                            <ScalingGlossaryBadge
                              glossaryKey={resolveDrawbackGlossaryKey(drawback)}
                              locale={locale}
                              messages={messages}
                              className="text-rose-200"
                            >
                              {drawback.label}
                            </ScalingGlossaryBadge>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Actions: Edit & "Als aktiv übernehmen" */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
        <button
          type="button"
          onClick={onSelectEditing}
          aria-pressed={isEditing}
          aria-label={`${copy.selectVariantToEditAriaPrefix} ${evaluation.variantName}`}
          disabled={isEditing}
          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            isEditing
              ? "cursor-default border-amber-400/55 bg-amber-500/15 font-semibold text-amber-100"
              : "border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60 hover:bg-slate-800"
          }`}
        >
          {isEditing ? copy.editingBadge : copy.editVariantButton}
        </button>

        {isActiveMacro ? (
          <span className="inline-flex items-center rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200">
            {copy.activeAlreadyButton}
          </span>
        ) : (
          <button
            type="button"
            onClick={onActivate}
            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-300"
          >
            {copy.adoptAsActiveButton}
          </button>
        )}
      </div>
    </article>
  );
}
