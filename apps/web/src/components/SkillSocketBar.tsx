import {
  getGemSocketColorLabel,
  getGemSocketMonogram,
  getGemSocketVisualProfile,
  MAX_SUPPORT_SOCKETS,
  resolveLocalizedText,
  type GemSocketColor,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useId, useState, type CSSProperties } from "react";
import type { UiMessages } from "../i18n/messages";

export type SkillSocketBarDensity = "macro" | "comparison" | "workbench";

export interface SkillSocketBarProps {
  readonly skill: SkillDefinition | undefined;
  readonly skillDisplayName: string;
  readonly supportIds: readonly string[];
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  /** Number of available support sockets in the capsule (defaults to 5). */
  readonly socketCount?: number;
  readonly density?: SkillSocketBarDensity;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onEmptySocketClick?: () => void;
  readonly onRemoveSupport?: (supportId: string) => void;
  readonly showSupportLabels?: boolean;
  readonly emptyHint?: string;
  /**
   * Optional external highlight filter (e.g. when hovering an axis on the Radar Chart).
   * When provided, matching supports glow/lift like mouse-over and non-matching supports dim slightly.
   */
  readonly highlightedSupportIds?: ReadonlySet<string>;
}

interface GemColorTheme {
  readonly orbBackground: string;
  readonly bezelRingClass: string;
  readonly dotClass: string;
  readonly chipClass: string;
  readonly chipActiveClass: string;
  readonly badgeClass: string;
}

const GEM_COLOR_THEMES: Readonly<Record<GemSocketColor, GemColorTheme>> = {
  str: {
    orbBackground:
      "radial-gradient(circle at 32% 28%, #fda4af 0%, #ef4444 34%, #991b1b 74%, #450a0a 100%)",
    bezelRingClass:
      "border-rose-400/85 shadow-[0_0_12px_rgba(244,63,94,0.45),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.75)]",
    chipClass:
      "border-rose-500/35 bg-rose-950/35 text-rose-100 hover:border-rose-400/70 hover:bg-rose-950/60",
    chipActiveClass: "border-rose-400 bg-rose-950/75 text-white",
    badgeClass: "border-rose-500/40 bg-rose-500/15 text-rose-200",
  },
  dex: {
    orbBackground:
      "radial-gradient(circle at 32% 28%, #a7f3d0 0%, #10b981 36%, #047857 74%, #022c22 100%)",
    bezelRingClass:
      "border-emerald-400/85 shadow-[0_0_12px_rgba(16,185,129,0.45),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.75)]",
    chipClass:
      "border-emerald-500/35 bg-emerald-950/35 text-emerald-100 hover:border-emerald-400/70 hover:bg-emerald-950/60",
    chipActiveClass: "border-emerald-400 bg-emerald-950/75 text-white",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
  },
  int: {
    orbBackground:
      "radial-gradient(circle at 32% 28%, #bae6fd 0%, #38bdf8 34%, #1d4ed8 74%, #172554 100%)",
    bezelRingClass:
      "border-sky-400/85 shadow-[0_0_12px_rgba(56,189,248,0.48),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.8)]",
    chipClass:
      "border-sky-500/35 bg-sky-950/40 text-sky-100 hover:border-sky-400/70 hover:bg-sky-950/65",
    chipActiveClass: "border-sky-400 bg-sky-950/80 text-white",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-200",
  },
  strDex: {
    orbBackground:
      "linear-gradient(135deg, #f87171 0%, #b91c1c 46%, #047857 54%, #34d399 100%)",
    bezelRingClass:
      "border-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.35),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-gradient-to-br from-rose-500 to-emerald-400",
    chipClass:
      "border-amber-500/35 bg-slate-900/80 text-slate-100 hover:border-amber-400/70",
    chipActiveClass: "border-amber-400 bg-slate-900 text-white",
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-200",
  },
  strInt: {
    orbBackground:
      "linear-gradient(135deg, #f87171 0%, #b91c1c 46%, #1d4ed8 54%, #38bdf8 100%)",
    bezelRingClass:
      "border-fuchsia-300/75 shadow-[0_0_12px_rgba(192,132,252,0.38),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-gradient-to-br from-rose-500 to-sky-400",
    chipClass:
      "border-fuchsia-400/35 bg-slate-900/80 text-slate-100 hover:border-fuchsia-300/70",
    chipActiveClass: "border-fuchsia-300 bg-slate-900 text-white",
    badgeClass: "border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200",
  },
  dexInt: {
    orbBackground:
      "linear-gradient(135deg, #34d399 0%, #047857 46%, #1d4ed8 54%, #38bdf8 100%)",
    bezelRingClass:
      "border-cyan-300/80 shadow-[0_0_12px_rgba(34,211,238,0.4),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-gradient-to-br from-emerald-400 to-sky-400",
    chipClass:
      "border-cyan-400/35 bg-slate-900/80 text-slate-100 hover:border-cyan-300/70",
    chipActiveClass: "border-cyan-300 bg-slate-900 text-white",
    badgeClass: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
  },
  tri: {
    orbBackground:
      "conic-gradient(from 210deg, #ef4444 0deg 120deg, #10b981 120deg 240deg, #38bdf8 240deg 360deg)",
    bezelRingClass:
      "border-amber-300/85 shadow-[0_0_12px_rgba(251,191,36,0.42),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-amber-300",
    chipClass:
      "border-amber-400/35 bg-slate-900/80 text-slate-100 hover:border-amber-300/70",
    chipActiveClass: "border-amber-300 bg-slate-900 text-white",
    badgeClass: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  },
  neutral: {
    orbBackground:
      "radial-gradient(circle at 32% 28%, #e2e8f0 0%, #94a3b8 38%, #475569 76%, #0f172a 100%)",
    bezelRingClass:
      "border-slate-300/75 shadow-[0_0_10px_rgba(148,163,184,0.35),inset_0_1px_2px_rgba(255,255,255,0.35)]",
    dotClass: "bg-slate-300",
    chipClass:
      "border-slate-500/45 bg-slate-900/80 text-slate-100 hover:border-slate-400",
    chipActiveClass: "border-slate-300 bg-slate-800 text-white",
    badgeClass: "border-slate-500/40 bg-slate-500/15 text-slate-200",
  },
};

