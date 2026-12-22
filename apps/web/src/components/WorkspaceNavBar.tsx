import type { BuildPlan } from "@poe2-planner/domain";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import type { UiMessages } from "../i18n/messages";
import {
  WORKSPACE_TABS,
  type WorkspaceTab,
} from "../state/workspace-navigation";
import { StatusBadge } from "./ui";

export interface WorkspaceNavBarProps {
  readonly build: BuildPlan;
  readonly activeTab: WorkspaceTab;
  readonly assignedSkillsCount: number;
  readonly activeSupportLabSkillName: string | null;
  readonly activeSupportLabSocketCount: number | null;
  readonly activeCombosCount: number;
  readonly missingCombosCount: number;
  readonly messages: UiMessages;
  readonly onSelectTab: (tab: WorkspaceTab) => void;
  readonly onJumpToComboGaps: () => void;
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
  readonly telemetry: ReactNode;
  readonly statusDotClass?: string;
}

export function WorkspaceNavBar({
  build,
  activeTab,
  assignedSkillsCount,
  activeSupportLabSkillName,
  activeSupportLabSocketCount,
  activeCombosCount,
  missingCombosCount,
  messages,
  onSelectTab,
  onJumpToComboGaps,
}: WorkspaceNavBarProps) {
  const tabRefs = useRef<Partial<Record<WorkspaceTab, HTMLButtonElement | null>>>(
    {},
  );

  const copy = messages.navigation;
  const focusTagsCount = build.focusTags.length;
  const importedNodesCount = build.meta.importedNodeIds.length;
  const classSummary = build.meta.ascendancyName
    ? `${build.meta.className} · ${build.meta.ascendancyName}`
    : build.meta.className;

  const macroStatusDot =
    missingCombosCount > 0
      ? "bg-accent-brass-bright shadow-[0_0_6px_rgba(227,200,136,0.75)]"
      : activeCombosCount > 0
        ? "bg-accent-jade shadow-[0_0_6px_rgba(94,194,133,0.8)]"
        : undefined;

  const tabs: readonly TabItemDescriptor[] = [
    {
      id: "profile",
      shortcut: "1",
      label: copy.tabProfile,
      icon: <ProfileIcon />,
      statusDotClass:
        focusTagsCount === 0
          ? "bg-accent-brass/75"
          : undefined,
      telemetry:
        focusTagsCount > 0 ? (
          <span className="font-mono text-[11px] text-ink-muted">
            {focusTagsCount}
          </span>
        ) : (
          <span className="hidden font-mono text-[11px] text-ink-muted sm:inline">
            0
          </span>
        ),
    },
    {
      id: "macro",
      shortcut: "2",
      label: copy.tabMacro,
      icon: <MacroBoardIcon />,
      statusDotClass: macroStatusDot,
      telemetry: (
        <span className="font-mono text-[11px] text-ink-muted">
          {assignedSkillsCount}
        </span>
      ),
    },
    {
      id: "supports",
      shortcut: "3",
      label: copy.tabSupports,
      icon: <SupportLabIcon />,
      statusDotClass:
        activeSupportLabSocketCount !== null && activeSupportLabSocketCount > 0
          ? "bg-accent-jade shadow-[0_0_5px_rgba(94,194,133,0.75)]"
          : undefined,
      telemetry:
        activeSupportLabSkillName !== null ? (
          <span className="hidden max-w-28 truncate font-mono text-[11px] text-ink-muted md:inline">
            · {activeSupportLabSkillName}
          </span>
        ) : (
          <span className="font-mono text-[11px] text-ink-muted/75">0</span>
        ),
    },
    {
      id: "tree",
      shortcut: "4",
      label: copy.tabTree,
      icon: <PassiveTreeIcon />,
      telemetry:
        importedNodesCount > 0 ? (
          <span className="font-mono text-[11px] text-ink-muted">
            {importedNodesCount}
          </span>
        ) : (
          <span className="font-mono text-[10px] tracking-wider text-ink-muted/80 uppercase">
            {copy.treeSoonMeta}
          </span>
        ),
    },
  ];

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % WORKSPACE_TABS.length;
    } else if (event.key === "ArrowLeft") {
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
    onSelectTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  return (
    <div
      data-testid="workspace-nav-bar"
      className="ui-workspace-nav-bar border-t border-border-hairline"
    >
      <div className="mx-auto flex max-w-[1600px] items-stretch justify-between gap-3 px-4 sm:px-6 lg:px-8 xl:px-10">
        <div
          role="tablist"
          aria-label={copy.ariaLabel}
          className="flex min-w-0 items-stretch gap-1 overflow-x-auto pt-1.5"
        >
          {tabs.map((tab, index) => {
            const isActive = tab.id === activeTab;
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
                tabIndex={isActive ? 0 : -1}
                title={`${tab.label} (${copy.shortcutHintPrefix} ${tab.shortcut})`}
                data-testid={`workspace-tab-${tab.id}`}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className="ui-workspace-tab relative flex shrink-0 items-center gap-2 px-3.5 py-2 text-xs font-semibold tracking-[0.02em] whitespace-nowrap sm:text-[13px]"
              >
                <span
                  className={
                    isActive
                      ? "text-accent-brass-bright"
                      : "text-ink-muted transition-colors group-hover:text-ink-secondary"
                  }
                >
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                {tab.statusDotClass && (
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${tab.statusDotClass}`}
                  />
                )}
                {tab.telemetry}
              </button>
            );
          })}
        </div>

        {/* Right-side Build Pulse & Quick Profile Context */}
        <div className="hidden shrink-0 items-center gap-3 py-1.5 md:flex">
          {activeTab !== "profile" && (
            <button
              type="button"
              onClick={() => onSelectTab("profile")}
              title={copy.quickProfileTitle}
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
              onClick={onJumpToComboGaps}
              title={copy.pulseGapsTitle}
              data-testid="workspace-pulse-gaps"
              className="ui-workspace-pulse-alert flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold"
            >
              <WarningIcon />
              <span className="font-mono">{missingCombosCount}</span>
              <span className="hidden lg:inline">
                {missingCombosCount === 1
                  ? copy.pulseGapsSingular
                  : copy.pulseGapsPlural}
              </span>
            </button>
          ) : activeCombosCount > 0 ? (
            <StatusBadge
              variant="saved"
              dataTestId="workspace-pulse-healthy"
            >
              {activeCombosCount}{" "}
              {activeCombosCount === 1
                ? copy.pulseCombosSingular
                : copy.pulseCombosPlural}
            </StatusBadge>
          ) : null}
        </div>
      </div>
    </div>
  );
}
