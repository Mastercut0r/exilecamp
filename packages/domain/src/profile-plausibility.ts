import { collectChargeGains, getGainedMechanics } from "./charge-gains.js";
import {
  evaluateBuildProfileFocus,
  mechanicRole,
  type BuildProfileFocusInput,
  type BuildProfileFocusResult,
  type ProfileFocusEvidence,
} from "./profile-focus.js";
import {
  MECHANIC_TAGS,
  type GeneratedProfileRulesDataset,
  type MechanicTag,
  type ProfileRule,
  type SkillDefinition,
  type SupportDefinition,
} from "./data-types.js";
import {
  collectOwnedPassives,
  findPassiveSource,
  INFUSION_USE,
  isMeleeSkill,
  isTotemSkill,
  type PassiveOwner,
  type ResourcePlan,
  type ProfilePassive,
} from "./profile-resources.js";
import type { BuildPlan } from "./build-plan.js";
import {
  assessActiveSkills,
  readSkillConversions,
  type ProfileDamageConversion,
} from "./profile-skill-evidence.js";
import {
  resolveSlotMechanics,
  type ResolvedBuildSlotMechanics,
} from "./combo-graph.js";
import {
  FOCUS_TAG_CATALOG,
  getSubsumedUmbrellaTagIds,
  resolveBuildProfilePriorities,
  type FocusTagDefinition,
  type ResolvedBuildProfilePriorities,
} from "./focus-tags.js";
import {
  classifyRangedAttackSkill,
  type RangedAttackClassification,
} from "./skill-discovery.js";

export type { ProfileDamageConversion } from "./profile-skill-evidence.js";

// Count only concrete failed pairs and unresolved mechanics. Combined
// checks run only for successful pairs and can at most be conditional.
export const PROFILE_PLAUSIBILITY_THRESHOLDS = {
  contradictoryMinConflicts: 4,
  lowMinMismatches: 1,
  lowMinGaps: 2,
} as const;

export const PROFILE_PLAUSIBILITY_STATUSES = [
  "open",
  "strong",
  "supported",
  "conditional",
  "low",
  "contradictory",
] as const;
export type ProfilePlausibilityStatus =
  (typeof PROFILE_PLAUSIBILITY_STATUSES)[number];

export function isPlausible(status: ProfilePlausibilityStatus) {
  return status === "supported" || status === "strong";
}

export function hasLowPlausibility(status: ProfilePlausibilityStatus) {
  return status === "low" || status === "contradictory";
}

/**
 * Finding severities ordered from highest attention to positive verification:
 * 1. `"mismatch"` — concrete incompatible primary playstyle in populated data (drives `"low"`).
 * 2. `"gap"` — independent unsupported connection in populated data (1 → `"conditional"`, >=2 → `"low"`).
 * 3. `"conditional"` — open path needing an explicit source, multi-slot setup, or active producer.
 * 4. `"unknown"` — missing catalog or rule data; never treated as a contradiction.
 * 5. `"supported"` — verified connection backed by active build slots and/or catalog options.
 */
export const PROFILE_PLAUSIBILITY_FINDING_SEVERITIES = [
  "mismatch",
  "gap",
  "conditional",
  "unknown",
  "supported",
] as const;
export type ProfilePlausibilityFindingSeverity =
  (typeof PROFILE_PLAUSIBILITY_FINDING_SEVERITIES)[number];

/**
 * Provenance of a finding's evidence, keeping active build state strictly
 * separate from catalog options, declarative rules, and missing data.
 */
export const PROFILE_PLAUSIBILITY_EVIDENCE_SOURCES = [
  "activeBuild",
  "allocatedPassive",
  "catalogOption",
  "profileRule",
  "catalogGap",
  "missingData",
] as const;
export type ProfilePlausibilityEvidenceSource =
  (typeof PROFILE_PLAUSIBILITY_EVIDENCE_SOURCES)[number];

/**
 * Non-blocking explanations clarifying why a gap or conditional finding never
 * means a build is "unplayable" (gear, conversion, alternative sources, or
 * intentional multi-slot setups remain valid).
 */
export const PROFILE_PLAUSIBILITY_OPEN_EXPLANATIONS = [
  "damageConversion",
  "alternativeSkillOrSupport",
  "gearOrSpecialMechanic",
  "multiSlotSetup",
  "explicitChanceSource",
] as const;
export type ProfilePlausibilityOpenExplanation =
  (typeof PROFILE_PLAUSIBILITY_OPEN_EXPLANATIONS)[number];

export const PROFILE_PLAUSIBILITY_FINDING_CODES = [
  // Mismatches & Gaps
  "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
  "ARCHETYPE_DAMAGE_UNSUPPORTED",
  "COMBAT_STYLE_DAMAGE_UNSUPPORTED",
  "MECHANIC_SOURCE_UNRESOLVED",

  // Conditional / Open paths
  "COMPLEMENTARY_STYLE",
  "INDIRECT_EXPOSURE",
  "NO_SINGLE_COMBINED_PRIMARY_SKILL",
  "MULTI_SLOT_SPLIT_PROFILE",
  "MECHANIC_EXPLICIT_SOURCE_REQUIRED",
  "MECHANIC_CONSUMER_WITHOUT_ACTIVE_PRODUCER",

  // Unknown / Missing data (never contradictions)
  "INSUFFICIENT_CATALOG_DATA",
  "MISSING_PROFILE_RULE",

  // Supported connections
  "ARCHETYPE_COMBAT_STYLE_SUPPORTED",
  "ARCHETYPE_DAMAGE_SUPPORTED",
  "COMBAT_STYLE_DAMAGE_SUPPORTED",
  "COMBINED_PRIMARY_SKILL_SUPPORTED",
  "MECHANIC_SOURCE_SUPPORTED",
  "MECHANIC_ACTIVE_ALTERNATIVE_SOURCE",
  "MULTI_SLOT_SYNERGY_SUPPORTED",
] as const;
export type ProfilePlausibilityFindingCode =
  (typeof PROFILE_PLAUSIBILITY_FINDING_CODES)[number];

export type {ProfilePassive, ResourcePlan} from "./profile-resources.js";

export interface ProfilePlausibilityCatalog {
  readonly passives?: readonly ProfilePassive[];
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
}

export interface ProfilePlausibilityCatalogIndex {
  readonly kind: "profilePlausibilityCatalogIndex";
  readonly passives: readonly ProfilePassive[];
  readonly skillCount: number;
  readonly supportCount: number;
  readonly skillsById: ReadonlyMap<string, SkillDefinition>;
  readonly supportsById: ReadonlyMap<string, SupportDefinition>;
  readonly rangedClassificationBySkillId: ReadonlyMap<
    string,
    RangedAttackClassification
  >;
  /** Deterministically sorted skill IDs matching each catalog focus tag (excluding mechanic tags). */
  readonly skillIdsByFocusTag: ReadonlyMap<string, readonly string[]>;
  readonly conversionsBySkillId: ReadonlyMap<
    string,
    readonly ProfileDamageConversion[]
  >;
  /** Deterministically sorted skill IDs that explicitly `produces` each `MechanicTag` (never `consumes`). */
  readonly producerSkillIdsByMechanic: ReadonlyMap<
    MechanicTag,
    readonly string[]
  >;
  /** Deterministically sorted support IDs that explicitly `addsProduces` each `MechanicTag` (never `addsConsumes`). */
  readonly producerSupportIdsByMechanic: ReadonlyMap<
    MechanicTag,
    readonly string[]
  >;
}

