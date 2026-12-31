import { Fragment, type ReactNode } from "react";

export type StatusBadgeVariant =
  | "socketed"
  | "saved"
  | "unsaved"
  | "meta"
  | "highlight"
  | "lineage"
  | "spirit";

export interface StatusBadgeProps {
  readonly variant: StatusBadgeVariant;
  readonly children?: ReactNode;
  /** Optional list of metadata items for `meta` variant, separated with `·`. */
  readonly items?: readonly ReactNode[];
  readonly className?: string;
  readonly title?: string;
  readonly dataTestId?: string;
}

/**
 * Class 3 Static Status & Meta Indicator — Explicitly NON-clickable.
 * Always flat and borderless (no button frame, never an oval pill).
 */
export function StatusBadge({
  variant,
  children,
  items,
  className = "",
  title,
  dataTestId,
}: StatusBadgeProps) {
  if (variant === "socketed" || variant === "saved") {
    return (
      <span
        title={title}
        data-ui="status-badge"
        data-variant={variant}
        data-testid={dataTestId}
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-accent-jade ${className}`.trim()}
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-jade shadow-[0_0_6px_rgba(94,194,133,0.85)]"
        />
        <span>{children}</span>
      </span>
    );
  }

  if (variant === "unsaved") {
    return (
      <span
        title={title}
        data-ui="status-badge"
        data-variant={variant}
        data-testid={dataTestId}
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-accent-crimson ${className}`.trim()}
      >
        <span aria-hidden="true" className="font-bold leading-none">
          !
        </span>
        <span>{children}</span>
      </span>
    );
  }

  if (variant === "highlight") {
    return (
      <span
        title={title}
        data-ui="status-badge"
        data-variant={variant}
        data-testid={dataTestId}
        className={`inline-flex items-center gap-1 text-xs font-medium text-accent-brass-bright ${className}`.trim()}
      >
        <span aria-hidden="true" className="text-[11px] leading-none">
          ✦
        </span>
        <span>{children}</span>
      </span>
    );
  }

  if (variant === "lineage") {
    return (
      <span
        title={title}
        data-ui="status-badge"
        data-variant={variant}
        data-testid={dataTestId}
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-accent-lineage ${className}`.trim()}
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rotate-45 bg-accent-lineage"
        />
        <span>{children}</span>
      </span>
    );
  }

  if (variant === "spirit") {
    return (
      <span
        title={title}
        data-ui="status-badge"
        data-variant={variant}
        data-testid={dataTestId}
        className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#9bd0f0] ${className}`.trim()}
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-frost shadow-[0_0_6px_rgba(114,180,222,0.85)]"
        />
        <span>{children}</span>
      </span>
    );
  }

  // `meta` variant: plain monospace metadata joined with middot (`·`)
  const validItems = items?.filter(
    (item) => item !== null && item !== undefined && item !== false,
  );

  return (
    <span
      title={title}
      data-ui="status-badge"
      data-variant="meta"
      data-testid={dataTestId}
      className={`inline-flex flex-wrap items-center gap-x-1.5 font-mono text-xs text-ink-muted ${className}`.trim()}
    >
      {validItems && validItems.length > 0
        ? validItems.map((item, index) => (
            <Fragment key={index}>
              {index > 0 && (
                <span aria-hidden="true" className="text-ink-muted/65">
                  ·
                </span>
              )}
              <span>{item}</span>
            </Fragment>
          ))
        : children}
    </span>
  );
}
