import type { BuildPlan } from "@poe2-planner/domain";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { UiMessages } from "../i18n/messages";
import {
  WORKSPACE_TABS,
  type WorkspaceTab,
} from "../state/workspace-navigation";
import {
  computeTooltipViewportPosition,
  type ComputedTooltipPosition,
} from "./InfoTooltip";
import { StatusBadge } from "./ui";

export interface WorkspaceNavBarProps {
  readonly build: BuildPlan;
  readonly activeTab: WorkspaceTab;
  readonly assignedSkillsCount: number;
  readonly activeSupportLabSkillName: string | null;
  readonly activeSupportLabSocketCount: number | null;
  readonly activeCombosCount: number;
  readonly missingCombosCount: number;
  readonly optionalSynergiesCount?: number;
  /** `vertical` for the side panel on phones. */
  readonly orientation?: "horizontal" | "vertical";
  readonly messages: UiMessages;
  readonly onSelectTab: (tab: WorkspaceTab) => void;
  readonly onJumpToComboGaps: () => void;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface ActiveHoverTooltip {
  readonly id: string;
  readonly anchor: HTMLElement;
  readonly heading: string;
  readonly shortcut?: string;
  readonly description: string;
  readonly detail?: string;
}

function ProfileIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M8 1.75L13.25 4.25V8.1C13.25 11.2 11 13.5 8 14.5C5 13.5 2.75 11.2 2.75 8.1V4.25L8 1.75Z" />
      <circle cx="8" cy="7.5" r="1.6" />
    </svg>
  );
}

function MacroBoardIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="5" height="5" rx="0.75" />
      <rect x="9" y="2" width="5" height="5" rx="0.75" />
      <rect x="2" y="9" width="5" height="5" rx="0.75" />
      <rect x="9" y="9" width="5" height="5" rx="0.75" />
    </svg>
  );
}

function ComboLoopIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.5 5.75A5 5 0 0 0 3.9 4.5" />
      <path d="M12.75 3.25V5.75H10.25" />
      <path d="M3.5 10.25A5 5 0 0 0 12.1 11.5" />
      <path d="M3.25 12.75V10.25H5.75" />
    </svg>
  );
}

function SupportLabIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <polygon points="8,1.75 13.5,5.5 11.5,13.5 4.5,13.5 2.5,5.5" />
      <circle cx="8" cy="8.25" r="1.75" />
    </svg>
  );
}

function PassiveTreeIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <circle cx="8" cy="12.75" r="1.5" />
      <circle cx="4" cy="6.25" r="1.5" />
      <circle cx="12" cy="6.25" r="1.5" />
      <circle cx="8" cy="3" r="1.5" />
      <path d="M8 11.25V4.5M7 11.75L4.9 7.5M9 11.75L11.1 7.5" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d="M8 2.25L14 13.25H2L8 2.25Z" strokeLinejoin="round" />
      <path d="M8 6.5V9.5" strokeLinecap="square" />
      <circle cx="8" cy="11.4" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

interface TabItemDescriptor {
  readonly id: WorkspaceTab;
  readonly shortcut: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly subtitle?: ReactNode;
  readonly tooltipDescription: string;
  readonly tooltipDetail?: string;
}

