import { buildPassiveTreeIndex, type PassiveTreeIndex } from "@poe2-planner/domain";
import { useCallback, useEffect, useState } from "react";

export type PassiveTreeState =
  | { readonly status: "loading" }
  | { readonly status: "error" }
  | { readonly status: "ready"; readonly tree: PassiveTreeIndex };

let loadedTree: PassiveTreeIndex | undefined;

/** Loads the full tree chunk on first use and keeps its index for the rest of the session. */
async function loadPassiveTree(): Promise<PassiveTreeIndex> {
  if (!loadedTree) {
    const { POE2_TREE } = await import("virtual:poe2-tree");
    loadedTree ??= buildPassiveTreeIndex(POE2_TREE);
  }
  return loadedTree;
}

export function usePassiveTree(
  load: () => Promise<PassiveTreeIndex> = loadPassiveTree,
): { readonly state: PassiveTreeState; readonly retry: () => void } {
  const [attempt, setAttempt] = useState(0);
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
  }, [attempt, load]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((current) => current + 1);
  }, []);
  return { state, retry };
}
