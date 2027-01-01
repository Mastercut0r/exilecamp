import {
  buildIngameKeywordIndex,
  lookupIngameKeywordById,
  lookupMechanicKeyword,
  lookupSkillTagKeyword,
  parseIngameKeywordParagraphs,
  segmentInlineIngameKeywords,
  type IngameKeywordEntry,
  type MechanicTag,
  type ResolvedIngameKeyword,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { Fragment, useState, type ReactNode } from "react";
import { POE2_KEYWORDS } from "virtual:poe2-keywords";
import type { UiMessages } from "../i18n/messages";
import type { TooltipPlacement } from "./InfoTooltip";
import { Button, InfoTrigger, type InfoTriggerTone } from "./ui";

const INGAME_KEYWORD_INDEX: ReadonlyMap<string, IngameKeywordEntry> =
  buildIngameKeywordIndex(POE2_KEYWORDS);

export function getIngameKeywordIndex(): ReadonlyMap<
  string,
  IngameKeywordEntry
> {
  return INGAME_KEYWORD_INDEX;
}

export interface IngameKeywordTooltipCardProps {
  readonly rootKeyword: ResolvedIngameKeyword;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly extraContent?: ReactNode;
  /** Optional initial drill-down stack (primarily useful for deterministic unit/SSR tests). */
  readonly initialDrillStack?: readonly string[];
}

/**
 * Renders an official PoE 2 ingame keyword explanation with clean cross-reference
 * styling and lightweight click drill-down navigation (`← Back`) into referenced
 * keywords using the Wraeclast Brass & Smoked Umber popover theme.
 */
export function IngameKeywordTooltipCard({
  rootKeyword,
  locale,
  messages,
  extraContent,
  initialDrillStack,
}: IngameKeywordTooltipCardProps) {
  const [historyStack, setHistoryStack] = useState<readonly string[]>(() =>
    initialDrillStack && initialDrillStack.length > 0
      ? initialDrillStack
      : [rootKeyword.id],
  );

  const currentId = historyStack[historyStack.length - 1] ?? rootKeyword.id;
  const currentKeyword =
    lookupIngameKeywordById(currentId, INGAME_KEYWORD_INDEX, locale) ??
    rootKeyword;

  const isDrilledDown = historyStack.length > 1;
  const previousId = isDrilledDown
    ? historyStack[historyStack.length - 2]
    : undefined;
  const previousKeyword = previousId
    ? lookupIngameKeywordById(previousId, INGAME_KEYWORD_INDEX, locale)
    : undefined;

  const paragraphs = parseIngameKeywordParagraphs(
    currentKeyword.description,
    INGAME_KEYWORD_INDEX,
  );

  const hasDrillableReference = paragraphs.some((paragraph) =>
    paragraph.segments.some(
      (segment) =>
        segment.kind === "reference" &&
        segment.resolvable &&
        segment.keywordId !== currentKeyword.id,
    ),
  );

  const copy = messages.keywordTooltip;

  function handleDrillInto(targetKeywordId: string) {
    setHistoryStack((prev) => {
      const existingIndex = prev.indexOf(targetKeywordId);
      if (existingIndex !== -1) {
        return prev.slice(0, existingIndex + 1);
      }
      return [...prev, targetKeywordId];
    });
  }

  function handleBack() {
    setHistoryStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }

  return (
    <div
      className="space-y-2"
      data-testid={`ingame-keyword-card-${currentKeyword.id}`}
      data-keyword-depth={historyStack.length}
    >
      {isDrilledDown && (
        <div className="flex items-center justify-between gap-2 border-b border-border-hairline pb-1.5">
          <Button
            variant="ghost"
            size="sm"
            data-testid="ingame-keyword-back-button"
            onClick={(event) => {
              event.stopPropagation();
              handleBack();
            }}
            className="!h-6 !px-1.5 text-xs text-accent-brass-bright"
          >
            <span aria-hidden="true">←</span>
            <span>{previousKeyword?.term ?? copy.backButtonLabel}</span>
          </Button>
          <span className="truncate font-mono text-[11px] text-ink-muted">
            {rootKeyword.term}
            {historyStack.length > 2 ? " › …" : ""} › {currentKeyword.term}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="font-display text-sm font-semibold leading-snug tracking-[0.02em] text-accent-brass-bright">
          {currentKeyword.term}
        </span>
        <span className="shrink-0 rounded-[var(--radius-chip)] bg-accent-frost/[0.13] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#9bd0f0] uppercase">
          {copy.badgeLabel}
        </span>
      </div>

      <div className="space-y-1.5 text-xs leading-relaxed text-ink-secondary">
        {paragraphs.map((paragraph, pIndex) => (
          <p key={pIndex}>
            {paragraph.segments.map((segment, sIndex) => {
              if (segment.kind === "text") {
                return <span key={sIndex}>{segment.text}</span>;
              }

              const canDrill =
                segment.resolvable && segment.keywordId !== currentKeyword.id;
              if (canDrill) {
                return (
                  <button
                    key={sIndex}
                    type="button"
                    data-testid={`ingame-keyword-ref-${segment.keywordId}`}
                    aria-label={`${copy.inspectTermAriaPrefix}: ${segment.label}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      handleDrillInto(segment.keywordId);
                    }}
                    className="inline cursor-pointer rounded-[var(--radius-chip)] border-b border-dotted border-accent-brass/75 font-medium text-accent-brass-bright transition-colors hover:bg-accent-brass/[0.15] hover:text-ink-primary"
                  >
                    {segment.label}
                  </button>
                );
              }

              return (
                <span key={sIndex} className="font-medium text-ink-primary">
                  {segment.label}
                </span>
              );
            })}
          </p>
        ))}
      </div>

      {hasDrillableReference && !isDrilledDown && (
        <p className="border-t border-border-hairline pt-1.5 text-[11px] text-ink-muted">
          {copy.drillDownHint}
        </p>
      )}

      {!isDrilledDown && extraContent && (
        <div className="border-t border-border-hairline pt-1.5 text-xs text-ink-secondary">
          {extraContent}
        </div>
      )}
    </div>
  );
}

export interface IngameKeywordBadgeProps {
  /** Resolve by internal combo `MechanicTag` (e.g. "Freeze", "ArmourBreak"). */
  readonly mechanic?: MechanicTag;
  /** Resolve by skill/support tag (e.g. "cold", "shapeshift", "melee", "area"). */
  readonly tag?: string;
  /** Resolve directly by canonical PoE 2 keyword ID (e.g. "LineageSupports"). */
  readonly keywordId?: string;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly children: ReactNode;
  readonly tone?: InfoTriggerTone;
  readonly className?: string;
  readonly preferredPlacement?: TooltipPlacement;
  readonly extraContent?: ReactNode;
  readonly dataTestId?: string;
  readonly defaultOpen?: boolean;
}

/**
 * Wraps a mechanic badge or skill tag in an accessible PoE 2 ingame keyword
 * tooltip using the Class 4 flat, borderless `InfoTrigger` signature with click
 * drill-down into referenced terms. Falls back cleanly to a plain `<span>` if
 * no keyword exists.
 */
export function IngameKeywordBadge({
  mechanic,
  tag,
  keywordId,
  locale,
  messages,
  children,
  tone = "neutral",
  className = "",
  preferredPlacement = "top",
  extraContent,
  dataTestId,
  defaultOpen = false,
}: IngameKeywordBadgeProps) {
  const entry =
    (mechanic
      ? lookupMechanicKeyword(mechanic, INGAME_KEYWORD_INDEX, locale)
      : undefined) ??
    (tag
      ? lookupSkillTagKeyword(tag, INGAME_KEYWORD_INDEX, locale)
      : undefined) ??
    (keywordId
      ? lookupIngameKeywordById(keywordId, INGAME_KEYWORD_INDEX, locale)
      : undefined);

  if (!entry) {
    return (
      <span
        className={`inline-flex items-center rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.05] px-1.5 py-0.5 text-xs font-medium text-ink-secondary ${className}`.trim()}
        data-testid={dataTestId}
      >
        {children}
      </span>
    );
  }

  return (
    <InfoTrigger
      tone={tone}
      tooltipInteractive
      dataTestId={dataTestId ?? `ingame-keyword-trigger-${entry.id}`}
      tooltipTestId={`ingame-keyword-tooltip-${entry.id}`}
      tooltipClassName="w-80"
      tooltipPlacement={preferredPlacement}
      defaultOpen={defaultOpen}
      aria-label={`${messages.keywordTooltip.explainAriaPrefix}: ${entry.term}`}
      className={className}
      tooltipContent={
        <IngameKeywordTooltipCard
          rootKeyword={entry}
          locale={locale}
          messages={messages}
          extraContent={extraContent}
        />
      }
    >
      {children}
    </InfoTrigger>
  );
}

export interface IngameKeywordTextProps {
  readonly text: string;
  readonly locale: SupportedLocale;
  /**
   * Language `text` is written in, if it differs from the UI `locale` (e.g.
   * English passive stats in the German UI). Explanations stay in `locale`.
   */
  readonly textLocale?: SupportedLocale;
  readonly messages: UiMessages;
  readonly preferredPlacement?: TooltipPlacement;
  readonly tone?: InfoTriggerTone;
}

/** One term inside a text, with its explanation. Plain text if the glossary does not know it. */
export function IngameKeywordTerm({
  keywordId,
  locale,
  messages,
  preferredPlacement = "top",
  tone = "brass",
  children,
}: Omit<IngameKeywordTextProps, "text" | "textLocale"> & {
  readonly keywordId: string;
  readonly children: ReactNode;
}) {
  const entry = lookupIngameKeywordById(keywordId, INGAME_KEYWORD_INDEX, locale);
  if (!entry) return children;
  return (
    <InfoTrigger
      inline
      tone={tone}
      tooltipInteractive
      dataTestId={`inline-keyword-trigger-${entry.id}`}
      tooltipTestId={`ingame-keyword-tooltip-${entry.id}`}
      tooltipClassName="w-80"
      tooltipPlacement={preferredPlacement}
      aria-label={`${messages.keywordTooltip.explainAriaPrefix}: ${entry.term}`}
      tooltipContent={
        <IngameKeywordTooltipCard rootKeyword={entry} locale={locale} messages={messages} />
      }
    >
      {children}
    </InfoTrigger>
  );
}

/**
 * Renders localized prose (support descriptions, dynamic effect conditions,
 * curated notes) with recognized PoE 2 combat states and mechanics wrapped in
 * seamless inline Class 4 `InfoTrigger` popovers. Falls back to plain text when
 * no terms match.
 */
export function IngameKeywordText({
  text,
  locale,
  textLocale = locale,
  messages,
  preferredPlacement = "top",
  tone = "brass",
}: IngameKeywordTextProps) {
  const segments = segmentInlineIngameKeywords(
    text,
    textLocale,
    INGAME_KEYWORD_INDEX,
  );

  if (segments.length === 0) {
    return null;
  }

  if (segments.length === 1 && segments[0]?.kind === "text") {
    return <>{text}</>;
  }

  return (
    <>
      {segments.map((segment, index) => {
        if (segment.kind === "text") {
          return <Fragment key={index}>{segment.text}</Fragment>;
        }

        return (
          <IngameKeywordTerm
            key={`${segment.keywordId}-${index}`}
            keywordId={segment.keywordId}
            locale={locale}
            messages={messages}
            preferredPlacement={preferredPlacement}
            tone={tone}
          >
            {segment.text}
          </IngameKeywordTerm>
        );
      })}
    </>
  );
}
