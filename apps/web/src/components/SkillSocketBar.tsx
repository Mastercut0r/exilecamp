import {
  getGemSocketColorLabel,
  getGemSocketMonogram,
  getGemSocketVisualProfile,
  MAX_SUPPORT_SOCKETS,
  resolveLocalizedText,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useId, useState, type ReactNode } from "react";
import type { UiMessages } from "../i18n/messages";
import { GEM_COLOR_THEMES, GemIconOrb } from "./GemIconOrb";

export type SkillSocketBarDensity = "macro" | "comparison" | "workbench";
export type SkillSocketBarLayout = "stacked" | "inline";

export interface SkillSocketBarProps {
  readonly skill: SkillDefinition | undefined;
  readonly skillDisplayName: string;
  readonly supportIds: readonly string[];
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  /** Number of available support sockets in the capsule (defaults to 5). */
  readonly socketCount?: number;
  readonly density?: SkillSocketBarDensity;
  /**
   * Controls where support labels and optional secondaryContent sit relative to the capsule.
   * - "stacked": tags render below the capsule (default; ideal for narrow cards).
   * - "inline": on lg+ screens, tags & secondaryContent sit cleanly to the right of the capsule.
   */
  readonly layout?: SkillSocketBarLayout;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onEmptySocketClick?: () => void;
  readonly onRemoveSupport?: (supportId: string) => void;
  readonly showSupportLabels?: boolean;
  readonly emptyHint?: string;
  /** Optional secondary tag/summary strip rendered beneath the support labels in the same panel. */
  readonly secondaryContent?: ReactNode;
  /**
   * Optional external highlight filter (e.g. when hovering an axis on the Radar Chart).
   * When provided, matching supports glow/lift like mouse-over and non-matching supports dim slightly.
   */
  readonly highlightedSupportIds?: ReadonlySet<string>;
}

