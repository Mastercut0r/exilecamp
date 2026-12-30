import type { ButtonHTMLAttributes, ReactNode } from "react";
import { InfoTooltip, type TooltipPlacement } from "../InfoTooltip";

export type InfoTriggerTone =
  | "neutral"
  | "jade"
  | "brass"
  | "crimson"
  | "frost";

export interface InfoTriggerProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  readonly tone?: InfoTriggerTone;
  /**
   * Renders as a seamless inline prose trigger (inherits font size/line-height
   * and wraps naturally across lines) instead of a standalone chip.
   */
  readonly inline?: boolean;
  readonly children: ReactNode;
  /** Decorative element (e.g. an icon) before the label, not underlined. */
  readonly leading?: ReactNode;
  /**
   * Optional popover content. When provided, `InfoTrigger` renders an accessible
   * `InfoTooltip` popover using the Wraeclast Brass elevated frame.
   */
  readonly tooltipContent?: ReactNode;
  readonly tooltipPlacement?: TooltipPlacement;
  readonly tooltipInteractive?: boolean;
  readonly tooltipClassName?: string;
  readonly tooltipTestId?: string;
  /** Runs on click in addition to toggling the popover. */
  readonly onTriggerClick?: () => void;
  readonly defaultOpen?: boolean;
  readonly dataTestId?: string;
}

const TONE_CLASSES: Readonly<Record<InfoTriggerTone, string>> = {
  neutral:
    "bg-[#ece4d4]/[0.06] text-ink-primary hover:bg-[#ece4d4]/[0.11] decoration-ink-secondary/60",
  jade: "bg-accent-jade/[0.11] text-[#8be0ac] hover:bg-accent-jade/[0.18] decoration-accent-jade/65",
  brass:
    "bg-accent-brass/[0.13] text-accent-brass-bright hover:bg-accent-brass/[0.21] decoration-accent-brass/70",
  crimson:
    "bg-accent-crimson/[0.13] text-[#f09b95] hover:bg-accent-crimson/[0.21] decoration-accent-crimson/65",
  frost:
    "bg-accent-frost/[0.13] text-[#9bd0f0] hover:bg-accent-frost/[0.21] decoration-accent-frost/65",
};

const INLINE_TONE_CLASSES: Readonly<Record<InfoTriggerTone, string>> = {
  neutral:
    "text-ink-primary hover:bg-[#ece4d4]/[0.09] hover:text-accent-brass-bright",
  jade: "text-[#8be0ac] hover:bg-accent-jade/[0.14]",
  brass:
    "text-ink-primary hover:bg-accent-brass/[0.14] hover:text-accent-brass-bright",
  crimson: "text-[#f09b95] hover:bg-accent-crimson/[0.14]",
  frost: "text-[#9bd0f0] hover:bg-accent-frost/[0.14]",
};

const UNDERLINE_TONE_CLASSES: Readonly<Record<InfoTriggerTone, string>> = {
  neutral: "border-ink-secondary/55",
  jade: "border-accent-jade/65",
  brass: "border-accent-brass/75",
  crimson: "border-accent-crimson/65",
  frost: "border-accent-frost/65",
};

const BASE_TRIGGER_CLASSES =
  "inline-flex cursor-help items-center rounded-[var(--radius-chip)] border-0 px-1.5 py-0.5 text-xs font-medium leading-tight transition-colors";

const INLINE_TRIGGER_CLASSES =
  "inline cursor-help rounded-[var(--radius-chip)] border-0 bg-transparent px-0.5 py-0 font-medium leading-inherit transition-colors";

const POPOVER_OVERRIDE_CLASSES =
  "!rounded-[var(--radius-card)] !border-[#7a643d] !bg-surface-elevated !shadow-[inset_0_0_0_1px_#0d0b08,0_12px_28px_rgba(0,0,0,0.72)] !backdrop-blur-none";

/**
 * Class 4 Hover / Focus / Tap Explanation Trigger.
 * Flat, borderless 3px chip with dotted bottom underline and `cursor-help`.
 * Never styled with a button border or haptic depth.
 */
export function InfoTrigger({
  tone = "neutral",
  inline = false,
  children,
  leading,
  tooltipContent,
  tooltipPlacement = "top",
  tooltipInteractive = false,
  tooltipClassName = "",
  tooltipTestId,
  onTriggerClick,
  defaultOpen = false,
  className = "",
  dataTestId,
  "aria-label": ariaLabel,
  type = "button",
  ...rest
}: InfoTriggerProps) {
  const triggerClassName = `${
    inline ? INLINE_TRIGGER_CLASSES : BASE_TRIGGER_CLASSES
  } ${inline ? INLINE_TONE_CLASSES[tone] : TONE_CLASSES[tone]} ${className}`.trim();

  const innerLabel = (
    <>
      {leading !== undefined && (
        <span
          className={
            inline ? "mr-1 inline-flex align-middle" : "mr-2 inline-flex shrink-0"
          }
        >
          {leading}
        </span>
      )}
      <span
        className={`border-b border-dotted ${inline ? "" : "pb-[1px]"} ${UNDERLINE_TONE_CLASSES[tone]}`.trim()}
      >
        {children}
      </span>
    </>
  );

  if (tooltipContent !== undefined) {
    return (
      <InfoTooltip
        content={tooltipContent}
        preferredPlacement={tooltipPlacement}
        interactive={tooltipInteractive}
        ariaLabel={ariaLabel}
        dataTestId={dataTestId}
        tooltipTestId={tooltipTestId}
        defaultOpen={defaultOpen}
        onTriggerClick={onTriggerClick}
        className={triggerClassName}
        tooltipClassName={`${POPOVER_OVERRIDE_CLASSES} ${tooltipClassName}`.trim()}
      >
        {innerLabel}
      </InfoTooltip>
    );
  }

  return (
    <button
      type={type}
      aria-label={ariaLabel}
      data-ui="info-trigger"
      data-tone={tone}
      data-testid={dataTestId}
      className={triggerClassName}
      {...rest}
    >
      {innerLabel}
    </button>
  );
}
