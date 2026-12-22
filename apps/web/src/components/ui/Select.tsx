import type { SelectHTMLAttributes } from "react";

export type SelectSize = "sm" | "md";

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  readonly size?: SelectSize;
  readonly fullWidth?: boolean;
  readonly wrapperClassName?: string;
}

const SIZE_CLASSES: Readonly<Record<SelectSize, string>> = {
  sm: "h-7 pl-2.5 pr-7 text-xs",
  md: "h-[34px] pl-3 pr-8 text-sm",
};

/**
 * Class 2 Control — Recessed obsidian `<select>` with 4px radius and brass focus rim.
 */
export function Select({
  size = "md",
  fullWidth = false,
  className = "",
  wrapperClassName = "",
  disabled,
  children,
  ...rest
}: SelectProps) {
  return (
    <div
      data-ui="select"
      className={`relative inline-flex items-center ${fullWidth ? "w-full" : ""} ${wrapperClassName}`.trim()}
    >
      <select
        disabled={disabled}
        className={`ui-inset-field appearance-none font-medium ${SIZE_CLASSES[size]} ${fullWidth ? "w-full" : ""} ${className}`.trim()}
        {...rest}
      >
        {children}
      </select>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-2.5 flex items-center ${
          disabled ? "text-ink-muted/45" : "text-accent-brass"
        }`}
      >
        <svg
          viewBox="0 0 12 12"
          className="h-3 w-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="square"
        >
          <path d="M2.5 4.25L6 7.75L9.5 4.25" />
        </svg>
      </span>
    </div>
  );
}
