import {
  MAX_PASSIVE_POINT_LIMIT,
  MIN_PASSIVE_POINT_LIMIT,
  collectAffordableNodeIds,
  evaluateRouteProgress,
  getDisplayName,
  getFocusTagLabel,
  layoutPassiveRoute,
  type BuildPlan,
  type PassiveMarkPriority,
  type PassiveRoute,
  type PassiveRouteHint,
  type PassiveTreeIndex,
  type SupportedLocale,
  type SurvivalCoverage,
} from "@poe2-planner/domain";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getPassivePlannerCopy } from "../i18n/passive-planner";
import { getPassiveRouteCopy } from "../i18n/passive-route";
import type { PassiveDiscovery, SurvivalGap } from "../state/passive-discovery";
import { useBalanceAdvice } from "../state/use-balance-advice";
import type { PassiveRouteView } from "../state/use-passive-route";
import type { TooltipSelection } from "./InfoTooltip";
import {
  buildPassiveInfo,
  type PassiveDamageGainSource,
} from "./PassiveDiscoveryCard";
import { PassiveNotableBadge, type PassiveNotableInfo } from "./PassiveNotable";
import { PassiveRouteMap, scrollMapIntoView } from "./PassiveRouteMap";
import { PassiveRoutePlan } from "./PassiveRoutePlan";
import { SurvivalLevelLabel } from "./SurvivalLevelLabel";
import {
  Button,
  Callout,
  RangeSlider,
  SectionPanel,
  StatusBadge,
  TextInput,
  type CalloutTone,
} from "./ui";
import { FOCUS_HEADING, useFocusFallback } from "./useFocusFallback";

const MAX_VISIBLE_HINTS = 3;

export interface PassiveRoutePanelProps {
  readonly build: BuildPlan;
  readonly tree: PassiveTreeIndex;
  readonly discovery: PassiveDiscovery;
  readonly coverage: SurvivalCoverage;
  readonly gap: SurvivalGap | undefined;
  readonly routeView: PassiveRouteView;
  readonly damageGains: PassiveDamageGainSource | undefined;
  readonly skillNameBySlotId: ReadonlyMap<string, string>;
  readonly locale: SupportedLocale;
  readonly onMark: (
    nodeId: number,
    priority: PassiveMarkPriority | null,
  ) => void;
  readonly onPointLimit: (limit: number | null) => void;
  /** Removes all marks and the point limit. */
  readonly onReset: () => void;
  readonly onGoToProfile: () => void;
}

