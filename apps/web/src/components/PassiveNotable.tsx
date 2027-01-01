import {
  getDisplayName,
  getGemSocketMonogram,
  type CuratedPassiveNotes,
  type PassiveNode,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { ReactNode } from "react";
import { getAscendancyCopy } from "../i18n/ascendancy";
import { getUiMessages } from "../i18n/messages";
import { DAMAGE_GAIN_COPY } from "../i18n/passive-planner";
import { resolvePassiveIconUrl } from "../passive-icons";
import { GameText } from "./GameText";
import { InfoTooltip, type TooltipSelection } from "./InfoTooltip";
import { Callout, InfoTrigger, StatusBadge } from "./ui";
import { useImageLoadState } from "./useImageLoadState";

export type PassiveIconSize = "xs" | "sm" | "md" | "lg";
export type PassiveConditionTone = "met" | "situational" | "missing";

export interface PassiveNotableInfo {
  /** Already resolved for the character class (`resolvePassiveNodeForClass`). */
  readonly node: PassiveNode;
  /** Translated sentence answering "Why does this fit?". */
  readonly reason?: string;
  /**
   * `met` / `situational`: short condition name, shown after a state label
   * ("Condition met: Wolf form"). `missing`: a full sentence that stands alone
   * ("You would need a Totem in your build").
   */
  readonly condition?: {
    readonly tone: PassiveConditionTone;
    readonly text: string;
  };
  /** Full sentences on states of the enemy that the benefit depends on. */
  readonly enemyStates?: readonly string[];
  /** Only for the tooltip: what the increased damage adds at most, one sentence per result. */
  readonly damageGains?: readonly string[];
  /** Indexes into `node.stats` that are drawbacks for this build. */
  readonly drawbackStatIndexes?: readonly number[];
  /** Written by hand for passives that change a rule. */
  readonly notes?: CuratedPassiveNotes;
}

const ICON_SIZES: Readonly<
  Record<PassiveIconSize, { readonly px: number; readonly className: string }>
> = {
  xs: { px: 18, className: "h-[18px] w-[18px] text-[7px]" },
  sm: { px: 24, className: "h-6 w-6 text-[9px]" },
  md: { px: 40, className: "h-10 w-10 text-xs" },
  lg: { px: 44, className: "h-11 w-11 text-sm" },
};

export interface PassiveIconProps {
  readonly node: PassiveNode;
  readonly size: PassiveIconSize;
  readonly dimmed?: boolean;
}

/**
 * Round passive artwork in a fixed-size frame. Initials stay visible while the
 * icon loads and whenever it is missing. Purely decorative: always show the
 * node's name next to it.
 */
export function PassiveIcon({ node, size, dimmed = false }: PassiveIconProps) {
  const { status, imageProps } = useImageLoadState(
    resolvePassiveIconUrl(node.iconFile),
  );
  const isLoaded = status === "loaded";
  const { px, className } = ICON_SIZES[size];
  const frameClass =
    node.kind === "keystone"
      ? "border-[3px] border-double border-accent-brass-bright"
      : "border border-border-brass";

  return (
    <span
      aria-hidden="true"
      data-testid="passive-icon"
      data-icon-state={status}
      data-kind={node.kind}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-inset font-semibold text-ink-secondary ${className} ${frameClass} ${
        dimmed ? "opacity-50 grayscale" : ""
      }`.trim()}
    >
      {!isLoaded && (
        <span data-testid="passive-icon-monogram" className="select-none">
          {getGemSocketMonogram(node.name)}
        </span>
      )}
      {status !== "fallback" && (
        <img
          {...imageProps}
          alt=""
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          draggable={false}
          className={`pointer-events-none absolute inset-0 h-full w-full rounded-full object-cover transition-opacity duration-150 ${
            isLoaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </span>
  );
}

const CONDITION_STYLES: Readonly<
  Record<
    PassiveConditionTone,
    { readonly glyph: string; readonly className: string }
  >
> = {
  met: { glyph: "✓", className: "text-accent-jade" },
  situational: { glyph: "◐", className: "text-accent-brass-bright" },
  missing: { glyph: "✕", className: "text-[#f09b95]" },
};

export interface PassiveNotableCardProps {
  readonly info: PassiveNotableInfo;
  readonly locale: SupportedLocale;
}

const NOTABLE_TOOLTIP_CLASSES =
  "w-80 max-h-[calc(100dvh-24px)] overflow-y-auto";

/** The benefit fits the build, but only works once the enemy is e.g. frozen. */
export function PassiveEnemyStates({ texts }: { readonly texts: readonly string[] }) {
  const { glyph, className } = CONDITION_STYLES.situational;
  return texts.map((text) => (
    <p
      key={text}
      data-testid="passive-enemy-state"
      className={`text-xs leading-relaxed ${className}`}
    >
      <span aria-hidden="true">{glyph} </span>
      {text}
    </p>
  ));
}

export function LabelledText({
  label,
  text,
  isDrawback = false,
}: {
  readonly label: string;
  readonly text: string;
  readonly isDrawback?: boolean;
}) {
  return (
    <p className={isDrawback ? "text-xs text-[#f09b95]" : "text-xs"}>
      <span className="font-semibold">{label}:</span> {text}
    </p>
  );
}

const NOTE_KINDS = ["fitsWhen", "needs", "drawback"] as const;

/** When the passive pays off, what it needs, and its price. */
export function PassiveNoteText({
  notes,
  kinds = NOTE_KINDS,
  locale,
}: {
  readonly notes: CuratedPassiveNotes | undefined;
  readonly kinds?: readonly (typeof NOTE_KINDS)[number][];
  readonly locale: SupportedLocale;
}) {
  const copy = getAscendancyCopy(locale);
  return kinds.map((kind) => {
    const text = notes?.[kind];
    return (
      text && (
        <LabelledText
          key={kind}
          label={copy[kind]}
          text={text[locale] ?? text.en}
          isDrawback={kind === "drawback"}
        />
      )
    );
  });
}

/** Tooltip content; usable standalone, e.g. for targets in an SVG route plan. */
export function PassiveNotableCard({ info, locale }: PassiveNotableCardProps) {
  const {
    node,
    reason,
    condition,
    enemyStates = [],
    damageGains = [],
    drawbackStatIndexes = [],
    notes,
  } = info;
  const copy = getUiMessages(locale).passiveNotable;
  const displayName = getDisplayName(node, locale);
  const conditionLabel =
    condition &&
    {
      met: copy.conditionMet,
      situational: copy.conditionSituational,
      missing: copy.conditionMissing,
    }[condition.tone];

  return (
    <div data-testid={`passive-notable-card-${node.id}`} className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <PassiveIcon node={node} size="lg" />
        <div className="min-w-0">
          <div className="font-display text-sm font-semibold leading-snug tracking-[0.02em] text-accent-brass-bright">
            {displayName}
          </div>
          {displayName !== node.name && (
            <div lang="en" className="text-[11px] text-ink-muted">
              {node.name}
            </div>
          )}
          {node.kind === "keystone" && (
            <StatusBadge variant="meta" items={[copy.keystoneLabel]} />
          )}
        </div>
      </div>

      <ul className="space-y-1 text-xs leading-relaxed text-ink-primary">
        {node.stats.map((stat, index) => {
          const isDrawback = drawbackStatIndexes.includes(index);
          return (
            <li
              key={index}
              data-drawback={isDrawback || undefined}
              className={isDrawback ? "text-[#f09b95]" : undefined}
            >
              {isDrawback && (
                <span className="font-semibold">{copy.drawbackLabel}: </span>
              )}
              {/* Stats are only available in English so far (#207). */}
              <span lang="en">
                <GameText
                  text={stat}
                  locale={locale}
                  tone={isDrawback ? "crimson" : "brass"}
                />
              </span>
            </li>
          );
        })}
      </ul>

      {reason && (
        <Callout tone="brass" title={copy.reasonHeading}>
          {reason}
        </Callout>
      )}

      {condition && (
        <p
          data-condition={condition.tone}
          className={`text-xs leading-relaxed ${CONDITION_STYLES[condition.tone].className}`}
        >
          <span aria-hidden="true">
            {CONDITION_STYLES[condition.tone].glyph}{" "}
          </span>
          <span
            className={condition.tone === "missing" ? "sr-only" : "font-semibold"}
          >
            {conditionLabel}:{" "}
          </span>
          {condition.text}
        </p>
      )}

      {notes && (
        <div data-testid="passive-notes" className="space-y-1.5 leading-relaxed text-ink-secondary">
          <PassiveNoteText notes={notes} locale={locale} />
        </div>
      )}

      <PassiveEnemyStates texts={enemyStates} />

      {damageGains.length > 0 && (
        <Callout
          tone="frost"
          title={DAMAGE_GAIN_COPY[locale].title}
          dataTestId="passive-damage-gains"
        >
          <div className="space-y-1.5">
            {damageGains.map((text) => (
              <p key={text}>{text}</p>
            ))}
            <p className="text-ink-muted">{DAMAGE_GAIN_COPY[locale].note}</p>
          </div>
        </Callout>
      )}
    </div>
  );
}

export interface PassiveNotableMarkerProps {
  readonly info: PassiveNotableInfo;
  readonly locale: SupportedLocale;
  /** Replaces the visible content for screen readers, so it must include the name. */
  readonly ariaLabel: string;
  readonly dataTestId?: string;
  readonly className?: string;
  readonly selection?: TooltipSelection;
  readonly children: ReactNode;
}

/** Free-form trigger with the notable tooltip, e.g. for stops in the route plan. */
export function PassiveNotableMarker({
  info,
  locale,
  children,
  ...trigger
}: PassiveNotableMarkerProps) {
  return (
    <InfoTooltip
      {...trigger}
      interactive
      tooltipTestId={`passive-notable-tooltip-${info.node.id}`}
      tooltipClassName={NOTABLE_TOOLTIP_CLASSES}
      content={<PassiveNotableCard info={info} locale={locale} />}
    >
      {children}
    </InfoTooltip>
  );
}

export interface PassiveNotableGroupMarkerProps
  extends Omit<PassiveNotableMarkerProps, "info"> {
  readonly title: string;
  readonly entries: readonly {
    readonly info: PassiveNotableInfo;
    /** Short line above the notable, e.g. its position in the route. */
    readonly note: string;
  }[];
}

/** One trigger for several notables. Its tooltip shows them all, without the reasons and gains. */
export function PassiveNotableGroupMarker({
  title,
  entries,
  locale,
  children,
  ...trigger
}: PassiveNotableGroupMarkerProps) {
  return (
    <InfoTooltip
      {...trigger}
      interactive
      tooltipTestId="passive-notable-group-tooltip"
      tooltipClassName={NOTABLE_TOOLTIP_CLASSES}
      content={
        <div className="space-y-3">
          <p className="text-xs font-semibold text-ink-primary">{title}</p>
          {entries.map(({ info, note }) => (
            <div
              key={info.node.id}
              className="space-y-1.5 border-t border-border-card pt-2.5"
            >
              <p className="text-[11px] text-ink-secondary">{note}</p>
              <PassiveNotableCard
                info={{ ...info, reason: undefined, damageGains: undefined }}
                locale={locale}
              />
            </div>
          ))}
        </div>
      }
    >
      {children}
    </InfoTooltip>
  );
}

export interface PassiveNotableBadgeProps {
  readonly info: PassiveNotableInfo;
  readonly locale: SupportedLocale;
  /** Defaults to `md`, or `sm` when `inline`. */
  readonly size?: PassiveIconSize;
  /** Flows inside a sentence instead of standing alone as a chip. */
  readonly inline?: boolean;
  /** Lets a click select the notable as well, e.g. to show it on the map. */
  readonly selection?: TooltipSelection;
}

/** Icon + name + tooltip. The standard way to mention a notable anywhere. */
export function PassiveNotableBadge({
  info,
  locale,
  inline = false,
  size = inline ? "sm" : "md",
  selection,
}: PassiveNotableBadgeProps) {
  const { node } = info;
  return (
    <InfoTrigger
      inline={inline}
      leading={<PassiveIcon node={node} size={size} />}
      dataTestId={`passive-notable-trigger-${node.id}`}
      tooltipTestId={`passive-notable-tooltip-${node.id}`}
      tooltipInteractive
      tooltipSelection={selection}
      tooltipClassName={NOTABLE_TOOLTIP_CLASSES}
      tooltipContent={<PassiveNotableCard info={info} locale={locale} />}
    >
      {getDisplayName(node, locale)}
    </InfoTrigger>
  );
}
