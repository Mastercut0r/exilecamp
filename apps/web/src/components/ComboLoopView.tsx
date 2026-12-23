import {
  getFocusTagLabel,
  getSkillFocusLabel,
  resolveLocalizedText,
  resolveSkillFocus,
  type ComboDependencySeverity,
  type ComboLink,
  type ComboMechanicSource,
  type LocalizedText,
  type MacroComboAnalysis,
  type MechanicTag,
  type MissingComboMechanic,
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
import { GemIconBadge } from "./GemIconOrb";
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
  /** Optional initial expanded state for optional synergy cards (useful for tests). */
  readonly initialExpandOptionalSynergies?: boolean;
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
  readonly skill: SkillDefinition | undefined;
  readonly skillName: string;
  readonly focus: SkillFocus;
  readonly focusLabel: string;
  readonly supportNames: readonly string[];
  readonly isSelfLoop: boolean;
  readonly usageSummary?: LocalizedText;
  readonly severity?: ComboDependencySeverity;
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
  readonly skill: SkillDefinition | undefined;
  readonly skillName: string;
  readonly focus: SkillFocus;
  readonly focusLabel: string;
  readonly fullLabel: string;
} {
  const slot = resolvedSlotsById.get(slotId);
  if (!slot) {
    return {
      skill: undefined,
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
    skill,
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

  return groups;
}

function getFlowAnchorY(index: number, count: number): number {
  if (count <= 1) return 50;
  return Number((((index + 0.5) / count) * 100).toFixed(2));
}

interface FlowSkillNodeProps {
  readonly role: "producer" | "consumer";
  readonly mechanic: MechanicTag;
  readonly participant: FlowParticipant;
  readonly isPureSelfLoop: boolean;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onOpenSupportLabForSlot: (slotId: string) => void;
}

function FlowSkillNode({
  role,
  mechanic,
  participant,
  isPureSelfLoop,
  locale,
  messages,
  onOpenSupportLabForSlot,
}: FlowSkillNodeProps) {
  const copy = messages.comboOverview;
  const usageText = participant.usageSummary
    ? (resolveLocalizedText(participant.usageSummary, locale) ??
      participant.usageSummary.en)
    : undefined;

  const hasExtraRows =
    participant.supportNames.length > 0 || (role === "consumer" && Boolean(usageText));

  return (
    <button
      type="button"
      data-testid={`combo-flow-${role}-${mechanic}-${participant.slotId}`}
      onClick={() => onOpenSupportLabForSlot(participant.slotId)}
      title={`${copy.openSupportLabAction}: ${participant.skillName} (${participant.focusLabel})`}
      aria-label={`${copy.openSupportLabAction}: ${participant.skillName} (${participant.focusLabel})`}
      className={`ui-flow-node group flex w-full ${hasExtraRows ? "items-start" : "items-center"} gap-3 px-3 py-2.5 text-left`}
    >
      <GemIconBadge
        gem={participant.skill}
        name={participant.skillName}
        size="sm"
        kind="skill"
      />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate text-sm font-semibold text-ink-primary transition-colors group-hover:text-[#f7f0e2]">
              {participant.skillName}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[participant.focus]}`}
              />
              <span>{participant.focusLabel}</span>
            </span>
            {role === "consumer" && !isPureSelfLoop && participant.isSelfLoop && (
              <span className="font-mono text-[11px] text-accent-jade">
                ↻ {copy.selfComboBadge}
              </span>
            )}
          </div>

          <span
            aria-hidden="true"
            className="shrink-0 font-mono text-xs text-ink-muted transition-colors group-hover:text-accent-brass-bright"
          >
            →
          </span>
        </div>

        {participant.supportNames.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {participant.supportNames.map((supportName) => (
              <span
                key={`${participant.slotId}-${supportName}`}
                className="rounded-[var(--radius-chip)] bg-accent-jade/[0.12] px-1.5 py-0.5 text-[11px] font-medium text-[#8be0ac]"
              >
                + {supportName}
              </span>
            ))}
          </div>
        )}

        {role === "consumer" && usageText && (
          <p
            data-testid={`combo-flow-consumer-summary-${mechanic}-${participant.slotId}`}
            className="text-xs leading-snug text-ink-secondary"
          >
            {usageText}
          </p>
        )}
      </div>
    </button>
  );
}

interface ComboGapSuggestionsGridProps {
  readonly gap: MissingComboMechanic;
  readonly resolvedSlotsById: ReadonlyMap<string, ResolvedBuildSlotMechanics>;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly isWeaponSwapVisible: boolean;
  readonly onToggleWeaponSwap: () => void;
  readonly isOtherSlotsExpanded: (key: string) => boolean;
  readonly onToggleOtherSlots: (key: string) => void;
  readonly onQuickAddSetupSkill: (skillId: string, skillName: string) => void;
  readonly onOpenSupportLabForSlot: (slotId: string) => void;
}

function ComboGapSuggestionsGrid({
  gap,
  resolvedSlotsById,
  skillsById,
  locale,
  messages,
  isWeaponSwapVisible,
  onToggleWeaponSwap,
  isOtherSlotsExpanded,
  onToggleOtherSlots,
  onQuickAddSetupSkill,
  onOpenSupportLabForSlot,
}: ComboGapSuggestionsGridProps) {
  const copy = messages.comboOverview;

  return (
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
                resolveLocalizedText(suggestion.skill.localizedName, locale) ??
                suggestion.skill.name;
              const matchedLabels = suggestion.matchedFocusTags
                .slice(0, 2)
                .map((tag) => getFocusTagLabel(tag, locale));

              return (
                <Button
                  key={suggestion.skill.id}
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onQuickAddSetupSkill(suggestion.skill.id, skillName)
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
              selected={isWeaponSwapVisible}
              count={gap.suggestions.weaponSwapSkills.length}
              onToggle={onToggleWeaponSwap}
              dataTestId={`combo-gap-weapon-swap-toggle-${gap.mechanic}`}
            >
              {copy.showWeaponSwapToggle}
            </ToggleChip>

            {isWeaponSwapVisible && (
              <div
                data-testid={`combo-gap-weapon-swap-skills-${gap.mechanic}`}
                className="space-y-1.5 border-l-2 border-border-brass-dim/70 pl-3"
              >
                <p className="text-[11px] font-medium text-ink-muted">
                  {copy.weaponSwapHeading}
                </p>
                <div className="flex flex-wrap gap-2">
                  {gap.suggestions.weaponSwapSkills.map((suggestion) => {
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
                          onQuickAddSetupSkill(suggestion.skill.id, skillName)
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
                  })}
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
                resolveLocalizedText(family.displayName, locale) ??
                family.gemFamily;
              const conditionText =
                resolveLocalizedText(family.conditionSummary, locale) ??
                family.conditionSummary.en;
              const metaItems = formatSupportFamilyMetaItems(
                family,
                copy.tierPrefix,
              );
              const expandKey = `${gap.mechanic}::${family.gemFamily}`;
              const isExpanded = isOtherSlotsExpanded(expandKey);
              const otherCount = family.otherCompatibleSlotIds.length;
              const rankedBySlotId = new Map(
                family.rankedSlots.map((entry) => [entry.slotId, entry]),
              );

              return (
                <li
                  key={family.gemFamily}
                  data-testid={`combo-gap-support-family-${gap.mechanic}-${family.gemFamily}`}
                  className="space-y-2 py-2.5 text-xs first:pt-1 last:pb-0"
                >
                  {/* Row 1: Support family identity + compact stages/tiers */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-ink-primary">
                      {familyName}
                    </span>
                    {metaItems.length > 0 && (
                      <StatusBadge variant="meta" items={metaItems} />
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

                        {family.recommendedSlots.map((recSlot) => {
                          const slotDisplay = resolveSlotDisplay(
                            recSlot.slotId,
                            resolvedSlotsById,
                            skillsById,
                            locale,
                          );
                          const reasonText =
                            resolveLocalizedText(recSlot.reason, locale) ??
                            recSlot.reason.en;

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
                                  onOpenSupportLabForSlot(recSlot.slotId)
                                }
                                title={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} — ${reasonText}`}
                                aria-label={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} (${reasonText})`}
                                className="!h-7 !px-2 text-xs"
                              >
                                <span
                                  aria-hidden="true"
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                                />
                                <span>{slotDisplay.skillName}</span>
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
                        })}

                        {otherCount > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-expanded={isExpanded}
                            data-testid={`combo-gap-support-more-slots-toggle-${gap.mechanic}-${family.gemFamily}`}
                            onClick={() => onToggleOtherSlots(expandKey)}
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
                          className="flex flex-wrap items-center gap-1.5 border-l-2 border-border-hairline pt-0.5 pl-3"
                        >
                          <span className="text-[11px] text-ink-muted">
                            {copy.otherCompatibleSlotsLabel}
                          </span>
                          {family.otherCompatibleSlotIds.map((slotId) => {
                            const slotDisplay = resolveSlotDisplay(
                              slotId,
                              resolvedSlotsById,
                              skillsById,
                              locale,
                            );
                            const rankedInfo = rankedBySlotId.get(slotId);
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
                                onClick={() => onOpenSupportLabForSlot(slotId)}
                                title={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} — ${reasonText}`}
                                aria-label={`${copy.openSupportLabAction}: ${slotDisplay.fullLabel} (${reasonText})`}
                                className="!h-7 !px-2 text-xs opacity-80 hover:opacity-100"
                              >
                                <span
                                  aria-hidden="true"
                                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${FOCUS_ACCENT_DOT[slotDisplay.focus]}`}
                                />
                                <span>{slotDisplay.skillName}</span>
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
                          })}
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
  );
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

  const isOptionalSynergyExpanded = (mechanic: MechanicTag): boolean =>
    expandedOptionalSynergies[mechanic] ?? initialExpandOptionalSynergies;

  const toggleOptionalSynergy = (mechanic: MechanicTag) => {
    setExpandedOptionalSynergies((prev) => ({
      ...prev,
      [mechanic]: !(prev[mechanic] ?? initialExpandOptionalSynergies),
    }));
  };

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

                        {/* Producer curves converging into the central mechanic hub */}
                        {group.producers.map((producer, index) => {
                          const py = getFlowAnchorY(
                            index,
                            group.producers.length,
                          );
                          const pathD = `M 0 ${py} C 58 ${py}, 66 50, 118 50`;
                          return (
                            <g key={`in-${group.mechanic}-${producer.slotId}`}>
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
              const mechanicLabel = getMechanicLabel(gap.mechanic, locale);

              return (
                <SurfaceCard
                  key={gap.mechanic}
                  as="article"
                  padding="md"
                  data-testid={`combo-gap-card-${gap.mechanic}`}
                  className="border-l-2 border-l-accent-brass"
                >
                  {/* Gap header: missing mechanic + consumer "Why?" rows */}
                  <div className="space-y-2.5 border-b border-border-hairline pb-3">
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
                              key={`${gap.mechanic}-${consumer.slotId}`}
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
                                data-testid={`combo-gap-consumer-reason-${gap.mechanic}-${consumer.slotId}`}
                                className="text-xs leading-snug text-ink-secondary"
                              >
                                {usageText}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  {/* #72 Weapon-aware skills + grouped support families + best-fit slots */}
                  <ComboGapSuggestionsGrid
                    gap={gap}
                    resolvedSlotsById={resolvedSlotsById}
                    skillsById={skillsById}
                    locale={locale}
                    messages={messages}
                    isWeaponSwapVisible={isWeaponSwapVisible(gap.mechanic)}
                    onToggleWeaponSwap={() =>
                      toggleWeaponSwapForMechanic(gap.mechanic)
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
              const mechanicLabel = getMechanicLabel(gap.mechanic, locale);
              const isExpanded = isOptionalSynergyExpanded(gap.mechanic);

              return (
                <SurfaceCard
                  key={gap.mechanic}
                  as="article"
                  padding="md"
                  data-testid={`combo-optional-card-${gap.mechanic}`}
                  className="border-l-2 border-l-border-brass-dim/85 bg-surface-panel/90"
                >
                  {/* Calm compact summary row — always visible */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <IngameKeywordBadge
                          mechanic={gap.mechanic}
                          tone="neutral"
                          locale={locale}
                          messages={messages}
                          className="font-mono font-medium"
                        >
                          {mechanicLabel}
                        </IngameKeywordBadge>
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
                              key={`opt-${gap.mechanic}-${consumer.slotId}`}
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
                                data-testid={`combo-optional-consumer-reason-${gap.mechanic}-${consumer.slotId}`}
                                className="text-xs leading-snug text-ink-secondary"
                              >
                                {usageText}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      aria-expanded={isExpanded}
                      data-testid={`combo-optional-toggle-${gap.mechanic}`}
                      onClick={() => toggleOptionalSynergy(gap.mechanic)}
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
                      data-testid={`combo-optional-details-${gap.mechanic}`}
                      className="mt-3.5 border-t border-border-hairline"
                    >
                      <ComboGapSuggestionsGrid
                        gap={gap}
                        resolvedSlotsById={resolvedSlotsById}
                        skillsById={skillsById}
                        locale={locale}
                        messages={messages}
                        isWeaponSwapVisible={isWeaponSwapVisible(gap.mechanic)}
                        onToggleWeaponSwap={() =>
                          toggleWeaponSwapForMechanic(gap.mechanic)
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
