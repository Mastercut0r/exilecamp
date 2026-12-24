import {
  FOCUS_TAG_CATALOG,
  PROFILE_FOCUS_STATUSES,
  PROFILE_PLAUSIBILITY_STATUSES,
  getFocusTagLabel,
  resolveLocalizedText,
  type ProfileAssessment,
  type ProfilePlausibilityStatus,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { findingReason, type UiMessages } from "../i18n/messages";
import { Callout } from "./ui/Callout";

type Messages = UiMessages["profile"]["overview"];

// Both domain lists run strongest first. Read both scales left to right.
const plausibilityZones = PROFILE_PLAUSIBILITY_STATUSES.filter(
  (status) => status !== "open",
).reverse();
const focusZones = PROFILE_FOCUS_STATUSES.filter(
  (status) => status !== "open",
).reverse();
const colors = [
  "text-accent-crimson",
  "text-scale-orange",
  "text-accent-brass-bright",
  "text-scale-lime",
  "text-accent-jade",
];

function scaleColor(index: number, neutral: boolean) {
  return neutral ? "text-ink-muted" : colors[index];
}

// Divide the semicircle into five equal sectors, pointing at their centers.
function angle(index: number) {
  return -72 + index * 36;
}

function Gauge({ status }: { status: ProfilePlausibilityStatus }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="-104 -102 208 114"
      fill="none"
      className="mx-auto my-1 w-44 max-w-full lg:w-52"
    >
      {plausibilityZones.map((zone, i) => (
        <g key={zone} transform={`rotate(${angle(i)})`}>
          <path
            d="M-25.14 -82.24 A86 86 0 0 1 25.14 -82.24"
            stroke="currentColor"
            strokeWidth="16"
            className={scaleColor(i, status === "open")}
          />
          <path d="M0 -72v7" className="stroke-ink-secondary" strokeWidth="2" />
        </g>
      ))}
      {status !== "open" && (
        <g transform={`rotate(${angle(plausibilityZones.indexOf(status))})`}>
          <path
            d="M-6 0L0 -89L6 0Z"
            className="fill-ink-primary stroke-surface-inset"
            strokeWidth="2"
          />
          <circle
            r="8"
            className="fill-surface-elevated stroke-accent-brass-bright"
            strokeWidth="3"
          />
        </g>
      )}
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
        className="grid items-center gap-4 py-2 md:grid-cols-[minmax(16rem,1fr)_2fr] md:gap-6"
      >
        <div className="text-center">
          <h3 className="text-xs tracking-wider uppercase">{m.mechanics}</h3>
          <Gauge status={plausibility.status} />
          <strong className="block text-lg leading-tight text-ink-primary lg:text-xl">
            {m.plausibility[plausibility.status]}
          </strong>
          {conflicts > 0 && (
            <p className="mt-1 text-xs">{m.conflicts(conflicts)}</p>
          )}
        </div>
        <div className="min-w-0 space-y-4 border-t border-border-card pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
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
          <div className="text-center">
            <h3 className="text-xs tracking-wider uppercase">{m.focus}</h3>
            <div
              aria-hidden="true"
              className="mx-auto my-4 grid max-w-xl grid-cols-5 gap-1"
            >
              {focusZones.map((zone, i) => (
                <div
                  key={zone}
                  className={`relative h-2.5 bg-current ${scaleColor(i, focus.status === "open")}`}
                >
                  {zone === focus.status && (
                    <span className="absolute top-1/2 left-1/2 size-4 -translate-1/2 rotate-45 border-2 border-surface-inset bg-ink-primary" />
                  )}
                </div>
              ))}
            </div>
            <strong className="block text-lg leading-tight text-ink-primary lg:text-xl">
              {m.spread[focus.status]}
            </strong>
            {focus.totalExcess > 0 && (
              <p className="mt-1 text-xs">{m.excess(focus.totalExcess)}</p>
            )}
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
                (finding) => {
                  const { id, tagIds, source, evidence } = finding;
                  return (
                  <li key={id}>
                    <strong className="text-ink-primary">
                      {labels(tagIds)}
                    </strong>{" "}
                    · {findingReason(finding, locale)}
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
                  );
                },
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
