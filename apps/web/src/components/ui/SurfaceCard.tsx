import type { HTMLAttributes, ReactNode, Ref } from "react";

export type SurfaceCardVariant = "default" | "socketed" | "empty";
export type SurfaceCardPadding = "none" | "sm" | "md";

export interface SurfaceCardProps extends HTMLAttributes<HTMLElement> {
  readonly variant?: SurfaceCardVariant;
  readonly padding?: SurfaceCardPadding;
  readonly as?: "div" | "article" | "section";
  readonly cardRef?: Ref<HTMLElement>;
  readonly children: ReactNode;
}

const VARIANT_CLASSES: Readonly<Record<SurfaceCardVariant, string>> = {
  default:
    "border border-border-card bg-surface-card shadow-[0_2px_8px_rgba(0,0,0,0.35)]",
  socketed: "border ui-card-socketed shadow-[0_2px_10px_rgba(0,0,0,0.42)]",
  empty:
    "border border-dashed border-border-brass-dim/75 bg-surface-panel/70 text-ink-muted",
};

const PADDING_CLASSES: Readonly<Record<SurfaceCardPadding, string>> = {
  none: "",
  sm: "p-3",
  md: "p-4",
};

/**
 * Standard 8px-radius card surface (`--radius-card`) for skill slots,
 * support family cards, and structured sub-containers.
 */
export function SurfaceCard({
  variant = "default",
  padding = "md",
  as: Tag = "div",
  cardRef,
  className = "",
  children,
  ...rest
}: SurfaceCardProps) {
  return (
    <Tag
      ref={cardRef as never}
      data-ui="surface-card"
      data-variant={variant}
      className={`rounded-[var(--radius-card)] ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </Tag>
  );
}
