import {
  findCuratedPassive,
  getDisplayName,
  getFocusTagLabel,
  resolvePassiveNodeForClass,
  type PassiveDamageGain,
  type PassiveFit,
  type PassiveFitReason,
  type PassiveMarkPriority,
  type PassiveTreeIndex,
  type PassiveVerdict,
  type SupportedLocale,
  type PassiveVerdictKind,
  type SurvivalFit,
} from "@poe2-planner/domain";
import { memo, type MouseEvent } from "react";
import {
  describeAlternativePurpose,
  describeDamageGain,
  describeEnemyState,
  describeMetCondition,
  describeReason,
  getPassivePlannerCopy,
  type ReasonContext,
} from "../i18n/passive-planner";
import { quoteStatText } from "../i18n/stat-texts";
import type { PassiveDiscovery } from "../state/passive-discovery";
import type { PassiveAlternativesView } from "../state/use-passive-alternatives";
import { PassiveStatText } from "./GameText";
import {
  PassiveEnemyStates,
  PassiveNotableBadge,
  PassiveNoteText,
  type PassiveNotableInfo,
} from "./PassiveNotable";
import { Button, Callout, SegmentedControl, SurfaceCard } from "./ui";

export type PassiveCardSection = "offense" | "survival" | "wouldFit" | "search";

export interface PassiveCardView {
  readonly info: PassiveNotableInfo;
  /** One sentence for the card. The tooltip shows `info.reason`. */
  readonly headline?: string;
  readonly benefit?: string;
  readonly conflicts: readonly string[];
  /** Named in words, because the search shows it next to a good verdict, too. */
  readonly drawback?: string;
}

/** What the increased damage of a passive adds next to the route. */
export interface PassiveDamageGainSource {
  readonly getGains: (nodeId: number) => readonly PassiveDamageGain[];
  /** Nodes of the route and the imported ones. */
  readonly takenNodeIds: ReadonlySet<number>;
}

interface CardViewInput {
  readonly nodeId: number;
  readonly section: PassiveCardSection;
  readonly tree: PassiveTreeIndex;
  readonly className: string;
  readonly discovery: PassiveDiscovery;
  readonly skillNameBySlotId: ReadonlyMap<string, string>;
  readonly locale: SupportedLocale;
  /** `undefined` without a calculated route. */
  readonly damageGains: PassiveDamageGainSource | undefined;
  /** Only for the section `search`. */
  readonly verdict?: PassiveVerdict;
}

function buildCondition(
  fit: PassiveFit | SurvivalFit,
  context: ReasonContext,
): PassiveNotableInfo["condition"] {
  const find = (suffix: string): PassiveFitReason | undefined =>
    fit.reasons.find((reason) => reason.code.endsWith(suffix));
  const missing = find(".missingCondition");
  if (missing) return { tone: "missing", text: describeReason(missing, context) };

  const situational = find(".situational");
  if (situational) {
    return { tone: "situational", text: describeReason(situational, context) };
  }
  const met = fit.conditions.find(
    (condition) =>
      condition.state === "met" &&
      condition.kind !== "ascendancy" &&
      // `enemyStates` explains these.
      condition.kind !== "state",
  );
  const text = met && describeMetCondition(met, context.locale);
  return text ? { tone: "met", text } : undefined;
}

