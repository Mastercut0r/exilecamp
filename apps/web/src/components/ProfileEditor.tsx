import {
  PROFILE_SECTION_META,
  getFocusTagDefinition,
  getFocusTagLabel,
  getFocusTagsByProfileGroup,
  getFocusTagsByProfileSection,
  getProfileTagGroupMeta,
  getResolvedBuildProfilePriorities,
  resolveLocalizedText,
  type ProfileTagHint,
  type ProfilePlausibilityCatalogIndex,
  type BuildPlan,
  type BuildProfileUpdate,
  type ProfileSection,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { UiMessages } from "../i18n/messages";
import { TagHelp, HintLegend } from "./ProfileCoach";
import { Button, SegmentedControl, Select, ToggleChip } from "./ui";

const icons: Record<ProfileSection, string> = {
  identity:
    "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
  damage: "M8 13 18 3l3 0v3L11 16m-5-5 7 7M9 15l-6 6m-1-3 4 4",
  synergy:
    "M10 14a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2M14 10a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2",
  defense: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M12 2v20",
};

interface ProfileEditorProps {
  hints?: ReadonlyMap<string, ProfileTagHint>;
  catalog?: ProfilePlausibilityCatalogIndex;
  build: BuildPlan;
  locale: SupportedLocale;
  messages: UiMessages["profile"];
  onUpdate: (patch: BuildProfileUpdate) => void;
}

export function ProfileEditor({
  build,
  hints,
  catalog,
  locale,
  messages,
  onUpdate,
}: ProfileEditorProps) {
  const [section, setSection] = useState<ProfileSection>("identity");
  const heading = useRef<HTMLHeadingElement>(null);
  const index = PROFILE_SECTION_META.findIndex(({ id }) => id === section);
  const current = PROFILE_SECTION_META[index]!;
  const next = PROFILE_SECTION_META[index + 1];
  const selected = new Set(build.focusTags);
  const custom = build.focusTags.filter((id) => !getFocusTagDefinition(id));
  const priorities = getResolvedBuildProfilePriorities(build);
  const priorityKey =
    section === "identity"
      ? "primaryIdentity"
      : section === "damage"
        ? "primaryDamage"
        : undefined;
  const priority = priorityKey && priorities[priorityKey];
  const label = (id: string) => getFocusTagLabel(id, locale);
  const guide = messages.guide[section];

  function selectedTags(id: ProfileSection) {
    return getFocusTagsByProfileSection(id).filter((tag) =>
      selected.has(tag.id),
    );
  }

  const options = PROFILE_SECTION_META.map(({ id, label: title }) => {
    const tags = selectedTags(id);
    const primary =
      id === "identity"
        ? priorities.primaryIdentity.value
        : id === "damage"
          ? priorities.primaryDamage.value
          : undefined;
    const first = primary ?? tags[0]?.id;
    return {
      value: id,
      label: (
        <span className="block [overflow-wrap:anywhere]">
          <span className="flex items-center justify-center gap-1.5">
            <svg
              aria-hidden="true"
              className="size-4 shrink-0 text-accent-brass"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={icons[id]} />
            </svg>
            {resolveLocalizedText(title, locale)}
          </span>
          <span className="mt-1 block text-xs font-normal text-ink-secondary">
            {first ? label(first) : messages.empty}
            {tags.length > 1 && ` +${tags.length - 1}`}
          </span>
        </span>
      ),
    };
  });

  return (
    <div className="mt-5 border-t border-border-card pt-4">
      <SegmentedControl
        layout="sectionGrid"
        ariaLabel={messages.pickerHeading}
        options={options}
        value={section}
        onChange={setSection}
      />
      <h3
        ref={heading}
        tabIndex={-1}
        className="mt-5 font-semibold text-ink-primary"
      >
        {guide.question}
      </h3>
      <p className="mt-1 text-sm text-ink-secondary">{guide.hint}</p>

      {hints && section !== "defense" && <HintLegend messages={messages} />}
      {current.groups.map((group) => (
        <fieldset key={group} className="mt-4 min-w-0">
          {current.groups.length > 1 && (
            <legend className="mb-2 text-xs font-medium tracking-wide text-accent-brass uppercase">
              {resolveLocalizedText(
                getProfileTagGroupMeta(group).label,
                locale,
              )}
            </legend>
          )}
          <div className="flex flex-wrap gap-2">
            {getFocusTagsByProfileGroup(group).map(({ id }) => (
              <span className="inline-flex items-center gap-1" key={id}>
                <ToggleChip
                  selected={selected.has(id)}
                  onToggle={() => onUpdate({ toggleTags: [id] })}
                >
                  {label(id)}
                </ToggleChip>
                {catalog && hints && (
                  <TagHelp
                    id={id}
                    hint={hints.get(id)!}
                    label={label(id)}
                    catalog={catalog}
                    locale={locale}
                    messages={messages}
                  />
                )}
              </span>
            ))}
          </div>
        </fieldset>
      ))}

      {priorityKey && priority?.value && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 bg-surface-card px-3 py-2 text-sm">
          {priority.candidates.length > 1 && priority.derived ? (
            <>
              <label htmlFor="profile-priority">{messages[priorityKey]}</label>
              <Select
                id="profile-priority"
                value={priority.explicit ?? ""}
                onChange={(event) =>
                  onUpdate({
                    priorities: { [priorityKey]: event.target.value || null },
                  })
                }
              >
                <option value="">
                  {messages.derived} · {label(priority.derived)}
                </option>
                {priority.candidates.map((id) => (
                  <option key={id} value={id}>
                    {label(id)}
                  </option>
                ))}
              </Select>
              {priority.explicit && (
                <span className="text-accent-brass-bright">
                  {messages.explicit}
                </span>
              )}
            </>
          ) : (
            <>
              <span>{messages[priorityKey]}</span>
              <span className="text-accent-brass-bright">
                {priority.explicit ? messages.explicit : messages.derived} ·{" "}
                {label(priority.value)}
              </span>
            </>
          )}
        </div>
      )}

      {custom.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
          {messages.customTagBadge}
          {custom.map((id) => (
            <ToggleChip
              key={id}
              selected
              className="max-w-full"
              ariaLabel={`${messages.removeTagAriaPrefix} ${id}`}
              onToggle={() => onUpdate({ removeTags: [id] })}
            >
              <span className="whitespace-normal [overflow-wrap:anywhere]">
                {id}
              </span>
            </ToggleChip>
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border-hairline pt-3">
        <Button
          variant="secondary"
          disabled={!selectedTags(section).length}
          onClick={() => onUpdate({ clearSections: [section] })}
        >
          {messages.reset}
        </Button>
        <Button
          variant="ghost"
          disabled={!selected.size}
          onClick={() => onUpdate({ clearAllTags: true })}
        >
          {messages.clearAllTags}
        </Button>
        <Button
          variant="primary"
          className="ml-auto"
          onClick={() => {
            flushSync(() => setSection(next?.id ?? "identity"));
            heading.current?.focus();
          }}
        >
          {next
            ? `${messages.next} · ${resolveLocalizedText(next.label, locale)}`
            : messages.back}
        </Button>
      </div>
    </div>
  );
}
