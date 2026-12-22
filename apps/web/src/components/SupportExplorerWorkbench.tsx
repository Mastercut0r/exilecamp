import {
  analyzeMacroCombos,
  DEFAULT_SUPPORT_SOCKETS,
  exploreCompatibleSupports,
  getActiveSupportVariant,
  getKeySkillTags,
  getSkillRoleLabel,
  getSkillRoleSupportFocus,
  MAX_SUPPORT_SOCKETS,
  MAX_SUPPORT_VARIANTS,
  MIN_SUPPORT_SOCKETS,
  resolveLocalizedText,
  summarizeVariantMechanics,
  SUPPORT_EXPLORER_CATEGORIES,
  type BuildPlan,
  type BuildSkillSlot,
  type LineageFilterMode,
  type SkillDefinition,
  type SkillRole,
  type SupportDefinition,
  type SupportedLocale,
  type SupportExplorerCategory,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { generateVariantId } from "../storage/build-storage";
import { SkillSocketBar } from "./SkillSocketBar";
import { SocketMechanicsSummaryBar } from "./SocketMechanicsSummaryBar";
import { SupportFamilyCard } from "./SupportFamilyCard";
import { SupportVariantComparisonPanel } from "./SupportVariantComparisonPanel";

interface SupportExplorerWorkbenchProps {
  readonly build: BuildPlan;
  readonly slot: BuildSkillSlot;
  readonly skill: SkillDefinition;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly initialEditingVariantId?: string;
  readonly onBackToMacroBoard: () => void;
  readonly onSelectSlot: (slotId: string) => void;
  readonly onUpdateSlotSupports: (
    slotId: string,
    variantId: string | undefined,
    supportIds: readonly string[],
  ) => void;
  readonly onCreateVariant?: (
    slotId: string,
    variantId: string,
    name: string,
  ) => void;
  readonly onDuplicateVariant?: (
    slotId: string,
    sourceVariantId: string,
    newVariantId: string,
  ) => void;
  readonly onRenameVariant?: (
    slotId: string,
    variantId: string,
    nextName: string,
  ) => void;
  readonly onDeleteVariant?: (slotId: string, variantId: string) => void;
  readonly onActivateVariant?: (
    slotId: string,
    variantId: string,
    variantName: string,
  ) => void;
}

const ROLE_ACCENT_DOT: Record<SkillRole, string> = {
  clear: "bg-amber-400",
  setup: "bg-sky-400",
  payoff: "bg-rose-400",
  utility: "bg-emerald-400",
  spirit: "bg-cyan-400",
};

const SOCKET_LIMIT_OPTIONS = [2, 3, 4, 5] as const;

function getCategoryLabel(
  category: SupportExplorerCategory,
  copy: UiMessages["supportExplorer"],
): string {
  switch (category) {
    case "recommended":
      return copy.categoryRecommended;
    case "damage":
      return copy.categoryDamage;
    case "clearAoe":
      return copy.categoryClearAoe;
    case "controlSynergy":
      return copy.categoryControlSynergy;
    case "utilityDefense":
      return copy.categoryUtilityDefense;
  }
}

export function removeSupportFromSlotVariant(
  slot: BuildSkillSlot,
  variantId: string,
  supportId: string,
): readonly string[] | undefined {
  const targetVariant = slot.variants.find(
    (variant) => variant.id === variantId,
  );
  if (!targetVariant) return undefined;
  const nextSupportIds = targetVariant.supportIds.filter(
    (id) => id !== supportId,
  );
  if (nextSupportIds.length === targetVariant.supportIds.length) {
    return undefined;
  }
  return nextSupportIds;
}

export function SupportExplorerWorkbench({
  build,
  slot,
  skill,
  skills,
  supports,
  locale,
  messages,
  initialEditingVariantId,
  onBackToMacroBoard,
  onSelectSlot,
  onUpdateSlotSupports,
  onCreateVariant,
  onDuplicateVariant,
  onRenameVariant,
  onDeleteVariant,
  onActivateVariant,
}: SupportExplorerWorkbenchProps) {
  const copy = messages.supportExplorer;
  const variantCopy = messages.variantComparison;

  const activeMacroVariant = getActiveSupportVariant(slot);
  const [editingVariantId, setEditingVariantId] = useState<string | undefined>(
    () =>
      (initialEditingVariantId &&
      slot.variants.some((variant) => variant.id === initialEditingVariantId)
        ? initialEditingVariantId
        : undefined) ??
      activeMacroVariant?.id ??
      slot.variants[0]?.id,
  );

  const editingVariant =
    (editingVariantId
      ? slot.variants.find((variant) => variant.id === editingVariantId)
      : undefined) ??
    activeMacroVariant ??
    slot.variants[0];

  const socketedSupportIds = editingVariant?.supportIds ?? [];

  const [socketLimit, setSocketLimit] = useState<number>(() =>
    Math.min(
      MAX_SUPPORT_SOCKETS,
      Math.max(
        MIN_SUPPORT_SOCKETS,
        Math.max(DEFAULT_SUPPORT_SOCKETS, socketedSupportIds.length),
      ),
    ),
  );
  const [activeCategory, setActiveCategory] =
    useState<SupportExplorerCategory>("recommended");
  const [searchQuery, setSearchQuery] = useState("");
  const [lineageMode, setLineageMode] = useState<LineageFilterMode>("exclude");
  const [selectedTiers, setSelectedTiers] = useState<readonly number[]>([]);
  const [includeUntiered, setIncludeUntiered] = useState(true);

  // Reset search, category & editing variant when switching to a different skill slot
  useEffect(() => {
    setActiveCategory("recommended");
    setSearchQuery("");
    setEditingVariantId(activeMacroVariant?.id ?? slot.variants[0]?.id);
  }, [slot.id]);

  // Keep editingVariantId synchronized if variants are added/deleted
  useEffect(() => {
    if (
      editingVariantId &&
      !slot.variants.some((variant) => variant.id === editingVariantId)
    ) {
      setEditingVariantId(activeMacroVariant?.id ?? slot.variants[0]?.id);
    } else if (!editingVariantId && slot.variants[0]) {
      setEditingVariantId(activeMacroVariant?.id ?? slot.variants[0].id);
    }
  }, [editingVariantId, slot.variants, activeMacroVariant?.id]);

  const skillsById = useMemo(
    () => new Map(skills.map((item) => [item.id, item])),
    [skills],
  );
  const supportsById = useMemo(
    () => new Map(supports.map((item) => [item.id, item])),
    [supports],
  );

  const comboAnalysis = useMemo(
    () => analyzeMacroCombos(build, { skills, supports }),
    [build, skills, supports],
  );
  const missingMechanics = useMemo(
    () => comboAnalysis.missingMechanics.map((gap) => gap.mechanic),
    [comboAnalysis.missingMechanics],
  );

  const explorerResult = useMemo(
    () =>
      exploreCompatibleSupports(skill, slot.role, supports, {
        socketedSupportIds,
        lineage: lineageMode,
        ...(selectedTiers.length > 0 ? { tiers: selectedTiers } : {}),
        includeUntiered,
        searchQuery,
        locale,
        missingMechanics,
        focusTags: build.focusTags,
        buildProducedMechanics: comboAnalysis.producedMechanics,
        buildContext: {
          plan: build,
          currentSlotId: slot.id,
        },
      }),
    [
      skill,
      slot.role,
      slot.id,
      supports,
      socketedSupportIds,
      lineageMode,
      selectedTiers,
      includeUntiered,
      searchQuery,
      locale,
      missingMechanics,
      comboAnalysis.producedMechanics,
      build,
    ],
  );

  const resolvedSkillName =
    resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
  const roleLabel = getSkillRoleLabel(slot.role, locale);
  const roleFocus = getSkillRoleSupportFocus(slot.role);
  const roleFocusText =
    resolveLocalizedText(roleFocus.summary, locale) ?? roleFocus.summary.en;
  const keyTags = getKeySkillTags(skill, 6);

  const resolvedSocketedSupports = socketedSupportIds.map((id) => ({
    id,
    support: supportsById.get(id),
  }));

  const editingVariantMechanicsSummary = useMemo(() => {
    if (!editingVariant || editingVariant.supportIds.length === 0) {
      return undefined;
    }
    return summarizeVariantMechanics(editingVariant, supportsById, { skill });
  }, [editingVariant, supportsById, skill]);

  const combinedManaMultiplier = resolvedSocketedSupports.reduce(
    (product, item) => {
      if (!item.support) return product;
      return product * Math.max(0, 1 + item.support.manaMultiplier / 100);
    },
    1,
  );
  const combinedManaPercent = Math.round(combinedManaMultiplier * 100);

  const otherAssignedSlots = build.skillSlots.filter(
    (candidate) =>
      candidate.skillId !== undefined && skillsById.has(candidate.skillId),
  );

  const visibleGroups = explorerResult.groupsByCategory[activeCategory];
  const otherCategoriesWithMatches = SUPPORT_EXPLORER_CATEGORIES.filter(
    (category) =>
      category !== activeCategory && explorerResult.categoryCounts[category] > 0,
  );

  const openGapsCoveredByCompatible = useMemo(() => {
    const covered = new Set<string>();
    for (const group of explorerResult.groups) {
      for (const mechanic of group.fillsMissingMechanics) {
        covered.add(mechanic);
      }
    }
    return missingMechanics.filter((mechanic) => covered.has(mechanic));
  }, [explorerResult.groups, missingMechanics]);

  function handleSocketSupport(supportId: string, replaceSupportId?: string) {
    if (replaceSupportId) {
      const next = socketedSupportIds.map((id) =>
        id === replaceSupportId ? supportId : id,
      );
      onUpdateSlotSupports(slot.id, editingVariant?.id, next);
      return;
    }

    if (
      socketedSupportIds.includes(supportId) ||
      socketedSupportIds.length >= socketLimit
    ) {
      return;
    }

    onUpdateSlotSupports(slot.id, editingVariant?.id, [
      ...socketedSupportIds,
      supportId,
    ]);
  }

  function handleUnsocketSupport(supportId: string) {
    onUpdateSlotSupports(
      slot.id,
      editingVariant?.id,
      socketedSupportIds.filter((id) => id !== supportId),
    );
  }

  function handleUnsocketSupportFromVariant(
    variantId: string,
    supportId: string,
  ) {
    const nextSupportIds = removeSupportFromSlotVariant(
      slot,
      variantId,
      supportId,
    );
    if (!nextSupportIds) return;
    onUpdateSlotSupports(slot.id, variantId, nextSupportIds);
  }

  function handleCreateVariant(name: string) {
    if (!onCreateVariant || slot.variants.length >= MAX_SUPPORT_VARIANTS) {
      return;
    }
    const newId = generateVariantId();
    onCreateVariant(slot.id, newId, name);
    setEditingVariantId(newId);
  }

  function handleDuplicateVariant(sourceVariantId: string) {
    if (!onDuplicateVariant || slot.variants.length >= MAX_SUPPORT_VARIANTS) {
      return;
    }
    const newId = generateVariantId();
    onDuplicateVariant(slot.id, sourceVariantId, newId);
    setEditingVariantId(newId);
  }

  function handleRenameVariant(variantId: string, nextName: string) {
    onRenameVariant?.(slot.id, variantId, nextName);
  }

  function handleDeleteVariant(variantId: string) {
    onDeleteVariant?.(slot.id, variantId);
  }

  function handleActivateVariant(variantId: string) {
    const target = slot.variants.find((variant) => variant.id === variantId);
    if (!target) return;
    onActivateVariant?.(slot.id, variantId, target.name);
  }

  function handleToggleTier(tier: number) {
    setSelectedTiers((prev) =>
      prev.includes(tier)
        ? prev.filter((item) => item !== tier)
        : [...prev, tier].sort((a, b) => a - b),
    );
  }

  function handleResetFilters() {
    setSearchQuery("");
    setLineageMode("exclude");
    setSelectedTiers([]);
    setIncludeUntiered(true);
    setActiveCategory("recommended");
  }

  const isOverSocketLimit = resolvedSocketedSupports.length > socketLimit;
  const visibleSwitcherVariants = slot.variants.slice(0, MAX_SUPPORT_VARIANTS);

  const explorerContent = (
    <div className="space-y-4">
      {/* Context Header Bar: Shows active editing target & quick variant switcher */}
      <div
        data-testid="explorer-editing-context-bar"
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
          editingVariant
            ? "border-amber-400/35 bg-amber-500/10"
            : "border-slate-800 bg-slate-900/75"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              editingVariant ? "bg-amber-400" : "bg-slate-500"
            }`}
          />
          {editingVariant ? (
            <>
              <span className="font-medium text-amber-200/90">
                {copy.editingVariantContextLabel}:
              </span>
              <strong
                data-testid="explorer-editing-variant-name"
                className="text-sm font-semibold text-slate-50"
              >
                {editingVariant.name}
              </strong>
              <span className="rounded-full border border-amber-400/35 bg-slate-950/80 px-2.5 py-0.5 font-mono text-xs text-amber-200">
                {resolvedSocketedSupports.length} / {socketLimit}{" "}
                {copy.socketsUsedSuffix}
              </span>
              {activeMacroVariant?.id === editingVariant.id && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                  />
                  <span>{variantCopy.activeInMacroBadge}</span>
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-300">
              {copy.editingVariantEmptyHint}
            </span>
          )}
        </div>

        {visibleSwitcherVariants.length > 1 && (
          <div
            role="group"
            aria-label={copy.editingVariantQuickSwitchAria}
            data-testid="explorer-variant-quick-switcher"
            className="flex flex-wrap items-center gap-1.5"
          >
            {visibleSwitcherVariants.map((variant) => {
              const isSelected = editingVariant?.id === variant.id;
              const isMacro = activeMacroVariant?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setEditingVariantId(variant.id)}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    isSelected
                      ? "border-amber-400 bg-amber-500 text-slate-950 font-semibold shadow-sm"
                      : "border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60 hover:text-amber-100"
                  }`}
                >
                  {isMacro && (
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? "bg-emerald-950" : "bg-emerald-400"
                      }`}
                    />
                  )}
                  <span>{variant.name}</span>
                  <span
                    className={`font-mono text-xs ${
                      isSelected ? "text-slate-900/80" : "text-slate-300"
                    }`}
                  >
                    ({variant.supportIds.length})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Search + Compatible Count Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1">
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label={copy.searchPlaceholder}
            className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 pr-20 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs text-slate-300 hover:border-slate-500 hover:text-slate-100"
            >
              {copy.clearSearch}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300">
          <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1">
            {explorerResult.totalCompatibleFamilies}{" "}
            {copy.compatibleSummaryFamilies}
          </span>
          <span className="rounded-full border border-slate-800 bg-slate-900/70 px-3 py-1 text-slate-400">
            {explorerResult.totalCompatibleSupports}{" "}
            {copy.compatibleSummarySupports}
          </span>
        </div>
      </div>

      {/* Lineage & Tier / Untiered Filter Panel with Beginner Explanations */}
      <div className="grid gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:grid-cols-2">
        {/* Lineage Filter */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              {copy.lineageFilterLabel}
            </span>
            {lineageMode === "exclude" &&
              explorerResult.compatibleLineageCount > 0 && (
                <span className="rounded-full border border-fuchsia-500/30 bg-fuchsia-500/10 px-2.5 py-0.5 text-xs font-medium text-fuchsia-200">
                  {explorerResult.compatibleLineageCount}{" "}
                  {copy.lineageHiddenCountSuffix}
                </span>
              )}
          </div>

          <div
            role="group"
            aria-label={copy.lineageFilterLabel}
            className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1"
          >
            {(
              [
                { mode: "exclude", label: copy.lineageExclude },
                { mode: "include", label: copy.lineageInclude },
                { mode: "only", label: copy.lineageOnly },
              ] as const
            ).map((option) => {
              const active = lineageMode === option.mode;
              return (
                <button
                  key={option.mode}
                  type="button"
                  onClick={() => setLineageMode(option.mode)}
                  aria-pressed={active}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-amber-500 text-slate-950 font-semibold"
                      : "text-slate-300 hover:bg-slate-800 hover:text-slate-100"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs leading-relaxed text-slate-300">
            <strong className="text-slate-200">
              {copy.lineageBeginnerHintTitle}
            </strong>{" "}
            {copy.lineageBeginnerHint}
          </p>
        </div>

        {/* Tier & Untiered Filter */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              {copy.tierFilterLabel}
            </span>
            {explorerResult.compatibleUntieredCount > 0 && (
              <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-xs font-mono text-slate-200">
                {explorerResult.compatibleUntieredCount}{" "}
                {copy.tierUntieredBadge}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTiers([])}
              aria-pressed={selectedTiers.length === 0}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                selectedTiers.length === 0
                  ? "border-amber-400 bg-amber-500/20 text-amber-100 font-semibold"
                  : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
              }`}
            >
              {copy.allTiersLabel}
            </button>
            {explorerResult.availableTiers.map((tier) => {
              const active = selectedTiers.includes(tier);
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleToggleTier(tier)}
                  aria-pressed={active}
                  className={`rounded-md border px-2.5 py-1 text-xs font-mono font-medium transition ${
                    active
                      ? "border-amber-400 bg-amber-500/20 text-amber-100 font-semibold"
                      : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {copy.tierPrefix} {tier}
                </button>
              );
            })}
          </div>

          <label
            className={`flex items-center gap-2 pt-0.5 text-xs ${
              selectedTiers.length === 0
                ? "text-slate-500"
                : "cursor-pointer text-slate-200"
            }`}
          >
            <input
              type="checkbox"
              checked={includeUntiered}
              disabled={selectedTiers.length === 0}
              onChange={(event) => setIncludeUntiered(event.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-amber-500 disabled:opacity-45"
            />
            <span>{copy.includeUntieredLabel}</span>
          </label>

          <p className="text-xs leading-relaxed text-slate-300">
            <strong className="text-slate-200">
              {copy.untieredBeginnerHintTitle}
            </strong>{" "}
            {copy.untieredBeginnerHint}
          </p>
        </div>
      </div>

      {/* 5 Category Tabs */}
      <div
        role="tablist"
        aria-label="Support Categories"
        className="flex flex-wrap gap-2 border-b border-slate-800 pb-4 pt-1"
      >
        {SUPPORT_EXPLORER_CATEGORIES.map((category) => {
          const isActive = activeCategory === category;
          const count = explorerResult.categoryCounts[category];
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(category)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${
                isActive
                  ? "border-amber-400 bg-amber-500/20 text-amber-100"
                  : "border-slate-800 bg-slate-900/70 text-slate-200 hover:border-slate-600 hover:text-slate-100"
              }`}
            >
              <span>{getCategoryLabel(category, copy)}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-mono ${
                  isActive
                    ? "bg-amber-500/30 text-amber-100"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Support Family Cards Grid */}
      {visibleGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-8 text-center">
          <p className="text-sm font-semibold text-slate-200">
            {copy.noResultsTitle}
          </p>
          <p className="mt-1 text-xs text-slate-400">{copy.noResultsHint}</p>

          {otherCategoriesWithMatches.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-slate-400">
                {copy.matchesInOtherCategoriesPrefix}
              </span>
              {otherCategoriesWithMatches.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
                >
                  {getCategoryLabel(category, copy)} (
                  {explorerResult.categoryCounts[category]})
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            {copy.resetFiltersButton}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 pt-1 md:grid-cols-2 2xl:grid-cols-3">
          {visibleGroups.map((group) => (
            <SupportFamilyCard
              key={group.gemFamily}
              group={group}
              socketLimit={socketLimit}
              socketedCount={resolvedSocketedSupports.length}
              skillsById={skillsById}
              supportsById={supportsById}
              locale={locale}
              messages={messages}
              onSocketSupport={handleSocketSupport}
              onUnsocketSupport={handleUnsocketSupport}
            />
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Top Navigation & Skill Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToMacroBoard}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-100 transition hover:border-amber-400/60 hover:bg-slate-800"
        >
          {copy.backToMacroBoard}
        </button>

        {otherAssignedSlots.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="workbench-slot-switcher"
              className="text-xs text-slate-400"
            >
              {copy.switchSlotLabel}:
            </label>
            <select
              id="workbench-slot-switcher"
              value={slot.id}
              onChange={(event) => onSelectSlot(event.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {otherAssignedSlots.map((candidate) => {
                const candidateSkill = candidate.skillId
                  ? skillsById.get(candidate.skillId)
                  : undefined;
                const candidateName = candidateSkill
                  ? (resolveLocalizedText(
                      candidateSkill.localizedName,
                      locale,
                    ) ?? candidateSkill.name)
                  : candidate.id;
                return (
                  <option key={candidate.id} value={candidate.id}>
                    {candidateName} ({getSkillRoleLabel(candidate.role, locale)})
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Skill & Macro-Role Context Header */}
      <section
        aria-labelledby="support-explorer-heading"
        className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-black/20 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-xs font-medium text-amber-200">
              {copy.workbenchBadge}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                id="support-explorer-heading"
                className="text-2xl font-semibold tracking-tight text-slate-50"
              >
                {resolvedSkillName}
              </h1>
              <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-xs text-slate-300">
                {skill.gemType}
              </span>
              {skill.spiritReservation !== undefined &&
                skill.spiritReservation > 0 && (
                  <span className="rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-200">
                    {skill.spiritReservation} {messages.macroBoard.spiritUnit}
                  </span>
                )}
            </div>

            {/* Role context callout (AC #1) */}
            <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/90 bg-slate-950/75 px-3 py-1.5 text-sm">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${ROLE_ACCENT_DOT[slot.role]}`}
              />
              <span className="font-semibold text-amber-200">
                {copy.roleLabelPrefix} {roleLabel}
              </span>
              <span className="text-slate-500">–</span>
              <span className="text-slate-200">{roleFocusText}</span>
            </div>

            {keyTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {keyTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-slate-700 bg-slate-950/80 px-2.5 py-0.5 text-xs font-medium text-slate-200"
                  >
                    {tag.charAt(0).toUpperCase() + tag.slice(1)}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-4 py-3 text-right">
            <div className="text-xs uppercase tracking-wider text-slate-300">
              {copy.combinedManaLabel}
            </div>
            <div className="mt-1 text-2xl font-semibold font-mono text-amber-200">
              {combinedManaPercent}%
            </div>
            <div className="mt-0.5 text-xs text-slate-300">
              {resolvedSocketedSupports.length} / {socketLimit}{" "}
              {copy.socketsUsedSuffix}
            </div>
          </div>
        </div>

        {/* Open build combo gap callout if compatible supports can cover them */}
        {openGapsCoveredByCompatible.length > 0 && (
          <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-950/25 px-3.5 py-2.5 text-xs text-emerald-100">
            <span className="font-semibold">{copy.openGapsBannerPrefix} </span>
            {openGapsCoveredByCompatible
              .map((mechanic) => getMechanicLabel(mechanic, locale))
              .join(", ")}{" "}
            <span className="text-emerald-200/85">
              {copy.openGapsBannerSuffix}
            </span>
          </div>
        )}

        {/* Socket Bar & Socket-Limit Selector (2-5) */}
        <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/65 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                {copy.socketBarHeading}
              </h2>
              {editingVariant && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-0.5 text-xs font-semibold text-amber-200">
                  <span>{editingVariant.name}</span>
                  {activeMacroVariant?.id === editingVariant.id ? (
                    <span className="rounded bg-emerald-500/20 px-1.5 text-xs text-emerald-200">
                      {variantCopy.activeInMacroBadge}
                    </span>
                  ) : (
                    <span className="rounded bg-slate-900/75 px-1.5 text-xs text-amber-300">
                      {variantCopy.editingBadge}
                    </span>
                  )}
                </span>
              )}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-400">
                  {copy.socketLimitLabel}:
                </span>
                <div
                  role="group"
                  aria-label={copy.socketLimitLabel}
                  className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5"
                >
                  {SOCKET_LIMIT_OPTIONS.map((limit) => {
                    const active = socketLimit === limit;
                    return (
                      <button
                        key={limit}
                        type="button"
                        onClick={() => setSocketLimit(limit)}
                        aria-pressed={active}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? "bg-amber-500 text-slate-950"
                            : "text-slate-300 hover:text-slate-100"
                        }`}
                      >
                        {limit}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {resolvedSocketedSupports.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSlotSupports(slot.id, editingVariant?.id, [])
                }
                className="text-xs font-medium text-slate-400 transition hover:text-rose-300"
              >
                {copy.clearAllSocketsButton}
              </button>
            )}
          </div>

          {isOverSocketLimit && (
            <p className="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
              {copy.overSocketLimitWarning}
            </p>
          )}

          <div className="mt-3">
            <SkillSocketBar
              skill={skill}
              skillDisplayName={resolvedSkillName}
              supportIds={socketedSupportIds}
              supportsById={supportsById}
              socketCount={socketLimit}
              density="workbench"
              layout="inline"
              locale={locale}
              messages={messages}
              onRemoveSupport={handleUnsocketSupport}
              emptyHint={copy.emptySocketSlotLabel}
              secondaryContent={
                <SocketMechanicsSummaryBar
                  summary={editingVariantMechanicsSummary}
                  supportsById={supportsById}
                  density="workbench"
                  rowLabel={messages.socketBar.effectsRowLabel}
                  locale={locale}
                  messages={messages}
                />
              }
            />
          </div>
        </div>
      </section>

      {/* Side-by-Side Variant Comparison seamlessly connected to Support Explorer */}
      <SupportVariantComparisonPanel
        build={build}
        slot={slot}
        skill={skill}
        supports={supports}
        skillsById={skillsById}
        supportsById={supportsById}
        editingVariantId={editingVariant?.id}
        socketLimit={socketLimit}
        missingMechanics={missingMechanics}
        locale={locale}
        messages={messages}
        onSelectEditingVariant={setEditingVariantId}
        onCreateVariant={handleCreateVariant}
        onDuplicateVariant={handleDuplicateVariant}
        onRenameVariant={handleRenameVariant}
        onDeleteVariant={handleDeleteVariant}
        onActivateVariant={handleActivateVariant}
        onRemoveSupportFromVariant={handleUnsocketSupportFromVariant}
        connectedExplorer={explorerContent}
      />
    </div>
  );
}
