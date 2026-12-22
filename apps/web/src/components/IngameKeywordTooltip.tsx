import {
  buildIngameKeywordIndex,
  lookupIngameKeywordById,
  lookupMechanicKeyword,
  lookupSkillTagKeyword,
  parseIngameKeywordParagraphs,
  type IngameKeywordEntry,
  type MechanicTag,
  type ResolvedIngameKeyword,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useState, type ReactNode } from "react";
import { POE2_KEYWORDS } from "virtual:poe2-keywords";
import type { UiMessages } from "../i18n/messages";
import { InfoTooltip, type TooltipPlacement } from "./InfoTooltip";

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
 * keywords.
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
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
          <button
            type="button"
            data-testid="ingame-keyword-back-button"
            onClick={(event) => {
              event.stopPropagation();
              handleBack();
            }}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-amber-200 transition hover:bg-slate-800 hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
          >
            <span aria-hidden="true">←</span>
            <span>{previousKeyword?.term ?? copy.backButtonLabel}</span>
          </button>
          <span className="truncate font-mono text-[11px] text-slate-400">
            {rootKeyword.term}
            {historyStack.length > 2 ? " › …" : ""} › {currentKeyword.term}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="text-sm font-semibold leading-snug text-slate-50">
          {currentKeyword.term}
        </span>
        <span className="shrink-0 rounded border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-cyan-200">
          {copy.badgeLabel}
        </span>
      </div>

      <div className="space-y-1.5 text-xs leading-relaxed text-slate-200">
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
                    className="inline cursor-pointer rounded-sm font-medium text-amber-200 underline decoration-dotted decoration-amber-300/75 underline-offset-2 transition hover:bg-amber-500/15 hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
                  >
                    {segment.label}
                  </button>
                );
              }

              return (
                <span key={sIndex} className="font-medium text-amber-200/90">
                  {segment.label}
                </span>
              );
            })}
          </p>
        ))}
      </div>

      {hasDrillableReference && !isDrilledDown && (
        <p className="border-t border-slate-800/80 pt-1.5 text-[11px] text-slate-400">
          {copy.drillDownHint}
        </p>
      )}

      {!isDrilledDown && extraContent && (
        <div className="border-t border-slate-800 pt-1.5 text-xs text-slate-300">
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
  readonly className?: string;
  readonly preferredPlacement?: TooltipPlacement;
  readonly extraContent?: ReactNode;
  readonly dataTestId?: string;
  readonly defaultOpen?: boolean;
}

/**
 * Wraps a mechanic badge or skill tag in an accessible PoE 2 ingame keyword
 * tooltip with a subtle dotted underline cue and click drill-down into
 * referenced terms. Falls back cleanly to a plain `<span>` if no keyword exists.
 */
export function IngameKeywordBadge({
  mechanic,
  tag,
  keywordId,
  locale,
  messages,
  children,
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
    (tag ? lookupSkillTagKeyword(tag, INGAME_KEYWORD_INDEX, locale) : undefined) ??
    (keywordId
      ? lookupIngameKeywordById(keywordId, INGAME_KEYWORD_INDEX, locale)
      : undefined);

  if (!entry) {
    return (
      <span className={className} data-testid={dataTestId}>
        {children}
      </span>
    );
  }

  return (
    <InfoTooltip
      interactive
      dataTestId={dataTestId ?? `ingame-keyword-trigger-${entry.id}`}
      tooltipTestId={`ingame-keyword-tooltip-${entry.id}`}
      tooltipClassName="w-80"
      preferredPlacement={preferredPlacement}
      defaultOpen={defaultOpen}
      ariaLabel={`${messages.keywordTooltip.explainAriaPrefix}: ${entry.term}`}
      className={`inline-flex items-center underline decoration-dotted decoration-current/55 underline-offset-2 transition hover:brightness-110 ${className}`}
      content={
        <IngameKeywordTooltipCard
          rootKeyword={entry}
          locale={locale}
          messages={messages}
          extraContent={extraContent}
        />
      }
    >
      {children}
    </InfoTooltip>
  );
}
