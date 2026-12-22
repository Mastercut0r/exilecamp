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
import {
  Button,
  SectionPanel,
  Select,
  StatusBadge,
  TextInput,
  ToggleChip,
} from "./ui";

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
    <SectionPanel
      aria-labelledby="build-profile-heading"
      title={
        <span id="build-profile-heading">{messages.profile.sectionTitle}</span>
      }
      headerMeta={
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusBadge variant="saved">
            {messages.profile.savedLocallyBadge}
          </StatusBadge>
          <StatusBadge
            variant="meta"
            items={[`${messages.profile.schemaLabel} v${build.schemaVersion}`]}
          />
        </div>
      }
      headerAction={
        <>
          <Button variant="secondary" size="sm" onClick={onDuplicateBuild}>
            {messages.profile.duplicateBuild}
          </Button>
          <Button variant="secondary" size="sm" onClick={onExportBuild}>
            {messages.profile.exportJson}
          </Button>
          {!confirmingDelete ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmingDelete(true)}
            >
              {messages.profile.deleteBuild}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-accent-crimson-rim/65 bg-[#2e0f0f]/80 px-2.5 py-1">
              <span className="text-xs font-medium text-[#f8d8d4]">
                {messages.profile.deleteConfirmPrompt}
              </span>
              <Button variant="danger" size="sm" onClick={onDeleteBuild}>
                {messages.profile.deleteConfirmAction}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmingDelete(false)}
              >
                {messages.profile.cancel}
              </Button>
            </div>
          )}
        </>
      }
      padding="md"
    >
      {/* Build metadata controls */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="profile-build-name"
            className="mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase"
          >
            {messages.profile.buildNameLabel}
          </label>
          <TextInput
            id="profile-build-name"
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
            className="font-medium"
          />
        </div>

        <div>
          <label
            htmlFor="profile-build-class"
            className="mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase"
          >
            {messages.profile.classLabel}
          </label>
          <Select
            id="profile-build-class"
            fullWidth
            value={build.meta.className}
            onChange={(event) => handleClassChange(event.target.value)}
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
          </Select>
        </div>

        <div>
          <label
            htmlFor="profile-build-ascendancy"
            className="mb-1.5 block text-xs font-medium tracking-wider text-ink-muted uppercase"
          >
            {messages.profile.ascendancyLabel}
          </label>
          <Select
            id="profile-build-ascendancy"
            fullWidth
            value={build.meta.ascendancyName ?? ""}
            onChange={(event) =>
              onUpdateMeta({
                ascendancyName:
                  event.target.value.length > 0 ? event.target.value : null,
              })
            }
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
          </Select>
        </div>
      </div>

      {/* Active focus tags */}
      <div className="mt-5 rounded-[var(--radius-card)] border border-border-hairline bg-surface-inset/75 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-xs font-semibold tracking-[0.06em] text-accent-brass-bright uppercase">
            {messages.profile.activeTagsHeading} ({build.focusTags.length})
          </h3>
          {build.focusTags.length > 0 && (
            <Button variant="ghost" size="sm" onClick={onClearAllFocusTags}>
              {messages.profile.clearAllTags}
            </Button>
          )}
        </div>

        {build.focusTags.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {messages.profile.activeTagsEmpty}
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {build.focusTags.map((tagId) => {
              const isCurated = getFocusTagDefinition(tagId) !== undefined;
              const label = getFocusTagLabel(tagId, locale);
              return (
                <ToggleChip
                  key={tagId}
                  size="sm"
                  selected
                  onToggle={() => onToggleFocusTag(tagId)}
                  ariaLabel={`${messages.profile.removeTagAriaPrefix} ${label}`}
                >
                  <span>{label}</span>
                  {!isCurated && (
                    <span className="ml-1.5 rounded-[var(--radius-chip)] bg-[#ece4d4]/[0.08] px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-ink-secondary uppercase">
                      {messages.profile.customTagBadge}
                    </span>
                  )}
                </ToggleChip>
              );
            })}
          </div>
        )}
      </div>

      {/* Categorized clickable focus tag picker */}
      <div className="mt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink-primary">
            {messages.profile.pickerHeading}
          </h3>
          <p className="text-xs text-ink-muted">
            {messages.profile.pickerHint}
          </p>
        </div>

        <div className="mt-3.5 space-y-3.5">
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
                <div className="pt-1.5 text-xs font-medium tracking-wider text-ink-muted uppercase">
                  {categoryTitle}
                </div>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const isActive = activeTagSet.has(tag.id);
                    const label = getFocusTagLabel(tag.id, locale);
                    return (
                      <ToggleChip
                        key={tag.id}
                        size="sm"
                        selected={isActive}
                        onToggle={() => onToggleFocusTag(tag.id)}
                      >
                        {label}
                      </ToggleChip>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SectionPanel>
  );
}
