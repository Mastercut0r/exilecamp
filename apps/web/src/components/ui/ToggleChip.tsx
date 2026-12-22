import type { ReactNode } from "react";

export type ToggleChipSize = "sm" | "md";

export interface ToggleChipProps {
  readonly selected: boolean;
  readonly onToggle: () => void;
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly size?: ToggleChipSize;
  readonly count?: number;
  readonly ariaLabel?: string;
  readonly title?: string;
  readonly className?: string;
  readonly dataTestId?: string;
}

const SIZE_CLASSES: Readonly<Record<ToggleChipSize, string>> = {
  sm: "min-h-7 px-2 py-1 text-xs",
  md: "min-h-8 px-2.5 py-1 text-xs",
};

/**
 * Class 2 Control — Multi-Select Toggle Chip with 12x12px checkbox affordance.
 * Replaces mixed pill/box filter and focus-tag toggles.
 */
export function ToggleChip({
  selected,
  onToggle,
  children,
  disabled = false,
  size = "md",
  count,
  ariaLabel,
  title,
  className = "",
  dataTestId,
}: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      data-ui="toggle-chip"
      data-selected={selected ? "true" : "false"}
      data-testid={dataTestId}
      onClick={() => {
        if (!disabled) {
          onToggle();
        }
      }}
      className={`ui-toggle-chip inline-flex items-center gap-2 font-medium whitespace-nowrap select-none ${SIZE_CLASSES[size]} ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-[2px] border transition-colors ${
          selected
            ? "border-accent-brass-bright bg-accent-brass text-[#120e08]"
            : "border-border-brass-dim bg-surface-inset text-transparent"
        }`}
      >
        {selected && (
          <svg
            viewBox="0 0 10 10"
            className="h-2.5 w-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="square"
            strokeLinejoin="miter"
          >
            <path d="M1.8 5.2L4.1 7.5L8.4 2.6" />
          </svg>
        )}
      </span>
      <span>{children}</span>
      {count !== undefined && (
        <span
          className={`font-mono text-[11px] ${
            selected ? "text-accent-brass-bright/85" : "text-ink-muted"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}
