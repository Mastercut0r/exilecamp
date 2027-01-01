import {
  getDisplayName,
  type AscendancyGrantedSkill,
  type AscendancyNodeStatus,
  type PassiveNode,
  type SkillDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { ReactNode } from "react";
import { describeGrantedSkill, getAscendancyCopy } from "../i18n/ascendancy";
import {
  describeEnemyState,
  describeReason,
  getPassivePlannerCopy,
  type ReasonContext,
} from "../i18n/passive-planner";
import type { AscendancyNodeView } from "../state/ascendancy-view";
import { PassiveEnemyStates, PassiveNotableBadge } from "./PassiveNotable";
import { InfoTrigger } from "./ui";

const STATUS_STYLES: Readonly<
  Record<AscendancyNodeStatus, { readonly glyph: string; readonly className: string }>
> = {
  fits: { glyph: "✓", className: "text-accent-jade" },
  useful: { glyph: "＋", className: "text-accent-jade" },
  partial: { glyph: "◐", className: "text-accent-brass-bright" },
  wouldFit: { glyph: "○", className: "text-[#9bd0f0]" },
  open: { glyph: "?", className: "text-ink-secondary" },
  noFit: { glyph: "–", className: "text-ink-secondary" },
};

/** Whether the planner sees a use for the build, at least under a condition. */
export const isSupporting = ({ fit: { status } }: AscendancyNodeView) =>
  status !== "open" && status !== "noFit";

function describeReasons(
  { fit }: AscendancyNodeView,
  context: ReasonContext,
): string | undefined {
  const { status, verdict, grantedSkills, curated } = fit;
  const isExplained =
    curated !== undefined || grantedSkills.some(({ skillId }) => skillId !== undefined);
  const texts = verdict.reasons
    .filter(({ code }) => {
      // The panel says it once for all nodes.
      if (code === "verdict.noSkills") return false;
      // It helps all the time. That the profile names no such goal takes nothing away.
      if (code === "verdict.notYourGoal" || code === "verdict.noGoals") return status !== "useful";
      if (code === "verdict.unknown") return !isExplained;
      // Nodes without a use show all their lines anyway.
      if (code === "verdict.openLines") return status !== "open" && status !== "noFit";
      // Something is missing for the granted skill, so nothing is boosted yet.
      return !(
        status === "wouldFit" &&
        verdict.verdict !== "wouldFit" &&
        (code.startsWith("passive.supports") || code.startsWith("survival."))
      );
    })
    .map((reason) => describeReason(reason, context));
  return texts.join(" ") || undefined;
}

function GrantedSkill({
  granted,
  skill,
  locale,
}: {
  readonly granted: AscendancyGrantedSkill;
  readonly skill: SkillDefinition | undefined;
  readonly locale: SupportedLocale;
}) {
  const name = skill ? getDisplayName(skill, locale) : granted.name;
  return (
    <p data-testid="ascendancy-granted-skill">
      {getAscendancyCopy(locale).grants}{" "}
      {skill ? (
        <InfoTrigger
          inline
          tooltipContent={
            <div className="space-y-1.5 text-xs leading-relaxed text-ink-primary">
              <p className="font-display text-sm font-semibold text-accent-brass-bright">
                {name}
              </p>
              {/* Descriptions are only available in English so far. */}
              <p lang="en">{skill.description}</p>
            </div>
          }
        >
          {name}
        </InfoTrigger>
      ) : (
        <span lang="en">{name}</span>
      )}
      . {describeGrantedSkill(granted, locale).join(" ")}
    </p>
  );
}

export interface AscendancyNodeProps {
  readonly view: AscendancyNodeView;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly skillNameBySlotId: ReadonlyMap<string, string>;
  readonly locale: SupportedLocale;
  /** Only in the point plan. */
  readonly actions?: ReactNode;
}

/** What one notable, or one of its options, does for the build. */
export function AscendancyNode({
  view,
  skillsById,
  skillNameBySlotId,
  locale,
  actions,
}: AscendancyNodeProps) {
  const copy = getAscendancyCopy(locale);
  const { fit, node, choiceNode, points, pathNotables, pathDrawbacks } = view;
  const { status, verdict, grantedSkills, curated } = fit;
  const slotIds = new Set(verdict.purpose.slotIds);
  const context: ReasonContext = {
    locale,
    skillNameBySlotId,
    skillNames: [
      ...new Set(
        [...skillNameBySlotId].filter(([id]) => slotIds.has(id)).map(([, name]) => name),
      ),
    ],
  };
  const reason = describeReasons(view, context);
  const enemyStates = verdict.enemyStates.map((state) =>
    describeEnemyState(state, node.stats, skillNameBySlotId, locale),
  );
  const conflicts = verdict.conflictsWithGoals.map((goal) =>
    describeReason({ code: "survival.conflictsWithGoal", params: { goal } }, context),
  );
  const { drawbackStatIndexes } = verdict;
  const originalText = (
    <ul lang="en" className="space-y-0.5 text-xs leading-relaxed text-ink-secondary">
      {node.stats.map((stat, index) => (
        <li
          key={index}
          className={drawbackStatIndexes.includes(index) ? "text-[#f09b95]" : undefined}
        >
          {stat}
        </li>
      ))}
    </ul>
  );
  const { glyph, className } = STATUS_STYLES[status];

  return (
    <div
      data-testid={`ascendancy-node-${fit.nodeId}${fit.choiceId === undefined ? "" : `-${fit.choiceId}`}`}
      data-status={status}
      className="min-w-0 space-y-1.5 text-[13px] leading-snug text-ink-secondary"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <PassiveNotableBadge
          info={{ node, reason, enemyStates, drawbackStatIndexes }}
          locale={locale}
        />
        <span className="font-mono text-[11px] text-ink-secondary">
          {copy.points(points)}
        </span>
      </div>
      <p className={`text-xs font-semibold ${className}`}>
        <span aria-hidden="true">{glyph} </span>
        {copy.statuses[status]}
      </p>
      {choiceNode && (
        <p className="text-xs">{copy.optionOf(getDisplayName(choiceNode, locale))}</p>
      )}
      {reason && <p className="text-ink-primary">{reason}</p>}
      {grantedSkills.map((granted) => (
        <GrantedSkill
          key={granted.statIndex}
          granted={granted}
          skill={granted.skillId ? skillsById.get(granted.skillId) : undefined}
          locale={locale}
        />
      ))}
      {curated && (
        <LabelledText
          label={copy.fitsWhen}
          text={curated.fitsWhen[locale] ?? curated.fitsWhen.en}
        />
      )}
      {curated?.needs && (
        <LabelledText label={copy.needs} text={curated.needs[locale] ?? curated.needs.en} />
      )}
      <PassiveEnemyStates texts={enemyStates} />
      {pathNotables.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <span>{copy.pathNodes}</span>
          {pathNotables.map((pathNode) => (
            <NotableMention key={pathNode.id} node={pathNode} locale={locale} />
          ))}
        </div>
      )}
      {conflicts.length > 0 && (
        <p data-testid="ascendancy-conflict" className="text-xs font-semibold text-[#f09b95]">
          <span aria-hidden="true">⚠ </span>
          {conflicts.join(" · ")}
        </p>
      )}
      {curated?.drawback ? (
        <LabelledText
          label={copy.drawback}
          text={curated.drawback[locale] ?? curated.drawback.en}
          isDrawback
        />
      ) : (
        drawbackStatIndexes.length > 0 && (
          <p className="text-xs text-[#f09b95]">
            {getPassivePlannerCopy(locale).drawback(
              drawbackStatIndexes.map((index) => node.stats[index]!),
            )}
          </p>
        )
      )}
      {pathDrawbacks.length > 0 && (
        <LabelledText
          label={copy.pathDrawback}
          text={pathDrawbacks.map((stat) => (locale === "de" ? `„${stat}“` : `“${stat}”`)).join(", ")}
          isDrawback
        />
      )}
      {node.stats.length === 0 ? null : isSupporting(view) ? (
        <details className="text-xs">
          <summary className="w-fit cursor-pointer py-1 text-ink-secondary">
            {copy.originalText}
          </summary>
          {originalText}
        </details>
      ) : (
        originalText
      )}
      {actions}
    </div>
  );
}

export function NotableMention({
  node,
  locale,
}: {
  readonly node: PassiveNode;
  readonly locale: SupportedLocale;
}) {
  return <PassiveNotableBadge info={{ node }} locale={locale} size="xs" inline />;
}

function LabelledText({
  label,
  text,
  isDrawback = false,
}: {
  readonly label: string;
  readonly text: string;
  readonly isDrawback?: boolean;
}) {
  return (
    <p className={isDrawback ? "text-xs text-[#f09b95]" : "text-xs"}>
      <span className="font-semibold">{label}:</span> {text}
    </p>
  );
}
