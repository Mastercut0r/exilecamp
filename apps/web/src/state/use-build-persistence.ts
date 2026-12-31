import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  BUILDS_STORAGE_KEY,
  discardUnreadableBuilds,
  getUnreadableBuilds,
  isStored,
  markAsStored,
  readBuildsFromOtherTab,
  savePersistedBuilds,
  type PersistedBuildsState,
  type UnreadableBuilds,
} from "../storage/build-storage";
import { mergeStoredBuilds, reuseBuilds } from "../storage/merge-builds";

function isSameData(
  a: UnreadableBuilds | null,
  b: UnreadableBuilds | null,
): boolean {
  return (
    a?.secured === b?.secured &&
    a?.rawTexts.length === b?.rawTexts.length &&
    (a?.rawTexts.every((text, index) => text === b?.rawTexts[index]) ?? true)
  );
}

/**
 * Saves the builds on every change, takes over changes from other tabs and
 * reports data that could not be read. A state from another tab is only
 * written again if it had to be merged with unsaved changes of this tab.
 */
export function useBuildPersistence(
  store: PersistedBuildsState,
  setStore: Dispatch<SetStateAction<PersistedBuildsState>>,
) {
  const [saveFailed, setSaveFailed] = useState(false);
  /** Can be false without a failed save, if the stored builds are gone. */
  const [isSaved, setIsSaved] = useState(() => isStored(store));
  const [unreadable, setUnreadable] = useState<UnreadableBuilds | null>(null);
  const [dismissed, setDismissed] = useState<UnreadableBuilds | null>(null);
  /** The builds this tab last had in common with the storage. */
  const baseRef = useRef(store.builds);

  const report = useCallback((failed: boolean) => {
    setSaveFailed(failed);
    setIsSaved(!failed);
    const next = getUnreadableBuilds();
    // Keeping the same object keeps a closed notice closed.
    setUnreadable((prev) => (isSameData(prev, next) ? prev : next));
  }, []);

  /** Returns false if there is nothing to take over. */
  const takeOver = useCallback((): boolean => {
    const found = readBuildsFromOtherTab();
    if (found === null) return false;
    if (found === "removed" || found === "unreadable") {
      // The planner never removes builds this way, so this tab keeps its own
      // and saves them with the next change.
      if (found === "removed") baseRef.current = [];
      setIsSaved(false);
      return false;
    }
    const base = baseRef.current;
    const stored = reuseBuilds(base, found);
    baseRef.current = stored;
    setStore((own) => {
      const next = mergeStoredBuilds(base, own, stored);
      if (next.builds === stored) markAsStored(next);
      return next;
    });
    report(false);
    return true;
  }, [report, setStore]);

  const save = useCallback(() => {
    // The event of another tab may still be on its way.
    if (takeOver()) return;
    const saved = savePersistedBuilds(store);
    if (saved) baseRef.current = store.builds;
    report(!saved);
  }, [report, store, takeOver]);

  useEffect(() => {
    if (isStored(store)) report(false);
    else save();
  }, [report, save, store]);

  useEffect(() => {
    const handleStorage = ({ key }: StorageEvent) => {
      // The key is null if the whole storage was cleared.
      if (key === BUILDS_STORAGE_KEY || key === null) takeOver();
    };
    // Changes made before this point or while the page was in the
    // back/forward cache send no event.
    takeOver();
    window.addEventListener("storage", handleStorage);
    window.addEventListener("pageshow", takeOver);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("pageshow", takeOver);
    };
  }, [takeOver]);

  const unreadableBuilds = unreadable === dismissed ? null : unreadable;

  return {
    /** Whether the storage holds the current builds, whatever notice is open. */
    isSaved,
    /** The notice about missing backups already says that saving is paused. */
    saveFailed: saveFailed && unreadableBuilds?.secured !== false,
    unreadableBuilds,
    dismissUnreadable: () => setDismissed(unreadable),
    discardUnreadable: () => {
      const discarded =
        unreadable !== null && discardUnreadableBuilds(unreadable);
      save();
      return discarded;
    },
  };
}
