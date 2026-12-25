import {
  applyBuildProfileSuggestion,
  updateBuildProfile,
  isPlausible,
  hasLowPlausibility,
  getFocusTagLabel,
  resolveLocalizedText,
  suggestBuildProfile,
  type BuildPlan,
  type BuildProfileUpdate,
  type ProfileAssessment,
  type ProfileChange,
  type ResourcePlan,
  type ProfilePlausibilityCatalogIndex,
  type ProfilePlausibilityFinding,
  type ProfileTagHint,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { findingReason, type UiMessages } from "../i18n/messages";
import { boardAssessmentCopy } from "../i18n/board-assessment";
import { Button, Callout, InfoTrigger } from "./ui";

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

function resourceNote(
  plan: ResourcePlan,
  { messages: { overview: m }, locale }: Context,
) {
  const { tag, stage, passive } = plan;
  return [
    getFocusTagLabel(tag, locale),
    !passive?.allocated &&
      (!passive || stage !== "profile") &&
      m.resourceStage[stage],
    passive && (passive.allocated ? m.treeSource : m.treeOption),
    passive?.name,
    passive && m.trigger[passive.trigger],
  ]
    .filter(Boolean)
    .join(" · ");
}

function conversionNote(
  { focus, plausibility }: ProfileAssessment,
  { messages: { overview: m }, locale }: Context,
) {
  const c = focus.conversion;
  if (!c) return;
  const active = plausibility.supportedConnections.some((f) =>
    f.evidence.activeSkillIds.includes(c.skillId),
  );
  const name = resolveLocalizedText(c.skillName, locale) ?? c.skillId;
  return (
    (active ? m.active : m.option) +
    " · " +
    c.targets.map((t) => m.convert(name, t.percent, c.from, t.to)).join(" ") +
    " " +
    m.remaining(c.remainingPercent, c.from)
  );
}

const marks = {
  gap: ["?", "crimson"],
  linked: ["✓", "jade"],
  extra: ["+", "brass"],
  unknown: ["i", "neutral"],
} as const;
export function HintLegend({ messages }: { messages: Messages }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary">
      {(["linked", "extra", "gap", "unknown"] as const).map((k) => (
        <span key={k}>
          {marks[k][0]} {messages.coach[k]}
        </span>
      ))}
    </div>
  );
}
export function TagHelp({
  hint,
  id,
  label,
  ...ctx
}: Context & { id: string; hint: ProfileTagHint; label: string }) {
  const c = ctx.messages.coach;
  const first = hint.mechanics[0];
  const resource = hint.preview.plausibility.resourcePlans.find(
    (p) => p.tag === id,
  );
  const conversion = hint.preview.focus.conversion;
  const paired =
    conversion &&
    (id === conversion.from || conversion.targets.some((t) => t.to === id));
  const extra = hint.focus.role === "sharedExcess";
  const kind =
    first && first.severity !== "supported" && first.severity !== "unknown"
      ? "gap"
      : extra
        ? "extra"
        : first?.severity === "supported" || resource?.passive
          ? "linked"
          : first || hint.mechanicalRole === "unassessed"
            ? "unknown"
            : null;
  if (!kind) return null;
  const [symbol, tone] = marks[kind];
  return (
    <InfoTrigger
      className="min-h-7 min-w-6 justify-center"
      tooltipClassName="max-h-[70vh] overflow-y-auto"
      tooltipInteractive
      tone={tone}
      aria-label={label + " · " + c[kind]}
      tooltipContent={
        <div className="space-y-1 text-sm text-ink-secondary">
          <strong className="text-ink-primary">
            {label} · {c[kind]}
          </strong>
          {resource && <p>{resourceNote(resource, ctx)}</p>}
          {paired && <p>{conversionNote(hint.preview, ctx)}</p>}
          {!resource && !first && !extra && (
            <p>{ctx.messages.overview.noEvidence}</p>
          )}
          {extra && <p>{c.spread}</p>}
          {hint.mechanics.slice(0, 2).map((f) => (
            <p key={f.id}>{explain(f, ctx)}</p>
          ))}
        </div>
      }
    >
      {symbol}
    </InfoTrigger>
  );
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
  assessment: ProfileAssessment;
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

export function ProfileCoach({
  input,
  assessment,
  locale,
  messages,
  onUpdate,
}: Props) {
  const build = input.buildPlan;
  const ctx = { locale, messages, catalog: input.catalog };
  const { coach: c, overview: m } = messages;
  const { focus, plausibility: p } = assessment;
  const choices = useMemo(() => suggestBuildProfile(input), [input]);
  const changes = choices.filter((x) => x.kind === "change");
  const check = choices.find((x) => x.reason === "CHECK_SOURCE");
  const insufficient = choices.some(
    (x) => x.reason === "INSUFFICIENT_EVIDENCE",
  );
  const { anchor, current, state, setState, preview, transition, apply, undo } =
    useCoachActions(input, onUpdate);
  const wide = ["extreme", "overloaded", "scattered"].includes(focus.status);
  const good = isPlausible(p.status) && !wide && focus.hasDamage;
  function headline() {
    if (wide) return c.wide;
    if (!focus.hasIdentity) return c.start;
    if (focus.status === "focused" && hasLowPlausibility(p.status))
      return c.focused;
    if (p.issues.length || p.dataLimitations.length) return c.check;
    if (!focus.hasDamage) return c.damage;
    if (insufficient || !good) return c.unknown;
    return c.good;
  }
  // Prefer evidence in equipped slots over examples when all links are sound.
  const evidence = good
    ? [...p.findings].sort(
        (a, b) =>
          Number(b.source === "activeBuild") -
          Number(a.source === "activeBuild"),
      )
    : p.findings;
  const findings = [
    ...(p.status === "contradictory" && p.issues[0]
      ? [explain(p.issues[0], ctx)]
      : []),
    ...(wide
      ? focus.reasons.map(
          (r) =>
            m.reasons[r.code] +
            " · " +
            r.tagIds.map((id) => getFocusTagLabel(id, locale)).join(", "),
        )
      : []),
    ...(good && focus.conversion ? [conversionNote(assessment, ctx)] : []),
    ...evidence
      .filter((f) => p.status !== "contradictory" || f !== p.issues[0])
      .filter(
        (f) =>
          !good ||
          !focus.conversion ||
          f.code.startsWith("MECHANIC_") ||
          f.evidence.stylePlan ||
          f.code.startsWith("MULTI_SLOT"),
      )
      .map((f) => explain(f, ctx)),
  ];
  const [first, ...rest] = findings;
  const effect =
    good && focus.conversion && rest.length === 1 ? rest.pop() : undefined;
  const canDismiss =
    changes.length > 0 ||
    p.issues.length > 0 ||
    wide ||
    p.dataLimitations.length > 0 ||
    p.resourcePlans.some((plan) => !plan.passive?.allocated);
  return (
    <div className="mt-5" ref={anchor}>
      {state.mode === "hidden" ? (
        <Button
          size="sm"
          onClick={() => transition({ ...state, mode: undefined })}
        >
          {c.open}
        </Button>
      ) : (
        <Callout
          tone={
            good ? "jade" : hasLowPlausibility(p.status) ? "crimson" : "brass"
          }
          dataTestId="profile-coach"
        >
          <div className="space-y-2 py-1 text-sm [overflow-wrap:anywhere]">
            {state.undo && (
              <div className="flex flex-wrap items-center gap-3 text-accent-jade">
                {c.done}
                <Button size="sm" onClick={undo}>
                  {c.undo}
                </Button>
              </div>
            )}
            <h3 className="font-semibold text-ink-primary">{headline()}</h3>
            {first && (
              <p>
                <strong className="text-accent-brass-bright">{c.why}</strong>{" "}
                {first}
              </p>
            )}
            {effect && <p>{effect}</p>}
            {p.resourcePlans.map((plan) => (
              <div key={plan.tag} className="border-t border-border-card pt-2">
                {!plan.passive?.allocated && (
                  <strong className="block text-accent-brass-bright">
                    {m.planning}
                  </strong>
                )}
                {resourceNote(plan, ctx)}
              </div>
            ))}
            {rest.length > 0 && (
              <details key={current}>
                <summary className="cursor-pointer py-1 text-accent-brass-bright">
                  {c.more} ({rest.length})
                </summary>
                <ul className="list-disc space-y-2 py-2 pl-5">
                  {rest.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </details>
            )}
            {check && (
              <p>
                {check.findings
                  .map((f) =>
                    f.tagIds
                      .map((id) => getFocusTagLabel(id, locale))
                      .join(" · "),
                  )
                  .join(", ")}{" "}
                · {c.source}
              </p>
            )}
            {(p.issues.length > 0 || p.dataLimitations.length > 0) && (
              <p className="text-xs">{c.limit}</p>
            )}
            {canDismiss && (
              <div className="flex flex-wrap gap-2">
                {changes.length > 0 && (
                  <Button
                    aria-expanded={preview}
                    onClick={() =>
                      setState({
                        ...state,
                        mode: preview ? undefined : "preview",
                      })
                    }
                  >
                    {preview
                      ? messages.cancel
                      : changes.length === 1
                        ? c.one
                        : c.show}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => transition({ ...state, mode: "hidden" })}
                >
                  {good && !changes.length ? m.hidePlan : c.keep}
                </Button>
              </div>
            )}
            {preview && (
              <div className="grid gap-5 lg:grid-cols-2">
                {changes.map((change) => (
                  <Preview
                    build={build}
                    key={change.id}
                    {...ctx}
                    change={change}
                    apply={() => apply(change)}
                  />
                ))}
              </div>
            )}
          </div>
        </Callout>
      )}
    </div>
  );
}
