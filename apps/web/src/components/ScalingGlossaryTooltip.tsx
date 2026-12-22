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
import { InfoTrigger, type InfoTriggerTone } from "./ui";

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

const CATEGORY_TAG_CLASS: Readonly<Record<ScalingGlossaryCategory, string>> = {
  multiplicative: "bg-accent-brass/[0.15] text-accent-brass-bright",
  additive: "bg-accent-frost/[0.14] text-[#9bd0f0]",
  baseScaling: "bg-accent-lineage/[0.16] text-[#d7a9e6]",
  mechanic: "bg-accent-jade/[0.14] text-[#8be0ac]",
  tradeoff: "bg-accent-crimson/[0.15] text-[#f09b95]",
};

const INLINE_TONE_CLASS: Readonly<Record<InfoTriggerTone, string>> = {
  neutral:
    "text-ink-primary border-ink-secondary/55 hover:bg-[#ece4d4]/[0.08]",
  jade: "text-[#8be0ac] border-accent-jade/65 hover:bg-accent-jade/[0.14]",
  brass:
    "text-accent-brass-bright border-accent-brass/75 hover:bg-accent-brass/[0.15]",
  crimson:
    "text-[#f09b95] border-accent-crimson/65 hover:bg-accent-crimson/[0.14]",
  frost: "text-[#9bd0f0] border-accent-frost/65 hover:bg-accent-frost/[0.14]",
};

export interface ScalingGlossaryTooltipCardProps {
  readonly entry: ResolvedScalingGlossaryEntry;
  readonly ruleOfThumbLabel: string;
  /** Optional extra section (e.g. per-support breakdown in #43 socket summary tooltips). */
  readonly extraContent?: ReactNode;
}

/**
 * Presentational tooltip card for a resolved scaling glossary entry.
 * Uses Wraeclast Brass & Smoked Umber elevated popover typography and flat category tags.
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
        <span className="font-display text-sm font-semibold leading-snug tracking-[0.02em] text-accent-brass-bright">
          {entry.title}
        </span>
        <span
          className={`shrink-0 rounded-[var(--radius-chip)] px-1.5 py-0.5 text-[11px] font-semibold ${CATEGORY_TAG_CLASS[entry.category]}`}
        >
          {entry.categoryLabel}
        </span>
      </div>

      <p className="text-xs leading-relaxed text-ink-secondary">
        {entry.summary}
      </p>

      {entry.ruleOfThumb && (
        <p className="border-t border-border-hairline pt-1.5 text-xs leading-snug text-ink-primary">
          <span className="font-semibold text-accent-brass-bright">
            ✦ {ruleOfThumbLabel}:{" "}
          </span>
          {entry.ruleOfThumb}
        </p>
      )}

      {extraContent && (
        <div className="border-t border-border-hairline pt-1.5">
          {extraContent}
        </div>
      )}
    </div>
  );
}

export interface ScalingGlossaryBadgeProps {
  readonly glossaryKey: ScalingGlossaryKey | undefined;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly children: ReactNode;
  readonly tone?: InfoTriggerTone;
  /** Renders as a borderless inline prose trigger (no chip fill) for list lines. */
  readonly inline?: boolean;
  readonly className?: string;
  readonly preferredPlacement?: TooltipPlacement;
  readonly extraContent?: ReactNode;
  readonly dataTestId?: string;
  readonly defaultOpen?: boolean;
}

/**
 * Wraps an effect, trade-off, or breakdown label in an accessible scaling-mechanics
 * tooltip using the Class 4 flat, borderless `InfoTrigger` signature.
 */
export function ScalingGlossaryBadge({
  glossaryKey,
  locale,
  messages,
  children,
  tone = "neutral",
  inline = false,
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
      <span
        className={
          inline
            ? className
            : `inline-flex items-center rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.05] px-1.5 py-0.5 text-xs font-medium text-ink-primary ${className}`.trim()
        }
        data-testid={dataTestId}
      >
        {children}
      </span>
    );
  }

  const tooltipContent = (
    <ScalingGlossaryTooltipCard
      entry={entry}
      ruleOfThumbLabel={messages.scalingTooltip.ruleOfThumbLabel}
      extraContent={extraContent}
    />
  );

  const ariaLabel = `${messages.scalingTooltip.explainAriaPrefix}: ${entry.title}`;
  const resolvedTriggerTestId =
    dataTestId ?? `scaling-glossary-trigger-${entry.key}`;
  const resolvedTooltipTestId = `scaling-glossary-tooltip-${entry.key}`;

  if (inline) {
    return (
      <InfoTooltip
        dataTestId={resolvedTriggerTestId}
        tooltipTestId={resolvedTooltipTestId}
        preferredPlacement={preferredPlacement}
        defaultOpen={defaultOpen}
        ariaLabel={ariaLabel}
        className={`inline rounded-[var(--radius-chip)] border-0 border-b border-dotted px-0.5 font-medium transition-colors ${INLINE_TONE_CLASS[tone]} ${className}`.trim()}
        content={tooltipContent}
      >
        {children}
      </InfoTooltip>
    );
  }

  return (
    <InfoTrigger
      tone={tone}
      dataTestId={resolvedTriggerTestId}
      tooltipTestId={resolvedTooltipTestId}
      tooltipPlacement={preferredPlacement}
      defaultOpen={defaultOpen}
      aria-label={ariaLabel}
      className={className}
      tooltipContent={tooltipContent}
    >
      {children}
    </InfoTrigger>
  );
}
