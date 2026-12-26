import {
  getFocusTagDefinition,
  getFocusTagLabel,
  type BuildProfilePriorities,
  type ProfileFocusStatus,
  type ProfilePlausibilityCatalogIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo } from "react";
import type { UiMessages } from "../i18n/messages";
import { assessProfile } from "../state/assess-profile";
import { IngameKeywordBadge } from "./IngameKeywordTooltip";
import { Button } from "./ui";

// More lit segments mean a narrower focus. An open idea has no rating yet.
const focusSegments: Record<ProfileFocusStatus, number> = {
  open: 0,
  focused: 5,
  balanced: 4,
  scattered: 3,
  overloaded: 2,
  extreme: 1,
};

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
  const filled = focusSegments[status];
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border-card pt-4">
      <div className="min-w-0 flex-1 basis-80 space-y-2 text-sm text-ink-secondary">
        <p aria-live="polite">
          {copy.overview.focus} ·{" "}
          <strong className="text-ink-primary">
            {copy.orientation[status]}
          </strong>
        </p>
        <div
          role="meter"
          aria-label={copy.overview.focus}
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={filled}
          aria-valuetext={copy.orientation[status]}
          className="flex h-2 w-full max-w-sm gap-1 overflow-hidden rounded-chip"
        >
          {[1, 2, 3, 4, 5].map((segment) => (
            <span
              key={segment}
              className={segment <= filled
                ? "flex-1 bg-linear-to-b from-accent-brass-bright to-accent-brass"
                : "flex-1 bg-border-card"}
            />
          ))}
        </div>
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
