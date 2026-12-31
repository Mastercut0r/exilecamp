import { buildPassiveTreeIndex, type PassiveTreeIndex } from "@poe2-planner/domain";
import { useEffect, useState } from "react";

export type PassiveTreeState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly tree: PassiveTreeIndex };

let loadedTree: PassiveTreeIndex | undefined;

/** Loads the full tree chunk on first use and keeps its index for the rest of the session. */
export async function loadPassiveTree(): Promise<PassiveTreeIndex> {
  if (!loadedTree) {
    const { POE2_TREE } = await import("virtual:poe2-tree");
    loadedTree ??= buildPassiveTreeIndex(POE2_TREE);
  }
  return loadedTree;
}

export function usePassiveTree(
  load: () => Promise<PassiveTreeIndex> = loadPassiveTree,
): PassiveTreeState {
  const [state, setState] = useState<PassiveTreeState>(() =>
    loadedTree ? { status: "ready", tree: loadedTree } : { status: "loading" },
  );

  useEffect(() => {
    let cancelled = false;
    load().then(
      (tree) => {
        if (cancelled) return;
        setState((current) =>
          current.status === "ready" && current.tree === tree
            ? current
            : { status: "ready", tree },
        );
      },
      () => {
        if (!cancelled) setState({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [load]);

  return state;
}
