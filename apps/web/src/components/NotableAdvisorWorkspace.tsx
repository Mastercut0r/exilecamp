import {
  buildPassiveTreeIndex,
  type PassiveTreeIndex,
} from "@poe2-planner/domain";
import { POE2_TREE } from "virtual:poe2-tree";
import {
  NotableAdvisorPanel,
  type NotableAdvisorPanelProps,
} from "./NotableAdvisorPanel";

let cachedTreeIndex: PassiveTreeIndex | null = null;

function getSharedPassiveTreeIndex(): PassiveTreeIndex {
  if (!cachedTreeIndex) {
    cachedTreeIndex = buildPassiveTreeIndex(POE2_TREE);
  }
  return cachedTreeIndex;
}

export type NotableAdvisorWorkspaceProps = Omit<
  NotableAdvisorPanelProps,
  "treeIndex"
>;

/**
 * Lazy-loaded wrapper for the Passive Tree Notable-Advisor.
 * Keeps the ~1 MB `virtual:poe2-tree` dataset in a separate chunk until the user
 * opens the Passive Tree tab.
 */
export function NotableAdvisorWorkspace(props: NotableAdvisorWorkspaceProps) {
  const treeIndex = getSharedPassiveTreeIndex();
  return <NotableAdvisorPanel {...props} treeIndex={treeIndex} />;
}
