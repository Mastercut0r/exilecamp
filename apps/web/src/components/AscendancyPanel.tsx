import {
  collectGrantedSkillIds,
  findUngrantedSlots,
  getDisplayName,
  getFocusTagLabel,
  moveAscendancyPick,
  planAscendancyPoints,
  removeAscendancyPicks,
  setAscendancyPick,
  updateBuildPlanMeta,
  type AscendancyPick,
  type BuildPlan,
  type PassiveTreeIndex,
  type ProfilePassive,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getAscendancyCopy, listSlotSkillNames } from "../i18n/ascendancy";
import {
  getPickOption,
  listAscendancyNodes,
  listAscendancyStages,
  resolveAscendancyNode,
  type AscendancyNodeView,
  type AscendancyPickOption,
} from "../state/ascendancy-view";
import { getChargePlan } from "../state/charge-plan";
import { useAscendancyChange } from "../state/use-ascendancy-change";
import { AscendancyChangeNotice } from "./AscendancyChangeNotice";
import { AscendancyNode, isSupporting, NotableMention } from "./AscendancyNode";
import { PassiveStatText } from "./GameText";
import { PassiveNotableBadge } from "./PassiveNotable";
import { scrollElementIntoViewBelowHeader } from "./scroll-below-header";
import { Button, Callout, SectionPanel, StatusBadge, SurfaceCard } from "./ui";
import { FOCUS_HEADING, useFocusFallback } from "./useFocusFallback";

export interface AscendancyPanelProps {
  readonly build: BuildPlan;
  readonly tree: PassiveTreeIndex;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  /** See `ComboCatalog.passives`. */
  readonly passives: readonly ProfilePassive[];
  readonly skillNameBySlotId: ReadonlyMap<string, string>;
  readonly locale: SupportedLocale;
  readonly onUpdateBuild: (update: (build: BuildPlan) => BuildPlan) => void;
  readonly onAdoptSkill: (skill: SkillDefinition) => void;
  readonly onGoToMacroBoard: () => void;
  /** Moves scroll position and focus here once, after a link from another tab. */
  readonly isJumpTarget?: boolean;
  readonly onJumped?: () => void;
}

const NO_PICKS: readonly AscendancyPick[] = [];

