import {
  applyBuildProfileSuggestion,
  getFocusTagLabel,
  resolveLocalizedText,
  updateBuildProfile,
  type BuildPlan,
  type BuildProfileUpdate,
  type ProfileChange,
  type ProfilePlausibilityCatalogIndex,
  type ProfilePlausibilityFinding,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { findingReason, type UiMessages } from "../i18n/messages";
import { Button } from "./ui";

type Context = {
  messages: UiMessages;
  locale: SupportedLocale;
  catalog: ProfilePlausibilityCatalogIndex;
};

function explain(
  f: ProfilePlausibilityFinding,
  { messages, locale, catalog }: Context,
) {
  const { overview: m, coach: c } = messages.profile;
  const { code, tagIds, evidence: e } = f;
  const labels = (ids: readonly string[]) =>
    ids.map((id) => getFocusTagLabel(id, locale)).join(" · ");
  const skillDisplayName = (id: string) => {
    const item = catalog.skillsById.get(id);
    return (
      item && (resolveLocalizedText(item.localizedName, locale) || item.name)
    );
  };
  const names = (skills: readonly string[], supports: readonly string[]) =>
    [
      ...skills.slice(0, 2).map(skillDisplayName),
      ...supports.slice(0, 1).map((id) => {
        const item = catalog.supportsById.get(id);
        return (
          item && (resolveLocalizedText(item.localizedName, locale) || item.name)
        );
      }),
    ]
      .filter(Boolean)
      .join(", ");
  const active = names(e.activeSkillIds, e.activeSupportIds);
  const options = names(e.catalogSkillIds, e.catalogSupportIds);
  let reason = findingReason(f, locale);

  if (
    code === "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED" &&
    e.secondaryProjectileSkillIds?.length
  ) {
    const primarySecondaryId = e.secondaryProjectileSkillIds[0]!;
    const skill = catalog.skillsById.get(primarySecondaryId);
    const displayName = skillDisplayName(primarySecondaryId);
    if (skill && displayName) {
      const hasFrozenFragments =
        skill.tags.includes("fragment") && skill.consumes.includes("Freeze");
      reason =
        m.option +
        " · " +
        c.secondaryProjectileMelee(displayName, hasFrozenFragments);
    }
  } else if (
    code === "ARCHETYPE_DAMAGE_UNSUPPORTED" &&
    f.openExplanations.includes("damageConversion") &&
    tagIds.length >= 2
  ) {
    reason = c.noDirectCatalogDamage(
      getFocusTagLabel(tagIds[0]!, locale),
      getFocusTagLabel(tagIds[1]!, locale),
    );
  }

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
  const profileMessages = messages.profile;
  const { overview: m, coach: c } = profileMessages;
  const { update, before, after } = change;
  const label = (id: string) => getFocusTagLabel(id, locale);
  const copy = messages.boardAssessment;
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
                (v.explicit
                  ? profileMessages.explicit
                  : profileMessages.derived) +
                ")"
              : "—";
          return (
            (a.explicit || b.explicit || describe(a) !== describe(b)) && (
              <p key={key}>
                {profileMessages[key]} · {describe(a)} → {describe(b)}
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

type CoachInput = Parameters<typeof applyBuildProfileSuggestion>[0] & {
  catalog: ProfilePlausibilityCatalogIndex;
};

type FocusTarget = "toggle" | "open" | "undo";

interface CoachState {
  readonly key: string;
  readonly mode?: "hidden" | "preview";
  readonly undo?: BuildProfileUpdate;
}

function profileSnapshot(build: BuildPlan): BuildProfileUpdate {
  return {
    focusTags: build.focusTags,
    priorities: {
      primaryIdentity: build.profilePriorities?.primaryIdentity ?? null,
      primaryDamage: build.profilePriorities?.primaryDamage ?? null,
    },
  };
}

function buildContextKey(
  build: BuildPlan,
  selection: BuildProfileUpdate,
): string {
  return JSON.stringify([
    build.id,
    build.skillSlots,
    build.meta.importedNodeIds,
    build.meta.ascendancyName,
    build.ascendancyPlan,
    selection,
  ]);
}

export function useCoachActions(
  input: CoachInput,
  onUpdate: (patch: BuildProfileUpdate) => void,
) {
  const build = input.buildPlan;
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const undoButtonRef = useRef<HTMLButtonElement>(null);
  const pendingFocusRef = useRef<FocusTarget | null>(null);

  const current = useMemo(
    () => buildContextKey(build, profileSnapshot(build)),
    [
      build.id,
      build.skillSlots,
      build.meta.importedNodeIds,
      build.meta.ascendancyName,
      build.ascendancyPlan,
      build.focusTags,
      build.profilePriorities?.primaryIdentity,
      build.profilePriorities?.primaryDamage,
    ],
  );

  const [state, setState] = useState<CoachState>({ key: current });

  // Discard preview and undo permanently whenever build context changes externally.
  useLayoutEffect(() => {
    if (state.key !== current) {
      setState({ key: current });
    }
  }, [current, state.key]);

  // Restore keyboard focus cleanly after state commits, without flushSync or DOM queries.
  useLayoutEffect(() => {
    const target = pendingFocusRef.current;
    if (!target) return;
    pendingFocusRef.current = null;
    const refs: Record<FocusTarget, typeof toggleButtonRef> = {
      toggle: toggleButtonRef,
      open: openButtonRef,
      undo: undoButtonRef,
    };
    const element =
      refs[target].current ??
      undoButtonRef.current ??
      openButtonRef.current ??
      toggleButtonRef.current;
    element?.focus();
  }, [state]);

  const activeState: CoachState =
    state.key === current ? state : { key: current };
  const preview = activeState.mode === "preview";

  function transition(
    next: CoachState,
    focusTarget: FocusTarget,
    patch?: BuildProfileUpdate,
  ) {
    pendingFocusRef.current = focusTarget;
    setState(next);
    if (patch) onUpdate(patch);
  }

  function apply(change: ProfileChange) {
    const next = applyBuildProfileSuggestion(input, change);
    if (next !== build) {
      const nextProfile = profileSnapshot(next);
      transition(
        {
          key: buildContextKey(build, nextProfile),
          undo: profileSnapshot(build),
        },
        "undo",
        nextProfile,
      );
    }
  }

  function undo() {
    if (activeState.undo) {
      transition(
        { key: buildContextKey(build, activeState.undo) },
        "toggle",
        activeState.undo,
      );
    }
  }

  return {
    toggleButtonRef,
    openButtonRef,
    undoButtonRef,
    state: activeState,
    preview,
    transition,
    apply,
    undo,
  };
}
