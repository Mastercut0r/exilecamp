import {
  getDisplayName,
  getFocusTagLabel,
  type BuildPlan,
  type PassiveGroup,
  type PassiveMarkPriority,
  type PassiveTreeIndex,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import {
  useCallback,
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
import {
  INITIAL_CARD_COUNT,
  MORE_CARD_COUNT,
  discoverPassives,
  filterDiscoveryBySlot,
  getSelectedDefenseGoals,
} from "../state/passive-discovery";
import { usePassiveTree } from "../state/passive-tree-loader";
import { usePassiveRoute } from "../state/use-passive-route";
import {
  PassiveDiscoveryCard,
  type PassiveCardSection,
} from "./PassiveDiscoveryCard";
import {
  Button,
  Callout,
  SectionPanel,
  SegmentedControl,
  StatusBadge,
} from "./ui";

export interface PassivePlannerProps {
  readonly build: BuildPlan;
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  readonly locale: SupportedLocale;
  readonly onMark: (
    nodeId: number,
    priority: PassiveMarkPriority | null,
  ) => void;
  readonly onGoToProfile: () => void;
  readonly onGoToMacroBoard: () => void;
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
    return <PassiveDiscoveryPanel {...props} tree={state.tree} />;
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

const ALL_SKILLS = "all";
const SURVIVAL_GROUP = "survival";
const WOULD_FIT_GROUP = "wouldFit";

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
  locale,
  onMark,
  onGoToProfile,
  onGoToMacroBoard,
  tree,
}: Omit<PassivePlannerProps, "loadTree" | "onReload"> & { readonly tree: PassiveTreeIndex }) {
  const copy = getPassivePlannerCopy(locale);
  const { skillSlots, focusTags, profilePriorities, meta } = build;

  // Marks, the point limit, and the build name do not influence the rating.
  const discovery = useMemo(
    () => discoverPassives(tree, build, { skills, supports }),
    [
      tree,
      skills,
      supports,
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
  const takeVisible = (groupKey: string, nodeIds: readonly number[]) =>
    nodeIds.slice(0, shownByGroup[groupKey] ?? INITIAL_CARD_COUNT);

  const visibleNodeIds = [
    ...view.groups.flatMap((group) =>
      takeVisible(getGroupKey(group), group.nodeIds),
    ),
    ...takeVisible(SURVIVAL_GROUP, view.survivalNodeIds),
    ...(wouldFitOpen ? takeVisible(WOULD_FIT_GROUP, view.wouldFitNodeIds) : []),
  ];
  const { route, getExtraPoints } = usePassiveRoute(
    tree,
    build,
    discovery,
    visibleNodeIds,
  );

  // Keeps memoized cards from re-rendering when only the callback changes.
  const onMarkRef = useRef(onMark);
  onMarkRef.current = onMark;
  const handleMark = useCallback(
    (nodeId: number, priority: PassiveMarkPriority | null) =>
      onMarkRef.current(nodeId, priority),
    [],
  );

  const marks = build.passivePlan?.marks ?? [];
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
            <li key={nodeId} className="min-w-0">
              <PassiveDiscoveryCard
                nodeId={nodeId}
                section={section}
                tree={tree}
                className={meta.className}
                discovery={discovery}
                skillNameBySlotId={skillNameBySlotId}
                locale={locale}
                priority={priorityById.get(nodeId) ?? null}
                extraPoints={getExtraPoints(nodeId)}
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
            onClick={() =>
              setShownByGroup((current) => ({
                ...current,
                [groupKey]: visible.length + MORE_CARD_COUNT,
              }))
            }
          >
            {copy.showMore(remaining)}
          </Button>
        )}
      </>
    );
  };

  const goals = getSelectedDefenseGoals(focusTags);

  return (
    <SectionPanel
      title={copy.title}
      headerMeta={
        <span role="status">
          <StatusBadge
            variant="meta"
            dataTestId="passive-summary"
            items={[
              copy.summaryMarked(marks.length),
              route && copy.summaryPoints(route.totalPoints, route.exact),
              route &&
                route.unreachable.length > 0 &&
                copy.summaryUnreachable(route.unreachable.length),
            ]}
          />
        </span>
      }
    >
      <div className="space-y-7">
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

        <NotableGroup
          id={SURVIVAL_GROUP}
          title={copy.survivalTitle}
          subtitle={
            goals.length > 0
              ? copy.survivalForGoals(
                  goals.map((goal) => getFocusTagLabel(goal, locale)),
                )
              : copy.survivalGeneral
          }
        >
          {goals.length === 0 && (
            <Callout tone="brass" dataTestId="passive-no-goals">
              <p>{copy.noGoalsHint}</p>
              <Button size="sm" className="mt-2" onClick={onGoToProfile}>
                {copy.noGoalsAction}
              </Button>
            </Callout>
          )}
          {renderCards(SURVIVAL_GROUP, view.survivalNodeIds, "survival")}
        </NotableGroup>

        {view.wouldFitNodeIds.length > 0 && (
          <details
            data-testid="passive-would-fit"
            open={wouldFitOpen}
            onToggle={(event) => setWouldFitOpen(event.currentTarget.open)}
            className="border-t border-border-hairline pt-4"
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
        )}
      </div>
    </SectionPanel>
  );
}

function NotableGroup({
  id,
  title,
  subtitle,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`passive-group-${id}`}
      data-testid={`passive-group-${id}`}
      className="space-y-3"
    >
      <div>
        <h3
          id={`passive-group-${id}`}
          className="font-display text-base font-semibold text-accent-brass-bright"
        >
          {title}
        </h3>
        {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