export interface ProfilePlausibilityEvidence {
  readonly stylePlan?: {
    readonly primary: string;
    readonly talisman: boolean;
    readonly frostBombOption: boolean;
    readonly setupPlanned: boolean;
    readonly damage?: string;
    readonly supportTrigger?: string;
  };
  /** Relevant skill values, with the same provenance as the finding. */
  readonly conversions: readonly ProfileDamageConversion[];
  /** Active build slot IDs backing this finding (resolved strictly from active variants via `resolveSlotMechanics`). */
  readonly activeSlotIds: readonly string[];
  /** Skill IDs from active build slots (main or socketed skills) backing this finding. */
  readonly activeSkillIds: readonly string[];
  /** Support IDs from active build slots backing this finding. */
  readonly activeSupportIds: readonly string[];
  /** Active build slot IDs that only consume a mechanic (never counted as producers). */
  readonly consumerSlotIds: readonly string[];
  /** Direct matching catalog skill IDs (planning options, never pretending to be active build slots). */
  readonly catalogSkillIds: readonly string[];
  /** Archetype melee skills rejected for primary Ranged due to secondary projectiles only (e.g. Shred). */
  readonly secondaryProjectileSkillIds?: readonly string[];
  /** Direct matching catalog support IDs (planning options, never healing a gap on their own). */
  readonly catalogSupportIds: readonly string[];
  /** Declarative `ProfileRule.id`s consulted for this finding. */
  readonly ruleIds: readonly string[];
  /** Typical source focus tag IDs documented by a profile rule (e.g. `["Lightning"]` for `Shock`). */
  readonly expectedSourceTagIds: readonly string[];
}

export interface ProfilePlausibilityFinding {
  /** Deterministic deduplication key (`${code}:${tagIds.join("+")}`). */
  readonly id: string;
  readonly code: ProfilePlausibilityFindingCode;
  readonly severity: ProfilePlausibilityFindingSeverity;
  readonly source: ProfilePlausibilityEvidenceSource;
  /** Affected focus tag IDs in fixed `FOCUS_TAG_CATALOG` order. */
  readonly tagIds: readonly string[];
  /** True when at least one affected tag matches the resolved `primaryIdentity` or `primaryDamage`. */
  readonly matchesPriority: boolean;
  readonly evidence: ProfilePlausibilityEvidence;
  /** Non-blocking explanations indicating how the player could still make the idea work. */
  readonly openExplanations: readonly ProfilePlausibilityOpenExplanation[];
}

export interface BuildProfilePlausibilitySummary {
  readonly mismatchCount: number;
  readonly gapCount: number;
  readonly conditionalCount: number;
  readonly unknownCount: number;
  readonly supportedCount: number;
  readonly activeEvidenceCount: number;
  readonly catalogOptionCount: number;
}

export interface BuildProfilePlausibilityInput {
  readonly buildPlan: Pick<
    BuildPlan,
    "focusTags" | "profilePriorities" | "skillSlots"
  > &
    PassiveOwner;
  readonly catalog:
    | ProfilePlausibilityCatalog
    | ProfilePlausibilityCatalogIndex;
  readonly profileRules:
    | readonly ProfileRule[]
    | GeneratedProfileRulesDataset;
}

export interface BuildProfilePlausibilityResult {
  readonly resourcePlans: readonly ResourcePlan[];
  readonly status: ProfilePlausibilityStatus;
  /** Full deterministically sorted and deduplicated list of all findings. */
  readonly findings: readonly ProfilePlausibilityFinding[];
  /** Attention findings (`mismatch`, `gap`, `conditional`) in priority-aware deterministic order. */
  readonly issues: readonly ProfilePlausibilityFinding[];
  /** Verified positive connections (`supported`). */
  readonly supportedConnections: readonly ProfilePlausibilityFinding[];
  /** Missing catalog or rule notices (`unknown`), never treated as contradictions. */
  readonly dataLimitations: readonly ProfilePlausibilityFinding[];
  /** Deduplicated union of all tag IDs referenced by `findings`, in fixed catalog order. */
  readonly affectedTagIds: readonly string[];
  /** Resolved profile priorities (reused from #78 without reading focus status). */
  readonly priorities: ResolvedBuildProfilePriorities;
  /** Severity and evidence counts (no percentages). */
  readonly summary: BuildProfilePlausibilitySummary;
  /** Slot IDs whose `skillId` was not found in the loaded catalog (neutral). */
  readonly unresolvedSlotIds: readonly string[];
  /** Unknown/custom focus tags ignored by mechanical checks (neutral). */
  readonly ignoredCustomTagIds: readonly string[];
}

const FOCUS_TAG_BY_ID: ReadonlyMap<string, FocusTagDefinition> = new Map(
  FOCUS_TAG_CATALOG.map((tag) => [tag.id, tag]),
);

const CATALOG_INDEX_BY_ID: ReadonlyMap<string, number> = new Map(
  FOCUS_TAG_CATALOG.map((tag, index) => [tag.id, index]),
);

const SEVERITY_RANK: Readonly<
  Record<ProfilePlausibilityFindingSeverity, number>
> = {
  mismatch: 0,
  gap: 1,
  conditional: 2,
  unknown: 3,
  supported: 4,
};

const FINDING_CODE_RANK: Readonly<
  Record<ProfilePlausibilityFindingCode, number>
> = Object.fromEntries(
  PROFILE_PLAUSIBILITY_FINDING_CODES.map((code, index) => [code, index]),
) as Readonly<Record<ProfilePlausibilityFindingCode, number>>;

const CHARGE_MECHANIC_TAGS: readonly MechanicTag[] = [
  "EnduranceCharge",
  "FrenzyCharge",
  "PowerCharge",
];

const AILMENT_FOCUS_TAG_SET: ReadonlySet<string> = new Set([
  "Bleed",
  "Freeze",
  "Ignite",
  "Poison",
  "Shock",
]);

