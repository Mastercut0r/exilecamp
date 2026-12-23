import {
  getFocusTagLabel,
  getSkillFocusLabel,
  resolveLocalizedText,
  resolveSkillFocus,
  type ComboLink,
  type ComboMechanicSource,
  type MacroComboAnalysis,
  type MechanicTag,
  type ResolvedBuildSlotMechanics,
  type SkillDefinition,
  type SkillFocus,
  type SuggestedProducerSupportFamily,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import {
  Button,
  SectionPanel,
  StatusBadge,
  SurfaceCard,
  ToggleChip,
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
  /** Optional initial toggle state for weapon-swap skills (useful for tests/deep links). */
  readonly initialShowWeaponSwap?: boolean;
  /** Optional initial expanded state for "+ N more skills" slot collapsibles. */
  readonly initialExpandOtherSlots?: boolean;
}

function formatSupportFamilyMetaItems(
  family: SuggestedProducerSupportFamily,
  tierPrefix: string,
): readonly string[] {
  const items: string[] = [];

  if (family.variants.length > 1) {
    const stagesText = family.stageLabels.join(" / ");
    if (family.representativeBaseName) {
      items.push(`${family.representativeBaseName} ${stagesText}`);
    } else if (stagesText.length > 0) {
      items.push(stagesText);
    }
  }

  if (family.tiers.length === 1) {
    items.push(`${tierPrefix}${family.tiers[0]}`);
  } else if (family.tiers.length > 1) {
    const minTier = family.tiers[0];
    const maxTier = family.tiers[family.tiers.length - 1];
    items.push(`${tierPrefix}${minTier}–${tierPrefix}${maxTier}`);
  }

  return items;
}

const FOCUS_ACCENT_DOT: Record<SkillFocus, string> = {
  clear: "bg-accent-brass-bright",
  setup: "bg-accent-frost",
  payoff: "bg-accent-crimson",
  utility: "bg-accent-jade",
};

interface FlowParticipant {
  readonly slotId: string;
  readonly skillName: string;
  readonly focus: SkillFocus;
  readonly focusLabel: string;
  readonly supportNames: readonly string[];
  readonly isSelfLoop: boolean;
}

interface ComboFlowGroup {
  readonly mechanic: MechanicTag;
  readonly producers: readonly FlowParticipant[];
  readonly consumers: readonly FlowParticipant[];
  readonly isPureSelfLoop: boolean;
}

function resolveSkillName(
  skillId: string,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): string {
  const skill = skillsById.get(skillId);
  if (!skill) return skillId;
  return resolveLocalizedText(skill.localizedName, locale) ?? skill.name;
}

function resolveSupportName(
  supportId: string,
  supportsById: ReadonlyMap<string, SupportDefinition>,
  locale: SupportedLocale,
): string {
  const support = supportsById.get(supportId);
  if (!support) return supportId;
  return resolveLocalizedText(support.localizedName, locale) ?? support.name;
}

function getSupportSourceNames(
  sources: readonly ComboMechanicSource[],
  supportsById: ReadonlyMap<string, SupportDefinition>,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): readonly string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const source of sources) {
    let name: string | undefined;
    if (source.kind === "support") {
      name = resolveSupportName(source.supportId, supportsById, locale);
    } else if (source.kind === "socketedSkill") {
      name = resolveSkillName(source.skillId, skillsById, locale);
    }
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

function resolveSlotDisplay(
  slotId: string,
  resolvedSlotsById: ReadonlyMap<string, ResolvedBuildSlotMechanics>,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  locale: SupportedLocale,
): {
  readonly skillName: string;
  readonly focus: SkillFocus;
  readonly focusLabel: string;
  readonly fullLabel: string;
} {
  const slot = resolvedSlotsById.get(slotId);
  if (!slot) {
    return {
      skillName: slotId,
      focus: "clear",
      focusLabel: getSkillFocusLabel("clear", locale),
      fullLabel: slotId,
    };
  }
  const skill = skillsById.get(slot.skillId);
  const skillName = resolveSkillName(slot.skillId, skillsById, locale);
  const focus = resolveSkillFocus(slot.role, skill);
  const focusLabel = getSkillFocusLabel(focus, locale);
  return {
    skillName,
    focus,
    focusLabel,
    fullLabel: `${skillName} (${focusLabel})`,
  };
}

function buildComboFlowGroups(
  links: readonly ComboLink[],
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
          skillName: display.skillName,
          focus: display.focus,
          focusLabel: display.focusLabel,
          supportNames: [...entry.supportNames],
          isSelfLoop: entry.isSelfLoop,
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

  return groups;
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
  initialShowWeaponSwap = false,
  initialExpandOtherSlots = false,
}: ComboLoopViewProps) {
  const copy = messages.comboOverview;
  const [weaponSwapToggles, setWeaponSwapToggles] = useState<
    Readonly<Record<string, boolean>>
  >({});
  const [expandedSlotFamilies, setExpandedSlotFamilies] = useState<
    Readonly<Record<string, boolean>>
  >({});

  const isWeaponSwapVisible = (mechanic: MechanicTag): boolean =>
    weaponSwapToggles[mechanic] ?? initialShowWeaponSwap;

  const toggleWeaponSwapForMechanic = (mechanic: MechanicTag) => {
    setWeaponSwapToggles((prev) => ({
      ...prev,
      [mechanic]: !(prev[mechanic] ?? initialShowWeaponSwap),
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
        resolvedSlotsById,
        skillsById,
        supportsById,
        locale,
      ),
    [analysis.links, resolvedSlotsById, skillsById, supportsById, locale],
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

  const linkCount = analysis.links.length;
  const missingCount = analysis.missingMechanics.length;
  const unconsumedCount = analysis.unconsumedMechanics.length;
  const hasAnySignals = linkCount > 0 || missingCount > 0 || unconsumedCount > 0;

  return (
    <div
      data-testid="combo-loop-view"
      aria-labelledby="combo-loop-heading"
      className="space-y-6"
    >
      {/* Flat Level-0 Header directly on Canvas */}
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
          {linkCount > 0 && (
            <StatusBadge variant="saved" dataTestId="combo-summary-active">
              {linkCount}{" "}
              {linkCount === 1
                ? copy.activeCombosBadgeSingular
                : copy.activeCombosBadgePlural}
            </StatusBadge>
          )}
          {missingCount > 0 && (
            <StatusBadge variant="highlight" dataTestId="combo-summary-gaps">
              {missingCount}{" "}
              {missingCount === 1
                ? copy.missingSetupsBadgeSingular
                : copy.missingSetupsBadgePlural}
            </StatusBadge>
          )}
          {linkCount > 0 && missingCount === 0 && (
            <StatusBadge variant="saved" dataTestId="combo-summary-covered">
              {copy.allSetupsCoveredBadge}
            </StatusBadge>
          )}
          {unconsumedCount > 0 && (
            <StatusBadge
              variant="meta"
              dataTestId="combo-summary-unconsumed"
              items={[
                `${unconsumedCount} ${
                  unconsumedCount === 1
                    ? copy.unconsumedBadgeSingular
                    : copy.unconsumedBadgePlural
                }`,
              ]}
            />
          )}
        </div>
      </header>

      {/* Quiet State: skills exist, but no mechanic links, gaps, or unused outputs yet */}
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

      {/* 1. Open Setup Gaps (actionable cards directly on Canvas — 1 container level) */}
      {missingCount > 0 && (
        <section
          aria-labelledby="combo-gaps-heading"
          data-testid="combo-gaps-section"
          className="space-y-3"
        >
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
                `${missingCount} ${
                  missingCount === 1
                    ? copy.missingSetupsBadgeSingular
                    : copy.missingSetupsBadgePlural
                }`,
              ]}
            />
          </div>

          <div className="space-y-3">
            {analysis.missingMechanics.map((gap) => {
              const mechanicLabel = getMechanicLabel(gap.mechanic, locale);

              return (
                <SurfaceCard
                  key={gap.mechanic}
                  as="article"
                  padding="md"
                  data-testid={`combo-gap-card-${gap.mechanic}`}
                  className="border-l-2 border-l-accent-brass"
                >
                  {/* Gap header: missing mechanic + consumer slots */}
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 border-b border-border-hairline pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-block h-1.5 w-1.5 rounded-full bg-accent-brass-bright shadow-[0_0_6px_rgba(227,200,136,0.75)]"
                      />
                      <span className="text-sm font-semibold text-ink-primary">
                        {copy.missingSetupPrefix}{" "}
                        <IngameKeywordBadge
                          mechanic={gap.mechanic}
                          tone="brass"
                          locale={locale}
                          messages={messages}
                          className="font-mono"
                        >
                          {mechanicLabel}
                        </IngameKeywordBadge>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
                      <span className="text-ink-muted">
                        {copy.neededByLabel}
                      </span>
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

                        return (
                          <span
                            key={`${gap.mechanic}-${consumer.slotId}`}
                            className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.06] px-2 py-0.5 text-xs font-medium text-ink-primary"
                          >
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
                        );
                      })}
                    </div>
                  </div>

                  {/* 2-column flat solution grid separated by hairline (no nested boxes) */}
                  <div className="mt-3.5 grid gap-5 lg:grid-cols-2 lg:divide-x lg:divide-border-hairline">
                    {/* Column 1: Weapon-Compatible 1-Click Setup Skills + Optional Weapon-Swap Toggle */}
                    <div className="min-w-0 space-y-3">
                      <p className="text-xs font-medium text-ink-secondary">
                        {copy.suggestedSkillsHeading}
                      </p>

                      {gap.suggestions.compatibleSkills.length === 0 ? (
                        <p
                          data-testid={
                            gap.suggestions.weaponSwapSkills.length > 0
                              ? `combo-gap-no-weapon-skill-${gap.mechanic}`
                              : `combo-gap-no-skill-${gap.mechanic}`
                          }
                          className="text-xs italic text-ink-muted"
                        >
                          {gap.suggestions.weaponSwapSkills.length > 0
                            ? copy.noWeaponCompatibleSkills
                            : copy.noSkillSuggestions}
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {gap.suggestions.compatibleSkills.map((suggestion) => {
                            const skillName =
                              resolveLocalizedText(
                                suggestion.skill.localizedName,
                                locale,
                              ) ?? suggestion.skill.name;
                            const matchedLabels = suggestion.matchedFocusTags
                              .slice(0, 2)
                              .map((tag) => getFocusTagLabel(tag, locale));

                            return (
                              <Button
                                key={suggestion.skill.id}
                                variant="secondary"
                                size="sm"
                                onClick={() =>
                                  onQuickAddSetupSkill(
                                    suggestion.skill.id,
                                    skillName,
                                  )
                                }
                                title={`${copy.addSetupSkillTitlePrefix} ${skillName}`}
                                className={
                                  suggestion.matchesProfile
                                    ? ""
                                    : "opacity-85 hover:opacity-100"
                                }
                              >
                                <span
                                  aria-hidden="true"
                                  className="font-bold text-accent-brass-bright"
                                >
                                  +
                                </span>
                                <span>{skillName}</span>
                                {suggestion.matchesProfile && (
                                  <span className="text-[11px] font-medium text-accent-brass-bright">
                                    ·{" "}
                                    {matchedLabels.length > 0
                                      ? matchedLabels.join(" · ")
                                      : copy.matchesProfileShort}
                                  </span>
                                )}
                              </Button>
                            );
                          })}
                        </div>
                      )}

                      {gap.suggestions.weaponSwapSkills.length > 0 && (
                        <div className="space-y-2.5 pt-1">
                          <ToggleChip
                            size="sm"
                            selected={isWeaponSwapVisible(gap.mechanic)}
                            count={gap.suggestions.weaponSwapSkills.length}
                            onToggle={() =>
                              toggleWeaponSwapForMechanic(gap.mechanic)
                            }
                            dataTestId={`combo-gap-weapon-swap-toggle-${gap.mechanic}`}
                          >
                            {copy.showWeaponSwapToggle}
                          </ToggleChip>

                          {isWeaponSwapVisible(gap.mechanic) && (
                            <div
                              data-testid={`combo-gap-weapon-swap-skills-${gap.mechanic}`}
                              className="space-y-1.5 border-l-2 border-border-brass-dim/70 pl-3"
                            >
                              <p className="text-[11px] font-medium text-ink-muted">
                                {copy.weaponSwapHeading}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {gap.suggestions.weaponSwapSkills.map(
                                  (suggestion) => {
                                    const skillName =
                                      resolveLocalizedText(
                                        suggestion.skill.localizedName,
                                        locale,
                                      ) ?? suggestion.skill.name;
                                    const weaponText = resolveLocalizedText(
                                      suggestion.weaponLabel,
                                      locale,
                                    );

                                    return (
                                      <Button
                                        key={suggestion.skill.id}
                                        variant="secondary"
                                        size="sm"
                                        onClick={() =>
                                          onQuickAddSetupSkill(
                                            suggestion.skill.id,
                                            skillName,
                                          )
                                        }
                                        title={`${copy.addSetupSkillTitlePrefix} ${skillName}${weaponText ? ` (${weaponText})` : ""}`}
                                        className="opacity-85 hover:opacity-100"
                                      >
                                        <span
                                          aria-hidden="true"
                                          className="font-bold text-ink-secondary"
                                        >
                                          +
                                        </span>
                                        <span>{skillName}</span>
                                        {weaponText && (
                                          <span className="font-mono text-[11px] text-ink-muted">
                                            · {weaponText}
                                          </span>
                                        )}
                                      </Button>
                                    );
                                  },
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Column 2: Grouped Support Families + 1-Line Trigger Condition + Best-Fit Target Slots */}
                    <div className="min-w-0 lg:pl-5">
                      <p className="text-xs font-medium text-ink-secondary">
                        {copy.suggestedSupportsHeading}
                      </p>

                      {gap.suggestions.supportFamilies.length === 0 ? (
                        <p className="mt-2 text-xs italic text-ink-muted">
                          {copy.noSupportSuggestions}
                        </p>
                      ) : (
                        <ul className="mt-2 divide-y divide-border-hairline/75">
                          {gap.suggestions.supportFamilies.map((family) => {
                            const familyName =
                              resolveLocalizedText(
                                family.displayName,
                                locale,
                              ) ?? family.gemFamily;
                            const conditionText =
                              resolveLocalizedText(
                                family.conditionSummary,
                                locale,
                              ) ?? family.conditionSummary.en;
                            const metaItems = formatSupportFamilyMetaItems(
                              family,
                              copy.tierPrefix,
                            );
                            const expandKey = `${gap.mechanic}::${family.gemFamily}`;
                            const isExpanded = isOtherSlotsExpanded(expandKey);
                            const otherCount =
                              family.otherCompatibleSlotIds.length;
                            const rankedBySlotId = new Map(
                              family.rankedSlots.map((entry) => [
                                entry.slotId,
                                entry,
                              ]),
                            );

                            return (
                              <li
                                key={family.gemFamily}
                                data-testid={`combo-gap-support-family-${gap.mechanic}-${family.gemFamily}`}
                                className="space-y-2 py-2.5 first:pt-1 last:pb-0 text-xs"
                              >
                                {/* Row 1: Support family identity + compact stages/tiers */}
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="font-medium text-ink-primary">
                                    {familyName}
                                  </span>
                                  {metaItems.length > 0 && (
                                    <StatusBadge
                                      variant="meta"
                                      items={metaItems}
                                    />
                                  )}
                                  {family.isLineageOnly && (
                                    <StatusBadge variant="lineage">
                                      {copy.lineageBadge}
                                    </StatusBadge>
                                  )}
                                  {family.alreadyUsedInBuild && (
                                    <StatusBadge
                                      variant="meta"
                                      items={[copy.alreadyUsedBadge]}
                                    />
                                  )}
                                </div>

                                {/* Row 2: 1-line trigger condition / mechanism summary */}
                                <p
                                  data-testid={`combo-gap-support-condition-${gap.mechanic}-${family.gemFamily}`}
                                  className="text-xs leading-snug text-ink-secondary"
                                >
                                  {conditionText}
                                </p>

                                {/* Row 3: 1–2 Best-Fit Target Slot Buttons + Collapsible for other slots */}
                                {family.recommendedSlots.length > 0 && (
                                  <div className="space-y-2 pt-0.5">
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                      <span className="text-[11px] font-medium text-ink-muted">
                                        {copy.recommendedSlotsPrefix}
                                      </span>

                                      {family.recommendedSlots.map(
                                        (recSlot) => {
                                          const slotDisplay = resolveSlotDisplay(
                                            recSlot.slotId,
                                            resolvedSlotsById,
                                            skillsById,
                                            locale,
                                          );
                                          const reasonText =
                                            resolveLocalizedText(
                                              recSlot.reason,
                                              locale,
                                            ) ?? recSlot.reason.en;

                                          return (
                                            <span
                                              key={`${family.gemFamily}-rec-${recSlot.slotId}`}
                                              className="inline-flex flex-wrap items-center gap-1.5"
                                            >
                                              <Button
                                                variant="secondary"
                                                size="sm"
                                                data-testid={`combo-gap-open-support-lab-${gap.mechanic}-${family.representative.id}-${recSlot.slotId}`}
                                                onClick={() =>
                                                  onOpenSupportLabForSlot(
                                                    recSlot.slotId,
                                                  )
                                                }
                                                title={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} — ${reasonText}`}
                                                aria-label={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} (${reasonText})`}
                                                className="!h-7 !px-2 text-xs"
                                              >
                                                <span
                                                  aria-hidden="true"
                                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                                                />
                                                <span>
                                                  {slotDisplay.skillName}
                                                </span>
                                                <span
                                                  aria-hidden="true"
                                                  className="text-accent-brass-bright"
                                                >
                                                  →
                                                </span>
                                              </Button>
                                              <span className="text-[11px] text-ink-muted">
                                                {reasonText}
                                              </span>
                                            </span>
                                          );
                                        },
                                      )}

                                      {otherCount > 0 && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          aria-expanded={isExpanded}
                                          data-testid={`combo-gap-support-more-slots-toggle-${gap.mechanic}-${family.gemFamily}`}
                                          onClick={() =>
                                            toggleOtherSlotsForFamily(expandKey)
                                          }
                                          className="!h-7 !px-2 text-[11px] text-ink-muted hover:text-ink-primary"
                                        >
                                          {isExpanded
                                            ? `${copy.hideMoreSlots} ▴`
                                            : `+ ${otherCount} ${
                                                otherCount === 1
                                                  ? copy.moreSlotsSingular
                                                  : copy.moreSlotsPlural
                                              } ▾`}
                                        </Button>
                                      )}
                                    </div>

                                    {isExpanded && otherCount > 0 && (
                                      <div
                                        data-testid={`combo-gap-support-other-slots-${gap.mechanic}-${family.gemFamily}`}
                                        className="flex flex-wrap items-center gap-1.5 border-l-2 border-border-hairline pl-3 pt-0.5"
                                      >
                                        <span className="text-[11px] text-ink-muted">
                                          {copy.otherCompatibleSlotsLabel}
                                        </span>
                                        {family.otherCompatibleSlotIds.map(
                                          (slotId) => {
                                            const slotDisplay =
                                              resolveSlotDisplay(
                                                slotId,
                                                resolvedSlotsById,
                                                skillsById,
                                                locale,
                                              );
                                            const rankedInfo =
                                              rankedBySlotId.get(slotId);
                                            const reasonText = rankedInfo
                                              ? (resolveLocalizedText(
                                                  rankedInfo.reason,
                                                  locale,
                                                ) ?? rankedInfo.reason.en)
                                              : slotDisplay.focusLabel;

                                            return (
                                              <Button
                                                key={`${family.gemFamily}-other-${slotId}`}
                                                variant="secondary"
                                                size="sm"
                                                data-testid={`combo-gap-open-support-lab-${gap.mechanic}-${family.representative.id}-${slotId}`}
                                                onClick={() =>
                                                  onOpenSupportLabForSlot(
                                                    slotId,
                                                  )
                                                }
                                                title={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} — ${reasonText}`}
                                                aria-label={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} (${reasonText})`}
                                                className="!h-7 !px-2 text-xs opacity-80 hover:opacity-100"
                                              >
                                                <span
                                                  aria-hidden="true"
                                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                                                />
                                                <span>
                                                  {slotDisplay.skillName}
                                                </span>
                                                {rankedInfo?.isSpirit && (
                                                  <span className="font-mono text-[10px] text-accent-frost">
                                                    · {copy.spiritSlotTag}
                                                  </span>
                                                )}
                                                <span
                                                  aria-hidden="true"
                                                  className="text-accent-brass-bright"
                                                >
                                                  →
                                                </span>
                                              </Button>
                                            );
                                          },
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Active Combo Flow — Grouped by Mechanic in a 3-Column Flow Table */}
      {flowGroups.length > 0 && (
        <section
          aria-labelledby="combo-flow-heading"
          data-testid="combo-flow-section"
          className="space-y-3"
        >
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
                `${linkCount} ${
                  linkCount === 1
                    ? copy.activeCombosBadgeSingular
                    : copy.activeCombosBadgePlural
                }`,
              ]}
            />
          </div>

          <SurfaceCard padding="none" className="overflow-hidden">
            {/* Desktop column headers */}
            <div className="hidden border-b border-border-hairline bg-surface-card-header/60 px-4 py-2 text-[11px] font-display font-semibold tracking-[0.07em] text-ink-muted uppercase md:grid md:grid-cols-[minmax(0,1fr)_minmax(170px,auto)_minmax(0,1fr)] md:items-center md:gap-4">
              <span>{copy.flowProducerColumn}</span>
              <span className="text-center">{copy.flowMechanicColumn}</span>
              <span>{copy.flowConsumerColumn}</span>
            </div>

            <div className="divide-y divide-border-hairline">
              {flowGroups.map((group) => {
                const mechanicLabel = getMechanicLabel(group.mechanic, locale);

                return (
                  <div
                    key={group.mechanic}
                    data-testid={`combo-flow-group-${group.mechanic}`}
                    className="grid gap-3 px-4 py-3.5 md:grid-cols-[minmax(0,1fr)_minmax(170px,auto)_minmax(0,1fr)] md:items-center md:gap-4"
                  >
                    {/* Producers */}
                    <ul className="space-y-1.5">
                      {group.producers.map((producer) => (
                        <li
                          key={`producer-${group.mechanic}-${producer.slotId}`}
                          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[producer.focus]}`}
                          />
                          <span className="font-medium text-ink-primary">
                            {producer.skillName}
                          </span>
                          <span className="text-xs text-ink-muted">
                            ({producer.focusLabel})
                          </span>
                          {producer.supportNames.length > 0 && (
                            <span className="rounded-[var(--radius-chip)] bg-accent-jade/[0.12] px-1.5 py-0.5 text-xs text-[#8be0ac]">
                              + {producer.supportNames.join(", ")}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>

                    {/* Mechanic bridge */}
                    <div className="flex flex-wrap items-center gap-2 md:justify-center">
                      <span
                        aria-hidden="true"
                        className="hidden h-px w-4 bg-accent-jade/45 md:inline-block"
                      />
                      {group.isPureSelfLoop && (
                        <span
                          aria-hidden="true"
                          className="text-sm font-semibold text-accent-jade"
                        >
                          ↻
                        </span>
                      )}
                      <IngameKeywordBadge
                        mechanic={group.mechanic}
                        tone="jade"
                        locale={locale}
                        messages={messages}
                        className="font-mono"
                      >
                        {mechanicLabel}
                      </IngameKeywordBadge>
                      {group.isPureSelfLoop ? (
                        <span className="text-xs font-medium text-accent-jade">
                          ({copy.selfComboBadge})
                        </span>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="text-sm font-semibold text-accent-jade"
                        >
                          →
                        </span>
                      )}
                    </div>

                    {/* Consumers */}
                    <ul className="space-y-1.5">
                      {group.consumers.map((consumer) => (
                        <li
                          key={`consumer-${group.mechanic}-${consumer.slotId}`}
                          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[consumer.focus]}`}
                          />
                          <span className="font-medium text-ink-primary">
                            {consumer.skillName}
                          </span>
                          <span className="text-xs text-ink-muted">
                            ({consumer.focusLabel})
                          </span>
                          {consumer.supportNames.length > 0 && (
                            <span className="rounded-[var(--radius-chip)] bg-accent-jade/[0.12] px-1.5 py-0.5 text-xs text-[#8be0ac]">
                              + {consumer.supportNames.join(", ")}
                            </span>
                          )}
                          {!group.isPureSelfLoop && consumer.isSelfLoop && (
                            <span className="text-xs text-accent-jade">
                              ({copy.selfComboBadge})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </SurfaceCard>
        </section>
      )}

      {/* 3. Unused Synergy Potential (unconsumedMechanics from domain analysis) */}
      {unconsumedCount > 0 && (
        <section
          aria-labelledby="combo-unconsumed-heading"
          data-testid="combo-unconsumed-section"
          className="space-y-3"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3
                id="combo-unconsumed-heading"
                className="font-display text-xs font-semibold tracking-[0.07em] text-accent-frost uppercase"
              >
                {copy.unconsumedHeading}
              </h3>
              <StatusBadge
                variant="meta"
                items={[
                  `${unconsumedCount} ${
                    unconsumedCount === 1
                      ? copy.unconsumedBadgeSingular
                      : copy.unconsumedBadgePlural
                  }`,
                ]}
              />
            </div>
            <p className="text-xs text-ink-muted">{copy.unconsumedSubtitle}</p>
          </div>

          <SurfaceCard
            padding="none"
            className="divide-y divide-border-hairline"
          >
            {analysis.unconsumedMechanics.map((item) => {
              const mechanicLabel = getMechanicLabel(item.mechanic, locale);

              return (
                <div
                  key={item.mechanic}
                  data-testid={`combo-unconsumed-${item.mechanic}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 text-xs"
                >
                  <IngameKeywordBadge
                    mechanic={item.mechanic}
                    tone="frost"
                    locale={locale}
                    messages={messages}
                    className="font-mono"
                  >
                    {mechanicLabel}
                  </IngameKeywordBadge>

                  <div className="flex flex-wrap items-center gap-1.5 text-ink-secondary">
                    <span className="text-ink-muted">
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
                          key={`${item.mechanic}-${producer.slotId}`}
                          className="inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.05] px-2 py-0.5 text-xs font-medium text-ink-primary"
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                          />
                          <span>{slotDisplay.fullLabel}</span>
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
                </div>
              );
            })}
          </SurfaceCard>
        </section>
      )}
    </div>
  );
}
