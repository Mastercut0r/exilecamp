import type { BuildProfilePriorities, ProfileSection } from "./focus-tags.js";
import type { LocalizedText } from "./i18n.js";
import {
  SKILL_FOCUSES,
  type SkillBoardCategory,
  type SkillFocus,
  type SkillFocusInferenceInput,
} from "./skill-categorization.js";

export const BUILD_PLAN_SCHEMA_VERSION = 1 as const;
export const MAX_SUPPORT_VARIANTS = 3 as const;
export const MIN_SUPPORT_SOCKETS = 2 as const;
export const MAX_SUPPORT_SOCKETS = 5 as const;
export const DEFAULT_SUPPORT_SOCKETS = 5 as const;
export const MIN_PASSIVE_POINT_LIMIT = 1 as const;
export const MAX_PASSIVE_POINT_LIMIT = 200 as const;

export const SKILL_ROLES = [...SKILL_FOCUSES, "spirit"] as const;
export type SkillRole = (typeof SKILL_ROLES)[number];

export const SKILL_ROLE_SET: ReadonlySet<string> = new Set(SKILL_ROLES);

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
  /**
   * The skill was taken over from an ascendancy node. Stays when that node leaves the plan, so that
   * the planner can point it out. Omitted otherwise.
   */
  readonly grantedByAscendancy?: true;
  /**
   * Configured support socket limit for this skill gem (2–5, PoE 2 Jeweller's Orb progression).
   * Omitted when unset (defaults to `DEFAULT_SUPPORT_SOCKETS` = 5 for Schema v1 backwards compatibility).
   */
  readonly socketLimit?: number;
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
  /** See `BuildSkillSlot.grantedByAscendancy`. */
  readonly grantedByAscendancy?: true;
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

export type PassiveMarkPriority = "must" | "nice";

export interface PassiveMark {
  readonly nodeId: number;
  readonly priority: PassiveMarkPriority;
}

export interface PassivePlan {
  /** Marked passive nodes, sorted by `nodeId`, each ID at most once. */
  readonly marks: readonly PassiveMark[];
  /** Simulated passive points (integer 1–200). Omitted when there is no limit. */
  readonly pointLimit?: number;
}

export interface AscendancyPick {
  readonly nodeId: number;
  /** Chosen option (`PassiveChoice.id`) of a node with `choices`. */
  readonly choiceId?: number;
}

export interface AscendancyPlan {
  /** Planned ascendancy nodes in the order of allocation, each node at most once. */
  readonly picks: readonly AscendancyPick[];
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
  /**
   * Marked passives and optional point limit (Schema v1 backwards-compatible).
   * Omitted when empty. The route itself is always derived and never stored.
   */
  readonly passivePlan?: PassivePlan;
  /**
   * Planned ascendancy nodes (Schema v1 backwards-compatible). Omitted when empty. Paths and costs
   * are derived (`planAscendancyPoints`). Can hold nodes of another ascendancy than the chosen one.
   */
  readonly ascendancyPlan?: AscendancyPlan;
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
  | "INVALID_SKILL_SLOTS"
  | "INVALID_PASSIVE_PLAN"
  | "INVALID_ASCENDANCY_PLAN";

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
 * Resolves the effective support socket limit (2–5) for a skill slot,
 * falling back to `DEFAULT_SUPPORT_SOCKETS` (5) when unset or out of range.
 */
export function resolveSlotSocketLimit(
  slot: Pick<BuildSkillSlot, "socketLimit">,
): number {
  const value = slot.socketLimit;
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_SUPPORT_SOCKETS &&
    value <= MAX_SUPPORT_SOCKETS
  ) {
    return value;
  }
  return DEFAULT_SUPPORT_SOCKETS;
}

export function normalizeFocusTags(tags: readonly string[]): string[] {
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

export function normalizeSupportIds(supportIds: readonly string[]): string[] {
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
