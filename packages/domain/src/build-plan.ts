export const BUILD_PLAN_SCHEMA_VERSION = 1 as const;

export const SKILL_ROLES = [
  "clear",
  "setup",
  "payoff",
  "utility",
  "spirit",
] as const;
export type SkillRole = (typeof SKILL_ROLES)[number];

export interface SupportVariant {
  readonly id: string;
  readonly name: string;
  readonly supportIds: readonly string[];
}

export interface BuildSkillSlot {
  readonly id: string;
  readonly role: SkillRole;
  /** Active skill ID (`SkillDefinition.id`), or omitted if the slot is empty. */
  readonly skillId?: string;
  /** ID of the active variant in `variants`. If omitted, the first variant is treated as active. */
  readonly activeVariantId?: string;
  /** Support variants (typically 0..3) configured for this skill slot. */
  readonly variants: readonly SupportVariant[];
}

export interface BuildPlanMeta {
  readonly name: string;
  readonly className: string;
  readonly ascendancyName?: string;
  readonly level?: number;
  readonly importedNodeIds: readonly number[];
}

export interface BuildPlan {
  readonly schemaVersion: typeof BUILD_PLAN_SCHEMA_VERSION;
  readonly id: string;
  readonly meta: BuildPlanMeta;
  readonly focusTags: readonly string[];
  readonly skillSlots: readonly BuildSkillSlot[];
}

/**
 * Resolves the active `SupportVariant` for a build skill slot:
 * - If `activeVariantId` is specified, returns the variant with that exact ID (or `undefined` if missing).
 * - If `activeVariantId` is omitted, falls back to the first variant in `variants` (if any).
 */
export function getActiveSupportVariant(
  slot: BuildSkillSlot,
): SupportVariant | undefined {
  if (slot.activeVariantId !== undefined) {
    return slot.variants.find((variant) => variant.id === slot.activeVariantId);
  }
  return slot.variants[0];
}

export function createEmptyBuildPlan(params: {
  id: string;
  name: string;
  className: string;
  ascendancyName?: string;
  focusTags?: readonly string[];
  skillSlots?: readonly BuildSkillSlot[];
}): BuildPlan {
  return {
    schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
    id: params.id,
    meta: {
      name: params.name,
      className: params.className,
      ...(params.ascendancyName ? { ascendancyName: params.ascendancyName } : {}),
      importedNodeIds: [],
    },
    focusTags: params.focusTags ? [...params.focusTags] : [],
    skillSlots: params.skillSlots ? [...params.skillSlots] : [],
  };
}