function getTooltipAlignmentClass(index: number, total: number): string {
  if (index <= 0) return "left-0";
  if (index >= total - 1) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

export interface FilledSupportSocketProps {
  readonly socketIndex?: number;
  readonly supportId: string;
  readonly support: SupportDefinition | undefined;
  readonly tooltipId: string;
  readonly alignmentClass: string;
  readonly supportSizeClass: string;
  readonly exceedsLimit: boolean;
  readonly isTooltipOpen: boolean;
  readonly isHighlighted: boolean;
  readonly hasExternalHighlight: boolean;
  readonly isExternallyHighlighted: boolean;
  readonly isExternallyDimmed: boolean;
  readonly locale: SupportedLocale;
  readonly copy: UiMessages["socketBar"];
  readonly onActivateTooltip: () => void;
  readonly onDeactivateTooltip: () => void;
  readonly onRemoveSupport?: (supportId: string) => void;
}

export function FilledSupportSocket({
  socketIndex,
  supportId,
  support,
  tooltipId,
  alignmentClass,
  supportSizeClass,
  exceedsLimit,
  isTooltipOpen,
  isHighlighted,
  hasExternalHighlight,
  isExternallyHighlighted,
  isExternallyDimmed,
  locale,
  copy,
  onActivateTooltip,
  onDeactivateTooltip,
  onRemoveSupport,
}: FilledSupportSocketProps) {
  const supportName = support
    ? (resolveLocalizedText(support.localizedName, locale) ?? support.name)
    : supportId;
  const profile = getGemSocketVisualProfile(support);
  const theme = GEM_COLOR_THEMES[profile.color];
  const monogram = getGemSocketMonogram(supportName);
  const colorLabel = getGemSocketColorLabel(profile.color, locale);
  const manaPercent = support ? 100 + support.manaMultiplier : 100;
  const isRemovable = Boolean(onRemoveSupport);
  const feelSummary = support?.feelSummary
    ? resolveLocalizedText(support.feelSummary, locale)
    : undefined;

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      onMouseEnter={onActivateTooltip}
      onMouseLeave={onDeactivateTooltip}
    >
      <button
        type="button"
        data-testid="support-socket-filled"
        data-socket-state="filled"
        data-socket-index={socketIndex}
        data-socket-removable={isRemovable ? "true" : "false"}
        data-socket-color={profile.color}
        data-socket-lineage={profile.isLineage ? "true" : "false"}
        data-radar-highlighted={
          hasExternalHighlight
            ? isExternallyHighlighted
              ? "true"
              : "false"
            : undefined
        }
        aria-label={
          isRemovable
            ? `${copy.removeSupportAriaPrefix} ${supportName} (${colorLabel})`
            : `${supportName} (${colorLabel})`
        }
        aria-describedby={isTooltipOpen ? tooltipId : undefined}
        onClick={
          onRemoveSupport
            ? (event) => {
                event.stopPropagation();
                onDeactivateTooltip();
                onRemoveSupport(supportId);
              }
            : undefined
        }
        onFocus={onActivateTooltip}
        onBlur={onDeactivateTooltip}
        className={`group relative flex items-center justify-center rounded-full border-2 bg-slate-950 transition focus:outline-none focus:ring-2 ${
          isRemovable
            ? "cursor-pointer hover:border-rose-400/90 focus:ring-rose-300"
            : "focus:ring-amber-300"
        } ${supportSizeClass} ${
          exceedsLimit
            ? "border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.6)]"
            : profile.isLineage
              ? "border-fuchsia-300 ring-1 ring-amber-300/70 shadow-[0_0_12px_rgba(217,70,239,0.5)]"
              : theme.bezelRingClass
        } ${
          isExternallyHighlighted
            ? "scale-110 ring-2 ring-amber-300/90 shadow-[0_0_16px_rgba(251,191,36,0.55)]"
            : isHighlighted
              ? "scale-110"
              : "hover:scale-105"
        } ${isExternallyDimmed ? "opacity-35" : "opacity-100"}`}
      >
        <GemIconOrb
          iconPath={support?.iconPath}
          name={supportName}
          color={profile.color}
          monogram={monogram}
        />

        {isRemovable && (
          <span
            aria-hidden="true"
            data-testid="support-socket-remove-overlay"
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-rose-950/75 text-sm font-bold text-rose-100 opacity-0 ring-1 ring-inset ring-rose-400/75 backdrop-blur-[1px] transition-opacity group-hover:opacity-100 group-focus:opacity-100 group-focus-visible:opacity-100"
          >
            ✕
          </span>
        )}

        {profile.isLineage && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-amber-300 bg-fuchsia-950 text-[8px] text-amber-200 shadow"
          >
            ✦
          </span>
        )}
      </button>

      {isTooltipOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none absolute bottom-full z-40 mb-2.5 w-72 rounded-xl border border-amber-400/40 bg-slate-950/95 p-3.5 text-left shadow-2xl shadow-black/85 backdrop-blur-sm ${alignmentClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-sm font-semibold text-slate-50">
              {supportName}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 text-xs font-medium ${theme.badgeClass}`}
            >
              {colorLabel}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            {support && support.tier > 0 && (
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-200">
                {copy.tierPrefix} {support.tier}
              </span>
            )}
            {profile.isLineage && (
              <span className="rounded border border-fuchsia-400/45 bg-fuchsia-500/15 px-1.5 py-0.5 font-medium text-fuchsia-200">
                ✦ {copy.lineageBadge}
              </span>
            )}
            {support && (
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-amber-200">
                {manaPercent}% {copy.manaCostSuffix}
              </span>
            )}
            {exceedsLimit && (
              <span className="rounded border border-amber-500/50 bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-200">
                {copy.overLimitBadge}
              </span>
            )}
          </div>

          {support?.description ? (
            <p className="mt-2 text-xs leading-relaxed text-slate-200">
              {support.description}
            </p>
          ) : (
            <p className="mt-1.5 text-xs italic text-slate-300">
              {copy.unknownSupportLabel}
            </p>
          )}

          {feelSummary && (
            <p className="mt-1.5 border-t border-slate-800 pt-1.5 text-xs text-emerald-200">
              {feelSummary}
            </p>
          )}

          {isRemovable && (
            <div
              data-testid="support-socket-remove-hint"
              className="mt-2 flex items-center gap-1.5 border-t border-rose-500/25 pt-1.5 text-xs font-medium text-rose-300"
            >
              <span aria-hidden="true">✕</span>
              <span>{copy.removeSupportClickHint}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SkillSocketBar({
  skill,
  skillDisplayName,
  supportIds,
  supportsById,
  socketCount = MAX_SUPPORT_SOCKETS,
  density = "macro",
  layout = "stacked",
  locale,
  messages,
  onEmptySocketClick,
  onRemoveSupport,
  showSupportLabels = true,
  emptyHint,
  secondaryContent,
  highlightedSupportIds,
}: SkillSocketBarProps) {
  const patternId = useId();
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const hasExternalHighlight = highlightedSupportIds !== undefined;

  const copy = messages.socketBar;
  const normalizedSocketCount = Math.max(1, socketCount);
  const totalSlotCount = Math.max(
    MAX_SUPPORT_SOCKETS,
    normalizedSocketCount,
    supportIds.length,
  );

  const skillProfile = getGemSocketVisualProfile(skill);
  const skillTheme = GEM_COLOR_THEMES[skillProfile.color];
  const skillMonogram = getGemSocketMonogram(skillDisplayName);
  const skillColorLabel = getGemSocketColorLabel(skillProfile.color, locale);

  const skillSizeClass =
    density === "comparison"
      ? "h-9 w-9 sm:h-11 sm:w-11 text-xs"
      : density === "workbench"
        ? "h-10 w-10 sm:h-[54px] sm:w-[54px] text-sm"
        : "h-10 w-10 sm:h-12 sm:w-12 text-xs";

  const supportSizeClass =
    density === "comparison"
      ? "h-8 w-8 sm:h-[40px] sm:w-[40px] text-xs"
      : density === "workbench"
        ? "h-8 w-8 sm:h-12 sm:w-12 text-xs"
        : "h-8 w-8 sm:h-[44px] sm:w-[44px] text-xs";

  const railPaddingClass =
    density === "comparison"
      ? "gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-2.5 sm:py-1.5"
      : density === "workbench"
        ? "gap-2 px-2 py-1.5 sm:gap-3 sm:px-3 sm:py-2"
        : "gap-1.5 px-2 py-1.5 sm:gap-2.5 sm:px-2.5 sm:py-2";

  const troughPaddingClass =
    density === "comparison"
      ? "gap-1 px-1.5 py-1 sm:gap-1.5 sm:px-2 sm:py-1"
      : density === "workbench"
        ? "gap-1.5 px-2 py-1 sm:gap-3 sm:px-3.5 sm:py-1.5"
        : "gap-1.5 px-2 py-1 sm:gap-2 sm:px-2.5 sm:py-1.5";

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      setActiveTooltip(null);
      setHighlightedIndex(null);
    }
  }

  const isInlineLayout = layout === "inline";
  const hasLabelsContent =
    showSupportLabels && (supportIds.length > 0 || Boolean(emptyHint));
  const hasSidePanelContent = hasLabelsContent || Boolean(secondaryContent);

  return (
    <div
      className={
        isInlineLayout
          ? "flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5"
          : "space-y-2"
      }
      data-testid="skill-socket-bar"
      data-density={density}
      data-layout={layout}
      onKeyDown={handleKeyDown}
    >
      {/* PoE-2-style recessed socket capsule container */}
      <div
        role="group"
        aria-label={`${copy.regionAriaPrefix} ${skillDisplayName}`}
        className={`relative inline-flex w-fit max-w-full shrink-0 items-center rounded-full border border-amber-500/35 bg-gradient-to-b from-[#171411] via-[#0d0e13] to-[#08090d] shadow-[inset_0_3px_12px_rgba(0,0,0,0.92),0_1px_0_rgba(245,158,11,0.14)] ${railPaddingClass}`}
      >
        {/* Subtle carved PoE-2 diamond lattice filigree backdrop */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden rounded-full opacity-90"
        >
          <defs>
            <pattern
              id={patternId}
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 10 0 L 20 10 L 10 20 L 0 10 Z"
                fill="none"
                stroke="rgba(217, 174, 102, 0.14)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>

        {/* Left: Active Skill Socket with ornate golden collar */}
        <div
          className="relative z-10 shrink-0"
          onMouseEnter={() => setActiveTooltip("skill")}
          onMouseLeave={() =>
            setActiveTooltip((prev) => (prev === "skill" ? null : prev))
          }
        >
          <button
            type="button"
            data-testid="skill-socket-node"
            data-socket-color={skillProfile.color}
            aria-label={`${copy.activeSkillBadge}: ${skillDisplayName} (${skillColorLabel})`}
            aria-describedby={
              activeTooltip === "skill" ? `${patternId}-tip-skill` : undefined
            }
            onFocus={() => setActiveTooltip("skill")}
            onBlur={() =>
              setActiveTooltip((prev) => (prev === "skill" ? null : prev))
            }
            className={`group relative flex items-center justify-center rounded-full border-2 border-amber-300/85 bg-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.32),inset_0_0_6px_rgba(0,0,0,0.9)] transition hover:scale-105 hover:border-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 ${skillSizeClass}`}
          >
            {/* Subtle 4-point ornate gold collar pips like PoE 2 active skill socket */}
            <svg
              aria-hidden="true"
              viewBox="0 0 48 48"
              className="pointer-events-none absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)]"
            >
              <polygon points="24,0 27,4 24,7 21,4" fill="#fbbf24" opacity="0.9" />
              <polygon points="24,48 27,44 24,41 21,44" fill="#fbbf24" opacity="0.9" />
              <polygon points="0,24 4,21 7,24 4,27" fill="#fbbf24" opacity="0.9" />
              <polygon points="48,24 44,21 41,24 44,27" fill="#fbbf24" opacity="0.9" />
            </svg>

            <GemIconOrb
              iconPath={skill?.iconPath}
              name={skillDisplayName}
              color={skillProfile.color}
              monogram={skillMonogram}
            />
          </button>

          {activeTooltip === "skill" && (
            <div
              id={`${patternId}-tip-skill`}
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-0 z-40 mb-2.5 w-72 rounded-xl border border-amber-400/45 bg-slate-950/95 p-3.5 text-left shadow-2xl shadow-black/80 backdrop-blur-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-amber-100">
                  {skillDisplayName}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-xs font-medium ${skillTheme.badgeClass}`}
                >
                  {skillColorLabel}
                </span>
              </div>
              {skill && (
                <>
                  <div className="mt-1 text-xs uppercase tracking-wider text-slate-300">
                    {copy.activeSkillBadge} · {skill.gemType}
                  </div>
                  {skill.description.length > 0 && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {skill.description}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Sculpted inner trough holding fixed-position circular support sockets */}
        <div
          data-testid="skill-socket-trough"
          style={{
            gridTemplateColumns: `repeat(${totalSlotCount}, minmax(0, 1fr))`,
          }}
          className={`relative z-10 grid items-center justify-items-center rounded-full border border-amber-600/20 bg-black/45 shadow-[inset_0_3px_10px_rgba(0,0,0,0.9)] ${troughPaddingClass}`}
        >
          {Array.from({ length: totalSlotCount }, (_, index) => {
            const supportId = supportIds[index];
            const tooltipKey = `support-${index}`;
            const isTooltipOpen = activeTooltip === tooltipKey;
            const alignmentClass = getTooltipAlignmentClass(
              index,
              totalSlotCount,
            );

            if (!supportId) {
              if (index >= normalizedSocketCount) {
                const lockedTooltipKey = `locked-${index}`;
                const isLockedTooltipOpen = activeTooltip === lockedTooltipKey;

                return (
                  <div
                    key={`locked-socket-${index}`}
                    className="relative flex shrink-0 items-center justify-center"
                    onMouseEnter={() => setActiveTooltip(lockedTooltipKey)}
                    onMouseLeave={() =>
                      setActiveTooltip((prev) =>
                        prev === lockedTooltipKey ? null : prev,
                      )
                    }
                  >
                    <div
                      data-testid="support-socket-locked"
                      data-socket-state="locked"
                      data-socket-index={index}
                      aria-label={copy.lockedSocketLabel}
                      aria-disabled="true"
                      className={`flex shrink-0 items-center justify-center rounded-full border border-dashed border-slate-800/75 bg-[#05060a]/65 text-slate-700 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] ${supportSizeClass}`}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        fill="none"
                        className="h-3.5 w-3.5 opacity-60"
                      >
                        <rect
                          x="3.5"
                          y="7.25"
                          width="9"
                          height="6.25"
                          rx="1.5"
                          stroke="currentColor"
                          strokeWidth="1.25"
                        />
                        <path
                          d="M5.5 7.25V5.5a2.5 2.5 0 0 1 5 0v1.75"
                          stroke="currentColor"
                          strokeWidth="1.25"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>

                    {isLockedTooltipOpen && (
                      <div
                        role="tooltip"
                        className={`pointer-events-none absolute bottom-full z-40 mb-2 w-52 rounded-lg border border-slate-800 bg-slate-950/95 px-3 py-2 text-left shadow-xl shadow-black/75 ${alignmentClass}`}
                      >
                        <div className="text-xs font-medium text-slate-300">
                          {copy.lockedSocketLabel}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          {copy.lockedSocketHint}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              const emptyTooltipKey = `empty-${index}`;
              const isEmptyTooltipOpen = activeTooltip === emptyTooltipKey;

              if (onEmptySocketClick) {
                return (
                  <div
                    key={`empty-socket-${index}`}
                    className="relative flex shrink-0 items-center justify-center"
                    onMouseEnter={() => setActiveTooltip(emptyTooltipKey)}
                    onMouseLeave={() =>
                      setActiveTooltip((prev) =>
                        prev === emptyTooltipKey ? null : prev,
                      )
                    }
                  >
                    <button
                      type="button"
                      data-testid="support-socket-empty"
                      data-socket-state="empty"
                      data-socket-index={index}
                      aria-label={copy.emptySocketAria}
                      onClick={onEmptySocketClick}
                      onFocus={() => setActiveTooltip(emptyTooltipKey)}
                      onBlur={() =>
                        setActiveTooltip((prev) =>
                          prev === emptyTooltipKey ? null : prev,
                        )
                      }
                      className={`group flex items-center justify-center rounded-full border border-amber-700/55 bg-[#07090f] text-slate-500 shadow-[inset_0_3px_8px_rgba(0,0,0,0.95)] transition hover:scale-105 hover:border-amber-400/75 hover:bg-amber-950/35 hover:text-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 ${supportSizeClass}`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-[74%] w-[74%] items-center justify-center rounded-full border border-dashed border-slate-700/70 text-xs font-light transition group-hover:border-amber-400/60"
                      >
                        +
                      </span>
                    </button>

                    {isEmptyTooltipOpen && (
                      <div
                        role="tooltip"
                        className={`pointer-events-none absolute bottom-full z-40 mb-2 w-52 rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-left shadow-xl shadow-black/75 ${alignmentClass}`}
                      >
                        <div className="text-xs font-medium text-slate-100">
                          {copy.emptySocketLabel}
                        </div>
                        <div className="mt-0.5 text-xs text-amber-300">
                          {copy.emptySocketClickHint}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={`empty-socket-${index}`}
                  data-testid="support-socket-empty"
                  data-socket-state="empty"
                  data-socket-index={index}
                  aria-label={copy.emptySocketLabel}
                  title={copy.emptySocketLabel}
                  className={`flex shrink-0 items-center justify-center rounded-full border border-amber-700/55 bg-[#07090f] shadow-[inset_0_3px_8px_rgba(0,0,0,0.95)] ${supportSizeClass}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-[68%] w-[68%] rounded-full border border-amber-500/25 bg-black/55"
                  />
                </div>
              );
            }

            const support = supportsById.get(supportId);
            const exceedsLimit = index >= normalizedSocketCount;
            const isExternallyHighlighted =
              hasExternalHighlight && highlightedSupportIds.has(supportId);
            const isExternallyDimmed =
              hasExternalHighlight && !isExternallyHighlighted;
            const isHighlighted =
              highlightedIndex === index || isExternallyHighlighted;

            return (
              <FilledSupportSocket
                key={`filled-socket-${supportId}-${index}`}
                socketIndex={index}
                supportId={supportId}
                support={support}
                tooltipId={`${patternId}-tip-${index}`}
                alignmentClass={alignmentClass}
                supportSizeClass={supportSizeClass}
                exceedsLimit={exceedsLimit}
                isTooltipOpen={isTooltipOpen}
                isHighlighted={isHighlighted}
                hasExternalHighlight={hasExternalHighlight}
                isExternallyHighlighted={isExternallyHighlighted}
                isExternallyDimmed={isExternallyDimmed}
                locale={locale}
                copy={copy}
                onActivateTooltip={() => {
                  setActiveTooltip(tooltipKey);
                  setHighlightedIndex(index);
                }}
                onDeactivateTooltip={() => {
                  setActiveTooltip((prev) =>
                    prev === tooltipKey ? null : prev,
                  );
                  setHighlightedIndex((prev) => (prev === index ? null : prev));
                }}
                onRemoveSupport={onRemoveSupport}
              />
            );
          })}
        </div>
      </div>

      {/* Compact color-coded support label strip (+ optional secondary summary panel) */}
      {hasSidePanelContent && (
        <div
          data-testid="skill-socket-meta-panel"
          className={
            isInlineLayout
              ? "min-w-0 flex-1 space-y-2 lg:border-l lg:border-slate-800/80 lg:pl-5"
              : "space-y-2"
          }
        >
          {showSupportLabels &&
            (supportIds.length === 0 ? (
              emptyHint ? (
                <p className="px-1 text-xs italic text-slate-300">
                  {emptyHint}
                </p>
              ) : null
            ) : (
              <div
                className={
                  isInlineLayout
                    ? "flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-3"
                    : undefined
                }
              >
                {isInlineLayout && (
                  <span className="w-16 shrink-0 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {copy.supportsRowLabel}
                  </span>
                )}
                <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {supportIds.map((supportId, index) => {
                    const support = supportsById.get(supportId);
                    const supportName = support
                      ? (resolveLocalizedText(support.localizedName, locale) ??
                        support.name)
                      : supportId;
                    const profile = getGemSocketVisualProfile(support);
                    const theme = GEM_COLOR_THEMES[profile.color];
                    const manaPercent = support
                      ? 100 + support.manaMultiplier
                      : 100;
                    const exceedsLimit = index >= normalizedSocketCount;
                    const isExternallyHighlighted =
                      hasExternalHighlight &&
                      highlightedSupportIds.has(supportId);
                    const isExternallyDimmed =
                      hasExternalHighlight && !isExternallyHighlighted;
                    const isHighlighted =
                      highlightedIndex === index || isExternallyHighlighted;

                    return (
                      <span
                        key={`socket-label-${supportId}-${index}`}
                        data-radar-highlighted={
                          hasExternalHighlight
                            ? isExternallyHighlighted
                              ? "true"
                              : "false"
                            : undefined
                        }
                        onMouseEnter={() => {
                          setHighlightedIndex(index);
                          setActiveTooltip(`support-${index}`);
                        }}
                        onMouseLeave={() => {
                          setHighlightedIndex((prev) =>
                            prev === index ? null : prev,
                          );
                          setActiveTooltip((prev) =>
                            prev === `support-${index}` ? null : prev,
                          );
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium transition ${
                          exceedsLimit
                            ? "border-amber-500/60 bg-amber-950/35 text-amber-100"
                            : isHighlighted
                              ? theme.chipActiveClass
                              : theme.chipClass
                        } ${
                          isExternallyHighlighted
                            ? "ring-1 ring-amber-300/80 shadow-[0_0_10px_rgba(251,191,36,0.28)]"
                            : ""
                        } ${isExternallyDimmed ? "opacity-40" : "opacity-100"}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-2 w-2 shrink-0 rounded-full ${theme.dotClass}`}
                        />
                        <span className="truncate">{supportName}</span>
                        {density === "workbench" && support && (
                          <span className="font-mono text-xs opacity-80">
                            {manaPercent}%
                          </span>
                        )}
                        {onRemoveSupport && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onRemoveSupport(supportId);
                            }}
                            aria-label={`${copy.removeSupportAriaPrefix} ${supportName}`}
                            title={`${copy.removeSupportAriaPrefix} ${supportName}`}
                            className="ml-0.5 rounded px-0.5 text-xs opacity-75 transition hover:bg-black/30 hover:text-rose-200 hover:opacity-100"
                          >
                            ✕
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}

          {secondaryContent}
        </div>
      )}
    </div>
  );
}
