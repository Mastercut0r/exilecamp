import {
  BUILD_PLAN_SCHEMA_VERSION,
  DEFAULT_SUPPORT_SOCKETS,
  MAX_PASSIVE_POINT_LIMIT,
  MAX_SUPPORT_SOCKETS,
  MAX_SUPPORT_VARIANTS,
  MIN_PASSIVE_POINT_LIMIT,
  MIN_SUPPORT_SOCKETS,
  SKILL_ROLES,
  getActiveSupportVariant,
  normalizeFocusTags,
  resolveSlotSocketLimit,
  type AddSkillSlotParams,
  type AscendancyPick,
  type AscendancyPlan,
  type AssignSkillToSlotOptions,
  type BuildPlan,
  type BuildPlanMeta,
  type BuildPlanParseResult,
  type BuildPlanValidationErrorCode,
  type BuildPlanValidationIssue,
  type BuildProfilePrioritiesPatch,
  type BuildProfileUpdate,
  type BuildSkillSlot,
  type BuildSpiritSlotReservation,
  type BuildSpiritSummary,
  type CreateSlotVariantParams,
  type DuplicateSlotVariantParams,
  type PassiveMark,
  type PassiveMarkPriority,
  type PassivePlan,
  type SetSlotActiveSupportsOptions,
  type SkillRole,
  type SupportVariant,
} from "./build-plan-types.js";
import type { SkillDefinition } from "./data-types.js";
import {
  getFocusTagProfileSection,
  resolveBuildProfilePriorities,
  sanitizeBuildProfilePriorities,
  type BuildProfilePriorities,
  type ProfileSection,
  type ResolvedBuildProfilePriorities,
} from "./focus-tags.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";
import {
  SKILL_FOCUS_META,
  getSkillBoardCategory,
  inferDefaultSkillFocus,
  resolveSkillFocus,
  type SkillBoardCategory,
} from "./skill-categorization.js";

export {
  BUILD_PLAN_SCHEMA_VERSION,
  DEFAULT_SUPPORT_SOCKETS,
  MAX_PASSIVE_POINT_LIMIT,
  MAX_SUPPORT_SOCKETS,
  MAX_SUPPORT_VARIANTS,
  MIN_PASSIVE_POINT_LIMIT,
  MIN_SUPPORT_SOCKETS,
  SKILL_ROLES,
  getActiveSupportVariant,
  resolveSlotSocketLimit,
  type AddSkillSlotParams,
  type AscendancyPick,
  type AscendancyPlan,
  type AssignSkillToSlotOptions,
  type BuildPlan,
  type BuildPlanMeta,
  type BuildPlanParseResult,
  type BuildPlanValidationErrorCode,
  type BuildPlanValidationIssue,
  type BuildProfilePrioritiesPatch,
  type BuildProfileUpdate,
  type BuildSkillSlot,
  type BuildSpiritSlotReservation,
  type BuildSpiritSummary,
  type CreateSlotVariantParams,
  type DuplicateSlotVariantParams,
  type PassiveMark,
  type PassiveMarkPriority,
  type PassivePlan,
  type SetSlotActiveSupportsOptions,
  type SkillRole,
  type SupportVariant,
};

export {
  moveAscendancyPick,
  removeAscendancyPicks,
  setAscendancyPick,
} from "./build-plan-ascendancy.js";

export {
  resetPassivePlan,
  setPassiveMark,
  setPassivePointLimit,
} from "./build-plan-passives.js";

export {
  createSlotVariant,
  deleteSlotVariant,
  duplicateSlotVariant,
  renameSlotVariant,
  setSlotActiveVariant,
  setSlotVariantSocketedSkills,
  setSlotVariantSupports,
} from "./build-plan-variants.js";

export {
  parseBuildPlanJson,
  serializeBuildPlanJson,
  validateBuildPlan,
} from "./build-plan-validation.js";

const SKILL_ROLE_LABELS: ReadonlyMap<SkillRole, LocalizedText> = new Map([
  ...SKILL_FOCUS_META.map(
    (meta): readonly [SkillRole, LocalizedText] => [meta.id, meta.label],
  ),
  ["spirit", { en: "Spirit / Buffs", de: "Wille / Stärkungen" }],
]);

export function getSkillRoleLabel(
  role: SkillRole,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const label = SKILL_ROLE_LABELS.get(role);
  return (label ? resolveLocalizedText(label, locale) : undefined) ?? role;
}

/**
 * Returns the active skill IDs socketed into a Meta skill variant (empty array when none).
 */
export function getVariantSocketedSkillIds(
  variant: SupportVariant | undefined,
): readonly string[] {
  return variant?.socketedSkillIds ?? [];
}

