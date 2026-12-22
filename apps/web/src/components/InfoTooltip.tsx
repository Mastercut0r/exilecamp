import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export type TooltipPlacement = "top" | "bottom";

export interface TooltipTriggerRect {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly width: number;
  readonly height: number;
}

export interface TooltipSize {
  readonly width: number;
  readonly height: number;
}

export interface TooltipViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface ComputedTooltipPosition {
  readonly top: number;
  readonly left: number;
  readonly placement: TooltipPlacement;
}

export const TOOLTIP_VIEWPORT_MARGIN = 12;
export const TOOLTIP_OFFSET_PX = 8;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Pure viewport-clamping placement calculation for fixed-position tooltips.
 * Flips between `top` and `bottom` when space is tight and clamps both axes
 * inside `[margin, viewport - size - margin]` so tooltips never clip off-screen.
 */
export function computeTooltipViewportPosition(
  trigger: TooltipTriggerRect,
  tooltip: TooltipSize,
  viewport: TooltipViewportSize,
  preferredPlacement: TooltipPlacement = "top",
  margin = TOOLTIP_VIEWPORT_MARGIN,
  offset = TOOLTIP_OFFSET_PX,
): ComputedTooltipPosition {
  const spaceAbove = trigger.top - margin;
  const spaceBelow = viewport.height - trigger.bottom - margin;

  let placement: TooltipPlacement = preferredPlacement;
  if (
    preferredPlacement === "top" &&
    spaceAbove < tooltip.height + offset &&
    spaceBelow > spaceAbove
  ) {
    placement = "bottom";
  } else if (
    preferredPlacement === "bottom" &&
    spaceBelow < tooltip.height + offset &&
    spaceAbove > spaceBelow
  ) {
    placement = "top";
  }

  const rawTop =
    placement === "top"
      ? trigger.top - tooltip.height - offset
      : trigger.bottom + offset;

  const maxTop = Math.max(margin, viewport.height - tooltip.height - margin);
  const top = Math.min(Math.max(rawTop, margin), maxTop);

  const centeredLeft = trigger.left + trigger.width / 2 - tooltip.width / 2;
  const maxLeft = Math.max(margin, viewport.width - tooltip.width - margin);
  const left = Math.min(Math.max(centeredLeft, margin), maxLeft);

  return {
    top: Math.round(top),
    left: Math.round(left),
    placement,
  };
}

export interface InfoTooltipProps {
  /** Rich tooltip content (reusable for scaling glossary, socket summaries, and ingame keywords). */
  readonly content: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
  readonly tooltipClassName?: string;
  readonly preferredPlacement?: TooltipPlacement;
  readonly ariaLabel?: string;
  readonly dataTestId?: string;
  readonly tooltipTestId?: string;
  /**
   * Allows pointer interaction & focus inside the tooltip popover (e.g. for
   * lightweight click drill-down on cross-referenced ingame keywords).
   */
  readonly interactive?: boolean;
  /** Optional initial open state (primarily useful for deterministic SSR/test checks). */
  readonly defaultOpen?: boolean;
}

/**
 * Reusable, accessible tooltip primitive supporting:
 * - Mouse hover (`mouseenter` / `mouseleave`)
 * - Keyboard navigation (`focus` / `blur` + `Escape`)
 * - Touch / click toggle (with outside-click dismissal)
 * - Viewport-clamped portal positioning so tooltips are never clipped by container overflow.
 */
