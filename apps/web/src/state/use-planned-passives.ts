import {
  collectPlannedPassiveBonusesInSteps,
  type BuildPlan,
  type ComboCatalog,
  type PlannedPassiveBonuses,
  type PlannedRouteCache,
} from "@poe2-planner/domain";
import { useEffect, useRef, useState } from "react";
import { POE2_SUPPORT_NOTABLE_IDS } from "virtual:poe2-classes";
import { loadPassiveTree } from "./passive-tree-loader";
import { runSlice, scheduleTask } from "./schedule-task";

const SUPPORT_NOTABLE_IDS: ReadonlySet<number> = new Set(POE2_SUPPORT_NOTABLE_IDS);

/**
 * Whether the tree plan can change how supports are rated. Planned ascendancy nodes always can: the
 * way to them may bring small nodes that matter, and only the tree knows the way.
 */
export function hasPlannedSupportPassive(build: BuildPlan | null): boolean {
  if (!build) return false;
  const { passivePlan, ascendancyPlan, meta } = build;
  return (
    (meta.ascendancyName !== undefined && ascendancyPlan !== undefined) ||
    meta.importedNodeIds.some((nodeId) => SUPPORT_NOTABLE_IDS.has(nodeId)) ||
    (passivePlan?.marks.some(
      ({ nodeId, priority }) => priority === "must" && SUPPORT_NOTABLE_IDS.has(nodeId),
    ) ??
      false)
  );
}

/**
 * What the planned passives mean for supports. Loads the tree only if the plan has such passives, and
 * calculates after painting, in short tasks that keep the page responsive. `undefined` until then
 * and without such passives: supports are then rated without the tree. While the build changes, the
 * last result stays, so that the ranking does not jump back and forth.
 */
export function usePlannedPassives(
  build: BuildPlan | null,
  catalog: ComboCatalog,
  /** Whether a view that rates supports is open. */
  isNeeded: boolean,
  loadTree: typeof loadPassiveTree = loadPassiveTree,
): PlannedPassiveBonuses | undefined {
  const [result, setResult] = useState<{
    readonly buildId: string;
    readonly bonuses: PlannedPassiveBonuses;
  }>();
  const routeCache = useRef<PlannedRouteCache>({});
  const isRelevant = hasPlannedSupportPassive(build);
  const isActive = isNeeded && isRelevant;

  useEffect(() => {
    if (!isActive || !build) return;
    let isCancelled = false;
    let cancel = scheduleTask(async () => {
      try {
        const tree = await loadTree();
        if (isCancelled) return;
        const steps = collectPlannedPassiveBonusesInSteps(tree, build, catalog, routeCache.current);
        const runTask = () => {
          const slice = runSlice(steps);
          if (slice) finish(slice.value);
          else cancel = scheduleTask(runTask);
        };
        cancel = scheduleTask(runTask);
      } catch (error) {
        if (isCancelled) return;
        console.error(error);
        finish(undefined);
      }
    });
    return () => {
      isCancelled = true;
      cancel();
    };

    function finish(bonuses: PlannedPassiveBonuses | undefined) {
      setResult((last) => {
        // An outdated result would be wrong, so supports are rated without the tree.
        if (!build || !bonuses) return undefined;
        // An equal result keeps its identity, so nothing is rated again.
        return last?.buildId === build.id &&
          JSON.stringify(last.bonuses) === JSON.stringify(bonuses)
          ? last
          : { buildId: build.id, bonuses };
      });
    }
  }, [isActive, build, catalog, loadTree]);

  return isRelevant && result?.buildId === build?.id ? result?.bonuses : undefined;
}