/**
 * Returns the total number of gem sockets occupied by a variant
 * (regular supports + Meta-socketed active skills).
 */
export function getVariantTotalSocketCount(
  variant: SupportVariant | undefined,
): number {
  if (!variant) return 0;
  return variant.supportIds.length + (variant.socketedSkillIds?.length ?? 0);
}

export function createEmptyBuildPlan(params: {
  id: string;
  name: string;
  className: string;
  ascendancyName?: string;
  focusTags?: readonly string[];
  profilePriorities?: BuildProfilePriorities;
  skillSlots?: readonly BuildSkillSlot[];
}): BuildPlan {
  const trimmedName = params.name.trim();
  const trimmedClass = params.className.trim();
  const trimmedAscendancy = params.ascendancyName?.trim();
  const normalizedFocusTags = params.focusTags
    ? normalizeFocusTags(params.focusTags)
    : [];
  const sanitizedPriorities = sanitizeBuildProfilePriorities(
    normalizedFocusTags,
    params.profilePriorities,
  );

  return {
    schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
    id: params.id,
    meta: {
      name: trimmedName,
      className: trimmedClass,
      ...(trimmedAscendancy ? { ascendancyName: trimmedAscendancy } : {}),
      importedNodeIds: [],
    },
    focusTags: normalizedFocusTags,
    ...(sanitizedPriorities ? { profilePriorities: sanitizedPriorities } : {}),
    skillSlots: params.skillSlots ? [...params.skillSlots] : [],
  };
}

function areStringArraysEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  return (
    a.length === b.length && a.every((item, index) => item === b[index])
  );
}

function areProfilePrioritiesEqual(
  a: BuildProfilePriorities | undefined,
  b: BuildProfilePriorities | undefined,
): boolean {
  return (
    a?.primaryIdentity === b?.primaryIdentity &&
    a?.primaryDamage === b?.primaryDamage
  );
}

/**
 * Resolves explicit and deterministically derived profile priorities for a `BuildPlan`
 * without reordering `plan.focusTags`.
 */
export function getResolvedBuildProfilePriorities(
  plan: Pick<BuildPlan, "focusTags" | "profilePriorities">,
): ResolvedBuildProfilePriorities {
  return resolveBuildProfilePriorities(plan.focusTags, plan.profilePriorities);
}

/**
 * Pure, atomic profile updater for `focusTags` and `profilePriorities`.
 *
 * - Never mutates `plan`, `plan.meta`, `plan.skillSlots`, or existing arrays.
 * - Preserves `focusTags` order and keeps unknown/custom imported tags intact unless
 *   explicitly removed or cleared via `clearAllTags: true` / `focusTags` replacement.
 * - Automatically sanitizes stale or group-mismatched priority references.
 * - Returns the original `plan` reference unchanged if the update is a no-op.
 */
export function updateBuildProfile(
  plan: BuildPlan,
  update: BuildProfileUpdate,
): BuildPlan;
export function updateBuildProfile(
  plan: ProfilePlan,
  update: BuildProfileUpdate,
): ProfilePlan;
export function updateBuildProfile(
  plan: ProfilePlan,
  update: BuildProfileUpdate,
): ProfilePlan {
  let nextTags: string[] = update.clearAllTags
    ? []
    : update.focusTags !== undefined
      ? normalizeFocusTags(update.focusTags)
      : [...plan.focusTags];

  const clearedSectionSet =
    update.clearSections && update.clearSections.length > 0
      ? new Set<ProfileSection>(update.clearSections)
      : undefined;

  if (clearedSectionSet) {
    nextTags = nextTags.filter((tagId) => {
      const section = getFocusTagProfileSection(tagId);
      // Unknown/custom tags have no profileSection and stay untouched on section reset.
      return section === undefined || !clearedSectionSet.has(section);
    });
  }

  if (update.removeTags && update.removeTags.length > 0) {
    const toRemove = new Set(normalizeFocusTags(update.removeTags));
    if (toRemove.size > 0) {
      nextTags = nextTags.filter((tagId) => !toRemove.has(tagId));
    }
  }

  if (update.addTags && update.addTags.length > 0) {
    const existing = new Set(nextTags);
    for (const tagId of normalizeFocusTags(update.addTags)) {
      if (!existing.has(tagId)) {
        existing.add(tagId);
        nextTags.push(tagId);
      }
    }
  }

  if (update.toggleTags && update.toggleTags.length > 0) {
    for (const tagId of normalizeFocusTags(update.toggleTags)) {
      if (nextTags.includes(tagId)) {
        nextTags = nextTags.filter((item) => item !== tagId);
      } else {
        nextTags.push(tagId);
      }
    }
  }

  let candidateIdentity =
    update.clearAllTags || clearedSectionSet?.has("identity")
      ? undefined
      : plan.profilePriorities?.primaryIdentity;
  let candidateDamage =
    update.clearAllTags || clearedSectionSet?.has("damage")
      ? undefined
      : plan.profilePriorities?.primaryDamage;

  if (update.priorities) {
    if (update.priorities.primaryIdentity === null) {
      candidateIdentity = undefined;
    } else if (update.priorities.primaryIdentity !== undefined) {
      candidateIdentity = update.priorities.primaryIdentity;
    }

    if (update.priorities.primaryDamage === null) {
      candidateDamage = undefined;
    } else if (update.priorities.primaryDamage !== undefined) {
      candidateDamage = update.priorities.primaryDamage;
    }
  }

  const nextPriorities = sanitizeBuildProfilePriorities(nextTags, {
    ...(candidateIdentity !== undefined
      ? { primaryIdentity: candidateIdentity }
      : {}),
    ...(candidateDamage !== undefined
      ? { primaryDamage: candidateDamage }
      : {}),
  });

  if (
    areStringArraysEqual(plan.focusTags, nextTags) &&
    areProfilePrioritiesEqual(plan.profilePriorities, nextPriorities)
  ) {
    return plan;
  }

  const { profilePriorities: _previous, ...rest } = plan;
  return {
    ...rest,
    focusTags: nextTags,
    ...(nextPriorities ? { profilePriorities: nextPriorities } : {}),
  };
}

