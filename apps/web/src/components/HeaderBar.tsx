import type { BuildPlan, SupportedLocale } from "@poe2-planner/domain";
import type { ReactNode } from "react";
import type { UiMessages } from "../i18n/messages";
import type { ImportExportTab } from "./ImportExportModal";
import { Button, SegmentedControl, Select } from "./ui";

interface HeaderBarProps {
  readonly builds: readonly BuildPlan[];
  readonly activeBuildId: string | null;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly workspaceNav?: ReactNode;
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

export function HeaderBar({
  builds,
  activeBuildId,
  locale,
  messages,
  workspaceNav,
  onSelectBuild,
  onOpenCreateModal,
  onOpenImportExport,
  onChangeLocale,
}: HeaderBarProps) {
  const hasBuilds = builds.length > 0;

  return (
    <header className="sticky top-0 z-30 border-b border-border-card bg-surface-panel/95 shadow-[0_2px_12px_rgba(0,0,0,0.45)] backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8 xl:px-10">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border-brass bg-gradient-to-b from-[#2b2317] to-[#17130d] text-sm font-bold tracking-[0.08em] text-accent-brass-bright shadow-[inset_0_0_0_1px_#0c0a07,inset_0_1px_0_1px_rgba(227,200,136,0.14),0_1px_3px_rgba(0,0,0,0.5)]"
          >
            P2
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-ink-primary sm:text-base">
              {messages.appTitle}
            </div>
            <div className="hidden text-xs text-ink-muted sm:block">
              {messages.appSubtitle}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {hasBuilds && (
            <div className="flex items-center gap-2">
              <label htmlFor="active-build-select" className="sr-only">
                {messages.header.buildSelectorLabel}
              </label>
              <Select
                id="active-build-select"
                size="md"
                value={activeBuildId ?? ""}
                onChange={(event) => onSelectBuild(event.target.value)}
                className="max-w-56 sm:max-w-80 lg:max-w-96"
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
          )}

          {/* The start screen already shows the form. */}
          {activeBuildId !== null && (
            <Button variant="primary" size="md" onClick={onOpenCreateModal}>
              <span aria-hidden="true">+</span>
              <span>{messages.header.newBuild}</span>
            </Button>
          )}

          <Button
            variant="secondary"
            size="md"
            onClick={() => onOpenImportExport(hasBuilds ? "export" : "import")}
          >
            {hasBuilds
              ? messages.header.importExport
              : messages.header.importOnly}
          </Button>

          <SegmentedControl
            ariaLabel={messages.header.languageLabel}
            size="md"
            value={locale}
            onChange={onChangeLocale}
            options={LOCALE_OPTIONS}
          />
        </div>
      </div>

      {workspaceNav}
    </header>
  );
}
