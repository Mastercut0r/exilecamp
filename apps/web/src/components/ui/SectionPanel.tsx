import type { HTMLAttributes, ReactNode } from "react";

export type SectionPanelPadding = "none" | "sm" | "md";

export interface SectionPanelProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  readonly title?: ReactNode;
  readonly titleProps?: HTMLAttributes<HTMLHeadingElement>;
  readonly subtitle?: ReactNode;
  readonly headerMeta?: ReactNode;
  readonly headerAction?: ReactNode;
  readonly padding?: SectionPanelPadding;
  readonly bodyClassName?: string;
  readonly as?: "section" | "div" | "aside";
  readonly children: ReactNode;
}

const PADDING_CLASSES: Readonly<Record<SectionPanelPadding, string>> = {
  none: "",
  sm: "p-3 sm:p-4",
  md: "p-4 sm:p-5",
};

/**
 * Major section frame (`--color-surface-panel`, 8px radius) with an optional
 * Smoked-Bronze header bar and uppercase display serif heading.
 */
export function SectionPanel({
  title,
  titleProps,
  subtitle,
  headerMeta,
  headerAction,
  padding = "md",
  bodyClassName = "",
  as: Tag = "section",
  className = "",
  children,
  ...rest
}: SectionPanelProps) {
  const hasHeader =
    title !== undefined ||
    subtitle !== undefined ||
    headerMeta !== undefined ||
    headerAction !== undefined;

  return (
    <Tag
      data-ui="section-panel"
      // `clip` instead of `hidden`, so content can be sticky.
      className={`overflow-clip rounded-[var(--radius-card)] border border-border-card bg-surface-panel shadow-[0_4px_16px_rgba(0,0,0,0.42)] ${className}`.trim()}
      {...rest}
    >
      {hasHeader && (
        <header className="ui-panel-header flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {title !== undefined && (
                <h2
                  {...titleProps}
                  className="font-display text-xs font-semibold tracking-[0.08em] text-accent-brass-bright uppercase sm:text-[13px]"
                >
                  {title}
                </h2>
              )}
              {headerMeta !== undefined && (
                <div className="flex items-center">{headerMeta}</div>
              )}
            </div>
            {subtitle !== undefined && (
              <p className="text-xs text-ink-muted">{subtitle}</p>
            )}
          </div>
          {headerAction !== undefined && (
            <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
              {headerAction}
            </div>
          )}
        </header>
      )}
      <div className={`${PADDING_CLASSES[padding]} ${bodyClassName}`.trim()}>
        {children}
      </div>
    </Tag>
  );
}
