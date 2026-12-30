import type { ReactNode } from "react";

export type SegmentedControlSize = "sm" | "md";
export type SegmentedOptionIndicator = "jade" | "brass";

export interface SegmentedOption<T extends string = string> {
  readonly value: T;
  readonly label: ReactNode;
  readonly indicator?: SegmentedOptionIndicator;
  readonly disabled?: boolean;
  readonly ariaLabel?: string;
  readonly title?: string;
}

export interface SegmentedControlProps<T extends string = string> {
  readonly options: readonly SegmentedOption<T>[];
  /** `null` when nothing is selected (only useful together with `onClear`). */
  readonly value: T | null;
  readonly onChange: (value: T) => void;
  /** Makes the selection optional: pressing the active option again clears it. */
  readonly onClear?: () => void;
  readonly ariaLabel: string;
  readonly size?: SegmentedControlSize;
  /** Uses `--font-display` serif styling for Roman gem stages (`I / II / III`). */
  readonly roman?: boolean;
  readonly layout?: "inline" | "sectionGrid";
  readonly fullWidth?: boolean;
  readonly className?: string;
  readonly dataTestId?: string;
}

const THUMB_SIZE_CLASSES: Readonly<Record<SegmentedControlSize, string>> = {
  sm: "h-6 px-2 text-xs",
  md: "h-7 px-2.5 text-xs",
};

const INDICATOR_CLASSES: Readonly<Record<SegmentedOptionIndicator, string>> = {
  jade: "bg-accent-jade shadow-[0_0_6px_rgba(94,194,133,0.85)]",
  brass: "bg-accent-brass-bright shadow-[0_0_6px_rgba(227,200,136,0.7)]",
};

/**
 * Class 2 Control — Track & Thumb Segmented Switch.
 * Recessed obsidian track with an elevated brass-umber active thumb.
 */
export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  onClear,
  ariaLabel,
  size = "md",
  roman = false,
  layout = "inline",
  fullWidth = false,
  className = "",
  dataTestId,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-ui="segmented-control"
      data-testid={dataTestId}
      className={`ui-segmented-track ${layout === "sectionGrid" ? "grid grid-cols-2 md:grid-cols-4" : "inline-flex flex-wrap items-center"} max-w-full gap-0.5 p-0.5 ${fullWidth ? "w-full" : ""} ${className}`.trim()}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            aria-label={option.ariaLabel}
            title={option.title}
            disabled={option.disabled}
            data-option-value={option.value}
            onClick={() => {
              if (option.disabled) return;
              if (!isSelected) onChange(option.value);
              else onClear?.();
            }}
            className={`ui-segmented-thumb inline-flex items-center justify-center gap-1.5 font-semibold select-none disabled:cursor-not-allowed disabled:opacity-45 ${layout === "sectionGrid" ? "min-w-0 px-1 py-2.5 text-sm" : `whitespace-nowrap ${THUMB_SIZE_CLASSES[size]}`} ${roman ? "font-display min-w-[30px] tracking-[0.06em]" : ""} ${fullWidth ? "flex-1" : ""}`.trim()}
          >
            {option.indicator && (
              <span
                aria-hidden="true"
                data-indicator={option.indicator}
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${INDICATOR_CLASSES[option.indicator]}`}
              />
            )}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