/** Compares the ascendancies of the class without recommending one, and plans the 8 points. */
export function AscendancyPanel({
  build,
  tree,
  skills,
  supports,
  passives,
  skillNameBySlotId,
  locale,
  onUpdateBuild,
  onAdoptSkill,
  onGoToMacroBoard,
  isJumpTarget = false,
  onJumped,
}: AscendancyPanelProps) {
  const copy = getAscendancyCopy(locale);
  const { skillSlots, focusTags, profilePriorities, meta } = build;
  const names = useMemo(
    () => tree.dataset.classes.find(({ name }) => name === meta.className)?.ascendancies ?? [],
    [tree, meta.className],
  );
  const chosen = names.find((name) => name === meta.ascendancyName);

  const chargePlan = getChargePlan(build, passives);
  // Apart from `chargePlan`, planned points do not influence the rating.
  const nodesByName = useMemo(
    () =>
      new Map(
        names.map((name) => [
          name,
          listAscendancyNodes({ tree, buildPlan: build, catalog: { skills, supports, passives } }, name),
        ]),
      ),
    [
      names,
      tree,
      skills,
      supports,
      passives,
      chargePlan,
      skillSlots,
      focusTags,
      profilePriorities,
      meta.className,
      meta.ascendancyName,
      meta.importedNodeIds,
    ],
  );
  const skillsById = useMemo(
    () => new Map(skills.map((skill) => [skill.id, skill])),
    [skills],
  );

  const grantedSkillIds = useMemo(() => collectGrantedSkillIds(tree, build), [tree, build]);
  const ungrantedNames = listSlotSkillNames(
    findUngrantedSlots(build, grantedSkillIds),
    skillsById,
    locale,
  );

  const panelRef = useRef<HTMLDivElement>(null);
  const jump = () => {
    const panel = panelRef.current;
    if (!panel) return;
    panel.querySelector<HTMLElement>("[data-focus-heading]")?.focus({ preventScroll: true });
    scrollElementIntoViewBelowHeader(panel, { block: "start" });
  };
  useEffect(() => {
    if (!isJumpTarget) return;
    jump();
    onJumped?.();
  }, [isJumpTarget]);

  const [comparing, setComparing] = useState(false);
  const isComparing = chosen === undefined || comparing;
  // The two views differ a lot in height, so the old scroll position would be somewhere else.
  const viewKey = isComparing ? "compare" : chosen;
  const lastViewRef = useRef(viewKey);
  useLayoutEffect(() => {
    if (lastViewRef.current === viewKey) return;
    lastViewRef.current = viewKey;
    jump();
  }, [viewKey]);

  const loadTree = useCallback(() => Promise.resolve(tree), [tree]);
  const { request, pending, confirm, cancel } = useAscendancyChange(
    build,
    (change) => {
      setComparing(false);
      onUpdateBuild((current) => updateBuildPlanMeta(current, change));
    },
    loadTree,
  );
  const cancelChange = (name: string) => {
    cancel();
    panelRef.current?.querySelector<HTMLElement>(`[data-choose="${name}"]`)?.focus();
  };

  const focusProps = useFocusFallback();
  const nodeProps = { skillNameBySlotId, locale };
  const goals = focusTags.map((tag) => getFocusTagLabel(tag, locale));
  const hasSkills = skillNameBySlotId.size > 0;

  return (
    <div ref={panelRef} {...focusProps}>
      <SectionPanel
        title={copy.title}
        titleProps={FOCUS_HEADING}
        data-testid="ascendancy-panel"
        bodyClassName="space-y-4"
      >
        {names.length === 0 ? (
          <p className="text-sm text-ink-secondary">{copy.unknownClass}</p>
        ) : (
          <>
            {isComparing && (
              <p className="max-w-3xl text-sm text-ink-secondary">{copy.compareIntro}</p>
            )}
            {hasSkills ? (
              <p className="text-xs text-ink-secondary">
                {copy.basis(skillNameBySlotId.size, goals)}
              </p>
            ) : (
              <Callout tone="frost" title={copy.noSkillsTitle} dataTestId="ascendancy-no-skills">
                <p>{copy.noSkillsText(goals)}</p>
                <Button size="sm" className="mt-2" onClick={onGoToMacroBoard}>
                  {copy.noSkillsAction}
                </Button>
              </Callout>
            )}

            {ungrantedNames.length > 0 && (
              <Callout
                tone="crimson"
                role="status"
                title={copy.ungrantedTitle}
                dataTestId="ascendancy-ungranted-skills"
              >
                <p>{copy.ungrantedText(ungrantedNames)}</p>
                <Button size="sm" className="mt-2" onClick={onGoToMacroBoard}>
                  {copy.ungrantedAction}
                </Button>
              </Callout>
            )}

            {isComparing ? (
              <>
                {chosen && (
                  <Button size="sm" onClick={() => setComparing(false)}>
                    {copy.backToPlan}
                  </Button>
                )}
                <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))]">
                  {names.map((name) => (
                    <SurfaceCard
                      key={name}
                      as="article"
                      aria-labelledby={`ascendancy-${name}`}
                      data-testid={`ascendancy-card-${name}`}
                      className="min-w-0 space-y-4"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3
                          id={`ascendancy-${name}`}
                          className="font-display text-base font-semibold text-ink-primary"
                        >
                          {name}
                        </h3>
                        {name === chosen && (
                          <span className="text-xs text-ink-secondary">{copy.chosen}</span>
                        )}
                      </div>
                      <NodeLists
                        views={nodesByName.get(name)!}
                        locale={locale}
                        renderNode={(view) => <AscendancyNode view={view} {...nodeProps} />}
                      />
                      {name !== chosen && (
                        <Button
                          data-choose={name}
                          fullWidth
                          onClick={() => void request({ ascendancyName: name })}
                        >
                          {copy.choose(name)}
                        </Button>
                      )}
                      {pending?.change.ascendancyName === name && (
                        <AscendancyChangeNotice
                          build={build}
                          pending={pending}
                          skillsById={skillsById}
                          locale={locale}
                          onConfirm={confirm}
                          onCancel={() => cancelChange(name)}
                        />
                      )}
                    </SurfaceCard>
                  ))}
                </div>
              </>
            ) : (
              <PointPlan
                build={build}
                tree={tree}
                ascendancyName={chosen}
                views={nodesByName.get(chosen)!}
                skillsById={skillsById}
                grantedSkillIds={grantedSkillIds}
                locale={locale}
                onUpdateBuild={onUpdateBuild}
                onAdoptSkill={onAdoptSkill}
                onCompare={() => setComparing(true)}
                renderNode={(view, actions) => (
                  <AscendancyNode view={view} actions={actions} {...nodeProps} />
                )}
              />
            )}
          </>
        )}
      </SectionPanel>
    </div>
  );
}