/** Turns language-neutral fits into the texts of one card. */
export function buildPassiveCardView({
  nodeId,
  section,
  tree,
  className,
  discovery,
  skillNameBySlotId,
  locale,
  damageGains: gainSource,
  verdict,
}: CardViewInput): PassiveCardView {
  const copy = getPassivePlannerCopy(locale);
  const node = resolvePassiveNodeForClass(tree.getNodeById(nodeId)!, className);
  const notes = findCuratedPassive(tree.dataset, nodeId, node.name);
  const offenseFit = discovery.fits.get(nodeId);
  const survivalFit = discovery.survival.get(nodeId);
  const useSurvival =
    section === "survival" ||
    (section === "wouldFit" && offenseFit?.status !== "wouldFit");
  const fit = (useSurvival ? survivalFit : offenseFit)!;

  const slotIds = new Set(
    verdict?.purpose.slotIds ??
      offenseFit?.benefits.map((benefit) => benefit.slotId),
  );
  const skillNames = [...skillNameBySlotId]
    .filter(([slotId]) => slotIds.has(slotId))
    .map(([, name]) => name);
  const { germanStatTexts } = tree.dataset;
  const context: ReasonContext = { locale, skillNames, skillNameBySlotId, germanStatTexts };

  const describeConflicts = (goals: readonly string[] = []) =>
    goals.map((goal) =>
      describeReason(
        { code: "survival.conflictsWithGoal", params: { goal } },
        context,
      ),
    );

  const describeEnemyStates = ({
    enemyStates,
  }: Pick<PassiveFit, "enemyStates">) =>
    enemyStates.map((state) =>
      describeEnemyState(state, node.stats, skillNameBySlotId, locale, germanStatTexts),
    );

  const damageGains = gainSource
    ?.getGains(nodeId)
    .map((gain) =>
      describeDamageGain(
        gain,
        skillNameBySlotId,
        gainSource.takenNodeIds.has(nodeId),
        locale,
        germanStatTexts,
      ),
    );

  if (verdict) {
    const text = verdict.reasons
      .map((reason) => describeReason(reason, context))
      .join(" ") || undefined;
    const { drawbackStatIndexes } = verdict;
    return {
      info: {
        node,
        reason: text,
        enemyStates: describeEnemyStates(verdict),
        damageGains,
        drawbackStatIndexes,
        notes,
      },
      headline: text,
      conflicts: describeConflicts(verdict.conflictsWithGoals),
      // The text by hand replaces the quote.
      ...(drawbackStatIndexes.length > 0 && !notes?.drawback
        ? {
            drawback: copy.drawback(
              drawbackStatIndexes.map((index) =>
                quoteStatText(node.stats[index]!, locale, germanStatTexts),
              ),
            ),
          }
        : {}),
    };
  }

  const { reasons } = fit;
  const pillars = reasons.filter((r) => r.code === "survival.supportsPillar");
  const main: PassiveFitReason | undefined =
    pillars.length > 0
      ? {
          code: "survival.supportsPillar",
          params: { pillar: pillars.map((r) => r.params.pillar).join() },
        }
      : (reasons.find((r) => r.code === "passive.supportsCombo") ??
        reasons.find((r) => r.code === "passive.supportsSkills"));
  const goals = reasons.filter((r) =>
    /\.matches(?:Primary)?Goal$/.test(r.code),
  );
  const also = reasons.filter((r) => r.code === "passive.alsoAtTimes");
  const headline =
    main &&
    [main, ...also]
      .map((reason) => describeReason(reason, context))
      .join(" ");
  const goalLabels = (survivalFit?.matchedGoals ?? []).map((goal) =>
    getFocusTagLabel(goal, locale),
  );

  return {
    info: {
      node,
      reason:
        [headline, ...goals.map((goal) => describeReason(goal, context))]
          .filter(Boolean)
          .join(" ") || undefined,
      condition: buildCondition(fit, context),
      enemyStates: describeEnemyStates(fit),
      damageGains,
      drawbackStatIndexes: [
        ...new Set([
          ...(offenseFit?.drawbacks ?? []),
          ...(survivalFit?.drawbacks ?? []),
        ]),
      ],
      notes,
    },
    headline,
    benefit: useSurvival
      ? goalLabels.length > 0
        ? copy.forGoals(goalLabels)
        : copy.generallyUseful
      : skillNames.length > 0
        ? copy.helpsSkills(skillNames.length, skillNameBySlotId.size)
        : undefined,
    conflicts: describeConflicts(survivalFit?.conflictsWithGoals),
  };
}

/** Tooltip data for any existing node, also for one that does not fit the build. */
export function buildPassiveInfo(
  input: Omit<CardViewInput, "section">,
): PassiveNotableInfo {
  const { nodeId, discovery, tree, className } = input;
  if (!discovery.fits.has(nodeId) || !discovery.survival.has(nodeId)) {
    return {
      node: resolvePassiveNodeForClass(tree.getNodeById(nodeId)!, className),
    };
  }
  return buildPassiveCardView({
    ...input,
    section: discovery.survivalNodeIds.includes(nodeId)
      ? "survival"
      : discovery.wouldFitNodeIds.includes(nodeId)
        ? "wouldFit"
        : "offense",
  }).info;
}

const CONDITION_CLASSES = {
  met: { glyph: "✓", className: "text-accent-jade" },
  situational: { glyph: "◐", className: "text-accent-brass-bright" },
  missing: { glyph: "✕", className: "text-[#f09b95]" },
} as const;

const VERDICT_CLASSES: Readonly<
  Record<PassiveVerdictKind, { readonly glyph: string; readonly className: string }>
