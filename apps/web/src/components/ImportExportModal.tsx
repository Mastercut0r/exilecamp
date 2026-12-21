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
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; ignore silently.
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/60">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-6 py-4">
          <h2
            id="import-export-modal-title"
            className="text-lg font-semibold text-slate-100"
          >
            {messages.importExport.modalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={messages.importExport.close}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-slate-800 px-6 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab("import")}
            className={`border-b-2 px-3 py-2 text-sm font-medium transition ${
              activeTab === "import"
                ? "border-amber-400 text-amber-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            {messages.importExport.tabImport}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("export")}
            className={`border-b-2 px-3 py-2 text-sm font-medium transition ${
              activeTab === "export"
                ? "border-amber-400 text-amber-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            {messages.importExport.tabExport}
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6">
          {activeTab === "export" ? (
            activeBuild ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-300">
                  {messages.importExport.exportHint}
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
                  >
                    {messages.importExport.downloadButton}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                  >
                    {copied
                      ? messages.importExport.copiedFeedback
                      : messages.importExport.copyButton}
                  </button>
                </div>

                <textarea
                  readOnly
                  rows={12}
                  value={exportedJson}
                  aria-label={messages.importExport.tabExport}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3.5 font-mono text-xs text-slate-300 focus:border-amber-400 focus:outline-none"
                />
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                {messages.importExport.noActiveBuildToExport}
              </p>
            )
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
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
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 transition hover:border-amber-400/60 hover:bg-slate-700"
                >
                  {messages.importExport.uploadFileButton}
                </button>
              </div>

              <div>
                <label
                  htmlFor="import-json-textarea"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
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
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {(fileError || validationIssues.length > 0) && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-4 text-sm text-rose-200"
                >
                  <div className="font-semibold text-rose-100">
                    {messages.importExport.errorHeading}
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                    {fileError && <li>{fileError}</li>}
                    {validationIssues.map((issue, index) => (
                      <li key={`${issue.code}-${issue.path}-${index}`}>
                        {issue.path !== "$" && (
                          <code className="mr-1.5 rounded bg-rose-900/70 px-1 py-0.5 text-rose-100">
                            {issue.path}
                          </code>
                        )}
                        {resolveLocalizedText(issue.message, locale)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
                >
                  {messages.importExport.close}
                </button>
                <button
                  type="button"
                  onClick={() => attemptImport(rawImportText)}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
                >
                  {messages.importExport.importButton}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