export function InfoTooltip({
  content,
  children,
  className = "",
  tooltipClassName = "",
  preferredPlacement = "top",
  ariaLabel,
  dataTestId,
  tooltipTestId,
  interactive = false,
  defaultOpen = false,
}: InfoTooltipProps) {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const [hovered, setHovered] = useState(defaultOpen);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [position, setPosition] = useState<ComputedTooltipPosition | null>(
    null,
  );

  const isOpen = hovered || focused || pinned;

  const clearHoverCloseTimer = useCallback(() => {
    if (hoverCloseTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  const openHover = useCallback(() => {
    clearHoverCloseTimer();
    setHovered(true);
  }, [clearHoverCloseTimer]);

  const scheduleCloseHover = useCallback(() => {
    clearHoverCloseTimer();
    if (!interactive || typeof window === "undefined") {
      setHovered(false);
      return;
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      hoverCloseTimerRef.current = null;
      setHovered(false);
    }, 120);
  }, [clearHoverCloseTimer, interactive]);

  const closeAll = useCallback(() => {
    clearHoverCloseTimer();
    setHovered(false);
    setFocused(false);
    setPinned(false);
  }, [clearHoverCloseTimer]);

  useEffect(() => clearHoverCloseTimer, [clearHoverCloseTimer]);

  const updatePosition = useCallback(() => {
    if (
      typeof window === "undefined" ||
      !triggerRef.current ||
      !tooltipRef.current
    ) {
      return;
    }

    const triggerRect = triggerRef.current.getBoundingClientRect();
    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    const next = computeTooltipViewportPosition(
      triggerRect,
      { width: tooltipRect.width, height: tooltipRect.height },
      { width: window.innerWidth, height: window.innerHeight },
      preferredPlacement,
    );
    setPosition(next);
  }, [preferredPlacement]);

  useIsomorphicLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }
    updatePosition();
  }, [isOpen, updatePosition, content]);

  useEffect(() => {
    if (!isOpen || !interactive || typeof ResizeObserver === "undefined" || !tooltipRef.current) {
      return;
    }
    const observer = new ResizeObserver(() => {
      updatePosition();
    });
    observer.observe(tooltipRef.current);
    return () => observer.disconnect();
  }, [isOpen, interactive, updatePosition]);

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAll();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (
        triggerRef.current?.contains(target) ||
        tooltipRef.current?.contains(target)
      ) {
        return;
      }
      closeAll();
    };

    const handleReposition = () => {
      updatePosition();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isOpen, closeAll, updatePosition]);

  const tooltipElement = isOpen ? (
    <div
      ref={tooltipRef}
      id={tooltipId}
      role="tooltip"
      data-testid={tooltipTestId ?? "info-tooltip-popover"}
      data-placement={position?.placement ?? preferredPlacement}
      onMouseEnter={interactive ? openHover : undefined}
      onMouseLeave={interactive ? scheduleCloseHover : undefined}
      onClick={
        interactive
          ? (event) => {
              event.stopPropagation();
            }
          : undefined
      }
      onBlur={
        interactive
          ? (event) => {
              const nextTarget = event.relatedTarget;
              if (
                nextTarget instanceof Node &&
                (tooltipRef.current?.contains(nextTarget) ||
                  triggerRef.current?.contains(nextTarget))
              ) {
                return;
              }
              setFocused(false);
            }
          : undefined
      }
      onKeyDown={
        interactive
          ? (event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                closeAll();
                triggerRef.current?.focus();
              }
            }
          : undefined
      }
      style={
        position
          ? {
              position: "fixed",
              top: `${position.top}px`,
              left: `${position.left}px`,
            }
          : {
              position: "fixed",
              top: "-9999px",
              left: "-9999px",
              visibility: "hidden",
            }
      }
      className={`${
        interactive ? "pointer-events-auto" : "pointer-events-none"
      } z-[60] w-72 max-w-[calc(100vw-24px)] rounded-xl border border-amber-400/40 bg-slate-950/95 p-3 text-left shadow-2xl shadow-black/85 backdrop-blur-sm ${tooltipClassName}`}
    >
      {content}
    </div>
  ) : null;

  const canPortal = typeof document !== "undefined" && Boolean(document.body);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={dataTestId}
        aria-label={ariaLabel}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-expanded={isOpen}
        onMouseEnter={openHover}
        onMouseLeave={scheduleCloseHover}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          const nextTarget = event.relatedTarget;
          if (
            interactive &&
            nextTarget instanceof Node &&
            tooltipRef.current?.contains(nextTarget)
          ) {
            return;
          }
          setFocused(false);
          if (!interactive) {
            setPinned(false);
          }
        }}
        onClick={(event) => {
          event.stopPropagation();
          setPinned((prev) => !prev);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            closeAll();
          }
        }}
        className={`cursor-help text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 ${className}`}
      >
        {children}
      </button>

      {tooltipElement &&
        (canPortal ? createPortal(tooltipElement, document.body) : tooltipElement)}
    </>
  );
}
