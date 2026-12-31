import {
  type ProfilePlausibilityCatalogIndex,
  type BuildProfileUpdate,
  type BuildPlan,
  type PassiveClassDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useRef, useState } from "react";
import type { UiMessages } from "../i18n/messages";
import type { loadPassiveTree } from "../state/passive-tree-loader";
import { useAscendancyChange } from "../state/use-ascendancy-change";
import { AscendancyChangeNotice } from "./AscendancyChangeNotice";
import { Button, SectionPanel, Select, StatusBadge, TextInput } from "./ui";

import { ProfileOverview } from "./ProfileOverview";
import { ProfileEditor } from "./ProfileEditor";

interface BuildProfileCardProps {
  readonly catalog: ProfilePlausibilityCatalogIndex;
  readonly onGoToBoard: () => void;
  readonly onGoToAscendancies: () => void;
  /** Replaces the lazy tree chunk in tests. */
  readonly loadTree?: typeof loadPassiveTree;
  readonly build: BuildPlan;
  readonly isSaved: boolean;
  readonly classes: readonly PassiveClassDefinition[];
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
  readonly onUpdateMeta: (patch: {
    readonly name?: string;
    readonly className?: string;
    readonly ascendancyName?: string | null;
  }) => void;
  readonly onUpdateProfile: (patch: BuildProfileUpdate) => void;
  readonly onDuplicateBuild: () => void;
  readonly onExportBuild: () => void;
  readonly onDeleteBuild: () => void;
}

export function BuildProfileCard({
  build,
  isSaved,
  onGoToBoard,
  onGoToAscendancies,
  loadTree,
  catalog,
  classes,
  locale,
  messages,
  onUpdateMeta,
  onUpdateProfile,
  onDuplicateBuild,
  onExportBuild,
  onDeleteBuild,
}: BuildProfileCardProps) {
  const [nameDraft, setNameDraft] = useState(build.meta.name);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { request, pending, confirm, cancel } = useAscendancyChange(
    build,
    onUpdateMeta,
    loadTree,
  );
  /** The field that asked for the pending change gets the focus back. */
  const askingFieldRef = useRef<HTMLSelectElement>(null);

  const draftBaseRef = useRef({ id: build.id, name: build.meta.name });
  useEffect(() => {
    const base = draftBaseRef.current;
    draftBaseRef.current = { id: build.id, name: build.meta.name };
    // A name from another tab does not replace what is being typed here.
    setNameDraft((draft) =>
      base.id === build.id && draft !== base.name ? draft : build.meta.name,
    );
    setConfirmingDelete(false);
  }, [build.id, build.meta.name]);

  const selectedClass = classes.find(
    (item) => item.name === build.meta.className,
  );
  const ascendancies = selectedClass?.ascendancies ?? [];

  /** Escape leaves the field too, but that blur must not save the draft. */
  const discardNameDraftRef = useRef(false);

  function handleNameBlur() {
    if (discardNameDraftRef.current) {
      discardNameDraftRef.current = false;
      setNameDraft(build.meta.name);
      return;
    }
    const trimmed = nameDraft.trim();
    setNameDraft(trimmed);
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

    void request({
      className: nextClassName,
      ascendancyName: (keepAscendancy && build.meta.ascendancyName) || null,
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
          <StatusBadge variant={isSaved ? "saved" : "unsaved"}>
            {isSaved
              ? messages.profile.savedLocallyBadge
              : messages.profile.notSavedBadge}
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
            onBlur={handleNameBlur}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                discardNameDraftRef.current = true;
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
            onChange={(event) => {
              askingFieldRef.current = event.currentTarget;
              handleClassChange(event.target.value);
            }}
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
            aria-describedby="profile-ascendancy-hint"
            onChange={(event) => {
              askingFieldRef.current = event.currentTarget;
              void request({ ascendancyName: event.target.value || null });
            }}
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

      {pending && (
        <div className="mt-4">
          <AscendancyChangeNotice
            build={build}
            pending={pending}
            skillsById={catalog.skillsById}
            locale={locale}
            onConfirm={() => {
              confirm();
              askingFieldRef.current?.focus();
            }}
            onCancel={() => {
              cancel();
              askingFieldRef.current?.focus();
            }}
          />
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p id="profile-ascendancy-hint" className="max-w-3xl text-xs text-ink-secondary">
          {build.meta.ascendancyName
            ? messages.profile.ascendancyChosenHint
            : messages.profile.ascendancyHint}
        </p>
        <Button size="sm" onClick={onGoToAscendancies}>
          {build.meta.ascendancyName
            ? messages.profile.ascendancyChosenAction
            : messages.profile.ascendancyHintAction}
        </Button>
      </div>

      <ProfileOverview
        tags={build.focusTags}
        priorities={build.profilePriorities}
        catalog={catalog}
        locale={locale}
        messages={messages}
        onGoToBoard={onGoToBoard}
      />

      <ProfileEditor
        build={build}
        locale={locale}
        messages={messages.profile}
        onUpdate={onUpdateProfile}
      />
    </SectionPanel>
  );
}
