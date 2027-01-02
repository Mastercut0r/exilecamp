import {
  getSkillTagLabel,
  analyzeMacroCombos,
  DEFAULT_SUPPORT_SOCKETS,
  exploreCompatibleMetaSocketSkills,
  exploreCompatibleSupports,
  getActiveSupportVariant,
  getKeySkillTags,
  getSkillFocusLabel,
  getSkillRoleSupportFocus,
  getSupportDesiredEffectLabel,
  getVariantSocketedSkillIds,
  inferDefaultSkillFocus,
  isMetaSocketSkill,
  isSpiritBoardSkill,
  MAX_SUPPORT_SOCKETS,
  MAX_SUPPORT_VARIANTS,
  MIN_SUPPORT_SOCKETS,
  resolveLocalizedText,
  resolveSkillFocus,
  resolveSlotSocketLimit,
  SKILL_FOCUSES,
  summarizeVariantMechanics,
  SUPPORT_DESIRED_EFFECTS,
  SUPPORT_EXPLORER_CATEGORIES,
  type BuildPlan,
  type BuildSkillSlot,
  type ComboCatalog,
  type LineageFilterMode,
  type PlannedPassiveBonuses,
  type SkillDefinition,
  type SkillFocus,
  type SupportDefinition,
  type SupportDesiredEffect,
  type SupportedLocale,
  type SupportExplorerCategory,
  type SupportExplorerTargetFilter,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useRef, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { SKILL_LEVEL_INDEX } from "../skill-level-index";
import { generateVariantId } from "../storage/build-storage";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { MetaSkillSocketPanel } from "./MetaSkillSocketPanel";
import { scrollElementIntoViewBelowHeader } from "./scroll-below-header";
import { SkillSocketBar } from "./SkillSocketBar";
import { SocketMechanicsSummaryBar } from "./SocketMechanicsSummaryBar";
import { SupportFamilyCard } from "./SupportFamilyCard";
import { SupportVariantComparisonPanel } from "./SupportVariantComparisonPanel";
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

interface SupportExplorerWorkbenchProps {
  readonly build: BuildPlan;
  /** Damage bonuses of the tree plan. Absent without any. */
  readonly plannedPassives?: PlannedPassiveBonuses | undefined;
  readonly slot: BuildSkillSlot;
  readonly skill: SkillDefinition;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  /** Passives that can generate resources, see `ComboCatalog.passives`. */
  readonly resourcePassives?: ComboCatalog["passives"];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly initialEditingVariantId?: string;
  readonly onBackToMacroBoard: () => void;
  readonly onSelectSlot: (slotId: string) => void;
  readonly onChangeSlotFocus?: (slotId: string, focus: SkillFocus) => void;
  readonly onChangeSlotSocketLimit?: (slotId: string, socketLimit: number) => void;
  readonly onUpdateSlotSupports: (
    slotId: string,
    variantId: string | undefined,
    supportIds: readonly string[],
  ) => void;
  readonly onUpdateSlotSocketedSkills?: (
    slotId: string,
    variantId: string | undefined,
    socketedSkillIds: readonly string[],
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

const FOCUS_ACCENT_DOT: Record<SkillFocus, string> = {
  clear: "bg-accent-brass-bright",
  setup: "bg-accent-frost",
  payoff: "bg-accent-crimson",
  utility: "bg-accent-jade",
};

const SOCKET_LIMIT_OPTIONS = [2, 3, 4, 5] as const;

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" strokeLinecap="square" />
    </svg>
  );
}

type SupportExplorerTab = "all" | SupportExplorerCategory;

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

function formatSelectedTiersSummary(
  tiers: readonly number[],
  tierPrefix: string,
): string {
  const sorted = [...tiers].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return `${tierPrefix} ${sorted[0]}`;
  const isContiguous = sorted.every(
    (tier, idx) => idx === 0 || tier === sorted[idx - 1]! + 1,
  );
  if (isContiguous) {
    return `${tierPrefix} ${sorted[0]}–${sorted[sorted.length - 1]}`;
  }
  return `${tierPrefix} ${sorted.join(", ")}`;
}

function getTabLabel(
  tab: SupportExplorerTab,
  copy: UiMessages["supportExplorer"],
): string {
  if (tab === "all") {
    return copy.categoryAllMatches;
  }
  return getCategoryLabel(tab, copy);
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
  plannedPassives,
  slot,
  skill,
  skills,
  supports,
  resourcePassives,
  locale,
  messages,
  initialEditingVariantId,
  onBackToMacroBoard,
  onSelectSlot,
  onChangeSlotFocus,
  onChangeSlotSocketLimit,
  onUpdateSlotSupports,
  onUpdateSlotSocketedSkills,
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
  const socketedSkillIds = getVariantSocketedSkillIds(editingVariant);
  const totalOccupiedSockets =
    socketedSupportIds.length + socketedSkillIds.length;

  const persistedSocketLimit = resolveSlotSocketLimit(slot);
  const [localSocketLimit, setLocalSocketLimit] = useState<number>(() =>
    Math.min(
      MAX_SUPPORT_SOCKETS,
      Math.max(
        MIN_SUPPORT_SOCKETS,
        slot.socketLimit !== undefined
          ? persistedSocketLimit
          : Math.max(DEFAULT_SUPPORT_SOCKETS, totalOccupiedSockets),
      ),
    ),
  );
  const socketLimit = onChangeSlotSocketLimit
    ? persistedSocketLimit
    : localSocketLimit;

  const handleChangeSocketLimit = (nextLimit: number) => {
    if (onChangeSlotSocketLimit) {
      onChangeSlotSocketLimit(slot.id, nextLimit);
    } else {
      setLocalSocketLimit(nextLimit);
    }
  };
  const [activeCategory, setActiveCategory] =
    useState<SupportExplorerTab>("recommended");
  const [categoryBeforeDiscovery, setCategoryBeforeDiscovery] =
    useState<SupportExplorerCategory>("recommended");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDesiredEffects, setSelectedDesiredEffects] = useState<
    readonly SupportDesiredEffect[]
  >([]);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [metaSearchQuery, setMetaSearchQuery] = useState("");
  const [targetFilter, setTargetFilter] =
    useState<SupportExplorerTargetFilter>("all");
  const [lineageMode, setLineageMode] = useState<LineageFilterMode>("exclude");
  const [selectedTiers, setSelectedTiers] = useState<readonly number[]>([]);
  const [includeUntiered, setIncludeUntiered] = useState(true);
  const [pendingScrollTarget, setPendingScrollTarget] = useState<{
    readonly gemFamily: string;
    readonly requestId: number;
  } | null>(null);
  const [highlightedFamily, setHighlightedFamily] = useState<string | null>(
    null,
  );
  const scrollRequestIdRef = useRef(0);
  const supportCardElementsRef = useRef<Map<string, HTMLElement>>(new Map());

  // Reset search, desired effects, category & editing variant when switching to a different skill slot
  useEffect(() => {
    setActiveCategory("recommended");
    setCategoryBeforeDiscovery("recommended");
    setSearchQuery("");
    setSelectedDesiredEffects([]);
    setMetaSearchQuery("");
    setTargetFilter("all");
    setEditingVariantId(activeMacroVariant?.id ?? slot.variants[0]?.id);
    setLocalSocketLimit(resolveSlotSocketLimit(slot));
    setPendingScrollTarget(null);
    setHighlightedFamily(null);
  }, [slot.id]);

  // Reset targetFilter if all socketed active skills are removed
  useEffect(() => {
    if (socketedSkillIds.length === 0 && targetFilter !== "all") {
      setTargetFilter("all");
    }
  }, [socketedSkillIds.length, targetFilter]);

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
    () => analyzeMacroCombos(build, { skills, supports, passives: resourcePassives }),
    [build, skills, supports, resourcePassives],
  );
  const { missingMechanics, chargeGains } = comboAnalysis;

  const effectiveFocus = resolveSkillFocus(slot.role, skill);
  const defaultFocus = useMemo(() => inferDefaultSkillFocus(skill), [skill]);
  const isUsingDefaultFocus = effectiveFocus === defaultFocus;
  const isSpiritSkill = useMemo(() => isSpiritBoardSkill(skill), [skill]);
  const isMetaSkill = useMemo(() => isMetaSocketSkill(skill), [skill]);

  const resolvedSocketedActiveSkills = useMemo(() => {
    const resolved: SkillDefinition[] = [];
    for (const id of socketedSkillIds) {
      const candidate = skillsById.get(id);
      if (candidate) {
        resolved.push(candidate);
      }
    }
    return resolved;
  }, [socketedSkillIds, skillsById]);

  const buildTopLevelSkillIds = useMemo(
    () =>
      build.skillSlots
        .map((candidate) => candidate.skillId)
        .filter((id): id is string => Boolean(id)),
    [build.skillSlots],
  );

  const metaSkillExplorerResult = useMemo(
    () =>
      exploreCompatibleMetaSocketSkills(skill, skills, {
        socketedSkillIds,
        buildSkillIds: buildTopLevelSkillIds,
        focusTags: build.focusTags,
        missingMechanics,
        chargeGains,
        searchQuery: metaSearchQuery,
        locale,
      }),
    [
      skill,
      skills,
      socketedSkillIds,
      buildTopLevelSkillIds,
      build.focusTags,
      missingMechanics,
      chargeGains,
      metaSearchQuery,
      locale,
    ],
  );

  const explorerResult = useMemo(
    () =>
      exploreCompatibleSupports(skill, effectiveFocus, supports, {
        socketedSupportIds,
        socketedActiveSkills: resolvedSocketedActiveSkills,
        targetFilter,
        lineage: lineageMode,
        ...(selectedTiers.length > 0 ? { tiers: selectedTiers } : {}),
        includeUntiered,
        searchQuery,
        ...(selectedDesiredEffects.length > 0
          ? { desiredEffects: selectedDesiredEffects }
          : {}),
        locale,
        missingMechanics,
        focusTags: build.focusTags,
        buildProducedMechanics: comboAnalysis.producedMechanics,
        skillLevels: SKILL_LEVEL_INDEX,
        buildContext: {
          plan: build,
          currentSlotId: slot.id,
          skillsById,
          passives: plannedPassives,
          chargeGains,
        },
      }),
    [
      plannedPassives,
      skill,
      effectiveFocus,
      slot.id,
      supports,
      skillsById,
      socketedSupportIds,
      resolvedSocketedActiveSkills,
      targetFilter,
      lineageMode,
      selectedTiers,
      includeUntiered,
      searchQuery,
      selectedDesiredEffects,
      locale,
      missingMechanics,
      comboAnalysis.producedMechanics,
      chargeGains,
      build,
    ],
  );

  const resolvedSkillName =
    resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
  const activeFocusLabel = getSkillFocusLabel(effectiveFocus, locale);
  const defaultFocusLabel = getSkillFocusLabel(defaultFocus, locale);
  const roleFocus = getSkillRoleSupportFocus(effectiveFocus);
  const roleFocusText =
    resolveLocalizedText(roleFocus.summary, locale) ?? roleFocus.summary.en;
  const spiritBadgeLabel =
    skill.spiritReservation !== undefined && skill.spiritReservation > 0
      ? `${copy.spiritSkillBadge} · ${skill.spiritReservation} ${messages.macroBoard.spiritUnit}`
      : copy.spiritSkillBadge;
  const keyTags = getKeySkillTags(skill, 6);

  const resolvedSocketedSupports = socketedSupportIds.map((id) => ({
    id,
    support: supportsById.get(id),
  }));

  const editingVariantMechanicsSummary = useMemo(() => {
    if (!editingVariant || editingVariant.supportIds.length === 0) {
      return undefined;
    }
    return summarizeVariantMechanics(editingVariant, supportsById, {
      skill,
      skillLevels: SKILL_LEVEL_INDEX,
      buildContext: {
        plan: build,
        currentSlotId: slot.id,
        skillsById,
        passives: plannedPassives,
        chargeGains,
      },
    });
  }, [editingVariant, supportsById, skill, build, slot.id, skillsById, plannedPassives, chargeGains]);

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

  const hasActiveSearch = searchQuery.trim().length > 0;
  const hasActiveDesiredEffects = selectedDesiredEffects.length > 0;
  const hasActiveDiscoveryFilter = hasActiveSearch || hasActiveDesiredEffects;
  const visibleTabs: readonly SupportExplorerTab[] = hasActiveDiscoveryFilter
    ? ["all", ...SUPPORT_EXPLORER_CATEGORIES]
    : SUPPORT_EXPLORER_CATEGORIES;
  const effectiveActiveTab: SupportExplorerTab =
    !hasActiveDiscoveryFilter && activeCategory === "all"
      ? categoryBeforeDiscovery
      : activeCategory;
  const getTabCount = (tab: SupportExplorerTab): number =>
    tab === "all"
      ? explorerResult.totalCompatibleFamilies
      : explorerResult.categoryCounts[tab];
  const visibleGroups =
    effectiveActiveTab === "all"
      ? explorerResult.groups
      : explorerResult.groupsByCategory[effectiveActiveTab];
  const otherTabsWithMatches: readonly SupportExplorerTab[] =
    effectiveActiveTab === "all"
      ? []
      : visibleTabs.filter(
          (tab) => tab !== effectiveActiveTab && getTabCount(tab) > 0,
        );

  const visibleDesiredEffects = SUPPORT_DESIRED_EFFECTS.filter(
    (effect) =>
      explorerResult.availableDesiredEffects.includes(effect) ||
      selectedDesiredEffects.includes(effect),
  );
  const activeDesiredEffectCounts =
    hasActiveDiscoveryFilter && effectiveActiveTab !== "all"
      ? explorerResult.desiredEffectCountsByCategory[effectiveActiveTab]
      : explorerResult.desiredEffectCounts;

  const activeMoreFilterSummaries: string[] = [];
  if (selectedTiers.length > 0) {
    activeMoreFilterSummaries.push(
      formatSelectedTiersSummary(selectedTiers, copy.tierPrefix),
    );
    if (!includeUntiered) {
      activeMoreFilterSummaries.push(copy.moreFiltersUntieredOffBadge);
    }
  }
  if (lineageMode === "include") {
    activeMoreFilterSummaries.push(
      `${copy.lineageBadge}: ${copy.lineageInclude}`,
    );
  } else if (lineageMode === "only") {
    activeMoreFilterSummaries.push(copy.lineageOnly);
  }
  const hasActiveMoreFilters = activeMoreFilterSummaries.length > 0;
  const hasAnyActiveFilter =
    hasActiveDiscoveryFilter || hasActiveMoreFilters || targetFilter !== "all";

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
      totalOccupiedSockets >= socketLimit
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

  function handleSelectSocketedSupport(
    supportId: string,
    variantId?: string,
  ) {
    const targetSupport = supportsById.get(supportId);
    if (!targetSupport) return;

    if (variantId && variantId !== editingVariant?.id) {
      setEditingVariantId(variantId);
    }

    // Minimal-invasively relax filters that would definitely exclude the target support
    if (targetSupport.isLineage && lineageMode === "exclude") {
      setLineageMode("include");
    } else if (!targetSupport.isLineage && lineageMode === "only") {
      setLineageMode("include");
    }

    if (selectedTiers.length > 0) {
      if (
        targetSupport.tier > 0 &&
        !selectedTiers.includes(targetSupport.tier)
      ) {
        setSelectedTiers((prev) =>
          [...prev, targetSupport.tier].sort((a, b) => a - b),
        );
      } else if (targetSupport.tier <= 0 && !includeUntiered) {
        setIncludeUntiered(true);
      }
    }

    scrollRequestIdRef.current += 1;
    setPendingScrollTarget({
      gemFamily: targetSupport.gemFamily,
      requestId: scrollRequestIdRef.current,
    });
  }

  useEffect(() => {
    if (!pendingScrollTarget) return;

    const { gemFamily } = pendingScrollTarget;
    const isInVisibleGroups = visibleGroups.some(
      (group) => group.gemFamily === gemFamily,
    );

    if (isInVisibleGroups) {
      const cardElement = supportCardElementsRef.current.get(gemFamily);
      if (cardElement) {
        scrollElementIntoViewBelowHeader(cardElement, {
          block: "start",
          gapPx: 16,
        });
      }
      setHighlightedFamily(gemFamily);
      setPendingScrollTarget(null);
      return;
    }

    const isInExplorerGroups = explorerResult.groups.some(
      (group) => group.gemFamily === gemFamily,
    );

    if (isInExplorerGroups) {
      const matchingCategory = SUPPORT_EXPLORER_CATEGORIES.find((category) =>
        explorerResult.groupsByCategory[category].some(
          (group) => group.gemFamily === gemFamily,
        ),
      );
      if (matchingCategory && effectiveActiveTab !== matchingCategory) {
        setActiveCategory(matchingCategory);
        if (!hasActiveDiscoveryFilter) {
          setCategoryBeforeDiscovery(matchingCategory);
        }
        return;
      }
    }

    // Target is hidden by active discovery/target/more filters: relax them to reveal it
    if (
      hasActiveSearch ||
      hasActiveDesiredEffects ||
      targetFilter !== "all" ||
      lineageMode !== "include" ||
      selectedTiers.length > 0 ||
      !includeUntiered
    ) {
      if (hasActiveSearch) setSearchQuery("");
      if (hasActiveDesiredEffects) setSelectedDesiredEffects([]);
      if (targetFilter !== "all") setTargetFilter("all");
      if (lineageMode !== "include") setLineageMode("include");
      if (selectedTiers.length > 0) setSelectedTiers([]);
      if (!includeUntiered) setIncludeUntiered(true);
      return;
    }

    // Target support is not part of the compatible explorer list for this skill
    setPendingScrollTarget(null);
  }, [
    pendingScrollTarget,
    visibleGroups,
    explorerResult,
    effectiveActiveTab,
    hasActiveDiscoveryFilter,
    hasActiveSearch,
    hasActiveDesiredEffects,
    targetFilter,
    lineageMode,
    selectedTiers,
    includeUntiered,
  ]);

  useEffect(() => {
    if (!highlightedFamily) return;
    const timeoutId = window.setTimeout(() => {
      setHighlightedFamily(null);
    }, 1800);
    return () => window.clearTimeout(timeoutId);
  }, [highlightedFamily]);

  function handleSocketActiveSkill(skillId: string) {
    if (!onUpdateSlotSocketedSkills) return;
    if (
      socketedSkillIds.includes(skillId) ||
      totalOccupiedSockets >= socketLimit
    ) {
      return;
    }
    onUpdateSlotSocketedSkills(slot.id, editingVariant?.id, [
      ...socketedSkillIds,
      skillId,
    ]);
  }

  function handleUnsocketActiveSkill(skillId: string) {
    if (!onUpdateSlotSocketedSkills) return;
    onUpdateSlotSocketedSkills(
      slot.id,
      editingVariant?.id,
      socketedSkillIds.filter((id) => id !== skillId),
    );
  }

  function handleUnsocketActiveSkillFromVariant(
    variantId: string,
    skillId: string,
  ) {
    if (!onUpdateSlotSocketedSkills) return;
    const targetVariant = slot.variants.find(
      (variant) => variant.id === variantId,
    );
    if (!targetVariant) return;
    const currentIds = getVariantSocketedSkillIds(targetVariant);
    const nextIds = currentIds.filter((id) => id !== skillId);
    if (nextIds.length === currentIds.length) return;
    onUpdateSlotSocketedSkills(slot.id, variantId, nextIds);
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

  function handleSearchQueryChange(nextQuery: string) {
    const wasActive = hasActiveDiscoveryFilter;
    const willBeActive =
      nextQuery.trim().length > 0 || selectedDesiredEffects.length > 0;
    setSearchQuery(nextQuery);

    if (!wasActive && willBeActive) {
      setCategoryBeforeDiscovery(
        activeCategory === "all" ? "recommended" : activeCategory,
      );
      setActiveCategory("all");
    } else if (wasActive && !willBeActive) {
      setActiveCategory(categoryBeforeDiscovery);
    }
  }

  function handleToggleDesiredEffect(effect: SupportDesiredEffect) {
    const nextEffects = selectedDesiredEffects.includes(effect)
      ? selectedDesiredEffects.filter((item) => item !== effect)
      : SUPPORT_DESIRED_EFFECTS.filter(
          (item) => item === effect || selectedDesiredEffects.includes(item),
        );
    const wasActive = hasActiveDiscoveryFilter;
    const willBeActive = hasActiveSearch || nextEffects.length > 0;
    setSelectedDesiredEffects(nextEffects);

    if (!wasActive && willBeActive) {
      setCategoryBeforeDiscovery(
        activeCategory === "all" ? "recommended" : activeCategory,
      );
      setActiveCategory("all");
    } else if (wasActive && !willBeActive) {
      setActiveCategory(categoryBeforeDiscovery);
    }
  }

  function handleClearDesiredEffects() {
    const wasActive = hasActiveDiscoveryFilter;
    const willBeActive = hasActiveSearch;
    setSelectedDesiredEffects([]);
    if (wasActive && !willBeActive) {
      setActiveCategory(categoryBeforeDiscovery);
    }
  }

  function handleResetMoreFilters() {
    setLineageMode("exclude");
    setSelectedTiers([]);
    setIncludeUntiered(true);
  }

  function handleResetFilters() {
    const restoreCategory = hasActiveDiscoveryFilter
      ? categoryBeforeDiscovery
      : "recommended";
    setSearchQuery("");
    setSelectedDesiredEffects([]);
    setTargetFilter("all");
    setLineageMode("exclude");
    setSelectedTiers([]);
    setIncludeUntiered(true);
    setActiveCategory(restoreCategory);
    setCategoryBeforeDiscovery(restoreCategory);
  }

  const isOverSocketLimit = totalOccupiedSockets > socketLimit;

  const explorerContent = (
    <div className="space-y-4">
      {/* Context Header Bar: Shows active editing target (flat left-accented Callout) */}
      <Callout
        tone={editingVariant ? "brass" : "frost"}
        dataTestId="explorer-editing-context-bar"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${
                editingVariant ? "bg-accent-brass-bright" : "bg-ink-muted"
              }`}
            />
            {editingVariant ? (
              <>
                <span className="font-medium text-accent-brass-bright">
                  {copy.editingVariantContextLabel}:
                </span>
                <strong
                  data-testid="explorer-editing-variant-name"
                  className="text-sm font-semibold text-ink-primary"
                >
                  {editingVariant.name}
                </strong>
                <StatusBadge
                  variant="meta"
                  items={[
                    `${totalOccupiedSockets} / ${socketLimit} ${copy.socketsUsedSuffix}`,
                  ]}
                />
              </>
            ) : (
              <span className="text-ink-secondary">
                {copy.editingVariantEmptyHint}
              </span>
            )}
          </div>
        </div>
      </Callout>

      {/* Meta Skill: Socketable Active Skills (e.g. Freezing Mark in Pounce) */}
      {isMetaSkill && onUpdateSlotSocketedSkills && (
        <MetaSkillSocketPanel
          explorerResult={metaSkillExplorerResult}
          socketLimit={socketLimit}
          totalSocketedCount={totalOccupiedSockets}
          searchQuery={metaSearchQuery}
          onSearchQueryChange={setMetaSearchQuery}
          locale={locale}
          messages={messages}
          onSocketActiveSkill={handleSocketActiveSkill}
          onUnsocketActiveSkill={handleUnsocketActiveSkill}
        />
      )}

      {/* Search + Compatible Count Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TextInput
          type="search"
          size="md"
          value={searchQuery}
          onChange={(event) => handleSearchQueryChange(event.target.value)}
          placeholder={copy.searchPlaceholder}
          aria-label={copy.searchPlaceholder}
          leadingIcon={<SearchIcon />}
          className="!pr-16"
          wrapperClassName="min-w-[220px] flex-1"
          trailingElement={
            searchQuery.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleSearchQueryChange("")}
                className="!h-6 !px-1.5 text-[11px]"
              >
                {copy.clearSearch}
              </Button>
            ) : undefined
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            variant="meta"
            items={[
              `${explorerResult.totalCompatibleFamilies} ${copy.compatibleSummaryFamilies}`,
              `${explorerResult.totalCompatibleSupports} ${copy.compatibleSummarySupports}`,
            ]}
          />
          {hasAnyActiveFilter && (
            <Button
              variant="ghost"
              size="sm"
              data-testid="reset-all-filters-button"
              onClick={handleResetFilters}
              className="!h-7 !px-2 text-xs"
            >
              {copy.resetAllFiltersButton}
            </Button>
          )}
        </div>
      </div>

      {/* Quick Desired-Effect Filters (only skill-relevant effects + active selections) */}
      {visibleDesiredEffects.length > 0 && (
        <div
          data-testid="desired-effects-filter-bar"
          className="flex flex-wrap items-center gap-x-2.5 gap-y-2"
        >
          <span className="text-xs font-semibold text-ink-primary">
            {copy.desiredEffectsLabel}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleDesiredEffects.map((effect) => {
              const isSelected = selectedDesiredEffects.includes(effect);
              const count = activeDesiredEffectCounts[effect];
              return (
                <ToggleChip
                  key={effect}
                  size="sm"
                  selected={isSelected}
                  count={count}
                  dataTestId={`desired-effect-chip-${effect}`}
                  onToggle={() => handleToggleDesiredEffect(effect)}
                >
                  {getSupportDesiredEffectLabel(effect, locale)}
                </ToggleChip>
              );
            })}
            {hasActiveDesiredEffects && (
              <Button
                variant="ghost"
                size="sm"
                data-testid="clear-desired-effects-button"
                onClick={handleClearDesiredEffects}
                className="!h-7 !px-2 text-xs"
              >
                {copy.clearDesiredEffectsButton}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Collapsible Secondary Filters ("More Filters": Tier, Lineage & Untiered) */}
      <SurfaceCard padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Button
              variant="secondary"
              size="sm"
              data-testid="more-filters-toggle"
              aria-expanded={moreFiltersOpen}
              aria-controls="support-more-filters-panel"
              aria-label={
                moreFiltersOpen
                  ? copy.moreFiltersHideAria
                  : copy.moreFiltersShowAria
              }
              onClick={() => setMoreFiltersOpen((prev) => !prev)}
            >
              <span aria-hidden="true" className="text-[10px] leading-none">
                {moreFiltersOpen ? "▾" : "▸"}
              </span>
              <span>{copy.moreFiltersLabel}</span>
              {hasActiveMoreFilters && (
                <span className="font-mono text-[11px] text-accent-brass-bright">
                  ({activeMoreFilterSummaries.length})
                </span>
              )}
            </Button>

            {hasActiveMoreFilters ? (
              <StatusBadge
                variant="highlight"
                dataTestId="more-filters-active-summary"
              >
                {activeMoreFilterSummaries.join(" · ")}
              </StatusBadge>
            ) : (
              !moreFiltersOpen &&
              lineageMode === "exclude" &&
              explorerResult.compatibleLineageCount > 0 && (
                <StatusBadge
                  variant="meta"
                  dataTestId="more-filters-default-summary"
                  items={[
                    `${copy.lineageFilterLabel}: ${copy.lineageExclude} (${explorerResult.compatibleLineageCount})`,
                  ]}
                />
              )
            )}
          </div>

          {hasActiveMoreFilters && (
            <Button
              variant="ghost"
              size="sm"
              data-testid="reset-more-filters-button"
              onClick={handleResetMoreFilters}
              className="!h-7 !px-2 text-xs"
            >
              {copy.resetMoreFiltersButton}
            </Button>
          )}
        </div>

        {moreFiltersOpen && (
          <div
            id="support-more-filters-panel"
            data-testid="more-filters-panel"
            className="grid gap-4 border-t border-border-hairline pt-3 lg:grid-cols-2"
          >
            {/* Lineage Filter */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-primary">
                  {copy.lineageFilterLabel}
                </span>
                {lineageMode === "exclude" &&
                  explorerResult.compatibleLineageCount > 0 && (
                    <StatusBadge variant="lineage">
                      {explorerResult.compatibleLineageCount}{" "}
                      {copy.lineageHiddenCountSuffix}
                    </StatusBadge>
                  )}
              </div>

              <SegmentedControl<LineageFilterMode>
                ariaLabel={copy.lineageFilterLabel}
                size="sm"
                value={lineageMode}
                onChange={setLineageMode}
                options={[
                  { value: "exclude", label: copy.lineageExclude },
                  { value: "include", label: copy.lineageInclude },
                  { value: "only", label: copy.lineageOnly },
                ]}
              />

              <p className="text-xs leading-relaxed text-ink-muted">
                <strong className="text-ink-secondary">
                  {copy.lineageBeginnerHintTitle}
                </strong>{" "}
                {copy.lineageBeginnerHint}
              </p>
            </div>

            {/* Tier & Untiered Filter */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-primary">
                  {copy.tierFilterLabel}
                </span>
                {explorerResult.compatibleUntieredCount > 0 && (
                  <StatusBadge
                    variant="meta"
                    items={[
                      `${explorerResult.compatibleUntieredCount} ${copy.tierUntieredBadge}`,
                    ]}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <ToggleChip
                  size="sm"
                  selected={selectedTiers.length === 0}
                  onToggle={() => setSelectedTiers([])}
                >
                  {copy.allTiersLabel}
                </ToggleChip>
                {explorerResult.availableTiers.map((tier) => (
                  <ToggleChip
                    key={tier}
                    size="sm"
                    selected={selectedTiers.includes(tier)}
                    onToggle={() => handleToggleTier(tier)}
                    className="font-mono"
                  >
                    {copy.tierPrefix} {tier}
                  </ToggleChip>
                ))}
              </div>

              <div className="pt-0.5">
                <ToggleChip
                  size="sm"
                  selected={includeUntiered}
                  disabled={selectedTiers.length === 0}
                  onToggle={() => setIncludeUntiered((prev) => !prev)}
                >
                  {copy.includeUntieredLabel}
                </ToggleChip>
              </div>

              <p className="text-xs leading-relaxed text-ink-muted">
                <strong className="text-ink-secondary">
                  {copy.untieredBeginnerHintTitle}
                </strong>{" "}
                {copy.untieredBeginnerHint}
              </p>
            </div>
          </div>
        )}
      </SurfaceCard>

      {/* Optional Target Scope Filter when Meta skill has socketed active skill(s) */}
      {resolvedSocketedActiveSkills.length > 0 && (
        <div
          data-testid="support-target-filter-bar"
          className="flex flex-wrap items-center gap-x-3 gap-y-2"
        >
          <span className="text-xs font-semibold text-ink-primary">
            {copy.targetFilterLabel}:
          </span>
          <SegmentedControl<SupportExplorerTargetFilter>
            ariaLabel={copy.targetFilterLabel}
            size="sm"
            value={targetFilter}
            onChange={setTargetFilter}
            options={[
              {
                value: "all",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{copy.targetFilterAll}</span>
                    <span className="font-mono text-[11px] opacity-75">
                      {explorerResult.targetCounts.all}
                    </span>
                  </span>
                ),
              },
              {
                value: "main",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <span>
                      {copy.targetFilterMainPrefix} {resolvedSkillName}
                    </span>
                    <span className="font-mono text-[11px] opacity-75">
                      {explorerResult.targetCounts.main}
                    </span>
                  </span>
                ),
              },
              {
                value: "socketed",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <span>
                      {resolvedSocketedActiveSkills.length === 1
                        ? (resolveLocalizedText(
                            resolvedSocketedActiveSkills[0]!.localizedName,
                            locale,
                          ) ?? resolvedSocketedActiveSkills[0]!.name)
                        : copy.targetFilterSocketed}
                    </span>
                    <span className="font-mono text-[11px] opacity-75">
                      {explorerResult.targetCounts.socketed}
                    </span>
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Category Segmented Switch (+ "All matches" while search is active) */}
      <div className="border-b border-border-hairline pb-4 pt-1">
        <SegmentedControl<SupportExplorerTab>
          ariaLabel="Support Categories"
          dataTestId="support-category-tabs"
          value={effectiveActiveTab}
          onChange={setActiveCategory}
          options={visibleTabs.map((tab) => ({
            value: tab,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <span>{getTabLabel(tab, copy)}</span>
                <span className="font-mono text-[11px] opacity-75">
                  {getTabCount(tab)}
                </span>
              </span>
            ),
          }))}
        />
      </div>

      {/* Support Family Cards Grid */}
      {visibleGroups.length === 0 ? (
        <SurfaceCard variant="empty" padding="md" className="py-8 text-center">
          <p className="text-sm font-semibold text-ink-primary">
            {copy.noResultsTitle}
          </p>
          <p className="mt-1 text-xs text-ink-muted">{copy.noResultsHint}</p>

          {otherTabsWithMatches.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-ink-muted">
                {copy.matchesInOtherCategoriesPrefix}
              </span>
              {otherTabsWithMatches.map((tab) => (
                <Button
                  key={tab}
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveCategory(tab)}
                >
                  {getTabLabel(tab, copy)} ({getTabCount(tab)})
                </Button>
              ))}
            </div>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="mt-4"
          >
            {copy.resetFiltersButton}
          </Button>
        </SurfaceCard>
      ) : (
        <div className="grid gap-4 pt-1 md:grid-cols-2 2xl:grid-cols-3">
          {visibleGroups.map((group) => (
            <SupportFamilyCard
              key={`${slot.id}:${editingVariant?.id ?? "default"}:${group.gemFamily}`}
              group={group}
              mainSkillName={resolvedSkillName}
              secondarySkills={skill.secondarySkills}
              chargeGains={chargeGains}
              socketLimit={socketLimit}
              socketedCount={totalOccupiedSockets}
              skillsById={skillsById}
              supportsById={supportsById}
              locale={locale}
              messages={messages}
              onSocketSupport={handleSocketSupport}
              onUnsocketSupport={handleUnsocketSupport}
              isJumpHighlighted={highlightedFamily === group.gemFamily}
              cardRef={(element) => {
                if (element) {
                  supportCardElementsRef.current.set(group.gemFamily, element);
                } else {
                  supportCardElementsRef.current.delete(group.gemFamily);
                }
              }}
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
        <Button variant="secondary" size="sm" onClick={onBackToMacroBoard}>
          {copy.backToMacroBoard}
        </Button>

        {otherAssignedSlots.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="workbench-slot-switcher"
              className="text-xs text-ink-muted"
            >
              {copy.switchSlotLabel}:
            </label>
            <Select
              id="workbench-slot-switcher"
              size="sm"
              value={slot.id}
              onChange={(event) => onSelectSlot(event.target.value)}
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
                const candidateFocus = resolveSkillFocus(
                  candidate.role,
                  candidateSkill,
                );
                return (
                  <option key={candidate.id} value={candidate.id}>
                    {candidateName} ({getSkillFocusLabel(candidateFocus, locale)})
                  </option>
                );
              })}
            </Select>
          </div>
        )}
      </div>

      {/* Skill & Support-Focus Context Header */}
      <SectionPanel
        aria-labelledby="support-explorer-heading"
        title={copy.workbenchBadge}
        headerMeta={
          <StatusBadge variant="meta" items={[getSkillTagLabel(skill.gemType, locale)]} />
        }
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-3 sm:flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1
                id="support-explorer-heading"
                className="text-2xl font-semibold tracking-tight text-ink-primary"
              >
                {resolvedSkillName}
              </h1>
              {isSpiritSkill && (
                <StatusBadge
                  variant="spirit"
                  dataTestId="workbench-spirit-badge"
                >
                  {spiritBadgeLabel}
                </StatusBadge>
              )}
              {isMetaSkill && (
                <StatusBadge
                  variant="highlight"
                  dataTestId="workbench-meta-badge"
                >
                  {copy.metaSkillBadge}
                </StatusBadge>
              )}
            </div>

            {/* Live 1-Click Support Focus Switcher & Explanation Callout */}
            <div
              data-testid="workbench-focus-controls"
              data-active-focus={effectiveFocus}
              data-default-focus={defaultFocus}
              className="space-y-2"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  {copy.focusControlLabel}
                </span>
                <SegmentedControl<SkillFocus>
                  ariaLabel={copy.focusSwitcherAria}
                  dataTestId="workbench-focus-switcher"
                  size="sm"
                  value={effectiveFocus}
                  onChange={(nextFocus) =>
                    onChangeSlotFocus?.(slot.id, nextFocus)
                  }
                  options={SKILL_FOCUSES.map((focus) => {
                    const focusLabel = getSkillFocusLabel(focus, locale);
                    const isDefault = focus === defaultFocus;
                    return {
                      value: focus,
                      ariaLabel: isDefault
                        ? `${focusLabel} (${copy.defaultFocusOptionSuffix})`
                        : focusLabel,
                      title: isDefault
                        ? `${focusLabel} · ${copy.defaultFocusOptionSuffix}`
                        : focusLabel,
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[focus]}`}
                          />
                          <span>{focusLabel}</span>
                          {isDefault && (
                            <span
                              aria-hidden="true"
                              className="text-[10px] leading-none text-accent-brass-bright/85"
                            >
                              ✦
                            </span>
                          )}
                        </span>
                      ),
                    };
                  })}
                />
              </div>

              {/* Active focus explanation callout + subtle default suggestion / reset */}
              <Callout tone="brass" dataTestId="workbench-focus-summary">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[effectiveFocus]}`}
                    />
                    <span className="font-semibold text-accent-brass-bright">
                      {copy.roleLabelPrefix} {activeFocusLabel}
                    </span>
                    <span aria-hidden="true" className="text-ink-muted">
                      –
                    </span>
                    <span className="text-ink-secondary">{roleFocusText}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isUsingDefaultFocus ? (
                      <StatusBadge
                        variant="highlight"
                        dataTestId="workbench-default-focus-hint"
                      >
                        {copy.defaultFocusActiveHint}
                      </StatusBadge>
                    ) : (
                      <>
                        <StatusBadge
                          variant="meta"
                          dataTestId="workbench-default-focus-hint"
                          items={[
                            `${copy.defaultFocusPrefix} ${defaultFocusLabel}`,
                          ]}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          data-testid="workbench-reset-focus-button"
                          onClick={() =>
                            onChangeSlotFocus?.(slot.id, defaultFocus)
                          }
                          className="!h-6 !px-2 text-xs"
                        >
                          {copy.resetFocusButton}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </Callout>
            </div>

            {keyTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {keyTags.map((tag) => (
                  <IngameKeywordBadge
                    key={tag}
                    tag={tag}
                    tone="neutral"
                    locale={locale}
                    messages={messages}
                  >
                    {getSkillTagLabel(tag, locale)}
                  </IngameKeywordBadge>
                ))}
              </div>
            )}
          </div>

          <SurfaceCard padding="sm" className="min-w-[168px] sm:text-right">
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
              {copy.combinedManaLabel}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-accent-brass-bright">
              {combinedManaPercent}%
            </div>
            <StatusBadge
              variant="meta"
              className="mt-0.5 sm:justify-end"
              items={[
                `${totalOccupiedSockets} / ${socketLimit} ${copy.socketsUsedSuffix}`,
              ]}
            />
          </SurfaceCard>
        </div>

        {/* Open build combo gap callout if compatible supports can cover them */}
        {openGapsCoveredByCompatible.length > 0 && (
          <Callout tone="jade" className="mt-4">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-[#8be0ac]">
                {copy.openGapsBannerPrefix}
              </span>
              {openGapsCoveredByCompatible.map((mechanic) => (
                <IngameKeywordBadge
                  key={mechanic}
                  mechanic={mechanic}
                  tone="jade"
                  locale={locale}
                  messages={messages}
                >
                  {getMechanicLabel(mechanic, locale)}
                </IngameKeywordBadge>
              ))}
              <span className="text-ink-secondary">
                {copy.openGapsBannerSuffix}
              </span>
            </div>
          </Callout>
        )}

        {/* Socket Bar & Socket-Limit Selector (2-5) */}
        <SurfaceCard padding="md" className="mt-5 bg-surface-inset/50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="font-display text-xs font-semibold uppercase tracking-[0.07em] text-accent-brass-bright">
                {copy.socketBarHeading}
              </h2>
              {editingVariant && (
                <div className="flex flex-wrap items-center gap-2">
                  {slot.variants.length > 1 &&
                  activeMacroVariant?.id === editingVariant.id ? (
                    <StatusBadge variant="socketed">
                      {editingVariant.name} · {variantCopy.macroActiveShortBadge}
                    </StatusBadge>
                  ) : (
                    <StatusBadge variant="highlight">
                      {editingVariant.name}
                      {slot.variants.length > 1
                        ? ` · ${variantCopy.editingBadge}`
                        : ""}
                    </StatusBadge>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-muted">
                  {copy.socketLimitLabel}:
                </span>
                <SegmentedControl
                  ariaLabel={copy.socketLimitLabel}
                  size="sm"
                  value={String(socketLimit)}
                  onChange={(value) => handleChangeSocketLimit(Number(value))}
                  options={SOCKET_LIMIT_OPTIONS.map((limit) => ({
                    value: String(limit),
                    label: String(limit),
                  }))}
                />
              </div>
            </div>

            {totalOccupiedSockets > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onUpdateSlotSupports(slot.id, editingVariant?.id, []);
                  onUpdateSlotSocketedSkills?.(
                    slot.id,
                    editingVariant?.id,
                    [],
                  );
                }}
                className="hover:!text-accent-crimson"
              >
                {copy.clearAllSocketsButton}
              </Button>
            )}
          </div>

          {isOverSocketLimit && (
            <Callout tone="crimson" role="alert" className="mt-3">
              {copy.overSocketLimitWarning}
            </Callout>
          )}

          <div className="mt-3">
            <SkillSocketBar
              skill={skill}
              skillDisplayName={resolvedSkillName}
              supportIds={socketedSupportIds}
              supportsById={supportsById}
              socketedSkillIds={socketedSkillIds}
              skillsById={skillsById}
              socketCount={socketLimit}
              density="workbench"
              layout="inline"
              locale={locale}
              messages={messages}
              onSelectSupport={(supportId) =>
                handleSelectSocketedSupport(supportId)
              }
              onRemoveSupport={handleUnsocketSupport}
              onRemoveSocketedSkill={
                onUpdateSlotSocketedSkills
                  ? handleUnsocketActiveSkill
                  : undefined
              }
              emptyHint={copy.emptySocketSlotLabel}
              secondaryContent={
                <SocketMechanicsSummaryBar
                  summary={editingVariantMechanicsSummary}
                  skill={skill}
                  supportsById={supportsById}
                  density="workbench"
                  rowLabel={messages.socketBar.effectsRowLabel}
                  locale={locale}
                  messages={messages}
                />
              }
            />
          </div>
        </SurfaceCard>
      </SectionPanel>

      {/* Side-by-Side Variant Comparison seamlessly connected to Support Explorer */}
      <SupportVariantComparisonPanel
        build={build}
        plannedPassives={plannedPassives}
        slot={slot}
        skill={skill}
        supports={supports}
        skillsById={skillsById}
        supportsById={supportsById}
        editingVariantId={editingVariant?.id}
        socketLimit={socketLimit}
        missingMechanics={missingMechanics}
        chargeGains={chargeGains}
        locale={locale}
        messages={messages}
        onSelectEditingVariant={setEditingVariantId}
        onCreateVariant={handleCreateVariant}
        onDuplicateVariant={handleDuplicateVariant}
        onRenameVariant={handleRenameVariant}
        onDeleteVariant={handleDeleteVariant}
        onActivateVariant={handleActivateVariant}
        onSelectSupportFromVariant={(variantId, supportId) =>
          handleSelectSocketedSupport(supportId, variantId)
        }
        onRemoveSupportFromVariant={handleUnsocketSupportFromVariant}
        onRemoveSocketedSkillFromVariant={
          onUpdateSlotSocketedSkills
            ? handleUnsocketActiveSkillFromVariant
            : undefined
        }
        connectedExplorer={explorerContent}
      />
    </div>
  );
}
