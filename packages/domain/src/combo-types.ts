import type { SkillRole } from "./build-plan.js";
import type { ChargeGains } from "./charge-gains.js";
import type {
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import type { MechanicRole } from "./mechanic-taxonomy.js";
import type { PassiveResourceSource, ProfilePassive } from "./profile-resources.js";
import type { SkillFocus } from "./skill-categorization.js";
import type { SupportFilterOptions } from "./support-compatibility.js";

export interface ComboCatalog {
  readonly skills: readonly SkillDefinition[];
  readonly supports: readonly SupportDefinition[];
  /**
   * Passives that generate resources or change charges (`selectProfilePassives`). Without them,
   * resources from the allocated tree and the ascendancy are unknown and their needs stay open,
   * and passives are rated as if "Conduit" and "Resonance" were not allocated.
   */
  readonly passives?: readonly ProfilePassive[];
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

export const COMBO_DEPENDENCY_SEVERITIES = ["core", "optional"] as const;
export type ComboDependencySeverity =
  (typeof COMBO_DEPENDENCY_SEVERITIES)[number];

export interface ComboConsumerExplanation {
  readonly severity: ComboDependencySeverity;
  readonly usageSummary: LocalizedText;
  /** Mechanics that serve the consumer just as well. If the build has one, nothing is missing. */
  readonly alternatives?: readonly MechanicTag[];
}

export interface ComboLink {
  readonly mechanic: MechanicTag;
  readonly producerSlotId: string;
  readonly producerSkillId: string;
  readonly producerSources: readonly ComboMechanicSource[];
  readonly consumerSlotId: string;
  readonly consumerSkillId: string;
  readonly consumerSources: readonly ComboMechanicSource[];
  /** Severity of the consumer's dependency on `mechanic` (`core` vs. `optional`). */
  readonly consumerSeverity: ComboDependencySeverity;
  /** Short localized explanation of why/how the consumer uses `mechanic`. */
  readonly consumerUsageSummary: LocalizedText;
  /** True when the same build slot both produces and consumes this mechanic. */
  readonly isSelfLink: boolean;
}

export interface ComboSlotReference {
  readonly slotId: string;
  readonly skillId: string;
  readonly sources: readonly ComboMechanicSource[];
}

export interface ComboConsumerReference extends ComboSlotReference {
  /** Severity of this slot's dependency on the consumed mechanic. */
  readonly severity: ComboDependencySeverity;
  /** Short localized explanation of why/how this slot consumes the mechanic. */
  readonly usageSummary: LocalizedText;
}

export const SKILL_WEAPON_COMPATIBILITIES = [
  "matched",
  "generic",
  "swap",
] as const;
export type SkillWeaponCompatibility =
  (typeof SKILL_WEAPON_COMPATIBILITIES)[number];

export interface SuggestedProducerSkill {
  readonly skill: SkillDefinition;
  /** Active `BuildPlan.focusTags` matched by this skill (in focusTags order). */
  readonly matchedFocusTags: readonly string[];
  /** Transparent profile match score (`matchedFocusTags.length`). */
  readonly profileScore: number;
  /** True when at least one active `focusTag` matched this skill. */
  readonly matchesProfile: boolean;
  /**
   * Weapon compatibility relative to the build's active weapon requirements:
   * - `"matched"`: explicitly matches an active weapon in the build
   * - `"generic"`: no weapon requirement, satisfied generic martial weapon requirement,
   *   or the build has not established a specific weapon yet
   * - `"swap"`: requires a different weapon/offhand than the build's active weapon(s)
   */
  readonly weaponCompatibility: SkillWeaponCompatibility;
  /** True when using this skill would require swapping weapons (e.g. Mace/Shield in a Talisman build). */
  readonly requiresWeaponSwap: boolean;
  /** Compact localized weapon label when the skill has a weapon requirement (e.g. "Mace", "Shield"). */
  readonly weaponLabel?: LocalizedText;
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

export interface RecommendedSupportSlot {
  readonly slotId: string;
  /** Transparent deterministic ranking score (active > spirit, trigger match, focus, free sockets). */
  readonly score: number;
  readonly isSpirit: boolean;
  readonly focus: SkillFocus;
  readonly freeSockets: number;
  readonly matchesTrigger: boolean;
  readonly matchedTriggerMechanics: readonly MechanicTag[];
  /** Concise localized explanation of why this slot fits (e.g. "Recommended for Setup"). */
  readonly reason: LocalizedText;
}

export interface SuggestedSupportVariantInfo {
  readonly support: SupportDefinition;
  /** Compact stage/variant label (e.g. "I", "II", "III", or variant name). */
  readonly stageLabel: string;
  readonly compatibleSlotIds: readonly string[];
}

export interface SuggestedProducerSupportFamily {
  readonly gemFamily: string;
  /**
   * Display name for the grouped family:
   * - Multi-variant families use the family name (e.g. "Enduring Impact", "Break Endurance").
   * - Single-variant families use the support's localized name (e.g. "Cold Exposure", "Raging Cry").
   */
  readonly displayName: LocalizedText;
  /**
   * Optional common gem base name when it differs from `gemFamily`
   * (e.g. `"Armour Break"` for family `"Break Endurance"`).
   */
  readonly representativeBaseName?: string;
  /** Best default support representing this family (prefers non-Lineage, met triggers, lowest tier). */
  readonly representative: SupportDefinition;
  /** All compatible variants in this family, deterministically ordered (I -> II -> III -> Lineage). */
  readonly variants: readonly SuggestedSupportVariantInfo[];
  /** Compact deduplicated stage labels (e.g. `["I", "II"]` or `["I", "II", "III"]`). */
  readonly stageLabels: readonly string[];
  /** Sorted unique non-zero tiers available in this family (e.g. `[1, 4]`). */
  readonly tiers: readonly number[];
  readonly hasLineage: boolean;
  readonly isLineageOnly: boolean;
  readonly alreadyUsedInBuild: boolean;
  /** Mechanic prerequisites required by the representative support to trigger (from `SupportDefinition.triggerMechanics`). */
  readonly triggerMechanics: readonly MechanicTag[];
  /** Concise 1-line localized explanation of the trigger condition / mechanism. */
  readonly conditionSummary: LocalizedText;
  /** All build slot IDs where at least one variant in this family is RPN-compatible (in ranked order). */
  readonly compatibleSlotIds: readonly string[];
  /** Top 1–2 best-fit target slot IDs recommended directly as primary action buttons. */
  readonly recommendedSlotIds: readonly string[];
  /** Remaining compatible slot IDs placed behind the "+ N more skills" collapsible. */
  readonly otherCompatibleSlotIds: readonly string[];
  /** Full ranked slot metadata for all `compatibleSlotIds` (recommended first, then others). */
  readonly rankedSlots: readonly RecommendedSupportSlot[];
  /** Ranked slot metadata for `recommendedSlotIds` only. */
  readonly recommendedSlots: readonly RecommendedSupportSlot[];
}

export interface ComboGapSuggestions {
  /** All ranked producer skill suggestions (weapon-compatible first, then weapon-swap). */
  readonly skills: readonly SuggestedProducerSkill[];
  /** Weapon-compatible producer skills (no weapon swap required). */
  readonly compatibleSkills: readonly SuggestedProducerSkill[];
  /** Off-weapon producer skills that require a weapon/offhand swap. */
  readonly weaponSwapSkills: readonly SuggestedProducerSkill[];
  /** Flat list of individual producer supports (kept for backwards compatibility). */
  readonly supports: readonly SuggestedProducerSupport[];
  /** Grouped producer support families with trigger conditions and best-fit slot rankings. */
  readonly supportFamilies: readonly SuggestedProducerSupportFamily[];
}

/** One need of the build that nothing covers yet. One producer closes it. */
export interface ComboGap {
  /** Stable key made of `mechanics`, e.g. `"Rage"` or `"Electrocute-Freeze-Pin"`. */
  readonly id: string;
  /** Sorted effects that serve the consumers equally well. Any one of them closes the gap (#374). */
  readonly mechanics: readonly MechanicTag[];
  /** `"core"` if at least one consumer has a core dependency, otherwise `"optional"`. */
  readonly severity: ComboDependencySeverity;
  /** Slot IDs in the build that need one of `mechanics` without an active producer. */
  readonly consumerSlotIds: readonly string[];
  /** Detailed consumer references per slot (including skill vs. support source, severity, and why-summary). */
  readonly consumers: readonly ComboConsumerReference[];
  readonly suggestions: ComboGapSuggestions;
}

/** A need that only an allocated passive covers. Like `links`, but the source is no skill. */
export interface ComboPassiveLink {
  /** Same key as the gap would have, see `ComboGap.id`. */
  readonly id: string;
  /** What the passive generates. */
  readonly mechanic: MechanicTag;
  readonly passive: PassiveResourceSource;
  readonly consumers: readonly ComboConsumerReference[];
}

export interface UnconsumedComboMechanic {
  readonly mechanic: MechanicTag;
  /** Taxonomy role of this produced mechanic (`comboPayoff`, `hybridResource`, or `standaloneEffect`). */
  readonly role: MechanicRole;
  /** Short localized explanation of this mechanic's standalone effect or combo purpose. */
  readonly summary: LocalizedText;
  /** Slot IDs in the build that produce this mechanic without an active consumer. */
  readonly producerSlotIds: readonly string[];
  /** Detailed producer references per slot (including skill vs. support source). */
  readonly producers: readonly ComboSlotReference[];
}

export interface MacroComboAnalysis {
  /** Resolved mechanics for every build slot with a known `skillId` (in slot order). */
  readonly slots: readonly ResolvedBuildSlotMechanics[];
  /** Applied to everything produced below. To be passed on wherever gems are rated. */
  readonly chargeGains: ChargeGains;
  /** All fulfilled Producer -> Consumer links (including self-links marked `isSelfLink: true`). */
  readonly links: readonly ComboLink[];
  /** Needs that an allocated passive covers, because the build sets off its trigger. Never in `gaps`. */
  readonly passiveLinks: readonly ComboPassiveLink[];
  /** Sorted unique mechanics that a skill, support or allocated passive supplies to a consumer. */
  readonly activeSynergies: readonly MechanicTag[];
  /** Number of distinct active mechanic synergies (`activeSynergies.length`). */
  readonly activeSynergyCount: number;
  /** Number of individual Producer x Consumer link pairs (`links.length`). */
  readonly activeLinkCount: number;
  /** All uncovered needs (`coreGaps` and `optionalSynergies`). Their number is the number of gaps. */
  readonly gaps: readonly ComboGap[];
  /** True setup gaps where at least one consumer has a `core` dependency. */
  readonly coreGaps: readonly ComboGap[];
  /** Optional bonus synergies where every consumer uses the effect only optionally. */
  readonly optionalSynergies: readonly ComboGap[];
  /**
   * Sorted effects that would close any of `gaps`. Equally good effects all count,
   * so use this to rate producers and never to count gaps. What an allocated passive
   * supplies is not missing, so another producer of it closes nothing (#406).
   */
  readonly missingMechanics: readonly MechanicTag[];
  /**
   * All produced mechanics without a consumer in the build (both standalone/hybrid
   * active effects and unused combo resources, kept intact for backwards compatibility).
   */
  readonly unconsumedMechanics: readonly UnconsumedComboMechanic[];
  /**
   * Unconsumed produced mechanics with immediate standalone value
   * (`standaloneEffect` and `hybridResource`, e.g. Chill, Exposure, Empower, Rage).
   */
  readonly activeEffects: readonly UnconsumedComboMechanic[];
  /**
   * Unconsumed produced mechanics that primarily exist to be consumed by a payoff
   * (`comboPayoff`, e.g. Power/Frenzy/Endurance Charges, Infusions, Corpses, Marks).
   */
  readonly unusedResources: readonly UnconsumedComboMechanic[];
  /** Sorted unique mechanics that resolved slots or allocated passives produce. */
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
  readonly chargeGains?: ChargeGains;
  readonly limit?: number;
}

export interface SuggestProducerSupportsOptions {
  readonly supportFilter?: SupportFilterOptions;
  /**
   * When `true` (default), only returns supports that are RPN-compatible with
   * at least one resolved slot in the current build.
   */
  readonly requireCompatibleSlot?: boolean;
  readonly chargeGains?: ChargeGains;
  readonly limit?: number;
}

export interface ComboSuggestionOptions {
  /** Maximum number of producer skill suggestions per gap. */
  readonly maxSkillSuggestions?: number;
  /** Maximum number of producer support suggestions per gap. */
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
