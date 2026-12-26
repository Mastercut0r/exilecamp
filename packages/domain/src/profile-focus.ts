import type { ProfileDamageConversion } from "./profile-skill-evidence.js";
import {
  FOCUS_TAG_CATALOG,
  OFFENSIVE_PROFILE_TAG_GROUPS,
  getSubsumedUmbrellaTagIds,
  resolveBuildProfilePriorities,
  type BuildProfilePriorities,
  type OffensiveProfileTagGroup,
  type ResolvedBuildProfilePriorities,
} from "./focus-tags.js";

/**
 * Tunable UX heuristic free allowances per offensive tag group (v1 starting values).
 * Only goals above these allowances count as excess spread.
 * Defense tags and unknown/custom tags always contribute 0.
 */
export const PROFILE_FOCUS_FREE_ALLOWANCES: Readonly<
  Record<OffensiveProfileTagGroup, number>
> = {
  archetype: 1,
  combatStyle: 1,
  damage: 1,
  mechanic: 1,
  playstyleTrait: 3,
} as const;

/**
 * Tunable UX heuristic thresholds for classifying overall offensive profile focus.
 * These are beginner-facing spread heuristics, not game rules or power estimates.
 */
export const PROFILE_FOCUS_THRESHOLDS = {
  /** Minimum summed excess goals across offensive groups for `scattered`. */
  scatteredMinExcess: 2,
  /** Minimum summed excess goals across offensive groups for `overloaded`. */
  overloadedMinExcess: 5,
  extremeMinExcess: 10,
  /** Selecting all damage types immediately classifies the profile as `overloaded`. */
  overloadedAllDamageTypesCount: 5,
} as const;

export const PROFILE_FOCUS_STATUSES = [
  "open",
  "focused",
  "balanced",
  "scattered",
  "overloaded",
  "extreme",
] as const;
export type ProfileFocusStatus = (typeof PROFILE_FOCUS_STATUSES)[number];

export const PROFILE_FOCUS_REASON_CODES = [
  "MISSING_IDENTITY",
  "MISSING_DAMAGE",
  "FOCUSED_WITHIN_ALLOWANCES",
  "EXCESS_ARCHETYPES",
  "EXCESS_COMBAT_STYLES",
  "EXCESS_DAMAGE_TYPES",
  "ALL_DAMAGE_TYPES_SELECTED",
  "EXCESS_MECHANICS",
  "EXCESS_PLAYSTYLE_TRAITS",
] as const;
export type ProfileFocusReasonCode =
  (typeof PROFILE_FOCUS_REASON_CODES)[number];

export interface BuildProfileFocusInput {
  readonly focusTags: readonly string[];
  readonly profilePriorities?: BuildProfilePriorities;
}

export interface ProfileFocusEvidence {
  readonly supportedConnections: readonly {
    readonly tagIds: readonly string[];
    readonly evidence: {
      readonly conversions: readonly ProfileDamageConversion[];
    };
  }[];
}

export interface ProfileFocusGroupSummary {
  readonly group: OffensiveProfileTagGroup;
  /** Counted tag IDs in fixed catalog order (excludes subsumed umbrella tags). */
  readonly countedTagIds: readonly string[];
  /** Selected umbrella tag IDs subsumed by one or more concrete child tags. */
  readonly subsumedTagIds: readonly string[];
  readonly count: number;
  readonly allowance: number;
  readonly excess: number;
}

export interface ProfileFocusReason {
  readonly code: ProfileFocusReasonCode;
  readonly group?: OffensiveProfileTagGroup;
  readonly tagIds: readonly string[];
  readonly count?: number;
  readonly allowance?: number;
  readonly excess?: number;
}

// One goal per function. New, unclassified mechanics share a conservative fallback.
export function mechanicRole(tag: string) {
  switch (tag) {
    case "Rage":
    case "Charges":
      return "resource";
    case "Freeze":
    case "Stun":
      return "control";
    case "Shock":
    case "ArmourBreak":
      return "debuff";
    case "Ignite":
    case "Poison":
    case "Bleed":
      return "damage";
    default:
      return "other";
  }
}

