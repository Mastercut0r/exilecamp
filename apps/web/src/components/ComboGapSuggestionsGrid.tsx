import {
  getFocusTagLabel,
  getGainedMechanics,
  resolveLocalizedText,
  type ChargeGains,
  type ComboGap,
  type ResolvedBuildSlotMechanics,
  type SkillDefinition,
  type SuggestedProducerSupportFamily,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { getStageLabel } from "../i18n/support-labels";
import { FOCUS_ACCENT_DOT, resolveSlotDisplay } from "./ComboFlowNode";
import { Button, StatusBadge, ToggleChip } from "./ui";

function formatSupportFamilyMetaItems(
  family: SuggestedProducerSupportFamily,
  tierPrefix: string,
  locale: SupportedLocale,
): readonly string[] {
  const items: string[] = [];

  if (family.variants.length > 1) {
    const stagesText = family.stageLabels
      .map((stageLabel) => getStageLabel(stageLabel, locale))
      .join(" / ");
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

export interface ComboGapSuggestionsGridProps {
  readonly gap: ComboGap;
  readonly chargeGains: ChargeGains;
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

export function ComboGapSuggestionsGrid({
  gap,
  chargeGains,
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

  /** Which of several equally good effects the skill brings along. */
  const renderEffects = (skill: SkillDefinition) =>
    gap.mechanics.length > 1 && (
      <span className="text-[11px] text-ink-secondary">
        ·{" "}
        {gap.mechanics
          .filter((mechanic) => getGainedMechanics(skill.produces, chargeGains).includes(mechanic))
          .map((mechanic) => getMechanicLabel(mechanic, locale))
          .join(", ")}
      </span>
    );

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
                ? `combo-gap-no-weapon-skill-${gap.id}`
                : `combo-gap-no-skill-${gap.id}`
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
                  {renderEffects(suggestion.skill)}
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
              dataTestId={`combo-gap-weapon-swap-toggle-${gap.id}`}
            >
              {copy.showWeaponSwapToggle}
            </ToggleChip>

            {isWeaponSwapVisible && (
              <div
                data-testid={`combo-gap-weapon-swap-skills-${gap.id}`}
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
                        {renderEffects(suggestion.skill)}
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
                locale,
              );
              const expandKey = `${gap.id}::${family.gemFamily}`;
              const isExpanded = isOtherSlotsExpanded(expandKey);
              const otherCount = family.otherCompatibleSlotIds.length;
              const rankedBySlotId = new Map(
                family.rankedSlots.map((entry) => [entry.slotId, entry]),
              );

              return (
                <li
                  key={family.gemFamily}
                  data-testid={`combo-gap-support-family-${gap.id}-${family.gemFamily}`}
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
                    data-testid={`combo-gap-support-condition-${gap.id}-${family.gemFamily}`}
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
                                data-testid={`combo-gap-open-support-lab-${gap.id}-${family.representative.id}-${recSlot.slotId}`}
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
                            data-testid={`combo-gap-support-more-slots-toggle-${gap.id}-${family.gemFamily}`}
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
                          data-testid={`combo-gap-support-other-slots-${gap.id}-${family.gemFamily}`}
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
                                data-testid={`combo-gap-open-support-lab-${gap.id}-${family.representative.id}-${slotId}`}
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
