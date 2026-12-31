import { useState } from "react";
import { getUiMessages, type UiMessages } from "../i18n/messages";
import { readStoredLocale } from "../i18n/useLocale";
import {
  RAW_BUILDS_FILENAME,
  exportRawBuilds,
  type RawBuildsExportResult,
} from "../storage/raw-builds-export";
import { Button, Callout, SectionPanel } from "./ui";

interface ErrorNoticeProps {
  readonly scope: "app" | "tab";
  readonly error: unknown;
  readonly messages: UiMessages;
}

/** Must not read any build data, because that data may be what caused the error. */
export function ErrorNotice({ scope, error, messages }: ErrorNoticeProps) {
  const copy = messages.errorView;
  const [exportResult, setExportResult] =
    useState<RawBuildsExportResult | null>(null);
  const exportFeedback: Readonly<Record<RawBuildsExportResult, string>> = {
    started: `${copy.exportStarted} ${RAW_BUILDS_FILENAME}`,
    empty: copy.exportEmpty,
    failed: copy.exportFailed,
  };

  return (
    <SectionPanel
      title={scope === "app" ? copy.appTitle : copy.tabTitle}
      bodyClassName="space-y-4"
      data-testid={`error-view-${scope}`}
    >
      <Callout tone="crimson" role="alert">
        <p className="text-sm">
          {scope === "app" ? copy.appDescription : copy.tabDescription}
        </p>
      </Callout>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => window.location.reload()}>
          {copy.reloadButton}
        </Button>
        <Button
          variant="secondary"
          onClick={() => setExportResult(exportRawBuilds())}
        >
          {copy.exportButton}
        </Button>
      </div>

      <p className="text-xs text-ink-secondary">{copy.exportHint}</p>
      <p role="status" className="text-sm text-ink-primary empty:hidden">
        {exportResult !== null && exportFeedback[exportResult]}
      </p>

      {error instanceof Error && error.message !== "" && (
        <p className="border-t border-border-hairline pt-3 font-mono text-xs break-words text-ink-secondary">
          {copy.technicalDetails} {error.message}
        </p>
      )}
    </SectionPanel>
  );
}

/** Replaces the whole app, so it finds out the language itself. */
export function AppErrorView({ error }: { readonly error: unknown }) {
  const locale = readStoredLocale();
  return (
    <main
      lang={locale}
      className="mx-auto min-h-screen max-w-2xl px-4 py-10 text-ink-primary sm:py-20"
    >
      <ErrorNotice
        scope="app"
        error={error}
        messages={getUiMessages(locale)}
      />
    </main>
  );
}
