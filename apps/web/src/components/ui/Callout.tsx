import type { ReactNode } from "react";

export type CalloutTone = "brass" | "crimson" | "frost" | "jade";

export interface CalloutProps {
  readonly tone?: CalloutTone;
  readonly title?: ReactNode;
  readonly children: ReactNode;
  readonly role?: "note" | "status" | "alert";
  readonly className?: string;
  readonly dataTestId?: string;
}

const TONE_CONTAINER_CLASSES: Readonly<Record<CalloutTone, string>> = {
  brass:
    "border-l-accent-brass bg-gradient-to-r from-[#c5a664]/[0.11] via-[#c5a664]/[0.04] to-transparent",
  crimson:
    "border-l-accent-crimson bg-gradient-to-r from-[#d96b64]/[0.12] via-[#d96b64]/[0.04] to-transparent",
  frost:
    "border-l-accent-frost bg-gradient-to-r from-[#72b4de]/[0.11] via-[#72b4de]/[0.04] to-transparent",
  jade: "border-l-accent-jade bg-gradient-to-r from-[#5ec285]/[0.11] via-[#5ec285]/[0.04] to-transparent",
};

const TONE_TITLE_CLASSES: Readonly<Record<CalloutTone, string>> = {
  brass: "text-accent-brass-bright",
  crimson: "text-[#f09b95]",
  frost: "text-[#9bd0f0]",
  jade: "text-[#8be0ac]",
};

/**
 * Class 3 Static Callout — Left 2px accent bar + soft horizontal wash.
 * Never rendered with a 4-sided border.
 */
export function Callout({
  tone = "brass",
  title,
  children,
  role,
  className = "",
  dataTestId,
}: CalloutProps) {
  return (
    <div
      role={role}
      data-ui="callout"
      data-tone={tone}
      data-testid={dataTestId}
      className={`rounded-r-[var(--radius-chip)] rounded-l-none border-0 border-l-2 px-3 py-2 text-xs leading-relaxed text-ink-secondary ${TONE_CONTAINER_CLASSES[tone]} ${className}`.trim()}
    >
      {title !== undefined && (
        <div
          className={`font-display mb-1 text-xs font-semibold tracking-[0.04em] ${TONE_TITLE_CLASSES[tone]}`}
        >
          {title}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}
