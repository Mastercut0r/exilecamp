import {
  buildLunarBlessingDurationModel,
  formatMechanicSummaryBucket,
  formatSignedPercentValue,
  resolveLocalizedText,
  type LunarBlessingDurationModel,
  type MechanicSummaryBucket,
  type MechanicSummaryBucketId,
  type MechanicSummaryContributor,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
  type VariantMechanicsSummary,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";
import { getSupportLabel } from "../i18n/support-labels";
import { LunarDurationExampleTrigger } from "./LunarDurationExampleTrigger";
import { ScalingGlossaryBadge } from "./ScalingGlossaryTooltip";
import { InfoTrigger, type InfoTriggerTone } from "./ui";

export type SocketMechanicsSummaryDensity = "workbench" | "comparison";

export const DEFAULT_WORKBENCH_MAX_PILLS = 6;
export const DEFAULT_COMPARISON_MAX_PILLS = 4;

export interface SocketMechanicsSummaryBarProps {
  readonly summary: VariantMechanicsSummary | undefined;
  readonly skill?: SkillDefinition;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly density?: SocketMechanicsSummaryDensity;
  /** Optional inline row label (e.g. "Effects") shown on the left when paired inside the Workbench side panel. */
  readonly rowLabel?: string;
  readonly maxVisiblePills?: number;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  /** Optional test hook to render a specific bucket tooltip open in SSR tests. */
  readonly defaultOpenBucketId?: MechanicSummaryBucketId;
  /** Optional test hook to render the overflow tooltip open in SSR tests. */
  readonly defaultOpenOverflow?: boolean;
}

function getBucketTriggerTone(bucket: MechanicSummaryBucket): InfoTriggerTone {
  if (bucket.tone === "negative") {
    return "crimson";
  }
  if (bucket.tone === "tradeoff") {
    return "brass";
  }
  if (bucket.tone === "positive") {
    if (
      bucket.glossaryKey === "moreDamage" ||
      bucket.glossaryKey === "gemLevel"
    ) {
      return "brass";
    }
    return "jade";
  }
  return "neutral";
}

export function resolveSupportDisplayName(
  contributor: Pick<MechanicSummaryContributor, "supportId" | "supportName">,
  supportsById: ReadonlyMap<string, SupportDefinition>,
  locale: SupportedLocale,
): string {
  const support = supportsById.get(contributor.supportId);
  if (!support) return contributor.supportName;
  return resolveLocalizedText(support.localizedName, locale) ?? support.name;
}

function formatContributorInlineValue(
  bucket: MechanicSummaryBucket,
  contributor: MechanicSummaryContributor,
): string {
  if (contributor.percentDelta !== undefined) {
    return formatSignedPercentValue(contributor.percentDelta);
  }
  if (
    bucket.valueKind === "signedInteger" &&
    contributor.numericValue !== undefined
  ) {
    return contributor.numericValue > 0
      ? `+${contributor.numericValue}`
      : `${contributor.numericValue}`;
  }
  return contributor.label;
}

function BucketContributorsBreakdown({
  bucket,
  supportsById,
  locale,
  messages,
}: {
  readonly bucket: MechanicSummaryBucket;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}) {
  const copy = messages.socketSummary;
  const showMultiplicativeFormula =
    bucket.valueKind === "multiplier" &&
    bucket.valueDisplay !== undefined &&
    bucket.contributors.length >= 2 &&
    bucket.contributors.every(
      (contributor) =>
        contributor.percentDelta !== undefined &&
        contributor.damageShare === undefined,
    );

  return (
    <div
      className="space-y-1.5"
      data-testid={`socket-summary-breakdown-${bucket.id}`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
        {copy.contributorsHeading}
      </div>

      {showMultiplicativeFormula && (
        <div
          data-testid={`socket-summary-formula-${bucket.id}`}
          className="rounded-[var(--radius-control)] border border-border-hairline bg-surface-inset px-2.5 py-1.5 font-mono text-xs leading-snug text-accent-brass-bright"
        >
          {bucket.contributors
            .map(
              (contributor) =>
                `${resolveSupportDisplayName(contributor, supportsById, locale)} ${formatSignedPercentValue(contributor.percentDelta ?? 0)}`,
            )
            .join(" × ")}{" "}
          = <strong className="text-ink-primary">{bucket.valueDisplay}</strong>
        </div>
      )}

      <ul className="space-y-1">
        {bucket.contributors.map((contributor, index) => {
          const supportName = resolveSupportDisplayName(
            contributor,
            supportsById,
            locale,
          );
          const inlineValue = formatContributorInlineValue(bucket, contributor);
          const hasSeparateNumericBadge =
            contributor.percentDelta !== undefined ||
            (bucket.valueKind === "signedInteger" &&
              contributor.numericValue !== undefined);

          return (
            <li
              key={`${contributor.supportId}-${contributor.statId ?? contributor.label}-${index}`}
              className="flex items-start justify-between gap-2 text-xs leading-snug text-ink-secondary"
            >
              <span className="min-w-0">
                <strong className="font-semibold text-ink-primary">
                  {supportName}
                </strong>
                {!hasSeparateNumericBadge && (
                  <span className="text-ink-secondary">
                    : {getSupportLabel(contributor.label, locale)}
                  </span>
                )}
                {contributor.damageShare !== undefined && (
                  <span className="ml-1 text-ink-muted">
                    ({copy.damageShare(Math.round(contributor.damageShare * 100))})
                  </span>
                )}
                {contributor.isConditional && (
                  <span className="ml-1 rounded-[var(--radius-chip)] bg-accent-brass/[0.15] px-1.5 text-[11px] font-medium text-accent-brass-bright">
                    {copy.conditionalBadge}
                  </span>
                )}
              </span>

              {hasSeparateNumericBadge && (
                <span
                  className={`shrink-0 font-mono text-xs font-semibold ${
                    (contributor.percentDelta ?? contributor.numericValue ?? 0) >=
                    0
                      ? "text-accent-jade"
                      : "text-accent-crimson"
                  }`}
                >
                  {inlineValue}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {bucket.hasConditional && (
        <p className="text-xs text-accent-brass-bright/90">
          * {copy.conditionalHint}
        </p>
      )}
    </div>
  );
}

/**
 * Quiet, progressive-disclosure strip summarizing active scaling and mechanics
 * buckets for a socketed support setup using flat, borderless `InfoTrigger` chips.
 *
 * Renders nothing when no non-neutral buckets are active (0 supports or purely
 * neutral setup). Hover/focus/tap on any trigger reveals the scaling glossary
 * explanation (#42) combined with the exact per-support breakdown.
 */
export function SocketMechanicsSummaryBar({
  summary,
  skill,
  supportsById,
  density = "workbench",
  rowLabel,
  maxVisiblePills,
  locale,
  messages,
  defaultOpenBucketId,
  defaultOpenOverflow = false,
}: SocketMechanicsSummaryBarProps) {
  if (!summary || summary.buckets.length === 0) {
    return null;
  }

  const copy = messages.socketSummary;
  const limit =
    maxVisiblePills ??
    (density === "comparison"
      ? DEFAULT_COMPARISON_MAX_PILLS
      : DEFAULT_WORKBENCH_MAX_PILLS);

  const visibleBuckets = summary.buckets.slice(0, limit);
  const hiddenBuckets = summary.buckets.slice(limit);

  const overflowLabel =
    density === "comparison"
      ? `+${hiddenBuckets.length}`
      : `+${hiddenBuckets.length} ${copy.moreSuffix}`;

  return (
    <div
      role="region"
      aria-label={copy.regionAriaLabel}
      data-testid={`socket-mechanics-summary-${density}`}
      data-density={density}
      data-total-buckets={summary.buckets.length}
      data-visible-buckets={visibleBuckets.length}
      className={
        density === "comparison"
          ? "flex flex-wrap items-center gap-1 pt-0.5"
          : rowLabel
            ? "flex flex-col gap-1.5 border-t border-border-hairline pt-2 sm:flex-row sm:items-start sm:gap-3"
            : "mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border-hairline pt-2.5"
      }
    >
      {rowLabel && (
        <span className="w-16 shrink-0 pt-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
          {rowLabel}
        </span>
      )}
      <div
        className={
          rowLabel
            ? "flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
            : "contents"
        }
      >
        {visibleBuckets.map((bucket) => {
          const formatted = formatMechanicSummaryBucket(bucket, locale);
          let lunarEntry:
            | {
                readonly model: LunarBlessingDurationModel;
                readonly support: SupportDefinition;
              }
            | undefined;
          if (bucket.id === "duration" && skill) {
            for (const contributor of bucket.contributors) {
              const support = supportsById.get(contributor.supportId);
              const model = buildLunarBlessingDurationModel(
                skill,
                support,
                supportsById,
              );
              if (model && support) {
                lunarEntry = { model, support };
                break;
              }
            }
          }
          const lunarOtherStage = lunarEntry?.model.stageComparison
            ? supportsById.get(
                lunarEntry.model.stageComparison.otherSupportId,
              )
            : undefined;
          const pill = (
            <ScalingGlossaryBadge
              key={bucket.id}
              glossaryKey={bucket.glossaryKey}
              tone={getBucketTriggerTone(bucket)}
              locale={locale}
              messages={messages}
              dataTestId={`socket-summary-pill-${density}-${bucket.id}`}
              defaultOpen={defaultOpenBucketId === bucket.id}
              extraContent={
                <BucketContributorsBreakdown
                  bucket={bucket}
                  supportsById={supportsById}
                  locale={locale}
                  messages={messages}
                />
              }
            >
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                {formatted.valueText && (
                  <span className="font-mono font-semibold">
                    {formatted.valueText}
                  </span>
                )}
                <span>{formatted.shortLabel}</span>
                {bucket.hasConditional && (
                  <span
                    aria-hidden="true"
                    className="text-xs font-semibold opacity-80"
                  >
                    *
                  </span>
                )}
              </span>
            </ScalingGlossaryBadge>
          );

          if (!lunarEntry || !skill) {
            return pill;
          }

          return (
            <span
              key={bucket.id}
              className="inline-flex items-center gap-1"
            >
              {pill}
              <LunarDurationExampleTrigger
                key={`lunar-summary-${density}-${lunarEntry.support.id}`}
                model={lunarEntry.model}
                skillName={
                  resolveLocalizedText(skill.localizedName, locale) ??
                  skill.name
                }
                supportName={
                  resolveLocalizedText(
                    lunarEntry.support.localizedName,
                    locale,
                  ) ?? lunarEntry.support.name
                }
                otherStageName={
                  lunarOtherStage
                    ? (resolveLocalizedText(
                        lunarOtherStage.localizedName,
                        locale,
                      ) ?? lunarOtherStage.name)
                    : undefined
                }
                variantDurationTotalDisplay={
                  bucket.contributors.length > 1 ? formatted.pillText : undefined
                }
                locale={locale}
                copy={messages.supportExplorer.lunarDurationExample}
                dataTestId={`lunar-duration-example-summary-${density}`}
              />
            </span>
          );
        })}

        {hiddenBuckets.length > 0 && (
          <InfoTrigger
            tone="neutral"
            dataTestId={`socket-summary-overflow-${density}`}
            tooltipTestId={`socket-summary-overflow-tooltip-${density}`}
            defaultOpen={defaultOpenOverflow}
            aria-label={`${copy.overflowAriaPrefix} (+${hiddenBuckets.length})`}
            className="font-mono"
            tooltipContent={
              <div
                className="space-y-2"
                data-testid={`socket-summary-overflow-content-${density}`}
              >
                <div className="font-display text-xs font-semibold tracking-[0.04em] text-accent-brass-bright">
                  {copy.overflowTooltipHeading}
                </div>
                <ul className="space-y-1.5">
                  {hiddenBuckets.map((bucket) => {
                    const formatted = formatMechanicSummaryBucket(
                      bucket,
                      locale,
                    );
                    const supportNames = [
                      ...new Set(
                        bucket.contributors.map((contributor) =>
                          resolveSupportDisplayName(
                            contributor,
                            supportsById,
                            locale,
                          ),
                        ),
                      ),
                    ].join(", ");
                    return (
                      <li
                        key={bucket.id}
                        className="flex flex-col gap-0.5 border-b border-border-hairline pb-1.5 last:border-b-0 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ink-primary">
                            {formatted.pillText}
                            {bucket.hasConditional ? " *" : ""}
                          </span>
                        </div>
                        <span className="text-xs text-ink-secondary">
                          {supportNames}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            }
          >
            {overflowLabel}
          </InfoTrigger>
        )}
      </div>
    </div>
  );
}