> = {
  fits: { glyph: "✓", className: "text-accent-jade" },
  partial: { glyph: "◐", className: "text-accent-brass-bright" },
  // As for the nodes of an ascendancy, see `STATUS_STYLES`.
  useful: { glyph: "＋", className: "text-accent-jade" },
  wouldFit: { glyph: "○", className: "text-[#9bd0f0]" },
  unknown: { glyph: "?", className: "text-ink-secondary" },
  noFit: { glyph: "✕", className: "text-[#f09b95]" },
};

interface AlternativesProps {
  readonly view: PassiveAlternativesView;
  readonly cardInput: CardViewInput;
  readonly getVerdict: (nodeId: number) => PassiveVerdict | undefined;
  readonly onMark: (nodeId: number, priority: PassiveMarkPriority | null) => void;
}

/** Passives that serve the same purpose as this search hit, but suit the build better. */
function PassiveAlternatives({
  view: { status, count, entries },
  cardInput,
  getVerdict,
  onMark,
}: AlternativesProps) {
  const { locale, nodeId: hitNodeId, skillNameBySlotId } = cardInput;
  const copy = getPassivePlannerCopy(locale);
  const groups: { title: string; entries: (typeof entries)[number][] }[] = [];
  for (const entry of entries) {
    const title = describeAlternativePurpose(
      entry.purpose,
      skillNameBySlotId,
      locale,
    );
    const group = groups.find((other) => other.title === title);
    if (group) group.entries.push(entry);
    else groups.push({ title, entries: [entry] });
  }
  const mark = (event: MouseEvent<HTMLElement>, nodeId: number) => {
    // The button goes away with the click, so the focus moves to the card it belongs to.
    event.currentTarget
      .closest<HTMLElement>("li[data-node-id]")
      ?.focus({ preventScroll: true });
    onMark(nodeId, "nice");
  };

  return (
    <Callout
      tone="jade"
      dataTestId={`passive-alternatives-${hitNodeId}`}
      // As tall as the result, so the rest of the card stays in place.
      className={
        status === "pending" ? (count > 1 ? "min-h-[6.25rem]" : "min-h-[4.25rem]") : ""
      }
    >
      {status === "pending" && <p>{copy.alternativesPending}</p>}
      <div className="space-y-2">
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="font-semibold text-ink-primary">
              {copy.alternativesTitle(group.title, group.entries.length)}
            </p>
            <ul className="space-y-1">
              {group.entries.map(({ nodeId, points }) => {
                const { info } = buildPassiveCardView({
                  ...cardInput,
                  nodeId,
                  section: "search",
                  verdict: getVerdict(nodeId),
                });
                return (
                  <li
                    key={nodeId}
                    data-alternative={nodeId}
                    className="flex items-center justify-between gap-x-3"
                  >
                    <div className="min-w-0">
                      <PassiveNotableBadge inline info={info} locale={locale} />
                      {points !== undefined && (
                        <span className="whitespace-nowrap">
                          {" "}
                          ({copy.points(points)})
                        </span>
                      )}
                    </div>
                    <Button
                      size="sm"
                      data-testid={`passive-alternative-mark-${nodeId}`}
                      aria-label={copy.markLabel(getDisplayName(info.node, locale))}
                      onClick={(event) => mark(event, nodeId)}
                    >
                      {copy.mark}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </Callout>
  );
}

export interface PassiveDiscoveryCardProps extends CardViewInput {
  /** Better matches for a search hit with a weak verdict. */
  readonly alternatives?: PassiveAlternativesView;
  readonly getVerdict: (nodeId: number) => PassiveVerdict | undefined;
  readonly priority: PassiveMarkPriority | null;
  /** `null`: no tree path. `undefined`: not known, see `isMeasured`. */
  readonly extraPoints: number | null | undefined;
  /** Whether the calculation is over. Without `extraPoints` it has failed. */
  readonly isMeasured: boolean;
  readonly isOwned: boolean;
  readonly onMark: (nodeId: number, priority: PassiveMarkPriority | null) => void;
}

function PassiveDiscoveryCardComponent({
  priority,
  extraPoints,
  isMeasured,
  isOwned,
  onMark,
  alternatives,
  getVerdict,
  ...viewInput
}: PassiveDiscoveryCardProps) {
  const { nodeId, locale, verdict } = viewInput;
  const copy = getPassivePlannerCopy(locale);
  const { info, headline, benefit, conflicts, drawback } =
    buildPassiveCardView(viewInput);
  const { node, condition, enemyStates = [], drawbackStatIndexes = [], notes } = info;
  const name = getDisplayName(node, locale);

  let points: string;
  if (isOwned) points = copy.owned;
  else if (extraPoints === undefined) points = isMeasured ? "–" : "+…";
  else if (extraPoints === null) points = copy.noPath;
  else if (priority !== null) points = copy.onRoute;
  else points = copy.points(extraPoints);
  const unknownPoints =
    isOwned || extraPoints !== undefined
      ? undefined
      : isMeasured
        ? copy.pointsUnavailable
        : copy.pointsPending;

  return (
    <SurfaceCard
      as="article"
      padding="sm"
      aria-label={name}
      data-testid={`passive-card-${nodeId}`}
      data-marked={priority ?? undefined}
      className={`flex h-full min-w-0 flex-col gap-2 ${priority !== null ? "!border-border-brass" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <PassiveNotableBadge info={info} locale={locale} />
        </div>
        {!node.anointOnly && (
          <span
            data-testid={`passive-points-${nodeId}`}
            title={
              unknownPoints === copy.pointsUnavailable
                ? unknownPoints
                : copy.pointsHint
            }
            className="min-w-20 shrink-0 pt-1 text-right font-mono text-[11px] text-ink-muted"
          >
            {unknownPoints ? (
              <>
                <span aria-hidden="true">{points}</span>
                <span className="sr-only">{unknownPoints}</span>
              </>
            ) : (
              points
            )}
          </span>
        )}
      </div>

      {verdict && (
        <p
          data-verdict={verdict.verdict}
          className={`text-sm font-semibold ${VERDICT_CLASSES[verdict.verdict].className}`}
        >
          <span aria-hidden="true">{VERDICT_CLASSES[verdict.verdict].glyph} </span>
          {copy.verdicts[verdict.verdict]}
        </p>
      )}

      {headline && (
        <p className="text-[13px] leading-snug text-ink-primary">{headline}</p>
      )}

      {alternatives && (
        <PassiveAlternatives
          view={alternatives}
          cardInput={viewInput}
          getVerdict={getVerdict}
          onMark={onMark}
        />
      )}

      <ul className="space-y-0.5 text-xs leading-relaxed text-ink-secondary">
        {node.stats.map((stat, index) => (
          <li
            key={index}
            className={
              drawbackStatIndexes.includes(index) ? "text-[#f09b95]" : undefined
            }
          >
            <PassiveStatText
              stat={stat}
              locale={locale}
              tone={drawbackStatIndexes.includes(index) ? "crimson" : "brass"}
            />
          </li>
        ))}
      </ul>

      {notes && (
        <div data-testid="passive-notes" className="space-y-1 leading-relaxed text-ink-primary">
          <PassiveNoteText notes={notes} locale={locale} />
        </div>
      )}

      {conflicts.length > 0 && (
        <Callout tone="crimson">
          <span className="font-semibold text-[#f09b95]">
            <span aria-hidden="true">⚠ </span>
            {conflicts.join(" · ")}
          </span>
        </Callout>
      )}

      {drawback && (
        <p className="text-xs leading-relaxed text-[#f09b95]">{drawback}</p>
      )}

      {node.anointOnly && (
        <Callout tone="frost" title={copy.anointOnly}>
          {node.recipe && (
            <>
              {copy.recipe}: <span lang="en">{node.recipe.join(" · ")}</span>
            </>
          )}
        </Callout>
      )}

      {condition && (
        <p
          data-condition={condition.tone}
          className={`text-xs leading-relaxed ${CONDITION_CLASSES[condition.tone].className}`}
        >
          <span aria-hidden="true">
            {CONDITION_CLASSES[condition.tone].glyph}{" "}
          </span>
          {condition.text}
        </p>
      )}

      <PassiveEnemyStates texts={enemyStates} />

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-1">
        <SegmentedControl<PassiveMarkPriority>
          size="sm"
          ariaLabel={copy.markLabel(name)}
          value={priority}
          onChange={(next) => onMark(nodeId, next)}
          onClear={() => onMark(nodeId, null)}
          options={[
            { value: "must", label: copy.must },
            { value: "nice", label: copy.nice },
          ]}
        />
        {benefit && (
          <span className="text-[11px] text-ink-muted">{benefit}</span>
        )}
      </div>
    </SurfaceCard>
  );
}

export const PassiveDiscoveryCard = memo(PassiveDiscoveryCardComponent);
