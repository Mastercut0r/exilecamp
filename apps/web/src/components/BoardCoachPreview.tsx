import {
  applyBuildProfileSuggestion,
  updateBuildProfile,
  getFocusTagLabel,
  resolveLocalizedText,
  type BuildPlan,
  type BuildProfileUpdate,
  type ProfileChange,
  type ProfilePlausibilityCatalogIndex,
  type ProfilePlausibilityFinding,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { findingReason, type UiMessages } from "../i18n/messages";
import { boardAssessmentCopy } from "../i18n/board-assessment";
import { Button } from "./ui";

type Messages = UiMessages["profile"];
type Context = {
  messages: Messages;
  locale: SupportedLocale;
  catalog: ProfilePlausibilityCatalogIndex;
};

function explain(
  f: ProfilePlausibilityFinding,
  { messages, locale, catalog }: Context,
) {
  const { overview: m, coach: c } = messages;
  const { code, tagIds, evidence: e } = f;
  const labels = (ids: readonly string[]) =>
    ids.map((id) => getFocusTagLabel(id, locale)).join(" · ");
  const names = (skills: readonly string[], supports: readonly string[]) =>
    [
      ...skills.slice(0, 2).map((id) => catalog.skillsById.get(id)),
      ...supports.slice(0, 1).map((id) => catalog.supportsById.get(id)),
    ]
      .map(
        (item) =>
          item &&
          (resolveLocalizedText(item.localizedName, locale) || item.name),
      )
      .filter(Boolean)
      .join(", ");
  const active = names(e.activeSkillIds, e.activeSupportIds);
  const options = names(e.catalogSkillIds, e.catalogSupportIds);
  let reason = findingReason(f, locale);
  if (
    tagIds.includes("Wolf") &&
    code === "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED" &&
    tagIds.includes("Ranged") &&
    catalog.skillsById.has("WolfShred")
  )
    reason = m.option + " · " + c.shred;
  if (
    tagIds.includes("Wolf") &&
    code === "ARCHETYPE_DAMAGE_UNSUPPORTED" &&
    tagIds.includes("Fire")
  )
    reason = c.fire;
  return [
    labels(tagIds),
    reason,
    e.expectedSourceTagIds.length > 0 &&
      m.typical + " · " + labels(e.expectedSourceTagIds),
    active && m.active + " · " + active,
    !e.stylePlan && !active && options && m.option + " · " + options,
  ]
    .filter(Boolean)
    .join(" — ");
}

export function Preview({
  build,
  change,
  apply,
  ...ctx
}: Context & { build: BuildPlan; change: ProfileChange; apply: () => void }) {
  const { messages, locale } = ctx;
  const { overview: m, coach: c } = messages;
  const { update, before, after } = change;
  const label = (id: string) => getFocusTagLabel(id, locale);
  const copy = boardAssessmentCopy[locale];
  const next = updateBuildProfile(build, update);
  const proof = after.plausibility.supportedConnections;
  const skill =
    proof.find((f) => f.code === "COMBINED_PRIMARY_SKILL_SUPPORTED") ??
    proof.find((f) => f.source === "activeBuild") ??
    proof[0];
  const source = proof.find((f) => f.code.startsWith("MECHANIC_"));
  return (
    <div className="flex min-w-0 flex-col gap-2 border-t border-border-card pt-3">
      <h4 className="font-semibold text-accent-brass-bright">
        {c[change.reason]}
      </h4>
      <div className="space-y-1 bg-surface-inset p-2">
        <p>
          <strong>{copy.before}</strong> ·{" "}
          {build.focusTags.map(label).join(", ")}
        </p>
        <p>
          <strong>{copy.after}</strong> · {next.focusTags.map(label).join(", ")}
        </p>
      </div>
      {before.plausibility.findings
        .filter(
          (f) =>
            f.evidence.stylePlan &&
            !after.plausibility.findings.some((next) => next.id === f.id),
        )
        .map((f) => (
          <p key={f.id}>{explain(f, ctx)}</p>
        ))}
      {after.plausibility.findings
        .filter((f) => f.evidence.stylePlan && f !== skill)
        .map((f) => (
          <p key={f.id}>{explain(f, ctx)}</p>
        ))}
      {skill && <p>{explain(skill, ctx)}</p>}
      {source && source !== skill && <p>{explain(source, ctx)}</p>}
      <div className="space-y-1">
        {update.addTags.length > 0 && (
          <p className="text-accent-jade">
            + {c.add} · {update.addTags.map(label).join(", ")}
          </p>
        )}
        {update.removeTags.length > 0 && (
          <p className="text-accent-crimson">
            − {c.remove} · {update.removeTags.map(label).join(", ")}
          </p>
        )}
        {(["primaryIdentity", "primaryDamage"] as const).map((key) => {
          const a = before.focus.priorities[key],
            b = after.focus.priorities[key];
          const describe = (v: typeof a) =>
            v.value
              ? label(v.value) +
                " (" +
                (v.explicit ? messages.explicit : messages.derived) +
                ")"
              : "—";
          return (
            (a.explicit || b.explicit || describe(a) !== describe(b)) && (
              <p key={key}>
                {messages[key]} · {describe(a)} → {describe(b)}
              </p>
            )
          );
        })}
      </div>
      <div className="mt-auto space-y-1 bg-surface-inset p-2">
        <p>
          {m.mechanics} · {m.plausibility[before.plausibility.status]} →{" "}
          <strong className="text-accent-jade">
            {m.plausibility[after.plausibility.status]}
          </strong>
        </p>
        <p>
          {m.focus} · {m.spread[before.focus.status]} →{" "}
          <strong className="text-ink-primary">
            {m.spread[after.focus.status]}
          </strong>
        </p>
      </div>
      <Button
        className="self-start max-w-full h-auto! min-h-[34px] whitespace-normal!"
        variant="primary"
        onClick={apply}
      >
        {c.apply}
      </Button>
    </div>
  );
}

type Props = Omit<Context, "catalog"> & {
  input: Parameters<typeof applyBuildProfileSuggestion>[0] & {
    catalog: ProfilePlausibilityCatalogIndex;
  };
  onUpdate: (patch: BuildProfileUpdate) => void;
};
function profile(build: BuildPlan) {
  return {
    focusTags: build.focusTags,
    priorities: {
      primaryIdentity: build.profilePriorities?.primaryIdentity ?? null,
      primaryDamage: build.profilePriorities?.primaryDamage ?? null,
    },
  };
}
export function useCoachActions(
  input: Props["input"],
  onUpdate: Props["onUpdate"],
) {
  const build = input.buildPlan;
  const anchor = useRef<HTMLDivElement>(null);
  const keyFor = (selection: BuildProfileUpdate) =>
    JSON.stringify([
      build.id,
      build.skillSlots,
      build.meta.importedNodeIds,
      selection,
    ]);
  const current = keyFor(profile(build));
  const [state, setState] = useState<{
    key: string;
    mode?: "hidden" | "preview";
    undo?: BuildProfileUpdate;
  }>({ key: current });
  // External edits discard both the preview and undo. An accepted change
  // supplies the next key atomically, retaining only the previous profile.
  if (state.key !== current) setState({ key: current });
  const preview = state.mode === "preview";
  function transition(next: typeof state, patch?: BuildProfileUpdate) {
    flushSync(() => {
      setState(next);
      if (patch) onUpdate(patch);
    });
    const selector =
      next.mode === "preview" ? "button[aria-expanded]" : "button";
    anchor.current?.querySelector<HTMLButtonElement>(selector)?.focus();
  }
  function apply(change: ProfileChange) {
    const next = applyBuildProfileSuggestion(input, change);
    if (next !== build)
      transition(
        { key: keyFor(profile(next)), undo: profile(build) },
        profile(next),
      );
  }
  function undo() {
    if (state.undo) transition({ key: keyFor(state.undo) }, state.undo);
  }
  return { anchor, current, state, setState, preview, transition, apply, undo };
}