function compareAscii(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function sortUniqueAscii(values: Iterable<string>): readonly string[] {
  return [...new Set(values)].sort(compareAscii);
}

function sortUniqueCatalogTags(values: Iterable<string>): readonly string[] {
  return [...new Set(values)].sort((a, b) => {
    const idxA = CATALOG_INDEX_BY_ID.get(a) ?? Number.MAX_SAFE_INTEGER;
    const idxB = CATALOG_INDEX_BY_ID.get(b) ?? Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    return compareAscii(a, b);
  });
}

function hasLowerTag(skill: SkillDefinition, lowerTag: string): boolean {
  return skill.tags.includes(lowerTag);
}

function hasSkillTypeExact(skill: SkillDefinition, skillType: string): boolean {
  return skill.skillTypes.includes(skillType);
}

function hasSkillTypeIgnoreCase(
  skill: SkillDefinition,
  lowerSkillType: string,
): boolean {
  return skill.skillTypes.some((st) => st.toLowerCase() === lowerSkillType);
}

function skillMatchesNonMechanicFocusTag(
  skill: SkillDefinition,
  tagId: string,
  rangedClassification: RangedAttackClassification,
  conversions: readonly ProfileDamageConversion[],
): boolean {
  switch (tagId) {
    case "Ranged":
      return rangedClassification.isRangedAttack;
    case "Melee":
      return isMeleeSkill(skill);
    case "Spell":
      return (
        hasSkillTypeExact(skill, "Spell") ||
        hasLowerTag(skill, "spell") ||
        skill.gemType === "Spell"
      );
    case "Shapeshift":
      return (
        hasLowerTag(skill, "shapeshift") ||
        hasSkillTypeExact(skill, "Shapeshift") ||
        hasLowerTag(skill, "bear") ||
        hasSkillTypeExact(skill, "Bear") ||
        hasLowerTag(skill, "wolf") ||
        hasSkillTypeExact(skill, "Wolf") ||
        hasLowerTag(skill, "wyvern") ||
        hasSkillTypeExact(skill, "Wyvern")
      );
    case "Bear":
      return hasLowerTag(skill, "bear") || hasSkillTypeExact(skill, "Bear");
    case "Wolf":
      return hasLowerTag(skill, "wolf") || hasSkillTypeExact(skill, "Wolf");
    case "Wyvern":
      return hasLowerTag(skill, "wyvern") || hasSkillTypeExact(skill, "Wyvern");
    case "Minion":
      return (
        hasLowerTag(skill, "minion") ||
        hasSkillTypeExact(skill, "Minion") ||
        skill.gemType === "Minion"
      );
    case "Totem":
      return isTotemSkill(skill);
    case "Warcry":
      return (
        hasLowerTag(skill, "warcry") ||
        hasSkillTypeExact(skill, "Warcry") ||
        skill.gemType === "Warcry"
      );
    case "Companion":
      return (
        hasLowerTag(skill, "companion") ||
        hasSkillTypeExact(skill, "Companion")
      );
    case "Physical":
    case "Fire":
    case "Cold":
    case "Lightning":
    case "Chaos": {
      // Fully converted base damage is evidence of input only.
      const input = conversions.find((c) => c.from === tagId);
      if (input) return input.remainingPercent > 0;
      if (conversions.some((c) => c.targets.some((t) => t.to === tagId))) return true;
      const lower = tagId.toLowerCase();
      return hasLowerTag(skill, lower) || hasSkillTypeIgnoreCase(skill, lower);
    }
    case "DoT":
      return (
        hasLowerTag(skill, "duration") &&
        (hasLowerTag(skill, "chaos") ||
          hasLowerTag(skill, "fire") ||
          hasLowerTag(skill, "physical"))
      );
    case "Crit":
      return hasLowerTag(skill, "critical") || hasLowerTag(skill, "crit");
    default: {
      const lower = tagId.toLowerCase();
      return hasLowerTag(skill, lower) || hasSkillTypeIgnoreCase(skill, lower);
    }
  }
}

export function getMechanicTagsForFocusTag(focusTagId: string): readonly MechanicTag[] {
  if (focusTagId === "Charges") {
    return CHARGE_MECHANIC_TAGS;
  }
  return MECHANIC_TAGS.filter(tag => tag === focusTagId);
}

function isCatalogIndex(
  catalog: ProfilePlausibilityCatalog | ProfilePlausibilityCatalogIndex,
): catalog is ProfilePlausibilityCatalogIndex {
  return (
    "kind" in catalog && catalog.kind === "profilePlausibilityCatalogIndex"
  );
}

/**
 * Builds a reusable, deterministic index over the skill and support catalog.
 * Callers can cache this index across profile edits to avoid re-scanning the
 * full catalog on every evaluation.
 */
export function createProfilePlausibilityCatalogIndex(
  catalog: ProfilePlausibilityCatalog,
): ProfilePlausibilityCatalogIndex {
  const skillsById = new Map<string, SkillDefinition>();
  const supportsById = new Map<string, SupportDefinition>();
  const rangedClassificationBySkillId = new Map<
    string,
    RangedAttackClassification
  >();

  const skillIdsByTagMutable = new Map<string, string[]>();
  const conversionsBySkillId = new Map<
    string,
    readonly ProfileDamageConversion[]
  >();
  const nonMechanicTagIds = FOCUS_TAG_CATALOG.filter(
    (tag) => tag.profileGroup !== "defense" && tag.profileGroup !== "mechanic",
  ).map((tag) => tag.id);

  for (const tagId of nonMechanicTagIds) {
    skillIdsByTagMutable.set(tagId, []);
  }

  const producerSkillIdsByMechanicMutable = new Map<MechanicTag, string[]>();
  const producerSupportIdsByMechanicMutable = new Map<MechanicTag, string[]>();

  for (const skill of catalog.skills) {
    skillsById.set(skill.id, skill);
    const rangedClassification = classifyRangedAttackSkill(skill);
    rangedClassificationBySkillId.set(skill.id, rangedClassification);
    const conversions = readSkillConversions(skill);
    if (conversions.length) conversionsBySkillId.set(skill.id, conversions);

    for (const tagId of nonMechanicTagIds) {
      if (
        skillMatchesNonMechanicFocusTag(skill, tagId, rangedClassification, conversions)
      ) {
        skillIdsByTagMutable.get(tagId)!.push(skill.id);
      }
    }

    // Strictly `produces` — never `consumes`.
    for (const mechanic of skill.produces) {
      let list = producerSkillIdsByMechanicMutable.get(mechanic);
      if (!list) {
        list = [];
        producerSkillIdsByMechanicMutable.set(mechanic, list);
      }
      list.push(skill.id);
    }
  }

  for (const support of catalog.supports) {
    supportsById.set(support.id, support);

    // Strictly `addsProduces` — never `addsConsumes`.
    for (const mechanic of support.addsProduces) {
      let list = producerSupportIdsByMechanicMutable.get(mechanic);
      if (!list) {
        list = [];
        producerSupportIdsByMechanicMutable.set(mechanic, list);
      }
      list.push(support.id);
    }
  }

  const skillIdsByFocusTag = new Map<string, readonly string[]>();
  for (const [tagId, ids] of skillIdsByTagMutable.entries()) {
    skillIdsByFocusTag.set(tagId, sortUniqueAscii(ids));
  }

  const producerSkillIdsByMechanic = new Map<MechanicTag, readonly string[]>();
  for (const [mechanic, ids] of producerSkillIdsByMechanicMutable.entries()) {
    producerSkillIdsByMechanic.set(mechanic, sortUniqueAscii(ids));
  }

  const producerSupportIdsByMechanic = new Map<
    MechanicTag,
    readonly string[]
  >();
  for (const [mechanic, ids] of producerSupportIdsByMechanicMutable.entries()) {
    producerSupportIdsByMechanic.set(mechanic, sortUniqueAscii(ids));
  }

  return {
    kind: "profilePlausibilityCatalogIndex",
    passives: [...(catalog.passives ?? [])].sort((a,b)=>a.id-b.id),
    skillCount: skillsById.size,
    supportCount: supportsById.size,
    skillsById,
    supportsById,
    rangedClassificationBySkillId,
    skillIdsByFocusTag,
    conversionsBySkillId,
    producerSkillIdsByMechanic,
    producerSupportIdsByMechanic,
  };
}

function intersectSortedSkillIds(
  lists: readonly (readonly string[])[],
): readonly string[] {
  if (lists.length === 0) return [];
  const first = lists[0];
  if (!first || first.length === 0) return [];
  let current = new Set(first);
  for (let i = 1; i < lists.length; i += 1) {
    const nextList = lists[i];
    if (!nextList || nextList.length === 0) return [];
    const nextSet = new Set(nextList);
    for (const id of current) {
      if (!nextSet.has(id)) {
        current.delete(id);
      }
    }
    if (current.size === 0) return [];
  }
  return sortUniqueAscii(current);
}

function normalizeEvidence(
  partial: Partial<ProfilePlausibilityEvidence>,
): ProfilePlausibilityEvidence {
  return {
    ...(partial.stylePlan && { stylePlan: partial.stylePlan }),
    conversions: partial.conversions ?? [],
    activeSlotIds: sortUniqueAscii(partial.activeSlotIds ?? []),
    activeSkillIds: sortUniqueAscii(partial.activeSkillIds ?? []),
    activeSupportIds: sortUniqueAscii(partial.activeSupportIds ?? []),
    consumerSlotIds: sortUniqueAscii(partial.consumerSlotIds ?? []),
    catalogSkillIds: sortUniqueAscii(partial.catalogSkillIds ?? []),
    ...(partial.secondaryProjectileSkillIds?.length && {
      secondaryProjectileSkillIds: sortUniqueAscii(
        partial.secondaryProjectileSkillIds,
      ),
    }),
    catalogSupportIds: sortUniqueAscii(partial.catalogSupportIds ?? []),
    ruleIds: sortUniqueAscii(partial.ruleIds ?? []),
    expectedSourceTagIds: sortUniqueCatalogTags(
      partial.expectedSourceTagIds ?? [],
    ),
  };
}

function getActiveSlotMatchesForTags(
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
  index: ProfilePlausibilityCatalogIndex,
  tagIds: readonly string[],
): { readonly slotIds: readonly string[]; readonly skillIds: readonly string[] } {
  const slotIds: string[] = [];
  const skillIds: string[] = [];

  for (const resolved of resolvedSlots) {
    const slotSkills = [resolved.skill, ...resolved.activeSocketedSkills];
    const matchingSkills = slotSkills.filter((skill) =>
      tagIds.every((tagId) =>
        index.skillIdsByFocusTag.get(tagId)?.includes(skill.id),
      ),
    );
    if (matchingSkills.length > 0) {
      slotIds.push(resolved.slotId);
      for (const skill of matchingSkills) {
        skillIds.push(skill.id);
      }
    }
  }

  return {
    slotIds: sortUniqueAscii(slotIds),
    skillIds: sortUniqueAscii(skillIds),
  };
}

function compareFindingTagIds(
  a: readonly string[],
  b: readonly string[],
): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const tagA = a[i]!;
    const tagB = b[i]!;
    const idxA = CATALOG_INDEX_BY_ID.get(tagA) ?? Number.MAX_SAFE_INTEGER;
    const idxB = CATALOG_INDEX_BY_ID.get(tagB) ?? Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    const cmp = compareAscii(tagA, tagB);
    if (cmp !== 0) return cmp;
  }
  return a.length - b.length;
}

