import {
  getFocusTagLabel,
  suggestBuildProfile,
  type BuildPlan,
  type BuildProfileUpdate,
  type ProfilePlausibilityCatalogIndex,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo } from "react";
import { POE2_PROFILE_RULES } from "virtual:poe2-profile-rules";
import { findingReason, type UiMessages } from "../i18n/messages";
import { Preview, useCoachActions } from "./BoardCoachPreview";
import { scrollElementIntoViewBelowHeader } from "./scroll-below-header";
import { Button, Callout } from "./ui";

export function BoardCoach({
  build,
  catalog,
  locale,
  messages,
  unresolved,
  conflicts,
  onUpdate,
}: {
  build: BuildPlan;
  catalog: ProfilePlausibilityCatalogIndex;
  locale: SupportedLocale;
  messages: UiMessages;
  unresolved: string[];
  conflicts: string[];
  onUpdate: (patch: BuildProfileUpdate) => void;
}) {
  const input = useMemo(
    () => ({ buildPlan: build, catalog, profileRules: POE2_PROFILE_RULES }),
    [build, catalog],
  );
  const {
    toggleButtonRef,
    openButtonRef,
    undoButtonRef,
    state,
    transition,
    preview,
    apply,
    undo,
  } = useCoachActions(input, onUpdate);
  const hasFinding = unresolved.length + conflicts.length > 0;
  const choices = useMemo(
    () => (hasFinding ? suggestBuildProfile(input) : []),
    [input, hasFinding],
  );
  const affected = new Set([...unresolved, ...conflicts]);
  const alternatives = choices.flatMap((change) => {
    if (change.kind !== "change") return [];
    const targets = change.update.removeTags.filter((id) => affected.has(id));
    if (change.reason === "ADD_DAMAGE") {
      targets.push(...change.goalTagIds.filter((id) => affected.has(id)));
    }
    return targets.length ? [{ change, targets }] : [];
  });
  const relevant = new Set(alternatives.flatMap((option) => option.targets));
  const checks = choices.flatMap((option) =>
    option.reason === "CHECK_SOURCE"
      ? option.findings.filter((f) => f.tagIds.some((id) => affected.has(id)))
      : [],
  );
  const profileMessages = messages.profile;
  const c = profileMessages.coach;
  const copy = messages.boardAssessment;
  if (!alternatives.length && !checks.length && !state.undo) return null;
  const cancel = () => transition({ ...state, mode: undefined }, "toggle");
  return (
    <li>
      <div
        onFocusCapture={({ target }) => {
          if (target instanceof HTMLElement) {
            scrollElementIntoViewBelowHeader(target, {
              block: "center",
              onlyIfObscured: true,
              gapPx: 8,
            });
          }
        }}
        onKeyDown={(event) => {
          if (preview && event.key === "Escape") {
            event.preventDefault();
            cancel();
          }
        }}
      >
        {state.undo && (
          <div
            className="flex flex-wrap items-center gap-2 text-accent-jade"
            role="status"
          >
            {c.done}
            <Button ref={undoButtonRef} size="sm" onClick={undo}>
              {c.undo}
            </Button>
          </div>
        )}
        {checks.map((f) => (
          <p key={f.id} className="mb-2">
            <strong>
              {f.tagIds.map((id) => getFocusTagLabel(id, locale)).join(" · ")}
            </strong>
            {" · "}
            {findingReason(f, locale)} {c.source}
          </p>
        ))}
        {alternatives.length > 0 &&
          (state.mode === "hidden" ? (
            <Button ref={openButtonRef} size="sm" onClick={cancel}>
              {c.open}
            </Button>
          ) : (
            <Callout tone="brass">
              <strong>
                {copy.alternatives}{" "}
                {Array.from(relevant)
                  .map((id) => getFocusTagLabel(id, locale))
                  .join(", ")}
              </strong>
              <div className="my-2 flex flex-wrap gap-2">
                <Button
                  ref={toggleButtonRef}
                  size="sm"
                  aria-expanded={preview}
                  onClick={() =>
                    preview
                      ? cancel()
                      : transition({ ...state, mode: "preview" }, "toggle")
                  }
                >
                  {preview
                    ? profileMessages.cancel
                    : alternatives.length === 1
                      ? c.one
                      : c.show}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    transition({ ...state, mode: "hidden" }, "open")
                  }
                >
                  {c.keep}
                </Button>
              </div>
              <div className="space-y-4">
                {preview &&
                  alternatives.map(({ change }) => (
                    <Preview
                      key={change.id}
                      build={build}
                      catalog={catalog}
                      locale={locale}
                      messages={messages}
                      change={change}
                      apply={() => apply(change)}
                    />
                  ))}
              </div>
            </Callout>
          ))}
      </div>
    </li>
  );
}
