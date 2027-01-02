import {
  formatTagString,
  evaluateSupportCardDisplay,
  getFocusTagLabel,
  getGainedMechanics,
  getSkillFocusLabel,
  NO_CHARGE_CHANGES,
  PROLONGED_DURATION_STAT_ID,
  resolveDrawbackGlossaryKey,
  resolveEffectGlossaryKey,
  resolveLocalizedText,
  resolveManaMultiplierGlossaryKey,
  resolveSkillFocus,
  resolveSupportCardDescription,
  shouldShowRankingStageAttribution,
  type ChargeGains,
  type EffectCondition,
  type ExploredSupportGroup,
  type ExploredSupportVariant,
  type SkillDefinition,
  type SupportDefinition,
  type SupportGainClass,
  type SupportRankingReason,
  type SupportRankingReasonKind,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { Fragment, useEffect, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { getSupportGainLabel, getSupportGainText } from "../i18n/support-gain";
import { getStageLabel, getSupportLabel } from "../i18n/support-labels";
import {
  formatSupportRankingReason,
  formatSupportRankingReasonTarget,
  formatSupportRankingStageAttribution,
  getSupportRankingReasonHeading,
} from "../i18n/support-ranking-reasons";
import { ChargeNotes } from "./ChargeNotes";
import { GemIconBadge } from "./GemIconOrb";
import {
  IngameKeywordBadge,
  IngameKeywordText,
} from "./IngameKeywordTooltip";
import { LunarDurationExampleTrigger } from "./LunarDurationExampleTrigger";
import { ScalingGlossaryBadge } from "./ScalingGlossaryTooltip";
import {
  Button,
  Callout,
  InfoTrigger,
  SegmentedControl,
  StatusBadge,
  SurfaceCard,
  type CalloutTone,
  type InfoTriggerTone,
} from "./ui";

const GAIN_LABEL_CLASSES: Readonly<Record<SupportGainClass, string>> = {
  high: "text-[#8be0ac]",
  medium: "text-[#9bd0f0]",
  low: "text-ink-muted",
  none: "text-ink-muted",
  unquantified: "text-ink-muted",
  independent: "text-ink-muted",
};

const RANKING_REASON_TONE_BY_KIND: Readonly<
  Record<SupportRankingReasonKind, CalloutTone>
> = {
  provenConflict: "crimson",
  localTradeoff: "brass",
  openCondition: "brass",
  conditionalSynergy: "brass",
  provenSynergy: "jade",
  directBenefit: "frost",
};

const RANKING_REASON_LABEL_CLASSES: Readonly<
  Record<SupportRankingReasonKind, string>
> = {
  provenConflict: "text-[#f09b95]",
  localTradeoff: "text-accent-brass-bright",
  openCondition: "text-accent-brass-bright",
  conditionalSynergy: "text-accent-brass-bright",
  provenSynergy: "text-[#8be0ac]",
  directBenefit: "text-[#9bd0f0]",
};

const RANKING_REASON_ICON_BY_KIND: Readonly<
  Record<SupportRankingReasonKind, string>
> = {
  provenConflict: "!",
  localTradeoff: "◇",
  openCondition: "○",
  conditionalSynergy: "◈",
  provenSynergy: "✦",
  directBenefit: "✓",
};

function RankingReasonCallout({
  reason, showsTarget, stageNote, dataTestId, locale, messages,
}: {
  readonly reason: SupportRankingReason;
  readonly showsTarget: boolean;
  readonly stageNote?: string | null;
  readonly dataTestId: string;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}) {
  return (
    <Callout
      tone={RANKING_REASON_TONE_BY_KIND[reason.kind]}
      dataTestId={dataTestId}
      className="!py-1.5"
    >
      <div
        data-ranking-reason-kind={reason.kind}
        data-ranking-reason-code={reason.code}
        data-ranking-reason-target-kind={reason.target.targetKind}
        data-ranking-reason-target-skill={reason.target.skillId}
        className="space-y-0.5"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span
            data-testid={`${dataTestId}-kind`}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.04em] ${RANKING_REASON_LABEL_CLASSES[reason.kind]}`}
          >
            <span aria-hidden="true">{RANKING_REASON_ICON_BY_KIND[reason.kind]}</span>
            <span>{getSupportRankingReasonHeading(reason, messages)}</span>
          </span>
          {showsTarget && (
            <StatusBadge
              variant="meta"
              dataTestId={`${dataTestId}-target`}
              items={[formatSupportRankingReasonTarget(reason, locale, messages)]}
            />
          )}
        </div>
        <p
          data-testid={`${dataTestId}-text`}
          className="text-xs leading-snug text-ink-primary"
        >
          <IngameKeywordText
            text={formatSupportRankingReason(reason, locale)}
            locale={locale}
            messages={messages}
          />
        </p>
        {stageNote && (
          <p
            data-testid="support-ranking-stage-note"
            className="font-mono text-[11px] text-ink-muted"
          >
            {stageNote}
          </p>
        )}
      </div>
    </Callout>
  );
}

function SwiftExample({
  condition, locale, name, copy,
}: {
  condition: Extract<EffectCondition, { kind: "timedChaos" }>;
  locale: SupportedLocale;
  name: string;
  copy: UiMessages["supportExplorer"]["swiftExample"];
}) {
  const example = condition.example;
  if (!example) return null;
  const { baseRate, baseSeconds, baseTotal, rate, seconds, total, changePercent } = example;
  const percent = new Intl.NumberFormat(locale, { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const equation = (damage: number, duration: number, sum: number) =>
    `${damage.toLocaleString(locale)}/s × ${duration.toLocaleString(locale)} s = ${sum.toLocaleString(locale)}`;
  return (
    <InfoTrigger
      tone="brass"
      aria-label={`${copy.title} · ${name}`}
      dataTestId="swift-example"
      tooltipInteractive
      tooltipClassName="max-h-[calc(100dvh-24px)] overflow-y-auto overscroll-contain"
      tooltipContent={
        <div className="space-y-2 text-xs leading-relaxed text-ink-secondary">
          <p className="font-display text-sm font-semibold text-accent-brass-bright">{copy.title}</p>
          <p>{copy.assumptions}</p>
          <div className="border-y border-border-hairline py-2 tabular-nums">
            <p>{copy.without}</p>
            <p className="text-sm text-ink-primary">{equation(baseRate, baseSeconds, baseTotal)}</p>
            <p className="mt-1">{name}</p>
            <p className="text-sm font-semibold text-accent-frost">
              {equation(rate, seconds, total)} ({percent.format(changePercent / 100)})
            </p>
          </div>
          <p>{copy.sustained(percent.format(condition.value / 100))}</p>
        </div>
      }
    >
      {copy.trigger}
    </InfoTrigger>
  );
}

function getUniqueNames(
  skills: readonly SkillDefinition[],
  locale: SupportedLocale,
): readonly string[] {
  return [
    ...new Set(
      skills.map(({ localizedName, name }) => resolveLocalizedText(localizedName, locale) ?? name),
    ),
  ];
}

function formatEffectCondition(
  copy: UiMessages["supportExplorer"]["effectCondition"],
  condition: EffectCondition,
  locale: SupportedLocale,
) {
  const skill = resolveLocalizedText(condition.target.localizedName, locale) ?? condition.target.name;
  switch (condition.kind) {
    case "timedChaos":
      return copy.timedChaos(skill, condition.value, condition.lessDuration, condition.projectileHit);
    case "fireInfusionRing":
      return copy.fireInfusionRing(skill, condition.value, condition.fixedFirebolts);
    case "rageGain":
      return copy.rageGain(skill, condition.value, condition.attackSpeed);
    case "rageSpend":
      return copy.rageSpend(skill, condition.value, condition.cost, condition.skipChance);
    case "eternalMark":
      return copy.eternalMark(skill, condition.markKind, condition.durationSeconds);
    case "heavyStunEnduranceCharge":
      return copy.heavyStunEnduranceCharge(skill, condition.hasKnockback, condition.state);
    case "heavyStunDamageBuff":
      return copy.heavyStunDamageBuff(
        skill,
        getUniqueNames(condition.triggeredBy, locale),
        condition.value,
        condition.bonus,
        condition.durationSeconds,
        condition.state,
      );
    case "killExplosion":
      return copy.killExplosion(
        getUniqueNames(condition.triggeredBy, locale),
        condition.explosion,
      );
    case "fullArmourBreakEnduranceCharge":
      return copy.fullArmourBreakEnduranceCharge(
        skill,
        condition.breaksArmourFromPhysicalDamage,
        condition.targetHasPhysicalHit,
        condition.state,
      );
    case "heraldConvertedAttackPart":
      return copy.heraldConvertedAttackPart(
        skill,
        condition.value,
        condition.partKind,
        condition.convertedTo,
        condition.conversionPercent,
        condition.bonus,
      );
    case "hitOnlyPartOverDoT":
      return copy.hitOnlyPartOverDoT(
        skill,
        condition.value,
        condition.bonus,
      );
    case "lowLifeHitDamage":
      return copy.lowLifeHitDamage(
        skill,
        condition.thresholdPercent,
        condition.targetLowLifeMoreDamage,
        condition.selfLowLifeMoreDamage,
      );
    default:
      return copy[condition.kind](skill, condition.value);
  }
}

interface SupportFamilyCardProps {
  readonly group: ExploredSupportGroup;
  readonly mainSkillName?: string;
  readonly secondarySkills?: SkillDefinition["secondarySkills"];
  readonly chargeGains?: ChargeGains;
  readonly socketLimit: number;
  readonly socketedCount: number;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSocketSupport: (
    supportId: string,
    replaceSupportId?: string,
  ) => void;
  readonly onUnsocketSupport: (supportId: string) => void;
  readonly isJumpHighlighted?: boolean;
  readonly cardRef?: (element: HTMLElement | null) => void;
}

function formatManaBadge(
  manaMultiplier: number,
  copy: UiMessages["supportExplorer"],
): { readonly label: string; readonly tone: InfoTriggerTone } {
  const effectivePercent = 100 + manaMultiplier;
  if (manaMultiplier === 0) {
    return {
      label: copy.manaNoPenalty,
      tone: "jade",
    };
  }
  if (manaMultiplier < 0) {
    return {
      label: `${effectivePercent}% ${copy.manaCostPrefix} (${manaMultiplier}%)`,
      tone: "frost",
    };
  }
  if (manaMultiplier >= 30) {
    return {
      label: `${effectivePercent}% ${copy.manaCostPrefix} (+${manaMultiplier}%)`,
      tone: "crimson",
    };
  }
  return {
    label: `${effectivePercent}% ${copy.manaCostPrefix} (+${manaMultiplier}%)`,
    tone: "brass",
  };
}

export function SupportFamilyCard({
  group,
  mainSkillName,
  secondarySkills = [],
  chargeGains = NO_CHARGE_CHANGES,
  socketLimit,
  socketedCount,
  skillsById,
  supportsById,
  locale,
  messages,
  onSocketSupport,
  onUnsocketSupport,
  isJumpHighlighted = false,
  cardRef,
}: SupportFamilyCardProps) {
  const copy = messages.supportExplorer;
  const previewSupportId =
    group.previewSupportId ?? group.searchMatch?.matchedSupportId;
  const [selectedSupportId, setSelectedSupportId] = useState<string>(
    () => previewSupportId ?? group.defaultSelectedSupportId,
  );
  const [prevPreviewSupportId, setPrevPreviewSupportId] = useState<
    string | undefined
  >(previewSupportId);

  // Synchronously align preview stage whenever search, desired-effect filters,
  // or category narrowing target a specific variant (even on already-rendered cards)
  // and restore default/socketed when cleared.
  if (previewSupportId !== prevPreviewSupportId) {
    setPrevPreviewSupportId(previewSupportId);
    setSelectedSupportId(previewSupportId ?? group.defaultSelectedSupportId);
  }

  // Sync selection if active filters hide the previous selection
  useEffect(() => {
    const stillPresent = group.variants.some(
      (variant) => variant.support.id === selectedSupportId,
    );
    if (group.socketedSupportId && !stillPresent) {
      setSelectedSupportId(group.socketedSupportId);
    } else if (!stillPresent) {
      setSelectedSupportId(group.defaultSelectedSupportId);
    }
  }, [
    group.defaultSelectedSupportId,
    group.socketedSupportId,
    group.variants,
    selectedSupportId,
  ]);

  const activeVariant: ExploredSupportVariant =
    group.variants.find((variant) => variant.support.id === selectedSupportId) ??
    group.variants[0]!;

  const { support, effectCondition } = activeVariant;
  const displayName =
    resolveLocalizedText(support.localizedName, locale) ?? support.name;
  const { text: displayDescription } = resolveSupportCardDescription(
    support,
    locale,
  );
  const feelSummary = resolveLocalizedText(support.feelSummary, locale);
  const curatedNotes = resolveLocalizedText(support.curatedNotes, locale);
  const manaBadge = formatManaBadge(support.manaMultiplier, copy);

  const nonManaDrawbacks = support.drawbacks.filter(
    (drawback) => drawback.kind !== "manaMultiplier",
  );
  const isFamilySocketed = group.socketedSupportId !== undefined;
  const socketedVariant = group.socketedSupportId
    ? group.variants.find(
        (variant) => variant.support.id === group.socketedSupportId,
      )
    : undefined;
  const isSelectedVariantSocketed = activeVariant.isSocketed;
  const isReplacingStageInSameFamily =
    isFamilySocketed && !isSelectedVariantSocketed;
  const isSocketLimitFull =
    !isFamilySocketed && socketedCount >= socketLimit;

  const conflictResult = activeVariant.compatibilityWithOtherSocketed;
  const hasSocketedConflict = !conflictResult.compatible;
  const conflictingSupportNames = conflictResult.conflictingSupportIds.map(
    (id) => {
      const entry = supportsById.get(id);
      return entry
        ? (resolveLocalizedText(entry.localizedName, locale) ?? entry.name)
        : id;
    },
  );

  const lineageUsedInOtherSlots = support.isLineage
    ? activeVariant.usedInOtherSlots.filter(
        (usage) => usage.matchKind === "exact",
      )
    : [];
  const gainedMechanics = getGainedMechanics(support.addsProduces, chargeGains);
  const variantMissingMechanics = gainedMechanics.filter((mechanic) =>
    group.fillsMissingMechanics.includes(mechanic),
  );
  const matchedFocusLabels = activeVariant.matchedFocusTags.map((tagId) =>
    getFocusTagLabel(tagId, locale),
  );

  const cardDisplay =
    activeVariant.cardDisplay ??
    evaluateSupportCardDisplay({
      support,
      rankingReasons: activeVariant.rankingReasons,
      ...(activeVariant.primaryRankingReason
        ? { primaryRankingReason: activeVariant.primaryRankingReason }
        : {}),
      ...(effectCondition ? { effectCondition } : {}),
    });
  const primaryRankingReason = cardDisplay.rankingReason;
  const showStructuredEffects =
    cardDisplay.effectsMode === "structured" && support.effects.length > 0;
  const rankingVariant = group.variants.find(
    (variant) => variant.support.id === group.rankingSupportId,
  );
  const showRankingStageAttribution = shouldShowRankingStageAttribution(
    activeVariant,
    rankingVariant,
  );
  const rankingStageAttributionText =
    showRankingStageAttribution && rankingVariant
      ? formatSupportRankingStageAttribution(
          rankingVariant.stageLabel,
          rankingVariant.support.isLineage,
          messages,
        )
      : null;

  const tierMetaLabel = support.isLineage
    ? null
    : support.tier > 0
      ? `${copy.tierPrefix} ${support.tier}`
      : copy.tierUntieredBadge;

  const { supportTargets } = activeVariant;
  const showTargetScopeNotice = supportTargets.totalSocketedSkillCount > 0;
  const supportedSocketedNames = supportTargets.supportedSocketedSkillIds.map(
    (skillId) => {
      const entry = skillsById.get(skillId);
      return entry
        ? (resolveLocalizedText(entry.localizedName, locale) ?? entry.name)
        : skillId;
    },
  );
  const resolvedMainLabel = mainSkillName ?? "Main";

  let targetScopeTone: "jade" | "frost" | "brass" = "brass";
  let targetScopeLabel = "";
  if (showTargetScopeNotice) {
    if (supportTargets.scope === "all") {
      targetScopeTone = "jade";
      targetScopeLabel = `${copy.targetScopeAllLabel}: ${[resolvedMainLabel, ...supportedSocketedNames].join(" + ")}`;
    } else if (supportTargets.scope === "socketedOnly") {
      targetScopeTone = "frost";
      targetScopeLabel = `${copy.targetScopeSocketedOnlyPrefix} ${supportedSocketedNames.join(" + ")}`;
    } else if (supportTargets.scope === "mainAndPartial") {
      targetScopeTone = "brass";
      targetScopeLabel = `${copy.targetScopeMixedPrefix} ${[resolvedMainLabel, ...supportedSocketedNames].join(" + ")}`;
    } else {
      targetScopeTone = "brass";
      targetScopeLabel = `${copy.targetScopeMainOnlyPrefix} ${resolvedMainLabel}`;
    }
  }

  // Gems with secondary skills (e.g. Lunar Blessing's Moonbeam) always say which
  // of their skills the support affects.
  const { supportedSecondaryEffectIds } = supportTargets;
  if (supportedSecondaryEffectIds?.length) {
    const secondaryNames = supportedSecondaryEffectIds.map((effectId) => {
      const name = resolveLocalizedText(
        secondarySkills.find((entry) => entry.effectId === effectId)
          ?.localizedName,
        locale,
      );
      return name && name !== resolvedMainLabel
        ? name
        : copy.targetScopeUnnamedSecondary;
    });
    const secondaryLabel = [...new Set(secondaryNames)].join(" + ");
    targetScopeTone = supportTargets.supportsMainSkill ? "jade" : "frost";
    targetScopeLabel = supportTargets.supportsMainSkill
      ? copy.targetScopeMainAndSecondary(resolvedMainLabel, secondaryLabel)
      : copy.targetScopeSecondaryOnly(resolvedMainLabel, secondaryLabel);
  } else if (supportedSecondaryEffectIds && supportTargets.supportsMainSkill) {
    targetScopeLabel = copy.targetScopeMainWithoutSecondary(resolvedMainLabel);
  }

  return (
    <SurfaceCard
      as="article"
      cardRef={cardRef}
      variant={isFamilySocketed ? "socketed" : "default"}
      padding="md"
      data-support-family={group.gemFamily}
      data-jump-highlighted={isJumpHighlighted ? "true" : undefined}
      className={`flex flex-col justify-between gap-3.5 transition-all duration-300 hover:border-border-brass-dim ${
        isJumpHighlighted
          ? "ring-2 ring-accent-brass-bright shadow-[0_0_24px_rgba(227,200,136,0.38)] !border-accent-brass-bright"
          : ""
      }`}
    >
      <div className="space-y-3">
        {/* Card header: Support icon, name, flat status/meta, and Mana Multiplier InfoTrigger */}
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex min-w-[180px] flex-1 items-start gap-2.5">
            <GemIconBadge
              gem={support}
              name={displayName}
              size="sm"
              kind="support"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h4 className="text-base font-semibold leading-snug text-ink-primary">
                  {displayName}
                </h4>
                {isSelectedVariantSocketed ? (
                  <StatusBadge variant="socketed">
                    {copy.socketedBadge}
                  </StatusBadge>
                ) : isReplacingStageInSameFamily ? (
                  <>
                    <StatusBadge
                      variant="socketed"
                      dataTestId="support-card-socketed-stage-badge"
                    >
                      {copy.socketedBadge}
                      {socketedVariant ? `: ${getStageLabel(socketedVariant.stageLabel, locale)}` : ""}
                    </StatusBadge>
                    <StatusBadge
                      variant="highlight"
                      dataTestId="support-card-preview-stage-badge"
                    >
                      {copy.previewStageBadge}
                    </StatusBadge>
                  </>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {support.isLineage ? (
                  <IngameKeywordBadge
                    keywordId="LineageSupports"
                    tone="neutral"
                    locale={locale}
                    messages={messages}
                    className="!bg-accent-lineage/[0.15] !text-[#d7a9e6] hover:!bg-accent-lineage/[0.23]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rotate-45 bg-accent-lineage"
                      />
                      <span>{copy.lineageBadge}</span>
                    </span>
                  </IngameKeywordBadge>
                ) : null}

                <StatusBadge
                  variant="meta"
                  items={[
                    tierMetaLabel,
                    formatTagString(support.tagString, locale) || null,
                  ]}
                />
              </div>
            </div>
          </div>

          <ScalingGlossaryBadge
            glossaryKey={resolveManaMultiplierGlossaryKey(
              support.manaMultiplier,
            )}
            tone={manaBadge.tone}
            locale={locale}
            messages={messages}
            className="shrink-0"
          >
            {manaBadge.label}
          </ScalingGlossaryBadge>
        </div>

        {/* Meta- and secondary-skill support target attribution (flat Callout, zero button borders) */}
        {targetScopeLabel && (
          <Callout
            tone={targetScopeTone}
            dataTestId="support-target-scope-callout"
            className="!py-1.5"
          >
            <div
              data-support-target-scope={supportTargets.scope}
              className="flex items-center gap-1.5 text-xs font-medium"
            >
              <span aria-hidden="true">
                {targetScopeTone === "jade" ? "✓" : "↳"}
              </span>
              <span>{targetScopeLabel}</span>
            </div>
          </Callout>
        )}

        {/* gemFamily stage switcher (I / II / III) in recessed obsidian track */}
        {group.variants.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border-hairline py-2">
            <span className="text-xs font-medium text-ink-muted">
              {copy.stageSelectorLabel}
            </span>
            <SegmentedControl
              ariaLabel={`${group.gemFamily} ${copy.stageSelectorLabel}`}
              size="sm"
              roman
              value={activeVariant.support.id}
              onChange={setSelectedSupportId}
              options={group.variants.map((variant) => ({
                value: variant.support.id,
                label: getStageLabel(variant.stageLabel, locale),
                indicator: variant.isSocketed ? "jade" : undefined,
                title: variant.isSocketed
                  ? `${getStageLabel(variant.stageLabel, locale)} · ${copy.socketedBadge}`
                  : undefined,
              }))}
            />
          </div>
        )}

        {/* Rough gain for this skill, without numbers that suggest precision (#231) */}
        <p
          data-testid="support-gain"
          data-gain-class={activeVariant.gain.gainClass}
          className="text-xs leading-snug text-ink-primary"
        >
          <span
            className={`font-semibold ${GAIN_LABEL_CLASSES[activeVariant.gain.gainClass]}`}
          >
            {getSupportGainLabel(activeVariant.gain.gainClass, locale)}:
          </span>{" "}
          {getSupportGainText(activeVariant.gain, locale)}
        </p>

        {/* Domain-derived ranking explanation for the currently visible support stage */}
        {primaryRankingReason ? (
          <RankingReasonCallout
            reason={primaryRankingReason}
            showsTarget={showTargetScopeNotice}
            stageNote={rankingStageAttributionText}
            dataTestId="support-ranking-reason"
            locale={locale}
            messages={messages}
          />
        ) : rankingStageAttributionText ? (
          <div className="px-0.5">
            <StatusBadge
              variant="meta"
              dataTestId="support-ranking-stage-note"
              items={[rankingStageAttributionText]}
            />
          </div>
        ) : null}
        {cardDisplay.passiveConflict && (
          <RankingReasonCallout
            reason={cardDisplay.passiveConflict}
            showsTarget={showTargetScopeNotice}
            dataTestId="support-passive-conflict"
            locale={locale}
            messages={messages}
          />
        )}

        {/* Build profile match (flat StatusBadge), open combo gap & added mechanics (flat InfoTriggers) */}
        {(matchedFocusLabels.length > 0 ||
          variantMissingMechanics.length > 0 ||
          gainedMechanics.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {matchedFocusLabels.length > 0 && (
              <StatusBadge
                variant="highlight"
                dataTestId="support-profile-match-badge"
              >
                {copy.matchesProfileBadgePrefix}{" "}
                {matchedFocusLabels.join(" · ")}
              </StatusBadge>
            )}
            {variantMissingMechanics.map((mechanic) => (
              <IngameKeywordBadge
                key={`gap-${mechanic}`}
                mechanic={mechanic}
                tone="jade"
                locale={locale}
                messages={messages}
              >
                ✦ {copy.fillsGapBadgePrefix}{" "}
                {getMechanicLabel(mechanic, locale)}
              </IngameKeywordBadge>
            ))}
            {gainedMechanics
              .filter((mechanic) => !variantMissingMechanics.includes(mechanic))
              .map((mechanic) => (
                <IngameKeywordBadge
                  key={`prod-${mechanic}`}
                  mechanic={mechanic}
                  tone="frost"
                  locale={locale}
                  messages={messages}
                >
                  +{copy.addsProducesPrefix}{" "}
                  {getMechanicLabel(mechanic, locale)}
                </IngameKeywordBadge>
              ))}
          </div>
        )}
        <ChargeNotes
          mechanics={support.addsProduces}
          chargeGains={chargeGains}
          role="named"
          locale={locale}
          messages={messages}
        />

        {/* Core effects (flat InfoTriggers) or localized game description fallback */}
        {(showStructuredEffects || effectCondition || displayDescription) && (
          <div
            data-testid="support-effects-section"
            data-effect-display-mode={cardDisplay.effectsMode}
            className="space-y-2"
          >
            {showStructuredEffects && (
              <div data-testid="support-core-effects">
                <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  {copy.coreEffectsHeading}
                </div>
                <div className="@container mt-1.5 flex flex-wrap gap-1.5">
                  {support.effects.map((effect, index) => {
                    const swift =
                      effect.kind === "damageOverTime" &&
                      effectCondition?.kind === "timedChaos" &&
                      effectCondition.example
                        ? effectCondition
                        : undefined;
                    const lunarDurationModel =
                      effect.kind === "duration" &&
                      effect.statId === PROLONGED_DURATION_STAT_ID
                        ? activeVariant.lunarDurationModel
                        : undefined;
                    const lunarSkill = lunarDurationModel
                      ? skillsById.get(lunarDurationModel.skillId)
                      : undefined;
                    const lunarOtherStage = lunarDurationModel?.stageComparison
                      ? supportsById.get(
                          lunarDurationModel.stageComparison.otherSupportId,
                        )
                      : undefined;
                    const effectLabel =
                      effect.statId ===
                      "marks_avoid_consumption_when_first_activated"
                        ? copy.eternalMarkCoreEffectLabel
                        : effect.kind === "duration" &&
                            effect.statId === PROLONGED_DURATION_STAT_ID &&
                            effect.value !== undefined
                          ? copy.lunarDurationExample.durationEffectLabel(
                              effect.value,
                            )
                          : getSupportLabel(effect.label, locale);
                    return (
                      <Fragment key={`${effect.kind}-${effect.statId ?? index}`}>
                        <ScalingGlossaryBadge
                          glossaryKey={resolveEffectGlossaryKey(effect)}
                          tone="neutral"
                          locale={locale}
                          messages={messages}
                        >
                          {swift ? (
                            <>
                              <span className="@min-[30rem]:hidden">
                                {copy.swiftExample.compactValue(swift.value)}
                              </span>
                              <span className="hidden @min-[30rem]:inline">
                                {effectLabel}
                              </span>
                            </>
                          ) : (
                            effectLabel
                          )}
                        </ScalingGlossaryBadge>
                        {swift && (
                          <SwiftExample
                            key={support.id}
                            condition={swift}
                            locale={locale}
                            name={displayName}
                            copy={copy.swiftExample}
                          />
                        )}
                        {lunarDurationModel && (
                          <LunarDurationExampleTrigger
                            key={`lunar-${support.id}`}
                            model={lunarDurationModel}
                            skillName={
                              lunarSkill
                                ? (resolveLocalizedText(
                                    lunarSkill.localizedName,
                                    locale,
                                  ) ?? lunarSkill.name)
                                : (mainSkillName ?? lunarDurationModel.skillId)
                            }
                            supportName={displayName}
                            otherStageName={
                              lunarOtherStage
                                ? (resolveLocalizedText(
                                    lunarOtherStage.localizedName,
                                    locale,
                                  ) ?? lunarOtherStage.name)
                                : undefined
                            }
                            locale={locale}
                            copy={copy.lunarDurationExample}
                            dataTestId="lunar-duration-example"
                          />
                        )}
                      </Fragment>
                    );
                  })}
                </div>
                {effectCondition && (
                  <p
                    data-testid="support-effect-condition"
                    className="mt-1.5 text-[13px] leading-relaxed text-accent-frost"
                  >
                    <IngameKeywordText
                      text={formatEffectCondition(
                        copy.effectCondition,
                        effectCondition,
                        locale,
                      )}
                      locale={locale}
                      messages={messages}
                      tone="frost"
                    />
                  </p>
                )}
              </div>
            )}

            {!showStructuredEffects && effectCondition && (
              <p
                data-testid="support-effect-condition"
                className="text-[13px] leading-relaxed text-accent-frost"
              >
                <IngameKeywordText
                  text={formatEffectCondition(
                    copy.effectCondition,
                    effectCondition,
                    locale,
                  )}
                  locale={locale}
                  messages={messages}
                  tone="frost"
                />
              </p>
            )}

            {displayDescription && (
              <p
                data-testid="support-game-description"
                className="text-[13px] leading-relaxed text-ink-secondary"
              >
                <IngameKeywordText
                  text={displayDescription}
                  locale={locale}
                  messages={messages}
                />
              </p>
            )}
          </div>
        )}

        {/* Trade-offs & restrictions (Callout with crimson left bar) */}
        {nonManaDrawbacks.length > 0 && (
          <Callout tone="crimson" title={copy.tradeoffsHeading}>
            <div className="flex flex-wrap gap-1.5">
              {nonManaDrawbacks.map((drawback, index) => (
                <ScalingGlossaryBadge
                  key={`${drawback.kind}-${drawback.statId ?? index}`}
                  glossaryKey={resolveDrawbackGlossaryKey(drawback)}
                  tone="crimson"
                  locale={locale}
                  messages={messages}
                >
                  {getSupportLabel(drawback.label, locale)}
                </ScalingGlossaryBadge>
              ))}
            </div>
          </Callout>
        )}

        {/* Curated feel & notes (Callout with brass left bar) */}
        {(feelSummary || curatedNotes) && (
          <Callout tone="brass" title={copy.curatedNoteHeading}>
            {feelSummary && (
              <p className="text-[13px] font-medium text-ink-primary">
                <IngameKeywordText
                  text={feelSummary}
                  locale={locale}
                  messages={messages}
                />
              </p>
            )}
            {curatedNotes && (
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                <IngameKeywordText
                  text={curatedNotes}
                  locale={locale}
                  messages={messages}
                />
              </p>
            )}
          </Callout>
        )}

        {/* Cross-slot usage notice (Lineage supports only: limit 1 per character in PoE 2) */}
        {lineageUsedInOtherSlots.length > 0 && (
          <Callout tone="frost" dataTestId="lineage-used-in-other-slots">
            <span className="font-semibold text-[#9bd0f0]">
              {copy.usedInOtherSlotPrefix}{" "}
            </span>
            {lineageUsedInOtherSlots
              .map((usage) => {
                const otherSkill = usage.skillId
                  ? skillsById.get(usage.skillId)
                  : undefined;
                const roleLabel = getSkillFocusLabel(
                  resolveSkillFocus(usage.role, otherSkill),
                  locale,
                );
                const skillLabel = otherSkill
                  ? (resolveLocalizedText(otherSkill.localizedName, locale) ??
                    otherSkill.name)
                  : usage.skillId;
                return skillLabel ? `${skillLabel} [${roleLabel}]` : roleLabel;
              })
              .join(", ")}
          </Callout>
        )}
      </div>

      {/* Footer action buttons (Class 1 PoE-2 double-frame signature) */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-hairline pt-3">
        {hasSocketedConflict && (
          <p className="mr-auto text-xs text-accent-crimson">
            {copy.conflictWithSocketedPrefix}{" "}
            {conflictingSupportNames.length > 0
              ? conflictingSupportNames.join(", ")
              : conflictResult.reasons.join(", ")}
          </p>
        )}

        {isSelectedVariantSocketed ? (
          <Button
            variant="danger"
            size="sm"
            onClick={() => onUnsocketSupport(support.id)}
          >
            {copy.unsocketButton}
          </Button>
        ) : isReplacingStageInSameFamily ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={hasSocketedConflict}
            onClick={() =>
              onSocketSupport(support.id, group.socketedSupportId)
            }
          >
            {copy.switchStageButtonPrefix}{" "}
            {getStageLabel(activeVariant.stageLabel, locale)}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
            disabled={hasSocketedConflict || isSocketLimitFull}
            onClick={() => onSocketSupport(support.id)}
          >
            {isSocketLimitFull ? copy.socketLimitFullButton : copy.socketButton}
          </Button>
        )}
      </div>
    </SurfaceCard>
  );
}
