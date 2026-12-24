import {
  FOCUS_TAG_CATALOG,
  PROFILE_FOCUS_STATUSES,
  getFocusTagLabel,
  resolveLocalizedText,
  type ProfileAssessment,
  type ProfilePlausibilityStatus,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/messages";
import { Callout } from "./ui/Callout";

type Messages = UiMessages["profile"]["overview"];

const compass = {
  open: { angle: null, color: "text-ink-secondary" },
  strong: { angle: 0, color: "text-accent-jade" },
  supported: { angle: 30, color: "text-accent-jade" },
  conditional: { angle: 90, color: "text-accent-brass-bright" },
  contradictory: { angle: 180, color: "text-accent-crimson" },
  low: { angle: 150, color: "text-accent-crimson" },
};

const zoneColors = {
  open: "text-ink-secondary",
  focused: "text-accent-jade",
  balanced: "text-accent-frost",
  scattered: "text-accent-brass-bright",
  extreme: "text-accent-crimson",
  overloaded: "text-accent-crimson",
};

function Compass({ status }: { status: ProfilePlausibilityStatus }) {
  const { angle } = compass[status];
  return (
    <svg
      aria-hidden="true"
      viewBox="-80 -80 160 160"
      fill="none"
      className="size-24 shrink-0 stroke-accent-brass sm:size-36 xl:size-40"
    >
      <circle r="71" className="fill-surface-inset" strokeOpacity=".4" />
      <circle r="61" strokeOpacity=".7" />
      <circle
        r="47"
        fill="currentColor"
        fillOpacity=".06"
        strokeOpacity=".45"
      />
      <path d="M-50-50H50V50H-50ZM0-71L71 0 0 71-71 0Z" opacity=".25" />
      {Array.from({ length: 60 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${i * 6})`}
          d={i % 5 ? "M0-68v3" : "M0-68v7"}
          opacity={i % 5 ? 0.5 : 1}
        />
      ))}
      {Array.from({ length: 8 }, (_, i) => {
        const r = i % 2 ? 35 : 55;
        return (
          <g key={i} transform={`rotate(${i * 45})`}>
            <path
              d={`M-9-9 0-${r} 9-9 0 0Z`}
              className="fill-surface-elevated"
            />
            <path
              d={`M0-9V-${r}L-9-9Z`}
              stroke="none"
              className={
                i % 2 ? "fill-border-brass" : "fill-accent-brass-bright"
              }
            />
            <path d="M0-74 3-70 0-66-3-70Z" className="fill-accent-brass" />
          </g>
        );
      })}
      {angle !== null && (
        <g
          transform={`rotate(${angle})`}
          fill="currentColor"
          className="stroke-surface-inset"
        >
          <path d="M0-62 7 0 0 36-7 0Z" />
          <path d="M0-78 6-69 0-62-6-69Z" />
          <path
            d="M0-56V0L-6 0Z"
            className="fill-ink-primary"
            opacity=".45"
            stroke="none"
          />
        </g>
      )}
      <path
        d="M0-18 14 0 0 18-14 0Z"
        className="fill-surface-inset stroke-accent-brass-bright"
      />
      <path d="M0-12 9 0 0 12-9 0Z" fill="currentColor" stroke="none" />
      <path
        d="M0-12V12L-9 0Z"
        className="fill-ink-primary"
        opacity=".65"
        stroke="none"
      />
    </svg>
  );
}

interface Props {
  assessment: ProfileAssessment;
  tags: readonly string[];
  locale: SupportedLocale;
  messages: Messages;
}

function ConversionNotes({ assessment, locale, messages: m, tags }: Props) {
  const seen = new Set<string>();
  return assessment.plausibility.supportedConnections.flatMap(
    ({ source, evidence }) => {
      // Pairs and triples can cite the same conversion. Show it once and
      // limit catalog examples so broad profiles don't list every skill.
      const active = source === "activeBuild";
      const examples = evidence.conversions;
      const matchingPair = examples.find(
        (c) =>
          tags.includes(c.from) && c.targets.some((t) => tags.includes(t.to)),
      );
      const selected = active
        ? examples
        : matchingPair
          ? [matchingPair]
          : examples.slice(0, 1);
      return selected.map(
        ({ skillId, skillName, from, targets, remainingPercent }) => {
          const key = skillId + ":" + from;
          if (seen.has(key)) return null;
          seen.add(key);
          const name = resolveLocalizedText(skillName, locale) ?? skillId;
          return (
            <Callout
              key={key}
              className="mt-3"
              tone={active ? "jade" : "brass"}
              title={`${m.conversion} · ${active ? m.active : m.option}`}
            >
              <p className="text-sm">
                {targets
                  .map(({ to, percent }) => m.convert(name, percent, from, to))
                  .join(" ")}
                {remainingPercent > 0 &&
                  " " + m.remaining(remainingPercent, from)}
              </p>
            </Callout>
          );
        },
      );
    },
  );
}

export function ProfileOverview({
  assessment,
  tags,
  locale,
  messages: m,
}: Props) {
  const { plausibility, focus } = assessment;
  const { mismatchCount, gapCount } = plausibility.summary;
  const conflicts = mismatchCount + gapCount;
  const { primaryIdentity, primaryDamage } = focus.priorities;
  const labels = (ids: readonly string[]) =>
    ids.map((id) => getFocusTagLabel(id, locale)).join(" · ");
  const direction = labels(
    [primaryIdentity.value, primaryDamage.value].filter(
      (id): id is string => !!id,
    ),
  );
  const selected = FOCUS_TAG_CATALOG.filter(({ id }) => tags.includes(id));
  const defense = selected.filter(
    (tag) => tag.profileGroup === "defense",
  ).length;

  return (
    <div className="mt-5 -mb-3 border-t border-border-card pt-2 text-sm text-ink-secondary">
      <div
        aria-live="polite"
        aria-atomic="true"
        className="grid items-center gap-3 md:grid-cols-[auto_1fr] md:gap-6 xl:gap-12"
      >
        <div
          className={`flex items-center gap-3 ${compass[plausibility.status].color}`}
        >
          <Compass status={plausibility.status} />
          <div className="md:w-44 lg:w-60">
            <h3 className="text-xs tracking-wider text-ink-secondary uppercase">
              {m.mechanics}
            </h3>
            <strong className="mt-1 block text-lg leading-tight lg:text-xl">
              {m.plausibility[plausibility.status]}
            </strong>
            {conflicts > 0 && (
              <p className="mt-1 text-xs text-ink-secondary">{m.conflicts(conflicts)}</p>
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-3 md:border-l md:border-border-card md:pl-6 xl:pl-12">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-xs tracking-wider uppercase">
                {m.direction}
              </span>
              <strong className="text-base text-ink-primary">
                {direction || "—"}
              </strong>
            </div>
            <span className="font-mono text-xs">
              {selected.length - defense} {m.offensive} · {defense}{" "}
              {m.defensive}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h3 className="text-xs tracking-wider uppercase">{m.focus}</h3>
            <strong
              className={`text-lg lg:text-xl ${zoneColors[focus.status]}`}
            >
              {m.spread[focus.status]}
            </strong>
            {focus.totalExcess > 0 && (
              <span className="text-xs">{m.excess(focus.totalExcess)}</span>
            )}
          </div>
          <div
            aria-hidden="true"
            className="grid grid-cols-5 gap-0.5 text-center text-[10px] sm:text-xs"
          >
            {PROFILE_FOCUS_STATUSES.filter((s) => s !== "open").map((zone) => (
              <div
                key={zone}
                className={
                  zone === focus.status
                    ? `font-semibold ${zoneColors[zone]}`
                    : ""
                }
              >
                <div
                  className={`relative mb-2 h-1 ${focus.status === "open" ? "bg-border-brass-dim" : zoneColors[zone] + " bg-current/50"}`}
                >
                  {zone === focus.status && (
                    <span className="absolute top-1/2 left-1/2 size-3 -translate-1/2 rotate-45 border-2 border-surface-inset bg-current outline outline-current" />
                  )}
                </div>
                <div className="hidden lg:block">{m.spread[zone]}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <details>
        <summary className="cursor-pointer py-3 text-accent-brass-bright">
          {m.explain}
        </summary>
        <div className="grid gap-4 pb-3 md:grid-cols-2">
          <div>
            <h4 className="font-semibold text-ink-primary">{m.mechanics}</h4>
            <p>{m.mechanicsHelp}</p>
            <ConversionNotes
              assessment={assessment}
              locale={locale}
              messages={m}
              tags={tags}
            />
            {!plausibility.findings.length && <p>{m.noEvidence}</p>}
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {plausibility.findings.map(
                ({ id, tagIds, code, source, evidence }) => (
                  <li key={id}>
                    <strong className="text-ink-primary">
                      {labels(tagIds)}
                    </strong>{" "}
                    · {m.findings[code]}
                    {evidence.expectedSourceTagIds.length > 0 && (
                      <>
                        {" "}
                        {m.typical} · {labels(evidence.expectedSourceTagIds)}
                      </>
                    )}
                    {source === "activeBuild" && <> ({m.active})</>}
                    {source === "allocatedPassive" && <> ({m.treeSource})</>}
                    {source === "catalogOption" && <> ({m.option})</>}
                  </li>
                ),
              )}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-ink-primary">{m.focus}</h4>
            <p>{m.focusHelp}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {focus.reasons.map(({ code, tagIds }) => (
                <li key={code}>
                  {m.reasons[code]}
                  {tagIds.length > 0 && " · "}
                  <strong className="text-ink-primary">{labels(tagIds)}</strong>
                </li>
              ))}
            </ul>
            {plausibility.skillInteractions.length > 0 && (
              <div className="mt-4 border-t border-border-card pt-3">
                <h4 className="font-semibold text-ink-primary">
                  {m.interactions}
                </h4>
                <ul className="mt-2 list-disc space-y-2 pl-5 marker:text-accent-frost">
                  {plausibility.skillInteractions.map((code) => (
                    <li key={code}>{m.interaction[code]}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <p className="md:col-span-2">{m.limits}</p>
        </div>
      </details>
    </div>
  );
}
