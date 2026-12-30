import {
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { scrollElementIntoViewBelowHeader } from "./scroll-below-header";

/** Marks the heading of the panel or of a `data-focus-region`. */
export const FOCUS_HEADING = { tabIndex: -1, "data-focus-heading": "" } as const;

/** Where the focus is, described so that it still helps after the element is gone. */
interface FocusPlace {
  readonly panel: HTMLElement;
  readonly element: HTMLElement;
  /** `data-focus-region` around the element and the ones before it, nearest first. */
  readonly regionKeys: readonly string[];
  /** Set inside a `data-focus-item`. */
  readonly item?: {
    readonly key: string;
    readonly index: number;
    /** Other items of the region: the following ones, then the previous ones, nearest first. */
    readonly otherKeys: readonly string[];
  };
}

const findAll = (parent: HTMLElement, selector: string) => [
  ...parent.querySelectorAll<HTMLElement>(selector),
];
const findItems = (parent: HTMLElement) => findAll(parent, "[data-focus-item]");
const getItemKey = (item: HTMLElement) => item.dataset.focusItem!;

function describePlace(panel: HTMLElement, element: HTMLElement): FocusPlace {
  const regionKeys = findAll(panel, "[data-focus-region]")
    .filter(
      (region) =>
        region.compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    )
    .map((region) => region.dataset.focusRegion!)
    .reverse();
  const item = element.closest<HTMLElement>("[data-focus-item]");
  const region = item?.closest<HTMLElement>("[data-focus-region]");
  if (!item || !region) return { panel, element, regionKeys };

  const keys = findItems(region).map(getItemKey);
  const key = getItemKey(item);
  const index = keys.indexOf(key);
  return {
    panel,
    element,
    regionKeys,
    item: {
      key,
      index,
      otherKeys: [...keys.slice(index + 1), ...keys.slice(0, index).reverse()],
    },
  };
}

/** The same item elsewhere, its nearest neighbour, or the nearest heading at or before it. */
function findFallback({
  panel,
  regionKeys,
  item,
}: FocusPlace): HTMLElement | undefined {
  const regions = regionKeys.flatMap((key) =>
    findAll(panel, `[data-focus-region="${key}"]`),
  );
  const candidates: (HTMLElement | null | undefined)[] = [];
  if (item) {
    const own = regions.find(
      (region) => region.dataset.focusRegion === regionKeys[0],
    );
    const items = own ? findItems(own) : [];
    const targets = [
      findItems(panel).find((entry) => getItemKey(entry) === item.key),
      ...item.otherKeys.map((key) =>
        items.find((entry) => getItemKey(entry) === key),
      ),
      items[Math.min(item.index, items.length - 1)],
    ];
    candidates.push(
      ...targets.map((entry) =>
        // Nothing inside a collapsed list can take the focus.
        entry?.closest("details:not([open])")
          ? undefined
          : entry?.querySelector<HTMLElement>('[data-ui="button"]'),
      ),
    );
  }
  candidates.push(
    ...[...regions, panel].map((region) =>
      region.querySelector<HTMLElement>("[data-focus-heading]"),
    ),
  );
  return candidates.find((candidate) => candidate != null) ?? undefined;
}

/**
 * Moves the focus on when the focused element disappears from a panel, at once or with a later
 * result. Otherwise the browser would drop it to the start of the page. Never takes the focus
 * from where the user has put it in the meantime, and only scrolls when a keyboard user could not
 * see it otherwise.
 *
 * Spread the result on the panel. Inside, `data-focus-region` marks areas, `data-focus-item`
 * their entries with one action button each, and `FOCUS_HEADING` the headings.
 */
export function useFocusFallback() {
  const placeRef = useRef<FocusPlace | null>(null);

  // After every render, because any of them can remove the element or its neighbours.
  useLayoutEffect(() => {
    const place = placeRef.current;
    if (!place) return;
    if (place.element.isConnected) {
      placeRef.current = describePlace(place.panel, place.element);
      return;
    }
    placeRef.current = null;
    if (document.activeElement === document.body) {
      const next = findFallback(place);
      next?.focus({ preventScroll: true });
      // With the keyboard, the focus must be in view. Does nothing when it already is.
      if (next?.matches(":focus-visible")) {
        scrollElementIntoViewBelowHeader(next, { block: "nearest" });
      }
    }
  });

  return {
    onFocus: ({ currentTarget, target }: FocusEvent<HTMLElement>) => {
      // Events of tooltips arrive here too, although they are elsewhere in the page.
      if (currentTarget.contains(target) && target instanceof HTMLElement) {
        placeRef.current = describePlace(currentTarget, target);
      }
    },
    // React sends no blur for an element it removes, so this is always the user's choice.
    onBlur: ({ target, relatedTarget }: FocusEvent<HTMLElement>) => {
      const isWindowBlur = document.activeElement === target;
      const isIntoTooltip =
        relatedTarget instanceof Element &&
        relatedTarget.closest('[role="tooltip"]') !== null;
      if (!isWindowBlur && !isIntoTooltip) placeRef.current = null;
    },
    // Holding Enter would run through the whole list, now that the focus moves on.
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.repeat && event.key === "Enter") event.preventDefault();
    },
  };
}
