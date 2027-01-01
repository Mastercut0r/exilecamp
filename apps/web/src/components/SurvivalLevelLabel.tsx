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

/** How well the notables cover one defensive goal. */
export function SurvivalLevelLabel({
  coverage: { level, allocatedNodeIds, markedNodeIds },
  hasImportedTree,
  locale,
}: {
  readonly coverage: SurvivalCoverage["goals"][number];
  /** Then it also says how many of the notables are allocated and how many only marked. */
  readonly hasImportedTree: boolean;
  readonly locale: SupportedLocale;
}) {
  const { glyph, className } = LEVEL_STYLES[level];
  const copy = getPassiveRouteCopy(locale);
  return (
    <span data-level={level} className={className}>
      <span aria-hidden="true">{glyph} </span>
      {copy.levels[level]}
      {hasImportedTree &&
        level !== "open" &&
        ` (${copy.coverageSources(allocatedNodeIds.length, markedNodeIds.length)})`}
    </span>
  );
}
