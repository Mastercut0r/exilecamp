import {
  getActiveSupportVariant,
  getBuildActiveSupportUsage,
  getSkillRoleLabel,
  resolveLocalizedText,
  type BuildPlan,
  type SkillDefinition,
  type SupportDefinition,
  type SupportedLocale,
} from "@poe2-planner/domain";
import { useMemo } from "react";
import type { UiMessages } from "../i18n/messages";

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
        const skillName = skill
          ? (resolveLocalizedText(skill.localizedName, locale) ?? skill.name)
          : getSkillRoleLabel(usage.role, locale);
        const roleLabel = getSkillRoleLabel(usage.role, locale);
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
          const conflictA = a.hasExactDuplicate || a.hasSameFamilyConflict ? 0 : 1;
          const conflictB = b.hasExactDuplicate || b.hasSameFamilyConflict ? 0 : 1;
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
    <div
      data-testid="build-support-overview"
      className="mt-5 rounded-xl border border-slate-800/90 bg-slate-950/60 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-100">
            {copy.sectionTitle}
          </h3>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-mono text-slate-300">
            {totalUsages} {copy.activeSupportsCountSuffix}
          </span>
          {configuredSkillsCount > 0 && (
            <span className="rounded-full border border-slate-800 bg-slate-900/70 px-2 py-0.5 text-[11px] font-mono text-slate-400">
              {configuredSkillsCount} {copy.skillsWithSupportsSuffix}
            </span>
          )}
        </div>

        {totalUsages > 0 &&
          (conflictCount === 0 ? (
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
              {copy.noConflictsBadge}
            </span>
          ) : (
            <span className="rounded-full border border-amber-500/45 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
              {conflictCount}{" "}
              {conflictCount === 1
                ? copy.duplicateNoticeSingular
                : copy.duplicateNoticePlural}
            </span>
          ))}
      </div>

      {groupedUsages.length === 0 ? (
        <p className="mt-2 text-xs text-slate-400">{copy.emptyHint}</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {groupedUsages.map((usage) => {
            const hasConflict =
              usage.hasExactDuplicate || usage.hasSameFamilyConflict;
            return (
              <div
                key={usage.supportId}
                className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                  hasConflict
                    ? "border-amber-500/45 bg-amber-950/30 text-amber-100"
                    : "border-slate-800 bg-slate-900/80 text-slate-200"
                }`}
              >
                <span className="font-semibold">{usage.supportName}</span>
                <span className="text-slate-500">·</span>
                <span className="text-[11px] text-slate-300">
                  {usage.slots
                    .map((slot) =>
                      slot.variantName
                        ? `${slot.skillName} (${slot.variantName})`
                        : slot.skillName,
                    )
                    .join(", ")}
                </span>
                {usage.hasExactDuplicate && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-semibold text-amber-200">
                    {copy.exactDuplicateTag}
                  </span>
                )}
                {usage.hasSameFamilyConflict && (
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.2 text-[10px] font-medium text-amber-200">
                    {copy.sameFamilyTag}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