type ProfilePlan = Pick<BuildPlan, "focusTags" | "profilePriorities" | "skillSlots">;

export function updateBuildPlanMeta(
  plan: BuildPlan,
  patch: {
    readonly name?: string;
    readonly className?: string;
    readonly ascendancyName?: string | null;
    readonly level?: number | null;
  },
): BuildPlan {
  const nextName =
    patch.name !== undefined ? patch.name.trim() : plan.meta.name;
  const nextClassName =
    patch.className !== undefined ? patch.className.trim() : plan.meta.className;

  let nextAscendancy: string | undefined = plan.meta.ascendancyName;
  if (patch.ascendancyName === null) {
    nextAscendancy = undefined;
  } else if (patch.ascendancyName !== undefined) {
    const trimmed = patch.ascendancyName.trim();
    nextAscendancy = trimmed.length > 0 ? trimmed : undefined;
  }

  let nextLevel: number | undefined = plan.meta.level;
  if (patch.level === null) {
    nextLevel = undefined;
  } else if (patch.level !== undefined) {
    nextLevel = patch.level;
  }

  return {
    ...plan,
    meta: {
      name: nextName,
      className: nextClassName,
      ...(nextAscendancy ? { ascendancyName: nextAscendancy } : {}),
      ...(nextLevel !== undefined ? { level: nextLevel } : {}),
      importedNodeIds: [...plan.meta.importedNodeIds],
    },
  };
}

export function addSkillSlot(
  plan: BuildPlan,
  params: AddSkillSlotParams,
): BuildPlan {
  const trimmedId = params.id.trim();
  if (trimmedId.length === 0) return plan;
  if (plan.skillSlots.some((slot) => slot.id === trimmedId)) return plan;

  const trimmedSkillId =
    params.skillId?.trim() || params.skill?.id?.trim() || undefined;
  const resolvedRole: SkillRole =
    params.role ??
    (params.skill ? inferDefaultSkillFocus(params.skill) : "clear");

  const nextSlot: BuildSkillSlot = {
    id: trimmedId,
    role: resolvedRole,
    ...(trimmedSkillId ? { skillId: trimmedSkillId } : {}),
    ...(trimmedSkillId && params.grantedByAscendancy
      ? { grantedByAscendancy: true as const }
      : {}),
    variants: [],
  };

  return {
    ...plan,
    skillSlots: [...plan.skillSlots, nextSlot],
  };
}

export function removeSkillSlot(plan: BuildPlan, slotId: string): BuildPlan {
  if (!plan.skillSlots.some((slot) => slot.id === slotId)) {
    return plan;
  }
  return {
    ...plan,
    skillSlots: plan.skillSlots.filter((slot) => slot.id !== slotId),
  };
}