function getTooltipAlignmentClass(index: number, total: number): string {
  if (index <= 0) return "left-0";
  if (index >= total - 1) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

function getOrbStyle(background: string): CSSProperties {
  return { background };
}

export function SkillSocketBar({
  skill,
  skillDisplayName,
  supportIds,
  supportsById,
  socketCount = MAX_SUPPORT_SOCKETS,
  density = "macro",
  locale,
  messages,
  onEmptySocketClick,
  onRemoveSupport,
  showSupportLabels = true,
  emptyHint,
  highlightedSupportIds,
}: SkillSocketBarProps) {
  const patternId = useId();
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const hasExternalHighlight = highlightedSupportIds !== undefined;

  const copy = messages.socketBar;
  const normalizedSocketCount = Math.max(1, socketCount);
  const visibleSocketCount = Math.max(normalizedSocketCount, supportIds.length);

  const skillProfile = getGemSocketVisualProfile(skill);
  const skillTheme = GEM_COLOR_THEMES[skillProfile.color];
  const skillMonogram = getGemSocketMonogram(skillDisplayName);
  const skillColorLabel = getGemSocketColorLabel(skillProfile.color, locale);

  const skillSizeClass =
    density === "comparison"
      ? "h-10 w-10 text-xs"
      : density === "workbench"
        ? "h-12 w-12 text-sm"
        : "h-11 w-11 text-xs";

  const supportSizeClass =
    density === "comparison"
      ? "h-8 w-8 text-[10px]"
      : density === "workbench"
        ? "h-10 w-10 text-xs"
        : "h-9 w-9 text-[11px]";

  const railPaddingClass =
    density === "comparison"
      ? "gap-2 px-2 py-1.5"
      : density === "workbench"
        ? "gap-3 px-3 py-2"
        : "gap-2.5 px-2.5 py-2";

  const troughPaddingClass =
    density === "comparison"
      ? "gap-1.5 px-2 py-1"
      : density === "workbench"
        ? "gap-2.5 px-3.5 py-1.5"
        : "gap-2 px-2.5 py-1";

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      setActiveTooltip(null);
      setHighlightedIndex(null);
    }
  }

  return (
    <div
      className="space-y-2"
      data-testid="skill-socket-bar"
      data-density={density}
      onKeyDown={handleKeyDown}
    >
      {/* PoE-2-style recessed socket capsule container */}
      <div
        role="group"
        aria-label={`${copy.regionAriaPrefix} ${skillDisplayName}`}
        className={`relative flex items-center rounded-full border border-amber-500/35 bg-gradient-to-b from-[#171411] via-[#0d0e13] to-[#08090d] shadow-[inset_0_3px_12px_rgba(0,0,0,0.92),0_1px_0_rgba(245,158,11,0.14)] ${railPaddingClass}`}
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
            className={`group relative flex items-center justify-center rounded-full border-2 border-amber-300/85 bg-slate-950 p-[2px] shadow-[0_0_14px_rgba(245,158,11,0.32),inset_0_0_6px_rgba(0,0,0,0.9)] transition hover:scale-105 hover:border-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 ${skillSizeClass}`}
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

            <span
              style={getOrbStyle(skillTheme.orbBackground)}
              className="relative flex h-full w-full items-center justify-center rounded-full border border-black/50 font-bold tracking-tight text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.3)]"
            >
              <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {skillMonogram}
              </span>
            </span>
          </button>

          {activeTooltip === "skill" && (
            <div
              id={`${patternId}-tip-skill`}
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-0 z-40 mb-2.5 w-64 rounded-xl border border-amber-400/45 bg-slate-950/95 p-3 text-left shadow-2xl shadow-black/80 backdrop-blur-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-100">
                  {skillDisplayName}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${skillTheme.badgeClass}`}
                >
                  {skillColorLabel}
                </span>
              </div>
              {skill && (
                <>
                  <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">
                    {copy.activeSkillBadge} · {skill.gemType}
                  </div>
                  {skill.description.length > 0 && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                      {skill.description}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Sculpted inner trough holding circular support sockets */}
        <div
          className={`relative z-10 flex min-w-0 flex-1 items-center justify-around rounded-full border border-amber-600/20 bg-black/45 shadow-[inset_0_3px_10px_rgba(0,0,0,0.9)] ${troughPaddingClass}`}
        >
          {Array.from({ length: visibleSocketCount }, (_, index) => {
            const supportId = supportIds[index];
            const tooltipKey = `support-${index}`;
            const isTooltipOpen = activeTooltip === tooltipKey;
            const alignmentClass = getTooltipAlignmentClass(
              index,
              visibleSocketCount,
            );

            if (!supportId) {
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
                      aria-label={copy.emptySocketAria}
                      onClick={onEmptySocketClick}
                      onFocus={() => setActiveTooltip(emptyTooltipKey)}
                      onBlur={() =>
                        setActiveTooltip((prev) =>
                          prev === emptyTooltipKey ? null : prev,
                        )
                      }
                      className={`group flex items-center justify-center rounded-full border border-amber-800/45 bg-[#06070b] text-slate-600 shadow-[inset_0_3px_8px_rgba(0,0,0,0.95)] transition hover:scale-105 hover:border-amber-400/75 hover:bg-amber-950/35 hover:text-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 ${supportSizeClass}`}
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
                        className={`pointer-events-none absolute bottom-full z-40 mb-2 w-48 rounded-lg border border-slate-700 bg-slate-950/95 px-2.5 py-1.5 text-left shadow-xl shadow-black/75 ${alignmentClass}`}
                      >
                        <div className="text-[11px] font-medium text-slate-200">
                          {copy.emptySocketLabel}
                        </div>
                        <div className="mt-0.5 text-[10px] text-amber-300/90">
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
                  aria-label={copy.emptySocketLabel}
                  title={copy.emptySocketLabel}
                  className={`flex shrink-0 items-center justify-center rounded-full border border-amber-900/35 bg-[#06070b] shadow-[inset_0_3px_8px_rgba(0,0,0,0.95)] ${supportSizeClass}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-[68%] w-[68%] rounded-full border border-slate-800/80 bg-black/50"
                  />
                </div>
              );
            }

            const support = supportsById.get(supportId);
            const supportName = support
              ? (resolveLocalizedText(support.localizedName, locale) ??
                support.name)
              : supportId;
            const profile = getGemSocketVisualProfile(support);
            const theme = GEM_COLOR_THEMES[profile.color];
            const monogram = getGemSocketMonogram(supportName);
            const colorLabel = getGemSocketColorLabel(profile.color, locale);
            const manaPercent = support ? 100 + support.manaMultiplier : 100;
            const exceedsLimit = index >= normalizedSocketCount;
            const isExternallyHighlighted =
              hasExternalHighlight && highlightedSupportIds.has(supportId);
            const isExternallyDimmed =
              hasExternalHighlight && !isExternallyHighlighted;
            const isHighlighted =
              highlightedIndex === index || isExternallyHighlighted;
            const feelSummary = support?.feelSummary
              ? resolveLocalizedText(support.feelSummary, locale)
              : undefined;

            return (
              <div
                key={`filled-socket-${supportId}-${index}`}
                className="relative flex shrink-0 items-center justify-center"
                onMouseEnter={() => {
                  setActiveTooltip(tooltipKey);
                  setHighlightedIndex(index);
                }}
                onMouseLeave={() => {
                  setActiveTooltip((prev) =>
                    prev === tooltipKey ? null : prev,
                  );
                  setHighlightedIndex((prev) => (prev === index ? null : prev));
                }}
              >
                <button
                  type="button"
                  data-testid="support-socket-filled"
                  data-socket-state="filled"
                  data-socket-color={profile.color}
                  data-socket-lineage={profile.isLineage ? "true" : "false"}
                  data-radar-highlighted={
                    hasExternalHighlight
                      ? isExternallyHighlighted
                        ? "true"
                        : "false"
                      : undefined
                  }
                  aria-label={`${supportName} (${colorLabel})`}
                  aria-describedby={
                    isTooltipOpen ? `${patternId}-tip-${index}` : undefined
                  }
                  onFocus={() => {
                    setActiveTooltip(tooltipKey);
                    setHighlightedIndex(index);
                  }}
                  onBlur={() => {
                    setActiveTooltip((prev) =>
                      prev === tooltipKey ? null : prev,
                    );
                    setHighlightedIndex((prev) =>
                      prev === index ? null : prev,
                    );
                  }}
                  className={`relative flex items-center justify-center rounded-full border-2 bg-slate-950 p-[2px] transition focus:outline-none focus:ring-2 focus:ring-amber-300 ${supportSizeClass} ${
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
                  <span
                    style={getOrbStyle(theme.orbBackground)}
                    className="relative flex h-full w-full items-center justify-center rounded-full border border-black/45 font-bold tracking-tight text-white shadow-[inset_0_2px_4px_rgba(255,255,255,0.32)]"
                  >
                    <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {monogram}
                    </span>
                  </span>

                  {profile.isLineage && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-amber-300 bg-fuchsia-950 text-[8px] text-amber-200 shadow"
                    >
                      ✦
                    </span>
                  )}
                </button>

                {onRemoveSupport && (
                  <button
                    type="button"
                    onClick={() => onRemoveSupport(supportId)}
                    aria-label={`${copy.removeSupportAriaPrefix} ${supportName}`}
                    title={`${copy.removeSupportAriaPrefix} ${supportName}`}
                    className="absolute -right-1.5 -top-1.5 z-20 flex h-4 w-4 items-center justify-center rounded-full border border-slate-600 bg-slate-950 text-[9px] font-bold text-slate-300 shadow transition hover:border-rose-400 hover:bg-rose-950 hover:text-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-300"
                  >
                    ✕
                  </button>
                )}

                {isTooltipOpen && (
                  <div
                    id={`${patternId}-tip-${index}`}
                    role="tooltip"
                    className={`pointer-events-none absolute bottom-full z-40 mb-2.5 w-64 rounded-xl border border-amber-400/40 bg-slate-950/95 p-3 text-left shadow-2xl shadow-black/85 backdrop-blur-sm ${alignmentClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-slate-50">
                        {supportName}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${theme.badgeClass}`}
                      >
                        {colorLabel}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                      {support && support.tier > 0 && (
                        <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-300">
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
                      <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                        {support.description}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] italic text-slate-400">
                        {copy.unknownSupportLabel}
                      </p>
                    )}

                    {feelSummary && (
                      <p className="mt-1.5 border-t border-slate-800 pt-1.5 text-[11px] text-emerald-200/90">
                        {feelSummary}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact color-coded support label strip for instant readability */}
      {showSupportLabels &&
        (supportIds.length === 0 ? (
          emptyHint ? (
            <p className="px-1 text-[11px] italic text-slate-400">
              {emptyHint}
            </p>
          ) : null
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {supportIds.map((supportId, index) => {
              const support = supportsById.get(supportId);
              const supportName = support
                ? (resolveLocalizedText(support.localizedName, locale) ??
                  support.name)
                : supportId;
              const profile = getGemSocketVisualProfile(support);
              const theme = GEM_COLOR_THEMES[profile.color];
              const manaPercent = support ? 100 + support.manaMultiplier : 100;
              const exceedsLimit = index >= normalizedSocketCount;
              const isExternallyHighlighted =
                hasExternalHighlight && highlightedSupportIds.has(supportId);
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
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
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
                    <span className="font-mono text-[10px] opacity-75">
                      {manaPercent}%
                    </span>
                  )}
                  {onRemoveSupport && (
                    <button
                      type="button"
                      onClick={() => onRemoveSupport(supportId)}
                      aria-label={`${copy.removeSupportAriaPrefix} ${supportName}`}
                      title={`${copy.removeSupportAriaPrefix} ${supportName}`}
                      className="ml-0.5 rounded px-0.5 text-[10px] opacity-70 transition hover:bg-black/30 hover:text-rose-200 hover:opacity-100"
                    >
                      ✕
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        ))}
    </div>
  );
}