/**
 * Pure, locale- and click-order-independent mechanical plausibility evaluator
 * for the Build-Coach compass (#81).
 *
 * - Never reads `evaluateBuildProfileFocus` (#78).
 * - An explicitly prioritized combat style always remains a primary goal.
 * - Uses `classifyRangedAttackSkill` (#79) for Ranged checks so triggered secondary
 *   projectiles (e.g. `WolfShred` Ice Fragments) never count as primary ranged attacks.
 * - Uses `resolveSlotMechanics` from `combo-graph.ts` for active build slots (active
 *   variants only, strictly `produces` / `addsProduces`, never `consumes`).
 * - Separates active build evidence, direct catalog options, declarative profile rules (#80),
 *   and missing/unmodeled data. Never claims a build is "unplayable" or invents percentages.
 */
export function evaluateBuildProfilePlausibility(
  input: BuildProfilePlausibilityInput,
): BuildProfilePlausibilityResult {
  const index = isCatalogIndex(input.catalog)
    ? input.catalog
    : createProfilePlausibilityCatalogIndex(input.catalog);

  const rules: readonly ProfileRule[] = Array.isArray(input.profileRules)
    ? input.profileRules
    : (input.profileRules as GeneratedProfileRulesDataset).rules;

  const rulesByTargetTag = new Map<string, ProfileRule[]>();
  for (const rule of rules) {
    let list = rulesByTargetTag.get(rule.targetFocusTag);
    if (!list) {
      list = [];
      rulesByTargetTag.set(rule.targetFocusTag, list);
    }
    list.push(rule);
  }

  // Normalize focus tags without depending on input order.
  const selectedSet = new Set<string>();
  const ignoredCustomTags: string[] = [];
  for (const raw of input.buildPlan.focusTags) {
    const trimmed = raw.trim();
    if (trimmed.length === 0) continue;
    selectedSet.add(trimmed);
    if (!FOCUS_TAG_BY_ID.has(trimmed)) {
      ignoredCustomTags.push(trimmed);
    }
  }

  const subsumedUmbrellas = getSubsumedUmbrellaTagIds(selectedSet);
  const priorities = resolveBuildProfilePriorities(
    input.buildPlan.focusTags,
    input.buildPlan.profilePriorities,
  );
  const priorityTagSet = new Set<string>();
  if (priorities.primaryIdentity.value) {
    priorityTagSet.add(priorities.primaryIdentity.value);
  }
  if (priorities.primaryDamage.value) {
    priorityTagSet.add(priorities.primaryDamage.value);
  }

  const archetypes: string[] = [];
  const combatStyles: string[] = [];
  const damageTypes: string[] = [];
  const mechanics: string[] = [];

  for (const tag of FOCUS_TAG_CATALOG) {
    if (!selectedSet.has(tag.id)) continue;
    if (tag.profileGroup === "defense") continue;
    if (subsumedUmbrellas.has(tag.id)) continue;

    switch (tag.profileGroup) {
      case "archetype":
        archetypes.push(tag.id);
        break;
      case "combatStyle":
        combatStyles.push(tag.id);
        break;
      case "damage":
        damageTypes.push(tag.id);
        break;
      case "mechanic":
        mechanics.push(tag.id);
        break;
      case "playstyleTrait":
        // Complementary traits (Area, Projectile, Strike, etc.) are not treated
        // as hard contradictions on their own.
        break;
    }
  }

  const hasTree = Boolean(input.buildPlan.meta?.importedNodeIds.length);
  const ownedPassives = collectOwnedPassives(index.passives, input.buildPlan);
  const allocated = new Set(ownedPassives.map(({ id }) => id));
  const chargeGains = collectChargeGains(ownedPassives);

  // Resolve active build slots strictly via `resolveSlotMechanics` (active variants only).
  const resolvedSlots: ResolvedBuildSlotMechanics[] = [];
  const unresolvedSlotIds: string[] = [];
  for (const slot of input.buildPlan.skillSlots) {
    if (!slot.skillId) continue;
    const resolved = resolveSlotMechanics(
      slot,
      index.skillsById,
      index.supportsById,
      chargeGains,
    );
    if (resolved) {
      resolvedSlots.push(resolved);
    } else {
      unresolvedSlotIds.push(slot.id);
    }
  }

  const activeSkills = assessActiveSkills(resolvedSlots);
  const findingsById = new Map<string, ProfilePlausibilityFinding>();

  const addFinding = (params: {
    readonly code: ProfilePlausibilityFindingCode;
    readonly severity: ProfilePlausibilityFindingSeverity;
    readonly source: ProfilePlausibilityEvidenceSource;
    readonly tagIds: readonly string[];
    readonly evidence?: Partial<ProfilePlausibilityEvidence>;
    readonly openExplanations?: readonly ProfilePlausibilityOpenExplanation[];
  }): void => {
    const canonicalTags = sortUniqueCatalogTags(params.tagIds);
    const id = `${params.code}:${canonicalTags.join("+")}`;
    if (findingsById.has(id)) return;

    const matchesPriority = canonicalTags.some((tagId) =>
      priorityTagSet.has(tagId),
    );

    const damage = canonicalTags.find((tag) => damageTypes.includes(tag));
    const matchingIds =
      params.source === "activeBuild"
        ? params.evidence?.activeSkillIds
        : params.evidence?.catalogSkillIds;
    const conversions =
      params.severity === "supported" && damage && matchingIds
        ? matchingIds
            .flatMap((skillId) => index.conversionsBySkillId.get(skillId) ?? [])
            .filter((c) => c.from === damage || c.targets.some((t) => t.to === damage))
        : [];
    findingsById.set(id, {
      id,
      code: params.code,
      severity: params.severity,
      source: params.source,
      tagIds: canonicalTags,
      matchesPriority,
      evidence: normalizeEvidence({ ...params.evidence, conversions }),
      openExplanations: sortUniqueAscii(
        params.openExplanations ?? [],
      ) as readonly ProfilePlausibilityOpenExplanation[],
    });
  };

  // Track pairwise success for combined primary skill checks (Archetype × CombatStyle × Damage).
  const supportedArchetypeCombatPairs = new Set<string>();
  const supportedArchetypeDamagePairs = new Set<string>();

  // An extra spell can prepare an attack. A second attack style needs
  // explicit setup evidence, otherwise it remains a primary attack goal.
  function complementaryStyle(archetype: string, style: string) {
    if (combatStyles.length < 2 ||
        (priorities.primaryIdentity.explicit && priorities.primaryIdentity.value === style)) return;

    const matches = (id: string, tag: string) =>
      index.skillIdsByFocusTag.get(tag)?.includes(id) ?? false;
    const main = (slot: ResolvedBuildSlotMechanics) =>
      slot.role === "clear" || slot.role === "payoff";
    const ordered = [...resolvedSlots].sort((a, b) => compareAscii(a.slotId, b.slotId));
    const extra = ordered.filter(slot => matches(slot.skillId, style));
    if (extra.some(main)) return;
    const setups = extra.filter(slot => slot.role === "setup");
    if (style !== "Spell" && !setups.length) return;

    const candidates = combatStyles.filter(other => other !== style &&
      index.skillIdsByFocusTag.get(archetype)?.some(id => matches(id, other)));
    const attacks = ordered.filter(slot => main(slot) && matches(slot.skillId, archetype));
    const primary = candidates.find(tag => attacks.some(slot => matches(slot.skillId, tag)))
      ?? candidates[0];
    if (!primary) return;

    const elements = damageTypes.filter(tag => ["Cold", "Fire", "Lightning"].includes(tag));
    const hits = attacks.filter(slot => matches(slot.skillId, primary) &&
      slot.skill.skillTypes.includes("Hit") && slot.skill.skillTypes.includes("Attack"));
    const hit = hits.find(slot => elements.some(tag => matches(slot.skillId, tag)));
    const damage = elements.find(tag => hit && matches(hit.skillId, tag));
    // Exposure alone is untyped. Only this verified source applies all elements
    // unconditionally on a pulse. Other producers can require infusions or ailments.
    const frostBombOption = style === "Spell" &&
      !!index.skillsById.get("FrostBomb")?.produces.includes("Exposure") &&
      elements.some(tag => index.skillIdsByFocusTag.get(archetype)?.some(id =>
        matches(id, primary) && matches(id, tag) &&
        index.skillsById.get(id)?.skillTypes.includes("Attack")));
    const bomb = frostBombOption && setups.find(slot => slot.skillId === "FrostBomb");
    const triggers = new Map([
      ["ColdExposureSupport", "Freeze"], ["FireExposureSupport", "Ignite"],
      ["LightningExposureSupport", "Shock"],
    ]);
    const support = setups.flatMap(slot => slot.activeSupports)
      .find(s => damage && s.id === damage + "ExposureSupport" && s.addsProduces.includes("Exposure"));
    const linked = !!bomb && !!hit;
    const relevant = linked ? [bomb, hit] : extra;
    const talisman = (index.skillIdsByFocusTag.get(archetype) ?? [])
      .filter(id => matches(id, primary))
      .every(id => index.skillsById.get(id)?.weaponRequirements.includes("Talisman"));

    addFinding({
      code: linked ? "INDIRECT_EXPOSURE" : "COMPLEMENTARY_STYLE",
      severity: linked ? "supported" : "conditional",
      source: relevant.length ? "activeBuild" : frostBombOption ? "catalogOption" : "catalogGap",
      tagIds: [archetype, style, ...(linked && damage ? [damage] : [])],
      evidence: {
        stylePlan: { primary, talisman, frostBombOption, setupPlanned: !!bomb, damage,
          supportTrigger: !linked && support ? triggers.get(support.id) : undefined },
        activeSlotIds: relevant.map(slot => slot.slotId),
        activeSkillIds: relevant.map(slot => slot.skillId),
        activeSupportIds: !linked && support ? [support.id] : [],
        catalogSkillIds: frostBombOption && !bomb ? ["FrostBomb"] : [],
      },
      openExplanations: ["multiSlotSetup", "gearOrSpecialMechanic"],
    });
    return true;
  }

  // 1. Archetype × CombatStyle checks
  for (const archetype of archetypes) {
    const archetypeSkillIds = index.skillIdsByFocusTag.get(archetype) ?? [];
    for (const combatStyle of combatStyles) {
      const combatSkillIds = index.skillIdsByFocusTag.get(combatStyle) ?? [];

      if (
        index.skillCount === 0 ||
        archetypeSkillIds.length === 0 ||
        combatSkillIds.length === 0
      ) {
        addFinding({
          code: "INSUFFICIENT_CATALOG_DATA",
          severity: "unknown",
          source: "missingData",
          tagIds: [archetype, combatStyle],
        });
        continue;
      }

      const catalogMatchIds = intersectSortedSkillIds([
        archetypeSkillIds,
        combatSkillIds,
      ]);
      const activeMatches = getActiveSlotMatchesForTags(resolvedSlots, index, [
        archetype,
        combatStyle,
      ]);

      if (activeMatches.slotIds.length > 0) {
        supportedArchetypeCombatPairs.add(`${archetype}+${combatStyle}`);
        addFinding({
          code: "ARCHETYPE_COMBAT_STYLE_SUPPORTED",
          severity: "supported",
          source: "activeBuild",
          tagIds: [archetype, combatStyle],
          evidence: {
            activeSlotIds: activeMatches.slotIds,
            activeSkillIds: activeMatches.skillIds,
            catalogSkillIds: catalogMatchIds,
          },
        });
      } else if (catalogMatchIds.length > 0) {
        supportedArchetypeCombatPairs.add(`${archetype}+${combatStyle}`);
        addFinding({
          code: "ARCHETYPE_COMBAT_STYLE_SUPPORTED",
          severity: "supported",
          source: "catalogOption",
          tagIds: [archetype, combatStyle],
          evidence: {
            catalogSkillIds: catalogMatchIds,
          },
        });
      } else if (!complementaryStyle(archetype, combatStyle)) {
        const secondaryProjectileSkillIds =
          combatStyle === "Ranged"
            ? sortUniqueAscii(
                archetypeSkillIds.filter(
                  (skillId) =>
                    index.rangedClassificationBySkillId.get(skillId)?.reason ===
                    "melee_with_secondary_projectile_tag",
                ),
              )
            : [];
        addFinding({
          code: "ARCHETYPE_COMBAT_STYLE_UNSUPPORTED",
          severity: "mismatch",
          source: "catalogGap",
          tagIds: [archetype, combatStyle],
          ...(secondaryProjectileSkillIds.length > 0 && {
            evidence: { secondaryProjectileSkillIds },
          }),
          openExplanations: [
            "alternativeSkillOrSupport",
            "gearOrSpecialMechanic",
            "multiSlotSetup",
          ],
        });
      }
    }
  }

  // 2. Archetype × Damage checks
  for (const archetype of archetypes) {
    const archetypeSkillIds = index.skillIdsByFocusTag.get(archetype) ?? [];
    for (const damage of damageTypes) {
      const damageSkillIds = index.skillIdsByFocusTag.get(damage) ?? [];

      if (
        index.skillCount === 0 ||
        archetypeSkillIds.length === 0 ||
        damageSkillIds.length === 0
      ) {
        addFinding({
          code: "INSUFFICIENT_CATALOG_DATA",
          severity: "unknown",
          source: "missingData",
          tagIds: [archetype, damage],
        });
        continue;
      }

      const catalogMatchIds = intersectSortedSkillIds([
        archetypeSkillIds,
        damageSkillIds,
      ]);
      const activeMatches = getActiveSlotMatchesForTags(resolvedSlots, index, [
        archetype,
        damage,
      ]);

      if (activeMatches.slotIds.length > 0) {
        supportedArchetypeDamagePairs.add(`${archetype}+${damage}`);
        addFinding({
          code: "ARCHETYPE_DAMAGE_SUPPORTED",
          severity: "supported",
          source: "activeBuild",
          tagIds: [archetype, damage],
          evidence: {
            activeSlotIds: activeMatches.slotIds,
            activeSkillIds: activeMatches.skillIds,
            catalogSkillIds: catalogMatchIds,
          },
        });
      } else if (catalogMatchIds.length > 0) {
        supportedArchetypeDamagePairs.add(`${archetype}+${damage}`);
        addFinding({
          code: "ARCHETYPE_DAMAGE_SUPPORTED",
          severity: "supported",
          source: "catalogOption",
          tagIds: [archetype, damage],
          evidence: {
            catalogSkillIds: catalogMatchIds,
          },
        });
      } else {
        addFinding({
          code: "ARCHETYPE_DAMAGE_UNSUPPORTED",
          severity: "gap",
          source: "catalogGap",
          tagIds: [archetype, damage],
          openExplanations: [
            "damageConversion",
            "alternativeSkillOrSupport",
            "gearOrSpecialMechanic",
          ],
        });
      }
    }
  }

  // 3. Combined Primary Skill check (Archetype × CombatStyle × Damage)
  //    Only runs when both pairwise checks succeeded so we never double-count
  //    already-reported pairwise gaps, while still catching pairwise-only illusions
  //    (e.g. Wyvern + Melee + Fire where WyvernRend is Melee and RollingMagma is Fire).
  for (const archetype of archetypes) {
    const archetypeSkillIds = index.skillIdsByFocusTag.get(archetype) ?? [];
    for (const combatStyle of combatStyles) {
      if (!supportedArchetypeCombatPairs.has(`${archetype}+${combatStyle}`)) {
        continue;
      }
      const combatSkillIds = index.skillIdsByFocusTag.get(combatStyle) ?? [];
      for (const damage of damageTypes) {
        if (!supportedArchetypeDamagePairs.has(`${archetype}+${damage}`)) {
          continue;
        }
        const damageSkillIds = index.skillIdsByFocusTag.get(damage) ?? [];
        const combinedCatalogIds = intersectSortedSkillIds([
          archetypeSkillIds,
          combatSkillIds,
          damageSkillIds,
        ]);
        const activeCombined = getActiveSlotMatchesForTags(
          resolvedSlots,
          index,
          [archetype, combatStyle, damage],
        );

        if (activeCombined.slotIds.length > 0) {
          addFinding({
            code: "COMBINED_PRIMARY_SKILL_SUPPORTED",
            severity: "supported",
            source: "activeBuild",
            tagIds: [archetype, combatStyle, damage],
            evidence: {
              activeSlotIds: activeCombined.slotIds,
              activeSkillIds: activeCombined.skillIds,
              catalogSkillIds: combinedCatalogIds,
            },
          });
        } else if (combinedCatalogIds.length > 0) {
          addFinding({
            code: "COMBINED_PRIMARY_SKILL_SUPPORTED",
            severity: "supported",
            source: "catalogOption",
            tagIds: [archetype, combatStyle, damage],
            evidence: {
              catalogSkillIds: combinedCatalogIds,
            },
          });
        } else {
          // Pairwise matches exist in different skills, but no single skill combines all three.
          const activeCombat = getActiveSlotMatchesForTags(
            resolvedSlots,
            index,
            [archetype, combatStyle],
          );
          const activeDamage = getActiveSlotMatchesForTags(
            resolvedSlots,
            index,
            [archetype, damage],
          );

          if (
            activeCombat.slotIds.length > 0 &&
            activeDamage.slotIds.length > 0
          ) {
            addFinding({
              code: "MULTI_SLOT_SPLIT_PROFILE",
              severity: "conditional",
              source: "activeBuild",
              tagIds: [archetype, combatStyle, damage],
              evidence: {
                activeSlotIds: [
                  ...activeCombat.slotIds,
                  ...activeDamage.slotIds,
                ],
                activeSkillIds: [
                  ...activeCombat.skillIds,
                  ...activeDamage.skillIds,
                ],
              },
              openExplanations: ["multiSlotSetup"],
            });
          } else {
            addFinding({
              code: "NO_SINGLE_COMBINED_PRIMARY_SKILL",
              severity: "conditional",
              source: "catalogGap",
              tagIds: [archetype, combatStyle, damage],
              openExplanations: [
                "multiSlotSetup",
                "damageConversion",
                "gearOrSpecialMechanic",
              ],
            });
          }
        }
      }
    }
  }

  // 4. CombatStyle × Damage checks (when no archetype is selected, e.g. Ranged + Lightning or Spell + Fire)
  if (archetypes.length === 0) {
    for (const combatStyle of combatStyles) {
      const combatSkillIds = index.skillIdsByFocusTag.get(combatStyle) ?? [];
      for (const damage of damageTypes) {
        const damageSkillIds = index.skillIdsByFocusTag.get(damage) ?? [];

        if (
          index.skillCount === 0 ||
          combatSkillIds.length === 0 ||
          damageSkillIds.length === 0
        ) {
          addFinding({
            code: "INSUFFICIENT_CATALOG_DATA",
            severity: "unknown",
            source: "missingData",
            tagIds: [combatStyle, damage],
          });
          continue;
        }

        const catalogMatchIds = intersectSortedSkillIds([
          combatSkillIds,
          damageSkillIds,
        ]);
        const activeMatches = getActiveSlotMatchesForTags(
          resolvedSlots,
          index,
          [combatStyle, damage],
        );

        if (activeMatches.slotIds.length > 0) {
          addFinding({
            code: "COMBAT_STYLE_DAMAGE_SUPPORTED",
            severity: "supported",
            source: "activeBuild",
            tagIds: [combatStyle, damage],
            evidence: {
              activeSlotIds: activeMatches.slotIds,
              activeSkillIds: activeMatches.skillIds,
              catalogSkillIds: catalogMatchIds,
            },
          });
        } else if (catalogMatchIds.length > 0) {
          addFinding({
            code: "COMBAT_STYLE_DAMAGE_SUPPORTED",
            severity: "supported",
            source: "catalogOption",
            tagIds: [combatStyle, damage],
            evidence: {
              catalogSkillIds: catalogMatchIds,
            },
          });
        } else {
          addFinding({
            code: "COMBAT_STYLE_DAMAGE_UNSUPPORTED",
            severity: "gap",
            source: "catalogGap",
            tagIds: [combatStyle, damage],
            openExplanations: [
              "damageConversion",
              "alternativeSkillOrSupport",
              "gearOrSpecialMechanic",
            ],
          });
        }
      }
    }
  }

  // 5. Mechanic producer checks (for each selected mechanic tag independently)
  const resourcePlans: ResourcePlan[] = [];
  for (const mechanicFocusTag of mechanics) {
    const possible = getMechanicTagsForFocusTag(mechanicFocusTag);
    // When a slot spends a specific charge, a different charge cannot feed it.
    const consumed = possible.filter(tag=>resolvedSlots.some(slot=>slot.consumes.some(entry=>entry.mechanic===tag)));
    const targetMechanics = consumed.length ? consumed : possible;
    const targetMechanicSet = new Set<MechanicTag>(targetMechanics);
    // What a gem has to name so that you gain one of them.
    const namedMechanics = MECHANIC_TAGS.filter((tag) =>
      getGainedMechanics([tag], chargeGains).some((gained) => targetMechanicSet.has(gained)),
    );
    const matchingRules = (rulesByTargetTag.get(mechanicFocusTag) ?? []).filter(
      (rule) => rule.kind === "typicalAilmentSource",
    );
    const ruleIds = matchingRules.map((rule) => rule.id);

    // 5a. Active build producers & consumers strictly from `resolveSlotMechanics`
    const activeProducerSlotIds: string[] = [];
    const activeProducerSkillIds: string[] = [];
    const activeProducerSupportIds: string[] = [];
    const activeConsumerSlotIds: string[] = [];
    const synergyConsumerSlotIds: string[] = [];

    for (const resolved of resolvedSlots) {
      let slotProduces = false;
      for (const entry of resolved.produces) {
        if (!targetMechanicSet.has(entry.mechanic)) continue;
        slotProduces = true;
        for (const src of entry.sources) {
          if (src.kind === "support") {
            activeProducerSupportIds.push(src.supportId);
          } else {
            activeProducerSkillIds.push(src.skillId);
          }
        }
      }
      if (slotProduces) {
        activeProducerSlotIds.push(resolved.slotId);
      }

      const consumers = resolved.consumes.filter(({ mechanic }) =>
        targetMechanicSet.has(mechanic),
      );
      if (consumers.length) {
        activeConsumerSlotIds.push(resolved.slotId);
        if (consumers.some(activeSkills.canUseMechanic)) {
          synergyConsumerSlotIds.push(resolved.slotId);
        }
      }
    }

    // 5b. Catalog producer options (strictly `produces` / `addsProduces`, never `consumes`)
    const allCatalogProducerSkillIds = sortUniqueAscii(
      namedMechanics.flatMap(
        (m) => index.producerSkillIdsByMechanic.get(m) ?? [],
      ),
    );
    const allCatalogProducerSupportIds = sortUniqueAscii(
      namedMechanics.flatMap(
        (m) => index.producerSupportIdsByMechanic.get(m) ?? [],
      ),
    );

    // Narrow catalog skill options to profile context when possible (archetypes, else combatStyles)
    const contextFilterLists: (readonly string[])[] = [];
    if (archetypes.length > 0) {
      const archetypeUnion = sortUniqueAscii(
        archetypes.flatMap((tag) => index.skillIdsByFocusTag.get(tag) ?? []),
      );
      if (archetypeUnion.length > 0) {
        contextFilterLists.push(archetypeUnion);
      }
    } else if (combatStyles.length > 0) {
      const combatUnion = sortUniqueAscii(
        combatStyles.flatMap((tag) => index.skillIdsByFocusTag.get(tag) ?? []),
      );
      if (combatUnion.length > 0) {
        contextFilterLists.push(combatUnion);
      }
    }

    const contextCatalogProducerSkillIds =
      contextFilterLists.length > 0
        ? intersectSortedSkillIds([
            allCatalogProducerSkillIds,
            ...contextFilterLists,
          ])
        : allCatalogProducerSkillIds;

    // Rule-derived typical source tags and example supports present in the catalog
    const expectedSourceTagIds = sortUniqueCatalogTags(
      matchingRules.flatMap((rule) => rule.typicalSourceFocusTags),
    );
    const hasTypicalDamageSelected = expectedSourceTagIds.some((tagId) =>
      selectedSet.has(tagId),
    );
    const ruleExampleSupportIds = sortUniqueAscii(
      matchingRules
        .flatMap((rule) => rule.provenance.exampleSupportIds ?? [])
        .filter((supportId) => index.supportsById.has(supportId)),
    );
    const catalogSupportOptionIds =
      ruleExampleSupportIds.length > 0
        ? ruleExampleSupportIds
        : allCatalogProducerSupportIds;

    // Case A: Active build has at least one explicit producer for this mechanic
    if (activeProducerSlotIds.length > 0) {
      const isAlternativeSource =
        matchingRules.length > 0 &&
        !hasTypicalDamageSelected &&
        matchingRules.some((rule) => rule.allowAlternativeSources);

      addFinding({
        code: isAlternativeSource
          ? "MECHANIC_ACTIVE_ALTERNATIVE_SOURCE"
          : "MECHANIC_SOURCE_SUPPORTED",
        severity: "supported",
        source: "activeBuild",
        tagIds: [mechanicFocusTag],
        evidence: {
          activeSlotIds: activeProducerSlotIds,
          activeSkillIds: activeProducerSkillIds,
          activeSupportIds: activeProducerSupportIds,
          consumerSlotIds: activeConsumerSlotIds,
          catalogSkillIds: contextCatalogProducerSkillIds,
          catalogSupportIds: catalogSupportOptionIds,
          ruleIds,
          expectedSourceTagIds,
        },
      });

      // Recognize intentional multi-slot Setup -> Payoff synergy across distinct slots
      const producerSlotSet = new Set(activeProducerSlotIds);
      const distinctConsumerSlots = synergyConsumerSlotIds.filter(
        (slotId) => !producerSlotSet.has(slotId),
      );
      if (distinctConsumerSlots.length > 0) {
        addFinding({
          code: "MULTI_SLOT_SYNERGY_SUPPORTED",
          severity: "supported",
          source: "activeBuild",
          tagIds: [mechanicFocusTag],
          evidence: {
            activeSlotIds: activeProducerSlotIds,
            activeSkillIds: activeProducerSkillIds,
            activeSupportIds: activeProducerSupportIds,
            consumerSlotIds: distinctConsumerSlots,
            ruleIds,
          },
        });
      }
      continue;
    }

    if (mechanicRole(mechanicFocusTag) === "resource") {
      // A catalog example is a planning lead, never an equipped producer.
      const passive = findPassiveSource(
        [...ownedPassives, ...index.passives.filter(({ id }) => !allocated.has(id))],
        targetMechanicSet,
        // No profile tag asks for Infusions, so the use is taken for granted here.
        new Set([...selectedSet, INFUSION_USE]),
        allocated,
        chargeGains,
      );
      resourcePlans.push({
        tag: mechanicFocusTag,
        stage: hasTree || passive?.planned
          ? "tree"
          : resolvedSlots.length
            ? "skills"
            : "profile",
        passive,
      });
      if (passive?.allocated) {
        addFinding({
          code: "MECHANIC_SOURCE_SUPPORTED",
          severity: "supported",
          source: "allocatedPassive",
          tagIds: [mechanicFocusTag],
        });
        continue;
      }
      // A consumer is actionable once a tree has actually been supplied.
      // Until then an unplanned resource does not penalize the concept.
      if (!hasTree || !activeConsumerSlotIds.length) {
        if (contextCatalogProducerSkillIds.length) {
          addFinding({
            code: "MECHANIC_SOURCE_SUPPORTED",
            severity: "supported",
            source: "catalogOption",
            tagIds: [mechanicFocusTag],
            evidence: { catalogSkillIds: contextCatalogProducerSkillIds },
          });
        }
        continue;
      }
    }

    // Case B: No active producer yet — evaluate against declarative profile rules (#80)
    if (matchingRules.length > 0) {
      const requiresExplicitChance = matchingRules.every(
        (rule) => rule.applicationMode === "explicitChanceRequired",
      );

      if (hasTypicalDamageSelected) {
        if (activeConsumerSlotIds.length > 0) {
          addFinding({
            code: "MECHANIC_CONSUMER_WITHOUT_ACTIVE_PRODUCER",
            severity: "conditional",
            source: "activeBuild",
            tagIds: [mechanicFocusTag],
            evidence: {
              consumerSlotIds: activeConsumerSlotIds,
              catalogSkillIds: contextCatalogProducerSkillIds,
              catalogSupportIds: catalogSupportOptionIds,
              ruleIds,
              expectedSourceTagIds,
            },
            openExplanations: [
              "alternativeSkillOrSupport",
              "multiSlotSetup",
              ...(requiresExplicitChance ? (["explicitChanceSource"] as const) : []),
            ],
          });
        } else if (requiresExplicitChance) {
          addFinding({
            code: "MECHANIC_EXPLICIT_SOURCE_REQUIRED",
            severity: "conditional",
            source: "profileRule",
            tagIds: [mechanicFocusTag],
            evidence: {
              catalogSkillIds: contextCatalogProducerSkillIds,
              catalogSupportIds: catalogSupportOptionIds,
              ruleIds,
              expectedSourceTagIds,
            },
            openExplanations: [
              "explicitChanceSource",
              "alternativeSkillOrSupport",
              "gearOrSpecialMechanic",
            ],
          });
        } else {
          // Typical hitContribution damage type is selected (e.g. Cold for Freeze, Lightning for Shock)
          addFinding({
            code: "MECHANIC_SOURCE_SUPPORTED",
            severity: "supported",
            source:
              contextCatalogProducerSkillIds.length > 0
                ? "catalogOption"
                : "profileRule",
            tagIds: [mechanicFocusTag],
            evidence: {
              catalogSkillIds: contextCatalogProducerSkillIds,
              catalogSupportIds: catalogSupportOptionIds,
              ruleIds,
              expectedSourceTagIds,
            },
          });
        }
      } else {
        // Typical damage type is NOT selected and no active producer exists in the build
        addFinding({
          code: "MECHANIC_SOURCE_UNRESOLVED",
          severity: "gap",
          source: "profileRule",
          tagIds: [mechanicFocusTag],
          evidence: {
            consumerSlotIds: activeConsumerSlotIds,
            catalogSkillIds: contextCatalogProducerSkillIds,
            catalogSupportIds: catalogSupportOptionIds,
            ruleIds,
            expectedSourceTagIds,
          },
          openExplanations: [
            "alternativeSkillOrSupport",
            "damageConversion",
            "gearOrSpecialMechanic",
            "multiSlotSetup",
          ],
        });
      }
      continue;
    }

    // Case C: Ailment tag without a loaded profile rule (missing rule data -> never a conflict)
    if (AILMENT_FOCUS_TAG_SET.has(mechanicFocusTag)) {
      addFinding({
        code: "MISSING_PROFILE_RULE",
        severity: "unknown",
        source: "missingData",
        tagIds: [mechanicFocusTag],
        evidence: {
          consumerSlotIds: activeConsumerSlotIds,
          catalogSkillIds: contextCatalogProducerSkillIds,
          catalogSupportIds: allCatalogProducerSupportIds,
        },
      });
      continue;
    }

    // Case D: Unresolved non-ailment or a resource consumer with an imported tree.
    if (
      index.skillCount === 0 ||
      (allCatalogProducerSkillIds.length === 0 &&
        allCatalogProducerSupportIds.length === 0)
    ) {
      addFinding({
        code: "INSUFFICIENT_CATALOG_DATA",
        severity: "unknown",
        source: "missingData",
        tagIds: [mechanicFocusTag],
        evidence: {
          consumerSlotIds: activeConsumerSlotIds,
        },
      });
    } else if (activeConsumerSlotIds.length > 0) {
      addFinding({
        code: "MECHANIC_CONSUMER_WITHOUT_ACTIVE_PRODUCER",
        severity: "conditional",
        source: "activeBuild",
        tagIds: [mechanicFocusTag],
        evidence: {
          consumerSlotIds: activeConsumerSlotIds,
          catalogSkillIds: contextCatalogProducerSkillIds,
          catalogSupportIds: allCatalogProducerSupportIds,
        },
        openExplanations: [
          "alternativeSkillOrSupport",
          "multiSlotSetup",
          "gearOrSpecialMechanic",
        ],
      });
    } else if (contextCatalogProducerSkillIds.length > 0) {
      addFinding({
        code: "MECHANIC_SOURCE_SUPPORTED",
        severity: "supported",
        source: "catalogOption",
        tagIds: [mechanicFocusTag],
        evidence: {
          catalogSkillIds: contextCatalogProducerSkillIds,
          catalogSupportIds: allCatalogProducerSupportIds,
        },
      });
    } else {
      addFinding({
        code: "MECHANIC_SOURCE_UNRESOLVED",
        severity: "gap",
        source: "catalogGap",
        tagIds: [mechanicFocusTag],
        evidence: {
          catalogSkillIds: allCatalogProducerSkillIds,
          catalogSupportIds: allCatalogProducerSupportIds,
        },
        openExplanations: [
          "alternativeSkillOrSupport",
          "multiSlotSetup",
          "gearOrSpecialMechanic",
        ],
      });
    }
  }

  const countMatchedPriorities = (tagIds: readonly string[]): number => {
    let count = 0;
    for (const tagId of tagIds) {
      if (priorityTagSet.has(tagId)) count += 1;
    }
    return count;
  };

  // Deterministic, priority-aware sorting (priorities order findings, never suppress them)
  const findings = [...findingsById.values()].sort((a, b) => {
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    if (sevDiff !== 0) return sevDiff;

    const prioDiff =
      countMatchedPriorities(b.tagIds) - countMatchedPriorities(a.tagIds);
    if (prioDiff !== 0) return prioDiff;

    const codeDiff = FINDING_CODE_RANK[a.code] - FINDING_CODE_RANK[b.code];
    if (codeDiff !== 0) return codeDiff;

    const tagDiff = compareFindingTagIds(a.tagIds, b.tagIds);
    if (tagDiff !== 0) return tagDiff;

    return compareAscii(a.id, b.id);
  });

  let mismatchCount = 0;
  let gapCount = 0;
  let conditionalCount = 0;
  let unknownCount = 0;
  let supportedCount = 0;
  let activeEvidenceCount = 0;
  let catalogOptionCount = 0;

  const issues: ProfilePlausibilityFinding[] = [];
  const supportedConnections: ProfilePlausibilityFinding[] = [];
  const dataLimitations: ProfilePlausibilityFinding[] = [];
  const affectedTagSet = new Set<string>();

  for (const finding of findings) {
    for (const tagId of finding.tagIds) {
      affectedTagSet.add(tagId);
    }

    if (finding.source === "activeBuild") {
      activeEvidenceCount += 1;
    } else if (finding.source === "catalogOption") {
      catalogOptionCount += 1;
    }

    switch (finding.severity) {
      case "mismatch":
        mismatchCount += 1;
        issues.push(finding);
        break;
      case "gap":
        gapCount += 1;
        issues.push(finding);
        break;
      case "conditional":
        conditionalCount += 1;
        issues.push(finding);
        break;
      case "unknown":
        unknownCount += 1;
        dataLimitations.push(finding);
        break;
      case "supported":
        supportedCount += 1;
        supportedConnections.push(finding);
        break;
    }
  }

  let status: ProfilePlausibilityStatus;
  const thresholds = PROFILE_PLAUSIBILITY_THRESHOLDS;
  if (mismatchCount + gapCount >= thresholds.contradictoryMinConflicts) {
    status = "contradictory";
  } else if (
    mismatchCount >= thresholds.lowMinMismatches ||
    gapCount >= thresholds.lowMinGaps
  ) {
    status = "low";
  } else if (
    gapCount === 1 ||
    conditionalCount >= 1 ||
    (unknownCount >= 1 && supportedCount >= 1)
  ) {
    status = "conditional";
  } else if (supportedCount === 0) {
    status = "open";
  } else if (
    damageTypes.length > 0 &&
    archetypes.length + combatStyles.length > 0 &&
    supportedConnections.every(
      (f) => f.source === "activeBuild" || f.source === "allocatedPassive",
    ) &&
    !supportedConnections.some(f => f.evidence.stylePlan) &&
    resourcePlans.every((plan) => plan.passive?.allocated)
  ) {
    status = "strong";
  } else {
    status = "supported";
  }

  return {
    status,
    resourcePlans,
    findings,
    issues,
    supportedConnections,
    dataLimitations,
    affectedTagIds: sortUniqueCatalogTags(affectedTagSet),
    priorities,
    summary: {
      mismatchCount,
      gapCount,
      conditionalCount,
      unknownCount,
      supportedCount,
      activeEvidenceCount,
      catalogOptionCount,
    },
    unresolvedSlotIds: sortUniqueAscii(unresolvedSlotIds),
    ignoredCustomTagIds: sortUniqueAscii(ignoredCustomTags),
  };
}