export interface BuildProfileFocusResult {
  readonly conversion?: ProfileDamageConversion;
  readonly status: ProfileFocusStatus;
  readonly totalExcess: number;
  readonly hasIdentity: boolean;
  readonly hasDamage: boolean;
  readonly reasons: readonly ProfileFocusReason[];
  /** Deduplicated union of all tag IDs referenced by `reasons`, in fixed catalog order. */
  readonly affectedTagIds: readonly string[];
  readonly groups: Readonly<
    Record<OffensiveProfileTagGroup, ProfileFocusGroupSummary>
  >;
  readonly priorities: ResolvedBuildProfilePriorities;
}

const EXCESS_REASON_CODE_BY_GROUP: Readonly<
  Record<OffensiveProfileTagGroup, ProfileFocusReasonCode>
> = {
  archetype: "EXCESS_ARCHETYPES",
  combatStyle: "EXCESS_COMBAT_STYLES",
  damage: "EXCESS_DAMAGE_TYPES",
  mechanic: "EXCESS_MECHANICS",
  playstyleTrait: "EXCESS_PLAYSTYLE_TRAITS",
};

const CATALOG_INDEX_BY_ID: ReadonlyMap<string, number> = new Map(
  FOCUS_TAG_CATALOG.map((tag, index) => [tag.id, index]),
);

function normalizeInputTagSet(tags: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const raw of tags) {
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      set.add(trimmed);
    }
  }
  return set;
}

/**
 * Pure, locale- and click-order-independent evaluator for offensive build profile focus.
 *
 * Measures only how widely offensive profile goals are spread across groups — never
 * the compass rating or DPS. Without catalog evidence damage types count separately.
 * Defense tags and unknown/custom tags contribute 0 and never change the result.
 */
