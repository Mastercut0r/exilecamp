import { useState, useSyncExternalStore } from "react";

/** `side`: collapsed into a panel on the left. `top`: the horizontal bar. */
export type HeaderPlacement = "side" | "top";

const STORAGE_KEY = "poe2-planner:mobile-header:v1";
/** Phones, upright or sideways. Wider screens always show the bar. */
const COMPACT_QUERY =
  "(max-width: 767px), (max-width: 1023px) and (max-height: 480px)";

const getCompactQuery = () => window.matchMedia?.(COMPACT_QUERY);

function subscribe(onChange: () => void) {
  const query = getCompactQuery();
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

function readStoredPlacement(): HeaderPlacement {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "top" ? "top" : "side";
  } catch {
    // Without storage or a browser the default applies.
    return "side";
  }
}

export function useHeaderPlacement() {
  const isCompact = useSyncExternalStore(
    subscribe,
    () => getCompactQuery()?.matches ?? false,
    () => false,
  );
  const [stored, setStored] = useState(readStoredPlacement);

  function setPlacement(placement: HeaderPlacement) {
    setStored(placement);
    try {
      window.localStorage.setItem(STORAGE_KEY, placement);
    } catch {
      // The choice then only lasts until the page is reloaded.
    }
  }

  const placement: HeaderPlacement = isCompact ? stored : "top";
  return { isCompact, placement, setPlacement };
}