/** "Your route": how the marked notables connect and what the available points reach. */
export function PassiveRoutePanel({
  build,
  tree,
  discovery,
  coverage,
  gap,
  routeView,
  damageGains,
  skillNameBySlotId,
  locale,
  onMark,
  onPointLimit,
  onReset,
  onGoToProfile,
}: PassiveRoutePanelProps) {
  const copy = getPassiveRouteCopy(locale);
  const plannerCopy = getPassivePlannerCopy(locale);
  const { route, onTheWayNodeIds, failure, retry } = routeView;
  const { className, importedNodeIds } = build.meta;
  const marks = build.passivePlan?.marks ?? [];
  const pointLimit = build.passivePlan?.pointLimit;

  const getInfo = useCallback(
    (nodeId: number) =>
      buildPassiveInfo({
        nodeId,
        tree,
        className,
        discovery,
        skillNameBySlotId,
        locale,
        damageGains,
      }),
    [tree, className, discovery, skillNameBySlotId, locale, damageGains],
  );
  const layout = useMemo(
    () => route && layoutPassiveRoute(route, onTheWayNodeIds),
    [route, onTheWayNodeIds],
  );
  // Moving the slider only repeats these steps, never the route itself.
  const progress = useMemo(
    () => route && evaluateRouteProgress(route, pointLimit),
    [route, pointLimit],
  );
  const reachedPath = useMemo(
    () =>
      route
        ? collectAffordableNodeIds(route, pointLimit)
        : new Set<number>(),
    [route, pointLimit],
  );
  const goalsByNodeId = useMemo(() => {
    const result = new Map<number, string[]>();
    for (const { goal, markedNodeIds } of coverage.goals) {
      for (const nodeId of markedNodeIds) {
        result.set(nodeId, [...(result.get(nodeId) ?? []), goal]);
      }
    }
    return result;
  }, [coverage]);

  const markedIds = new Set(marks.map((mark) => mark.nodeId));
  const [highlight, setHighlight] = useState<{
    readonly nodeId: number;
    readonly wasMarked: boolean;
  }>();
  // Ends when the notable is removed, here or on its card.
  const highlightedId =
    highlight && (!highlight.wasMarked || markedIds.has(highlight.nodeId))
      ? highlight.nodeId
      : undefined;
  // Clicking the shown notable again, anywhere in the panel, hides it.
  const getMapSelection = (nodeId: number): TooltipSelection => {
    const selected = highlightedId === nodeId;
    return {
      selected,
      onToggle: () =>
        setHighlight(
          selected ? undefined : { nodeId, wasMarked: markedIds.has(nodeId) },
        ),
    };
  };
  const mapRef = useRef<HTMLElement>(null);
  // Only after a click, never because the map appears again.
  useLayoutEffect(() => {
    if (highlight && mapRef.current) scrollMapIntoView(mapRef.current);
  }, [highlight]);
  const hasSteps = route !== undefined && route.steps.length > 0;

  const focusProps = useFocusFallback();

  return (
    <SectionPanel
      {...focusProps}
      title={copy.title}
      titleProps={FOCUS_HEADING}
      data-testid="passive-route-panel"
      headerMeta={
        <span role="status">
          <StatusBadge
            variant="meta"
            dataTestId="passive-summary"
            items={[
              plannerCopy.summaryMarked(marks.length),
              marks.length > 0 &&
                route &&
                plannerCopy.summaryPoints(route.totalPoints, route.exact),
              marks.length > 0 &&
                route &&
                route.unreachable.length > 0 &&
                plannerCopy.summaryUnreachable(route.unreachable.length),
            ]}
          />
        </span>
      }
      headerAction={
        marks.length > 0 ? (
          <ResetRoute
            markCount={marks.length}
            hasLimit={pointLimit !== undefined}
            locale={locale}
            onReset={onReset}
          />
        ) : undefined
      }
    >
      {marks.length === 0 ? (
        <p data-testid="passive-route-empty" className="text-sm text-ink-secondary">
          {copy.empty}
        </p>
      ) : !route && !failure ? (
        <p className="text-sm text-ink-secondary">{copy.calculating}</p>
      ) : (
        <div className="space-y-5">
          {failure && (
            <>
              <Callout
                tone="crimson"
                role="alert"
                dataTestId="passive-route-error"
                title={
                  failure === "failed" ? copy.errorTitle : copy.recalculating
                }
              >
                <p>{copy.errorText}</p>
                {/* Not `disabled` while calculating: that would drop the keyboard focus. */}
                <Button
                  size="sm"
                  className="mt-2"
                  data-testid="passive-route-retry"
                  aria-disabled={failure !== "failed"}
                  onClick={() => {
                    if (failure === "failed") retry();
                  }}
                >
                  {copy.retry}
                </Button>
              </Callout>
              <MarkedNodeGroup
                title={copy.markedTitle}
                dataTestId="passive-route-marked"
                entries={marks.map(({ nodeId, priority }) => ({
                  nodeId,
                  text: priority === "must" ? plannerCopy.must : plannerCopy.nice,
                }))}
                {...{ tree, getInfo, locale, onMark }}
              />
            </>
          )}
          {layout && progress && route && hasSteps && (
            <>
              <PointLimitControl
                route={route}
                pointLimit={pointLimit}
                locale={locale}
                onPointLimit={onPointLimit}
              />
              <p
                data-testid="passive-route-progress"
                className="text-sm text-ink-primary"
              >
                {progress.next ? (
                  <>
                    {copy.reachedSome(
                      progress.reachedNodeIds.length,
                      route.steps.length,
                    )}{" "}
                    {copy.nextBefore}{" "}
                    <PassiveNotableBadge
                      inline
                      info={getInfo(progress.next.nodeId)}
                      selection={getMapSelection(progress.next.nodeId)}
                      locale={locale}
                    />
                    {copy.nextAfter(progress.next.missingPoints)}
                  </>
                ) : (
                  copy.reachedAll(route.steps.length, route.totalPoints)
                )}
              </p>
              <div className="space-y-2">
                <PassiveRoutePlan
                  route={route}
                  layout={layout}
                  reachedNodeIds={reachedPath}
                  startLabel={
                    importedNodeIds.length > 0
                      ? copy.yourTree
                      : [copy.start, className]
                  }
                  goalsByNodeId={goalsByNodeId}
                  getInfo={getInfo}
                  getMapSelection={getMapSelection}
                  locale={locale}
                />
                {!route.exact && (
                  <p
                    data-testid="passive-route-approximate"
                    className="text-xs text-ink-secondary"
                  >
                    ≈ {copy.approximate}
                  </p>
                )}
                <p className="text-xs text-ink-muted">
                  {[
                    copy.legend,
                    onTheWayNodeIds.length > 0 && copy.legendOnTheWay,
                    progress.next && copy.legendLimit,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </p>
              </div>
            </>
          )}

          <MarkedNodeGroup
            title={copy.unreachableTitle}
            dataTestId="passive-route-unreachable"
            entries={(route?.unreachable ?? [])
              .filter(({ nodeId }) => markedIds.has(nodeId))
              .map(({ nodeId, reason }) => ({
                nodeId,
                text: copy.unreachableReasons[reason],
              }))}
            {...{ tree, getInfo, locale, onMark }}
          />
          <MarkedNodeGroup
            title={copy.ownedTitle}
            dataTestId="passive-route-owned"
            entries={(route?.alreadyOwned ?? [])
              .filter((nodeId) => markedIds.has(nodeId))
              .map((nodeId) => ({ nodeId }))}
            {...{ tree, getInfo, locale, onMark }}
          />

          {/* The map comes first on small screens and follows on the right on large ones. */}
          <div
            className={`grid gap-5 border-t border-border-hairline pt-4 ${
              route && hasSteps
                ? "lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]"
                : ""
            }`}
          >
            {route && hasSteps && (
              <PassiveRouteMap
                ref={mapRef}
                tree={tree}
                route={route}
                reachedNodeIds={reachedPath}
                getInfo={getInfo}
                highlightedId={highlightedId}
                onClearHighlight={() => setHighlight(undefined)}
                locale={locale}
              />
            )}
            <div className="min-w-0 space-y-5 lg:order-first">
              {route && hasSteps && (
                <details
                  data-testid="passive-route-list"
                  data-focus-region="list"
                >
                  <summary
                    data-focus-heading=""
                    className="font-display cursor-pointer text-sm font-semibold text-accent-brass-bright"
                  >
                    {copy.listTitle(route.steps.length)}
                  </summary>
                  <ol className="mt-3 space-y-2">
                    {route.steps
                      .filter((step) => markedIds.has(step.nodeId))
                      .map((step) => (
                        <MarkedNodeRow
                          key={step.nodeId}
                          nodeId={step.nodeId}
                          order={step.order}
                          highlighted={highlightedId === step.nodeId}
                          getMapSelection={getMapSelection}
                          text={[
                            plannerCopy.points(step.addedPoints),
                            copy.cumulative(step.cumulativePoints),
                            step.priority === "must"
                              ? plannerCopy.must
                              : plannerCopy.nice,
                            ...(goalsByNodeId.get(step.nodeId) ?? []).map((goal) =>
                              getFocusTagLabel(goal, locale),
                            ),
                            reachedPath.has(step.nodeId)
                              ? copy.reached
                              : copy.notReached,
                          ].join(" · ")}
                          {...{ tree, getInfo, locale, onMark }}
                        />
                      ))}
                  </ol>
                  {onTheWayNodeIds.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                      {copy.onTheWay}:
                      {onTheWayNodeIds.map((nodeId) => (
                        <PassiveNotableBadge
                          key={nodeId}
                          size="sm"
                          info={getInfo(nodeId)}
                          selection={getMapSelection(nodeId)}
                          locale={locale}
                        />
                      ))}
                    </div>
                  )}
                </details>
              )}
              <BalanceAndHints
                {...{
                  routeView,
                  markedIds,
                  coverage,
                  gap,
                  hasImportedTree: importedNodeIds.length > 0,
                  getInfo,
                  locale,
                  onMark,
                  getMapSelection:
                    route && hasSteps ? getMapSelection : undefined,
                  onGoToProfile,
                }}
              />
            </div>
          </div>
        </div>
      )}
    </SectionPanel>
  );
}

/** Asks before it removes everything. The focus follows from button to question and back. */
function ResetRoute({
  markCount,
  hasLimit,
  locale,
  onReset,
}: {
  readonly markCount: number;
  readonly hasLimit: boolean;
  readonly locale: SupportedLocale;
  readonly onReset: () => void;
}) {
  const copy = getPassiveRouteCopy(locale);
  const [state, setState] = useState<"idle" | "asking" | "cancelled">("idle");

  if (state !== "asking") {
    return (
      <Button
        variant="danger"
        size="sm"
        data-testid="passive-reset"
        autoFocus={state === "cancelled"}
        onClick={() => setState("asking")}
      >
        {copy.reset}
      </Button>
    );
  }
  return (
    <div
      role="group"
      aria-labelledby="passive-reset-prompt"
      data-testid="passive-reset-question"
      className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-accent-crimson-rim/65 bg-[#2e0f0f]/80 px-2.5 py-1"
      onKeyDown={(event) => {
        if (event.key === "Escape") setState("cancelled");
      }}
    >
      <span
        id="passive-reset-prompt"
        className="text-xs font-medium text-[#f8d8d4]"
      >
        {copy.resetPrompt(markCount, hasLimit)}
      </span>
      <Button
        variant="danger"
        size="sm"
        data-testid="passive-reset-confirm"
        onClick={onReset}
      >
        {copy.resetConfirm}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        data-testid="passive-reset-cancel"
        autoFocus
        onClick={() => setState("cancelled")}
      >
        {copy.cancel}
      </Button>
    </div>
  );
}

function PointLimitControl({
  route,
  pointLimit,
  locale,
  onPointLimit,
}: {
  readonly route: PassiveRoute;
  readonly pointLimit: number | undefined;
  readonly locale: SupportedLocale;
  readonly onPointLimit: (limit: number | null) => void;
}) {
  const copy = getPassiveRouteCopy(locale);
  // More points than the route needs change nothing, so the slider ends there.
  const max = Math.min(route.totalPoints, MAX_PASSIVE_POINT_LIMIT);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label
        htmlFor="passive-point-limit"
        className="text-sm font-medium text-ink-primary"
      >
        {copy.limitLabel}
      </label>
      <RangeSlider
        id="passive-point-limit"
        data-testid="passive-limit-slider"
        className="max-w-xl flex-1 basis-40"
        min={MIN_PASSIVE_POINT_LIMIT}
        max={max}
        value={Math.min(pointLimit ?? max, max)}
        aria-valuetext={
          pointLimit === undefined ? copy.noLimit : copy.points(pointLimit)
        }
        onChange={(event) => onPointLimit(event.currentTarget.valueAsNumber)}
      />
      <TextInput
        type="number"
        size="sm"
        fullWidth={false}
        inputMode="numeric"
        className="w-28 font-mono"
        data-testid="passive-limit-input"
        aria-label={copy.limitFieldLabel}
        min={MIN_PASSIVE_POINT_LIMIT}
        max={MAX_PASSIVE_POINT_LIMIT}
        placeholder={copy.noLimit}
        value={pointLimit ?? ""}
        onChange={(event) => {
          const { value } = event.currentTarget;
          onPointLimit(value === "" ? null : Number(value));
        }}
      />
      <Button
        size="sm"
        variant="ghost"
        data-testid="passive-limit-clear"
        disabled={pointLimit === undefined}
        onClick={() => onPointLimit(null)}
      >
        {copy.noLimit}
      </Button>
    </div>
  );
}

interface NodeActionProps {
  readonly getInfo: (nodeId: number) => PassiveNotableInfo;
  readonly locale: SupportedLocale;
  readonly onMark: PassiveRoutePanelProps["onMark"];
  /** Missing while there is no map. */
  readonly getMapSelection?: (nodeId: number) => TooltipSelection;
}

function MarkedNodeRow({
  nodeId,
  order,
  text,
  tree,
  getInfo,
  locale,
  highlighted = false,
  onMark,
  getMapSelection,
}: NodeActionProps & {
  readonly nodeId: number;
  /** Shown on the map right now. */
  readonly highlighted?: boolean;
  readonly order?: number;
  readonly text?: string;
  readonly tree: PassiveTreeIndex;
}) {
  const copy = getPassiveRouteCopy(locale);
  const info = tree.getNodeById(nodeId) ? getInfo(nodeId) : undefined;
  const name = info
    ? getDisplayName(info.node, locale)
    : copy.unknownNode(nodeId);
  return (
    <li
      data-focus-item={`remove-${nodeId}`}
      aria-current={highlighted || undefined}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-chip)] ${
        highlighted ? "bg-accent-frost/[0.13] shadow-[inset_2px_0_0_var(--color-accent-frost)]" : ""
      }`}
    >
      {order !== undefined && (
        <span className="w-5 text-right font-mono text-xs text-ink-muted">
          {order}.
        </span>
      )}
      {info ? (
        <PassiveNotableBadge
          info={info}
          locale={locale}
          size="sm"
          selection={getMapSelection?.(nodeId)}
        />
      ) : (
        <span className="text-xs text-ink-primary">{name}</span>
      )}
      {text && <span className="text-xs text-ink-secondary">{text}</span>}
      <Button
        size="sm"
        variant="ghost"
        data-testid={`passive-remove-${nodeId}`}
        aria-label={copy.removeLabel(name)}
        onClick={() => onMark(nodeId, null)}
      >
        {copy.remove}
      </Button>
    </li>
  );
}

function MarkedNodeGroup({
  title,
  dataTestId,
  entries,
  ...row
}: NodeActionProps & {
  readonly title: string;
  readonly dataTestId: string;
  readonly entries: readonly { readonly nodeId: number; readonly text?: string }[];
  readonly tree: PassiveTreeIndex;
}) {
  if (entries.length === 0) return null;
  return (
    <section
      data-testid={dataTestId}
      data-focus-region={dataTestId}
      className="space-y-2"
    >
      <h3 {...FOCUS_HEADING} className="text-sm font-semibold text-ink-primary">
        {title}
      </h3>
      <ul className="space-y-2">
        {entries.map((entry) => (
          <MarkedNodeRow key={entry.nodeId} {...entry} {...row} />
        ))}
      </ul>
    </section>
  );
}

function BalanceAndHints({
  coverage,
  gap,
  hasImportedTree,
  routeView,
  markedIds,
  getInfo,
  locale,
  onMark,
  getMapSelection,
  onGoToProfile,
}: NodeActionProps & {
  readonly coverage: SurvivalCoverage;
  readonly gap: SurvivalGap | undefined;
  readonly hasImportedTree: boolean;
  readonly routeView: PassiveRouteView;
  readonly markedIds: ReadonlySet<number>;
  readonly onGoToProfile: () => void;
}) {
  const copy = getPassiveRouteCopy(locale);
  const plannerCopy = getPassivePlannerCopy(locale);

  const { status, suggestion, hints } = useBalanceAdvice(gap, routeView);
  // The last hints stay while new ones are calculated, except for those already followed.
  const visibleHints = (hints ?? [])
    .filter(
      (hint) => markedIds.has(hint.nodeId) === (hint.kind === "saving"),
    )
    .slice(0, MAX_VISIBLE_HINTS);

  const renderAction = (nodeId: number, isMarked: boolean) => {
    const name = getDisplayName(getInfo(nodeId).node, locale);
    return (
      <Button
        size="sm"
        data-testid={`passive-hint-action-${nodeId}`}
        aria-label={
          isMarked ? copy.removeLabel(name) : plannerCopy.markLabel(name)
        }
        onClick={() => onMark(nodeId, isMarked ? null : "nice")}
      >
        {isMarked ? copy.remove : copy.mark}
      </Button>
    );
  };

  return (
    <>
      <section
        data-testid="passive-route-balance"
        data-focus-region="balance"
        className="space-y-2"
      >
        <h3
          {...FOCUS_HEADING}
          className="font-display text-sm font-semibold text-accent-brass-bright"
        >
          {copy.balanceTitle}
        </h3>
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium text-ink-primary">
          <span>{copy.offense(coverage.offenseCount, hasImportedTree)}</span>
          <span>{copy.survival(coverage.survivalCount, hasImportedTree)}</span>
        </p>
        {coverage.goals.length > 0 ? (
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-secondary">
            {coverage.goals.map((entry) => (
              <li key={entry.goal} data-level={entry.level}>
                {getFocusTagLabel(entry.goal, locale)}:{" "}
                <SurvivalLevelLabel
                  coverage={entry}
                  hasImportedTree={hasImportedTree}
                  locale={locale}
                />
              </li>
            ))}
          </ul>
        ) : (
          <Callout tone="brass" dataTestId="passive-route-no-goals">
            <p>{copy.noGoals}</p>
            <Button size="sm" className="mt-2" onClick={onGoToProfile}>
              {plannerCopy.noGoalsAction}
            </Button>
          </Callout>
        )}
        {gap && (
          <Callout tone="brass" dataTestId="passive-route-gap">
            <p>
              {gap.goal !== undefined
                ? copy.gapGoal(getFocusTagLabel(gap.goal, locale), hasImportedTree)
                : copy.gapShare(coverage.survivalCount, markedIds.size)}
            </p>
            {/* Fixed height, so the result never moves the page: on small screens three lines
                of text above the button, otherwise one line. */}
            <div
              data-testid="passive-route-suggestion"
              data-focus-item={suggestion && `mark-${suggestion.nodeId}`}
              className="flex h-[6.25rem] flex-col justify-between sm:h-7 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="min-w-0">
                {suggestion ? (
                  <>
                    {copy.gapSuggestion}{" "}
                    <PassiveNotableBadge
                      inline
                      info={getInfo(suggestion.nodeId)}
                      selection={getMapSelection?.(suggestion.nodeId)}
                      locale={locale}
                    />
                    {suggestion.points !== undefined &&
                      ` (${plannerCopy.points(suggestion.points)})`}
                  </>
                ) : status === "pending" ? (
                  copy.gapPending
                ) : (
                  copy.gapNoSuggestion
                )}
              </div>
              {suggestion && (
                <div>{renderAction(suggestion.nodeId, false)}</div>
              )}
            </div>
          </Callout>
        )}
      </section>

      {!hints && routeView.route && routeView.route.steps.length > 0 && (
        // As tall as three hints, so the notables below stay in place when they arrive.
        <section
          data-testid="passive-route-hints-pending"
          data-focus-region="hints"
          className="h-[447.5px] space-y-2 sm:h-[222.5px]"
        >
          <h3
            {...FOCUS_HEADING}
            className="font-display text-sm font-semibold text-accent-brass-bright"
          >
            {copy.hintsTitle}
          </h3>
          <p className="text-xs text-ink-secondary">{copy.hintsPending}</p>
        </section>
      )}
      {visibleHints.length > 0 && (
        <section
          data-testid="passive-route-hints"
          data-focus-region="hints"
          className="space-y-2"
        >
          <h3
            {...FOCUS_HEADING}
            className="font-display text-sm font-semibold text-accent-brass-bright"
          >
            {copy.hintsTitle}
          </h3>
          <ul className="space-y-2">
            {visibleHints.map((hint) => {
              const { tone, title, text } = describeHint(hint, locale);
              const isMarked = hint.kind === "saving";
              return (
                <li
                  key={hint.nodeId}
                  data-hint={hint.kind}
                  data-focus-item={`${isMarked ? "remove" : "mark"}-${hint.nodeId}`}
                >
                  <Callout tone={tone} className="max-sm:min-h-[134.5px]">
                    <HintLine action={renderAction(hint.nodeId, isMarked)}>
                      <span className="font-semibold text-ink-primary">
                        {title}
                      </span>{" "}
                      <PassiveNotableBadge
                        inline
                        info={getInfo(hint.nodeId)}
                        selection={getMapSelection?.(hint.nodeId)}
                        locale={locale}
                      />
                      <span className="block">{text}</span>
                    </HintLine>
                  </Callout>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function HintLine({
  action,
  children,
}: {
  readonly action: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">{children}</div>
      {action}
    </div>
  );
}

function describeHint(
  hint: PassiveRouteHint,
  locale: SupportedLocale,
): { readonly tone: CalloutTone; readonly title: string; readonly text: string } {
  const copy = getPassiveRouteCopy(locale);
  if (hint.kind === "onTheWay") {
    return { tone: "frost", title: copy.hintFree, text: copy.hintFreeText };
  }
  if (hint.kind === "saving") {
    return {
      tone: "brass",
      title: copy.hintSaving(hint.savedPoints),
      text: copy.hintSavingText,
    };
  }
  const goal = hint.forGoal && getFocusTagLabel(hint.forGoal, locale);
  return {
    tone: "jade",
    title: copy.hintCheap(hint.extraPoints, goal),
    text: goal ? copy.hintGoalText(goal) : copy.hintCheapText,
  };
}
