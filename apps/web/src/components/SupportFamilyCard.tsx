import {
  getFocusTagLabel,
  getSkillRoleLabel,
  resolveDrawbackGlossaryKey,
  resolveEffectGlossaryKey,
  resolveLocalizedText,
  resolveManaMultiplierGlossaryKey,
  type ExploredSupportGroup,
  type ExploredSupportVariant,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useState } from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import type { UiMessages } from "../i18n/messages";
import { GemIconBadge } from "./GemIconOrb";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { ScalingGlossaryBadge } from "./ScalingGlossaryTooltip";

interface SupportFamilyCardProps {
  readonly group: ExploredSupportGroup;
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
}

function formatManaBadge(
  manaMultiplier: number,
  copy: UiMessages["supportExplorer"],
): { readonly label: string; readonly toneClass: string } {
  const effectivePercent = 100 + manaMultiplier;
  if (manaMultiplier === 0) {
    return {
      label: copy.manaNoPenalty,
      toneClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
    };
  }
  if (manaMultiplier < 0) {
    return {
      label: `${effectivePercent}% ${copy.manaCostPrefix} (${manaMultiplier}%)`,
      toneClass: "border-sky-500/35 bg-sky-500/10 text-sky-200",
    };
  }
  if (manaMultiplier >= 30) {
    return {
      label: `${effectivePercent}% ${copy.manaCostPrefix} (+${manaMultiplier}%)`,
      toneClass: "border-rose-500/35 bg-rose-500/10 text-rose-200",
    };
  }
  return {
    label: `${effectivePercent}% ${copy.manaCostPrefix} (+${manaMultiplier}%)`,
    toneClass: "border-amber-500/35 bg-amber-500/10 text-amber-200",
  };
}

