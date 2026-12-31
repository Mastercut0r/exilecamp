import { useCallback, useEffect, useState } from "react";
import {
  discardUnreadableBuilds,
  getUnreadableBuilds,
  savePersistedBuilds,
  type PersistedBuildsState,
  type UnreadableBuilds,
} from "../storage/build-storage";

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

/** Saves the builds on every change and reports data that could not be read. */
export function useBuildPersistence(store: PersistedBuildsState) {
  const [saveFailed, setSaveFailed] = useState(false);
  const [unreadable, setUnreadable] = useState<UnreadableBuilds | null>(null);
  const [dismissed, setDismissed] = useState<UnreadableBuilds | null>(null);

  const save = useCallback(() => {
    setSaveFailed(!savePersistedBuilds(store));
    const next = getUnreadableBuilds();
    // Keeping the same object keeps a closed notice closed.
    setUnreadable((prev) => (isSameData(prev, next) ? prev : next));
  }, [store]);

  useEffect(save, [save]);

  const unreadableBuilds = unreadable === dismissed ? null : unreadable;

  return {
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
