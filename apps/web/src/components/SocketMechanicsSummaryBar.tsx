import {
  formatMechanicSummaryBucket,
  formatSignedPercentValue,
  resolveLocalizedText,
  type MechanicSummaryBucket,
  type MechanicSummaryBucketId,
  type MechanicSummaryContributor,
  type SupportDefinition,
  type SupportedLocale,
  type VariantMechanicsSummary,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";
import { InfoTooltip } from "./InfoTooltip";
import { ScalingGlossaryBadge } from "./ScalingGlossaryTooltip";

export type SocketMechanicsSummaryDensity = "workbench" | "comparison";

export const DEFAULT_WORKBENCH_MAX_PILLS = 6;
export const DEFAULT_COMPARISON_MAX_PILLS = 4;

export interface SocketMechanicsSummaryBarProps {
  readonly summary: VariantMechanicsSummary | undefined;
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

function getBucketPillToneClass(bucket: MechanicSummaryBucket): string {
  if (bucket.tone === "negative") {
    return "border-rose-500/35 bg-rose-500/10 text-rose-200";
  }
  if (bucket.tone === "tradeoff") {
    return "border-orange-500/30 bg-orange-500/10 text-orange-200";
  }
  if (bucket.tone === "positive") {
    if (
      bucket.glossaryKey === "moreDamage" ||
      bucket.glossaryKey === "gemLevel"
    ) {
      return "border-amber-400/35 bg-amber-500/10 text-amber-100";
    }
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
  }
  return "border-slate-700/80 bg-slate-900/80 text-slate-300";
}

function resolveSupportDisplayName(
  contributor: MechanicSummaryContributor,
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
      (contributor) => contributor.percentDelta !== undefined,
    );

  return (
    <div
      className="space-y-1.5"
      data-testid={`socket-summary-breakdown-${bucket.id}`}
    >
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
        {copy.contributorsHeading}
      </div>

      {showMultiplicativeFormula && (
        <div
          data-testid={`socket-summary-formula-${bucket.id}`}
          className="rounded-md border border-slate-800 bg-slate-900/85 px-2.5 py-1.5 font-mono text-xs leading-snug text-amber-200"
        >
          {bucket.contributors
            .map(
              (contributor) =>
                `${resolveSupportDisplayName(contributor, supportsById, locale)} ${formatSignedPercentValue(contributor.percentDelta ?? 0)}`,
            )
            .join(" × ")}{" "}
          = <strong className="text-amber-100">{bucket.valueDisplay}</strong>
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
              className="flex items-start justify-between gap-2 text-xs leading-snug text-slate-200"
            >
              <span className="min-w-0">
                <strong className="font-semibold text-slate-100">
                  {supportName}
                </strong>
                {!hasSeparateNumericBadge && (
                  <span className="text-slate-300">: {contributor.label}</span>
                )}
                {contributor.isConditional && (
                  <span className="ml-1 rounded bg-amber-500/15 px-1.5 text-xs font-medium text-amber-200">
                    {copy.conditionalBadge}
                  </span>
                )}
              </span>

              {hasSeparateNumericBadge && (
                <span
                  className={`shrink-0 font-mono text-xs font-semibold ${
                    (contributor.percentDelta ?? contributor.numericValue ?? 0) >=
                    0
                      ? "text-emerald-300"
                      : "text-rose-300"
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
        <p className="text-xs text-amber-300/90">
          * {copy.conditionalHint}
        </p>
      )}
    </div>
  );
}

/**
 * Quiet, progressive-disclosure 1-line pill strip summarizing active scaling
 * and mechanics buckets for a socketed support setup.
 *
 * Renders nothing when no non-neutral buckets are active (0 supports or purely
 * neutral setup). Hover/focus/tap on any pill reveals the scaling glossary
 * explanation (#42) combined with the exact per-support breakdown.
 */
export function SocketMechanicsSummaryBar({
  summary,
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

  const pillSizeClass =
    density === "comparison"
      ? "rounded-md border px-2 py-0.5 text-xs font-medium"
      : "rounded-md border px-2.5 py-0.5 text-xs font-medium";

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
            ? "flex flex-col gap-1.5 border-t border-slate-800/75 pt-2 sm:flex-row sm:items-start sm:gap-3"
            : "mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/75 pt-2.5"
      }
    >
      {rowLabel && (
        <span className="w-16 shrink-0 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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
        return (
          <ScalingGlossaryBadge
            key={bucket.id}
            glossaryKey={bucket.glossaryKey}
            locale={locale}
            messages={messages}
            dataTestId={`socket-summary-pill-${density}-${bucket.id}`}
            defaultOpen={defaultOpenBucketId === bucket.id}
            className={`${pillSizeClass} ${getBucketPillToneClass(bucket)}`}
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
      })}

      {hiddenBuckets.length > 0 && (
        <InfoTooltip
          dataTestId={`socket-summary-overflow-${density}`}
          tooltipTestId={`socket-summary-overflow-tooltip-${density}`}
          defaultOpen={defaultOpenOverflow}
          ariaLabel={`${copy.overflowAriaPrefix} (+${hiddenBuckets.length})`}
          className={`${pillSizeClass} border-slate-700/90 bg-slate-900/85 font-mono text-slate-300 underline decoration-dotted decoration-current/50 underline-offset-2 transition hover:border-amber-400/50 hover:text-amber-100`}
          content={
            <div
              className="space-y-2"
              data-testid={`socket-summary-overflow-content-${density}`}
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                {copy.overflowTooltipHeading}
              </div>
              <ul className="space-y-1.5">
                {hiddenBuckets.map((bucket) => {
                  const formatted = formatMechanicSummaryBucket(bucket, locale);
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
                      className="flex flex-col gap-0.5 border-b border-slate-800/70 pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-100">
                          {formatted.pillText}
                          {bucket.hasConditional ? " *" : ""}
                        </span>
                      </div>
                      <span className="text-xs text-slate-300">
                        {supportNames}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          }
        >
          <span>{overflowLabel}</span>
        </InfoTooltip>
      )}
      </div>
    </div>
  );
}
