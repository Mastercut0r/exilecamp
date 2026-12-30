import type {
  SecondarySkillDefinition,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";

export const RPN_OPERATORS = ["AND", "OR", "NOT"] as const;
export type RpnOperator = (typeof RPN_OPERATORS)[number];

/**
 * `secondarySkills` are further active skills of the same gem. Pass the whole
 * skill where available, otherwise only its main effect is checked.
 */
export type SkillCompatibilityInput = Pick<SkillDefinition, "skillTypes"> & {
  readonly secondarySkills?: readonly Pick<
    SecondarySkillDefinition,
    "effectId" | "skillTypes"
  >[];
  readonly metaSocketRules?: SkillDefinition["metaSocketRules"];
};

export type SupportCompatibilityInput = Pick<
  SupportDefinition,
  | "id"
  | "gemFamily"
  | "requireSkillTypes"
  | "excludeSkillTypes"
  | "addSkillTypes"
>;

export type SupportIncompatibilityReason =
  | "missingRequiredSkillType"
  | "excludedSkillType"
  | "duplicateGemFamily"
  | "alreadySocketed"
  | "breaksSocketedSupport";

export interface SupportCompatibilityResult {
  readonly compatible: boolean;
  readonly reasons: readonly SupportIncompatibilityReason[];
  readonly conflictingSupportIds: readonly string[];
}

export interface SupportSetupIssue {
  readonly supportId: string;
  readonly reasons: readonly SupportIncompatibilityReason[];
  readonly conflictingSupportIds: readonly string[];
}

export interface SupportSetupValidationResult {
  readonly valid: boolean;
  readonly issues: readonly SupportSetupIssue[];
}

export type LineageFilterMode = "include" | "exclude" | "only";

export interface SupportFilterOptions {
  /** Controls Lineage support inclusion. Defaults to `"include"`. */
  readonly lineage?: LineageFilterMode;
  /** Minimum support tier (inclusive, e.g. 1..5). */
  readonly minTier?: number;
  /** Maximum support tier (inclusive, e.g. 1..5). */
  readonly maxTier?: number;
  /** Explicit allow-list of tiers (e.g. `[1, 2]`). */
  readonly tiers?: readonly number[];
  /**
   * Controls whether supports without an explicit tier in PoB2 data (`tier === 0`)
   * pass active tier filters.
   *
   * - For `minTier`/`maxTier` filters, defaults to `true` so regular untiered supports
   *   (e.g. Armour Break, Ruthless) remain visible while Lineage supports are controlled
   *   independently via `lineage`.
   * - For an explicit `tiers` list, defaults to `false` unless `0` is in `tiers` or
   *   `includeUntiered: true` is explicitly passed.
   */
  readonly includeUntiered?: boolean;
}

export interface CompatibleSupportsQuery extends SupportFilterOptions {
  /** Supports already socketed into the skill. */
  readonly socketedSupports?: readonly SupportCompatibilityInput[];
  /**
   * When `true` (default), excludes supports that conflict with `socketedSupports`
   * (same `gemFamily`, already socketed, or `addSkillTypes` incompatibility).
   * When `false`, evaluates each support against the skill alone while still
   * marking `socketedSupportId` on grouped families.
   */
  readonly respectSocketedSupports?: boolean;
}

export interface SupportFamilyGroup {
  readonly gemFamily: string;
  /** Compatible supports in this family, deterministically ordered. */
  readonly supports: readonly SupportDefinition[];
  /** True if every support in this group is a Lineage support. */
  readonly isLineageOnly: boolean;
  /** True if at least one support in this group is a Lineage support. */
  readonly hasLineage: boolean;
  /** ID of the currently socketed support belonging to this family, if any. */
  readonly socketedSupportId?: string;
}

function toSkillTypeSet(
  skillTypes: ReadonlySet<string> | readonly string[],
): ReadonlySet<string> {
  return skillTypes instanceof Set ? skillTypes : new Set(skillTypes);
}

/**
 * Evaluates a PoB2 postfix (RPN) skill type expression (`AND`, `OR`, `NOT`)
 * against a set of active skill types.
 *
 * Follows PoB2's exact semantics:
 * - An empty expression returns `emptyResult` (`true` for `requireSkillTypes`,
 *   `false` for `excludeSkillTypes`).
 * - Multiple values remaining on the stack at the end are combined with an
 *   implicit `OR` (i.e. matches if at least one remaining entry is `true`).
 */
export function evaluateSkillTypeRpn(
  expression: readonly string[],
  skillTypes: ReadonlySet<string> | readonly string[],
  emptyResult: boolean,
): boolean {
  if (expression.length === 0) {
    return emptyResult;
  }

  const typeSet = toSkillTypeSet(skillTypes);
  const stack: boolean[] = [];

  for (const token of expression) {
    if (token === "NOT") {
      const operand = stack.pop() ?? false;
      stack.push(!operand);
    } else if (token === "AND") {
      const right = stack.pop() ?? false;
      const left = stack.pop() ?? false;
      stack.push(left && right);
    } else if (token === "OR") {
      const right = stack.pop() ?? false;
      const left = stack.pop() ?? false;
      stack.push(left || right);
    } else {
      stack.push(typeSet.has(token));
    }
  }

  return stack.some(Boolean);
}

/**
 * Returns `true` if `skillTypes` satisfies a support's `requireSkillTypes` RPN expression.
 * An empty `requireSkillTypes` list matches any skill.
 */
export function matchesRequireSkillTypes(
  requireSkillTypes: readonly string[],
  skillTypes: ReadonlySet<string> | readonly string[],
): boolean {
  return evaluateSkillTypeRpn(requireSkillTypes, skillTypes, true);
}

/**
 * Returns `true` if `skillTypes` triggers a support's `excludeSkillTypes` RPN expression.
 * An empty `excludeSkillTypes` list excludes no skill.
 */
export function matchesExcludeSkillTypes(
  excludeSkillTypes: readonly string[],
  skillTypes: ReadonlySet<string> | readonly string[],
): boolean {
  return evaluateSkillTypeRpn(excludeSkillTypes, skillTypes, false);
}

function matchesSupportRpn(
  support: Pick<SupportDefinition, "requireSkillTypes" | "excludeSkillTypes">,
  effectiveSkillTypes: ReadonlySet<string>,
): boolean {
  return (
    matchesRequireSkillTypes(support.requireSkillTypes, effectiveSkillTypes) &&
    !matchesExcludeSkillTypes(support.excludeSkillTypes, effectiveSkillTypes)
  );
}

/** One granted active skill of a gem. `effectId` is absent for the main skill. */
interface GrantedEffect {
  readonly effectId?: string;
  readonly skillTypes: readonly string[];
}

/**
 * Secondary skills of a gem that supports can apply to. Always empty for Meta
 * skills: they keep their own socket rules, so only their main skill counts.
 */
export function getSupportableSecondarySkills(
  skill: SkillCompatibilityInput,
): NonNullable<SkillCompatibilityInput["secondarySkills"]> {
  return skill.metaSocketRules ? [] : (skill.secondarySkills ?? []);
}

/** All active skills of a gem that supports can apply to, main skill first. */
function getSupportableEffects(
  skill: SkillCompatibilityInput,
): readonly [GrantedEffect, ...GrantedEffect[]] {
  return [{ skillTypes: skill.skillTypes }, ...getSupportableSecondarySkills(skill)];
}

/**
 * `skillTypes` of one effect plus the `addSkillTypes` of socketed supports.
 *
 * With several effects, a support adds its types only to the effects it can
 * support (PoB2). Added types can make further supports match, hence the loop.
 * A gem's only effect receives all of them: its supports either match it or a
 * skill in its Meta sockets.
 */
function getEffectSkillTypes(
  effect: GrantedEffect,
  supports: readonly SupportCompatibilityInput[],
  isOnlyEffect: boolean,
): ReadonlySet<string> {
  const types = new Set<string>(effect.skillTypes);
  let pending = supports.filter((support) => support.addSkillTypes.length > 0);
  for (;;) {
    const applied = isOnlyEffect
      ? pending
      : pending.filter((support) => matchesSupportRpn(support, types));
    if (applied.length === 0) {
      return types;
    }
    for (const support of applied) {
      for (const addedType of support.addSkillTypes) {
        types.add(addedType);
      }
    }
    pending = pending.filter((support) => !applied.includes(support));
  }
}

export interface SupportedSkillEffects {
  readonly main: boolean;
  /** Supported secondary skills in gem order. */
  readonly secondaryEffectIds: readonly string[];
}

/**
 * The single decision on which active skills of a gem `candidate` supports next
 * to `otherSupports`. Every compatibility check in the app derives from it.
 */
export function getSupportedSkillEffects(
  skill: SkillCompatibilityInput,
  candidate: SupportCompatibilityInput,
  otherSupports: readonly SupportCompatibilityInput[] = [],
): SupportedSkillEffects {
  const effects = getSupportableEffects(skill);
  const matches = effects.filter((effect) =>
    matchesSupportRpn(
      candidate,
      getEffectSkillTypes(effect, otherSupports, effects.length === 1),
    ),
  );
  return {
    main: matches.includes(effects[0]),
    secondaryEffectIds: matches.flatMap((effect) =>
      effect.effectId !== undefined ? [effect.effectId] : [],
    ),
  };
}

function supportsAnyEffect(effects: SupportedSkillEffects): boolean {
  return effects.main || effects.secondaryEffectIds.length > 0;
}

/**
 * Explains a support that matches no effect. Refers to an effect it would match
 * without the other supports, otherwise to the main skill.
 */
function explainSkillTypeMismatch(
  skill: SkillCompatibilityInput,
  candidate: SupportCompatibilityInput,
  otherSupports: readonly SupportCompatibilityInput[],
): {
  readonly reasons: readonly SupportIncompatibilityReason[];
  /** Supports whose `addSkillTypes` trigger the exclusion on their own. */
  readonly excludingSupportIds: readonly string[];
} {
  const effects = getSupportableEffects(skill);
  const isOnlyEffect = effects.length === 1;
  const effect =
    effects.find((entry) =>
      matchesSupportRpn(candidate, new Set(entry.skillTypes)),
    ) ?? effects[0];
  const types = getEffectSkillTypes(effect, otherSupports, isOnlyEffect);
  const reasons: SupportIncompatibilityReason[] = [];

  if (!matchesRequireSkillTypes(candidate.requireSkillTypes, types)) {
    reasons.push("missingRequiredSkillType");
  }
  if (!matchesExcludeSkillTypes(candidate.excludeSkillTypes, types)) {
    return { reasons, excludingSupportIds: [] };
  }
  reasons.push("excludedSkillType");
  if (matchesExcludeSkillTypes(candidate.excludeSkillTypes, effect.skillTypes)) {
    return { reasons, excludingSupportIds: [] };
  }
  return {
    reasons,
    excludingSupportIds: otherSupports
      .filter(
        (other) =>
          other.addSkillTypes.length > 0 &&
          matchesExcludeSkillTypes(
            candidate.excludeSkillTypes,
            getEffectSkillTypes(effect, [other], isOnlyEffect),
          ),
      )
      .map((other) => other.id),
  };
}

/**
 * Evaluates whether `candidate` can be socketed onto `skill` alongside
 * `socketedSupports`, checking:
 * 1. Already-socketed identity & `gemFamily` mutual exclusivity
 * 2. RPN rules against the main skill and each secondary skill, one match is enough
 * 3. Symmetric conflict check: whether `candidate.addSkillTypes` would leave an
 *    already-socketed support without any skill to support
 */
export function checkSupportCompatibility(
  skill: SkillCompatibilityInput,
  candidate: SupportCompatibilityInput,
  socketedSupports: readonly SupportCompatibilityInput[] = [],
): SupportCompatibilityResult {
  const reasons: SupportIncompatibilityReason[] = [];
  const conflictingIds = new Set<string>();

  const isAlreadySocketed = socketedSupports.some(
    (support) => support.id === candidate.id,
  );
  if (isAlreadySocketed) {
    reasons.push("alreadySocketed");
  }

  const otherSocketed = socketedSupports.filter(
    (support) => support.id !== candidate.id,
  );

  if (candidate.gemFamily.length > 0) {
    for (const existing of otherSocketed) {
      if (existing.gemFamily === candidate.gemFamily) {
        if (!reasons.includes("duplicateGemFamily")) {
          reasons.push("duplicateGemFamily");
        }
        conflictingIds.add(existing.id);
      }
    }
  }

  if (
    !supportsAnyEffect(getSupportedSkillEffects(skill, candidate, otherSocketed))
  ) {
    reasons.push(
      ...explainSkillTypeMismatch(skill, candidate, otherSocketed).reasons,
    );
  }

  if (candidate.addSkillTypes.length > 0) {
    for (const existing of otherSocketed) {
      const othersWithoutExisting = otherSocketed.filter(
        (support) => support.id !== existing.id,
      );
      const validBefore = supportsAnyEffect(
        getSupportedSkillEffects(skill, existing, othersWithoutExisting),
      );
      const validAfter = supportsAnyEffect(
        getSupportedSkillEffects(skill, existing, [
          ...othersWithoutExisting,
          candidate,
        ]),
      );

      if (validBefore && !validAfter) {
        if (!reasons.includes("breaksSocketedSupport")) {
          reasons.push("breaksSocketedSupport");
        }
        conflictingIds.add(existing.id);
      }
    }
  }

  return {
    compatible: reasons.length === 0,
    reasons,
    conflictingSupportIds: [...conflictingIds],
  };
}

/**
 * Convenience boolean wrapper around `checkSupportCompatibility`.
 */
export function isSupportCompatible(
  skill: SkillCompatibilityInput,
  candidate: SupportCompatibilityInput,
  socketedSupports: readonly SupportCompatibilityInput[] = [],
): boolean {
  return checkSupportCompatibility(skill, candidate, socketedSupports).compatible;
}

/**
 * Validates an entire set of supports socketed together on a skill.
 * Checks each support against the skill plus all other supports in the set,
 * as well as duplicate support IDs and duplicate `gemFamily` memberships.
 */
export function validateSupportSetup(
  skill: SkillCompatibilityInput,
  supports: readonly SupportCompatibilityInput[],
): SupportSetupValidationResult {
  const issues: SupportSetupIssue[] = [];

  for (let index = 0; index < supports.length; index++) {
    const current = supports[index];
    if (!current) {
      continue;
    }

    const reasons: SupportIncompatibilityReason[] = [];
    const conflictingIds = new Set<string>();
    const otherSupports: SupportCompatibilityInput[] = [];

    for (let otherIndex = 0; otherIndex < supports.length; otherIndex++) {
      if (otherIndex === index) {
        continue;
      }
      const other = supports[otherIndex];
      if (!other) {
        continue;
      }

      if (other.id === current.id) {
        if (!reasons.includes("alreadySocketed")) {
          reasons.push("alreadySocketed");
        }
        conflictingIds.add(other.id);
        continue;
      }

      if (
        current.gemFamily.length > 0 &&
        other.gemFamily === current.gemFamily
      ) {
        if (!reasons.includes("duplicateGemFamily")) {
          reasons.push("duplicateGemFamily");
        }
        conflictingIds.add(other.id);
      }

      otherSupports.push(other);
    }

    if (
      !supportsAnyEffect(getSupportedSkillEffects(skill, current, otherSupports))
    ) {
      const mismatch = explainSkillTypeMismatch(skill, current, otherSupports);
      reasons.push(...mismatch.reasons);
      for (const id of mismatch.excludingSupportIds) {
        conflictingIds.add(id);
      }
    }

    if (reasons.length > 0) {
      issues.push({
        supportId: current.id,
        reasons,
        conflictingSupportIds: [...conflictingIds],
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Evaluates optional `isLineage` and `tier` filters against a support gem.
 */
export function matchesSupportFilter(
  support: Pick<SupportDefinition, "isLineage" | "tier">,
  filter: SupportFilterOptions = {},
): boolean {
  const lineageMode = filter.lineage ?? "include";
  if (lineageMode === "exclude" && support.isLineage) {
    return false;
  }
  if (lineageMode === "only" && !support.isLineage) {
    return false;
  }

  const hasTierConstraint =
    filter.tiers !== undefined ||
    filter.minTier !== undefined ||
    filter.maxTier !== undefined;

  if (!hasTierConstraint) {
    return true;
  }

  if (support.tier === 0) {
    if (filter.tiers !== undefined) {
      if (filter.tiers.includes(0)) {
        return true;
      }
      return filter.includeUntiered === true;
    }

    const includeUntiered = filter.includeUntiered ?? true;
    return includeUntiered;
  }

  if (filter.tiers !== undefined && !filter.tiers.includes(support.tier)) {
    return false;
  }
  if (filter.minTier !== undefined && support.tier < filter.minTier) {
    return false;
  }
  if (filter.maxTier !== undefined && support.tier > filter.maxTier) {
    return false;
  }

  return true;
}

const ROMAN_SUFFIX_RANK: Readonly<Record<string, number>> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
};

function splitRomanSuffix(name: string): { base: string; rank: number } {
  const match = /^(.*)\s+(I|II|III|IV|V)$/.exec(name);
  if (!match) {
    return { base: name, rank: 0 };
  }
  const base = match[1] ?? name;
  const numeral = match[2] ?? "";
  return { base, rank: ROMAN_SUFFIX_RANK[numeral] ?? 0 };
}

function compareSupportsWithinFamily(
  a: SupportDefinition,
  b: SupportDefinition,
): number {
  if (a.isLineage !== b.isLineage) {
    return a.isLineage ? 1 : -1;
  }

  const aHasTier = a.tier > 0;
  const bHasTier = b.tier > 0;
  if (aHasTier !== bHasTier) {
    return aHasTier ? -1 : 1;
  }
  if (a.tier !== b.tier) {
    return a.tier - b.tier;
  }

  const aParts = splitRomanSuffix(a.name);
  const bParts = splitRomanSuffix(b.name);
  if (aParts.base === bParts.base && aParts.rank !== bParts.rank) {
    return aParts.rank - bParts.rank;
  }

  const nameCmp = a.name.localeCompare(b.name, "en");
  if (nameCmp !== 0) {
    return nameCmp;
  }

  return a.id.localeCompare(b.id, "en");
}

/**
 * Returns all supports compatible with `skill` (and optionally `socketedSupports`),
 * filtered by `lineage` and `tier` criteria, in deterministic order.
 */
export function getCompatibleSupports(
  skill: SkillCompatibilityInput,
  allSupports: readonly SupportDefinition[],
  query: CompatibleSupportsQuery = {},
): readonly SupportDefinition[] {
  const socketedSupports = query.socketedSupports ?? [];
  const respectSocketed = query.respectSocketedSupports ?? true;
  const contextSupports = respectSocketed ? socketedSupports : [];

  return allSupports
    .filter(
      (support) =>
        matchesSupportFilter(support, query) &&
        isSupportCompatible(skill, support, contextSupports),
    )
    .sort((a, b) => {
      const familyCmp = a.gemFamily.localeCompare(b.gemFamily, "en");
      if (familyCmp !== 0) {
        return familyCmp;
      }
      return compareSupportsWithinFamily(a, b);
    });
}

/**
 * Groups supports deterministically by `gemFamily`, sorting members within each
 * family (regular tiers ascending, then untiered, then Lineage) and flagging
 * Lineage status and any currently socketed family member.
 */
export function groupSupportsByFamily(
  supports: readonly SupportDefinition[],
  socketedSupports: readonly Pick<SupportDefinition, "id" | "gemFamily">[] = [],
): readonly SupportFamilyGroup[] {
  const socketedByFamily = new Map<string, string>();
  for (const socketed of socketedSupports) {
    if (socketed.gemFamily.length > 0 && !socketedByFamily.has(socketed.gemFamily)) {
      socketedByFamily.set(socketed.gemFamily, socketed.id);
    }
  }

  const grouped = new Map<string, SupportDefinition[]>();
  for (const support of supports) {
    const familyKey = support.gemFamily || support.name;
    const members = grouped.get(familyKey);
    if (members) {
      members.push(support);
    } else {
      grouped.set(familyKey, [support]);
    }
  }

  return [...grouped.entries()]
    .sort(([familyA], [familyB]) => familyA.localeCompare(familyB, "en"))
    .map(([gemFamily, members]) => {
      const sortedMembers = [...members].sort(compareSupportsWithinFamily);
      const hasLineage = sortedMembers.some((support) => support.isLineage);
      const isLineageOnly = sortedMembers.every((support) => support.isLineage);
      const socketedSupportId = socketedByFamily.get(gemFamily);

      return {
        gemFamily,
        supports: sortedMembers,
        isLineageOnly,
        hasLineage,
        ...(socketedSupportId ? { socketedSupportId } : {}),
      };
    });
}

/**
 * Returns all compatible supports for `skill`, filtered by `query` and grouped
 * deterministically by `gemFamily`.
 */
export function getCompatibleSupportGroups(
  skill: SkillCompatibilityInput,
  allSupports: readonly SupportDefinition[],
  query: CompatibleSupportsQuery = {},
): readonly SupportFamilyGroup[] {
  const compatible = getCompatibleSupports(skill, allSupports, query);
  return groupSupportsByFamily(compatible, query.socketedSupports ?? []);
}
