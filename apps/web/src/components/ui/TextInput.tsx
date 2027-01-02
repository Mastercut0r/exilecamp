import type { InputHTMLAttributes, ReactNode, Ref } from "react";

export type TextInputSize = "sm" | "md";

export interface TextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  readonly ref?: Ref<HTMLInputElement>;
  readonly size?: TextInputSize;
  readonly fullWidth?: boolean;
  readonly leadingIcon?: ReactNode;
  readonly trailingElement?: ReactNode;
  readonly wrapperClassName?: string;
}

const SIZE_CLASSES: Readonly<Record<TextInputSize, string>> = {
  sm: "h-7 text-xs",
  md: "h-[34px] text-sm",
};

/** The clear button next to the field is the only one, browsers add their own to `type="search"`. */
const HIDE_BROWSER_CLEAR = "[&::-webkit-search-cancel-button]:hidden";

/**
 * Class 2 Control — Recessed obsidian text input with 4px radius and brass focus rim.
 */
export function TextInput({
  size = "md",
  fullWidth = true,
  leadingIcon,
  trailingElement,
  className = "",
  wrapperClassName = "",
  type = "text",
  ...rest
}: TextInputProps) {
  const paddingLeft = leadingIcon ? "pl-8" : size === "sm" ? "pl-2.5" : "pl-3";
  const paddingRight = trailingElement
    ? "pr-8"
    : size === "sm"
      ? "pr-2.5"
      : "pr-3";

  if (!leadingIcon && !trailingElement) {
    return (
      <input
        type={type}
        data-ui="text-input"
        className={`ui-inset-field ${HIDE_BROWSER_CLEAR} ${SIZE_CLASSES[size]} ${paddingLeft} ${paddingRight} ${fullWidth ? "w-full" : ""} ${className}`.trim()}
        {...rest}
      />
    );
  }

  return (
    <div
      data-ui="text-input"
      className={`relative inline-flex items-center ${fullWidth ? "w-full" : ""} ${wrapperClassName}`.trim()}
    >
      {leadingIcon && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 flex items-center text-ink-muted"
        >
          {leadingIcon}
        </span>
      )}
      <input
        type={type}
        className={`ui-inset-field ${HIDE_BROWSER_CLEAR} ${SIZE_CLASSES[size]} ${paddingLeft} ${paddingRight} ${fullWidth ? "w-full" : ""} ${className}`.trim()}
        {...rest}
      />
      {trailingElement && (
        <span className="absolute right-1.5 flex items-center">
          {trailingElement}
        </span>
      )}
    </div>
  );
}
