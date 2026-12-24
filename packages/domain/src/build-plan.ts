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
  SKILL_FOCUSES,
  SKILL_FOCUS_META,
  getSkillBoardCategory,
  inferDefaultSkillFocus,
  resolveSkillFocus,
  type SkillBoardCategory,
  type SkillFocus,
  type SkillFocusInferenceInput,
} from "./skill-categorization.js";

export const BUILD_PLAN_SCHEMA_VERSION = 1 as const;
export const MAX_SUPPORT_VARIANTS = 3 as const;

export const SKILL_ROLES = [...SKILL_FOCUSES, "spirit"] as const;
export type SkillRole = (typeof SKILL_ROLES)[number];

export interface SkillRoleMeta {
  readonly id: SkillRole;
  readonly label: LocalizedText;
  readonly description: LocalizedText;
}

export const SKILL_ROLE_META: readonly SkillRoleMeta[] = [
  ...SKILL_FOCUS_META.map(
    (meta): SkillRoleMeta => ({
      id: meta.id,
      label: meta.label,
      description: meta.description,
    }),
  ),
  {
    id: "spirit",
    label: { en: "Spirit / Buffs", de: "Spirit / Buffs" },
    description: {
      en: "Persistent spirit reservations, heralds, auras, and triggers.",
      de: "Dauerhafte Spirit-Reservierungen, Herolde, Auren und Trigger.",
    },
  },
] as const;

const SKILL_ROLE_META_BY_ID: ReadonlyMap<SkillRole, SkillRoleMeta> = new Map(
  SKILL_ROLE_META.map((meta) => [meta.id, meta]),
);

export function getSkillRoleMeta(role: SkillRole): SkillRoleMeta {
  const meta = SKILL_ROLE_META_BY_ID.get(role);
  if (!meta) {
    throw new Error(`Unknown skill role: ${String(role)}`);
  }
  return meta;
}

export function getSkillRoleLabel(
  role: SkillRole,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const meta = getSkillRoleMeta(role);
  return resolveLocalizedText(meta.label, locale) ?? meta.id;
}

const SKILL_ROLE_SET: ReadonlySet<string> = new Set(SKILL_ROLES);

export interface SupportVariant {
  readonly id: string;
  readonly name: string;
  readonly supportIds: readonly string[];
  /**
   * Optional active skill IDs socketed into a Meta skill (e.g. Freezing Mark in Pounce).
   * Shares the same 2–5 gem socket budget as `supportIds`. Omitted when empty for compact Schema v1 JSON.
   */
  readonly socketedSkillIds?: readonly string[];
}

export interface BuildSkillSlot {
  readonly id: string;
  /**
   * Primary support-ranking focus (`clear`, `setup`, `payoff`, `utility`).
   * Retains legacy `"spirit"` compatibility for Schema v1 JSON imports
   * (resolvable via `resolveSkillFocus`). Designed so future multi-focus tags
   * can be layered on without breaking existing v1 plans.
   */
  readonly role: SkillRole;
  /** Active skill ID (`SkillDefinition.id`), or omitted if the slot is empty. */
  readonly skillId?: string;
  /** ID of the active variant in `variants`. If omitted, the first variant is treated as active. */
  readonly activeVariantId?: string;
  /** Support variants (typically 0..3) configured for this skill slot. */
  readonly variants: readonly SupportVariant[];
}

export interface BuildSpiritSlotReservation {
  readonly slotId: string;
  readonly skillId: string;
  readonly skillName: string;
  readonly localizedName: LocalizedText;
  readonly boardCategory: SkillBoardCategory;
  readonly focus: SkillFocus;
  readonly spiritReservation: number;
  readonly hasVariableOrZeroReservation: boolean;
}

export interface BuildSpiritSummary {
  /** Sum of base `spiritReservation` across all resolved spirit slots in the build. */
  readonly totalReservedSpirit: number;
  /** Total number of resolved spirit-category slots in the build (including 0/variable-cost buffs). */
  readonly spiritSkillCount: number;
  /** Number of resolved spirit-category slots with a fixed `spiritReservation > 0`. */
  readonly reservingSkillCount: number;
  /** Per-slot spirit reservation breakdown in build slot order. */
  readonly slots: readonly BuildSpiritSlotReservation[];
}

