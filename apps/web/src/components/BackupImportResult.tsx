import {
  resolveLocalizedText,
  type BuildPlan,
  type BuildPlanValidationIssue,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useRef } from "react";
import type { UiMessages } from "../i18n/messages";
import type { BuildsBackup, NewBuildsBackup } from "../storage/read-builds-backup";
import { Button, Callout } from "./ui";

interface BackupProps {
  readonly backup: BuildsBackup;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}

export function IssueText({
  issue,
  locale,
}: {
  readonly issue: Pick<BuildPlanValidationIssue, "path" | "message">;
  readonly locale: SupportedLocale;
}) {
  return (
    <>
      {issue.path !== "$" && (
        <code className="mr-1.5 rounded-[var(--radius-chip)] bg-accent-crimson/[0.16] px-1.5 py-0.5 font-mono text-[#f8d8d4]">
          {issue.path}
        </code>
      )}
      {resolveLocalizedText(issue.message, locale)}
    </>
  );
}

/** "1, 3–5" for [1, 3, 4, 5]. */
function formatLines(lines: readonly number[]): string {
  const ranges: [number, number][] = [];
  for (const line of lines) {
    const last = ranges.at(-1);
    if (last && last[1] === line - 1) last[1] = line;
    else ranges.push([line, line]);
  }
  return ranges
    .map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`))
    .join(", ");
}

/** Which builds of the file could not be imported, and why. */
export function BackupProblems({ backup, locale, messages }: BackupProps) {
  const text = messages.importExport;
  return (
    <ul className="mt-1 list-disc space-y-2 pl-5 text-xs">
      {backup.problems.map(({ lines, build, reasons, importedFromLine }, index) => (
        <li key={index} className="break-words">
          <strong className="text-ink-primary">
            {build
              ? (build.name ?? text.backupBuildPosition(build.position))
              : text.backupWholeLine}
          </strong>
          {backup.lineCount > 1 &&
            ` (${text.backupLines(formatLines(lines), lines.length)})`}
          <ul className="mt-1 space-y-1">
            {reasons.map((reason, reasonIndex) => (
              <li key={reasonIndex}>
                <IssueText issue={reason} locale={locale} />
              </li>
            ))}
          </ul>
          {importedFromLine !== null && backup.lineCount > 1 && (
            <p className="mt-1">{text.backupImportedInstead(importedFromLine)}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

function BuildNames({ builds }: { readonly builds: readonly BuildPlan[] }) {
  return (
    <p className="break-words">
      {builds.map(({ meta }) => meta.name).join(", ")}
    </p>
  );
}

/** Shown after an import that left something out. */
export function BackupImportResult({
  backup,
  locale,
  messages,
  olderAdded,
  onAddOlder,
  onClose,
}: BackupProps & {
  readonly backup: NewBuildsBackup;
  readonly olderAdded: boolean;
  readonly onAddOlder: () => void;
  readonly onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const { alreadyPresent, builds, olderVersions, problems } = backup;
  const text = messages.importExport;

  // The button that had the focus is gone.
  useEffect(() => closeRef.current?.focus(), [olderAdded]);

  return (
    <div className="space-y-4">
      {builds.length > 0 && (
        <Callout tone="jade" role="status" title={text.backupImported(builds.length)}>
          <BuildNames builds={builds} />
        </Callout>
      )}

      {alreadyPresent.length > 0 && (
        <Callout tone="brass" role="status" title={text.backupPresentTitle}>
          <p>{text.backupPresentHint}</p>
          <BuildNames builds={alreadyPresent} />
        </Callout>
      )}

      {problems.length > 0 && (
        <Callout tone="crimson" role="alert" title={text.backupProblems}>
          <BackupProblems backup={backup} locale={locale} messages={messages} />
        </Callout>
      )}

      {olderVersions.length > 0 && (
        <Callout tone="brass" role="status" title={text.backupOlderTitle}>
          <p>{olderAdded ? text.backupOlderAdded : text.backupOlderHint}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {olderVersions.map(({ build, line }, index) => (
              <li key={index} className="break-words">
                {build.meta.name} ({text.backupLines(`${line}`, 1)})
              </li>
            ))}
          </ul>
          {!olderAdded && (
            <Button
              size="sm"
              className="mt-2"
              onClick={onAddOlder}
            >
              {text.backupAddOlder(olderVersions.length)}
            </Button>
          )}
        </Callout>
      )}

      <div className="flex justify-end pt-1">
        <Button ref={closeRef} variant="primary" onClick={onClose}>
          {text.close}
        </Button>
      </div>
    </div>
  );
}
