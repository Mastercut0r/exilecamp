import {
  MECHANIC_TAGS,
  NOTABLE_GOAL_CATEGORIES,
  adviseNotables,
  buildNotablePathPreview,
  classifyAnointRelevance,
  classifyNotableEfficiency,
  getFocusTagLabel,
  getNotableGoalCategoryLabel,
  getPlannedPassiveNodeIds,
  getTotalPlannedPointCount,
  resolveLocalizedText,
  type AnointOnlyRecommendation,
  type BuildPlan,
  type MechanicTag,
  type NotableEfficiencyTier,
  type NotableGoalCategory,
  type NotableRecommendation,
  type NotableSortBy,
  type PassiveNode,
  type PassiveTreeIndex,
  type PlannedPassiveTarget,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { NotablePathSvgPreview } from "./NotablePathSvgPreview";
import {
  Button,
  Callout,
  SectionPanel,
  SegmentedControl,
  Select,
  StatusBadge,
  SurfaceCard,
  TextInput,
  ToggleChip,
} from "./ui";

export type NotableAdvisorViewMode = "all" | "notable" | "keystone" | "anointOnly";
type MaxDistanceOption = "5" | "10" | "15" | "20" | "all";

const INITIAL_VISIBLE_LIMIT = 24;
const PAGE_INCREMENT = 24;
const MECHANIC_TAG_SET: ReadonlySet<string> = new Set(MECHANIC_TAGS);

export interface NotableAdvisorPanelProps {
  readonly treeIndex: PassiveTreeIndex;
  readonly build: BuildPlan;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onPlanTarget: (
    target: PlannedPassiveTarget,
    targetName: string,
  ) => void;
  readonly onRemovePlannedTarget: (
    targetNodeId: number,
    targetName: string,
    treeIndex: PassiveTreeIndex,
  ) => void;
  readonly onClearPlannedTargets: () => void;
  readonly onGoToProfile: () => void;
  readonly onGoToMacroBoard: () => void;
}

function getPassiveDisplayName(
  node: Pick<PassiveNode, "name" | "localizedName">,
  locale: SupportedLocale,
): string {
  return (
    (node.localizedName
      ? resolveLocalizedText(node.localizedName, locale)
      : undefined) ?? node.name
  );
}

function getAdvisorTagDisplayLabel(
  canonicalTag: string,
  locale: SupportedLocale,
): string {
  if (MECHANIC_TAG_SET.has(canonicalTag)) {
    return getMechanicLabel(canonicalTag as MechanicTag, locale);
  }
  return getFocusTagLabel(canonicalTag, locale);
}

function EfficiencyTierLabel({
  tier,
  label,
}: {
  readonly tier: NotableEfficiencyTier;
  readonly label: string;
}) {
  if (tier === "top") {
    return <StatusBadge variant="highlight">{label}</StatusBadge>;
  }
  if (tier === "strong") {
    return <StatusBadge variant="socketed">{label}</StatusBadge>;
  }
  if (tier === "moderate") {
    return (
      <span className="text-xs font-medium text-ink-secondary">{label}</span>
    );
  }
  return <span className="text-xs text-ink-muted">{label}</span>;
}

export function NotableAdvisorPanel({
  treeIndex,
  build,
  skills,
  supports,
  locale,
  messages,
  onPlanTarget,
  onRemovePlannedTarget,
  onClearPlannedTargets,
  onGoToProfile,
  onGoToMacroBoard,
}: NotableAdvisorPanelProps) {
  const copy = messages.notableAdvisor;

  const [scopeSlotId, setScopeSlotId] = useState<string>("all");
  const [viewMode, setViewMode] = useState<NotableAdvisorViewMode>("all");
  const [selectedGoals, setSelectedGoals] = useState<
    readonly NotableGoalCategory[]
  >([]);
  const [maxDistanceOption, setMaxDistanceOption] =
    useState<MaxDistanceOption>("20");
  const [sortBy, setSortBy] = useState<NotableSortBy>("efficiency");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [visibleLimit, setVisibleLimit] = useState<number>(
    INITIAL_VISIBLE_LIMIT,
  );
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);

  const skillsById = useMemo(
    () => new Map(skills.map((skill) => [skill.id, skill])),
    [skills],
  );

  const assignedSlots = useMemo(
    () =>
      build.skillSlots
        .map((slot) => {
          const skill = slot.skillId ? skillsById.get(slot.skillId) : undefined;
          return skill ? { slot, skill } : null;
        })
        .filter(
          (
            entry,
          ): entry is {
            readonly slot: BuildPlan["skillSlots"][number];
            readonly skill: SkillDefinition;
          } => entry !== null,
        ),
    [build.skillSlots, skillsById],
  );

  // Reset single-skill scope if the selected slot was removed or changed build.
  const effectiveScopeSlotId =
    scopeSlotId !== "all" &&
    assignedSlots.some((entry) => entry.slot.id === scopeSlotId)
      ? scopeSlotId
      : "all";

  const plannedNodeIds = useMemo(
    () => getPlannedPassiveNodeIds(build),
    [build],
  );
  const totalPlannedPoints = useMemo(
    () => getTotalPlannedPointCount(build),
    [build],
  );
  const plannedSteps = build.plannedNodes ?? [];

  const parsedMaxDistance =
    maxDistanceOption === "all" ? undefined : Number(maxDistanceOption);

  const advisorResult = useMemo(
    () =>
      adviseNotables(treeIndex, {
        buildPlan: build,
        catalog: { skills, supports },
        ...(effectiveScopeSlotId !== "all"
          ? { slotId: effectiveScopeSlotId }
          : {}),
        plannedNodeIds,
        ...(selectedGoals.length > 0 ? { goalCategories: selectedGoals } : {}),
        ...(viewMode === "notable" || viewMode === "keystone"
          ? { nodeKind: viewMode }
          : {}),
        ...(parsedMaxDistance !== undefined
          ? { maxDistance: parsedMaxDistance }
          : {}),
        sortBy,
      }),
    [
      treeIndex,
      build,
      skills,
      supports,
      effectiveScopeSlotId,
      plannedNodeIds,
      selectedGoals,
      viewMode,
      parsedMaxDistance,
      sortBy,
    ],
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredRecommendations = useMemo(() => {
    if (normalizedSearch.length === 0) {
      return advisorResult.recommendations;
    }
    return advisorResult.recommendations.filter((rec) => {
      const displayName = getPassiveDisplayName(rec.node, locale).toLowerCase();
      if (displayName.includes(normalizedSearch)) return true;
      if (rec.node.name.toLowerCase().includes(normalizedSearch)) return true;
      return rec.node.stats.some((stat) =>
        stat.toLowerCase().includes(normalizedSearch),
      );
    });
  }, [advisorResult.recommendations, normalizedSearch, locale]);

  const filteredAnointOnly = useMemo(() => {
    if (normalizedSearch.length === 0) {
      return advisorResult.anointOnly;
    }
    return advisorResult.anointOnly.filter((rec) => {
      const displayName = getPassiveDisplayName(rec.node, locale).toLowerCase();
      if (displayName.includes(normalizedSearch)) return true;
      if (rec.node.name.toLowerCase().includes(normalizedSearch)) return true;
      if (rec.recipe.some((oil) => oil.toLowerCase().includes(normalizedSearch))) {
        return true;
      }
      return rec.node.stats.some((stat) =>
        stat.toLowerCase().includes(normalizedSearch),
      );
    });
  }, [advisorResult.anointOnly, normalizedSearch, locale]);

  // Reset pagination when filters change.
  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
  }, [
    effectiveScopeSlotId,
    viewMode,
    selectedGoals,
    maxDistanceOption,
    sortBy,
    normalizedSearch,
    build.id,
  ]);

  const visibleRecommendations = useMemo(
    () => filteredRecommendations.slice(0, visibleLimit),
    [filteredRecommendations, visibleLimit],
  );

  // Keep a valid item selected whenever the list changes (e.g. after pinning a node).
  const activeReachableRecommendation: NotableRecommendation | null =
    useMemo(() => {
      if (viewMode === "anointOnly") return null;
      if (filteredRecommendations.length === 0) return null;
      if (selectedNodeId !== null) {
        const match = filteredRecommendations.find(
          (rec) => rec.nodeId === selectedNodeId,
        );
        if (match) return match;
      }
      return filteredRecommendations[0] ?? null;
    }, [viewMode, filteredRecommendations, selectedNodeId]);

  const activeAnointRecommendation: AnointOnlyRecommendation | null =
    useMemo(() => {
      if (viewMode !== "anointOnly") return null;
      if (filteredAnointOnly.length === 0) return null;
      if (selectedNodeId !== null) {
        const match = filteredAnointOnly.find(
          (rec) => rec.nodeId === selectedNodeId,
        );
        if (match) return match;
      }
      return filteredAnointOnly[0] ?? null;
    }, [viewMode, filteredAnointOnly, selectedNodeId]);

  const activePathPreview = useMemo(() => {
    if (!activeReachableRecommendation) return null;
    return buildNotablePathPreview(treeIndex, activeReachableRecommendation, {
      allocatedNodeIds: build.meta.importedNodeIds,
      plannedNodeIds,
      className: build.meta.className,
    });
  }, [
    treeIndex,
    activeReachableRecommendation,
    build.meta.importedNodeIds,
    plannedNodeIds,
    build.meta.className,
  ]);

  const hasActiveFilters =
    effectiveScopeSlotId !== "all" ||
    viewMode !== "all" ||
    selectedGoals.length > 0 ||
    maxDistanceOption !== "20" ||
    normalizedSearch.length > 0;

  function toggleGoalCategory(goal: NotableGoalCategory) {
    setSelectedGoals((prev) =>
      prev.includes(goal)
        ? prev.filter((item) => item !== goal)
        : [...prev, goal],
    );
  }

  function handleResetFilters() {
    setScopeSlotId("all");
    setViewMode("all");
    setSelectedGoals([]);
    setMaxDistanceOption("20");
    setSortBy("efficiency");
    setSearchQuery("");
  }

  function handlePinRecommendation(rec: NotableRecommendation) {
    const displayName = getPassiveDisplayName(rec.node, locale);
    onPlanTarget(
      {
        targetNodeId: rec.nodeId,
        pathNodeIds: rec.pathNodeIds,
      },
      displayName,
    );
  }

  const classSummary = build.meta.ascendancyName
    ? `${build.meta.className} · ${build.meta.ascendancyName}`
    : build.meta.className;

  const startSourceLabel =
    build.meta.importedNodeIds.length > 0
      ? copy.startSourceImported(build.meta.importedNodeIds.length)
      : copy.startSourceClassStart;

  const headerMetaParts: string[] = [classSummary, startSourceLabel];
  if (totalPlannedPoints > 0) {
    headerMetaParts.push(
      copy.plannedPointsMeta(totalPlannedPoints, plannedSteps.length),
    );
  }

  return (
    <SectionPanel
      aria-labelledby="notable-advisor-heading"
      title={<span id="notable-advisor-heading">{copy.sectionTitle}</span>}
      headerMeta={
        <StatusBadge variant="meta" dataTestId="notable-advisor-header-meta">
          {headerMetaParts.join(" · ")}
        </StatusBadge>
      }
      headerAction={
        <>
          <Button variant="secondary" size="sm" onClick={onGoToProfile}>
            {copy.editProfileButton}
          </Button>
          <Button variant="ghost" size="sm" onClick={onGoToMacroBoard}>
            {copy.backToMacroButton}
          </Button>
        </>
      }
      padding="md"
    >
      <div className="space-y-5" data-testid="notable-advisor-panel">
        {/* Filter & Context Bar */}
        <SurfaceCard padding="md" className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] xl:items-end">
            {/* Scope: Whole Build vs Single Skill */}
            <div className="space-y-1.5">
              <label
                htmlFor="notable-scope-select"
                className="block text-[11px] font-medium tracking-wider text-ink-muted uppercase"
              >
                {copy.scopeLabel}
              </label>
              <Select
                id="notable-scope-select"
                size="sm"
                value={effectiveScopeSlotId}
                onChange={(event) => setScopeSlotId(event.target.value)}
                data-testid="notable-scope-select"
              >
                <option value="all">{copy.scopeWholeBuild}</option>
                {assignedSlots.map(({ slot, skill }) => {
                  const skillName =
                    resolveLocalizedText(skill.localizedName, locale) ??
                    skill.name;
                  return (
                    <option key={slot.id} value={slot.id}>
                      {skillName}
                    </option>
                  );
                })}
              </Select>
            </div>

            {/* Node Type / View Mode */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                {copy.viewModeLabel}
              </div>
              <SegmentedControl<NotableAdvisorViewMode>
                ariaLabel={copy.viewModeLabel}
                size="sm"
                value={viewMode}
                onChange={(next) => {
                  setViewMode(next);
                  setSelectedNodeId(null);
                }}
                options={[
                  { value: "all", label: copy.viewModeAll },
                  { value: "notable", label: copy.viewModeNotables },
                  { value: "keystone", label: copy.viewModeKeystones },
                  {
                    value: "anointOnly",
                    label: `${copy.viewModeAnointOnly} (${advisorResult.anointOnly.length})`,
                  },
                ]}
              />
            </div>

            {/* Search & Sort */}
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem]">
              <div className="space-y-1.5">
                <label
                  htmlFor="notable-search-input"
                  className="block text-[11px] font-medium tracking-wider text-ink-muted uppercase"
                >
                  {copy.searchPlaceholder.replace(/…$/, "").trim()}
                </label>
                <TextInput
                  id="notable-search-input"
                  size="sm"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={copy.searchPlaceholder}
                  data-testid="notable-search-input"
                />
              </div>

              {viewMode !== "anointOnly" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="notable-sort-select"
                    className="block text-[11px] font-medium tracking-wider text-ink-muted uppercase"
                  >
                    {copy.sortLabel}
                  </label>
                  <Select
                    id="notable-sort-select"
                    size="sm"
                    value={sortBy}
                    onChange={(event) =>
                      setSortBy(event.target.value as NotableSortBy)
                    }
                    data-testid="notable-sort-select"
                  >
                    <option value="efficiency">{copy.sortEfficiency}</option>
                    <option value="distance">{copy.sortDistance}</option>
                    <option value="relevance">{copy.sortRelevance}</option>
                  </Select>
                </div>
              )}
            </div>
          </div>

          {/* Goal Direction + Max Distance Row */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border-hairline pt-3">
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                {copy.goalFilterLabel}
              </div>
              <div
                className="flex flex-wrap items-center gap-2"
                data-testid="notable-goal-filters"
              >
                {NOTABLE_GOAL_CATEGORIES.map((goal) => (
                  <ToggleChip
                    key={goal}
                    size="sm"
                    selected={selectedGoals.includes(goal)}
                    onToggle={() => toggleGoalCategory(goal)}
                    dataTestId={`notable-goal-chip-${goal}`}
                  >
                    {getNotableGoalCategoryLabel(goal, locale)}
                  </ToggleChip>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              {viewMode !== "anointOnly" && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
                    {copy.maxDistanceLabel}
                  </div>
                  <SegmentedControl<MaxDistanceOption>
                    ariaLabel={copy.maxDistanceLabel}
                    size="sm"
                    value={maxDistanceOption}
                    onChange={setMaxDistanceOption}
                    options={[
                      { value: "5", label: "≤ 5" },
                      { value: "10", label: "≤ 10" },
                      { value: "15", label: "≤ 15" },
                      { value: "20", label: "≤ 20" },
                      { value: "all", label: copy.maxDistanceAll },
                    ]}
                  />
                </div>
              )}

              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  data-testid="notable-reset-filters-button"
                >
                  {copy.clearFiltersButton}
                </Button>
              )}
            </div>
          </div>

          {/* Active scaling focus context (flat, borderless Class 3/4) */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-border-hairline pt-2.5 text-xs">
            <span className="font-medium text-ink-muted">
              {copy.activeTagsLabel}:
            </span>
            {advisorResult.activeTags.length > 0 ? (
              advisorResult.activeTags.slice(0, 12).map((tag) => (
                <IngameKeywordBadge
                  key={tag}
                  mechanic={
                    MECHANIC_TAG_SET.has(tag)
                      ? (tag as MechanicTag)
                      : undefined
                  }
                  tag={tag}
                  locale={locale}
                  messages={messages}
                  tone="brass"
                >
                  {getAdvisorTagDisplayLabel(tag, locale)}
                </IngameKeywordBadge>
              ))
            ) : (
              <span className="text-ink-muted">{copy.activeTagsEmpty}</span>
            )}
          </div>
        </SurfaceCard>

        {/* Main Two-Column Workspace */}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(350px,0.85fr)]">
          {/* LEFT COLUMN: Results List */}
          <div className="space-y-3" data-testid="notable-results-column">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <StatusBadge
                variant="meta"
                dataTestId="notable-results-count"
              >
                {viewMode === "anointOnly"
                  ? copy.anointSummary(filteredAnointOnly.length)
                  : copy.resultsSummary(
                      filteredRecommendations.length,
                      advisorResult.totalReachableTargets,
                    )}
              </StatusBadge>
            </div>

            {viewMode === "anointOnly" ? (
              filteredAnointOnly.length === 0 ? (
                <SurfaceCard variant="empty" padding="md" className="space-y-2 py-8 text-center">
                  <div className="text-sm font-semibold text-ink-primary">
                    {copy.emptyResultsTitle}
                  </div>
                  <p className="text-xs text-ink-muted">
                    {copy.emptyResultsDescription}
                  </p>
                </SurfaceCard>
              ) : (
                <div className="space-y-2.5" data-testid="notable-anoint-list">
                  {filteredAnointOnly.map((item) => {
                    const displayName = getPassiveDisplayName(item.node, locale);
                    const isSelected =
                      activeAnointRecommendation?.nodeId === item.nodeId;
                    const tier = classifyAnointRelevance(item);

                    return (
                      <div
                        key={item.nodeId}
                        role="button"
                        tabIndex={0}
                        data-testid={`anoint-card-${item.nodeId}`}
                        data-selected={isSelected ? "true" : "false"}
                        onClick={() => setSelectedNodeId(item.nodeId)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedNodeId(item.nodeId);
                          }
                        }}
                        className={`cursor-pointer rounded-[var(--radius-card)] border p-4 transition-colors ${
                          isSelected
                            ? "border-border-brass bg-surface-elevated shadow-[inset_0_0_0_1px_rgba(227,200,136,0.18)]"
                            : "border-border-card bg-surface-card hover:border-border-brass-dim"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-ink-primary">
                                {displayName}
                              </h3>
                              <StatusBadge variant="lineage">
                                {copy.anointOnlyMeta}
                              </StatusBadge>
                            </div>
                            <div className="font-mono text-[11px] text-ink-muted">
                              {copy.recipeLabel}:{" "}
                              <span className="text-accent-brass-bright">
                                {item.recipe.join(" + ")}
                              </span>
                            </div>
                          </div>

                          <EfficiencyTierLabel
                            tier={tier}
                            label={copy.anointTiers[tier]}
                          />
                        </div>

                        <ul className="mt-2.5 space-y-1 text-xs leading-relaxed text-ink-secondary">
                          {item.node.stats.map((stat, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span
                                aria-hidden="true"
                                className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-brass/70"
                              />
                              <span>{stat}</span>
                            </li>
                          ))}
                        </ul>

                        {(item.matchedTags.length > 0 ||
                          item.goalCategories.length > 0) && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.matchedTags.map((tag) => (
                                <IngameKeywordBadge
                                  key={tag}
                                  mechanic={
                                    MECHANIC_TAG_SET.has(tag)
                                      ? (tag as MechanicTag)
                                      : undefined
                                  }
                                  tag={tag}
                                  locale={locale}
                                  messages={messages}
                                  tone="brass"
                                >
                                  {getAdvisorTagDisplayLabel(tag, locale)}
                                </IngameKeywordBadge>
                              ))}
                            </div>
                            <StatusBadge variant="meta">
                              {item.goalCategories
                                .map((goal) =>
                                  getNotableGoalCategoryLabel(goal, locale),
                                )
                                .join(" · ")}
                            </StatusBadge>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : visibleRecommendations.length === 0 ? (
              <SurfaceCard variant="empty" padding="md" className="space-y-2 py-8 text-center">
                <div className="text-sm font-semibold text-ink-primary">
                  {copy.emptyResultsTitle}
                </div>
                <p className="text-xs text-ink-muted">
                  {copy.emptyResultsDescription}
                </p>
              </SurfaceCard>
            ) : (
              <div className="space-y-2.5" data-testid="notable-results-list">
                {visibleRecommendations.map((rec) => {
                  const displayName = getPassiveDisplayName(rec.node, locale);
                  const isSelected =
                    activeReachableRecommendation?.nodeId === rec.nodeId;
                  const tier = classifyNotableEfficiency(rec);

                  return (
                    <div
                      key={rec.nodeId}
                      role="button"
                      tabIndex={0}
                      data-testid={`notable-card-${rec.nodeId}`}
                      data-selected={isSelected ? "true" : "false"}
                      onClick={() => setSelectedNodeId(rec.nodeId)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedNodeId(rec.nodeId);
                        }
                      }}
                      className={`cursor-pointer rounded-[var(--radius-card)] border p-4 transition-colors ${
                        isSelected
                          ? "border-border-brass bg-surface-elevated shadow-[inset_0_0_0_1px_rgba(227,200,136,0.18)]"
                          : "border-border-card bg-surface-card hover:border-border-brass-dim"
                      }`}
                    >
                      {/* Top row: Name + Kind + Cost + Value Tier */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-ink-primary">
                              {displayName}
                            </h3>
                            {rec.kind === "keystone" && (
                              <StatusBadge variant="lineage">
                                {copy.keystoneMeta}
                              </StatusBadge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <EfficiencyTierLabel
                              tier={tier}
                              label={copy.efficiencyTiers[tier]}
                            />
                            {rec.goalCategories.length > 0 && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="text-ink-muted/60"
                                >
                                  ·
                                </span>
                                <StatusBadge variant="meta">
                                  {rec.goalCategories
                                    .map((goal) =>
                                      getNotableGoalCategoryLabel(goal, locale),
                                    )
                                    .join(" · ")}
                                </StatusBadge>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <span
                            className="font-mono text-xs font-semibold text-accent-brass-bright"
                            data-testid={`notable-distance-${rec.nodeId}`}
                          >
                            {copy.pointsCostShort(rec.distance)}
                          </span>
                          <Button
                            variant={isSelected ? "primary" : "secondary"}
                            size="sm"
                            data-testid={`notable-plan-btn-${rec.nodeId}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handlePinRecommendation(rec);
                            }}
                          >
                            {copy.planButtonShort}
                          </Button>
                        </div>
                      </div>

                      {/* Stat lines */}
                      <ul className="mt-2.5 space-y-1 text-xs leading-relaxed text-ink-secondary">
                        {rec.node.stats.map((stat, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span
                              aria-hidden="true"
                              className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-brass/70"
                            />
                            <span>{stat}</span>
                          </li>
                        ))}
                      </ul>

                      {/* Matched Tags */}
                      {rec.matchedTags.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border-hairline pt-2.5">
                          <span className="text-[11px] font-medium text-ink-muted">
                            {copy.matchedTagsLabel}:
                          </span>
                          {rec.matchedTags.map((tag) => (
                            <IngameKeywordBadge
                              key={tag}
                              mechanic={
                                MECHANIC_TAG_SET.has(tag)
                                  ? (tag as MechanicTag)
                                  : undefined
                              }
                              tag={tag}
                              locale={locale}
                              messages={messages}
                              tone="brass"
                            >
                              {getAdvisorTagDisplayLabel(tag, locale)}
                            </IngameKeywordBadge>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {filteredRecommendations.length > visibleRecommendations.length && (
                  <div className="pt-1 text-center">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setVisibleLimit((prev) => prev + PAGE_INCREMENT)
                      }
                      data-testid="notable-show-more-button"
                    >
                      {copy.showMoreButton(
                        filteredRecommendations.length -
                          visibleRecommendations.length,
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN (Sticky): Path Preview + Planned Route */}
          <div className="space-y-4 lg:sticky lg:top-24">
            {/* Path Preview / Anoint Detail Card */}
            <SurfaceCard
              padding="md"
              className="space-y-3.5"
              data-testid="notable-preview-panel"
            >
              {viewMode === "anointOnly" ? (
                activeAnointRecommendation ? (
                  <>
                    <div className="space-y-1">
                      <div className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
                        {copy.anointDetailTitle}
                      </div>
                      <h3 className="text-base font-semibold text-ink-primary">
                        {getPassiveDisplayName(
                          activeAnointRecommendation.node,
                          locale,
                        )}
                      </h3>
                      <StatusBadge variant="meta">
                        {copy.anointZeroPointsMeta}
                      </StatusBadge>
                    </div>

                    <Callout tone="brass" title={copy.recipeLabel}>
                      <div className="font-mono text-sm font-semibold text-accent-brass-bright">
                        {activeAnointRecommendation.recipe.join(" + ")}
                      </div>
                    </Callout>

                    <ul className="space-y-1 text-xs leading-relaxed text-ink-secondary">
                      {activeAnointRecommendation.node.stats.map((stat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span
                            aria-hidden="true"
                            className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-brass/75"
                          />
                          <span>{stat}</span>
                        </li>
                      ))}
                    </ul>

                    <p className="text-xs leading-relaxed text-ink-muted">
                      {copy.anointDetailExplanation}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-ink-muted">
                    {copy.previewEmptyHint}
                  </p>
                )
              ) : activeReachableRecommendation && activePathPreview ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-display text-[11px] font-semibold tracking-[0.07em] text-accent-brass-bright uppercase">
                        {copy.previewHeading}
                      </div>
                      <h3 className="text-base font-semibold text-ink-primary">
                        {getPassiveDisplayName(
                          activeReachableRecommendation.node,
                          locale,
                        )}
                      </h3>
                      <EfficiencyTierLabel
                        tier={classifyNotableEfficiency(
                          activeReachableRecommendation,
                        )}
                        label={
                          copy.efficiencyTiers[
                            classifyNotableEfficiency(
                              activeReachableRecommendation,
                            )
                          ]
                        }
                      />
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      data-testid="notable-preview-plan-button"
                      onClick={() =>
                        handlePinRecommendation(activeReachableRecommendation)
                      }
                    >
                      {copy.planTargetButton(
                        activeReachableRecommendation.distance,
                      )}
                    </Button>
                  </div>

                  <NotablePathSvgPreview
                    preview={activePathPreview}
                    targetDisplayName={getPassiveDisplayName(
                      activeReachableRecommendation.node,
                      locale,
                    )}
                    locale={locale}
                    messages={messages}
                  />
                </>
              ) : (
                <p className="text-xs text-ink-muted">
                  {copy.previewEmptyHint}
                </p>
              )}
            </SurfaceCard>

            {/* Planned Route Summary Card */}
            <SurfaceCard
              padding="md"
              className="space-y-3"
              data-testid="notable-planned-route-panel"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
                    {copy.plannedRouteHeading}
                  </div>
                  {plannedSteps.length > 0 && (
                    <StatusBadge
                      variant="socketed"
                      dataTestId="notable-planned-total"
                    >
                      {copy.plannedRouteTotal(
                        totalPlannedPoints,
                        plannedSteps.length,
                      )}
                    </StatusBadge>
                  )}
                </div>

                {plannedSteps.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onClearPlannedTargets}
                    data-testid="notable-clear-plan-button"
                  >
                    {copy.clearPlanButton}
                  </Button>
                )}
              </div>

              {plannedSteps.length === 0 ? (
                <p className="text-xs leading-relaxed text-ink-muted">
                  {copy.plannedRouteEmpty}
                </p>
              ) : (
                <ol
                  className="space-y-2"
                  data-testid="notable-planned-steps-list"
                >
                  {plannedSteps.map((step, index) => {
                    const targetNode = treeIndex.getNodeById(step.targetNodeId);
                    const stepName = targetNode
                      ? getPassiveDisplayName(targetNode, locale)
                      : `#${step.targetNodeId}`;

                    return (
                      <li
                        key={step.targetNodeId}
                        data-testid={`planned-step-${step.targetNodeId}`}
                        className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset/75 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-ink-muted">
                              {index + 1}.
                            </span>
                            <span className="truncate text-xs font-semibold text-ink-primary">
                              {stepName}
                            </span>
                          </div>
                          <div className="pl-5 font-mono text-[11px] text-accent-brass-bright">
                            {copy.plannedStepCost(step.pathNodeIds.length)}
                          </div>
                        </div>

                        <Button
                          variant="ghost"
                          size="sm"
                          data-testid={`remove-planned-step-${step.targetNodeId}`}
                          onClick={() =>
                            onRemovePlannedTarget(
                              step.targetNodeId,
                              stepName,
                              treeIndex,
                            )
                          }
                        >
                          {copy.removeStepButton}
                        </Button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </SurfaceCard>
          </div>
        </div>
      </div>
    </SectionPanel>
  );
}