export interface AddSkillSlotParams {
  readonly id: string;
  /**
   * Explicit focus/role for the slot.
   * When omitted and `skill` is provided, defaults to `inferDefaultSkillFocus(skill)`.
   * When both `role` and `skill` are omitted, defaults to `"clear"`.
   */
  readonly role?: SkillRole;
  readonly skillId?: string;
  /**
   * Optional skill definition used to infer the default `SkillFocus` (when `role`
   * is omitted) and `skillId` (when `skillId` is omitted and `skill.id` is set).
   */
  readonly skill?: SkillFocusInferenceInput & { readonly id?: string };
}

export interface AssignSkillToSlotOptions {
  /** Optional explicit focus/role override to apply when assigning the skill. */
  readonly role?: SkillRole;
  /**
   * Optional skill definition used to infer a default `SkillFocus` when `role`
   * is not explicitly provided and `autoInferFocus` is not `false`.
   */
  readonly skill?: SkillFocusInferenceInput;
  /**
   * When `false`, preserves the slot's existing `role` even if `skill` is passed.
   * Defaults to `true` whenever `skill` is provided and `role` is omitted.
   */
  readonly autoInferFocus?: boolean;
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
  /**
   * Optional explicit primary priorities within `focusTags` (Schema v1 backwards-compatible).
   * Only selected tag IDs from the matching profile section (`identity` / `damage`) are stored.
   * Omitted when neither priority is explicitly set.
   */
  readonly profilePriorities?: BuildProfilePriorities;
  readonly skillSlots: readonly BuildSkillSlot[];
}

export interface BuildProfilePrioritiesPatch {
  /**
   * Set explicit primary identity (`string`), clear it back to deterministic derivation (`null`),
   * or keep the existing explicit value when still valid (`undefined`).
   */
  readonly primaryIdentity?: string | null;
  /**
   * Set explicit primary damage (`string`), clear it back to deterministic derivation (`null`),
   * or keep the existing explicit value when still valid (`undefined`).
   */
  readonly primaryDamage?: string | null;
}

export interface BuildProfileUpdate {
  /** Replace `focusTags` completely before applying incremental tag operations. */
  readonly focusTags?: readonly string[];
  /** Clear all tags (including unknown/custom tags) and all explicit priorities. */
  readonly clearAllTags?: boolean;
  /**
   * Remove all catalog tags belonging to the specified profile sections while keeping
   * other sections and unknown/custom tags intact. Also clears affected section priorities
   * unless explicitly re-specified in `priorities`.
   */
  readonly clearSections?: readonly ProfileSection[];
  /** Tag IDs to remove from `focusTags`. */
  readonly removeTags?: readonly string[];
  /** Tag IDs to append to `focusTags` if not already present (preserving existing order). */
  readonly addTags?: readonly string[];
  /** Tag IDs to toggle in `focusTags` (remove if present, otherwise append). */
  readonly toggleTags?: readonly string[];
  /** Optional explicit priority changes applied atomically against the resulting tags. */
  readonly priorities?: BuildProfilePrioritiesPatch;
}

export type BuildPlanValidationErrorCode =
  | "INVALID_JSON"
  | "NOT_AN_OBJECT"
  | "UNSUPPORTED_SCHEMA_VERSION"
  | "INVALID_ID"
  | "INVALID_META"
  | "INVALID_NAME"
  | "INVALID_CLASS_NAME"
  | "INVALID_ASCENDANCY_NAME"
  | "INVALID_LEVEL"
  | "INVALID_IMPORTED_NODE_IDS"
  | "INVALID_FOCUS_TAGS"
  | "INVALID_PROFILE_PRIORITIES"
  | "INVALID_SKILL_SLOTS";

export interface BuildPlanValidationIssue {
  readonly code: BuildPlanValidationErrorCode;
  readonly path: string;
  readonly message: LocalizedText;
}

export type BuildPlanParseResult =
  | {
      readonly ok: true;
      readonly buildPlan: BuildPlan;
    }
  | {
      readonly ok: false;
      readonly issues: readonly BuildPlanValidationIssue[];
    };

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

function normalizeFocusTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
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

export function toggleFocusTag(plan: BuildPlan, rawTag: string): BuildPlan {
  const tag = rawTag.trim();
  if (tag.length === 0) return plan;
  return updateBuildProfile(plan, { toggleTags: [tag] });
}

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
    variants: [],
  };

  return {
    ...plan,
    skillSlots: [...plan.skillSlots, nextSlot],
  };
}

/**
 * Adds one empty slot for each standard `SKILL_ROLES` role that does not yet have a slot.
 */