export function updateSkillSlotRole(
  plan: BuildPlan,
  slotId: string,
  role: SkillRole,
): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId || slot.role === role) return slot;
    changed = true;
    return {
      ...slot,
      role,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Updates the persisted support socket limit (2–5) for a skill slot.
 */
export function updateSkillSlotSocketLimit(
  plan: BuildPlan,
  slotId: string,
  socketLimit: number,
): BuildPlan {
  if (!Number.isFinite(socketLimit)) return plan;
  const clampedLimit = Math.min(
    MAX_SUPPORT_SOCKETS,
    Math.max(MIN_SUPPORT_SOCKETS, Math.round(socketLimit)),
  );

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId || slot.socketLimit === clampedLimit) return slot;
    changed = true;
    return {
      ...slot,
      socketLimit: clampedLimit,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Assigns an active skill to an existing slot.
 * - If replacing a different skill, existing support variants are cleared so incompatible supports are not carried over.
 * - When `options.role` is provided, applies that explicit focus/role override.
 * - When `options.role` is omitted and `options.skill` is provided (and `options.autoInferFocus !== false`),
 *   automatically sets the slot's focus via `inferDefaultSkillFocus(options.skill)`.
 */
export function assignSkillToSlot(
  plan: BuildPlan,
  slotId: string,
  skillId: string,
  options: AssignSkillToSlotOptions = {},
): BuildPlan {
  const trimmedSkillId = skillId.trim();
  if (trimmedSkillId.length === 0) return plan;

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;

    const shouldAutoInfer =
      options.role === undefined &&
      options.skill !== undefined &&
      options.autoInferFocus !== false;
    const nextRole: SkillRole =
      options.role ??
      (shouldAutoInfer && options.skill
        ? inferDefaultSkillFocus(options.skill)
        : slot.role);

    const skillChanged = slot.skillId !== trimmedSkillId;
    const roleChanged = slot.role !== nextRole;
    if (!skillChanged && !roleChanged) return slot;

    changed = true;
    if (skillChanged) {
      return {
        id: slot.id,
        role: nextRole,
        skillId: trimmedSkillId,
        variants: [],
      };
    }

    return {
      ...slot,
      role: nextRole,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

function toSkillsMap(
  skills: readonly SkillDefinition[] | ReadonlyMap<string, SkillDefinition>,
): ReadonlyMap<string, SkillDefinition> {
  if (skills instanceof Map) {
    return skills;
  }
  const map = new Map<string, SkillDefinition>();
  for (const skill of skills as readonly SkillDefinition[]) {
    map.set(skill.id, skill);
  }
  return map;
}

/**
 * Resolves which Macro Board section (`"active"` vs. `"spirit"`) a skill slot belongs to.
 * Uses objective `SkillDefinition` data when the slot's `skillId` is resolved, and falls
 * back to `slot.role === "spirit" ? "spirit" : "active"` for empty or unresolved legacy slots.
 */
export function getBuildSlotBoardCategory(
  slot: Pick<BuildSkillSlot, "role" | "skillId">,
  skills: readonly SkillDefinition[] | ReadonlyMap<string, SkillDefinition>,
): SkillBoardCategory {
  if (slot.skillId) {
    const skillsById = toSkillsMap(skills);
    const skill = skillsById.get(slot.skillId);
    if (skill) {
      return getSkillBoardCategory(skill);
    }
  }
  return slot.role === "spirit" ? "spirit" : "active";
}

/**
 * Calculates the base Spirit budget summary across all resolved spirit-category slots
 * in a `BuildPlan`, returning both the total reserved Spirit and a per-slot breakdown.
 */
export function calculateBuildSpiritSummary(
  plan: Pick<BuildPlan, "skillSlots">,
  skills: readonly SkillDefinition[] | ReadonlyMap<string, SkillDefinition>,
): BuildSpiritSummary {
  const skillsById = toSkillsMap(skills);
  const slots: BuildSpiritSlotReservation[] = [];
  let totalReservedSpirit = 0;
  let reservingSkillCount = 0;

  for (const slot of plan.skillSlots) {
    if (!slot.skillId) continue;
    const skill = skillsById.get(slot.skillId);
    if (!skill) continue;

    const boardCategory = getSkillBoardCategory(skill);
    if (boardCategory !== "spirit") continue;

    const rawReservation = skill.spiritReservation ?? 0;
    const spiritReservation = rawReservation > 0 ? rawReservation : 0;

    if (spiritReservation > 0) {
      totalReservedSpirit += spiritReservation;
      reservingSkillCount += 1;
    }

    slots.push({
      slotId: slot.id,
      skillId: skill.id,
      skillName: skill.name,
      localizedName: skill.localizedName,
      boardCategory,
      focus: resolveSkillFocus(slot.role, skill),
      spiritReservation,
      hasVariableOrZeroReservation: spiritReservation === 0,
    });
  }

  return {
    totalReservedSpirit,
    spiritSkillCount: slots.length,
    reservingSkillCount,
    slots,
  };
}
