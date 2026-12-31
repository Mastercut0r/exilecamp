import {
  previewAscendancyChange,
  type AscendancyChangeImpact,
  type BuildPlan,
  type PassiveTreeIndex,
} from "@poe2-planner/domain";
import { useRef, useState } from "react";
import { loadPassiveTree } from "./passive-tree-loader";

export interface AscendancyChange {
  readonly className?: string;
  /** `null`: decide later. */
  readonly ascendancyName: string | null;
}

export interface PendingAscendancyChange {
  readonly change: AscendancyChange;
  /** Missing if the tree could not be loaded. */
  readonly impact?: AscendancyChangeImpact;
  readonly tree?: PassiveTreeIndex;
}

const hasImpact = ({ lostPickIds, changedPickIds }: AscendancyChangeImpact) =>
  lostPickIds.length + changedPickIds.length > 0;

/**
 * Changes class or ascendancy. If that touches planned ascendancy nodes, the change waits in
 * `pending` until the player confirms it. Loads the tree only if there are such nodes.
 */
export function useAscendancyChange(
  build: BuildPlan,
  onApply: (change: AscendancyChange) => void,
  loadTree: () => Promise<PassiveTreeIndex> = loadPassiveTree,
) {
  const [asked, setAsked] = useState<{
    readonly buildId: string;
    readonly change: AscendancyChange;
    readonly tree?: PassiveTreeIndex;
  }>();
  const requestRef = useRef(0);
  const buildIdRef = useRef(build.id);
  buildIdRef.current = build.id;

  const request = async (change: AscendancyChange) => {
    requestRef.current += 1;
    const requestId = requestRef.current;
    setAsked(undefined);
    if (!build.ascendancyPlan) {
      onApply(change);
      return;
    }
    let tree: PassiveTreeIndex | undefined;
    try {
      tree = await loadTree();
    } catch (error) {
      console.error(error);
    }
    // A newer choice wins, and the change must not hit another build.
    if (requestRef.current !== requestId || buildIdRef.current !== build.id) return;
    if (tree && !hasImpact(previewAscendancyChange(tree, build, change))) onApply(change);
    else setAsked({ buildId: build.id, change, ...(tree ? { tree } : {}) });
  };

  // Always for the current plan, which may have changed since the question came up.
  const pending: PendingAscendancyChange | undefined =
    asked?.buildId === build.id
      ? {
          change: asked.change,
          ...(asked.tree
            ? {
                tree: asked.tree,
                impact: previewAscendancyChange(asked.tree, build, asked.change),
              }
            : {}),
        }
      : undefined;

  return {
    request,
    pending,
    confirm: () => {
      setAsked(undefined);
      if (pending) onApply(pending.change);
    },
    cancel: () => {
      requestRef.current += 1;
      setAsked(undefined);
    },
  };
}
