import { getGainedMechanics, NO_CHARGE_CHANGES, type ChargeGains } from "./charge-gains.js";
import {
  describeSupportMechanicProduction,
  normalizeComboTag,
} from "./combo-descriptions.js";
import type {
  ComboCatalog,
  ComboGapSuggestions,
  ComboSuggestionOptions,
  RecommendedSupportSlot,
  ResolvedBuildSlotMechanics,
  SkillWeaponCompatibility,
  SuggestProducerSkillsOptions,
  SuggestProducerSupportsOptions,
  SuggestedProducerSkill,
  SuggestedProducerSupport,
  SuggestedProducerSupportFamily,
  SuggestedSupportVariantInfo,
} from "./combo-types.js";
import type {
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import { getMechanicTaxonomy } from "./mechanic-taxonomy.js";
import {
  isSpiritBoardSkill,
  resolveSkillFocus,
  type SkillFocus,
} from "./skill-categorization.js";
import {
  groupSupportsByFamily,
  isSupportCompatible,
  matchesSupportFilter,
} from "./support-compatibility.js";
import { formatWeaponRequirementSummary } from "./weapon-names.js";

const GENERIC_WEAPON_REQUIREMENTS = new Set<string>([
  "anymartialweapon",
  "anymeleemartialweapon",
  "anymeleemartialweaponorunarmed",
  "anynontalismanmartialweapon",
  "anynontalismanmeleemartialweapon",
  "anyweapon",
]);

const MARTIAL_WEAPON_REQUIREMENTS = new Set<string>([
  "bow",
  "crossbow",
  "dagger",
  "daggerparryingshield",
  "dualdaggers",
  "dualswords",
  "onehandmace",
  "onehandsword",
  "quarterstaff",
  "spear",
  "talisman",
  "twohandmace",
  "twohandsword",
]);

const MELEE_MARTIAL_WEAPON_REQUIREMENTS = new Set<string>([
  "dagger",
  "daggerparryingshield",
  "dualdaggers",
  "dualswords",
  "onehandmace",
  "onehandsword",
  "quarterstaff",
  "spear",
  "talisman",
  "twohandmace",
  "twohandsword",
]);

const SHIELD_WEAPON_REQUIREMENTS = new Set<string>([
  "anyshield",
  "armouredshield",
  "daggerparryingshield",
]);

const STANDARD_MAX_SOCKETS = 5;
const MAX_RECOMMENDED_SUPPORT_SLOTS = 2;

function buildSkillNormalizedTagSet(skill: SkillDefinition): ReadonlySet<string> {
  const normalized = new Set<string>();
  const addAll = (values: readonly string[]) => {
    for (const value of values) {
      const token = normalizeComboTag(value);
      if (token.length > 0) {
        normalized.add(token);
      }
    }
  };

  addAll(skill.tags);
  addAll(skill.skillTypes);
  addAll(skill.weaponRequirements);
  const gemTypeToken = normalizeComboTag(skill.gemType);
  if (gemTypeToken.length > 0) {
    normalized.add(gemTypeToken);
  }
  return normalized;
}

function collectPreferredWeaponRequirements(
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
): ReadonlySet<string> {
  const weapons = new Set<string>();
  const addWeapons = (reqs: readonly string[]) => {
    for (const weapon of reqs) {
      const normalized = normalizeComboTag(weapon);
      if (
        normalized.length > 0 &&
        !GENERIC_WEAPON_REQUIREMENTS.has(normalized)
      ) {
        weapons.add(normalized);
      }
    }
  };

  for (const slot of resolvedSlots) {
    addWeapons(slot.skill.weaponRequirements);
    for (const socketed of slot.activeSocketedSkills) {
      addWeapons(socketed.weaponRequirements);
    }
  }
  return weapons;
}

function isWeaponRequirementSatisfiedByBuild(
  normalizedReq: string,
  normalizedPreferredWeapons: ReadonlySet<string>,
): "matched" | "generic" | "none" {
  if (normalizedPreferredWeapons.has(normalizedReq)) {
    return "matched";
  }

  if (normalizedReq === "anyweapon") {
    return "generic";
  }

  if (normalizedReq === "anymartialweapon") {
    for (const weapon of normalizedPreferredWeapons) {
      if (MARTIAL_WEAPON_REQUIREMENTS.has(weapon)) {
        return "generic";
      }
    }
    return "none";
  }

  if (normalizedReq === "anymeleemartialweapon") {
    for (const weapon of normalizedPreferredWeapons) {
      if (MELEE_MARTIAL_WEAPON_REQUIREMENTS.has(weapon)) {
        return "generic";
      }
    }
    return "none";
  }

  if (normalizedReq === "anymeleemartialweaponorunarmed") {
    for (const weapon of normalizedPreferredWeapons) {
      if (
        MELEE_MARTIAL_WEAPON_REQUIREMENTS.has(weapon) ||
        weapon === "unarmed"
      ) {
        return "generic";
      }
    }
    return "none";
  }

  if (normalizedReq === "anynontalismanmartialweapon") {
    for (const weapon of normalizedPreferredWeapons) {
      if (weapon !== "talisman" && MARTIAL_WEAPON_REQUIREMENTS.has(weapon)) {
        return "generic";
      }
    }
    return "none";
  }

  if (normalizedReq === "anynontalismanmeleemartialweapon") {
    for (const weapon of normalizedPreferredWeapons) {
      if (
        weapon !== "talisman" &&
        MELEE_MARTIAL_WEAPON_REQUIREMENTS.has(weapon)
      ) {
        return "generic";
      }
    }
    return "none";
  }

  if (normalizedReq === "anyshield" || normalizedReq === "armouredshield") {
    for (const weapon of normalizedPreferredWeapons) {
      if (SHIELD_WEAPON_REQUIREMENTS.has(weapon)) {
        return "matched";
      }
    }
    return "none";
  }

  return "none";
}

function classifySkillWeaponCompatibility(
  skill: SkillDefinition,
  normalizedPreferredWeapons: ReadonlySet<string>,
): {
  readonly weaponCompatibility: SkillWeaponCompatibility;
  readonly requiresWeaponSwap: boolean;
  readonly weaponOverlap: number;
  readonly weaponLabel?: LocalizedText;
} {
  const weaponLabel = formatWeaponRequirementSummary(skill.weaponRequirements);

  // If the skill has no weapon requirement, or the build has not committed to a specific weapon yet
  // (e.g. pure spellcasters or a single generic Herald), no weapon swap is required.
  if (
    skill.weaponRequirements.length === 0 ||
    normalizedPreferredWeapons.size === 0
  ) {
    return {
      weaponCompatibility: "generic",
      requiresWeaponSwap: false,
      weaponOverlap: 0,
      ...(weaponLabel ? { weaponLabel } : {}),
    };
  }

  let matchedCount = 0;
  let genericSatisfied = false;

  for (const weapon of skill.weaponRequirements) {
    const normalized = normalizeComboTag(weapon);
    const status = isWeaponRequirementSatisfiedByBuild(
      normalized,
      normalizedPreferredWeapons,
    );
    if (status === "matched") {
      matchedCount += 1;
    } else if (status === "generic") {
      genericSatisfied = true;
    }
  }

  if (matchedCount > 0) {
    return {
      weaponCompatibility: "matched",
      requiresWeaponSwap: false,
      weaponOverlap: matchedCount,
      ...(weaponLabel ? { weaponLabel } : {}),
    };
  }

  if (genericSatisfied) {
    return {
      weaponCompatibility: "generic",
      requiresWeaponSwap: false,
      weaponOverlap: 0,
      ...(weaponLabel ? { weaponLabel } : {}),
    };
  }

  return {
    weaponCompatibility: "swap",
    requiresWeaponSwap: true,
    weaponOverlap: 0,
    ...(weaponLabel ? { weaponLabel } : {}),
  };
}

/**
 * Returns candidate active skills that produce one of `mechanics`, classified by weapon
 * compatibility (`matched` / `generic` vs. `swap`), prioritized by weapon
 * compatibility and `focusTags` (without hard-excluding off-profile options),
 * and deterministically ordered.
 */
export function suggestProducerSkillsForMechanics(
  mechanics: readonly MechanicTag[],
  allSkills: readonly SkillDefinition[],
  options: SuggestProducerSkillsOptions = {},
): readonly SuggestedProducerSkill[] {
  const excludedSkillIds = options.excludedSkillIds ?? new Set<string>();
  const normalizedPreferredWeapons = new Set<string>();
  for (const weapon of options.preferredWeaponRequirements ?? []) {
    const norm = normalizeComboTag(weapon);
    if (norm.length > 0 && !GENERIC_WEAPON_REQUIREMENTS.has(norm)) {
      normalizedPreferredWeapons.add(norm);
    }
  }

  const normalizedFocusTags: { readonly raw: string; readonly norm: string }[] =
    [];
  const seenNormalizedFocus = new Set<string>();
  for (const rawTag of options.focusTags ?? []) {
    const norm = normalizeComboTag(rawTag);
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
    const gained = getGainedMechanics(skill.produces, options.chargeGains ?? NO_CHARGE_CHANGES);
    if (!gained.some((mechanic) => mechanics.includes(mechanic))) {
      continue;
    }

    const skillTagSet = buildSkillNormalizedTagSet(skill);
    const matchedFocusTags: string[] = [];
    for (const entry of normalizedFocusTags) {
      if (skillTagSet.has(entry.norm)) {
        matchedFocusTags.push(entry.raw);
      }
    }

    const weaponInfo = classifySkillWeaponCompatibility(
      skill,
      normalizedPreferredWeapons,
    );
    const profileScore = matchedFocusTags.length;

    scored.push({
      suggestion: {
        skill,
        matchedFocusTags,
        profileScore,
        matchesProfile: profileScore > 0,
        weaponCompatibility: weaponInfo.weaponCompatibility,
        requiresWeaponSwap: weaponInfo.requiresWeaponSwap,
        ...(weaponInfo.weaponLabel ? { weaponLabel: weaponInfo.weaponLabel } : {}),
      },
      weaponOverlap: weaponInfo.weaponOverlap,
    });
  }

  scored.sort((a, b) => {
    // Weapon-compatible skills always rank ahead of weapon-swap skills
    if (
      a.suggestion.requiresWeaponSwap !== b.suggestion.requiresWeaponSwap
    ) {
      return a.suggestion.requiresWeaponSwap ? 1 : -1;
    }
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

const SLOT_FOCUS_SCORES: Readonly<Record<SkillFocus, number>> = {
  setup: 24,
  utility: 18,
  clear: 12,
  payoff: 0,
};

function buildSlotRecommendationReason(params: {
  readonly focus: SkillFocus;
  readonly isSpirit: boolean;
  readonly freeSockets: number;
  readonly matchedTriggerMechanics: readonly MechanicTag[];
}): LocalizedText {
  const { focus, isSpirit, freeSockets, matchedTriggerMechanics } = params;
  const fullSuffixEn = freeSockets === 0 ? " · sockets full" : "";
  const fullSuffixDe = freeSockets === 0 ? " · Sockel voll" : "";

  if (matchedTriggerMechanics.length > 0) {
    const firstTrigger = matchedTriggerMechanics[0]!;
    const tax = getMechanicTaxonomy(firstTrigger);
    const trigEn = tax.label.en;
    const trigDe = tax.label.de ?? tax.label.en;
    if (isSpirit) {
      return {
        en: `Produces ${trigEn} · Spirit${fullSuffixEn}`,
        de: `Liefert ${trigDe} · Wille${fullSuffixDe}`,
      };
    }
    const focusLabel =
      focus === "setup"
        ? { en: "Setup", de: "Setup" }
        : focus === "utility"
          ? { en: "Utility", de: "Utility" }
          : focus === "clear"
            ? { en: "Clear", de: "Clear" }
            : { en: "Payoff", de: "Payoff" };
    return {
      en: `Produces ${trigEn} · ${focusLabel.en}${fullSuffixEn}`,
      de: `Liefert ${trigDe} · ${focusLabel.de}${fullSuffixDe}`,
    };
  }

  if (isSpirit) {
    return {
      en: `Spirit buff${fullSuffixEn}`,
      de: `Wille-Stärkung${fullSuffixDe}`,
    };
  }

  switch (focus) {
    case "setup":
      return {
        en: `Recommended for Setup${fullSuffixEn}`,
        de: `Empfohlen für Setup${fullSuffixDe}`,
      };
    case "utility":
      return {
        en: `Recommended for Utility${fullSuffixEn}`,
        de: `Empfohlen für Utility${fullSuffixDe}`,
      };
    case "clear":
      return {
        en: `Fits Clear slot${fullSuffixEn}`,
        de: `Passt für Clear${fullSuffixDe}`,
      };
    case "payoff":
      return freeSockets > 0
        ? {
            en: "Active skill · free sockets",
            de: "Aktiver Skill · freie Sockel",
          }
        : {
            en: "Active skill · sockets full",
            de: "Aktiver Skill · Sockel voll",
          };
  }
}

/**
 * Ranks compatible build slots for a producer support family using transparent
 * heuristics:
 * 1. Trigger mechanic match (+35 if the slot already produces a required trigger)
 * 2. Active skill over Spirit buff (+30 vs. -25)
 * 3. Support focus (`setup` +24 > `utility` +18 > `clear` +12 > `payoff` +0)
 * 4. Free sockets (+2 per open socket up to 5; -15 if already at/above 5 sockets)
 */
export function rankCompatibleSlotsForSupportFamily(
  compatibleSlots: readonly ResolvedBuildSlotMechanics[],
  triggerMechanics: readonly MechanicTag[],
): {
  readonly rankedSlots: readonly RecommendedSupportSlot[];
  readonly recommendedSlots: readonly RecommendedSupportSlot[];
  readonly recommendedSlotIds: readonly string[];
  readonly otherCompatibleSlotIds: readonly string[];
} {
  const triggerSet = new Set<MechanicTag>(triggerMechanics);

  const scored = compatibleSlots.map((slot) => {
    const isSpirit = isSpiritBoardSkill(slot.skill);
    const focus = resolveSkillFocus(slot.role, slot.skill);
    const usedSockets =
      slot.activeSupports.length + slot.activeSocketedSkills.length;
    const freeSockets = Math.max(0, STANDARD_MAX_SOCKETS - usedSockets);

    const matchedTriggerMechanics: MechanicTag[] = [];
    if (triggerSet.size > 0) {
      for (const entry of slot.produces) {
        if (triggerSet.has(entry.mechanic)) {
          matchedTriggerMechanics.push(entry.mechanic);
        }
      }
    }
    const matchesTrigger = matchedTriggerMechanics.length > 0;

    let score = 0;
    if (matchesTrigger) {
      score += 35;
    }
    score += isSpirit ? -25 : 30;
    score += SLOT_FOCUS_SCORES[focus];
    score += freeSockets > 0 ? freeSockets * 2 : -15;

    const reason = buildSlotRecommendationReason({
      focus,
      isSpirit,
      freeSockets,
      matchedTriggerMechanics,
    });

    const entry: RecommendedSupportSlot = {
      slotId: slot.slotId,
      score,
      isSpirit,
      focus,
      freeSockets,
      matchesTrigger,
      matchedTriggerMechanics,
      reason,
    };

    return {
      entry,
      skillName: slot.skill.name,
    };
  });

  scored.sort((a, b) => {
    if (a.entry.score !== b.entry.score) {
      return b.entry.score - a.entry.score;
    }
    if (a.entry.isSpirit !== b.entry.isSpirit) {
      return a.entry.isSpirit ? 1 : -1;
    }
    if (a.entry.freeSockets !== b.entry.freeSockets) {
      return b.entry.freeSockets - a.entry.freeSockets;
    }
    const nameCmp = a.skillName.localeCompare(b.skillName, "en");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.entry.slotId.localeCompare(b.entry.slotId, "en");
  });

  const rankedSlots = scored.map((item) => item.entry);

  // Pick 1–2 best-fit slots:
  // - Never recommend a Spirit buff alongside an Active skill.
  // - If any slot directly matches a trigger mechanic, prioritize only trigger-matching slots (up to 2).
  const activeSlots = rankedSlots.filter((slot) => !slot.isSpirit);
  const candidatePool = activeSlots.length > 0 ? activeSlots : rankedSlots;
  const triggerMatchedPool = candidatePool.filter((slot) => slot.matchesTrigger);
  const selectionPool =
    triggerMatchedPool.length > 0 ? triggerMatchedPool : candidatePool;

  const recommendedSlots = selectionPool.slice(0, MAX_RECOMMENDED_SUPPORT_SLOTS);
  const recommendedIdSet = new Set(recommendedSlots.map((slot) => slot.slotId));
  const otherCompatibleSlotIds = rankedSlots
    .filter((slot) => !recommendedIdSet.has(slot.slotId))
    .map((slot) => slot.slotId);

  return {
    rankedSlots,
    recommendedSlots,
    recommendedSlotIds: recommendedSlots.map((slot) => slot.slotId),
    otherCompatibleSlotIds,
  };
}

function stripRomanSuffix(name: string): {
  readonly base: string;
  readonly numeral?: string;
} {
  const match = /^(.*)\s+(I|II|III|IV|V)$/.exec(name.trim());
  if (!match?.[1] || !match[2]) {
    return { base: name.trim() };
  }
  return { base: match[1].trim(), numeral: match[2] };
}

function buildCompactFamilyStageLabel(
  support: SupportDefinition,
  commonBaseName: string | undefined,
  gemFamily: string,
): string {
  const { base, numeral } = stripRomanSuffix(support.name);
  const baseLower = base.toLowerCase();
  const familyLower = gemFamily.trim().toLowerCase();
  const commonLower = commonBaseName?.trim().toLowerCase();

  if (numeral && (baseLower === familyLower || baseLower === commonLower)) {
    return support.isLineage ? `${numeral} · Lineage` : numeral;
  }

  if (baseLower === familyLower || baseLower === commonLower) {
    return support.isLineage ? "Lineage" : "I";
  }

  return support.isLineage ? `${support.name} · Lineage` : support.name;
}

function pickRepresentativeSupport(
  variants: readonly SuggestedSupportVariantInfo[],
  resolvedSlotsById: ReadonlyMap<string, ResolvedBuildSlotMechanics>,
): SupportDefinition {
  const sorted = [...variants].sort((a, b) => {
    if (a.support.isLineage !== b.support.isLineage) {
      return a.support.isLineage ? 1 : -1;
    }

    const aTriggers = a.support.triggerMechanics ?? [];
    const bTriggers = b.support.triggerMechanics ?? [];
    const aHasNoTrigger = aTriggers.length === 0;
    const bHasNoTrigger = bTriggers.length === 0;
    const aMatchesTrigger =
      !aHasNoTrigger &&
      a.compatibleSlotIds.some((slotId) => {
        const slot = resolvedSlotsById.get(slotId);
        return (
          slot !== undefined &&
          slot.produces.some((p) => aTriggers.includes(p.mechanic))
        );
      });
    const bMatchesTrigger =
      !bHasNoTrigger &&
      b.compatibleSlotIds.some((slotId) => {
        const slot = resolvedSlotsById.get(slotId);
        return (
          slot !== undefined &&
          slot.produces.some((p) => bTriggers.includes(p.mechanic))
        );
      });

    const aReady = aHasNoTrigger || aMatchesTrigger;
    const bReady = bHasNoTrigger || bMatchesTrigger;
    if (aReady !== bReady) {
      return aReady ? -1 : 1;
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

  return sorted[0]!.support;
}

/**
 * Returns producer support suggestions grouped by `gemFamily`, with:
 * - Compact stage/tier summaries (e.g. `Enduring Impact I/II` -> 1 family entry,
 *   `Armour Break I/II/III` -> 1 family entry `Break Endurance`),
 * - Concise 1-line localized trigger condition / mechanism summary,
 * - Transparent best-fit slot ranking (`recommendedSlotIds` [1–2] + `otherCompatibleSlotIds`).
 *
 * `options.limit` applies to **support families** (not raw tier variants) so a
 * 3-stage family never consumes 3 slots of the suggestion budget.
 */
export function suggestProducerSupportFamiliesForMechanics(
  mechanics: readonly MechanicTag[],
  allSupports: readonly SupportDefinition[],
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
  options: SuggestProducerSupportsOptions = {},
): readonly SuggestedProducerSupportFamily[] {
  // Fetch all matching raw supports without raw-tier truncation; limit applies per family below.
  const rawSupports = suggestProducerSupportsForMechanics(
    mechanics,
    allSupports,
    resolvedSlots,
    {
      ...(options.supportFilter ? { supportFilter: options.supportFilter } : {}),
      ...(options.requireCompatibleSlot !== undefined
        ? { requireCompatibleSlot: options.requireCompatibleSlot }
        : {}),
      ...(options.chargeGains ? { chargeGains: options.chargeGains } : {}),
    },
  );

  if (rawSupports.length === 0) {
    return [];
  }

  const rawById = new Map<string, SuggestedProducerSupport>(
    rawSupports.map((entry) => [entry.support.id, entry]),
  );
  const resolvedSlotsById = new Map<string, ResolvedBuildSlotMechanics>(
    resolvedSlots.map((slot) => [slot.slotId, slot]),
  );

  const grouped = groupSupportsByFamily(
    rawSupports.map((entry) => entry.support),
  );

  const families: SuggestedProducerSupportFamily[] = [];

  for (const group of grouped) {
    const regularVariants = group.supports.filter((s) => !s.isLineage);
    const basePool = regularVariants.length > 0 ? regularVariants : group.supports;
    const baseCounts = new Map<string, number>();
    for (const member of basePool) {
      const { base } = stripRomanSuffix(member.name);
      baseCounts.set(base, (baseCounts.get(base) ?? 0) + 1);
    }
    let commonBaseName: string | undefined;
    let bestBaseCount = 0;
    for (const [base, count] of baseCounts) {
      if (count > bestBaseCount) {
        bestBaseCount = count;
        commonBaseName = base;
      }
    }

    const variants: SuggestedSupportVariantInfo[] = group.supports.map(
      (support) => ({
        support,
        stageLabel: buildCompactFamilyStageLabel(
          support,
          commonBaseName,
          group.gemFamily,
        ),
        compatibleSlotIds: rawById.get(support.id)?.compatibleSlotIds ?? [],
      }),
    );

    const representative = pickRepresentativeSupport(
      variants,
      resolvedSlotsById,
    );

    const unionCompatibleSlotIds = new Set<string>();
    for (const variant of variants) {
      for (const slotId of variant.compatibleSlotIds) {
        unionCompatibleSlotIds.add(slotId);
      }
    }
    const compatibleSlots = resolvedSlots.filter((slot) =>
      unionCompatibleSlotIds.has(slot.slotId),
    );

    const triggerMechanics: readonly MechanicTag[] = [
      ...(representative.triggerMechanics ?? []),
    ].sort((a, b) => a.localeCompare(b, "en"));

    const slotRanking = rankCompatibleSlotsForSupportFamily(
      compatibleSlots,
      triggerMechanics,
    );

    const stageLabels: string[] = [];
    for (const variant of variants) {
      if (!stageLabels.includes(variant.stageLabel)) {
        stageLabels.push(variant.stageLabel);
      }
    }

    const tierSet = new Set<number>();
    for (const variant of variants) {
      if (variant.support.tier > 0) {
        tierSet.add(variant.support.tier);
      }
    }
    const tiers = [...tierSet].sort((a, b) => a - b);

    const alreadyUsedInBuild = variants.some(
      (variant) => rawById.get(variant.support.id)?.alreadyUsedInBuild === true,
    );

    const displayName: LocalizedText =
      variants.length === 1
        ? representative.localizedName
        : { en: group.gemFamily, de: group.gemFamily };

    const repBase = stripRomanSuffix(representative.name).base;
    const representativeBaseName =
      variants.length > 1 &&
      repBase.toLowerCase() !== group.gemFamily.trim().toLowerCase()
        ? repBase
        : undefined;

    const gained = getGainedMechanics(
      representative.addsProduces,
      options.chargeGains ?? NO_CHARGE_CHANGES,
    );
    const conditions = mechanics
      .filter((mechanic) => gained.includes(mechanic))
      .map((mechanic) => describeSupportMechanicProduction(representative, mechanic));
    const conditionSummary: LocalizedText = {
      en: [...new Set(conditions.map(({ en }) => en))].join(" "),
      de: [...new Set(conditions.map(({ en, de }) => de ?? en))].join(" "),
    };

    families.push({
      gemFamily: group.gemFamily,
      displayName,
      ...(representativeBaseName ? { representativeBaseName } : {}),
      representative,
      variants,
      stageLabels,
      tiers,
      hasLineage: group.hasLineage,
      isLineageOnly: group.isLineageOnly,
      alreadyUsedInBuild,
      triggerMechanics,
      conditionSummary,
      compatibleSlotIds: slotRanking.rankedSlots.map((slot) => slot.slotId),
      recommendedSlotIds: slotRanking.recommendedSlotIds,
      otherCompatibleSlotIds: slotRanking.otherCompatibleSlotIds,
      rankedSlots: slotRanking.rankedSlots,
      recommendedSlots: slotRanking.recommendedSlots,
    });
  }

  families.sort((a, b) => {
    const aHasSlot = a.compatibleSlotIds.length > 0;
    const bHasSlot = b.compatibleSlotIds.length > 0;
    if (aHasSlot !== bHasSlot) {
      return aHasSlot ? -1 : 1;
    }
    if (a.alreadyUsedInBuild !== b.alreadyUsedInBuild) {
      return a.alreadyUsedInBuild ? 1 : -1;
    }
    if (a.isLineageOnly !== b.isLineageOnly) {
      return a.isLineageOnly ? 1 : -1;
    }

    const aTriggerReady =
      a.triggerMechanics.length === 0 ||
      a.recommendedSlots.some((slot) => slot.matchesTrigger);
    const bTriggerReady =
      b.triggerMechanics.length === 0 ||
      b.recommendedSlots.some((slot) => slot.matchesTrigger);
    if (aTriggerReady !== bTriggerReady) {
      return aTriggerReady ? -1 : 1;
    }

    const aTopScore = a.rankedSlots[0]?.score ?? Number.NEGATIVE_INFINITY;
    const bTopScore = b.rankedSlots[0]?.score ?? Number.NEGATIVE_INFINITY;
    if (aTopScore !== bTopScore) {
      return bTopScore - aTopScore;
    }

    if (a.compatibleSlotIds.length !== b.compatibleSlotIds.length) {
      return b.compatibleSlotIds.length - a.compatibleSlotIds.length;
    }
    if (a.representative.isCurated !== b.representative.isCurated) {
      return a.representative.isCurated ? -1 : 1;
    }
    const tierCmp = compareSupportTierForSuggestion(
      a.representative,
      b.representative,
    );
    if (tierCmp !== 0) {
      return tierCmp;
    }
    const nameCmp = a.displayName.en.localeCompare(b.displayName.en, "en");
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.gemFamily.localeCompare(b.gemFamily, "en");
  });

  if (options.limit !== undefined && options.limit >= 0) {
    return families.slice(0, options.limit);
  }
  return families;
}

/**
 * Returns candidate supports that add one of `mechanics` to `addsProduces`, checked
 * against the resolved build slots via the RPN compatibility engine (`S2.1`)
 * and deterministically ordered.
 */
export function suggestProducerSupportsForMechanics(
  mechanics: readonly MechanicTag[],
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
    const gained = getGainedMechanics(
      support.addsProduces,
      options.chargeGains ?? NO_CHARGE_CHANGES,
    );
    if (!gained.some((mechanic) => mechanics.includes(mechanic))) {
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

/**
 * The best `limit` entries of a ranked list. Every mechanic that has a producer keeps
 * its best one, otherwise a gap with several effects could show only one of them.
 */
function limitCoveringAll<T>(
  ranked: readonly T[],
  mechanics: readonly MechanicTag[],
  getProduced: (entry: T) => readonly MechanicTag[],
  limit: number | undefined,
): readonly T[] {
  if (limit === undefined || limit < 0 || ranked.length <= limit) return ranked;
  const best = new Set(
    mechanics.flatMap(
      (mechanic) => ranked.find((entry) => getProduced(entry).includes(mechanic)) ?? [],
    ),
  );
  const kept = new Set<T>();
  for (const entry of [...best, ...ranked]) {
    if (kept.size >= limit) break;
    kept.add(entry);
  }
  return ranked.filter((entry) => kept.has(entry));
}

export function buildGapSuggestions(
  mechanics: readonly MechanicTag[],
  focusTags: readonly string[],
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
  catalog: ComboCatalog,
  options: ComboSuggestionOptions,
  chargeGains: ChargeGains = NO_CHARGE_CHANGES,
): ComboGapSuggestions {
  const excludeBuildSkills = options.excludeBuildSkills ?? true;
  const excludedSkillIds = excludeBuildSkills
    ? new Set(resolvedSlots.map((slot) => slot.skillId))
    : new Set<string>();
  const preferredWeaponRequirements =
    collectPreferredWeaponRequirements(resolvedSlots);

  // Fetch all ranked producer skills first so compatible and weapon-swap buckets
  // each respect `maxSkillSuggestions` independently (ensuring off-weapon skills
  // remain accessible behind the optional UI toggle even when >= 6 compatible skills exist).
  const allRankedSkills = suggestProducerSkillsForMechanics(
    mechanics,
    catalog.skills,
    {
      focusTags,
      excludedSkillIds,
      preferredWeaponRequirements,
      chargeGains,
    },
  );

  const limitSkills = (entries: readonly SuggestedProducerSkill[]) =>
    limitCoveringAll(
      entries,
      mechanics,
      ({ skill }) => getGainedMechanics(skill.produces, chargeGains),
      options.maxSkillSuggestions,
    );
  const skills = limitSkills(allRankedSkills);
  const compatibleSkills = limitSkills(
    allRankedSkills.filter((entry) => !entry.requiresWeaponSwap),
  );
  const weaponSwapSkills = limitSkills(
    allRankedSkills.filter((entry) => entry.requiresWeaponSwap),
  );

  const allRankedFamilies = suggestProducerSupportFamiliesForMechanics(
    mechanics,
    catalog.supports,
    resolvedSlots,
    {
      ...(options.supportFilter ? { supportFilter: options.supportFilter } : {}),
      ...(options.requireCompatibleSlot !== undefined
        ? { requireCompatibleSlot: options.requireCompatibleSlot }
        : {}),
      chargeGains,
    },
  );
  const supportFamilies = limitCoveringAll(
    allRankedFamilies,
    mechanics,
    ({ variants }) =>
      variants.flatMap(({ support }) => getGainedMechanics(support.addsProduces, chargeGains)),
    options.maxSupportSuggestions,
  );

  const supports: SuggestedProducerSupport[] = [];
  for (const family of supportFamilies) {
    for (const variant of family.variants) {
      supports.push({
        support: variant.support,
        compatibleSlotIds: variant.compatibleSlotIds,
        alreadyUsedInBuild: family.alreadyUsedInBuild,
      });
    }
  }

  return {
    skills,
    compatibleSkills,
    weaponSwapSkills,
    supports,
    supportFamilies,
  };
}
