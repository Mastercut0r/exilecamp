import {
  collectGrantedSkillIds,
  findUngrantedSlots,
  updateBuildPlanMeta,
  type BuildPlan,
  type SkillDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useEffect, useRef } from "react";
import { getAscendancyCopy, listSlotSkillNames } from "../i18n/ascendancy";
import { resolveAscendancyNode } from "../state/ascendancy-view";
import type { PendingAscendancyChange } from "../state/use-ascendancy-change";
import { GrantedSkillsProvider } from "./GrantedSkill";
import { PassiveNotableBadge } from "./PassiveNotable";
import { Button, Callout } from "./ui";

interface AscendancyChangeNoticeProps {
  readonly build: BuildPlan;
  readonly pending: PendingAscendancyChange;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly locale: SupportedLocale;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** Names the planned nodes that a change of class or ascendancy affects, before it happens. */
export function AscendancyChangeNotice({
  build,
  pending: { change, impact, tree },
  skillsById,
  locale,
  onConfirm,
  onCancel,
}: AscendancyChangeNoticeProps) {
  const copy = getAscendancyCopy(locale);
  const picks = build.ascendancyPlan?.picks ?? [];
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => confirmRef.current?.focus(), [change]);

  const renderNodes = (nodeIds: readonly number[], ascendancyName: string) => (
    <ul className="mt-1 flex flex-wrap gap-1.5">
      {nodeIds.map((nodeId) => {
        const { choiceId } = picks.find((pick) => pick.nodeId === nodeId) ?? {};
        const node = tree && resolveAscendancyNode(tree, ascendancyName, nodeId, choiceId);
        return (
          node && (
            <li key={nodeId}>
              <PassiveNotableBadge info={{ node }} locale={locale} size="sm" />
            </li>
          )
        );
      })}
    </ul>
  );

  const findUngranted = (plan: BuildPlan) =>
    tree ? findUngrantedSlots(plan, collectGrantedSkillIds(tree, plan)) : [];
  const alreadyUngranted = findUngranted(build);
  const ungrantedNames = listSlotSkillNames(
    findUngranted(updateBuildPlanMeta(build, change)).filter(
      (slot) => !alreadyUngranted.includes(slot),
    ),
    skillsById,
    locale,
  );

  const changesClass =
    change.className !== undefined && change.className !== build.meta.className;
  return (
    <GrantedSkillsProvider tree={tree} skillsById={skillsById}>
      <Callout
        tone="crimson"
        role="alert"
        dataTestId="ascendancy-change-notice"
        title={
          changesClass
            ? copy.changeClassTitle(change.className)
            : change.ascendancyName === null
              ? copy.changeToNoneTitle
              : copy.changeTitle(change.ascendancyName)
        }
      >
        <div className="space-y-2.5">
          {!impact && <p>{copy.changeUnknown(picks.length)}</p>}
          {impact && impact.lostPickIds.length > 0 && (
            <div data-testid="ascendancy-lost-nodes">
              <p>{copy.lostNodes}</p>
              {renderNodes(impact.lostPickIds, build.meta.ascendancyName ?? "")}
              <p className="mt-1.5">{copy.lostNodesKept}</p>
            </div>
          )}
          {impact && impact.changedPickIds.length > 0 && (
            <div data-testid="ascendancy-changed-nodes">
              <p>{copy.changedNodes}</p>
              {/* With the effect that they will have. */}
              {renderNodes(impact.changedPickIds, change.ascendancyName ?? "")}
            </div>
          )}
          {ungrantedNames.length > 0 && (
            <p data-testid="ascendancy-ungranted-after">
              {copy.ungrantedAfterChange(ungrantedNames)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button ref={confirmRef} size="sm" onClick={onConfirm}>
              {copy.confirmChange}
            </Button>
            <Button size="sm" variant="ghost" onClick={onCancel}>
              {copy.keep}
            </Button>
          </div>
        </div>
      </Callout>
    </GrantedSkillsProvider>
  );
}