/** Nodes with a use first, the others collapsed. Both keep the fixed order. */
function NodeLists({
  views,
  locale,
  isWide = false,
  renderNode,
}: {
  readonly views: readonly AscendancyNodeView[];
  readonly locale: SupportedLocale;
  readonly isWide?: boolean;
  readonly renderNode: (view: AscendancyNodeView) => ReactNode;
}) {
  const copy = getAscendancyCopy(locale);
  const renderList = (shown: readonly AscendancyNodeView[]) => (
    <ul
      className={`grid gap-4 ${isWide ? "gap-x-6 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]" : ""}`}
    >
      {shown.map((view) => (
        <li
          key={`${view.fit.nodeId}-${view.fit.choiceId}`}
          data-focus-item={`node-${view.fit.nodeId}-${view.fit.choiceId}`}
          className="min-w-0 border-t border-border-hairline pt-3"
        >
          {renderNode(view)}
        </li>
      ))}
    </ul>
  );
  const supporting = views.filter(isSupporting);
  const others = views.filter((view) => !isSupporting(view));
  return (
    <>
      {supporting.length > 0 ? (
        renderList(supporting)
      ) : (
        <p className="text-sm text-ink-secondary">{copy.nothingSupports}</p>
      )}
      {others.length > 0 && (
        <details data-testid="ascendancy-other-nodes">
          <summary className="cursor-pointer py-1 text-sm text-accent-brass-bright">
            {copy.otherNodes(others.some(({ fit }) => fit.status === "open"))}
          </summary>
          <div className="mt-2">{renderList(others)}</div>
        </details>
      )}
    </>
  );
}