export function ensureDefaultRoleSlots(
  plan: BuildPlan,
  createSlotId: (role: SkillRole) => string,
): BuildPlan {
  const existingRoles = new Set(plan.skillSlots.map((slot) => slot.role));
  const additions: BuildSkillSlot[] = [];

  for (const role of SKILL_ROLES) {
    if (existingRoles.has(role)) continue;
    additions.push({
      id: createSlotId(role),
      role,
      variants: [],
    });
  }

  if (additions.length === 0) {
    return plan;
  }

  return {
    ...plan,
    skillSlots: [...plan.skillSlots, ...additions],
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

/**
 * Normalizes any legacy `role: "spirit"` slots in a Schema v1 `BuildPlan` into one of
 * the 4 primary `SkillFocus` values (`clear`, `setup`, `payoff`, `utility`), inferring
 * the focus from `skills` when available (or falling back to `"utility"`).
 *
 * Non-legacy slots are preserved unchanged; returns the original `plan` reference if no
 * legacy slots required normalization.
 */
export function normalizeLegacyBuildPlanFocuses(
  plan: BuildPlan,
  skills?: readonly SkillDefinition[] | ReadonlyMap<string, SkillDefinition>,
): BuildPlan {
  const skillsById = skills ? toSkillsMap(skills) : undefined;
  let changed = false;

  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.role !== "spirit") return slot;
    const resolvedSkill =
      slot.skillId && skillsById ? skillsById.get(slot.skillId) : undefined;
    const nextFocus = resolveSkillFocus(slot.role, resolvedSkill);
    changed = true;
    return {
      ...slot,
      role: nextFocus,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Clears the assigned skill and support variants from a slot while keeping the empty slot on the board.
 */
export function clearSkillSlot(plan: BuildPlan, slotId: string): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (slot.skillId === undefined && slot.variants.length === 0) return slot;
    changed = true;
    return {
      id: slot.id,
      role: slot.role,
      variants: [],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

export interface SetSlotActiveSupportsOptions {
  readonly defaultVariantId?: string;
  readonly defaultVariantName?: string;
}

export interface CreateSlotVariantParams {
  readonly id?: string;
  readonly name: string;
  readonly supportIds?: readonly string[];
  readonly socketedSkillIds?: readonly string[];
  readonly activate?: boolean;
}

export interface DuplicateSlotVariantParams {
  readonly id?: string;
  readonly name?: string;
  readonly activate?: boolean;
}

function normalizeSupportIds(supportIds: readonly string[]): string[] {
  const normalizedIds: string[] = [];
  const seen = new Set<string>();
  for (const raw of supportIds) {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    normalizedIds.push(trimmed);
  }
  return normalizedIds;
}

function createUniqueVariantId(
  existingVariants: readonly SupportVariant[],
  preferredId?: string,
): string {
  const baseId = preferredId?.trim() || "variant-1";
  let uniqueId = baseId;
  let suffix = 2;
  while (existingVariants.some((variant) => variant.id === uniqueId)) {
    uniqueId = `${baseId}-${suffix}`;
    suffix += 1;
  }
  return uniqueId;
}

/**
 * Adds a new named support variant to a skill slot (up to `MAX_SUPPORT_VARIANTS`).
 * If the slot had no variants yet or `params.activate` is true, marks the new variant active.
 */
export function createSlotVariant(
  plan: BuildPlan,
  slotId: string,
  params: CreateSlotVariantParams,
): BuildPlan {
  const trimmedName = params.name.trim();
  if (trimmedName.length === 0) return plan;

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (slot.variants.length >= MAX_SUPPORT_VARIANTS) return slot;

    const normalizedSocketedSkillIds = params.socketedSkillIds
      ? normalizeSupportIds(params.socketedSkillIds)
      : [];

    const createdVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        params.id ?? `variant-${slot.variants.length + 1}`,
      ),
      name: trimmedName,
      supportIds: params.supportIds ? normalizeSupportIds(params.supportIds) : [],
      ...(normalizedSocketedSkillIds.length > 0
        ? { socketedSkillIds: normalizedSocketedSkillIds }
        : {}),
    };

    const existingActive = getActiveSupportVariant(slot);
    const nextActiveId =
      params.activate || !existingActive
        ? createdVariant.id
        : existingActive.id;

    changed = true;
    return {
      ...slot,
      activeVariantId: nextActiveId,
      variants: [...slot.variants, createdVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Duplicates an existing support variant within a skill slot (up to `MAX_SUPPORT_VARIANTS`).
 * By default, keeps the slot's current `activeVariantId` unchanged so the user can tweak
 * the duplicate safely before adopting it into the Macro Board.
 */
export function duplicateSlotVariant(
  plan: BuildPlan,
  slotId: string,
  sourceVariantId: string,
  params: DuplicateSlotVariantParams = {},
): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (slot.variants.length >= MAX_SUPPORT_VARIANTS) return slot;

    const source = slot.variants.find((variant) => variant.id === sourceVariantId);
    if (!source) return slot;

    const customName = params.name?.trim();
    const copyName =
      customName && customName.length > 0
        ? customName
        : `${source.name} (${slot.variants.length + 1})`;

    const duplicatedVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        params.id ?? `variant-${slot.variants.length + 1}`,
      ),
      name: copyName,
      supportIds: [...source.supportIds],
      ...(source.socketedSkillIds && source.socketedSkillIds.length > 0
        ? { socketedSkillIds: [...source.socketedSkillIds] }
        : {}),
    };

    const existingActive = getActiveSupportVariant(slot);
    const nextActiveId =
      params.activate || !existingActive
        ? duplicatedVariant.id
        : existingActive.id;

    changed = true;
    return {
      ...slot,
      activeVariantId: nextActiveId,
      variants: [...slot.variants, duplicatedVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Renames an existing support variant on a skill slot. Blank names are ignored.
 */
export function renameSlotVariant(
  plan: BuildPlan,
  slotId: string,
  variantId: string,
  nextName: string,
): BuildPlan {
  const trimmedName = nextName.trim();
  if (trimmedName.length === 0) return plan;

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    const target = slot.variants.find((variant) => variant.id === variantId);
    if (!target || target.name === trimmedName) return slot;

    changed = true;
    return {
      ...slot,
      variants: slot.variants.map((variant) =>
        variant.id === variantId ? { ...variant, name: trimmedName } : variant,
      ),
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Removes a support variant from a skill slot.
 * If the removed variant was active, falls back to the first remaining variant (or `undefined`).
 */
export function deleteSlotVariant(
  plan: BuildPlan,
  slotId: string,
  variantId: string,
): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (!slot.variants.some((variant) => variant.id === variantId)) return slot;

    const remaining = slot.variants.filter((variant) => variant.id !== variantId);
    const nextActiveId =
      slot.activeVariantId === variantId
        ? remaining[0]?.id
        : (slot.activeVariantId ?? remaining[0]?.id);

    changed = true;
    return {
      id: slot.id,
      role: slot.role,
      ...(slot.skillId ? { skillId: slot.skillId } : {}),
      ...(nextActiveId ? { activeVariantId: nextActiveId } : {}),
      variants: remaining,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Marks one of a skill slot's existing support variants as the active variant
 * used by the Macro Board, combo analysis, and build-wide support overview.
 */
export function setSlotActiveVariant(
  plan: BuildPlan,
  slotId: string,
  variantId: string,
): BuildPlan {
  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;
    if (!slot.variants.some((variant) => variant.id === variantId)) return slot;
    if (slot.activeVariantId === variantId) return slot;

    changed = true;
    return {
      ...slot,
      activeVariantId: variantId,
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Updates the support list of a specific variant in a skill slot without
 * changing which variant is active on the Macro Board.
 * If `variantId` is omitted (or the slot has no matching variant yet), creates
 * an initial default variant when `supportIds` is non-empty and marks it active.
 */
export function setSlotVariantSupports(
  plan: BuildPlan,
  slotId: string,
  variantId: string | undefined,
  supportIds: readonly string[],
  options: SetSlotActiveSupportsOptions = {},
): BuildPlan {
  const normalizedIds = normalizeSupportIds(supportIds);

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;

    const targetVariant =
      variantId !== undefined
        ? slot.variants.find((variant) => variant.id === variantId)
        : getActiveSupportVariant(slot);

    if (targetVariant) {
      const sameSupports =
        targetVariant.supportIds.length === normalizedIds.length &&
        targetVariant.supportIds.every((id, index) => id === normalizedIds[index]);
      if (sameSupports) {
        return slot;
      }
      changed = true;
      return {
        ...slot,
        variants: slot.variants.map((variant) =>
          variant.id === targetVariant.id
            ? { ...variant, supportIds: normalizedIds }
            : variant,
        ),
      };
    }

    if (normalizedIds.length === 0) {
      return slot;
    }

    const baseVariantName = options.defaultVariantName?.trim() || "Default";
    const createdVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        options.defaultVariantId ?? "variant-1",
      ),
      name: baseVariantName,
      supportIds: normalizedIds,
    };

    const existingActive = getActiveSupportVariant(slot);
    changed = true;
    return {
      ...slot,
      activeVariantId: existingActive ? existingActive.id : createdVariant.id,
      variants: [...slot.variants, createdVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Updates the active skill IDs socketed inside a Meta skill variant without
 * modifying its regular `supportIds` or changing which variant is active.
 * If no matching variant exists yet and `socketedSkillIds` is non-empty,
 * creates an initial default variant and marks it active.
 */
export function setSlotVariantSocketedSkills(
  plan: BuildPlan,
  slotId: string,
  variantId: string | undefined,
  socketedSkillIds: readonly string[],
  options: SetSlotActiveSupportsOptions = {},
): BuildPlan {
  const normalizedIds = normalizeSupportIds(socketedSkillIds);

  let changed = false;
  const nextSlots = plan.skillSlots.map((slot) => {
    if (slot.id !== slotId) return slot;

    const targetVariant =
      variantId !== undefined
        ? slot.variants.find((variant) => variant.id === variantId)
        : getActiveSupportVariant(slot);

    if (targetVariant) {
      const existingIds = targetVariant.socketedSkillIds ?? [];
      const sameSocketedSkills =
        existingIds.length === normalizedIds.length &&
        existingIds.every((id, index) => id === normalizedIds[index]);
      if (sameSocketedSkills) {
        return slot;
      }
      changed = true;
      return {
        ...slot,
        variants: slot.variants.map((variant) => {
          if (variant.id !== targetVariant.id) return variant;
          const nextVariant: SupportVariant = {
            id: variant.id,
            name: variant.name,
            supportIds: variant.supportIds,
            ...(normalizedIds.length > 0
              ? { socketedSkillIds: normalizedIds }
              : {}),
          };
          return nextVariant;
        }),
      };
    }

    if (normalizedIds.length === 0) {
      return slot;
    }

    const baseVariantName = options.defaultVariantName?.trim() || "Default";
    const createdVariant: SupportVariant = {
      id: createUniqueVariantId(
        slot.variants,
        options.defaultVariantId ?? "variant-1",
      ),
      name: baseVariantName,
      supportIds: [],
      socketedSkillIds: normalizedIds,
    };

    const existingActive = getActiveSupportVariant(slot);
    changed = true;
    return {
      ...slot,
      activeVariantId: existingActive ? existingActive.id : createdVariant.id,
      variants: [...slot.variants, createdVariant],
    };
  });

  return changed ? { ...plan, skillSlots: nextSlots } : plan;
}

/**
 * Updates the active skill IDs socketed inside the active variant of a Meta skill slot.
 */
export function setSlotActiveSocketedSkills(
  plan: BuildPlan,
  slotId: string,
  socketedSkillIds: readonly string[],
  options: SetSlotActiveSupportsOptions = {},
): BuildPlan {
  const slot = plan.skillSlots.find((candidate) => candidate.id === slotId);
  const activeVariant = slot ? getActiveSupportVariant(slot) : undefined;
  return setSlotVariantSocketedSkills(
    plan,
    slotId,
    activeVariant?.id,
    socketedSkillIds,
    options,
  );
}

/**
 * Updates the support list of the active variant for a skill slot.
 * If the slot has no variants yet and `supportIds` is non-empty, creates an
 * initial default variant and marks it active.
 */
export function setSlotActiveSupports(
  plan: BuildPlan,
  slotId: string,
  supportIds: readonly string[],
  options: SetSlotActiveSupportsOptions = {},
): BuildPlan {
  const slot = plan.skillSlots.find((candidate) => candidate.id === slotId);
  const activeVariant = slot ? getActiveSupportVariant(slot) : undefined;
  return setSlotVariantSupports(
    plan,
    slotId,
    activeVariant?.id,
    supportIds,
    options,
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function validateSkillSlots(
  rawSlots: unknown,
  issues: BuildPlanValidationIssue[],
): BuildSkillSlot[] {
  if (!Array.isArray(rawSlots)) {
    issues.push({
      code: "INVALID_SKILL_SLOTS",
      path: "skillSlots",
      message: {
        en: "Field 'skillSlots' must be an array.",
        de: "Das Feld 'skillSlots' muss ein Array sein.",
      },
    });
    return [];
  }

  const normalizedSlots: BuildSkillSlot[] = [];

  for (let i = 0; i < rawSlots.length; i += 1) {
    const rawSlot = rawSlots[i];
    const slotPath = `skillSlots[${i}]`;

    if (!isPlainObject(rawSlot)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: slotPath,
        message: {
          en: `Skill slot #${i + 1} must be an object.`,
          de: `Skill-Slot #${i + 1} muss ein Objekt sein.`,
        },
      });
      continue;
    }

    if (!isNonEmptyString(rawSlot.id)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.id`,
        message: {
          en: `Skill slot #${i + 1} is missing a valid 'id'.`,
          de: `Skill-Slot #${i + 1} hat keine gültige 'id'.`,
        },
      });
      continue;
    }

    if (typeof rawSlot.role !== "string" || !SKILL_ROLE_SET.has(rawSlot.role)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.role`,
        message: {
          en: `Skill slot #${i + 1} has an unknown role '${String(rawSlot.role)}'.`,
          de: `Skill-Slot #${i + 1} hat eine unbekannte Rolle '${String(rawSlot.role)}'.`,
        },
      });
      continue;
    }

    if (rawSlot.skillId !== undefined && typeof rawSlot.skillId !== "string") {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.skillId`,
        message: {
          en: `Skill slot #${i + 1} has an invalid 'skillId'.`,
          de: `Skill-Slot #${i + 1} hat eine ungültige 'skillId'.`,
        },
      });
      continue;
    }

    if (
      rawSlot.activeVariantId !== undefined &&
      typeof rawSlot.activeVariantId !== "string"
    ) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.activeVariantId`,
        message: {
          en: `Skill slot #${i + 1} has an invalid 'activeVariantId'.`,
          de: `Skill-Slot #${i + 1} hat eine ungültige 'activeVariantId'.`,
        },
      });
      continue;
    }

    if (!Array.isArray(rawSlot.variants)) {
      issues.push({
        code: "INVALID_SKILL_SLOTS",
        path: `${slotPath}.variants`,
        message: {
          en: `Skill slot #${i + 1} must contain a 'variants' array.`,
          de: `Skill-Slot #${i + 1} muss ein 'variants'-Array enthalten.`,
        },
      });
      continue;
    }

    const normalizedVariants: SupportVariant[] = [];
    let variantsValid = true;

    for (let j = 0; j < rawSlot.variants.length; j += 1) {
      const rawVariant = rawSlot.variants[j];
      const variantPath = `${slotPath}.variants[${j}]`;

      const rawSocketedSkillIds = rawVariant.socketedSkillIds;
      const hasValidSocketedSkillIds =
        rawSocketedSkillIds === undefined ||
        (Array.isArray(rawSocketedSkillIds) &&
          rawSocketedSkillIds.every((id) => isNonEmptyString(id)));

      if (
        !isPlainObject(rawVariant) ||
        !isNonEmptyString(rawVariant.id) ||
        typeof rawVariant.name !== "string" ||
        !Array.isArray(rawVariant.supportIds) ||
        !rawVariant.supportIds.every((id) => isNonEmptyString(id)) ||
        !hasValidSocketedSkillIds
      ) {
        issues.push({
          code: "INVALID_SKILL_SLOTS",
          path: variantPath,
          message: {
            en: `Support variant #${j + 1} in skill slot #${i + 1} is invalid.`,
            de: `Support-Variante #${j + 1} in Skill-Slot #${i + 1} ist ungültig.`,
          },
        });
        variantsValid = false;
        continue;
      }

      const normalizedSocketedSkillIds =
        Array.isArray(rawSocketedSkillIds) && rawSocketedSkillIds.length > 0
          ? normalizeSupportIds(rawSocketedSkillIds as string[])
          : [];

      normalizedVariants.push({
        id: rawVariant.id.trim(),
        name: rawVariant.name.trim(),
        supportIds: rawVariant.supportIds.map((id) => (id as string).trim()),
        ...(normalizedSocketedSkillIds.length > 0
          ? { socketedSkillIds: normalizedSocketedSkillIds }
          : {}),
      });
    }

    if (!variantsValid) continue;

    const trimmedSkillId = rawSlot.skillId?.trim();
    const trimmedActiveVariantId = rawSlot.activeVariantId?.trim();

    normalizedSlots.push({
      id: rawSlot.id.trim(),
      role: rawSlot.role as SkillRole,
      ...(trimmedSkillId ? { skillId: trimmedSkillId } : {}),
      ...(trimmedActiveVariantId
        ? { activeVariantId: trimmedActiveVariantId }
        : {}),
      variants: normalizedVariants,
    });
  }

  return normalizedSlots;
}

