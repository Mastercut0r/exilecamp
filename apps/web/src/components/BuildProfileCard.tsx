import {
  evaluateBuildProfileTagHints,
  type ProfilePlausibilityCatalogIndex,
  type ProfileAssessment,
  type BuildProfileUpdate,
  type BuildPlan,
  type PassiveClassDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { POE2_PROFILE_RULES } from "virtual:poe2-profile-rules";
import { ProfileCoach } from "./ProfileCoach";
import { useMemo, useEffect, useState } from "react";
import type { UiMessages } from "../i18n/messages";
import { Button, SectionPanel, Select, StatusBadge, TextInput } from "./ui";

import { ProfileOverview } from "./ProfileOverview";
import { ProfileEditor } from "./ProfileEditor";

interface BuildProfileCardProps {
  readonly catalog: ProfilePlausibilityCatalogIndex;
  readonly assessment: ProfileAssessment;
  readonly build: BuildPlan;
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
  assessment,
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
  const input = useMemo(
    () => ({ buildPlan: build, catalog, profileRules: POE2_PROFILE_RULES }),
    [build, catalog],
  );
  const hints = useMemo(() => evaluateBuildProfileTagHints(input), [input]);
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

      <ProfileOverview
        assessment={assessment}
        tags={build.focusTags}
        locale={locale}
        messages={messages.profile.overview}
      />

      <ProfileCoach
        key={JSON.stringify([build.id, build.skillSlots])}
        input={input}
        assessment={assessment}
        locale={locale}
        messages={messages.profile}
        onUpdate={onUpdateProfile}
      />
      <ProfileEditor
        hints={hints}
        catalog={catalog}
        build={build}
        locale={locale}
        messages={messages.profile}
        onUpdate={onUpdateProfile}
      />
    </SectionPanel>
  );
}
