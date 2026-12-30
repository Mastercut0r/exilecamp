/**
 * Scrolls an element into view while accounting for the wrapping sticky workspace header.
 * When `onlyIfObscured` is true (e.g. on keyboard focus), scrolling is skipped if the
 * element already sits cleanly below the header.
 */
export function scrollElementIntoViewBelowHeader(
  element: HTMLElement,
  options: {
    readonly block: ScrollLogicalPosition;
    readonly onlyIfObscured?: boolean;
    readonly gapPx?: number;
    readonly behavior?: ScrollBehavior;
  },
): void {
  const header = document.querySelector("header.sticky");
  const gap = options.gapPx ?? 12;

  if (options.onlyIfObscured) {
    if (
      header &&
      element.getBoundingClientRect().top <
        header.getBoundingClientRect().bottom + gap
    ) {
      element.scrollIntoView({ block: options.block });
    }
    return;
  }

  const inset = header?.getBoundingClientRect().height ?? 0;
  element.style.scrollMarginTop = `${inset + gap}px`;
  element.scrollIntoView({
    block: options.block,
    ...(options.behavior && { behavior: options.behavior }),
  });
}
