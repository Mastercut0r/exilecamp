import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md";

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  readonly ref?: Ref<HTMLButtonElement>;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly fullWidth?: boolean;
  readonly children: ReactNode;
}

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary: "ui-btn-primary",
  secondary: "ui-btn-secondary",
  danger: "ui-btn-danger",
  ghost: "ui-btn-ghost",
};

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: "h-7 px-2.5 text-xs",
  md: "h-[34px] px-3.5 text-sm",
};

/**
 * Class 1 Action Button — PoE 2 Double-Frame Signature.
 * Exclusively for clickable elements that trigger an action.
 */
export function Button({
  variant = "secondary",
  size = "md",
  fullWidth = false,
  type = "button",
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      data-ui="button"
      data-variant={variant}
      data-size={size}
      className={`ui-btn inline-flex items-center justify-center gap-1.5 whitespace-nowrap select-none active:translate-y-px ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? "w-full" : ""} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
