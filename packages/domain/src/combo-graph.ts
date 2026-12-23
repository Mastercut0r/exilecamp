import {
  getActiveSupportVariant,
  type BuildPlan,
  type BuildSkillSlot,
  type SkillRole,
} from "./build-plan.js";
import type {
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import {
  isSupportCompatible,
  matchesSupportFilter,
  type SupportFilterOptions,
} from "./support-compatibility.js";

export interface ComboCatalog {
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
}

export type ComboMechanicSource =
  | { readonly kind: "skill"; readonly skillId: string }
  | { readonly kind: "socketedSkill"; readonly skillId: string }
  | { readonly kind: "support"; readonly supportId: string };

export interface SlotMechanicEntry {
  readonly mechanic: MechanicTag;
  /** All sources in this slot (skill and/or active supports) contributing this mechanic. */
  readonly sources: readonly ComboMechanicSource[];
}

export interface ResolvedBuildSlotMechanics {
  readonly slotId: string;
  readonly role: SkillRole;
  readonly skillId: string;
  readonly skill: SkillDefinition;
  readonly activeVariantId?: string;
  readonly activeSupports: readonly SupportDefinition[];
  readonly activeSocketedSkills: readonly SkillDefinition[];
  readonly produces: readonly SlotMechanicEntry[];
  readonly consumes: readonly SlotMechanicEntry[];
}

export interface ComboLink {
  readonly mechanic: MechanicTag;
  readonly producerSlotId: string;
  readonly producerSkillId: string;
  readonly producerSources: readonly ComboMechanicSource[];
  readonly consumerSlotId: string;
  readonly consumerSkillId: string;
  readonly consumerSources: readonly ComboMechanicSource[];
  /** True when the same build slot both produces and consumes this mechanic. */
  readonly isSelfLink: boolean;
}

export interface ComboSlotReference {
  readonly slotId: string;
  readonly skillId: string;
  readonly sources: readonly ComboMechanicSource[];
}

export interface SuggestedProducerSkill {
  readonly skill: SkillDefinition;
  /** Active `BuildPlan.focusTags` matched by this skill (in focusTags order). */
  readonly matchedFocusTags: readonly string[];
  /** Transparent profile match score (`matchedFocusTags.length`). */
  readonly profileScore: number;
  /** True when at least one active `focusTag` matched this skill. */
  readonly matchesProfile: boolean;
}

export interface SuggestedProducerSupport {
  readonly support: SupportDefinition;
  /**
   * Build slot IDs where this support is RPN-compatible alongside the slot's
   * skill and active supports (respecting `gemFamily` and `addSkillTypes`).
   */
  readonly compatibleSlotIds: readonly string[];
  /**
   * True if this support (or another support in the same `gemFamily`) is
   * already socketed in an active slot of the build.
   */
  readonly alreadyUsedInBuild: boolean;
}

export interface ComboGapSuggestions {
  readonly skills: readonly SuggestedProducerSkill[];
  readonly supports: readonly SuggestedProducerSupport[];
}

export interface MissingComboMechanic {
  readonly mechanic: MechanicTag;
  /** Slot IDs in the build that consume this mechanic without an active producer. */
  readonly consumerSlotIds: readonly string[];
  /** Detailed consumer references per slot (including skill vs. support source). */
  readonly consumers: readonly ComboSlotReference[];
  readonly suggestions: ComboGapSuggestions;
}

export interface UnconsumedComboMechanic {
  readonly mechanic: MechanicTag;
  /** Slot IDs in the build that produce this mechanic without an active consumer. */
  readonly producerSlotIds: readonly string[];
  /** Detailed producer references per slot (including skill vs. support source). */
  readonly producers: readonly ComboSlotReference[];
}

export interface MacroComboAnalysis {
  /** Resolved mechanics for every build slot with a known `skillId` (in slot order). */
  readonly slots: readonly ResolvedBuildSlotMechanics[];
  /** All fulfilled Producer -> Consumer links (including self-links marked `isSelfLink: true`). */
  readonly links: readonly ComboLink[];
  /** Consumed mechanics that have no producer in the build, with actionable suggestions. */
  readonly missingMechanics: readonly MissingComboMechanic[];
  /** Produced mechanics that currently have no consumer in the build. */
  readonly unconsumedMechanics: readonly UnconsumedComboMechanic[];
  /** Deterministically sorted unique mechanics produced across all resolved slots. */
  readonly producedMechanics: readonly MechanicTag[];
  /** Deterministically sorted unique mechanics consumed across all resolved slots. */
  readonly consumedMechanics: readonly MechanicTag[];
  /** Slot IDs skipped because `skillId` was empty or not found in the catalog. */
  readonly unresolvedSlotIds: readonly string[];
}

export interface SuggestProducerSkillsOptions {
  readonly focusTags?: readonly string[];
  readonly excludedSkillIds?: ReadonlySet<string>;
  readonly preferredWeaponRequirements?: ReadonlySet<string>;
  readonly limit?: number;
}

export interface SuggestProducerSupportsOptions {
  readonly supportFilter?: SupportFilterOptions;
  /**
   * When `true` (default), only returns supports that are RPN-compatible with
   * at least one resolved slot in the current build.
   */
  readonly requireCompatibleSlot?: boolean;
  readonly limit?: number;
}

export interface ComboSuggestionOptions {
  /** Maximum number of producer skill suggestions per missing mechanic. */
  readonly maxSkillSuggestions?: number;
  /** Maximum number of producer support suggestions per missing mechanic. */
  readonly maxSupportSuggestions?: number;
  /** Optional Lineage / Tier filter forwarded to support suggestions. */
  readonly supportFilter?: SupportFilterOptions;
  /**
   * When `true` (default), only suggest supports that are RPN-compatible with
   * at least one resolved slot in the current build.
   */
  readonly requireCompatibleSlot?: boolean;
  /**
   * When `true` (default), excludes skills already placed in the build from
   * producer skill suggestions.
   */
  readonly excludeBuildSkills?: boolean;
}

const GENERIC_WEAPON_REQUIREMENTS = new Set<string>([
  "anymartialweapon",
  "anyweapon",
]);

function normalizeTag(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function buildSkillNormalizedTagSet(skill: SkillDefinition): ReadonlySet<string> {
  const normalized = new Set<string>();
  const addAll = (values: readonly string[]) => {
    for (const value of values) {
      const token = normalizeTag(value);
      if (token.length > 0) {
        normalized.add(token);
      }
    }
  };

  addAll(skill.tags);
  addAll(skill.skillTypes);
  addAll(skill.weaponRequirements);
  const gemTypeToken = normalizeTag(skill.gemType);
  if (gemTypeToken.length > 0) {
    normalized.add(gemTypeToken);
  }
  return normalized;
}

function collectPreferredWeaponRequirements(
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
): ReadonlySet<string> {
  const weapons = new Set<string>();
  for (const slot of resolvedSlots) {
    for (const weapon of slot.skill.weaponRequirements) {
      const normalized = normalizeTag(weapon);
      if (
        normalized.length > 0 &&
        !GENERIC_WEAPON_REQUIREMENTS.has(normalized)
      ) {
        weapons.add(normalized);
      }
    }
  }
  return weapons;
}

function countWeaponOverlap(
  skill: SkillDefinition,
  preferredWeapons: ReadonlySet<string>,
): number {
  if (preferredWeapons.size === 0 || skill.weaponRequirements.length === 0) {
    return 0;
  }
  let matches = 0;
  for (const weapon of skill.weaponRequirements) {
    const normalized = normalizeTag(weapon);
    if (preferredWeapons.has(normalized)) {
      matches += 1;
    }
  }
  return matches;
}

function addMechanicSource(
  map: Map<MechanicTag, ComboMechanicSource[]>,
  mechanic: MechanicTag,
  source: ComboMechanicSource,
): void {
  const existing = map.get(mechanic);
  if (existing) {
    existing.push(source);
  } else {
    map.set(mechanic, [source]);
  }
}

function toSortedSlotMechanicEntries(
  map: Map<MechanicTag, ComboMechanicSource[]>,
): readonly SlotMechanicEntry[] {
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .map(([mechanic, sources]) => ({ mechanic, sources }));
}

function indexById<T extends { readonly id: string }>(
  items: readonly T[],
): ReadonlyMap<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return map;
}

/**
 * Resolves the effective produced and consumed mechanics for a single build skill
 * slot by combining the active skill with its currently active support variant
 * (`addsProduces` and `addsConsumes`).
 *
 * Returns `undefined` when the slot has no `skillId` or the skill is missing
 * from `skillsById`.
 */
export function resolveSlotMechanics(
  slot: BuildSkillSlot,
  skillsById: ReadonlyMap<string, SkillDefinition>,
  supportsById: ReadonlyMap<string, SupportDefinition>,
): ResolvedBuildSlotMechanics | undefined {
  if (!slot.skillId) {
    return undefined;
  }

  const skill = skillsById.get(slot.skillId);
  if (!skill) {
    return undefined;
  }

  const activeVariant = getActiveSupportVariant(slot);
  const activeSupports: SupportDefinition[] = [];
  const seenSupportIds = new Set<string>();
  const activeSocketedSkills: SkillDefinition[] = [];
  const seenSocketedSkillIds = new Set<string>();

  if (activeVariant) {
    for (const supportId of activeVariant.supportIds) {
      if (seenSupportIds.has(supportId)) {
        continue;
      }
      seenSupportIds.add(supportId);
      const support = supportsById.get(supportId);
      if (support) {
        activeSupports.push(support);
      }
    }

    for (const socketedSkillId of activeVariant.socketedSkillIds ?? []) {
      if (
        seenSocketedSkillIds.has(socketedSkillId) ||
        socketedSkillId === skill.id
      ) {
        continue;
      }
      seenSocketedSkillIds.add(socketedSkillId);
      const socketedSkill = skillsById.get(socketedSkillId);
      if (socketedSkill) {
        activeSocketedSkills.push(socketedSkill);
      }
    }
  }

  const producesMap = new Map<MechanicTag, ComboMechanicSource[]>();
  const consumesMap = new Map<MechanicTag, ComboMechanicSource[]>();

  const skillSource: ComboMechanicSource = { kind: "skill", skillId: skill.id };
  for (const mechanic of skill.produces) {
    addMechanicSource(producesMap, mechanic, skillSource);
  }
  for (const mechanic of skill.consumes) {
    addMechanicSource(consumesMap, mechanic, skillSource);
  }

  for (const socketedSkill of activeSocketedSkills) {
    const socketedSource: ComboMechanicSource = {
      kind: "socketedSkill",
      skillId: socketedSkill.id,
    };
    for (const mechanic of socketedSkill.produces) {
      addMechanicSource(producesMap, mechanic, socketedSource);
    }
    for (const mechanic of socketedSkill.consumes) {
      addMechanicSource(consumesMap, mechanic, socketedSource);
    }
  }

  for (const support of activeSupports) {
    const supportSource: ComboMechanicSource = {
      kind: "support",
      supportId: support.id,
    };
    for (const mechanic of support.addsProduces) {
      addMechanicSource(producesMap, mechanic, supportSource);
    }
    for (const mechanic of support.addsConsumes) {
      addMechanicSource(consumesMap, mechanic, supportSource);
    }
  }

  return {
    slotId: slot.id,
    role: slot.role,
    skillId: skill.id,
    skill,
    ...(activeVariant ? { activeVariantId: activeVariant.id } : {}),
    activeSupports,
    activeSocketedSkills,
    produces: toSortedSlotMechanicEntries(producesMap),
    consumes: toSortedSlotMechanicEntries(consumesMap),
  };
}

/**
 * Returns candidate active skills that produce `mechanic`, prioritized by
 * `focusTags` (without hard-excluding off-profile options) and deterministically
 * ordered.
 */
export function suggestProducerSkillsForMechanic(
  mechanic: MechanicTag,
  allSkills: readonly SkillDefinition[],
  options: SuggestProducerSkillsOptions = {},
): readonly SuggestedProducerSkill[] {
  const excludedSkillIds = options.excludedSkillIds ?? new Set<string>();
  const preferredWeapons =
    options.preferredWeaponRequirements ?? new Set<string>();

  const normalizedFocusTags: { readonly raw: string; readonly norm: string }[] =
    [];
  const seenNormalizedFocus = new Set<string>();
  for (const rawTag of options.focusTags ?? []) {
    const norm = normalizeTag(rawTag);
    if (norm.length > 0 && !seenNormalizedFocus.has(norm)) {
      seenNormalizedFocus.add(norm);
      normalizedFocusTags.push({ raw: rawTag, norm });
    }
  }

  const scored: {
    readonly suggestion: SuggestedProducerSkill;
    readonly weaponOverlap: number;
  }[] = [];

  for (const skill of allSkills) {
    if (excludedSkillIds.has(skill.id)) {
      continue;
    }
    if (!skill.produces.includes(mechanic)) {
      continue;
    }

    const skillTagSet = buildSkillNormalizedTagSet(skill);
    const matchedFocusTags: string[] = [];
    for (const entry of normalizedFocusTags) {
      if (skillTagSet.has(entry.norm)) {
        matchedFocusTags.push(entry.raw);
      }
    }

    const profileScore = matchedFocusTags.length;
    scored.push({
      suggestion: {
        skill,
        matchedFocusTags,
        profileScore,
        matchesProfile: profileScore > 0,
      },
      weaponOverlap: countWeaponOverlap(skill, preferredWeapons),
    });
  }

  scored.sort((a, b) => {
    if (a.suggestion.profileScore !== b.suggestion.profileScore) {
      return b.suggestion.profileScore - a.suggestion.profileScore;
    }
    if (a.weaponOverlap !== b.weaponOverlap) {
      return b.weaponOverlap - a.weaponOverlap;
    }
    if (a.suggestion.skill.isCurated !== b.suggestion.skill.isCurated) {
      return a.suggestion.skill.isCurated ? -1 : 1;
    }
    const nameCmp = a.suggestion.skill.name.localeCompare(
      b.suggestion.skill.name,
      "en",
    );
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.suggestion.skill.id.localeCompare(b.suggestion.skill.id, "en");
  });

  const results = scored.map((entry) => entry.suggestion);
  if (options.limit !== undefined && options.limit >= 0) {
    return results.slice(0, options.limit);
  }
  return results;
}

function compareSupportTierForSuggestion(
  a: SupportDefinition,
  b: SupportDefinition,
): number {
  const aHasTier = a.tier > 0;
  const bHasTier = b.tier > 0;
  if (aHasTier !== bHasTier) {
    return aHasTier ? -1 : 1;
  }
  if (a.tier !== b.tier) {
    return a.tier - b.tier;
  }
  return 0;
}

/**
 * Returns candidate supports that add `mechanic` to `addsProduces`, checked
 * against the resolved build slots via the RPN compatibility engine (`S2.1`)
 * and deterministically ordered.
 */
export function suggestProducerSupportsForMechanic(
  mechanic: MechanicTag,
  allSupports: readonly SupportDefinition[],
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
  options: SuggestProducerSupportsOptions = {},
): readonly SuggestedProducerSupport[] {
  const requireCompatibleSlot = options.requireCompatibleSlot ?? true;

  const usedSupportIds = new Set<string>();
  const usedGemFamilies = new Set<string>();
  for (const slot of resolvedSlots) {
    for (const support of slot.activeSupports) {
      usedSupportIds.add(support.id);
      if (support.gemFamily.length > 0) {
        usedGemFamilies.add(support.gemFamily);
      }
    }
  }

  const candidates: SuggestedProducerSupport[] = [];

  for (const support of allSupports) {
    if (!support.addsProduces.includes(mechanic)) {
      continue;
    }
    if (!matchesSupportFilter(support, options.supportFilter)) {
      continue;
    }

    const compatibleSlotIds: string[] = [];
    for (const slot of resolvedSlots) {
      if (isSupportCompatible(slot.skill, support, slot.activeSupports)) {
        compatibleSlotIds.push(slot.slotId);
      }
    }

    if (requireCompatibleSlot && compatibleSlotIds.length === 0) {
      continue;
    }

    const alreadyUsedInBuild =
      usedSupportIds.has(support.id) ||
      (support.gemFamily.length > 0 && usedGemFamilies.has(support.gemFamily));

    candidates.push({
      support,
      compatibleSlotIds,
      alreadyUsedInBuild,
    });
  }

  candidates.sort((a, b) => {
    const aHasSlot = a.compatibleSlotIds.length > 0;
    const bHasSlot = b.compatibleSlotIds.length > 0;
    if (aHasSlot !== bHasSlot) {
      return aHasSlot ? -1 : 1;
    }
    if (a.alreadyUsedInBuild !== b.alreadyUsedInBuild) {
      return a.alreadyUsedInBuild ? 1 : -1;
    }
    if (a.support.isLineage !== b.support.isLineage) {
      return a.support.isLineage ? 1 : -1;
    }
    if (a.compatibleSlotIds.length !== b.compatibleSlotIds.length) {
      return b.compatibleSlotIds.length - a.compatibleSlotIds.length;
    }
    if (a.support.isCurated !== b.support.isCurated) {
      return a.support.isCurated ? -1 : 1;
    }
    const tierCmp = compareSupportTierForSuggestion(a.support, b.support);
    if (tierCmp !== 0) {
      return tierCmp;
    }
    const nameCmp = a.support.name.localeCompare(b.support.name, "en");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.support.id.localeCompare(b.support.id, "en");
  });

  if (options.limit !== undefined && options.limit >= 0) {
    return candidates.slice(0, options.limit);
  }
  return candidates;
}

function resolveBuildSlots(
  skillSlots: readonly BuildSkillSlot[],
  catalog: ComboCatalog,
): {
  readonly resolvedSlots: readonly ResolvedBuildSlotMechanics[];
  readonly unresolvedSlotIds: readonly string[];
} {
  const skillsById = indexById(catalog.skills);
  const supportsById = indexById(catalog.supports);

  const resolvedSlots: ResolvedBuildSlotMechanics[] = [];
  const unresolvedSlotIds: string[] = [];

  for (const slot of skillSlots) {
    const resolved = resolveSlotMechanics(slot, skillsById, supportsById);
    if (resolved) {
      resolvedSlots.push(resolved);
    } else {
      unresolvedSlotIds.push(slot.id);
    }
  }

  return { resolvedSlots, unresolvedSlotIds };
}

function buildSuggestionsForMechanic(
  mechanic: MechanicTag,
  focusTags: readonly string[],
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
  catalog: ComboCatalog,
  options: ComboSuggestionOptions,
): ComboGapSuggestions {
  const excludeBuildSkills = options.excludeBuildSkills ?? true;
  const excludedSkillIds = excludeBuildSkills
    ? new Set(resolvedSlots.map((slot) => slot.skillId))
    : new Set<string>();
  const preferredWeaponRequirements =
    collectPreferredWeaponRequirements(resolvedSlots);

  const skills = suggestProducerSkillsForMechanic(mechanic, catalog.skills, {
    focusTags,
    excludedSkillIds,
    preferredWeaponRequirements,
    ...(options.maxSkillSuggestions !== undefined
      ? { limit: options.maxSkillSuggestions }
      : {}),
  });

  const supports = suggestProducerSupportsForMechanic(
    mechanic,
    catalog.supports,
    resolvedSlots,
    {
      ...(options.supportFilter ? { supportFilter: options.supportFilter } : {}),
      ...(options.requireCompatibleSlot !== undefined
        ? { requireCompatibleSlot: options.requireCompatibleSlot }
        : {}),
      ...(options.maxSupportSuggestions !== undefined
        ? { limit: options.maxSupportSuggestions }
        : {}),
    },
  );

  return { skills, supports };
}

/**
 * Standalone helper to fetch prioritized producer skill & RPN-compatible support
 * suggestions for a single mechanic in the context of a `BuildPlan`.
 */
export function suggestComboFillers(
  mechanic: MechanicTag,
  plan: Pick<BuildPlan, "focusTags" | "skillSlots">,
  catalog: ComboCatalog,
  options: ComboSuggestionOptions = {},
): ComboGapSuggestions {
  const { resolvedSlots } = resolveBuildSlots(plan.skillSlots, catalog);
  return buildSuggestionsForMechanic(
    mechanic,
    plan.focusTags,
    resolvedSlots,
    catalog,
    options,
  );
}

/**
 * Analyzes a `BuildPlan`'s skill slots (including active support variants) to:
 * 1. Identify all fulfilled `Producer -> Consumer` links (including self-links
 *    marked with `isSelfLink: true`),
 * 2. Detect open/missing consumed mechanics along with profile-prioritized
 *    producer skill suggestions and RPN-compatible support suggestions,
 * 3. Surface unconsumed produced mechanics for incremental / opener-first flows.
 */
export function analyzeMacroCombos(
  plan: Pick<BuildPlan, "focusTags" | "skillSlots">,
  catalog: ComboCatalog,
  options: ComboSuggestionOptions = {},
): MacroComboAnalysis {
  const { resolvedSlots, unresolvedSlotIds } = resolveBuildSlots(
    plan.skillSlots,
    catalog,
  );

  const producersByMechanic = new Map<MechanicTag, ComboSlotReference[]>();
  const consumersByMechanic = new Map<MechanicTag, ComboSlotReference[]>();

  for (const slot of resolvedSlots) {
    for (const entry of slot.produces) {
      const ref: ComboSlotReference = {
        slotId: slot.slotId,
        skillId: slot.skillId,
        sources: entry.sources,
      };
      const list = producersByMechanic.get(entry.mechanic);
      if (list) {
        list.push(ref);
      } else {
        producersByMechanic.set(entry.mechanic, [ref]);
      }
    }

    for (const entry of slot.consumes) {
      const ref: ComboSlotReference = {
        slotId: slot.slotId,
        skillId: slot.skillId,
        sources: entry.sources,
      };
      const list = consumersByMechanic.get(entry.mechanic);
      if (list) {
        list.push(ref);
      } else {
        consumersByMechanic.set(entry.mechanic, [ref]);
      }
    }
  }

  const links: ComboLink[] = [];
  const missingMechanics: MissingComboMechanic[] = [];
  const unconsumedMechanics: UnconsumedComboMechanic[] = [];

  const consumedMechanics = [...consumersByMechanic.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  );
  const producedMechanics = [...producersByMechanic.keys()].sort((a, b) =>
    a.localeCompare(b, "en"),
  );

  for (const mechanic of consumedMechanics) {
    const consumers = consumersByMechanic.get(mechanic) ?? [];
    const producers = producersByMechanic.get(mechanic);

    if (!producers || producers.length === 0) {
      const suggestions = buildSuggestionsForMechanic(
        mechanic,
        plan.focusTags,
        resolvedSlots,
        catalog,
        options,
      );
      missingMechanics.push({
        mechanic,
        consumerSlotIds: consumers.map((ref) => ref.slotId),
        consumers,
        suggestions,
      });
      continue;
    }

    for (const producer of producers) {
      for (const consumer of consumers) {
        links.push({
          mechanic,
          producerSlotId: producer.slotId,
          producerSkillId: producer.skillId,
          producerSources: producer.sources,
          consumerSlotId: consumer.slotId,
          consumerSkillId: consumer.skillId,
          consumerSources: consumer.sources,
          isSelfLink: producer.slotId === consumer.slotId,
        });
      }
    }
  }

  links.sort((a, b) => {
    const mechanicCmp = a.mechanic.localeCompare(b.mechanic, "en");
    if (mechanicCmp !== 0) {
      return mechanicCmp;
    }
    if (a.isSelfLink !== b.isSelfLink) {
      return a.isSelfLink ? 1 : -1;
    }
    const prodCmp = a.producerSlotId.localeCompare(b.producerSlotId, "en");
    if (prodCmp !== 0) {
      return prodCmp;
    }
    return a.consumerSlotId.localeCompare(b.consumerSlotId, "en");
  });

  for (const mechanic of producedMechanics) {
    if (consumersByMechanic.has(mechanic)) {
      continue;
    }
    const producers = producersByMechanic.get(mechanic) ?? [];
    unconsumedMechanics.push({
      mechanic,
      producerSlotIds: producers.map((ref) => ref.slotId),
      producers,
    });
  }

  return {
    slots: resolvedSlots,
    links,
    missingMechanics,
    unconsumedMechanics,
    producedMechanics,
    consumedMechanics,
    unresolvedSlotIds,
  };
}
