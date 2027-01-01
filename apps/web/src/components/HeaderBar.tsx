import type { BuildPlan, SupportedLocale } from "@poe2-planner/domain";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { UiMessages } from "../i18n/messages";
import {
  useHeaderPlacement,
  type HeaderPlacement,
} from "../state/use-header-placement";
import type { ImportExportTab } from "./ImportExportModal";
import { Button, SegmentedControl, Select } from "./ui";

interface HeaderBarProps {
  readonly builds: readonly BuildPlan[];
  readonly activeBuildId: string | null;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly renderWorkspaceNav: (
    orientation: "horizontal" | "vertical",
  ) => ReactNode;
  readonly onSelectBuild: (buildId: string) => void;
  readonly onOpenCreateModal: () => void;
  readonly onOpenImportExport: (initialTab: ImportExportTab) => void;
  readonly onChangeLocale: (locale: SupportedLocale) => void;
}

const LOCALE_OPTIONS: readonly {
  readonly value: SupportedLocale;
  readonly label: string;
}[] = [
  { value: "en", label: "EN" },
  { value: "de", label: "DE" },
];

function formatBuildOptionLabel(build: BuildPlan): string {
  const classSummary = build.meta.ascendancyName
    ? `${build.meta.className} · ${build.meta.ascendancyName}`
    : build.meta.className;
  return `${build.meta.name} (${classSummary})`;
}

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
    </svg>
  );
}

/** A screen with the edge marked where the header goes. */
function PlacementIcon({ target }: { readonly target: HeaderPlacement }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <rect x="2" y="2.5" width="12" height="11" rx="1" />
      <path d={target === "top" ? "M2 6h12M4 4.25h8" : "M6 2.5v11M4 5v6"} />
    </svg>
  );
}

