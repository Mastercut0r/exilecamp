import {
  createPassiveDamageGains,
  createPassiveVerdicts,
  evaluateSurvivalCoverage,
  getDisplayName,
  getFocusTagLabel,
  normalizePassiveQuery,
  resetPassivePlan,
  searchPassivesByName,
  type BuildPlan,
  type PassiveGroup,
  type PassiveMark,
  type PassiveMarkPriority,
  type PassiveTreeIndex,
  type ProfilePassive,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getMechanicLabel } from "../i18n/mechanics";
import {
  getPassivePlannerCopy,
  type PassivePlannerCopy,
} from "../i18n/passive-planner";
import { getChargePlan } from "../state/charge-plan";
import {
  INITIAL_CARD_COUNT,
  INITIAL_GOAL_CARD_COUNT,
  MORE_CARD_COUNT,
  discoverPassives,
  filterDiscoveryBySlot,
  findSurvivalGap,
  getSelectedDefenseGoals,
  groupSurvivalByGoal,
} from "../state/passive-discovery";
import { usePassiveTree } from "../state/passive-tree-loader";
import {
  usePassiveAlternativeCandidates,
  usePassiveAlternatives,
} from "../state/use-passive-alternatives";
import { usePassiveRoute } from "../state/use-passive-route";
import { AscendancyPanel } from "./AscendancyPanel";
import { GermanStatTextsContext } from "./GameText";
import {
  PassiveDiscoveryCard,
  type PassiveCardSection,
  type PassiveDamageGainSource,
} from "./PassiveDiscoveryCard";
import { PassiveRoutePanel } from "./PassiveRoutePanel";
import { SurvivalLevelLabel } from "./SurvivalLevelLabel";
import {
  Button,
  Callout,
  SearchIcon,
  SectionPanel,
  SegmentedControl,
  TextInput,
} from "./ui";

export interface PassivePlannerProps {
  readonly build: BuildPlan;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  /** See `ComboCatalog.passives`. */
  readonly passives: readonly ProfilePassive[];
  readonly locale: SupportedLocale;
  readonly onMark: (
    nodeId: number,
    priority: PassiveMarkPriority | null,
  ) => void;
  /** `null` removes the limit. */
  readonly onPointLimit: (limit: number | null) => void;
  /** Changes the ascendancy or its point plan, or resets the route. */
  readonly onUpdateBuild: (update: (build: BuildPlan) => BuildPlan) => void;
  /** Takes a skill that a planned ascendancy node grants to the Macro Board. */
  readonly onAdoptSkill: (skill: SkillDefinition) => void;
  readonly onGoToProfile: () => void;
  readonly onGoToMacroBoard: () => void;
  /** Starts at the ascendancies, after a link from another tab. */
  readonly startAtAscendancy?: boolean;
  readonly onStarted?: () => void;
  /** Replaces the lazy tree chunk, e.g. in tests. Must be a stable reference. */
  readonly loadTree?: () => Promise<PassiveTreeIndex>;
  readonly onReload?: () => void;
}

/**
 * Browsers cache a failed dynamic import, and after a deployment the old chunk is gone. Only a
 * page load recovers from both. Build and tab survive it (storage and URL hash).
 */
const reloadPage = () => window.location.reload();

/** Passive tree workspace. Loads the full tree only when it is first opened. */
export function PassivePlanner({
  loadTree,
  onReload = reloadPage,
  ...props
}: PassivePlannerProps) {
  const state = usePassiveTree(loadTree);
  const copy = getPassivePlannerCopy(props.locale);

  if (state.status === "ready") {
    return (
      <GermanStatTextsContext.Provider value={state.tree.dataset.germanStatTexts}>
        <PassiveDiscoveryPanel {...props} tree={state.tree} />
      </GermanStatTextsContext.Provider>
    );
  }
  return (
    <SectionPanel title={copy.title}>
      {state.status === "loading" ? (
        <p role="status" className="py-8 text-center text-sm text-ink-secondary">
          {copy.loading}
        </p>
      ) : (
        <Callout tone="crimson" role="alert" title={copy.errorTitle}>
          <p>{copy.errorText}</p>
          <Button size="sm" className="mt-2" onClick={onReload}>
            {copy.reload}
          </Button>
        </Callout>
      )}
    </SectionPanel>
  );
}

const NO_MARKS: readonly PassiveMark[] = [];
const ALL_SKILLS = "all";
const SURVIVAL_GENERAL_GROUP = "survival-general";
const getGoalGroupKey = (goal: string) => `survival-${goal}`;
const WOULD_FIT_GROUP = "wouldFit";
const SEARCH_GROUP = "search";
const NO_HITS: readonly number[] = [];

