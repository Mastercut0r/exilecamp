import {
  collectGrantedSkillIds,
  type BuildPlan,
  type PassiveTreeIndex,
} from "@poe2-planner/domain";
import { useEffect, useMemo, useState } from "react";
import { loadPassiveTree } from "./passive-tree-loader";

const NONE: ReadonlySet<string> = new Set();

/**
 * Skills that the planned ascendancy nodes grant. Loads the tree only if there are such nodes.
 * `undefined` until then, and if the tree cannot be loaded.
 */
export function useGrantedSkills(
  build: BuildPlan | null,
  /** Whether a view that shows them is open. */
  isNeeded: boolean,
  loadTree: () => Promise<PassiveTreeIndex> = loadPassiveTree,
): ReadonlySet<string> | undefined {
  const [tree, setTree] = useState<PassiveTreeIndex>();
  const hasNodes =
    build?.meta.ascendancyName !== undefined && build.ascendancyPlan !== undefined;
  const isActive = isNeeded && hasNodes;

  useEffect(() => {
    if (!isActive) return;
    let isCancelled = false;
    loadTree().then(
      (loaded) => {
        if (!isCancelled) setTree(loaded);
      },
      (error: unknown) => console.error(error),
    );
    return () => {
      isCancelled = true;
    };
  }, [isActive, loadTree]);

  return useMemo(() => {
    if (!build || !hasNodes) return NONE;
    return tree && collectGrantedSkillIds(tree, build);
  }, [build, hasNodes, tree]);
}
