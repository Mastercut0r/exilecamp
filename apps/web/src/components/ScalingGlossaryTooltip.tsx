import {
  buildScalingGlossaryIndex,
  lookupScalingGlossaryEntry,
  type ResolvedScalingGlossaryEntry,
  type ScalingGlossaryCategory,
  type ScalingGlossaryEntry,
  type ScalingGlossaryKey,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { ReactNode } from "react";
import { POE2_SCALING_GLOSSARY } from "virtual:poe2-scaling-glossary";
import type { UiMessages } from "../i18n/messages";
import { InfoTooltip, type TooltipPlacement } from "./InfoTooltip";

const SCALING_GLOSSARY_INDEX: ReadonlyMap<
  ScalingGlossaryKey,
  ScalingGlossaryEntry
> = buildScalingGlossaryIndex(POE2_SCALING_GLOSSARY);

export function getScalingGlossaryIndex(): ReadonlyMap<
  ScalingGlossaryKey,
  ScalingGlossaryEntry
> {
  return SCALING_GLOSSARY_INDEX;
}

const CATEGORY_BADGE_CLASS: Readonly<Record<ScalingGlossaryCategory, string>> =
  {
    multiplicative:
      "border-amber-400/45 bg-amber-500/15 text-amber-200",
    additive: "border-sky-400/45 bg-sky-500/15 text-sky-200",
    baseScaling: "border-violet-400/45 bg-violet-500/15 text-violet-200",
    mechanic: "border-cyan-400/45 bg-cyan-500/15 text-cyan-200",
    tradeoff: "border-rose-400/45 bg-rose-500/15 text-rose-200",
  };

export interface ScalingGlossaryTooltipCardProps {
  readonly entry: ResolvedScalingGlossaryEntry;
  readonly ruleOfThumbLabel: string;
  /** Optional extra section (e.g. per-support breakdown in #43 socket summary tooltips). */
  readonly extraContent?: ReactNode;
}

/**
 * Presentational tooltip card for a resolved scaling glossary entry.
 * Exported separately so follow-up features (like #43 socket summaries) can
 * compose glossary explanations with per-support breakdowns.
 */
export function ScalingGlossaryTooltipCard({
  entry,
  ruleOfThumbLabel,
  extraContent,
}: ScalingGlossaryTooltipCardProps) {
  return (
    <div
      className="space-y-2"
      data-testid={`scaling-glossary-card-${entry.key}`}
      data-glossary-category={entry.category}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="text-xs font-semibold leading-snug text-slate-50">
          {entry.title}
        </span>
        <span
          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${CATEGORY_BADGE_CLASS[entry.category]}`}
        >
          {entry.categoryLabel}
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-200">
        {entry.summary}
      </p>

      {entry.ruleOfThumb && (
        <p className="border-t border-slate-800 pt-1.5 text-[11px] leading-snug text-amber-200/90">
          <span className="font-semibold text-amber-300">
            ✦ {ruleOfThumbLabel}:{" "}
          </span>
          {entry.ruleOfThumb}
        </p>
      )}

      {extraContent && (
        <div className="border-t border-slate-800 pt-1.5">{extraContent}</div>
      )}
    </div>
  );
}

export interface ScalingGlossaryBadgeProps {
  readonly glossaryKey: ScalingGlossaryKey | undefined;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly children: ReactNode;
  readonly className?: string;
  readonly preferredPlacement?: TooltipPlacement;
  readonly extraContent?: ReactNode;
  readonly dataTestId?: string;
  readonly defaultOpen?: boolean;
}

/**
 * Wraps an existing effect, trade-off, or breakdown badge in an accessible
 * scaling-mechanics tooltip with a subtle dotted underline indicator and zero
 * extra layout footprint at rest.
 */
export function ScalingGlossaryBadge({
  glossaryKey,
  locale,
  messages,
  children,
  className = "",
  preferredPlacement = "top",
  extraContent,
  dataTestId,
  defaultOpen = false,
}: ScalingGlossaryBadgeProps) {
  const entry = lookupScalingGlossaryEntry(
    glossaryKey,
    SCALING_GLOSSARY_INDEX,
    locale,
  );

  if (!entry) {
    return (
      <span className={className} data-testid={dataTestId}>
        {children}
      </span>
    );
  }

  return (
    <InfoTooltip
      dataTestId={dataTestId ?? `scaling-glossary-trigger-${entry.key}`}
      tooltipTestId={`scaling-glossary-tooltip-${entry.key}`}
      preferredPlacement={preferredPlacement}
      defaultOpen={defaultOpen}
      ariaLabel={`${messages.scalingTooltip.explainAriaPrefix}: ${entry.title}`}
      className={`inline-flex items-center underline decoration-dotted decoration-current/55 underline-offset-2 transition hover:brightness-110 ${className}`}
      content={
        <ScalingGlossaryTooltipCard
          entry={entry}
          ruleOfThumbLabel={messages.scalingTooltip.ruleOfThumbLabel}
          extraContent={extraContent}
        />
      }
    >
      {children}
    </InfoTooltip>
  );
}