function getGroupKey(group: PassiveGroup): string {
  if (group.kind === "combo") return `combo-${group.mechanic}`;
  return group.kind === "skill" ? `skill-${group.slotId}` : group.kind;
}

function describeGroup(
  group: PassiveGroup,
  skillNameBySlotId: ReadonlyMap<string, string>,
  locale: SupportedLocale,
  copy: PassivePlannerCopy,
): { readonly title: string; readonly subtitle?: string } {
  if (group.kind === "multiSkill") {
    return { title: copy.multiSkillTitle, subtitle: copy.multiSkillSubtitle };
  }
  if (group.kind === "skill") {
    return { title: copy.skillTitle(skillNameBySlotId.get(group.slotId) ?? "") };
  }
  const mechanic = getMechanicLabel(group.mechanic, locale);
  const toNames = (slotIds: readonly string[]) => [
    ...new Set(slotIds.flatMap((id) => skillNameBySlotId.get(id) ?? [])),
  ];
  return {
    title: copy.comboTitle(mechanic),
    subtitle: `${copy.comboPrepares(toNames(group.producerSlotIds), mechanic)} ${copy.comboProfits(toNames(group.consumerSlotIds))}`,
  };
}

function PassiveDiscoveryPanel({
  build,
  skills,
  supports,
  passives,
  locale,
  onMark,
  onPointLimit,
  onUpdateBuild,
  onAdoptSkill,
  onGoToProfile,
  onGoToMacroBoard,
  startAtAscendancy,
  onStarted,
  tree,
}: Omit<PassivePlannerProps, "loadTree" | "onReload"> & { readonly tree: PassiveTreeIndex }) {
  const copy = getPassivePlannerCopy(locale);
  const { skillSlots, focusTags, profilePriorities, meta } = build;

  const chargePlan = getChargePlan(build, passives);
  // Marks, the point limit, and the build name do not influence the rating.
  const discovery = useMemo(
    () => discoverPassives(tree, build, { skills, supports, passives }),
    [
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

  const skillNameBySlotId = useMemo(() => {
    const skillsById = new Map(skills.map((skill) => [skill.id, skill]));
    return new Map(
      skillSlots.flatMap((slot) => {
        const skill = slot.skillId ? skillsById.get(slot.skillId) : undefined;
        return skill ? [[slot.id, getDisplayName(skill, locale)] as const] : [];
      }),
    );
  }, [skills, skillSlots, locale]);

  const [filter, setFilter] = useState(ALL_SKILLS);
  const filteredSlotId = skillNameBySlotId.has(filter) ? filter : null;
  const view = useMemo(
    () => filterDiscoveryBySlot(discovery, filteredSlotId),
    [discovery, filteredSlotId],
  );

  const [shownByGroup, setShownByGroup] = useState<
    Readonly<Record<string, number>>
  >({});
  const [wouldFitOpen, setWouldFitOpen] = useState(false);
  const goals = useMemo(() => getSelectedDefenseGoals(focusTags), [focusTags]);
  const survivalGroups = useMemo(
    () => groupSurvivalByGoal(discovery, goals),
    [discovery, goals],
  );
  const [generalToggled, setGeneralToggled] = useState<boolean>();
  // Starts collapsed next to goal groups, so that the damage section stays close.
  const generalOpen = generalToggled ?? goals.length === 0;
  /** Groups that do not start with `INITIAL_CARD_COUNT` cards. */
  const initialCounts: Readonly<Record<string, number>> = Object.fromEntries(
    goals.map((goal) => [getGoalGroupKey(goal), INITIAL_GOAL_CARD_COUNT]),
  );
  const takeVisible = (groupKey: string, nodeIds: readonly number[]) =>
    nodeIds.slice(
      0,
      shownByGroup[groupKey] ?? initialCounts[groupKey] ?? INITIAL_CARD_COUNT,
    );

  const [query, setQuery] = useState("");
  // Typing stays smooth, the cards follow as soon as there is time.
  const deferredQuery = useDeferredValue(query);
  const isSearching = normalizePassiveQuery(deferredQuery) !== "";
  const searchInputRef = useRef<HTMLInputElement>(null);
  const changeQuery = (next: string) => {
    setQuery(next);
    setShownByGroup(({ [SEARCH_GROUP]: _previous, ...others }) => others);
  };
  // `discovery` changes with everything in `build` that the verdicts depend on.
  const getVerdict = useMemo(
    () =>
      createPassiveVerdicts({
        tree,
        buildPlan: build,
        catalog: { skills, supports, passives },
        fits: discovery.fits,
        survival: discovery.survival,
      }),
    [discovery],
  );
  const hits = useMemo(
    () =>
      isSearching
        ? searchPassivesByName(tree, meta.className, deferredQuery, getVerdict)
        : NO_HITS,
    [isSearching, tree, meta.className, deferredQuery, getVerdict],
  );

  const marks = build.passivePlan?.marks ?? NO_MARKS;
  const coverage = useMemo(
    () =>
      evaluateSurvivalCoverage(
        marks.map((mark) => mark.nodeId),
        discovery.survival,
        focusTags,
        discovery.fits,
        meta.importedNodeIds,
      ),
    [marks, discovery, focusTags, meta.importedNodeIds],
  );
  const gap = useMemo(
    () =>
      marks.length > 0
        ? findSurvivalGap(coverage, discovery, tree, [
            ...marks.map((mark) => mark.nodeId),
            ...meta.importedNodeIds,
          ])
        : undefined,
    [marks, coverage, discovery, tree, meta.importedNodeIds],
  );

  const cardsRef = useRef<HTMLDivElement>(null);
  const findOnScreen = useCallback((nodeIds: readonly number[]) => {
    const wanted = new Set(nodeIds);
    const cards = cardsRef.current?.querySelectorAll<HTMLElement>("[data-node-id]");
    for (const card of cards ?? []) {
      const nodeId = Number(card.dataset.nodeId);
      if (!wanted.has(nodeId)) continue;
      const { top, bottom } = card.getBoundingClientRect();
      if (bottom > 0 && top < window.innerHeight) return nodeId;
    }
    return undefined;
  }, []);

  /** "Show more" may vanish with its click, so the focus moves on to the first new card. */
  const focusNodeIdRef = useRef<number>(undefined);
  useEffect(() => {
    const nodeId = focusNodeIdRef.current;
    if (nodeId === undefined) return;
    focusNodeIdRef.current = undefined;
    cardsRef.current
      ?.querySelector<HTMLElement>(`[data-node-id="${nodeId}"]`)
      ?.focus({ preventScroll: true });
  }, [shownByGroup]);

  const suggestedNodeIds = () => [
    ...survivalGroups.goals.flatMap(({ goal, nodeIds }) =>
      takeVisible(getGoalGroupKey(goal), nodeIds),
    ),
    ...(generalOpen
      ? takeVisible(SURVIVAL_GENERAL_GROUP, survivalGroups.generalNodeIds)
      : []),
    ...view.groups.flatMap((group) =>
      takeVisible(getGroupKey(group), group.nodeIds),
    ),
    ...(wouldFitOpen ? takeVisible(WOULD_FIT_GROUP, view.wouldFitNodeIds) : []),
  ];
  const visibleHits = takeVisible(SEARCH_GROUP, hits);
  const alternativeCandidates = usePassiveAlternativeCandidates(
    tree,
    build,
    discovery,
    getVerdict,
    visibleHits,
  );
  const visibleNodeIds = [
    // First among the cards off screen, because the suggestion waits for them.
    ...(gap?.candidateNodeIds ?? []),
    ...(isSearching ? visibleHits : suggestedNodeIds()),
    ...[...alternativeCandidates.values()].flat().map(({ nodeId }) => nodeId),
  ];
  const routeView = usePassiveRoute(
    tree,
    build,
    discovery,
    coverage,
    visibleNodeIds,
    findOnScreen,
  );

  const alternatives = usePassiveAlternatives(
    alternativeCandidates,
    discovery,
    routeView,
  );

  // Keeps memoized cards from re-rendering when only the callback changes.
  const onMarkRef = useRef(onMark);
  onMarkRef.current = onMark;
  const handleMark = useCallback(
    (nodeId: number, priority: PassiveMarkPriority | null) =>
      onMarkRef.current(nodeId, priority),
    [],
  );

  const { getExtraPoints, isMeasured, route } = routeView;
  // `discovery` changes with everything in `build` that matters besides the route.
  const damageGains = useMemo(
    (): PassiveDamageGainSource | undefined =>
      route && {
        getGains: createPassiveDamageGains({
          tree,
          buildPlan: build,
          catalog: { skills, supports, passives },
          route,
        }),
        takenNodeIds: new Set([...route.nodeIds, ...meta.importedNodeIds]),
      },
    [route, discovery],
  );
  const priorityById = new Map(
    marks.map((mark) => [mark.nodeId, mark.priority]),
  );
  const ownedNodeIds = new Set(meta.importedNodeIds);

  const renderCards = (
    groupKey: string,
    nodeIds: readonly number[],
    section: PassiveCardSection,
  ) => {
    const visible = takeVisible(groupKey, nodeIds);
    const remaining = nodeIds.length - visible.length;
    return (
      <>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((nodeId) => (
            <li
              key={nodeId}
              data-node-id={nodeId}
              tabIndex={section === "search" ? -1 : undefined}
              className="min-w-0"
            >
              <PassiveDiscoveryCard
                nodeId={nodeId}
                section={section}
                verdict={section === "search" ? getVerdict(nodeId) : undefined}
                alternatives={
                  section === "search" ? alternatives.get(nodeId) : undefined
                }
                getVerdict={getVerdict}
                tree={tree}
                className={meta.className}
                discovery={discovery}
                skillNameBySlotId={skillNameBySlotId}
                locale={locale}
                damageGains={damageGains}
                priority={priorityById.get(nodeId) ?? null}
                extraPoints={getExtraPoints(nodeId)}
                isMeasured={isMeasured(nodeId)}
                isOwned={ownedNodeIds.has(nodeId)}
                onMark={handleMark}
              />
            </li>
          ))}
        </ul>
        {remaining > 0 && (
          <Button
            size="sm"
            data-testid={`passive-more-${groupKey}`}
            onClick={() => {
              if (section === "search") {
                focusNodeIdRef.current = nodeIds[visible.length];
              }
              setShownByGroup((current) => ({
                ...current,
                [groupKey]: visible.length + MORE_CARD_COUNT,
              }));
            }}
          >
            {copy.showMore(remaining)}
          </Button>
        )}
      </>
    );
  };

  const suggestions = () => (
    <>
      <SectionPanel
        title={copy.survivalTitle}
        data-testid="passive-group-survival"
        bodyClassName="space-y-7"
      >
        {goals.length === 0 && (
          <Callout tone="brass" dataTestId="passive-no-goals">
            <p>{copy.noGoalsHint}</p>
            <Button size="sm" className="mt-2" onClick={onGoToProfile}>
              {copy.noGoalsAction}
            </Button>
          </Callout>
        )}
        {survivalGroups.goals.map(({ goal, nodeIds }) => {
          const key = getGoalGroupKey(goal);
          const goalCoverage = coverage.goals.find((entry) => entry.goal === goal);
          return (
            <NotableGroup
              key={key}
              id={key}
              title={getFocusTagLabel(goal, locale)}
              subtitle={copy.goalSubtitle}
              status={
                goalCoverage && (
                  <SurvivalLevelLabel
                    coverage={goalCoverage}
                    hasImportedTree={meta.importedNodeIds.length > 0}
                    locale={locale}
                  />
                )
              }
            >
              {nodeIds.length > 0 ? (
                renderCards(key, nodeIds, "survival")
              ) : (
                <p className="text-sm text-ink-secondary">{copy.noGoalFitsHint}</p>
              )}
            </NotableGroup>
          );
        })}
        {survivalGroups.generalNodeIds.length > 0 && (
          <details
            data-testid="passive-group-survival-general"
            open={generalOpen}
            onToggle={(event) => {
              // Also fires on mount when open. Only a change is the user's choice.
              const { open } = event.currentTarget;
              if (open !== generalOpen) setGeneralToggled(open);
            }}
          >
            <summary className="cursor-pointer text-accent-brass-bright">
              <h3 className="font-display inline text-base font-semibold">
                {copy.generallyUsefulTitle(survivalGroups.generalNodeIds.length)}
              </h3>
            </summary>
            {generalOpen && (
              <div className="mt-3 space-y-3">
                {renderCards(
                  SURVIVAL_GENERAL_GROUP,
                  survivalGroups.generalNodeIds,
                  "survival",
                )}
              </div>
            )}
          </details>
        )}
      </SectionPanel>

      <SectionPanel
        title={copy.offenseTitle}
        data-testid="passive-offense"
        bodyClassName="space-y-7"
      >
        {skillNameBySlotId.size > 0 ? (
          <SegmentedControl
            ariaLabel={copy.filterLabel}
            dataTestId="passive-skill-filter"
            value={filteredSlotId ?? ALL_SKILLS}
            onChange={setFilter}
            options={[
              { value: ALL_SKILLS, label: copy.allSkills },
              ...[...skillNameBySlotId].map(([slotId, name]) => ({
                value: slotId,
                label: name,
              })),
            ]}
          />
        ) : (
          <Callout tone="brass" dataTestId="passive-no-skills">
            <p>{copy.noSkillsHint}</p>
            <Button size="sm" className="mt-2" onClick={onGoToMacroBoard}>
              {copy.noSkillsAction}
            </Button>
          </Callout>
        )}

        {view.groups.map((group) => {
          const key = getGroupKey(group);
          return (
            <NotableGroup
              key={key}
              id={key}
              {...describeGroup(group, skillNameBySlotId, locale, copy)}
            >
              {renderCards(key, group.nodeIds, "offense")}
            </NotableGroup>
          );
        })}
        {skillNameBySlotId.size > 0 && view.groups.length === 0 && (
          <p className="text-sm text-ink-secondary">{copy.noFitsHint}</p>
        )}
      </SectionPanel>

      {view.wouldFitNodeIds.length > 0 && (
        <SectionPanel padding="sm">
          <details
            data-testid="passive-would-fit"
            open={wouldFitOpen}
            onToggle={(event) => setWouldFitOpen(event.currentTarget.open)}
          >
            <summary className="font-display cursor-pointer text-sm font-semibold text-accent-brass-bright">
              {copy.wouldFitTitle(view.wouldFitNodeIds.length)}
            </summary>
            {wouldFitOpen && (
              <div className="mt-3 space-y-3">
                {renderCards(WOULD_FIT_GROUP, view.wouldFitNodeIds, "wouldFit")}
              </div>
            )}
          </details>
        </SectionPanel>
      )}
    </>
  );

  return (
    <div className="space-y-5">
      <AscendancyPanel
        build={build}
        tree={tree}
        skills={skills}
        supports={supports}
        passives={passives}
        skillNameBySlotId={skillNameBySlotId}
        locale={locale}
        onUpdateBuild={onUpdateBuild}
        onAdoptSkill={onAdoptSkill}
        onGoToMacroBoard={onGoToMacroBoard}
        isJumpTarget={startAtAscendancy}
        onJumped={onStarted}
      />
      <PassiveRoutePanel
        build={build}
        tree={tree}
        discovery={discovery}
        coverage={coverage}
        gap={gap}
        routeView={routeView}
        damageGains={damageGains}
        skillNameBySlotId={skillNameBySlotId}
        locale={locale}
        onMark={handleMark}
        onPointLimit={onPointLimit}
        onReset={() => onUpdateBuild(resetPassivePlan)}
        onGoToProfile={onGoToProfile}
      />
      <div role="search" className="space-y-1.5">
        <TextInput
          ref={searchInputRef}
          type="search"
          data-testid="passive-search"
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          placeholder={copy.searchPlaceholder}
          aria-label={copy.searchLabel}
          autoComplete="off"
          spellCheck={false}
          wrapperClassName="max-w-xl"
          leadingIcon={<SearchIcon />}
          trailingElement={
            query !== "" ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={copy.searchClear}
                title={copy.searchClear}
                className="!h-6 !px-1.5"
                onClick={() => {
                  changeQuery("");
                  searchInputRef.current?.focus();
                }}
              >
                <span aria-hidden="true">✕</span>
              </Button>
            ) : undefined
          }
        />
        {/* Always mounted, so that screen readers announce every change. */}
        <p
          role="status"
          data-testid="passive-search-count"
          className="min-h-4 text-xs text-ink-secondary"
        >
          {isSearching ? copy.searchCount(hits.length) : ""}
        </p>
      </div>
      {/* The minimum height keeps the page from jumping when few hits replace many cards. */}
      <div
        ref={cardsRef}
        className={`space-y-5 ${isSearching ? "min-h-screen" : ""}`}
      >
        {isSearching ? (
          <SectionPanel
            title={copy.searchTitle}
            data-testid="passive-search-results"
            bodyClassName="space-y-3"
          >
            {skillNameBySlotId.size === 0 && (
              <Callout tone="brass" dataTestId="passive-search-no-skills">
                <p>{copy.searchNoSkills}</p>
                <Button size="sm" className="mt-2" onClick={onGoToMacroBoard}>
                  {copy.noSkillsAction}
                </Button>
              </Callout>
            )}
            {hits.length > 0 ? (
              renderCards(SEARCH_GROUP, hits, "search")
            ) : (
              <p className="text-sm text-ink-secondary">
                {copy.searchEmpty(deferredQuery.trim())}
              </p>
            )}
          </SectionPanel>
        ) : (
          suggestions()
        )}
      </div>
    </div>
  );
}

function NotableGroup({
  id,
  title,
  subtitle,
  status,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly status?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`passive-group-${id}`}
      data-testid={`passive-group-${id}`}
      className="space-y-3"
    >
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h3
            id={`passive-group-${id}`}
            className="font-display text-base font-semibold text-accent-brass-bright"
          >
            {title}
          </h3>
          {status && <p className="text-xs">{status}</p>}
        </div>
        {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
