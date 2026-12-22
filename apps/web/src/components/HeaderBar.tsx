import type { BuildPlan, SupportedLocale } from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";

interface HeaderBarProps {
  readonly builds: readonly BuildPlan[];
  readonly activeBuildId: string | null;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onSelectBuild: (buildId: string) => void;
  readonly onOpenCreateModal: () => void;
  readonly onOpenImportExport: (initialTab: "import" | "export") => void;
  readonly onChangeLocale: (locale: SupportedLocale) => void;
}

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
  onSelectBuild,
  onOpenCreateModal,
  onOpenImportExport,
  onChangeLocale,
}: HeaderBarProps) {
  const hasBuilds = builds.length > 0;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8 xl:px-10">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-sm font-bold tracking-wider text-amber-300 shadow-inner shadow-amber-500/10"
          >
            P2
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
              {messages.appTitle}
            </div>
            <div className="hidden text-xs text-slate-300 sm:block">
              {messages.appSubtitle}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {hasBuilds && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="active-build-select"
                className="sr-only"
              >
                {messages.header.buildSelectorLabel}
              </label>
              <select
                id="active-build-select"
                value={activeBuildId ?? ""}
                onChange={(event) => onSelectBuild(event.target.value)}
                className="max-w-56 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 transition hover:border-slate-600 focus:border-amber-400 focus:outline-none sm:max-w-80 lg:max-w-96"
              >
                {builds.map((build) => (
                  <option key={build.id} value={build.id}>
                    {formatBuildOptionLabel(build)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasBuilds && (
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
            >
              <span aria-hidden="true">+</span>
              <span>{messages.header.newBuild}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenImportExport(hasBuilds ? "export" : "import")}
            className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
          >
            {hasBuilds
              ? messages.header.importExport
              : messages.header.importOnly}
          </button>

          <div
            role="group"
            aria-label={messages.header.languageLabel}
            className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs font-semibold"
          >
            {(["en", "de"] as const).map((code) => {
              const active = locale === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeLocale(code)}
                  className={`rounded-md px-2 py-1 uppercase transition ${
                    active
                      ? "bg-amber-500/20 text-amber-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {code}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}