function PointPlan({
  build,
  tree,
  ascendancyName,
  views,
  skillsById,
  grantedSkillIds,
  locale,
  onUpdateBuild,
  onAdoptSkill,
  onCompare,
  renderNode,
}: Pick<
  AscendancyPanelProps,
  "build" | "tree" | "locale" | "onUpdateBuild" | "onAdoptSkill"
> & {
  readonly ascendancyName: string;
  readonly views: readonly AscendancyNodeView[];
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly grantedSkillIds: ReadonlySet<string>;
  readonly onCompare: () => void;
  readonly renderNode: (view: AscendancyNodeView, actions: ReactNode) => ReactNode;
}) {
  const copy = getAscendancyCopy(locale);
  const allPicks = build.ascendancyPlan?.picks ?? NO_PICKS;
  const { picks, plan } = useMemo(() => {
    const all = planAscendancyPoints({ tree, ascendancyName, picks: allPicks });
    // Nodes of another ascendancy stay saved for changing back, but do not belong here.
    const own = allPicks.filter((_, index) => all.steps[index]!.status !== "otherAscendancy");
    return { picks: own, plan: planAscendancyPoints({ tree, ascendancyName, picks: own }) };
  }, [tree, ascendancyName, allPicks]);

  const resolve = (nodeId: number) =>
    resolveAscendancyNode(
      tree,
      ascendancyName,
      nodeId,
      plan.choiceIds.get(nodeId) ??
        picks.find((pick) => pick.nodeId === nodeId)?.choiceId,
    );
  const nameOf = (nodeId: number) => {
    const node = resolve(nodeId);
    return node ? getDisplayName(node, locale) : copy.unknownNode(nodeId);
  };

  const picksRef = useRef<HTMLOListElement>(null);
  /** Moving takes the focused button out of the page for a moment, which drops the focus. */
  const movedRef = useRef<{ readonly nodeId: number; readonly step: -1 | 1 }>(undefined);
  useLayoutEffect(() => {
    const moved = movedRef.current;
    if (!moved) return;
    movedRef.current = undefined;
    const buttons = [moved.step, -moved.step].map((step) =>
      picksRef.current?.querySelector<HTMLButtonElement>(
        `[data-focus-item="${moved.nodeId}"] [data-step="${step}"]:not(:disabled)`,
      ),
    );
    buttons.find((button) => button != null)?.focus();
  }, [allPicks]);
  const move = (index: number, step: -1 | 1) => {
    const { nodeId } = picks[index]!;
    // Nodes of another ascendancy may stand in between.
    const target = allPicks.indexOf(picks[index + step]!);
    movedRef.current = { nodeId, step };
    onUpdateBuild((current) => moveAscendancyPick(current, nodeId, target));
  };
  const remove = (nodeId: number) =>
    onUpdateBuild((current) => removeAscendancyPicks(current, [nodeId]));

  const renderActions = (view: AscendancyNodeView) => {
    const { nodeId, choiceId } = view.fit;
    const option = getPickOption({ tree, ascendancyName, picks, plan }, nodeId, choiceId);
    const isPlanned = option.kind === "picked" || option.kind === "onPath";
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {renderPickAction(view, option)}
        {isPlanned &&
          view.fit.grantedSkills.map(({ skillId, slotIds, statIndex }) => {
            const skill = skillId && skillsById.get(skillId);
            // A pick beyond the points grants nothing.
            if (!skill || slotIds.length > 0 || !grantedSkillIds.has(skill.id)) return null;
            return (
              <Button
                key={statIndex}
                size="sm"
                aria-label={copy.adoptSkillLabel(getDisplayName(skill, locale))}
                onClick={() => onAdoptSkill(skill)}
              >
                {copy.adoptSkill}
              </Button>
            );
          })}
      </div>
    );
  };

  const renderPickAction = (
    { fit: { nodeId, choiceId }, node }: AscendancyNodeView,
    option: AscendancyPickOption,
  ) => {
    const name = getDisplayName(node, locale);
    if (option.kind === "onPath") {
      return <p className="text-xs text-ink-secondary">{copy.onPath}</p>;
    }
    if (option.kind === "tooExpensive") {
      return <p className="text-xs text-ink-secondary">{copy.tooExpensive(option.cost)}</p>;
    }
    if (option.kind === "impossible") {
      return <p className="text-xs text-ink-secondary">{copy.pickStatuses[option.status]}</p>;
    }
    if (option.kind === "blocked") {
      return (
        <div className="flex flex-wrap items-center gap-1 text-xs text-ink-secondary">
          <span>{copy.blockedBy}</span>
          {option.byNodeIds.map((id) => {
            const blocker = resolve(id);
            return blocker && <NotableMention key={id} node={blocker} locale={locale} />;
          })}
        </div>
      );
    }
    // One button for all states, so that it keeps the focus.
    const isPicked = option.kind === "picked";
    return (
      <Button
        size="sm"
        variant={isPicked ? "ghost" : "secondary"}
        aria-label={
          isPicked
            ? copy.removeLabel(name)
            : option.isSwitch
              ? copy.switchOptionLabel(name)
              : copy.pickLabel(name, option.cost)
        }
        onClick={() =>
          isPicked
            ? remove(nodeId)
            : onUpdateBuild((current) => setAscendancyPick(current, nodeId, choiceId))
        }
      >
        {isPicked ? copy.remove : option.isSwitch ? copy.switchOption : copy.pick(option.cost)}
      </Button>
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-display text-lg font-semibold text-ink-primary">
            {ascendancyName}
          </h3>
          <p role="status" data-testid="ascendancy-points" className="text-sm text-ink-secondary">
            {copy.planned(plan.cost)}
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={onCompare}>
          {copy.compare}
        </Button>
      </div>

      <ol className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
        {listAscendancyStages(tree, plan).map(({ points, nodeIds }, index) => (
          <li
            key={points}
            data-testid={`ascendancy-stage-${points}`}
            className="min-w-0 rounded-[var(--radius-card)] border border-border-hairline bg-surface-inset p-3"
          >
            <h4 className="font-display text-sm font-semibold text-accent-brass-bright">
              {copy.stage(index + 1)}
            </h4>
            <p className="text-xs text-ink-secondary">{copy.afterPoints(points)}</p>
            {nodeIds.length === 0 ? (
              <p className="mt-2 text-xs text-ink-secondary">{copy.stageEmpty}</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {nodeIds.map((nodeId) => {
                  const node = resolve(nodeId)!;
                  return (
                    <li key={nodeId} className="min-w-0 text-xs text-ink-secondary">
                      <PassiveNotableBadge info={{ node }} locale={locale} size="sm" />
                      {!node.ascendancyNotable && (
                        <p className="mt-0.5">
                          {node.stats.map((stat, index) => (
                            <Fragment key={index}>
                              {index > 0 && ", "}
                              <PassiveStatText stat={stat} locale={locale} />
                            </Fragment>
                          ))}
                        </p>
                      )}
                      {plan.openChoiceNodeIds.includes(nodeId) && (
                        <p className="mt-0.5 text-accent-brass-bright">{copy.optionOpen}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ol>

      <section data-focus-region="picks" className="space-y-2">
        <h4
          {...FOCUS_HEADING}
          className="font-display text-sm font-semibold text-accent-brass-bright"
        >
          {copy.picksTitle}
        </h4>
        <p className="text-xs text-ink-secondary">
          {picks.length > 0 ? copy.picksHint : copy.picksEmpty}
        </p>
        <ol ref={picksRef} data-testid="ascendancy-picks" className="space-y-1.5">
          {plan.steps.map(({ nodeId, status, cost }, index) => {
            const node = resolve(nodeId);
            const name = nameOf(nodeId);
            return (
              <li
                key={nodeId}
                data-focus-item={nodeId}
                data-status={status}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-border-hairline pt-1.5"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
                  <span className="font-mono">{index + 1}.</span>
                  {node ? (
                    <PassiveNotableBadge info={{ node }} locale={locale} size="sm" />
                  ) : (
                    <span>{name}</span>
                  )}
                  {status === "planned" ? (
                    <StatusBadge variant="meta" items={[copy.points(cost)]} />
                  ) : (
                    <span className="text-[#f09b95]">
                      {status === "overLimit"
                        ? copy.tooExpensive(cost)
                        : copy.pickStatuses[status]}
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  {([-1, 1] as const).map((step) => (
                    <Button
                      key={step}
                      size="sm"
                      data-step={step}
                      disabled={picks[index + step] === undefined}
                      aria-label={
                        step === -1 ? copy.earlierLabel(name) : copy.laterLabel(name)
                      }
                      onClick={() => move(index, step)}
                    >
                      <span aria-hidden="true">{step === -1 ? "↑" : "↓"}</span>
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={copy.removeLabel(name)}
                    onClick={() => remove(nodeId)}
                  >
                    {copy.remove}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section data-focus-region="nodes" className="space-y-2">
        <h4
          {...FOCUS_HEADING}
          className="font-display text-sm font-semibold text-accent-brass-bright"
        >
          {copy.nodesTitle}
        </h4>
        <NodeLists
          views={views}
          locale={locale}
          isWide
          renderNode={(view) => renderNode(view, renderActions(view))}
        />
      </section>
    </>
  );
}
