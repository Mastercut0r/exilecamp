import {
  parseBuildPlanJson,
  resolveLocalizedText,
  serializeBuildPlanJson,
  type BuildPlan,
  type BuildPlanValidationIssue,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { UiMessages } from "../i18n/messages";
import { buildExportFilename } from "../storage/build-storage";
import { Button, Callout, SegmentedControl } from "./ui";

interface ImportExportModalProps {
  readonly activeBuild: BuildPlan | null;
  readonly initialTab: "import" | "export";
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onImportSuccess: (importedPlan: BuildPlan) => void;
  readonly onClose: () => void;
}

export function ImportExportModal({
  activeBuild,
  initialTab,
  locale,
  messages,
  onImportSuccess,
  onClose,
}: ImportExportModalProps) {
  const [activeTab, setActiveTab] = useState<"import" | "export">(
    initialTab === "export" && activeBuild ? "export" : "import",
  );
  const [rawImportText, setRawImportText] = useState("");
  const [validationIssues, setValidationIssues] = useState<
    readonly BuildPlanValidationIssue[]
  >([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportTextRef = useRef<HTMLTextAreaElement | null>(null);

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
    const blob = new Blob([exportedJson], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = buildExportFilename(activeBuild);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function handleCopyJson() {
    if (!exportedJson) return;
    try {
      await navigator.clipboard.writeText(exportedJson);
      setCopyFailed(false);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // No clipboard access (blocked or insecure context): select the text for manual copying.
      setCopied(false);
      setCopyFailed(true);
      exportTextRef.current?.focus();
      exportTextRef.current?.select();
    }
  }

  function attemptImport(rawText: string) {
    setFileError(null);
    const parsed = parseBuildPlanJson(rawText);
    if (!parsed.ok) {
      setValidationIssues(parsed.issues);
      return;
    }

    setValidationIssues([]);
    onImportSuccess(parsed.buildPlan);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset input value so selecting the same file again re-triggers onChange
    event.target.value = "";
    if (!file) return;

    setFileError(null);
    setValidationIssues([]);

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
                    if (validationIssues.length > 0) setValidationIssues([]);
                    if (fileError) setFileError(null);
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
                        {issue.path !== "$" && (
                          <code className="mr-1.5 rounded-[var(--radius-chip)] bg-accent-crimson/[0.16] px-1.5 py-0.5 font-mono text-[#f8d8d4]">
                            {issue.path}
                          </code>
                        )}
                        {resolveLocalizedText(issue.message, locale)}
                      </li>
                    ))}
                  </ul>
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