/**
 * Lightweight profile-idea focus evaluation using catalog damage conversions only
 * (no M3 rules, no active slots, no passive tree nodes).
 */
export function evaluateBuildProfileOrientation(
  input: BuildProfileFocusInput,
  catalog: ProfilePlausibilityCatalog | ProfilePlausibilityCatalogIndex,
): BuildProfileFocusResult {
  const base = evaluateBuildProfileFocus(input);
  const { archetype, combatStyle, damage } = base.groups;
  if (
    damage.countedTagIds.length <= 1 ||
    (!archetype.count && !combatStyle.count)
  ) {
    return base;
  }

  const index =
    "kind" in catalog ? catalog : createProfilePlausibilityCatalogIndex(catalog);
  const supportedConnections: ProfileFocusEvidence["supportedConnections"][number][] =
    [];

  const addConnection = (tagIds: readonly string[], damageTag: string) => {
    const lists = tagIds.map((tag) => index.skillIdsByFocusTag.get(tag) ?? []);
    const skillIds = intersectSortedSkillIds(lists);
    if (skillIds.length === 0) return;
    const conversions = skillIds
      .flatMap((skillId) => index.conversionsBySkillId.get(skillId) ?? [])
      .filter(
        (c) =>
          c.from === damageTag || c.targets.some((t) => t.to === damageTag),
      );
    if (conversions.length > 0) {
      supportedConnections.push({ tagIds, evidence: { conversions } });
    }
  };

  if (archetype.count && combatStyle.count) {
    for (const a of archetype.countedTagIds) {
      for (const cs of combatStyle.countedTagIds) {
        for (const d of damage.countedTagIds) {
          addConnection([a, cs, d], d);
        }
      }
    }
  } else if (archetype.count) {
    for (const a of archetype.countedTagIds) {
      for (const d of damage.countedTagIds) {
        addConnection([a, d], d);
      }
    }
  } else {
    for (const cs of combatStyle.countedTagIds) {
      for (const d of damage.countedTagIds) {
        addConnection([cs, d], d);
      }
    }
  }

  return supportedConnections.length > 0
    ? evaluateBuildProfileFocus(input, { supportedConnections })
    : base;
}