/**
 * Validates an unknown parsed JSON value against the BuildPlan schema (v1).
 * Returns either a normalized `BuildPlan` or structured, localized validation issues.
 */
export function validateBuildPlan(input: unknown): BuildPlanParseResult {
  if (!isPlainObject(input)) {
    return {
      ok: false,
      issues: [
        {
          code: "NOT_AN_OBJECT",
          path: "$",
          message: {
            en: "Build JSON must be an object.",
            de: "Das Build-JSON muss ein Objekt sein.",
          },
        },
      ],
    };
  }

  const issues: BuildPlanValidationIssue[] = [];

  if (input.schemaVersion !== BUILD_PLAN_SCHEMA_VERSION) {
    issues.push({
      code: "UNSUPPORTED_SCHEMA_VERSION",
      path: "schemaVersion",
      message: {
        en: `Unsupported or missing 'schemaVersion' (expected ${BUILD_PLAN_SCHEMA_VERSION}, got ${String(input.schemaVersion)}).`,
        de: `Nicht unterstützte oder fehlende 'schemaVersion' (erwartet ${BUILD_PLAN_SCHEMA_VERSION}, erhalten ${String(input.schemaVersion)}).`,
      },
    });
  }

  const id = isNonEmptyString(input.id) ? input.id.trim() : "";
  if (id.length === 0) {
    issues.push({
      code: "INVALID_ID",
      path: "id",
      message: {
        en: "Build is missing a valid non-empty 'id'.",
        de: "Dem Build fehlt eine gültige, nicht-leere 'id'.",
      },
    });
  }

  let metaName = "";
  let metaClassName = "";
  let metaAscendancyName: string | undefined;
  let metaLevel: number | undefined;
  let metaImportedNodeIds: number[] = [];

  if (!isPlainObject(input.meta)) {
    issues.push({
      code: "INVALID_META",
      path: "meta",
      message: {
        en: "Build is missing the 'meta' section.",
        de: "Dem Build fehlt der Abschnitt 'meta'.",
      },
    });
  } else {
    const rawMeta = input.meta;

    if (!isNonEmptyString(rawMeta.name)) {
      issues.push({
        code: "INVALID_NAME",
        path: "meta.name",
        message: {
          en: "Build name ('meta.name') must be a non-empty string.",
          de: "Der Build-Name ('meta.name') darf nicht leer sein.",
        },
      });
    } else {
      metaName = rawMeta.name.trim();
    }

    if (!isNonEmptyString(rawMeta.className)) {
      issues.push({
        code: "INVALID_CLASS_NAME",
        path: "meta.className",
        message: {
          en: "Character class ('meta.className') must be a non-empty string.",
          de: "Die Charakterklasse ('meta.className') darf nicht leer sein.",
        },
      });
    } else {
      metaClassName = rawMeta.className.trim();
    }

    if (rawMeta.ascendancyName !== undefined) {
      if (typeof rawMeta.ascendancyName !== "string") {
        issues.push({
          code: "INVALID_ASCENDANCY_NAME",
          path: "meta.ascendancyName",
          message: {
            en: "Ascendancy ('meta.ascendancyName') must be a string when provided.",
            de: "Die Ascendancy ('meta.ascendancyName') muss ein Text sein.",
          },
        });
      } else {
        const trimmed = rawMeta.ascendancyName.trim();
        metaAscendancyName = trimmed.length > 0 ? trimmed : undefined;
      }
    }

    if (rawMeta.level !== undefined) {
      if (
        typeof rawMeta.level !== "number" ||
        !Number.isInteger(rawMeta.level) ||
        rawMeta.level < 1 ||
        rawMeta.level > 100
      ) {
        issues.push({
          code: "INVALID_LEVEL",
          path: "meta.level",
          message: {
            en: "Level ('meta.level') must be an integer between 1 and 100.",
            de: "Das Level ('meta.level') muss eine ganze Zahl zwischen 1 und 100 sein.",
          },
        });
      } else {
        metaLevel = rawMeta.level;
      }
    }

    if (
      !Array.isArray(rawMeta.importedNodeIds) ||
      !rawMeta.importedNodeIds.every((nodeId) => isNonNegativeInteger(nodeId))
    ) {
      issues.push({
        code: "INVALID_IMPORTED_NODE_IDS",
        path: "meta.importedNodeIds",
        message: {
          en: "Field 'meta.importedNodeIds' must be an array of non-negative integers.",
          de: "Das Feld 'meta.importedNodeIds' muss ein Array aus nicht-negativen Ganzzahlen sein.",
        },
      });
    } else {
      metaImportedNodeIds = [...rawMeta.importedNodeIds];
    }
  }

  let focusTags: string[] = [];
  if (
    !Array.isArray(input.focusTags) ||
    !input.focusTags.every((tag) => isNonEmptyString(tag))
  ) {
    issues.push({
      code: "INVALID_FOCUS_TAGS",
      path: "focusTags",
      message: {
        en: "Field 'focusTags' must be an array of non-empty strings.",
        de: "Das Feld 'focusTags' muss ein Array aus nicht-leeren Texten sein.",
      },
    });
  } else {
    focusTags = normalizeFocusTags(input.focusTags as string[]);
  }

  let profilePriorities: BuildProfilePriorities | undefined;
  if (input.profilePriorities !== undefined) {
    if (!isPlainObject(input.profilePriorities)) {
      issues.push({
        code: "INVALID_PROFILE_PRIORITIES",
        path: "profilePriorities",
        message: {
          en: "Field 'profilePriorities' must be an object when provided.",
          de: "Das Feld 'profilePriorities' muss ein Objekt sein, wenn es angegeben ist.",
        },
      });
    } else {
      const rawPriorities = input.profilePriorities;
      let prioritiesStructurallyValid = true;

      if (
        rawPriorities.primaryIdentity !== undefined &&
        typeof rawPriorities.primaryIdentity !== "string"
      ) {
        issues.push({
          code: "INVALID_PROFILE_PRIORITIES",
          path: "profilePriorities.primaryIdentity",
          message: {
            en: "Field 'profilePriorities.primaryIdentity' must be a string when provided.",
            de: "Das Feld 'profilePriorities.primaryIdentity' muss ein Text sein.",
          },
        });
        prioritiesStructurallyValid = false;
      }

      if (
        rawPriorities.primaryDamage !== undefined &&
        typeof rawPriorities.primaryDamage !== "string"
      ) {
        issues.push({
          code: "INVALID_PROFILE_PRIORITIES",
          path: "profilePriorities.primaryDamage",
          message: {
            en: "Field 'profilePriorities.primaryDamage' must be a string when provided.",
            de: "Das Feld 'profilePriorities.primaryDamage' muss ein Text sein.",
          },
        });
        prioritiesStructurallyValid = false;
      }

      if (prioritiesStructurallyValid) {
        // Stale, unselected, or wrong-group priority references are cleaned on import.
        profilePriorities = sanitizeBuildProfilePriorities(focusTags, {
          ...(typeof rawPriorities.primaryIdentity === "string"
            ? { primaryIdentity: rawPriorities.primaryIdentity }
            : {}),
          ...(typeof rawPriorities.primaryDamage === "string"
            ? { primaryDamage: rawPriorities.primaryDamage }
            : {}),
        });
      }
    }
  }

  const skillSlots = validateSkillSlots(input.skillSlots, issues);

  if (issues.length > 0) {
    return {
      ok: false,
      issues,
    };
  }

  return {
    ok: true,
    buildPlan: {
      schemaVersion: BUILD_PLAN_SCHEMA_VERSION,
      id,
      meta: {
        name: metaName,
        className: metaClassName,
        ...(metaAscendancyName ? { ascendancyName: metaAscendancyName } : {}),
        ...(metaLevel !== undefined ? { level: metaLevel } : {}),
        importedNodeIds: metaImportedNodeIds,
      },
      focusTags,
      ...(profilePriorities ? { profilePriorities } : {}),
      skillSlots,
    },
  };
}

export function parseBuildPlanJson(rawJson: string): BuildPlanParseResult {
  if (rawJson.trim().length === 0) {
    return {
      ok: false,
      issues: [
        {
          code: "INVALID_JSON",
          path: "$",
          message: {
            en: "Input is empty. Please paste or upload a valid Build JSON file.",
            de: "Die Eingabe ist leer. Bitte füge ein gültiges Build-JSON ein oder lade eine Datei hoch.",
          },
        },
      ],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      issues: [
        {
          code: "INVALID_JSON",
          path: "$",
          message: {
            en: "Invalid JSON syntax. Please check the file or pasted text.",
            de: "Ungültige JSON-Syntax. Bitte prüfe die Datei oder den eingefügten Text.",
          },
        },
      ],
    };
  }

  return validateBuildPlan(parsed);
}

export function serializeBuildPlanJson(plan: BuildPlan): string {
  return JSON.stringify(plan, null, 2);
}