export function WorkspaceNavBar({
  build,
  activeTab,
  assignedSkillsCount,
  activeSupportLabSkillName,
  activeSupportLabSocketCount,
  activeCombosCount,
  missingCombosCount,
  optionalSynergiesCount = 0,
  orientation = "horizontal",
  messages,
  onSelectTab,
  onJumpToComboGaps,
}: WorkspaceNavBarProps) {
  const tabRefs = useRef<Partial<Record<WorkspaceTab, HTMLButtonElement | null>>>(
    {},
  );
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [hoveredTooltip, setHoveredTooltip] =
    useState<ActiveHoverTooltip | null>(null);
  const [tooltipPosition, setTooltipPosition] =
    useState<ComputedTooltipPosition | null>(null);

  // Clear stale focus from a previously clicked tab when activeTab changes via
  // global 1-4 shortcuts or history navigation so no lingering focus ring stays
  // on the old tab and the active tab matches mouse-navigation styling.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const activeElement = document.activeElement;
    if (!activeElement) return;
    const focusedTab = WORKSPACE_TABS.find(
      (tabId) => tabRefs.current[tabId] === activeElement,
    );
    if (focusedTab !== undefined && focusedTab !== activeTab) {
      tabRefs.current[focusedTab]?.blur();
    }
  }, [activeTab]);

  const updateTooltipPosition = useCallback(() => {
    if (
      typeof window === "undefined" ||
      !hoveredTooltip ||
      !tooltipRef.current
    ) {
      return;
    }
    const triggerRect = hoveredTooltip.anchor.getBoundingClientRect();
    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    setTooltipPosition(
      computeTooltipViewportPosition(
        triggerRect,
        { width: tooltipRect.width, height: tooltipRect.height },
        { width: window.innerWidth, height: window.innerHeight },
        "bottom",
      ),
    );
  }, [hoveredTooltip]);

  useIsomorphicLayoutEffect(() => {
    if (!hoveredTooltip) {
      setTooltipPosition(null);
      return;
    }
    updateTooltipPosition();
  }, [hoveredTooltip, updateTooltipPosition]);

  useEffect(() => {
    if (!hoveredTooltip || typeof window === "undefined") return;

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setHoveredTooltip(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updateTooltipPosition);
    window.addEventListener("scroll", updateTooltipPosition, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updateTooltipPosition);
      window.removeEventListener("scroll", updateTooltipPosition, true);
    };
  }, [hoveredTooltip, updateTooltipPosition]);

  const isVertical = orientation === "vertical";
  const copy = messages.navigation;
  const focusTagsCount = build.focusTags.length;
  const markedPassivesCount = build.passivePlan?.marks.length ?? 0;
  const importedNodesCount = build.meta.importedNodeIds.length;
  const classSummary = build.meta.ascendancyName
    ? `${build.meta.className} · ${build.meta.ascendancyName}`
    : build.meta.className;

  const profileDetail =
    focusTagsCount > 0
      ? `${classSummary} · ${focusTagsCount} ${
          focusTagsCount === 1
            ? copy.profileTagsSingular
            : copy.profileTagsPlural
        }`
      : `${classSummary} · ${copy.tooltipProfileNoTags}`;

  const macroDetail =
    assignedSkillsCount > 0
      ? `${assignedSkillsCount} ${
          assignedSkillsCount === 1
            ? copy.tooltipMacroSkillsSingular
            : copy.tooltipMacroSkillsPlural
        }`
      : copy.tooltipMacroNoSkills;

  const comboDetailParts: string[] = [];
  if (assignedSkillsCount === 0) {
    comboDetailParts.push(copy.tooltipCombosEmpty);
  } else {
    if (activeCombosCount > 0) {
      comboDetailParts.push(
        `${activeCombosCount} ${
          activeCombosCount === 1
            ? copy.pulseCombosSingular
            : copy.pulseCombosPlural
        }`,
      );
    }
    if (missingCombosCount > 0) {
      comboDetailParts.push(
        `${missingCombosCount} ${
          missingCombosCount === 1
            ? copy.pulseGapsSingular
            : copy.pulseGapsPlural
        }`,
      );
    }
    if (optionalSynergiesCount > 0) {
      comboDetailParts.push(
        `${optionalSynergiesCount} ${
          optionalSynergiesCount === 1
            ? copy.pulseOptionalSingular
            : copy.pulseOptionalPlural
        }`,
      );
    }
    if (comboDetailParts.length === 0) {
      comboDetailParts.push(copy.tooltipCombosNoneDetected);
    }
  }

  const supportDetail =
    activeSupportLabSkillName !== null
      ? `${copy.tooltipSupportsActivePrefix} ${activeSupportLabSkillName}${
          activeSupportLabSocketCount !== null
            ? ` (${activeSupportLabSocketCount} ${copy.tooltipSupportsSocketsSuffix})`
            : ""
        }`
      : copy.tooltipSupportsEmpty;

  const tabs: readonly TabItemDescriptor[] = [
    {
      id: "profile",
      shortcut: "1",
      label: copy.tabProfile,
      icon: <ProfileIcon />,
      tooltipDescription: copy.tooltipProfileDesc,
      tooltipDetail: profileDetail,
    },
    {
      id: "macro",
      shortcut: "2",
      label: copy.tabMacro,
      icon: <MacroBoardIcon />,
      tooltipDescription: copy.tooltipMacroDesc,
      tooltipDetail: macroDetail,
    },
    {
      id: "combos",
      shortcut: "3",
      label: copy.tabCombos,
      icon: <ComboLoopIcon />,
      tooltipDescription: copy.tooltipCombosDesc,
      tooltipDetail: comboDetailParts.join(" · "),
    },
    {
      id: "supports",
      shortcut: "4",
      label: copy.tabSupports,
      icon: <SupportLabIcon />,
      subtitle:
        activeSupportLabSkillName !== null ? (
          <span
            className={`truncate font-mono text-[11px] text-ink-muted ${
              isVertical ? "min-w-0" : "hidden max-w-28 md:inline"
            }`}
          >
            · {activeSupportLabSkillName}
          </span>
        ) : undefined,
      tooltipDescription: copy.tooltipSupportsDesc,
      tooltipDetail: supportDetail,
    },
    {
      id: "tree",
      shortcut: "5",
      label: copy.tabTree,
      icon: <PassiveTreeIcon />,
      subtitle: (
        <span className="font-mono text-[11px] text-ink-muted">
          · {markedPassivesCount} {copy.treeMarkedSuffix}
        </span>
      ),
      tooltipDescription: copy.tooltipTreeDesc,
      tooltipDetail:
        importedNodesCount > 0
          ? `${importedNodesCount} ${copy.treeNodesSuffix}`
          : undefined,
    },
  ];

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === (isVertical ? "ArrowDown" : "ArrowRight")) {
      nextIndex = (currentIndex + 1) % WORKSPACE_TABS.length;
    } else if (event.key === (isVertical ? "ArrowUp" : "ArrowLeft")) {
      nextIndex =
        (currentIndex - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = WORKSPACE_TABS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = WORKSPACE_TABS[nextIndex];
    if (!nextTab) return;
    setHoveredTooltip(null);
    onSelectTab(nextTab);
    tabRefs.current[nextTab]?.focus({ preventScroll: true });
  }

  function showTooltip(
    id: string,
    anchor: HTMLElement,
    heading: string,
    description: string,
    detail?: string,
    shortcut?: string,
  ) {
    setHoveredTooltip({
      id,
      anchor,
      heading,
      description,
      detail,
      shortcut,
    });
  }

  function hideTooltip(id: string) {
    setHoveredTooltip((current) => (current?.id === id ? null : current));
  }

  const tooltipPopover = hoveredTooltip ? (
    <div
      ref={tooltipRef}
      id={`workspace-nav-tooltip-${hoveredTooltip.id}`}
      role="tooltip"
      data-testid="workspace-nav-tooltip"
      style={
        tooltipPosition
          ? {
              position: "fixed",
              top: `${tooltipPosition.top}px`,
              left: `${tooltipPosition.left}px`,
            }
          : {
              position: "fixed",
              top: "-9999px",
              left: "-9999px",
              visibility: "hidden",
            }
      }
      className="ui-popover-frame pointer-events-none z-[60] w-72 max-w-[calc(100vw-24px)] space-y-1.5 p-3 text-left"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-xs font-semibold tracking-[0.05em] text-accent-brass-bright uppercase">
          {hoveredTooltip.heading}
        </span>
        {hoveredTooltip.shortcut && (
          <span className="font-mono text-[10px] text-ink-muted">
            {copy.shortcutHintPrefix} {hoveredTooltip.shortcut}
          </span>
        )}
      </div>
      <p className="text-xs leading-relaxed text-ink-secondary">
        {hoveredTooltip.description}
      </p>
      {hoveredTooltip.detail && (
        <div className="border-t border-border-hairline pt-1.5 font-mono text-[11px] text-ink-primary">
          {hoveredTooltip.detail}
        </div>
      )}
    </div>
  ) : null;

  const canPortal = typeof document !== "undefined" && Boolean(document.body);

  return (
    <div
      data-testid="workspace-nav-bar"
      className={
        isVertical ? "" : "ui-workspace-nav-bar border-t border-border-hairline"
      }
    >
      <div
        className={
          isVertical
            ? "space-y-3"
            : "mx-auto flex max-w-[1600px] items-stretch justify-between gap-3 px-4 sm:px-6 lg:px-8 xl:px-10"
        }
      >
        <div
          role="tablist"
          aria-label={copy.ariaLabel}
          aria-orientation={orientation}
          className={`flex min-w-0 items-stretch gap-1 ${
            isVertical ? "flex-col" : "overflow-x-auto pt-1.5"
          }`}
        >
          {tabs.map((tab, index) => {
            const isActive = tab.id === activeTab;
            const tooltipKey = `tab-${tab.id}`;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                id={`workspace-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`workspace-tabpanel-${tab.id}`}
                aria-describedby={
                  hoveredTooltip?.id === tooltipKey
                    ? `workspace-nav-tooltip-${tooltipKey}`
                    : undefined
                }
                tabIndex={isActive ? 0 : -1}
                data-testid={`workspace-tab-${tab.id}`}
                onClick={() => {
                  setHoveredTooltip(null);
                  onSelectTab(tab.id);
                }}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                onMouseEnter={(event) => {
                  // It would cover the other tabs of the panel.
                  if (isVertical) return;
                  showTooltip(
                    tooltipKey,
                    event.currentTarget,
                    tab.label,
                    tab.tooltipDescription,
                    tab.tooltipDetail,
                    tab.shortcut,
                  );
                }}
                onMouseLeave={() => hideTooltip(tooltipKey)}
                onBlur={() => hideTooltip(tooltipKey)}
                className={`ui-workspace-tab relative flex shrink-0 items-center gap-2 px-3.5 font-semibold tracking-[0.02em] whitespace-nowrap ${
                  isVertical
                    ? "min-h-11 text-sm"
                    : "py-2 text-xs sm:text-[13px]"
                }`}
              >
                <span
                  className={
                    isActive
                      ? "text-accent-brass-bright"
                      : "text-ink-muted transition-colors"
                  }
                >
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                {tab.subtitle}
              </button>
            );
          })}
        </div>

        {/* Right-side Build Pulse & Quick Profile Context */}
        <div
          className={`shrink-0 items-center gap-3 ${
            isVertical ? "flex px-3.5" : "hidden py-1.5 md:flex"
          }`}
        >
          {!isVertical && activeTab !== "profile" && (
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onSelectTab("profile");
              }}
              onMouseEnter={(event) =>
                showTooltip(
                  "quick-profile",
                  event.currentTarget,
                  copy.tabProfile,
                  copy.quickProfileTitle,
                  profileDetail,
                  "1",
                )
              }
              onMouseLeave={() => hideTooltip("quick-profile")}
              onBlur={() => hideTooltip("quick-profile")}
              data-testid="workspace-quick-profile-context"
              className="ui-btn ui-btn-ghost flex items-center gap-2 px-2.5 py-1 text-xs"
            >
              <span className="font-medium text-ink-primary">
                {classSummary}
              </span>
              <span aria-hidden="true" className="text-ink-muted/65">
                ·
              </span>
              <span className="font-mono text-[11px] text-ink-muted">
                {focusTagsCount}{" "}
                {focusTagsCount === 1
                  ? copy.profileTagsSingular
                  : copy.profileTagsPlural}
              </span>
            </button>
          )}

          {missingCombosCount > 0 ? (
            <button
              type="button"
              onClick={() => {
                setHoveredTooltip(null);
                onJumpToComboGaps();
              }}
              onMouseEnter={(event) =>
                showTooltip(
                  "pulse-gaps",
                  event.currentTarget,
                  `${missingCombosCount} ${
                    missingCombosCount === 1
                      ? copy.pulseGapsSingular
                      : copy.pulseGapsPlural
                  }`,
                  copy.pulseGapsTitle,
                )
              }
              onMouseLeave={() => hideTooltip("pulse-gaps")}
              onBlur={() => hideTooltip("pulse-gaps")}
              data-testid="workspace-pulse-gaps"
              className="ui-workspace-pulse-alert flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold"
            >
              <WarningIcon />
              <span className="font-mono">{missingCombosCount}</span>
              <span className={isVertical ? undefined : "hidden lg:inline"}>
                {missingCombosCount === 1
                  ? copy.pulseGapsSingular
                  : copy.pulseGapsPlural}
              </span>
            </button>
          ) : activeCombosCount > 0 ? (
            <span
              tabIndex={0}
              onMouseEnter={(event) =>
                showTooltip(
                  "pulse-healthy",
                  event.currentTarget,
                  `${activeCombosCount} ${
                    activeCombosCount === 1
                      ? copy.pulseCombosSingular
                      : copy.pulseCombosPlural
                  }`,
                  copy.pulseHealthyTooltip,
                )
              }
              onMouseLeave={() => hideTooltip("pulse-healthy")}
              onFocus={(event) =>
                showTooltip(
                  "pulse-healthy",
                  event.currentTarget,
                  `${activeCombosCount} ${
                    activeCombosCount === 1
                      ? copy.pulseCombosSingular
                      : copy.pulseCombosPlural
                  }`,
                  copy.pulseHealthyTooltip,
                )
              }
              onBlur={() => hideTooltip("pulse-healthy")}
              className="cursor-help"
            >
              <StatusBadge
                variant="saved"
                dataTestId="workspace-pulse-healthy"
              >
                {activeCombosCount}{" "}
                {activeCombosCount === 1
                  ? copy.pulseCombosSingular
                  : copy.pulseCombosPlural}
              </StatusBadge>
            </span>
          ) : null}
        </div>
      </div>

      {tooltipPopover &&
        (canPortal
          ? createPortal(tooltipPopover, document.body)
          : tooltipPopover)}
    </div>
  );
}
