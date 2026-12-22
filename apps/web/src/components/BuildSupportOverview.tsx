import {
  getActiveSupportVariant,
  getBuildActiveSupportUsage,
  getSkillFocusLabel,
  resolveLocalizedText,
  resolveSkillFocus,
  type BuildPlan,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo } from "react";
import type { UiMessages } from "../i18n/messages";
import { SectionPanel, StatusBadge } from "./ui";

interface BuildSupportOverviewProps {
  readonly build: BuildPlan;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supports: readonly SupportDefinition[];
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly locale: SupportedLocale;
  readonly messages: UiMessages;
}

interface GroupedSupportUsage {
  readonly supportId: string;
  readonly supportName: string;
  readonly gemFamily: string;
  readonly slots: readonly {
    readonly slotId: string;
    readonly skillName: string;
    readonly roleLabel: string;
    readonly variantName?: string;
  }[];
  readonly hasExactDuplicate: boolean;
  readonly hasSameFamilyConflict: boolean;
}

export function BuildSupportOverview({
  build,
  skillsById,
  supports,
  supportsById,
  locale,
  messages,
}: BuildSupportOverviewProps) {
  const copy = messages.buildSupportOverview;

  const { groupedUsages, configuredSkillsCount, totalUsages, conflictCount } =
    useMemo(() => {
      const rawUsages = getBuildActiveSupportUsage(build, supports);
      const slotById = new Map(build.skillSlots.map((slot) => [slot.id, slot]));

      const slotsPerFamily = new Map<string, Set<string>>();
      for (const usage of rawUsages) {
        if (!usage.gemFamily) continue;
        const set = slotsPerFamily.get(usage.gemFamily);
        if (set) {
          set.add(usage.slotId);
        } else {
          slotsPerFamily.set(usage.gemFamily, new Set([usage.slotId]));
        }
      }

      const bySupportId = new Map<
        string,
        {
          readonly supportId: string;
          readonly supportName: string;
          readonly gemFamily: string;
          readonly slots: {
            readonly slotId: string;
            readonly skillName: string;
            readonly roleLabel: string;
            readonly variantName?: string;
          }[];
        }
      >();

      const uniqueSlotIds = new Set<string>();

      for (const usage of rawUsages) {
        uniqueSlotIds.add(usage.slotId);
        const support = supportsById.get(usage.supportId);
        const resolvedSupportName = support
          ? (resolveLocalizedText(support.localizedName, locale) ??
            support.name)
          : usage.supportName;

        const skill = usage.skillId ? skillsById.get(usage.skillId) : undefined;
        const focusLabel = getSkillFocusLabel(
          resolveSkillFocus(usage.role, skill),
          locale,
        );
        const skillName = skill
          ? (resolveLocalizedText(skill.localizedName, locale) ?? skill.name)
          : focusLabel;
        const roleLabel = focusLabel;
        const slot = slotById.get(usage.slotId);
        const activeVariant = slot ? getActiveSupportVariant(slot) : undefined;

        const entry = bySupportId.get(usage.supportId);
        const slotInfo = {
          slotId: usage.slotId,
          skillName,
          roleLabel,
          ...(activeVariant?.name ? { variantName: activeVariant.name } : {}),
        };

        if (entry) {
          entry.slots.push(slotInfo);
        } else {
          bySupportId.set(usage.supportId, {
            supportId: usage.supportId,
            supportName: resolvedSupportName,
            gemFamily: usage.gemFamily,
            slots: [slotInfo],
          });
        }
      }

      const grouped: GroupedSupportUsage[] = [...bySupportId.values()]
        .map((entry) => {
          const hasExactDuplicate = entry.slots.length > 1;
          const familySlotCount = entry.gemFamily
            ? (slotsPerFamily.get(entry.gemFamily)?.size ?? 0)
            : 0;
          const hasSameFamilyConflict =
            !hasExactDuplicate && familySlotCount > 1;

          return {
            ...entry,
            hasExactDuplicate,
            hasSameFamilyConflict,
          };
        })
        .sort((a, b) => {
          const conflictA =
            a.hasExactDuplicate || a.hasSameFamilyConflict ? 0 : 1;
          const conflictB =
            b.hasExactDuplicate || b.hasSameFamilyConflict ? 0 : 1;
          if (conflictA !== conflictB) return conflictA - conflictB;
          return a.supportName.localeCompare(b.supportName, locale);
        });

      const conflicts = grouped.filter(
        (item) => item.hasExactDuplicate || item.hasSameFamilyConflict,
      ).length;

      return {
        groupedUsages: grouped,
        configuredSkillsCount: uniqueSlotIds.size,
        totalUsages: rawUsages.length,
        conflictCount: conflicts,
      };
    }, [build, supports, supportsById, skillsById, locale]);

  return (
    <SectionPanel
      as="div"
      data-testid="build-support-overview"
      className="mt-5"
      padding="sm"
      title={copy.sectionTitle}
      headerMeta={
        <StatusBadge
          variant="meta"
          items={[
            `${totalUsages} ${copy.activeSupportsCountSuffix}`,
            configuredSkillsCount > 0
              ? `${configuredSkillsCount} ${copy.skillsWithSupportsSuffix}`
              : null,
          ]}
        />
      }
      headerAction={
        totalUsages > 0 ? (
          conflictCount === 0 ? (
            <StatusBadge variant="saved">{copy.noConflictsBadge}</StatusBadge>
          ) : (
            <StatusBadge variant="highlight">
              {conflictCount}{" "}
              {conflictCount === 1
                ? copy.duplicateNoticeSingular
                : copy.duplicateNoticePlural}
            </StatusBadge>
          )
        ) : undefined
      }
    >
      {groupedUsages.length === 0 ? (
        <p className="text-sm text-ink-muted">{copy.emptyHint}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {groupedUsages.map((usage) => {
            const hasConflict =
              usage.hasExactDuplicate || usage.hasSameFamilyConflict;
            return (
              <div
                key={usage.supportId}
                className={`inline-flex flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1.5 text-xs ${
                  hasConflict
                    ? "border-accent-brass/55 bg-accent-brass/[0.09] text-ink-primary"
                    : "border-border-hairline bg-surface-card text-ink-secondary"
                }`}
              >
                <span className="font-semibold text-ink-primary">
                  {usage.supportName}
                </span>
                <span aria-hidden="true" className="text-ink-muted">
                  ·
                </span>
                <span className="text-xs text-ink-secondary">
                  {usage.slots
                    .map((slot) =>
                      slot.variantName
                        ? `${slot.skillName} (${slot.variantName})`
                        : slot.skillName,
                    )
                    .join(", ")}
                </span>
                {usage.hasExactDuplicate && (
                  <span className="rounded-[var(--radius-chip)] bg-accent-brass/[0.16] px-1.5 py-0.5 text-[11px] font-semibold text-accent-brass-bright">
                    {copy.exactDuplicateTag}
                  </span>
                )}
                {usage.hasSameFamilyConflict && (
                  <span className="rounded-[var(--radius-chip)] bg-accent-brass/[0.14] px-1.5 py-0.5 text-[11px] font-medium text-accent-brass-bright">
                    {copy.sameFamilyTag}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SectionPanel>
  );
}