export function evaluateBuildProfileFocus(
  input: BuildProfileFocusInput,
  evidence?: ProfileFocusEvidence,
): BuildProfileFocusResult {
  const selectedSet = normalizeInputTagSet(input.focusTags);
  const subsumedUmbrellas = getSubsumedUmbrellaTagIds(selectedSet);

  const countedByGroup: Record<OffensiveProfileTagGroup, string[]> = {
    archetype: [],
    combatStyle: [],
    damage: [],
    mechanic: [],
    playstyleTrait: [],
  };

  const subsumedByGroup: Record<OffensiveProfileTagGroup, string[]> = {
    archetype: [],
    combatStyle: [],
    damage: [],
    mechanic: [],
    playstyleTrait: [],
  };

  // Iterate strictly in FOCUS_TAG_CATALOG order so click order never affects the output.
  for (const tag of FOCUS_TAG_CATALOG) {
    if (!selectedSet.has(tag.id)) continue;
    if (tag.profileGroup === "defense") continue;

    if (subsumedUmbrellas.has(tag.id)) {
      subsumedByGroup[tag.profileGroup].push(tag.id);
    } else {
      countedByGroup[tag.profileGroup].push(tag.id);
    }
  }

  // Only a single matching skill can bind goals. Never chain unrelated
  // catalog options or count a fully converted input as remaining damage.
  const { damage, archetype, combatStyle } = countedByGroup;
  const matches = (tags: readonly string[], group: string[]) =>
    !group.length || group.some((tag) => tags.includes(tag));
  const conversion =
    damage.length > 1
      ? evidence?.supportedConnections
          .filter(
            (f) =>
              matches(f.tagIds, archetype) && matches(f.tagIds, combatStyle),
          )
          .flatMap((f) => f.evidence.conversions)
          .find(
            (c) =>
              c.remainingPercent > 0 &&
              damage.includes(c.from) &&
              c.targets.some((t) => damage.includes(t.to)),
          )
      : undefined;
  const groups = {} as Record<
    OffensiveProfileTagGroup,
    ProfileFocusGroupSummary
  >;
  let totalExcess = 0;

  for (const group of OFFENSIVE_PROFILE_TAG_GROUPS) {
    const countedTagIds = countedByGroup[group];
    const subsumedTagIds = subsumedByGroup[group];
    const count = countedTagIds.length;
    let allowance = PROFILE_FOCUS_FREE_ALLOWANCES[group];
    if (group === "damage" && conversion) {
      allowance += conversion.targets.filter((t) =>
        damage.includes(t.to),
      ).length;
    }
    if (group === "mechanic" && count) {
      allowance = new Set(countedTagIds.map(mechanicRole)).size;
    }
    const excess = Math.max(0, count - allowance);
    totalExcess += excess;

    groups[group] = {
      group,
      countedTagIds,
      subsumedTagIds,
      count,
      allowance,
      excess,
    };
  }

  const hasIdentity =
    groups.archetype.count > 0 || groups.combatStyle.count > 0;
  const hasDamage = groups.damage.count > 0;
  const hasAllDamageTypes =
    groups.damage.count >=
    PROFILE_FOCUS_THRESHOLDS.overloadedAllDamageTypesCount;

  let status: ProfileFocusStatus;
  if (totalExcess >= PROFILE_FOCUS_THRESHOLDS.extremeMinExcess) {
    status = "extreme";
  } else if (
    totalExcess >= PROFILE_FOCUS_THRESHOLDS.overloadedMinExcess ||
    hasAllDamageTypes
  ) {
    status = "overloaded";
  } else if (totalExcess >= PROFILE_FOCUS_THRESHOLDS.scatteredMinExcess) {
    status = "scattered";
  } else if (!hasIdentity || !hasDamage) {
    status = "open";
  } else if (totalExcess === 1) {
    status = "balanced";
  } else {
    status = "focused";
  }

  const reasons: ProfileFocusReason[] = [];

  for (const group of OFFENSIVE_PROFILE_TAG_GROUPS) {
    const summary = groups[group];
    if (summary.excess > 0) {
      reasons.push({
        code: EXCESS_REASON_CODE_BY_GROUP[group],
        group,
        tagIds:
          group === "mechanic"
            ? summary.countedTagIds.filter((id) =>
                summary.countedTagIds.some(
                  (other) =>
                    other !== id && mechanicRole(other) === mechanicRole(id),
                ),
              )
            : summary.countedTagIds,
        count: summary.count,
        allowance: summary.allowance,
        excess: summary.excess,
      });
    }
  }

  if (hasAllDamageTypes) {
    reasons.push({
      code: "ALL_DAMAGE_TYPES_SELECTED",
      group: "damage",
      tagIds: groups.damage.countedTagIds,
      count: groups.damage.count,
      allowance: groups.damage.allowance,
      excess: groups.damage.excess,
    });
  }

  if (!hasIdentity) {
    reasons.push({
      code: "MISSING_IDENTITY",
      tagIds: [],
    });
  }

  if (!hasDamage) {
    reasons.push({
      code: "MISSING_DAMAGE",
      tagIds: [],
    });
  }

  if (status === "focused") {
    const countedOffensiveTags: string[] = [];
    for (const tag of FOCUS_TAG_CATALOG) {
      if (tag.profileGroup === "defense") continue;
      if (selectedSet.has(tag.id) && !subsumedUmbrellas.has(tag.id)) {
        countedOffensiveTags.push(tag.id);
      }
    }
    reasons.push({
      code: "FOCUSED_WITHIN_ALLOWANCES",
      tagIds: countedOffensiveTags,
    });
  }

  const affectedTagSet = new Set<string>();
  for (const reason of reasons) {
    for (const tagId of reason.tagIds) {
      affectedTagSet.add(tagId);
    }
  }
  const affectedTagIds = [...affectedTagSet].sort(
    (a, b) =>
      (CATALOG_INDEX_BY_ID.get(a) ?? Number.MAX_SAFE_INTEGER) -
      (CATALOG_INDEX_BY_ID.get(b) ?? Number.MAX_SAFE_INTEGER),
  );

  return {
    status,
    ...(conversion ? { conversion } : {}),
    totalExcess,
    hasIdentity,
    hasDamage,
    reasons,
    affectedTagIds,
    groups,
    priorities: resolveBuildProfilePriorities(
      input.focusTags,
      input.profilePriorities,
    ),
  };
}
