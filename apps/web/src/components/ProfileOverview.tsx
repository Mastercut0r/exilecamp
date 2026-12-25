import {
  getFocusTagDefinition,
  getFocusTagLabel,
  type BuildProfilePriorities,
  type ProfilePlausibilityCatalogIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo } from "react";
import type { UiMessages } from "../i18n/messages";
import { assessProfile } from "../state/assess-profile";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { Button } from "./ui";

export function ProfileOverview({
  tags,
  priorities,
  catalog,
  locale,
  messages,
  onGoToBoard,
}: {
  tags: readonly string[];
  priorities?: BuildProfilePriorities;
  catalog: ProfilePlausibilityCatalogIndex;
  locale: SupportedLocale;
  messages: UiMessages;
  onGoToBoard: () => void;
}) {
  // Keep catalog conversions, but never let slots or imported passives change the idea.
  const status = useMemo(
    () =>
      assessProfile(
        { focusTags: tags, profilePriorities: priorities, skillSlots: [] },
        catalog,
      ).focus.status,
    [tags, priorities, catalog],
  );
  const copy = messages.profile;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-card pt-4">
      <div className="min-w-0 flex-1 basis-80 space-y-2 text-sm text-ink-secondary">
        <p aria-live="polite">
          {copy.overview.focus} ·{" "}
          <strong className="text-ink-primary">
            {copy.orientation[status]}
          </strong>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {tags.filter(getFocusTagDefinition).map((tag) => (
            <IngameKeywordBadge
              key={tag}
              tag={tag}
              keywordId={tag}
              locale={locale}
              messages={messages}
            >
              {getFocusTagLabel(tag, locale)}
            </IngameKeywordBadge>
          ))}
        </div>
        <p>{copy.searchHint}</p>
      </div>
      <Button variant="primary" onClick={onGoToBoard}>
        {messages.navigation.supportLabEmptyCta}
      </Button>
    </div>
  );
}
