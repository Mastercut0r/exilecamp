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
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { getUiMessages, type UiMessages } from "../i18n/messages";
import { GEM_COLOR_THEMES, GemIconOrb } from "./GemIconOrb";
import {
  computeTooltipViewportPosition,
  type ComputedTooltipPosition,
} from "./InfoTooltip";
import { SkillCoreEffectsSection } from "./SkillCoreEffectsSection";
import { StatusBadge } from "./ui";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function SkillTooltipPortal({
  id,
  triggerRef,
  children,
}: {
  readonly id: string;
  readonly triggerRef: RefObject<HTMLElement | null>;
  readonly children: ReactNode;
}) {
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<ComputedTooltipPosition | null>(null);

  useIsomorphicLayoutEffect(() => {
    const update = () => {
      const triggerEl = triggerRef.current;
      const tooltipEl = tooltipRef.current;
      if (!triggerEl || !tooltipEl) return;
      const triggerRect = triggerEl.getBoundingClientRect();
      const tooltipRect = tooltipEl.getBoundingClientRect();
      setPosition(
        computeTooltipViewportPosition(
          triggerRect,
          { width: tooltipRect.width, height: tooltipRect.height },
          { width: window.innerWidth, height: window.innerHeight },
          "top",
        ),
      );
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [triggerRef]);

  const popover = (
    <div
      ref={tooltipRef}
      id={id}
      role="tooltip"
      style={
        position
          ? { top: `${position.top}px`, left: `${position.left}px` }
          : undefined
      }
      className={`ui-popover-frame pointer-events-none fixed z-[70] w-[22rem] max-w-[90vw] p-3.5 text-left ${
        position ? "opacity-100" : "opacity-0"
      }`}
    >
      {children}
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(popover, document.body);
  }
  return popover;
}

export type SkillSocketBarDensity = "macro" | "comparison" | "workbench";
export type SkillSocketBarLayout = "stacked" | "inline";

export interface SkillSocketBarProps {
  readonly skill: SkillDefinition | undefined;
  readonly skillDisplayName: string;
  readonly supportIds: readonly string[];
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  /** Optional active skill IDs socketed inside a Meta skill (e.g. Freezing Mark in Pounce). */
  readonly socketedSkillIds?: readonly string[];
  /** Optional lookup map used to render socketed active skill icons, colors, and tooltips. */
  readonly skillsById?: ReadonlyMap<string, SkillDefinition>;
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
  readonly onSelectSupport?: (supportId: string) => void;
  readonly onRemoveSupport?: (supportId: string) => void;
  readonly onRemoveSocketedSkill?: (skillId: string) => void;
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
        className={`group relative flex items-center justify-center rounded-full border-2 bg-surface-inset transition ${
          isRemovable
            ? "cursor-pointer hover:border-accent-crimson/90"
            : ""
        } ${supportSizeClass} ${
          exceedsLimit
            ? "border-accent-brass-bright shadow-[0_0_12px_rgba(227,200,136,0.55)]"
            : profile.isLineage
              ? "border-accent-lineage ring-1 ring-accent-brass/70 shadow-[0_0_12px_rgba(192,132,212,0.45)]"
              : theme.bezelRingClass
        } ${
          isExternallyHighlighted
            ? "scale-110 ring-2 ring-accent-brass-bright/90 shadow-[0_0_16px_rgba(227,200,136,0.5)]"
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
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-[#2e0f0f]/80 text-sm font-bold text-[#ffe8e5] opacity-0 ring-1 ring-inset ring-accent-crimson/80 backdrop-blur-[1px] transition-opacity group-hover:opacity-100 group-focus:opacity-100 group-focus-visible:opacity-100"
          >
            ✕
          </span>
        )}

        {profile.isLineage && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-accent-brass-bright bg-[#2b1433] text-[8px] text-accent-brass-bright shadow"
          >
            ✦
          </span>
        )}
      </button>

      {isTooltipOpen && (
        <div
          id={tooltipId}
          role="tooltip"
          className={`ui-popover-frame pointer-events-none absolute bottom-full z-40 mb-2.5 w-72 p-3.5 text-left ${alignmentClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-display text-sm font-semibold tracking-[0.02em] text-accent-brass-bright">
              {supportName}
            </span>
            <span
              className={`rounded-[var(--radius-chip)] px-1.5 py-0.5 text-[11px] font-medium ${theme.badgeClass}`}
            >
              {colorLabel}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <StatusBadge
              variant="meta"
              items={[
                support && support.tier > 0
                  ? `${copy.tierPrefix} ${support.tier}`
                  : null,
                support ? `${manaPercent}% ${copy.manaCostSuffix}` : null,
              ]}
            />
            {profile.isLineage && (
              <StatusBadge variant="lineage">{copy.lineageBadge}</StatusBadge>
            )}
            {exceedsLimit && (
              <span className="font-medium text-accent-brass-bright">
                {copy.overLimitBadge}
              </span>
            )}
          </div>

          {support && support.effects.length > 0 && (
            <div className="mt-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-secondary">
                {getUiMessages(locale).supportExplorer.coreEffectsHeading}
              </div>
              <ul className="mt-1 flex flex-wrap gap-1">
                {support.effects.map((effect, index) => (
                  <li
                    key={`${effect.kind}-${effect.statId ?? index}`}
                    className="rounded-chip bg-surface-inset px-1.5 py-0.5 text-xs font-medium text-accent-brass-bright wrap-anywhere"
                  >
                    {effect.statId === "marks_avoid_consumption_when_first_activated"
                      ? getUiMessages(locale).supportExplorer.eternalMarkCoreEffectLabel
                      : effect.label}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {support && (resolveLocalizedText(support.localizedDescription, locale) ?? support.description) ? (
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
              {resolveLocalizedText(support.localizedDescription, locale) ?? support.description}
            </p>
          ) : (
            <p className="mt-1.5 text-xs italic text-ink-muted">
              {copy.unknownSupportLabel}
            </p>
          )}

          {feelSummary && (
            <p className="mt-1.5 border-t border-border-hairline pt-1.5 text-xs text-accent-jade">
              {feelSummary}
            </p>
          )}

          {isRemovable && (
            <div
              data-testid="support-socket-remove-hint"
              className="mt-2 flex items-center gap-1.5 border-t border-accent-crimson/30 pt-1.5 text-xs font-medium text-accent-crimson"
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

interface FilledMetaSkillSocketProps {
  readonly socketIndex: number;
  readonly skillId: string;
  readonly skill: SkillDefinition | undefined;
  readonly tooltipId: string;
  readonly alignmentClass: string;
  readonly supportSizeClass: string;
  readonly exceedsLimit: boolean;
  readonly isTooltipOpen: boolean;
  readonly isHighlighted: boolean;
  readonly locale: SupportedLocale;
  readonly copy: UiMessages["socketBar"];
  readonly onActivateTooltip: () => void;
  readonly onDeactivateTooltip: () => void;
  readonly onRemoveSocketedSkill?: (skillId: string) => void;
}

function FilledMetaSkillSocket({
  socketIndex,
  skillId,
  skill,
  tooltipId,
  alignmentClass,
  supportSizeClass,
  exceedsLimit,
  isTooltipOpen,
  isHighlighted,
  locale,
  copy,
  onActivateTooltip,
  onDeactivateTooltip,
  onRemoveSocketedSkill,
}: FilledMetaSkillSocketProps) {
  const skillName = skill
    ? (resolveLocalizedText(skill.localizedName, locale) ?? skill.name)
    : skillId;
  const profile = getGemSocketVisualProfile(skill);
  const theme = GEM_COLOR_THEMES[profile.color];
  const monogram = getGemSocketMonogram(skillName);
  const colorLabel = getGemSocketColorLabel(profile.color, locale);
  const isRemovable = Boolean(onRemoveSocketedSkill);
  const triggerRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={triggerRef}
      className="relative flex shrink-0 items-center justify-center"
      onMouseEnter={onActivateTooltip}
      onMouseLeave={onDeactivateTooltip}
    >
      <button
        type="button"
        data-testid="meta-skill-socket-filled"
        data-socket-state="filled"
        data-socket-kind="skill"
        data-socket-index={socketIndex}
        data-socket-removable={isRemovable ? "true" : "false"}
        data-socket-color={profile.color}
        aria-label={
          isRemovable
            ? `${copy.removeSocketedSkillAriaPrefix} ${skillName} (${colorLabel})`
            : `${copy.socketedSkillBadge}: ${skillName} (${colorLabel})`
        }
        aria-describedby={isTooltipOpen ? tooltipId : undefined}
        onClick={
          onRemoveSocketedSkill
            ? (event) => {
                event.stopPropagation();
                onDeactivateTooltip();
                onRemoveSocketedSkill(skillId);
              }
            : undefined
        }
        onFocus={onActivateTooltip}
        onBlur={onDeactivateTooltip}
        className={`group relative flex items-center justify-center rounded-full border-2 bg-surface-inset transition ${
          isRemovable ? "cursor-pointer hover:border-accent-crimson/90" : ""
        } ${supportSizeClass} ${
          exceedsLimit
            ? "border-accent-brass-bright shadow-[0_0_12px_rgba(227,200,136,0.55)]"
            : "border-accent-frost ring-1 ring-accent-brass/75 shadow-[0_0_12px_rgba(114,180,222,0.45)]"
        } ${isHighlighted ? "scale-110" : "hover:scale-105"}`}
      >
        <GemIconOrb
          iconPath={skill?.iconPath}
          name={skillName}
          color={profile.color}
          monogram={monogram}
        />

        {isRemovable && (
          <span
            aria-hidden="true"
            data-testid="meta-skill-socket-remove-overlay"
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-[#2e0f0f]/80 text-sm font-bold text-[#ffe8e5] opacity-0 ring-1 ring-inset ring-accent-crimson/80 backdrop-blur-[1px] transition-opacity group-hover:opacity-100 group-focus:opacity-100 group-focus-visible:opacity-100"
          >
            ✕
          </span>
        )}

        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-accent-brass-bright bg-[#112333] text-[8px] font-bold text-[#a9d8f5] shadow"
        >
          ◆
        </span>
      </button>

      {isTooltipOpen && (
        <SkillTooltipPortal id={tooltipId} triggerRef={triggerRef}>
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-display text-sm font-semibold tracking-[0.02em] text-[#a9d8f5]">
              {skillName}
            </span>
            <span
              className={`rounded-[var(--radius-chip)] px-1.5 py-0.5 text-[11px] font-medium ${theme.badgeClass}`}
            >
              {colorLabel}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <StatusBadge
              variant="meta"
              items={[
                copy.socketedSkillBadge,
                skill ? skill.gemType : null,
                skill && skill.tier > 0
                  ? `${copy.tierPrefix} ${skill.tier}`
                  : null,
              ]}
            />
            {exceedsLimit && (
              <span className="font-medium text-accent-brass-bright">
                {copy.overLimitBadge}
              </span>
            )}
          </div>

          {skill?.description && (
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
              {skill.description}
            </p>
          )}

          {skill && (
            <SkillCoreEffectsSection
              skill={skill}
              locale={locale}
              copy={copy}
            />
          )}

          {isRemovable && (
            <div className="mt-2 flex items-center gap-1.5 border-t border-accent-crimson/30 pt-1.5 text-xs font-medium text-accent-crimson">
              <span aria-hidden="true">✕</span>
              <span>{copy.removeSupportClickHint}</span>
            </div>
          )}
        </SkillTooltipPortal>
      )}
    </div>
  );
}

export function SkillSocketBar({
  skill,
  skillDisplayName,
  supportIds,
  supportsById,
  socketedSkillIds = [],
  skillsById,
  socketCount = MAX_SUPPORT_SOCKETS,
  density = "macro",
  layout = "stacked",
  locale,
  messages,
  onEmptySocketClick,
  onSelectSupport,
  onRemoveSupport,
  onRemoveSocketedSkill,
  showSupportLabels = true,
  emptyHint,
  secondaryContent,
  highlightedSupportIds,
}: SkillSocketBarProps) {
  const patternId = useId();
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const skillTriggerRef = useRef<HTMLDivElement | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const hasExternalHighlight = highlightedSupportIds !== undefined;

  const copy = messages.socketBar;
  const normalizedSocketCount = Math.max(1, socketCount);
  const filledEntries: readonly (
    | { readonly kind: "skill"; readonly id: string }
    | { readonly kind: "support"; readonly id: string }
  )[] = [
    ...socketedSkillIds.map((id) => ({ kind: "skill" as const, id })),
    ...supportIds.map((id) => ({ kind: "support" as const, id })),
  ];
  const totalSlotCount = Math.max(
    MAX_SUPPORT_SOCKETS,
    normalizedSocketCount,
    filledEntries.length,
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
        : "h-9 w-9 sm:h-10 sm:w-10 text-xs";

  const supportSizeClass =
    density === "comparison"
      ? "h-8 w-8 sm:h-[40px] sm:w-[40px] text-xs"
      : density === "workbench"
        ? "h-8 w-8 sm:h-12 sm:w-12 text-xs"
        : "h-7 w-7 sm:h-9 sm:w-9 text-xs";

  const railPaddingClass =
    density === "comparison"
      ? "gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-2.5 sm:py-1.5"
      : density === "workbench"
        ? "gap-2 px-2 py-1.5 sm:gap-3 sm:px-3 sm:py-2"
        : "gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-2 sm:py-1.5";

  const troughPaddingClass =
    density === "comparison"
      ? "gap-1 px-1.5 py-1 sm:gap-1.5 sm:px-2 sm:py-1"
      : density === "workbench"
        ? "gap-1.5 px-2 py-1 sm:gap-3 sm:px-3.5 sm:py-1.5"
        : "gap-1 px-1.5 py-1 sm:gap-1.5 sm:px-2 sm:py-1";

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      setActiveTooltip(null);
      setHighlightedIndex(null);
    }
  }

  const isInlineLayout = layout === "inline";
  const hasLabelsContent =
    showSupportLabels && (filledEntries.length > 0 || Boolean(emptyHint));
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
        className={`relative inline-flex w-fit max-w-full shrink-0 items-center rounded-full border border-border-brass/45 bg-gradient-to-b from-[#1a1610] via-[#110e0a] to-[#0a0806] shadow-[inset_0_3px_12px_rgba(0,0,0,0.92),0_1px_0_rgba(197,166,100,0.16)] ${railPaddingClass}`}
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
                stroke="rgba(197, 166, 100, 0.14)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>

        {/* Left: Active Skill Socket with ornate antique-brass collar */}
        <div
          ref={skillTriggerRef}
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
            className={`group relative flex items-center justify-center rounded-full border-2 border-accent-brass-bright/85 bg-surface-inset shadow-[0_0_14px_rgba(197,166,100,0.3),inset_0_0_6px_rgba(0,0,0,0.9)] transition hover:scale-105 hover:border-border-brass-bright ${skillSizeClass}`}
          >
            {/* Subtle 4-point ornate brass collar pips like PoE 2 active skill socket */}
            <svg
              aria-hidden="true"
              viewBox="0 0 48 48"
              className="pointer-events-none absolute -inset-[3px] h-[calc(100%+6px)] w-[calc(100%+6px)]"
            >
              <polygon points="24,0 27,4 24,7 21,4" fill="#e3c888" opacity="0.9" />
              <polygon points="24,48 27,44 24,41 21,44" fill="#e3c888" opacity="0.9" />
              <polygon points="0,24 4,21 7,24 4,27" fill="#e3c888" opacity="0.9" />
              <polygon points="48,24 44,21 41,24 44,27" fill="#e3c888" opacity="0.9" />
            </svg>

            <GemIconOrb
              iconPath={skill?.iconPath}
              name={skillDisplayName}
              color={skillProfile.color}
              monogram={skillMonogram}
            />
          </button>

          {activeTooltip === "skill" && (
            <SkillTooltipPortal
              id={`${patternId}-tip-skill`}
              triggerRef={skillTriggerRef}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold tracking-[0.02em] text-accent-brass-bright">
                  {skillDisplayName}
                </span>
                <span
                  className={`rounded-[var(--radius-chip)] px-1.5 py-0.5 text-[11px] font-medium ${skillTheme.badgeClass}`}
                >
                  {skillColorLabel}
                </span>
              </div>
              {skill && (
                <>
                  <div className="mt-1">
                    <StatusBadge
                      variant="meta"
                      items={[copy.activeSkillBadge, skill.gemType]}
                    />
                  </div>
                  {skill.description.length > 0 && (
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                      {skill.description}
                    </p>
                  )}
                  <SkillCoreEffectsSection
                    skill={skill}
                    locale={locale}
                    copy={copy}
                  />
                </>
              )}
            </SkillTooltipPortal>
          )}
        </div>

        {/* Right: Sculpted inner trough holding fixed-position circular support sockets */}
        <div
          data-testid="skill-socket-trough"
          style={{
            gridTemplateColumns: `repeat(${totalSlotCount}, minmax(0, 1fr))`,
          }}
          className={`relative z-10 grid items-center justify-items-center rounded-full border border-border-brass-dim/40 bg-black/45 shadow-[inset_0_3px_10px_rgba(0,0,0,0.9)] ${troughPaddingClass}`}
        >
          {Array.from({ length: totalSlotCount }, (_, index) => {
            const entry = filledEntries[index];
            const tooltipKey = `socket-${index}`;
            const isTooltipOpen = activeTooltip === tooltipKey;
            const alignmentClass = getTooltipAlignmentClass(
              index,
              totalSlotCount,
            );

            if (!entry) {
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
                      className={`flex shrink-0 items-center justify-center rounded-full border border-dashed border-border-hairline bg-surface-canvas/75 text-ink-muted/45 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)] ${supportSizeClass}`}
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
                        className={`ui-popover-frame pointer-events-none absolute bottom-full z-40 mb-2 w-52 px-3 py-2 text-left ${alignmentClass}`}
                      >
                        <div className="font-display text-xs font-semibold text-ink-primary">
                          {copy.lockedSocketLabel}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-muted">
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
                      className={`group flex items-center justify-center rounded-full border border-border-brass-dim/75 bg-surface-inset text-ink-muted shadow-[inset_0_3px_8px_rgba(0,0,0,0.95)] transition hover:scale-105 hover:border-border-brass-bright hover:bg-surface-card-header hover:text-accent-brass-bright ${supportSizeClass}`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-[74%] w-[74%] items-center justify-center rounded-full border border-dashed border-border-card text-xs font-light transition group-hover:border-border-brass"
                      >
                        +
                      </span>
                    </button>

                    {isEmptyTooltipOpen && (
                      <div
                        role="tooltip"
                        className={`ui-popover-frame pointer-events-none absolute bottom-full z-40 mb-2 w-52 px-3 py-2 text-left ${alignmentClass}`}
                      >
                        <div className="font-display text-xs font-semibold text-ink-primary">
                          {copy.emptySocketLabel}
                        </div>
                        <div className="mt-0.5 text-xs text-accent-brass-bright">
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
                  className={`flex shrink-0 items-center justify-center rounded-full border border-border-brass-dim/75 bg-surface-inset shadow-[inset_0_3px_8px_rgba(0,0,0,0.95)] ${supportSizeClass}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-[68%] w-[68%] rounded-full border border-border-brass/30 bg-black/55"
                  />
                </div>
              );
            }

            const exceedsLimit = index >= normalizedSocketCount;

            if (entry.kind === "skill") {
              const socketedSkill = skillsById?.get(entry.id);
              const isHighlighted = highlightedIndex === index;

              return (
                <FilledMetaSkillSocket
                  key={`filled-skill-socket-${entry.id}-${index}`}
                  socketIndex={index}
                  skillId={entry.id}
                  skill={socketedSkill}
                  tooltipId={`${patternId}-tip-${index}`}
                  alignmentClass={alignmentClass}
                  supportSizeClass={supportSizeClass}
                  exceedsLimit={exceedsLimit}
                  isTooltipOpen={isTooltipOpen}
                  isHighlighted={isHighlighted}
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
                    setHighlightedIndex((prev) =>
                      prev === index ? null : prev,
                    );
                  }}
                  onRemoveSocketedSkill={onRemoveSocketedSkill}
                />
              );
            }

            const supportId = entry.id;
            const support = supportsById.get(supportId);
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
              ? "min-w-0 flex-1 space-y-2 lg:border-l lg:border-border-hairline lg:pl-5"
              : "space-y-2"
          }
        >
          {showSupportLabels &&
            (filledEntries.length === 0 ? (
              emptyHint ? (
                <p className="px-1 text-xs italic text-ink-muted">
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
                  <span className="w-16 shrink-0 pt-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                    {copy.supportsRowLabel}
                  </span>
                )}
                <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {filledEntries.map((entry, index) => {
                    const exceedsLimit = index >= normalizedSocketCount;

                    if (entry.kind === "skill") {
                      const socketedSkill = skillsById?.get(entry.id);
                      const socketedSkillName = socketedSkill
                        ? (resolveLocalizedText(
                            socketedSkill.localizedName,
                            locale,
                          ) ?? socketedSkill.name)
                        : entry.id;
                      const isHighlighted = highlightedIndex === index;

                      return (
                        <span
                          key={`socket-skill-label-${entry.id}-${index}`}
                          data-testid={`socket-bar-skill-chip-${entry.id}`}
                          onMouseEnter={() => {
                            setHighlightedIndex(index);
                            setActiveTooltip(`socket-${index}`);
                          }}
                          onMouseLeave={() => {
                            setHighlightedIndex((prev) =>
                              prev === index ? null : prev,
                            );
                            setActiveTooltip((prev) =>
                              prev === `socket-${index}` ? null : prev,
                            );
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-0.5 text-xs font-medium transition-colors ${
                            exceedsLimit
                              ? "border-accent-brass/65 bg-accent-brass/[0.14] text-accent-brass-bright"
                              : isHighlighted
                                ? "border-accent-frost/80 bg-accent-frost/[0.18] text-[#d6edfb]"
                                : "border-accent-frost/50 bg-accent-frost/[0.11] text-[#b4dcf4]"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="text-[9px] leading-none text-accent-brass-bright"
                          >
                            ◆
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-[0.04em] opacity-80">
                            {copy.metaSkillTagPrefix}
                          </span>
                          <span className="truncate font-semibold">
                            {socketedSkillName}
                          </span>
                          {onRemoveSocketedSkill && (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                onRemoveSocketedSkill(entry.id);
                              }}
                              aria-label={`${copy.removeSocketedSkillAriaPrefix} ${socketedSkillName}`}
                              title={`${copy.removeSocketedSkillAriaPrefix} ${socketedSkillName}`}
                              className="ml-0.5 rounded-[var(--radius-chip)] px-1 text-xs opacity-75 transition-colors hover:bg-accent-crimson/25 hover:text-[#ffe8e5] hover:opacity-100"
                            >
                              ✕
                            </button>
                          )}
                        </span>
                      );
                    }

                    const supportId = entry.id;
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
                        data-testid={`socket-bar-support-chip-${supportId}`}
                        data-radar-highlighted={
                          hasExternalHighlight
                            ? isExternallyHighlighted
                              ? "true"
                              : "false"
                            : undefined
                        }
                        onMouseEnter={() => {
                          setHighlightedIndex(index);
                          setActiveTooltip(`socket-${index}`);
                        }}
                        onMouseLeave={() => {
                          setHighlightedIndex((prev) =>
                            prev === index ? null : prev,
                          );
                          setActiveTooltip((prev) =>
                            prev === `socket-${index}` ? null : prev,
                          );
                        }}
                        className={`inline-flex items-center rounded-[var(--radius-control)] border text-xs font-medium transition-colors ${
                          onSelectSupport
                            ? onRemoveSupport
                              ? "gap-0.5 pr-1"
                              : ""
                            : "gap-1.5 px-2 py-0.5"
                        } ${
                          exceedsLimit
                            ? "border-accent-brass/65 bg-accent-brass/[0.14] text-accent-brass-bright"
                            : isHighlighted
                              ? theme.chipActiveClass
                              : theme.chipClass
                        } ${
                          isExternallyHighlighted
                            ? "ring-1 ring-accent-brass-bright/80 shadow-[0_0_10px_rgba(227,200,136,0.28)]"
                            : ""
                        } ${isExternallyDimmed ? "opacity-40" : "opacity-100"}`}
                      >
                        {onSelectSupport ? (
                          <button
                            type="button"
                            data-testid={`socket-bar-support-jump-${supportId}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setActiveTooltip(null);
                              setHighlightedIndex(null);
                              onSelectSupport(supportId);
                            }}
                            aria-label={`${copy.jumpToSupportAriaPrefix}: ${supportName}`}
                            title={copy.jumpToSupportClickHint}
                            className={`inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-chip)] py-0.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent-brass-bright/85 ${
                              onRemoveSupport ? "pl-2 pr-1" : "px-2"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${theme.dotClass}`}
                            />
                            <span className="truncate">{supportName}</span>
                            {density === "workbench" && support && (
                              <span className="font-mono text-[11px] opacity-80">
                                {manaPercent}%
                              </span>
                            )}
                          </button>
                        ) : (
                          <>
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${theme.dotClass}`}
                            />
                            <span className="truncate">{supportName}</span>
                            {density === "workbench" && support && (
                              <span className="font-mono text-[11px] opacity-80">
                                {manaPercent}%
                              </span>
                            )}
                          </>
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
                            className="ml-0.5 cursor-pointer rounded-[var(--radius-chip)] px-1 text-xs opacity-75 transition-colors hover:bg-accent-crimson/25 hover:text-[#ffe8e5] hover:opacity-100"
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
