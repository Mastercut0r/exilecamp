import {
  FOCUS_TAG_CATEGORY_META,
  getFocusTagDefinition,
  getFocusTagLabel,
  getFocusTagsByCategory,
  resolveLocalizedText,
  type BuildPlan,
  type PassiveClassDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useState } from "react";
import type { UiMessages } from "../i18n/messages";

interface BuildProfileCardProps {
  readonly build: BuildPlan;
  readonly classes: readonly PassiveClassDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onUpdateMeta: (patch: {
    readonly name?: string;
    readonly className?: string;
    readonly ascendancyName?: string | null;
  }) => void;
  readonly onToggleFocusTag: (tagId: string) => void;
  readonly onClearAllFocusTags: () => void;
  readonly onDuplicateBuild: () => void;
  readonly onExportBuild: () => void;
  readonly onDeleteBuild: () => void;
}

export function BuildProfileCard({
  build,
  classes,
  locale,
  messages,
  onUpdateMeta,
  onToggleFocusTag,
  onClearAllFocusTags,
  onDuplicateBuild,
  onExportBuild,
  onDeleteBuild,
}: BuildProfileCardProps) {
  const [nameDraft, setNameDraft] = useState(build.meta.name);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setNameDraft(build.meta.name);
    setConfirmingDelete(false);
  }, [build.id, build.meta.name]);

  const selectedClass = classes.find(
    (item) => item.name === build.meta.className,
  );
  const ascendancies = selectedClass?.ascendancies ?? [];
  const activeTagSet = new Set(build.focusTags);

  function commitNameDraft() {
    const trimmed = nameDraft.trim();
    if (trimmed.length === 0) {
      setNameDraft(build.meta.name);
      return;
    }
    if (trimmed !== build.meta.name) {
      onUpdateMeta({ name: trimmed });
    }
  }

  function handleClassChange(nextClassName: string) {
    const nextClassDef = classes.find((item) => item.name === nextClassName);
    const keepAscendancy =
      build.meta.ascendancyName !== undefined &&
      (nextClassDef?.ascendancies.includes(build.meta.ascendancyName) ?? false);

    onUpdateMeta({
      className: nextClassName,
      ascendancyName: keepAscendancy ? build.meta.ascendancyName : null,
    });
  }

  return (
    <section
      aria-labelledby="build-profile-heading"
      className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 shadow-xl shadow-black/20 sm:p-6"
    >
      {/* Top header + actions */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1
              id="build-profile-heading"
              className="text-lg font-semibold tracking-tight text-slate-100 sm:text-xl"
            >
              {messages.profile.sectionTitle}
            </h1>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
              {messages.profile.savedLocallyBadge}
            </span>
            <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-xs font-mono text-slate-400">
              {messages.profile.schemaLabel} v{build.schemaVersion}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onDuplicateBuild}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            {messages.profile.duplicateBuild}
          </button>
          <button
            type="button"
            onClick={onExportBuild}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            {messages.profile.exportJson}
          </button>
          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:border-rose-500/60 hover:bg-rose-500/20"
            >
              {messages.profile.deleteBuild}
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-1">
              <span className="text-xs text-rose-200">
                {messages.profile.deleteConfirmPrompt}
              </span>
              <button
                type="button"
                onClick={onDeleteBuild}
                className="rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white transition hover:bg-rose-500"
              >
                {messages.profile.deleteConfirmAction}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="rounded px-2 py-0.5 text-xs text-slate-300 transition hover:bg-slate-800"
              >
                {messages.profile.cancel}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Build metadata controls */}
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="profile-build-name"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            {messages.profile.buildNameLabel}
          </label>
          <input
            id="profile-build-name"
            type="text"
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={commitNameDraft}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                setNameDraft(build.meta.name);
                event.currentTarget.blur();
              }
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-medium text-slate-100 transition focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-build-class"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            {messages.profile.classLabel}
          </label>
          <select
            id="profile-build-class"
            value={build.meta.className}
            onChange={(event) => handleClassChange(event.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 transition focus:border-amber-400 focus:outline-none"
          >
            {!selectedClass && (
              <option value={build.meta.className}>
                {build.meta.className}
              </option>
            )}
            {classes.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="profile-build-ascendancy"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            {messages.profile.ascendancyLabel}
          </label>
          <select
            id="profile-build-ascendancy"
            value={build.meta.ascendancyName ?? ""}
            onChange={(event) =>
              onUpdateMeta({
                ascendancyName:
                  event.target.value.length > 0 ? event.target.value : null,
              })
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 transition focus:border-amber-400 focus:outline-none"
          >
            <option value="">{messages.profile.ascendancyNone}</option>
            {build.meta.ascendancyName &&
              !ascendancies.includes(build.meta.ascendancyName) && (
                <option value={build.meta.ascendancyName}>
                  {build.meta.ascendancyName}
                </option>
              )}
            {ascendancies.map((asc) => (
              <option key={asc} value={asc}>
                {asc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Active focus tags */}
      <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            {messages.profile.activeTagsHeading} ({build.focusTags.length})
          </h2>
          {build.focusTags.length > 0 && (
            <button
              type="button"
              onClick={onClearAllFocusTags}
              className="text-xs text-slate-400 transition hover:text-slate-200"
            >
              {messages.profile.clearAllTags}
            </button>
          )}
        </div>

        {build.focusTags.length === 0 ? (
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            {messages.profile.activeTagsEmpty}
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {build.focusTags.map((tagId) => {
              const isCurated = getFocusTagDefinition(tagId) !== undefined;
              const label = getFocusTagLabel(tagId, locale);
              return (
                <button
                  key={tagId}
                  type="button"
                  onClick={() => onToggleFocusTag(tagId)}
                  aria-label={`${messages.profile.removeTagAriaPrefix} ${label}`}
                  className="group inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-sm font-medium text-amber-200 transition hover:border-amber-300 hover:bg-amber-500/25"
                >
                  <span>{label}</span>
                  {!isCurated && (
                    <span className="rounded bg-slate-800/80 px-1.5 py-0.2 text-[10px] uppercase tracking-wide text-slate-300">
                      {messages.profile.customTagBadge}
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="text-amber-300/70 transition group-hover:text-amber-100"
                  >
                    ×
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Categorized clickable focus tag picker */}
      <div className="mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-200">
            {messages.profile.pickerHeading}
          </h2>
          <p className="text-xs text-slate-400">
            {messages.profile.pickerHint}
          </p>
        </div>

        <div className="mt-4 space-y-4">
          {FOCUS_TAG_CATEGORY_META.map((categoryMeta) => {
            const tags = getFocusTagsByCategory(categoryMeta.id);
            const categoryTitle =
              resolveLocalizedText(categoryMeta.label, locale) ??
              categoryMeta.id;

            return (
              <div
                key={categoryMeta.id}
                className="grid gap-2 sm:grid-cols-[11rem_1fr] sm:items-start"
              >
                <div className="pt-1 text-xs font-medium uppercase tracking-wider text-slate-400">
                  {categoryTitle}
                </div>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const isActive = activeTagSet.has(tag.id);
                    const label = getFocusTagLabel(tag.id, locale);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => onToggleFocusTag(tag.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition focus:outline-none focus:ring-2 focus:ring-amber-400/50 ${
                          isActive
                            ? "border-amber-400/70 bg-amber-500/20 text-amber-200 shadow-sm shadow-amber-500/10"
                            : "border-slate-700/90 bg-slate-900 text-slate-300 hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
                        }`}
                      >
                        {isActive ? "✓ " : "+ "}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
