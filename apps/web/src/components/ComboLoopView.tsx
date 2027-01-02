import {
  resolveLocalizedText,
  type ComboDependencySeverity,
  type ComboConsumerReference,
  type ComboLink,
  type ComboPassiveLink,
  type LocalizedText,
  type MacroComboAnalysis,
  type MechanicTag,
  type ResolvedBuildSlotMechanics,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { ChargeNotes } from "./ChargeNotes";
import {
  FOCUS_ACCENT_DOT,
  FlowPassiveNode,
  FlowSkillNode,
  getSupportSourceNames,
  resolveSlotDisplay,
  type FlowParticipant,
} from "./ComboFlowNode";
import { ComboGapSuggestionsGrid } from "./ComboGapSuggestionsGrid";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import {
  Button,
  SectionPanel,
  StatusBadge,
  SurfaceCard,
} from "./ui";

export interface ComboLoopViewProps {
  readonly analysis: MacroComboAnalysis;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onQuickAddSetupSkill: (skillId: string, skillName: string) => void;
  readonly onOpenSupportLabForSlot: (slotId: string) => void;
  readonly onGoToMacroBoard: () => void;
  /** Optional initial expanded state for optional synergy cards (useful for tests). */
  readonly initialExpandOptionalSynergies?: boolean;
  /** Optional initial toggle state for weapon-swap skills (useful for tests/deep links). */
  readonly initialShowWeaponSwap?: boolean;
  /** Optional initial expanded state for "+ N more skills" slot collapsibles. */
  readonly initialExpandOtherSlots?: boolean;
}

interface ComboFlowGroup {
  readonly mechanic: MechanicTag;
  readonly producers: readonly FlowParticipant[];
  /** Set instead of `producers` if only an allocated passive supplies the mechanic. */
  readonly passiveLink?: ComboPassiveLink;
  readonly consumers: readonly FlowParticipant[];
  readonly isPureSelfLoop: boolean;
}

/** One consumer per slot, even if its skill and a support need the mechanic for different reasons. */
function mergeConsumersBySlot(
  links: readonly ComboPassiveLink[],
): readonly ComboConsumerReference[] {
  const bySlot = new Map<string, ComboConsumerReference>();
  for (const consumer of links.flatMap(({ consumers }) => consumers)) {
    const known = bySlot.get(consumer.slotId);
    bySlot.set(
      consumer.slotId,
      known
        ? {
            ...(known.severity === "core" ? known : consumer),
            sources: [...known.sources, ...consumer.sources],
          }
        : consumer,
    );
  }
  return [...bySlot.values()];
}

function buildComboFlowGroups(
  links: readonly ComboLink[],
  passiveLinks: readonly ComboPassiveLink[],
  resolvedSlotsById: ReadonlyMap<string, ResolvedBuildSlotMechanics>,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  supportsById: ReadonlyMap<string, SupportDefinition>,
  locale: SupportedLocale,
): readonly ComboFlowGroup[] {
  const byMechanic = new Map<MechanicTag, ComboLink[]>();
  for (const link of links) {
    const existing = byMechanic.get(link.mechanic);
    if (existing) {
      existing.push(link);
    } else {
      byMechanic.set(link.mechanic, [link]);
    }
  }

  const groups: ComboFlowGroup[] = [];
  for (const [mechanic, mechanicLinks] of byMechanic) {
    const producerMap = new Map<
      string,
      {
        readonly slotId: string;
        readonly supportNames: Set<string>;
        isSelfLoop: boolean;
      }
    >();
    const consumerMap = new Map<
      string,
      {
        readonly slotId: string;
        readonly supportNames: Set<string>;
        isSelfLoop: boolean;
        usageSummary: LocalizedText;
        severity: ComboDependencySeverity;
      }
    >();

    for (const link of mechanicLinks) {
      const producerEntry = producerMap.get(link.producerSlotId) ?? {
        slotId: link.producerSlotId,
        supportNames: new Set<string>(),
        isSelfLoop: false,
      };
      for (const name of getSupportSourceNames(
        link.producerSources,
        supportsById,
        skillsById,
        locale,
      )) {
        producerEntry.supportNames.add(name);
      }
      if (link.isSelfLink) {
        producerEntry.isSelfLoop = true;
      }
      producerMap.set(link.producerSlotId, producerEntry);

      const consumerEntry = consumerMap.get(link.consumerSlotId) ?? {
        slotId: link.consumerSlotId,
        supportNames: new Set<string>(),
        isSelfLoop: false,
        usageSummary: link.consumerUsageSummary,
        severity: link.consumerSeverity,
      };
      for (const name of getSupportSourceNames(
        link.consumerSources,
        supportsById,
        skillsById,
        locale,
      )) {
        consumerEntry.supportNames.add(name);
      }
      if (link.isSelfLink) {
        consumerEntry.isSelfLoop = true;
      }
      consumerMap.set(link.consumerSlotId, consumerEntry);
    }

    const producers: FlowParticipant[] = [...producerMap.values()].map(
      (entry) => {
        const display = resolveSlotDisplay(
          entry.slotId,
          resolvedSlotsById,
          skillsById,
          locale,
        );
        return {
          slotId: entry.slotId,
          skill: display.skill,
          skillName: display.skillName,
          focus: display.focus,
          focusLabel: display.focusLabel,
          supportNames: [...entry.supportNames],
          isSelfLoop: entry.isSelfLoop,
        };
      },
    );

    const consumers: FlowParticipant[] = [...consumerMap.values()].map(
      (entry) => {
        const display = resolveSlotDisplay(
          entry.slotId,
          resolvedSlotsById,
          skillsById,
          locale,
        );
        return {
          slotId: entry.slotId,
          skill: display.skill,
          skillName: display.skillName,
          focus: display.focus,
          focusLabel: display.focusLabel,
          supportNames: [...entry.supportNames],
          isSelfLoop: entry.isSelfLoop,
          usageSummary: entry.usageSummary,
          severity: entry.severity,
        };
      },
    );

    groups.push({
      mechanic,
      producers,
      consumers,
      isPureSelfLoop: mechanicLinks.every((link) => link.isSelfLink),
    });
  }

  for (const passiveLink of passiveLinks) {
    const { mechanic } = passiveLink;
    if (groups.some((group) => group.mechanic === mechanic)) continue;
    groups.push({
      mechanic,
      producers: [],
      passiveLink,
      consumers: mergeConsumersBySlot(
        passiveLinks.filter((link) => link.mechanic === mechanic),
      ).map(({ slotId, sources, usageSummary, severity }) => {
        const { skill, skillName, focus, focusLabel } = resolveSlotDisplay(
          slotId,
          resolvedSlotsById,
          skillsById,
          locale,
        );
        return {
          slotId,
          skill,
          skillName,
          focus,
          focusLabel,
          supportNames: getSupportSourceNames(sources, supportsById, skillsById, locale),
          isSelfLoop: false,
          usageSummary,
          severity,
        };
      }),
      isPureSelfLoop: false,
    });
  }

  return groups.sort((a, b) => a.mechanic.localeCompare(b.mechanic, "en"));
}

/** All effects that close a gap, e.g. "Freeze, Ignite, or Shock" with a badge for each. */
function GapMechanics({
  mechanics,
  tone,
  className,
  locale,
  messages,
}: {
  readonly mechanics: readonly MechanicTag[];
  readonly tone: "brass" | "neutral";
  readonly className: string;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}) {
  return new Intl.ListFormat(locale, { type: "disjunction" })
    .formatToParts(mechanics)
    .map(({ type, value }, index) => {
      if (type === "literal") return value;
      const mechanic = value as MechanicTag;
      return (
        <IngameKeywordBadge
          key={index}
          mechanic={mechanic}
          tone={tone}
          locale={locale}
          messages={messages}
          className={className}
        >
          {getMechanicLabel(mechanic, locale)}
        </IngameKeywordBadge>
      );
    });
}

function getFlowAnchorY(index: number, count: number): number {
  if (count <= 1) return 50;
  return Number((((index + 0.5) / count) * 100).toFixed(2));
}

export function ComboLoopView({
  analysis,
  skillsById,
  supportsById,
  locale,
  messages,
  onQuickAddSetupSkill,
  onOpenSupportLabForSlot,
  onGoToMacroBoard,
  initialExpandOptionalSynergies = false,
  initialShowWeaponSwap = false,
  initialExpandOtherSlots = false,
}: ComboLoopViewProps) {
  const copy = messages.comboOverview;
  const [expandedOptionalSynergies, setExpandedOptionalSynergies] = useState<
    Readonly<Record<string, boolean>>
  >({});
  const [weaponSwapToggles, setWeaponSwapToggles] = useState<
    Readonly<Record<string, boolean>>
  >({});
  const [expandedSlotFamilies, setExpandedSlotFamilies] = useState<
    Readonly<Record<string, boolean>>
  >({});

  const isOptionalSynergyExpanded = (gapId: string): boolean =>
    expandedOptionalSynergies[gapId] ?? initialExpandOptionalSynergies;

  const toggleOptionalSynergy = (gapId: string) => {
    setExpandedOptionalSynergies((prev) => ({
      ...prev,
      [gapId]: !(prev[gapId] ?? initialExpandOptionalSynergies),
    }));
  };

  const isWeaponSwapVisible = (gapId: string): boolean =>
    weaponSwapToggles[gapId] ?? initialShowWeaponSwap;

  const toggleWeaponSwapForGap = (gapId: string) => {
    setWeaponSwapToggles((prev) => ({
      ...prev,
      [gapId]: !(prev[gapId] ?? initialShowWeaponSwap),
    }));
  };

  const isOtherSlotsExpanded = (key: string): boolean =>
    expandedSlotFamilies[key] ?? initialExpandOtherSlots;

  const toggleOtherSlotsForFamily = (key: string) => {
    setExpandedSlotFamilies((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? initialExpandOtherSlots),
    }));
  };

  const resolvedSlotsById = useMemo(
    () => new Map(analysis.slots.map((slot) => [slot.slotId, slot])),
    [analysis.slots],
  );

  const flowGroups = useMemo(
    () =>
      buildComboFlowGroups(
        analysis.links,
        analysis.passiveLinks,
        resolvedSlotsById,
        skillsById,
        supportsById,
        locale,
      ),
    [
      analysis.links,
      analysis.passiveLinks,
      resolvedSlotsById,
      skillsById,
      supportsById,
      locale,
    ],
  );

  if (analysis.slots.length === 0) {
    return (
      <SectionPanel
        aria-labelledby="combo-loop-empty-heading"
        data-testid="combo-loop-empty"
        title={
          <span id="combo-loop-empty-heading">
            {messages.navigation.tabCombos}
          </span>
        }
        padding="md"
      >
        <div className="max-w-xl space-y-4">
          <h3 className="text-lg font-semibold text-ink-primary">
            {copy.emptyTitle}
          </h3>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {copy.emptyDescription}
          </p>
          <div>
            <Button variant="primary" onClick={onGoToMacroBoard}>
              {messages.navigation.supportLabEmptyCta}
            </Button>
          </div>
        </div>
      </SectionPanel>
    );
  }

  const activeSynergyCount = analysis.activeSynergyCount;
  const coreGapsCount = analysis.coreGaps.length;
  const optionalCount = analysis.optionalSynergies.length;
  const activeEffectsCount = analysis.activeEffects.length;
  const unusedResourcesCount = analysis.unusedResources.length;
  const hasAnySignals =
    activeSynergyCount > 0 ||
    coreGapsCount > 0 ||
    optionalCount > 0 ||
    activeEffectsCount > 0 ||
    unusedResourcesCount > 0;

  return (
    <div
      data-testid="combo-loop-view"
      aria-labelledby="combo-loop-heading"
      className="space-y-7"
    >
      {/* Flat Level-0 Header directly on Canvas with honest metrics */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-hairline pb-4">
        <div className="min-w-0 space-y-1">
          <h2
            id="combo-loop-heading"
            className="font-display text-sm font-semibold tracking-[0.08em] text-accent-brass-bright uppercase sm:text-base"
          >
            {copy.sectionTitle}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-ink-muted sm:text-sm">
            {copy.sectionSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {activeSynergyCount > 0 && (
            <StatusBadge variant="saved" dataTestId="combo-summary-active">
              {activeSynergyCount}{" "}
              {activeSynergyCount === 1
                ? copy.activeCombosBadgeSingular
                : copy.activeCombosBadgePlural}
            </StatusBadge>
          )}
          {coreGapsCount > 0 && (
            <StatusBadge variant="highlight" dataTestId="combo-summary-gaps">
              {coreGapsCount}{" "}
              {coreGapsCount === 1
                ? copy.missingSetupsBadgeSingular
                : copy.missingSetupsBadgePlural}
            </StatusBadge>
          )}
          {activeSynergyCount > 0 && coreGapsCount === 0 && (
            <StatusBadge variant="saved" dataTestId="combo-summary-covered">
              {copy.allSetupsCoveredBadge}
            </StatusBadge>
          )}
          {optionalCount > 0 && (
            <StatusBadge
              variant="meta"
              dataTestId="combo-summary-optional"
              items={[
                `${optionalCount} ${
                  optionalCount === 1
                    ? copy.optionalSynergiesBadgeSingular
                    : copy.optionalSynergiesBadgePlural
                }`,
              ]}
            />
          )}
          {activeEffectsCount > 0 && (
            <StatusBadge
              variant="meta"
              dataTestId="combo-summary-effects"
              items={[
                `${activeEffectsCount} ${
                  activeEffectsCount === 1
                    ? copy.activeEffectsBadgeSingular
                    : copy.activeEffectsBadgePlural
                }`,
              ]}
            />
          )}
          {unusedResourcesCount > 0 && (
            <StatusBadge
              variant="meta"
              dataTestId="combo-summary-unused"
              items={[
                `${unusedResourcesCount} ${
                  unusedResourcesCount === 1
                    ? copy.unusedResourcesBadgeSingular
                    : copy.unusedResourcesBadgePlural
                }`,
              ]}
            />
          )}
        </div>
      </header>

      {/* Quiet State: skills exist, but no active synergies, gaps, or automatic effects yet */}
      {!hasAnySignals && (
        <SurfaceCard
          padding="md"
          data-testid="combo-loop-quiet"
          className="flex flex-wrap items-center justify-between gap-4"
        >
          <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
            {copy.quietStateHint}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={onGoToMacroBoard}
            className="shrink-0"
          >
            {messages.navigation.supportLabEmptyCta}
          </Button>
        </SurfaceCard>
      )}

      {/* 1. Your Active Combo Loop (Top of screen — positive first, graphic SVG flow cards) */}
      {flowGroups.length > 0 && (
        <section
          aria-labelledby="combo-flow-heading"
          data-testid="combo-flow-section"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3
                id="combo-flow-heading"
                className="font-display text-xs font-semibold tracking-[0.07em] text-accent-jade uppercase"
              >
                {copy.activeLinksHeading}
              </h3>
              <StatusBadge
                variant="meta"
                items={[
                  `${activeSynergyCount} ${
                    activeSynergyCount === 1
                      ? copy.activeCombosBadgeSingular
                      : copy.activeCombosBadgePlural
                  }`,
                ]}
              />
            </div>
            <p className="text-xs text-ink-muted">{copy.activeLinksSubtitle}</p>
          </div>

          <div className="space-y-4">
            {flowGroups.map((group) => {
              const mechanicLabel = getMechanicLabel(group.mechanic, locale);
              const gradientId = `combo-flow-grad-${group.mechanic}`;
              const sourceIds = group.passiveLink
                ? [`passive-${group.passiveLink.passive.id}`]
                : group.producers.map(({ slotId }) => slotId);

              return (
                <SurfaceCard
                  key={group.mechanic}
                  as="article"
                  padding="none"
                  data-testid={`combo-flow-group-${group.mechanic}`}
                  className="overflow-hidden border-l-2 border-l-accent-jade/75"
                >
                  {/* Desktop column headers */}
                  <div className="hidden border-b border-border-hairline bg-surface-card-header/45 px-4 py-2 font-display text-[11px] font-semibold tracking-[0.07em] text-ink-muted uppercase md:grid md:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)] md:items-center lg:grid-cols-[minmax(0,1fr)_260px_minmax(0,1fr)]">
                    <span>{copy.flowProducerColumn}</span>
                    <span className="text-center">
                      {copy.flowMechanicColumn}
                    </span>
                    <span>{copy.flowConsumerColumn}</span>
                  </div>

                  <div className="p-4 md:grid md:grid-cols-[minmax(0,1fr)_220px_minmax(0,1fr)] md:items-stretch md:gap-0 lg:grid-cols-[minmax(0,1fr)_260px_minmax(0,1fr)]">
                    {/* Left: Producers / Triggers */}
                    <div className="flex flex-col justify-around gap-2.5">
                      <span className="font-display text-[10px] font-semibold tracking-[0.07em] text-ink-muted uppercase md:hidden">
                        {copy.flowProducerColumn}
                      </span>
                      {group.passiveLink && (
                        <FlowPassiveNode
                          link={group.passiveLink}
                          locale={locale}
                          messages={messages}
                        />
                      )}
                      {group.producers.map((producer) => (
                        <FlowSkillNode
                          key={`producer-${group.mechanic}-${producer.slotId}`}
                          role="producer"
                          mechanic={group.mechanic}
                          participant={producer}
                          isPureSelfLoop={group.isPureSelfLoop}
                          locale={locale}
                          messages={messages}
                          onOpenSupportLabForSlot={onOpenSupportLabForSlot}
                        />
                      ))}
                    </div>

                    {/* Center: Desktop curved SVG Flow Bridge + Mechanic Hub */}
                    <div className="relative hidden md:flex md:items-center md:justify-center md:self-stretch">
                      <svg
                        viewBox="0 0 240 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        data-testid={`combo-flow-svg-${group.mechanic}`}
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        <defs>
                          <linearGradient
                            id={gradientId}
                            x1="0%"
                            y1="0%"
                            x2="100%"
                            y2="0%"
                          >
                            <stop offset="0%" stopColor="#9c814b" />
                            <stop offset="50%" stopColor="#7bb882" />
                            <stop offset="100%" stopColor="#5ec285" />
                          </linearGradient>
                        </defs>

                        {/* Source curves converging into the central mechanic hub */}
                        {sourceIds.map((sourceId, index) => {
                          const py = getFlowAnchorY(index, sourceIds.length);
                          const pathD = `M 0 ${py} C 58 ${py}, 66 50, 118 50`;
                          return (
                            <g key={`in-${group.mechanic}-${sourceId}`}>
                              <path
                                d={pathD}
                                fill="none"
                                stroke="rgba(197, 166, 100, 0.16)"
                                strokeWidth="5"
                                vectorEffect="non-scaling-stroke"
                              />
                              <path
                                d={pathD}
                                fill="none"
                                stroke={`url(#${gradientId})`}
                                strokeWidth="1.75"
                                vectorEffect="non-scaling-stroke"
                              />
                            </g>
                          );
                        })}

                        {/* Consumer curves fanning out from the central mechanic hub */}
                        {group.consumers.map((consumer, index) => {
                          const cy = getFlowAnchorY(
                            index,
                            group.consumers.length,
                          );
                          const pathD = `M 122 50 C 174 50, 182 ${cy}, 240 ${cy}`;
                          return (
                            <g key={`out-${group.mechanic}-${consumer.slotId}`}>
                              <path
                                d={pathD}
                                fill="none"
                                stroke="rgba(94, 194, 133, 0.16)"
                                strokeWidth="5"
                                vectorEffect="non-scaling-stroke"
                              />
                              <path
                                d={pathD}
                                fill="none"
                                stroke={`url(#${gradientId})`}
                                strokeWidth="1.75"
                                vectorEffect="non-scaling-stroke"
                              />
                            </g>
                          );
                        })}

                        {/* Subtle dashed return arc for pure self-loops */}
                        {group.isPureSelfLoop && (
                          <path
                            d="M 190 26 C 160 8, 80 8, 50 26"
                            fill="none"
                            stroke="#5ec285"
                            strokeOpacity="0.45"
                            strokeWidth="1.5"
                            strokeDasharray="4 4"
                            vectorEffect="non-scaling-stroke"
                          />
                        )}
                      </svg>

                      <div className="relative z-10 flex flex-col items-center gap-0.5 rounded-[var(--radius-control)] border border-accent-jade/45 bg-surface-elevated px-3 py-1.5 shadow-[inset_0_0_0_1px_#0c0a07,0_4px_14px_rgba(0,0,0,0.6)]">
                        <div className="flex items-center gap-1.5">
                          {group.isPureSelfLoop && (
                            <span
                              aria-hidden="true"
                              className="text-xs font-semibold text-accent-jade"
                            >
                              ↻
                            </span>
                          )}
                          <IngameKeywordBadge
                            mechanic={group.mechanic}
                            tone="jade"
                            locale={locale}
                            messages={messages}
                            className="font-mono font-semibold"
                          >
                            {mechanicLabel}
                          </IngameKeywordBadge>
                          {!group.isPureSelfLoop && (
                            <span
                              aria-hidden="true"
                              className="text-xs font-semibold text-accent-jade"
                            >
                              →
                            </span>
                          )}
                        </div>
                        {group.isPureSelfLoop && (
                          <span className="font-mono text-[10px] tracking-[0.04em] text-accent-jade uppercase">
                            {copy.selfComboBadge}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Center: Compact Mobile Vertical Connector */}
                    <div className="flex flex-col items-center py-2.5 md:hidden">
                      <span
                        aria-hidden="true"
                        className="h-3 w-px bg-gradient-to-b from-border-brass to-accent-jade/70"
                      />
                      <div className="flex items-center gap-1.5 rounded-[var(--radius-control)] border border-accent-jade/45 bg-surface-elevated px-3 py-1 shadow-[inset_0_0_0_1px_#0c0a07]">
                        {group.isPureSelfLoop && (
                          <span
                            aria-hidden="true"
                            className="text-xs font-semibold text-accent-jade"
                          >
                            ↻
                          </span>
                        )}
                        <IngameKeywordBadge
                          mechanic={group.mechanic}
                          tone="jade"
                          locale={locale}
                          messages={messages}
                          className="font-mono font-semibold"
                        >
                          {mechanicLabel}
                        </IngameKeywordBadge>
                        {group.isPureSelfLoop && (
                          <span className="text-[11px] font-medium text-accent-jade">
                            ({copy.selfComboBadge})
                          </span>
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-px bg-accent-jade/70"
                      />
                      <span
                        aria-hidden="true"
                        className="text-xs leading-none font-semibold text-accent-jade"
                      >
                        ↓
                      </span>
                    </div>

                    {/* Right: Consumers / Payoffs + 1-line Usage Explanation */}
                    <div className="flex flex-col justify-around gap-2.5">
                      <span className="font-display text-[10px] font-semibold tracking-[0.07em] text-ink-muted uppercase md:hidden">
                        {copy.flowConsumerColumn}
                      </span>
                      {group.consumers.map((consumer) => (
                        <FlowSkillNode
                          key={`consumer-${group.mechanic}-${consumer.slotId}`}
                          role="consumer"
                          mechanic={group.mechanic}
                          participant={consumer}
                          isPureSelfLoop={group.isPureSelfLoop}
                          locale={locale}
                          messages={messages}
                          onOpenSupportLabForSlot={onOpenSupportLabForSlot}
                        />
                      ))}
                    </div>
                  </div>
                  <ChargeNotes
                    mechanics={[group.mechanic]}
                    chargeGains={analysis.chargeGains}
                    role="gained"
                    locale={locale}
                    messages={messages}
                    className="border-t border-border-hairline px-4 py-2.5"
                  />
                </SurfaceCard>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Open Setup Gaps (strictly coreGaps — real required setups only) */}
      {coreGapsCount > 0 && (
        <section
          aria-labelledby="combo-gaps-heading"
          data-testid="combo-gaps-section"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3
                id="combo-gaps-heading"
                className="font-display text-xs font-semibold tracking-[0.07em] text-accent-brass-bright uppercase"
              >
                {copy.missingSetupsHeading}
              </h3>
              <StatusBadge
                variant="meta"
                items={[
                  `${coreGapsCount} ${
                    coreGapsCount === 1
                      ? copy.missingSetupsBadgeSingular
                      : copy.missingSetupsBadgePlural
                  }`,
                ]}
              />
            </div>
            <p className="text-xs text-ink-muted">
              {copy.missingSetupsSubtitle}
            </p>
          </div>

          <div className="space-y-3">
            {analysis.coreGaps.map((gap) => {

              return (
                <SurfaceCard
                  key={gap.id}
                  as="article"
                  padding="md"
                  data-testid={`combo-gap-card-${gap.id}`}
                  className="border-l-2 border-l-accent-brass"
                >
                  {/* Gap header: missing mechanic + consumer "Why?" rows */}
                  <div className="space-y-2.5 border-b border-border-hairline pb-3">
                    <div className="flex items-baseline gap-2">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 -translate-y-0.5 rounded-full bg-accent-brass-bright shadow-[0_0_6px_rgba(227,200,136,0.75)]"
                      />
                      <span className="text-sm font-semibold text-ink-primary">
                        {copy.missingSetupPrefix}{" "}
                        <GapMechanics
                          mechanics={gap.mechanics}
                          tone="brass"
                          className="font-mono"
                          locale={locale}
                          messages={messages}
                        />
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <span className="font-medium text-ink-muted">
                        {copy.neededByLabel}
                      </span>
                      <ul className="space-y-1.5">
                        {gap.consumers.map((consumer) => {
                          const slotDisplay = resolveSlotDisplay(
                            consumer.slotId,
                            resolvedSlotsById,
                            skillsById,
                            locale,
                          );
                          const supportNames = getSupportSourceNames(
                            consumer.sources,
                            supportsById,
                            skillsById,
                            locale,
                          );
                          const usageText =
                            resolveLocalizedText(
                              consumer.usageSummary,
                              locale,
                            ) ?? consumer.usageSummary.en;

                          return (
                            <li
                              key={`${gap.id}-${consumer.slotId}`}
                              className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1"
                            >
                              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.06] px-2 py-0.5 text-xs font-medium text-ink-primary">
                                <span
                                  aria-hidden="true"
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                                />
                                <span>{slotDisplay.fullLabel}</span>
                                {supportNames.length > 0 && (
                                  <span className="text-accent-brass-bright">
                                    ({copy.viaSupportPrefix}{" "}
                                    {supportNames.join(", ")})
                                  </span>
                                )}
                              </span>
                              <span
                                data-testid={`combo-gap-consumer-reason-${gap.id}-${consumer.slotId}`}
                                className="text-xs leading-snug text-ink-secondary"
                              >
                                {usageText}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                    <ChargeNotes
                      mechanics={gap.mechanics}
                      chargeGains={analysis.chargeGains}
                      role="missing"
                      locale={locale}
                      messages={messages}
                    />
                  </div>

                  {/* #72 Weapon-aware skills + grouped support families + best-fit slots */}
                  <ComboGapSuggestionsGrid
                    gap={gap}
                    chargeGains={analysis.chargeGains}
                    resolvedSlotsById={resolvedSlotsById}
                    skillsById={skillsById}
                    locale={locale}
                    messages={messages}
                    isWeaponSwapVisible={isWeaponSwapVisible(gap.id)}
                    onToggleWeaponSwap={() =>
                      toggleWeaponSwapForGap(gap.id)
                    }
                    isOtherSlotsExpanded={isOtherSlotsExpanded}
                    onToggleOtherSlots={toggleOtherSlotsForFamily}
                    onQuickAddSetupSkill={onQuickAddSetupSkill}
                    onOpenSupportLabForSlot={onOpenSupportLabForSlot}
                  />
                </SurfaceCard>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Optional Synergies & Optimizations (calm, compact & collapsible) */}
      {optionalCount > 0 && (
        <section
          aria-labelledby="combo-optional-heading"
          data-testid="combo-optional-section"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3
                id="combo-optional-heading"
                className="font-display text-xs font-semibold tracking-[0.07em] text-ink-secondary uppercase"
              >
                {copy.optionalSynergiesHeading}
              </h3>
              <StatusBadge
                variant="meta"
                items={[
                  `${optionalCount} ${
                    optionalCount === 1
                      ? copy.optionalSynergiesBadgeSingular
                      : copy.optionalSynergiesBadgePlural
                  }`,
                ]}
              />
            </div>
            <p className="text-xs text-ink-muted">
              {copy.optionalSynergiesSubtitle}
            </p>
          </div>

          <div className="space-y-2.5">
            {analysis.optionalSynergies.map((gap) => {
              const isExpanded = isOptionalSynergyExpanded(gap.id);

              return (
                <SurfaceCard
                  key={gap.id}
                  as="article"
                  padding="md"
                  data-testid={`combo-optional-card-${gap.id}`}
                  className="border-l-2 border-l-border-brass-dim/85 bg-surface-panel/90"
                >
                  {/* Calm compact summary row — always visible */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span>
                          <GapMechanics
                            mechanics={gap.mechanics}
                            tone="neutral"
                            className="font-mono font-medium"
                            locale={locale}
                            messages={messages}
                          />
                        </span>
                        <StatusBadge
                          variant="meta"
                          items={[
                            copy.optionalBadge,
                            copy.optionalWorksWithoutHint,
                          ]}
                        />
                      </div>

                      <ul className="space-y-1 text-xs">
                        {gap.consumers.map((consumer) => {
                          const slotDisplay = resolveSlotDisplay(
                            consumer.slotId,
                            resolvedSlotsById,
                            skillsById,
                            locale,
                          );
                          const supportNames = getSupportSourceNames(
                            consumer.sources,
                            supportsById,
                            skillsById,
                            locale,
                          );
                          const usageText =
                            resolveLocalizedText(
                              consumer.usageSummary,
                              locale,
                            ) ?? consumer.usageSummary.en;

                          return (
                            <li
                              key={`opt-${gap.id}-${consumer.slotId}`}
                              className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
                            >
                              <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.05] px-2 py-0.5 text-xs font-medium text-ink-primary">
                                <span
                                  aria-hidden="true"
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                                />
                                <span>{slotDisplay.skillName}</span>
                                {supportNames.length > 0 && (
                                  <span className="text-ink-secondary">
                                    ({copy.viaSupportPrefix}{" "}
                                    {supportNames.join(", ")})
                                  </span>
                                )}
                              </span>
                              <span
                                data-testid={`combo-optional-consumer-reason-${gap.id}-${consumer.slotId}`}
                                className="text-xs leading-snug text-ink-secondary"
                              >
                                {usageText}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      <ChargeNotes
                        mechanics={gap.mechanics}
                        chargeGains={analysis.chargeGains}
                        role="missing"
                        locale={locale}
                        messages={messages}
                      />
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      aria-expanded={isExpanded}
                      data-testid={`combo-optional-toggle-${gap.id}`}
                      onClick={() => toggleOptionalSynergy(gap.id)}
                      className="shrink-0 text-xs text-ink-secondary hover:text-ink-primary"
                    >
                      {isExpanded
                        ? `${copy.optionalCollapseAction} ▴`
                        : `${copy.optionalExpandAction} ▾`}
                    </Button>
                  </div>

                  {/* Expanded #72 suggestions */}
                  {isExpanded && (
                    <div
                      data-testid={`combo-optional-details-${gap.id}`}
                      className="mt-3.5 border-t border-border-hairline"
                    >
                      <ComboGapSuggestionsGrid
                        gap={gap}
                        chargeGains={analysis.chargeGains}
                        resolvedSlotsById={resolvedSlotsById}
                        skillsById={skillsById}
                        locale={locale}
                        messages={messages}
                        isWeaponSwapVisible={isWeaponSwapVisible(gap.id)}
                        onToggleWeaponSwap={() =>
                          toggleWeaponSwapForGap(gap.id)
                        }
                        isOtherSlotsExpanded={isOtherSlotsExpanded}
                        onToggleOtherSlots={toggleOtherSlotsForFamily}
                        onQuickAddSetupSkill={onQuickAddSetupSkill}
                        onOpenSupportLabForSlot={onOpenSupportLabForSlot}
                      />
                    </div>
                  )}
                </SurfaceCard>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Active Buffs, Debuffs & Control (positively framed automatic effects) */}
      {activeEffectsCount > 0 && (
        <section
          aria-labelledby="combo-effects-heading"
          data-testid="combo-effects-section"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3
                id="combo-effects-heading"
                className="font-display text-xs font-semibold tracking-[0.07em] text-accent-frost uppercase"
              >
                {copy.activeEffectsHeading}
              </h3>
              <StatusBadge
                variant="meta"
                items={[
                  `${activeEffectsCount} ${
                    activeEffectsCount === 1
                      ? copy.activeEffectsBadgeSingular
                      : copy.activeEffectsBadgePlural
                  }`,
                ]}
              />
            </div>
            <p className="text-xs text-ink-muted">
              {copy.activeEffectsSubtitle}
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {analysis.activeEffects.map((item) => {
              const mechanicLabel = getMechanicLabel(item.mechanic, locale);
              const summaryText =
                resolveLocalizedText(item.summary, locale) ?? item.summary.en;

              return (
                <SurfaceCard
                  key={item.mechanic}
                  as="article"
                  padding="sm"
                  data-testid={`combo-active-effect-${item.mechanic}`}
                  className="flex flex-col justify-between gap-2.5 border-l-2 border-l-accent-frost/60"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <IngameKeywordBadge
                        mechanic={item.mechanic}
                        tone="frost"
                        locale={locale}
                        messages={messages}
                        className="font-mono font-medium"
                      >
                        {mechanicLabel}
                      </IngameKeywordBadge>

                      {item.role === "hybridResource" && (
                        <StatusBadge
                          variant="meta"
                          dataTestId={`combo-hybrid-note-${item.mechanic}`}
                          items={[copy.hybridResourceNote]}
                        />
                      )}
                    </div>

                    <p
                      data-testid={`combo-active-effect-summary-${item.mechanic}`}
                      className="text-xs leading-relaxed text-ink-secondary"
                    >
                      {summaryText}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border-hairline/70 pt-2 text-xs text-ink-secondary">
                    <span className="text-[11px] text-ink-muted">
                      {copy.appliedByLabel}
                    </span>
                    {item.producers.map((producer) => {
                      const slotDisplay = resolveSlotDisplay(
                        producer.slotId,
                        resolvedSlotsById,
                        skillsById,
                        locale,
                      );
                      const supportNames = getSupportSourceNames(
                        producer.sources,
                        supportsById,
                        skillsById,
                        locale,
                      );

                      return (
                        <span
                          key={`effect-${item.mechanic}-${producer.slotId}`}
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.05] px-2 py-0.5 text-xs font-medium text-ink-primary"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                          />
                          <span>{slotDisplay.skillName}</span>
                          {supportNames.length > 0 && (
                            <span className="text-[#9bd0f0]">
                              ({copy.viaSupportPrefix}{" "}
                              {supportNames.join(", ")})
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        </section>
      )}

      {/* 4B. Unused Combo Resources (strictly comboPayoff currencies without any consumer) */}
      {unusedResourcesCount > 0 && (
        <section
          aria-labelledby="combo-unused-resources-heading"
          data-testid="combo-unused-resources-section"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3
                id="combo-unused-resources-heading"
                className="font-display text-xs font-semibold tracking-[0.07em] text-ink-secondary uppercase"
              >
                {copy.unusedResourcesHeading}
              </h3>
              <StatusBadge
                variant="meta"
                items={[
                  `${unusedResourcesCount} ${
                    unusedResourcesCount === 1
                      ? copy.unusedResourcesBadgeSingular
                      : copy.unusedResourcesBadgePlural
                  }`,
                ]}
              />
            </div>
            <p className="text-xs text-ink-muted">
              {copy.unusedResourcesSubtitle}
            </p>
          </div>

          <SurfaceCard
            padding="none"
            className="divide-y divide-border-hairline border-l-2 border-l-border-brass-dim/75"
          >
            {analysis.unusedResources.map((item) => {
              const mechanicLabel = getMechanicLabel(item.mechanic, locale);
              const summaryText =
                resolveLocalizedText(item.summary, locale) ?? item.summary.en;

              return (
                <div
                  key={item.mechanic}
                  data-testid={`combo-unused-resource-${item.mechanic}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <IngameKeywordBadge
                      mechanic={item.mechanic}
                      tone="brass"
                      locale={locale}
                      messages={messages}
                      className="font-mono font-medium"
                    >
                      {mechanicLabel}
                    </IngameKeywordBadge>
                    <p className="text-xs leading-snug text-ink-secondary">
                      {summaryText}
                    </p>
                    <ChargeNotes
                      mechanics={[item.mechanic]}
                      chargeGains={analysis.chargeGains}
                      role="gained"
                      locale={locale}
                      messages={messages}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-ink-secondary">
                    <span className="text-[11px] text-ink-muted">
                      {copy.producedByLabel}
                    </span>
                    {item.producers.map((producer) => {
                      const slotDisplay = resolveSlotDisplay(
                        producer.slotId,
                        resolvedSlotsById,
                        skillsById,
                        locale,
                      );
                      const supportNames = getSupportSourceNames(
                        producer.sources,
                        supportsById,
                        skillsById,
                        locale,
                      );

                      return (
                        <span
                          key={`unused-${item.mechanic}-${producer.slotId}`}
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.05] px-2 py-0.5 text-xs font-medium text-ink-primary"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                          />
                          <span>{slotDisplay.skillName}</span>
                          {supportNames.length > 0 && (
                            <span className="text-accent-brass-bright">
                              ({copy.viaSupportPrefix}{" "}
                              {supportNames.join(", ")})
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </SurfaceCard>
        </section>
      )}
    </div>
  );
}
