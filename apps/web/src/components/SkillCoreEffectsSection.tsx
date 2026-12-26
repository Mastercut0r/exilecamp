import {
  resolveLocalizedText,
  type SkillDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import type { UiMessages } from "../i18n/types";

const MAX_TOOLTIP_CORE_LINES = 7;

export interface SkillCoreEffectsSectionProps {
  readonly skill: SkillDefinition;
  readonly locale: SupportedLocale;
  readonly copy: UiMessages["socketBar"];
  readonly maxLines?: number;
}

export function SkillCoreEffectsSection({
  skill,
  locale,
  copy,
  maxLines = MAX_TOOLTIP_CORE_LINES,
}: SkillCoreEffectsSectionProps) {
  const groups = skill.coreEffects ?? [];
  const qualityEffects = skill.qualityEffects ?? [];

  if (groups.length === 0 && qualityEffects.length === 0) {
    return null;
  }

  let remainingBudget = maxLines;
  let truncatedCount = 0;
  const visibleGroups: Array<{
    readonly label?: string;
    readonly lines: readonly string[];
  }> = [];

  for (const group of groups) {
    const resolvedLines = group.lines
      .map((line) => resolveLocalizedText(line, locale))
      .filter((text): text is string => Boolean(text && text.trim().length > 0));

    if (resolvedLines.length === 0) continue;

    if (remainingBudget <= 0) {
      truncatedCount += resolvedLines.length;
      continue;
    }

    if (resolvedLines.length <= remainingBudget) {
      visibleGroups.push({
        ...(group.label ? { label: group.label } : {}),
        lines: resolvedLines,
      });
      remainingBudget -= resolvedLines.length;
    } else {
      visibleGroups.push({
        ...(group.label ? { label: group.label } : {}),
        lines: resolvedLines.slice(0, remainingBudget),
      });
      truncatedCount += resolvedLines.length - remainingBudget;
      remainingBudget = 0;
    }
  }

  const resolvedQualityLines = qualityEffects
    .map((line) => resolveLocalizedText(line, locale))
    .filter((text): text is string => Boolean(text && text.trim().length > 0));

  if (visibleGroups.length === 0 && resolvedQualityLines.length === 0) {
    return null;
  }

  const showGroupLabels = visibleGroups.length > 1;

  return (
    <div
      data-testid="skill-core-effects"
      className="mt-2 space-y-1.5 border-t border-border-hairline pt-2"
    >
      {visibleGroups.length > 0 && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-secondary">
              {copy.coreEffectsHeading}
            </span>
            <span className="font-mono text-[10px] text-ink-muted">
              {copy.coreEffectsLevelRange}
            </span>
          </div>

          <div className="mt-1 space-y-1.5">
            {visibleGroups.map((group, groupIndex) => (
              <div key={`${group.label ?? "base"}-${groupIndex}`}>
                {showGroupLabels && group.label && (
                  <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-accent-brass">
                    {group.label}
                  </div>
                )}
                <ul className="space-y-0.5">
                  {group.lines.map((text, lineIndex) => (
                    <li
                      key={`${groupIndex}-${lineIndex}`}
                      className="rounded-[var(--radius-chip)] border-l-2 border-accent-frost/60 bg-surface-inset px-2 py-0.5 text-[11.5px] leading-snug text-ink-primary wrap-anywhere"
                    >
                      {text}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {truncatedCount > 0 && (
            <div className="mt-1 font-mono text-[10px] text-ink-muted">
              +{truncatedCount} {copy.moreCoreEffectsSuffix}
            </div>
          )}
        </div>
      )}

      {resolvedQualityLines.length > 0 && (
        <div
          data-testid="skill-quality-effects"
          className={
            visibleGroups.length > 0
              ? "border-t border-border-hairline pt-1.5"
              : undefined
          }
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-accent-brass">
            {copy.qualityEffectsHeading}
          </div>
          <ul className="mt-0.5 space-y-0.5">
            {resolvedQualityLines.map((text, index) => (
              <li
                key={`quality-${index}`}
                className="rounded-[var(--radius-chip)] border-l-2 border-accent-brass/70 bg-surface-inset px-2 py-0.5 text-[11.5px] leading-snug text-accent-brass-bright wrap-anywhere"
              >
                {text}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
