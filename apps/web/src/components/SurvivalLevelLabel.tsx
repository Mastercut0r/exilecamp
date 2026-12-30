import type { SupportedLocale, SurvivalCoverage } from "@poe2-planner/domain";
import { getPassiveRouteCopy } from "../i18n/passive-route";

export type SurvivalLevel = SurvivalCoverage["goals"][number]["level"];

const LEVEL_STYLES: Readonly<
  Record<SurvivalLevel, { readonly glyph: string; readonly className: string }>
> = {
  open: { glyph: "○", className: "text-ink-secondary" },
  thin: { glyph: "◐", className: "text-accent-brass-bright" },
  covered: { glyph: "✓", className: "text-accent-jade" },
};

/** How well the marked notables cover one defensive goal. */
export function SurvivalLevelLabel({
  level,
  locale,
}: {
  readonly level: SurvivalLevel;
  readonly locale: SupportedLocale;
}) {
  const { glyph, className } = LEVEL_STYLES[level];
  return (
    <span data-level={level} className={className}>
      <span aria-hidden="true">{glyph} </span>
      {getPassiveRouteCopy(locale).levels[level]}
    </span>
  );
}