export function SupportFamilyCard({
  group,
  socketLimit,
  socketedCount,
  skillsById,
  supportsById,
  locale,
  messages,
  onSocketSupport,
  onUnsocketSupport,
}: SupportFamilyCardProps) {
  const copy = messages.supportExplorer;
  const [selectedSupportId, setSelectedSupportId] = useState<string>(
    group.defaultSelectedSupportId,
  );

  // Sync selection if the socketed variant changes or if active filters hide the previous selection
  useEffect(() => {
    const stillPresent = group.variants.some(
      (variant) => variant.support.id === selectedSupportId,
    );
    if (group.socketedSupportId && !stillPresent) {
      setSelectedSupportId(group.socketedSupportId);
    } else if (!stillPresent) {
      setSelectedSupportId(group.defaultSelectedSupportId);
    }
  }, [group.defaultSelectedSupportId, group.socketedSupportId, group.variants, selectedSupportId]);

  const activeVariant: ExploredSupportVariant =
    group.variants.find((variant) => variant.support.id === selectedSupportId) ??
    group.variants[0]!;

  const { support } = activeVariant;
  const displayName =
    resolveLocalizedText(support.localizedName, locale) ?? support.name;
  const feelSummary = resolveLocalizedText(support.feelSummary, locale);
  const curatedNotes = resolveLocalizedText(support.curatedNotes, locale);
  const manaBadge = formatManaBadge(support.manaMultiplier, copy);

  const nonManaDrawbacks = support.drawbacks.filter(
    (drawback) => drawback.kind !== "manaMultiplier",
  );
  const isFamilySocketed = group.socketedSupportId !== undefined;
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

  const usedInOtherSlots = activeVariant.usedInOtherSlots;
  const variantMissingMechanics = support.addsProduces.filter((mechanic) =>
    group.fillsMissingMechanics.includes(mechanic),
  );
  const matchedFocusLabels = activeVariant.matchedFocusTags.map((tagId) =>
    getFocusTagLabel(tagId, locale),
  );

  return (
    <article
      className={`flex flex-col justify-between gap-3.5 rounded-xl border p-4 transition ${
        isFamilySocketed
          ? "border-emerald-500/50 bg-emerald-950/15 shadow-md shadow-emerald-950/30"
          : "border-slate-800 bg-slate-950/80 hover:border-slate-700"
      }`}
    >
      <div className="space-y-3">
        {/* Card header: Support icon, name, tier/lineage/curated badges, and Mana Multiplier */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <GemIconBadge
              gem={support}
              name={displayName}
              size="sm"
              kind="support"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="text-base font-semibold text-slate-50">
                  {displayName}
                </h4>
                {isSelectedVariantSocketed && (
                  <span className="rounded-full border border-emerald-500/50 bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-200">
                    ✓ {copy.socketedBadge}
                  </span>
                )}
                {support.isLineage ? (
                  <IngameKeywordBadge
                    keywordId="LineageSupports"
                    locale={locale}
                    messages={messages}
                    className="rounded border border-fuchsia-500/40 bg-fuchsia-500/15 px-2 py-0.5 text-xs font-semibold text-fuchsia-200"
                  >
                    {copy.lineageBadge}
                  </IngameKeywordBadge>
                ) : support.tier > 0 ? (
                  <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-mono text-slate-200">
                    {copy.tierPrefix} {support.tier}
                  </span>
                ) : (
                  <span className="rounded border border-slate-700/80 bg-slate-900/70 px-2 py-0.5 text-xs text-slate-300">
                    {copy.tierUntieredBadge}
                  </span>
                )}
                {support.isCurated && (
                  <span
                    title={copy.curatedBadgeTitle}
                    className="rounded border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-xs font-medium text-slate-200"
                  >
                    ✎ {copy.curatedBadge}
                  </span>
                )}
              </div>

              {support.tagString && (
                <p className="text-xs text-slate-300">{support.tagString}</p>
              )}
            </div>
          </div>

          <ScalingGlossaryBadge
            glossaryKey={resolveManaMultiplierGlossaryKey(
              support.manaMultiplier,
            )}
            locale={locale}
            messages={messages}
            className={`shrink-0 rounded-md border px-2.5 py-0.5 text-xs font-medium ${manaBadge.toneClass}`}
          >
            {manaBadge.label}
          </ScalingGlossaryBadge>
        </div>

        {/* gemFamily stage switcher (I / II / III) */}
        {group.variants.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5">
            <span className="text-xs font-medium text-slate-300">
              {copy.stageSelectorLabel}:
            </span>
            <div
              role="group"
              aria-label={`${group.gemFamily} ${copy.stageSelectorLabel}`}
              className="flex flex-wrap items-center gap-1"
            >
              {group.variants.map((variant) => {
                const isSelected = variant.support.id === activeVariant.support.id;
                return (
                  <button
                    key={variant.support.id}
                    type="button"
                    onClick={() => setSelectedSupportId(variant.support.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold transition ${
                      isSelected
                        ? "border-amber-400 bg-amber-500/20 text-amber-100"
                        : "border-slate-700 bg-slate-950 text-slate-200 hover:border-slate-500 hover:text-slate-100"
                    }`}
                  >
                    {variant.isSocketed && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                      />
                    )}
                    <span>{variant.stageLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Build profile match, open combo gap & added mechanics */}
        {(matchedFocusLabels.length > 0 ||
          variantMissingMechanics.length > 0 ||
          support.addsProduces.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {matchedFocusLabels.length > 0 && (
              <span
                data-testid="support-profile-match-badge"
                className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200"
              >
                ✦ {copy.matchesProfileBadgePrefix} {matchedFocusLabels.join(" · ")}
              </span>
            )}
            {variantMissingMechanics.map((mechanic) => (
              <IngameKeywordBadge
                key={`gap-${mechanic}`}
                mechanic={mechanic}
                locale={locale}
                messages={messages}
                className="rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200"
              >
                ✦ {copy.fillsGapBadgePrefix} {getMechanicLabel(mechanic, locale)}
              </IngameKeywordBadge>
            ))}
            {support.addsProduces
              .filter((mechanic) => !variantMissingMechanics.includes(mechanic))
              .map((mechanic) => (
                <IngameKeywordBadge
                  key={`prod-${mechanic}`}
                  mechanic={mechanic}
                  locale={locale}
                  messages={messages}
                  className="rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-200"
                >
                  +{copy.addsProducesPrefix} {getMechanicLabel(mechanic, locale)}
                </IngameKeywordBadge>
              ))}
          </div>
        )}

        {/* Core effects + concise description */}
        <div className="space-y-2">
          {support.effects.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {copy.coreEffectsHeading}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {support.effects.map((effect, index) => (
                  <ScalingGlossaryBadge
                    key={`${effect.kind}-${effect.statId ?? index}`}
                    glossaryKey={resolveEffectGlossaryKey(effect)}
                    locale={locale}
                    messages={messages}
                    className="rounded-md border border-slate-700/90 bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-slate-100"
                  >
                    {effect.label}
                  </ScalingGlossaryBadge>
                ))}
              </div>
            </div>
          )}

          {support.description && (
            <p className="text-[13px] leading-relaxed text-slate-200">
              {support.description}
            </p>
          )}
        </div>

        {/* Trade-offs & restrictions */}
        {nonManaDrawbacks.length > 0 && (
          <div className="rounded-lg border border-rose-500/25 bg-rose-950/20 px-3 py-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-300">
              {copy.tradeoffsHeading}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {nonManaDrawbacks.map((drawback, index) => (
                <ScalingGlossaryBadge
                  key={`${drawback.kind}-${drawback.statId ?? index}`}
                  glossaryKey={resolveDrawbackGlossaryKey(drawback)}
                  locale={locale}
                  messages={messages}
                  className="rounded border border-rose-500/35 bg-rose-500/10 px-2 py-0.5 text-xs text-rose-200"
                >
                  {drawback.label}
                </ScalingGlossaryBadge>
              ))}
            </div>
          </div>
        )}

        {/* Curated feel & notes */}
        {(feelSummary || curatedNotes) && (
          <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              {copy.curatedNoteHeading}
            </div>
            {feelSummary && (
              <p className="mt-1 text-[13px] font-medium text-amber-100">
                {feelSummary}
              </p>
            )}
            {curatedNotes && (
              <p className="mt-1 text-xs leading-relaxed text-slate-200">
                {curatedNotes}
              </p>
            )}
          </div>
        )}

        {/* Cross-slot usage notice */}
        {usedInOtherSlots.length > 0 && (
          <div className="rounded-lg border border-sky-500/35 bg-sky-950/30 px-2.5 py-1.5 text-xs text-sky-200">
            <span className="font-semibold">{copy.usedInOtherSlotPrefix} </span>
            {usedInOtherSlots
              .map((usage) => {
                const roleLabel = getSkillRoleLabel(usage.role, locale);
                const otherSkill = usage.skillId
                  ? skillsById.get(usage.skillId)
                  : undefined;
                const skillLabel = otherSkill
                  ? (resolveLocalizedText(otherSkill.localizedName, locale) ??
                    otherSkill.name)
                  : usage.skillId;
                const familySuffix =
                  usage.matchKind === "gemFamily"
                    ? ` (${copy.usedInOtherSlotFamilyNote})`
                    : "";
                return skillLabel
                  ? `${skillLabel} [${roleLabel}]${familySuffix}`
                  : `${roleLabel}${familySuffix}`;
              })
              .join(", ")}
          </div>
        )}
      </div>

      {/* Footer action */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800/80 pt-3">
        {hasSocketedConflict && (
          <p className="mr-auto text-xs text-rose-300">
            {copy.conflictWithSocketedPrefix}{" "}
            {conflictingSupportNames.length > 0
              ? conflictingSupportNames.join(", ")
              : conflictResult.reasons.join(", ")}
          </p>
        )}

        {isSelectedVariantSocketed ? (
          <button
            type="button"
            onClick={() => onUnsocketSupport(support.id)}
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:border-rose-400 hover:bg-rose-500/20"
          >
            {copy.unsocketButton}
          </button>
        ) : isReplacingStageInSameFamily ? (
          <button
            type="button"
            disabled={hasSocketedConflict}
            onClick={() =>
              onSocketSupport(support.id, group.socketedSupportId)
            }
            className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {copy.switchStageButtonPrefix} {activeVariant.stageLabel}
          </button>
        ) : (
          <button
            type="button"
            disabled={hasSocketedConflict || isSocketLimitFull}
            onClick={() => onSocketSupport(support.id)}
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            {isSocketLimitFull ? copy.socketLimitFullButton : copy.socketButton}
          </button>
        )}
      </div>
    </article>
  );
}
