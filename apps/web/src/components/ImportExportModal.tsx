import {
  parseBuildPlanJson,
  serializeBuildPlanJson,
  type BuildPlan,
  type BuildPlanValidationIssue,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { UiMessages } from "../i18n/messages";
import { getPobImportCopy } from "../i18n/pob-import";
import { buildExportFilename } from "../storage/build-storage";
import { downloadJson } from "../storage/download-json";
import {
  leaveOutPresentBuilds,
  readBuildsBackup,
  type NewBuildsBackup,
} from "../storage/read-builds-backup";
import {
  BackupImportResult,
  BackupProblems,
  IssueText,
} from "./BackupImportResult";
import { PobImportPanel } from "./PobImportPanel";
import { Button, Callout, SegmentedControl } from "./ui";

export type ImportExportTab = "import" | "pob" | "export";

interface ImportExportModalProps {
  readonly activeBuild: BuildPlan | null;
  /** All builds of the planner. */
  readonly builds: readonly BuildPlan[];
  readonly initialTab: ImportExportTab;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  /** With null as `activeBuildId` the selected build stays as it is. */
  readonly onImportSuccess: (
    importedPlans: readonly BuildPlan[],
    activeBuildId: string | null,
  ) => void;
  readonly onClose: () => void;
}

export function ImportExportModal({
  activeBuild,
  builds: existingBuilds,
  initialTab,
  skills,
  supports,
  locale,
  messages,
  onImportSuccess,
  onClose,
}: ImportExportModalProps) {
  const [activeTab, setActiveTab] = useState<ImportExportTab>(
    initialTab === "export" && !activeBuild ? "import" : initialTab,
  );
  const [rawImportText, setRawImportText] = useState("");
  const [validationIssues, setValidationIssues] = useState<
    readonly BuildPlanValidationIssue[]
  >([]);
  /** A backup of which something was left out. */
  const [backup, setBackup] = useState<NewBuildsBackup | null>(null);
  const [olderAdded, setOlderAdded] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportTextRef = useRef<HTMLTextAreaElement | null>(null);
  const copyResetTimerRef = useRef<number | null>(null);
  /** Another tab can change the builds while a file is being read. */
  const existingBuildsRef = useRef(existingBuilds);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    existingBuildsRef.current = existingBuilds;
  }, [existingBuilds]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const exportedJson = activeBuild ? serializeBuildPlanJson(activeBuild) : "";

  function handleDownloadJson() {
    if (!activeBuild) return;
    downloadJson(exportedJson, buildExportFilename(activeBuild));
  }

  async function handleCopyJson() {
    if (!exportedJson) return;
    try {
      await navigator.clipboard.writeText(exportedJson);
      setCopyFailed(false);
      setCopied(true);
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = window.setTimeout(() => {
        copyResetTimerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      // No clipboard access (blocked or insecure context): select the text for manual copying.
      setCopied(false);
      setCopyFailed(true);
      exportTextRef.current?.focus();
      exportTextRef.current?.select();
    }
  }

  function clearImportErrors() {
    setFileError(null);
    setValidationIssues([]);
    setBackup(null);
    setOlderAdded(false);
  }

  function attemptImport(rawText: string) {
    clearImportErrors();
    const parsed = parseBuildPlanJson(rawText);
    if (parsed.ok) {
      onImportSuccess([parsed.buildPlan], parsed.buildPlan.id);
      onClose();
      return;
    }
    const readBackup = readBuildsBackup(rawText);
    if (!readBackup) {
      setValidationIssues(parsed.issues);
      return;
    }

    const newBackup = leaveOutPresentBuilds(
      readBackup,
      existingBuildsRef.current,
    );
    const { builds, activeBuildId, alreadyPresent, olderVersions, problems } =
      newBackup;
    if (builds.length > 0) onImportSuccess(builds, activeBuildId);
    const leftOut =
      alreadyPresent.length + olderVersions.length + problems.length;
    if (builds.length > 0 && leftOut === 0) {
      onClose();
    } else {
      setBackup(newBackup);
    }
  }

  function addOlderVersions(backup: NewBuildsBackup) {
    onImportSuccess(
      backup.olderVersions.map(({ build }) => build),
      null,
    );
    setOlderAdded(true);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset input value so selecting the same file again re-triggers onChange
    event.target.value = "";
    if (!file) return;

    clearImportErrors();

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setRawImportText(content);
      attemptImport(content);
    };
    reader.onerror = () => {
      setFileError(messages.importExport.fileReadError);
    };
    reader.readAsText(file);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-border-brass/80 bg-surface-elevated shadow-[inset_0_0_0_1px_#0d0b08,0_20px_50px_rgba(0,0,0,0.8)]">
        {/* Header */}
        <div className="ui-panel-header flex items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
          <h2
            id="import-export-modal-title"
            className="font-display text-sm font-semibold tracking-[0.08em] text-accent-brass-bright uppercase"
          >
            {messages.importExport.modalTitle}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={messages.importExport.close}
            className="!px-2"
          >
            ✕
          </Button>
        </div>

        {/* Mode Switcher */}
        <div className="border-b border-border-hairline bg-surface-panel/75 px-5 py-2.5 sm:px-6">
          <SegmentedControl
            ariaLabel={messages.importExport.modalTitle}
            size="md"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: "import", label: messages.importExport.tabImport },
              { value: "pob", label: getPobImportCopy(locale).tab },
              { value: "export", label: messages.importExport.tabExport },
            ]}
          />
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 sm:p-6">
          {activeTab === "export" ? (
            activeBuild ? (
              <div className="space-y-4">
                <p className="text-sm text-ink-secondary">
                  {messages.importExport.exportHint}
                </p>

                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" onClick={handleDownloadJson}>
                    {messages.importExport.downloadButton}
                  </Button>
                  <Button variant="secondary" onClick={handleCopyJson}>
                    {copied
                      ? messages.importExport.copiedFeedback
                      : messages.importExport.copyButton}
                  </Button>
                </div>

                {copyFailed && (
                  <Callout tone="crimson" role="alert">
                    {messages.importExport.copyError}
                  </Callout>
                )}

                <textarea
                  ref={exportTextRef}
                  readOnly
                  rows={12}
                  value={exportedJson}
                  aria-label={messages.importExport.tabExport}
                  className="ui-inset-field w-full p-3.5 font-mono text-xs leading-relaxed text-ink-secondary focus:outline-none"
                />
              </div>
            ) : (
              <p className="text-sm text-ink-muted">
                {messages.importExport.noActiveBuildToExport}
              </p>
            )
          ) : activeTab === "pob" ? (
            <PobImportPanel
              skills={skills}
              supports={supports}
              locale={locale}
              messages={messages}
              onImport={(plan) => {
                onImportSuccess([plan], plan.id);
                onClose();
              }}
              onClose={onClose}
            />
          ) : backup &&
            backup.builds.length + backup.alreadyPresent.length > 0 ? (
            <BackupImportResult
              backup={backup}
              locale={locale}
              messages={messages}
              olderAdded={olderAdded}
              onAddOlder={() => addOlderVersions(backup)}
              onClose={onClose}
            />
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-ink-secondary">
                {messages.importExport.importHint}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {messages.importExport.uploadFileButton}
                </Button>
              </div>

              <div>
                <label
                  htmlFor="import-json-textarea"
                  className="mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase"
                >
                  {messages.importExport.pasteLabel}
                </label>
                <textarea
                  id="import-json-textarea"
                  rows={10}
                  value={rawImportText}
                  placeholder={messages.importExport.pastePlaceholder}
                  onChange={(event) => {
                    setRawImportText(event.target.value);
                    clearImportErrors();
                  }}
                  className="ui-inset-field w-full p-3.5 font-mono text-xs leading-relaxed focus:outline-none"
                />
              </div>

              {(fileError || validationIssues.length > 0) && (
                <Callout
                  tone="crimson"
                  role="alert"
                  title={messages.importExport.errorHeading}
                >
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-xs">
                    {fileError && <li>{fileError}</li>}
                    {validationIssues.map((issue, index) => (
                      <li key={`${issue.code}-${issue.path}-${index}`}>
                        <IssueText issue={issue} locale={locale} />
                      </li>
                    ))}
                  </ul>
                </Callout>
              )}

              {backup && (
                <Callout
                  tone="crimson"
                  role="alert"
                  title={messages.importExport.errorHeading}
                >
                  {backup.problems.length > 0 ? (
                    <BackupProblems
                      backup={backup}
                      locale={locale}
                      messages={messages}
                    />
                  ) : (
                    messages.importExport.backupEmpty
                  )}
                </Callout>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={onClose}>
                  {messages.importExport.close}
                </Button>
                <Button
                  variant="primary"
                  onClick={() => attemptImport(rawImportText)}
                >
                  {messages.importExport.importButton}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