function AppEmblem() {
  return (
    <div
      aria-hidden="true"
      className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border-brass bg-gradient-to-b from-[#2b2317] to-[#17130d] text-sm font-bold tracking-[0.08em] text-accent-brass-bright shadow-[inset_0_0_0_1px_#0c0a07,inset_0_1px_0_1px_rgba(227,200,136,0.14),0_1px_3px_rgba(0,0,0,0.5)]"
    >
      P2
    </div>
  );
}

export function HeaderBar({
  builds,
  activeBuildId,
  locale,
  messages,
  renderWorkspaceNav,
  onSelectBuild,
  onOpenCreateModal,
  onOpenImportExport,
  onChangeLocale,
}: HeaderBarProps) {
  const hasBuilds = builds.length > 0;
  const { isCompact, placement, setPlacement } = useHeaderPlacement();
  const isSide = placement === "side";
  const [menuOpen, setMenuOpen] = useState(false);
  const isPanelOpen = isSide && menuOpen;

  const panelRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const collapseButtonRef = useRef<HTMLButtonElement>(null);
  /** The pressed button disappears with the change, so the focus has to move on. */
  const movesFocus = useRef(false);

  useEffect(() => {
    if (!movesFocus.current) return;
    movesFocus.current = false;
    (isSide ? menuButtonRef : collapseButtonRef).current?.focus({
      preventScroll: true,
    });
  }, [isSide]);

  useEffect(() => {
    if (!isPanelOpen) return;
    closeButtonRef.current?.focus({ preventScroll: true });
    const { style } = document.documentElement;
    const previousOverflow = style.overflow;
    style.overflow = "hidden";
    return () => {
      style.overflow = previousOverflow;
    };
  }, [isPanelOpen]);

  function closePanel() {
    // Before a dialog opens, so that the dialog can take the focus from here.
    menuButtonRef.current?.focus({ preventScroll: true });
    setMenuOpen(false);
  }

  function changePlacement(next: HeaderPlacement) {
    movesFocus.current = true;
    setMenuOpen(false);
    setPlacement(next);
  }

  function handlePanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      closePanel();
      return;
    }
    if (event.key !== "Tab") return;
    const stops = [
      ...(panelRef.current?.querySelectorAll<HTMLElement>(
        "button, select, [tabindex]",
      ) ?? []),
    ].filter((element) => element.tabIndex >= 0);
    const edge = event.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
  }

  /** Arrow keys also switch tabs, but keep the panel open to browse on. */
  function handlePanelNavClick(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as Element).closest("button")) closePanel();
  }

  const buildSelect = hasBuilds && (
    <div className="flex items-center gap-2">
      <label htmlFor="active-build-select" className="sr-only">
        {messages.header.buildSelectorLabel}
      </label>
      <Select
        id="active-build-select"
        size="md"
        fullWidth={isSide}
        value={activeBuildId ?? ""}
        onChange={(event) => {
          onSelectBuild(event.target.value);
          if (isSide) closePanel();
        }}
        className={isSide ? "!h-11" : "max-w-56 sm:max-w-80 lg:max-w-96"}
      >
        {activeBuildId === null && (
          <option value="" disabled>
            {messages.header.buildSelectorPlaceholder}
          </option>
        )}
        {builds.map((build) => (
          <option key={build.id} value={build.id}>
            {formatBuildOptionLabel(build)}
          </option>
        ))}
      </Select>
    </div>
  );

  const actionClassName = isSide ? "!h-11" : "";
  const actions = (
    <>
      {/* The start screen already shows the form. */}
      {activeBuildId !== null && (
        <Button
          variant="primary"
          size="md"
          fullWidth={isSide}
          className={actionClassName}
          onClick={() => {
            if (isSide) closePanel();
            onOpenCreateModal();
          }}
        >
          <span aria-hidden="true">+</span>
          <span>{messages.header.newBuild}</span>
        </Button>
      )}

      <Button
        variant="secondary"
        size="md"
        fullWidth={isSide}
        className={actionClassName}
        onClick={() => {
          if (isSide) closePanel();
          onOpenImportExport(hasBuilds ? "export" : "import");
        }}
      >
        {hasBuilds ? messages.header.importExport : messages.header.importOnly}
      </Button>
    </>
  );

  const localeControl = (
    <SegmentedControl
      ariaLabel={messages.header.languageLabel}
      size="md"
      value={locale}
      onChange={onChangeLocale}
      options={LOCALE_OPTIONS}
    />
  );

  if (isSide) {
    // Stays sticky without height: other views measure the space it covers.
    return (
      <header data-placement="side" className="sticky top-0 z-40 h-0">
        <Button
          ref={menuButtonRef}
          onClick={() => setMenuOpen(true)}
          aria-label={messages.header.openMenu}
          aria-haspopup="dialog"
          aria-expanded={isPanelOpen}
          className="!fixed bottom-4 left-4 !h-11 !w-11 !px-0"
        >
          <MenuIcon />
        </Button>

        <div
          aria-hidden="true"
          onClick={closePanel}
          className={`fixed inset-0 bg-black/75 transition-opacity duration-200 motion-reduce:transition-none ${
            isPanelOpen ? "" : "pointer-events-none opacity-0"
          }`}
        />

        {/* Stays mounted when closed: the tab panel is labelled by its tab. */}
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={messages.header.menuTitle}
          inert={!isPanelOpen}
          onKeyDown={handlePanelKeyDown}
          className={`fixed inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col overflow-y-auto overscroll-contain border-r border-border-card bg-surface-panel transition-transform duration-200 motion-reduce:transition-none ${
            isPanelOpen
              ? "shadow-[0_0_40px_rgba(0,0,0,0.8)]"
              : "-translate-x-full"
          }`}
        >
          <div className="ui-panel-header flex items-center gap-3 px-4 py-2.5">
            <AppEmblem />
            <div className="min-w-0 flex-1 text-sm font-semibold tracking-tight text-ink-primary">
              {messages.appTitle}
            </div>
            <Button
              ref={closeButtonRef}
              variant="ghost"
              onClick={closePanel}
              aria-label={messages.header.closeMenu}
              className="!h-11 !w-11 shrink-0 !px-0"
            >
              ✕
            </Button>
          </div>

          <div className="flex flex-1 flex-col gap-4 p-4">
            {buildSelect}
            <div onClick={handlePanelNavClick}>
              {renderWorkspaceNav("vertical")}
            </div>
            <div className="mt-auto space-y-2 border-t border-border-hairline pt-4">
              {actions}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {localeControl}
                <Button
                  variant="ghost"
                  onClick={() => changePlacement("top")}
                  className="!h-11 !px-2"
                >
                  <PlacementIcon target="top" />
                  {messages.header.moveToTop}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header
      data-placement="top"
      className="sticky top-0 z-30 border-b border-border-card bg-surface-panel/95 shadow-[0_2px_12px_rgba(0,0,0,0.45)] backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8 xl:px-10">
        <div className={`flex items-center gap-3 ${isCompact ? "w-full" : ""}`}>
          <AppEmblem />
          <div>
            <div className="text-sm font-semibold tracking-tight text-ink-primary sm:text-base">
              {messages.appTitle}
            </div>
            <div className="hidden text-xs text-ink-muted sm:block">
              {messages.appSubtitle}
            </div>
          </div>
          {isCompact && (
            <Button
              ref={collapseButtonRef}
              onClick={() => changePlacement("side")}
              aria-label={messages.header.moveToSide}
              title={messages.header.moveToSide}
              className="ml-auto !h-11 !w-11 shrink-0 !px-0"
            >
              <PlacementIcon target="side" />
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {buildSelect}
          {actions}
          {localeControl}
        </div>
      </div>

      {renderWorkspaceNav("horizontal")}
    </header>
  );
}
