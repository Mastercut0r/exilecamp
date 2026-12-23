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
import type { LocalizedText } from "./i18n.js";
import {
  getMechanicTaxonomy,
  type MechanicRole,
} from "./mechanic-taxonomy.js";
import {
  isSpiritBoardSkill,
  resolveSkillFocus,
  type SkillFocus,
} from "./skill-categorization.js";
import {
  groupSupportsByFamily,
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

export const COMBO_DEPENDENCY_SEVERITIES = ["core", "optional"] as const;
export type ComboDependencySeverity =
  (typeof COMBO_DEPENDENCY_SEVERITIES)[number];

export interface ComboConsumerExplanation {
  readonly severity: ComboDependencySeverity;
  readonly usageSummary: LocalizedText;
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

export interface MissingComboMechanic {
  readonly mechanic: MechanicTag;
  /**
   * Overall severity for this missing mechanic across all consuming slots:
   * `"core"` if at least one consumer has a core dependency, otherwise `"optional"`.
   */
  readonly severity: ComboDependencySeverity;
  /** Taxonomy role of this mechanic (`comboPayoff`, `hybridResource`, or `standaloneEffect`). */
  readonly role: MechanicRole;
  /** Short localized summary of what this mechanic does. */
  readonly mechanicSummary: LocalizedText;
  /** Slot IDs in the build that consume this mechanic without an active producer. */
  readonly consumerSlotIds: readonly string[];
  /** Detailed consumer references per slot (including skill vs. support source, severity, and why-summary). */
  readonly consumers: readonly ComboConsumerReference[];
  readonly suggestions: ComboGapSuggestions;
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
  /** All fulfilled Producer -> Consumer links (including self-links marked `isSelfLink: true`). */
  readonly links: readonly ComboLink[];
  /** Deterministically sorted unique mechanics with at least one active Producer -> Consumer link. */
  readonly activeSynergies: readonly MechanicTag[];
  /** Number of distinct active mechanic synergies (`activeSynergies.length`). */
  readonly activeSynergyCount: number;
  /** Number of individual Producer x Consumer link pairs (`links.length`). */
  readonly activeLinkCount: number;
  /**
   * All consumed mechanics without a producer in the build (both `core` and `optional`,
   * kept intact for backwards compatibility). Prefer `coreGaps` / `optionalSynergies`
   * when distinguishing real setup gaps from optional bonuses.
   */
  readonly missingMechanics: readonly MissingComboMechanic[];
  /** True setup gaps where at least one consumer has a `core` dependency on the missing mechanic. */
  readonly coreGaps: readonly MissingComboMechanic[];
  /** Optional bonus synergies where every consumer only uses the missing mechanic optionally. */
  readonly optionalSynergies: readonly MissingComboMechanic[];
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

const CHARGE_MECHANICS = new Set<MechanicTag>([
  "EnduranceCharge",
  "FrenzyCharge",
  "PowerCharge",
]);

const OPTIONAL_RESOURCE_PATTERNS: Partial<Record<MechanicTag, RegExp>> = {
  Infusion: /\binfusion\b/i,
  FrenzyCharge: /\bfrenzy charges?\b/i,
  PowerCharge: /\bpower charges?\b/i,
  EnduranceCharge: /\bendurance charges?\b/i,
  Rage: /\brage\b/i,
};

const OPTIONAL_CONSUMPTION_PHRASE_RE =
  /\bif possible\b|\bif you have one\b|\bcan be prolonged by spending\b|\bcan spend\b|\bcan consume\b/i;

const EXPLICIT_REQUIREMENT_PHRASE_RE =
  /\brequires at least one\b|\bcan only be used while\b/i;

const COOLDOWN_BYPASS_PHRASE_RE = /cooldown can be bypassed by expending/i;

function getChargeLabels(mechanic: MechanicTag): {
  readonly enSingular: string;
  readonly enPlural: string;
  readonly deSingularAcc: string;
  readonly deSingularGen: string;
  readonly dePlural: string;
} {
  switch (mechanic) {
    case "EnduranceCharge":
      return {
        enSingular: "an Endurance Charge",
        enPlural: "Endurance Charges",
        deSingularAcc: "eine Ausdauer-Ladung",
        deSingularGen: "einer Ausdauer-Ladung",
        dePlural: "Ausdauer-Ladungen",
      };
    case "FrenzyCharge":
      return {
        enSingular: "a Frenzy Charge",
        enPlural: "Frenzy Charges",
        deSingularAcc: "eine Raserei-Ladung",
        deSingularGen: "einer Raserei-Ladung",
        dePlural: "Raserei-Ladungen",
      };
    case "PowerCharge":
      return {
        enSingular: "a Power Charge",
        enPlural: "Power Charges",
        deSingularAcc: "eine Kraft-Ladung",
        deSingularGen: "einer Kraft-Ladung",
        dePlural: "Kraft-Ladungen",
      };
    default: {
      const tax = getMechanicTaxonomy(mechanic);
      const deLabel = tax.label.de ?? tax.label.en;
      return {
        enSingular: tax.label.en,
        enPlural: tax.label.en,
        deSingularAcc: deLabel,
        deSingularGen: deLabel,
        dePlural: deLabel,
      };
    }
  }
}

function splitSentences(text: string): readonly string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

/**
 * Classifies how a skill consumes `mechanic` (`core` vs. `optional`) and
 * returns a concise, player-friendly EN/DE explanation of *why* the skill uses it.
 */
export function describeSkillMechanicConsumption(
  skill: SkillDefinition,
  mechanic: MechanicTag,
): ComboConsumerExplanation {
  const desc = skill.description ?? "";
  const skillTypes = new Set(skill.skillTypes);
  const tax = getMechanicTaxonomy(mechanic);
  const labelEn = tax.label.en;
  const labelDe = tax.label.de ?? tax.label.en;

  // 1) Hard charge requirements from PoB2 flags or explicit wording
  const isCharge = CHARGE_MECHANICS.has(mechanic);
  if (
    isCharge &&
    (skillTypes.has("RequiresCharges") ||
      EXPLICIT_REQUIREMENT_PHRASE_RE.test(desc))
  ) {
    const charge = getChargeLabels(mechanic);
    if (skillTypes.has("SummonsTotem")) {
      if (/power and\/or endurance charges/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Requires 3 Power and/or Endurance Charges to raise the Totem.",
            de: "Benötigt 3 Kraft- und/oder Ausdauer-Ladungen, um das Totem zu beschwören.",
          },
        };
      }
      const countMatch = /\bconsume\s+(\d+)\s+(endurance|frenzy|power)\s+charges?/i.exec(
        desc,
      );
      const countPrefix = countMatch?.[1] ? `${countMatch[1]} ` : "";
      return {
        severity: "core",
        usageSummary: {
          en: `Requires ${countPrefix}${charge.enPlural} to raise the Totem.`,
          de: `Benötigt ${countPrefix}${charge.dePlural}, um das Totem zu beschwören.`,
        },
      };
    }
    return {
      severity: "core",
      usageSummary: {
        en: `Requires ${charge.enPlural} to activate or empower this skill's core effect.`,
        de: `Benötigt ${charge.dePlural}, um den Kerneffekt dieses Skills auszulösen bzw. zu aktivieren.`,
      },
    };
  }

  // 2) Optional cooldown bypass (Warcries using Endurance Charge, Ice-Tipped Arrows using Frenzy Charge)
  if (isCharge) {
    const charge = getChargeLabels(mechanic);
    const hasExplicitBypass =
      COOLDOWN_BYPASS_PHRASE_RE.test(desc) &&
      ((mechanic === "EnduranceCharge" && /endurance charge/i.test(desc)) ||
        (mechanic === "FrenzyCharge" && /frenzy charge/i.test(desc)) ||
        (mechanic === "PowerCharge" && /power charge/i.test(desc)));

    const isWarcryEnduranceBypass =
      mechanic === "EnduranceCharge" &&
      skillTypes.has("Warcry") &&
      skillTypes.has("SkillConsumesEnduranceChargesOnUse") &&
      !skillTypes.has("RequiresCharges");

    if (hasExplicitBypass || isWarcryEnduranceBypass) {
      return {
        severity: "optional",
        usageSummary: {
          en: `Can bypass cooldown by expending ${charge.enSingular} — works fine without it.`,
          de: `Kann den Cooldown durch Verbrauch ${charge.deSingularGen} überspringen – funktioniert aber auch ohne.`,
        },
      };
    }
  }

  // 3) Optional "if possible" / "if you have one" / "can spend" / "can be prolonged" enhancers
  const optionalPattern = OPTIONAL_RESOURCE_PATTERNS[mechanic];
  if (optionalPattern && desc.length > 0) {
    const matchingSentences = splitSentences(desc).filter((sentence) =>
      optionalPattern.test(sentence),
    );
    if (
      matchingSentences.some((sentence) =>
        OPTIONAL_CONSUMPTION_PHRASE_RE.test(sentence),
      )
    ) {
      if (mechanic === "Infusion") {
        if (/cold infusion/i.test(desc) && !/all three types/i.test(desc)) {
          return {
            severity: "optional",
            usageSummary: {
              en: "Optionally consumes a Cold Infusion for an enhanced effect — works without it.",
              de: "Verbraucht optional eine Kälte-Infusion für einen verstärkten Effekt – funktioniert auch ohne.",
            },
          };
        }
        if (/fire infusion/i.test(desc) && !/all three types/i.test(desc)) {
          return {
            severity: "optional",
            usageSummary: {
              en: "Optionally consumes a Fire Infusion for an enhanced effect — works without it.",
              de: "Verbraucht optional eine Feuer-Infusion für einen verstärkten Effekt – funktioniert auch ohne.",
            },
          };
        }
        if (/lightning infusion/i.test(desc) && !/all three types/i.test(desc)) {
          return {
            severity: "optional",
            usageSummary: {
              en: "Optionally consumes a Lightning Infusion for an enhanced effect — works without it.",
              de: "Verbraucht optional eine Blitz-Infusion für einen verstärkten Effekt – funktioniert auch ohne.",
            },
          };
        }
        return {
          severity: "optional",
          usageSummary: {
            en: "Optionally consumes an Elemental Infusion for an enhanced effect — works without it.",
            de: "Verbraucht optional eine Elementar-Infusion für einen verstärkten Effekt – funktioniert auch ohne.",
          },
        };
      }

      if (mechanic === "Rage") {
        if (/prolonged by spending rage/i.test(desc)) {
          return {
            severity: "optional",
            usageSummary: {
              en: "Optionally spends Rage to prolong channelling — works without Rage.",
              de: "Kann optional Wut verbrauchen, um das Kanalisieren zu verlängern – funktioniert auch ohne Wut.",
            },
          };
        }
        return {
          severity: "optional",
          usageSummary: {
            en: "Optionally spends Rage for enhanced area or extra effects — works without Rage.",
            de: "Kann optional Wut für verstärkte Fläche oder Zusatzeffekte ausgeben – funktioniert auch ohne Wut.",
          },
        };
      }

      if (isCharge) {
        const charge = getChargeLabels(mechanic);
        return {
          severity: "optional",
          usageSummary: {
            en: `Optionally consumes ${charge.enSingular} for an enhanced attack or bonus effect — works without it.`,
            de: `Verbraucht optional ${charge.deSingularAcc} für einen verstärkten Angriff oder Zusatzeffekt – funktioniert auch ohne.`,
          },
        };
      }
    }
  }

  // 4) Core mechanic-specific payoff summaries
  switch (mechanic) {
    case "Freeze": {
      if (skill.id === "HeraldOfIce" || /shattering an enemy/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Triggers an icy explosion when shattering Frozen enemies.",
            de: "Löst beim Zersplittern eingefrorener Gegner eine Eis-Explosion aus.",
          },
        };
      }
      if (/trigger ice fragments/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Triggers Ice Fragments when attacking Frozen enemies.",
            de: "Löst beim Angreifen eingefrorener Gegner Eissplitter (Ice Fragments) aus.",
          },
        };
      }
      if (/explod|explosion|blast/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Consumes Freeze on enemies to trigger a high-damage elemental burst.",
            de: "Verbraucht Einfrieren auf Gegnern, um eine starke Elementar-Explosion auszulösen.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes Freeze on enemies for heavy payoff damage or bonus effects.",
          de: "Verbraucht Einfrieren auf Gegnern für hohen Payoff-Schaden oder Zusatzeffekte.",
        },
      };
    }
    case "Bleed": {
      if (/blood loss.*explosion|bloody explosion/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Triggers a physical blood explosion when killing Bleeding enemies.",
            de: "Löst beim Töten blutender Gegner eine physische Blut-Explosion aus.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes Bleeding on enemies to trigger a blood explosion.",
          de: "Verbraucht Blutung auf Gegnern, um eine Blut-Explosion auszulösen.",
        },
      };
    }
    case "Shock":
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes Shock on enemies to trigger shockwaves, bursts, or charges.",
          de: "Verbraucht Schock auf Gegnern, um Schockwellen, Explosionen oder Ladungen auszulösen.",
        },
      };
    case "Ignite":
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes Ignite on enemies to trigger fiery explosions or flame pillars.",
          de: "Verbraucht Entzünden auf Gegnern, um Feuer-Explosionen oder Flammensäulen auszulösen.",
        },
      };
    case "ArmourBreak":
      if (/reloads your crossbow/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Consuming Fully Broken Armour (or ailments) reloads your Crossbow and grants a bolt buff.",
            de: "Beim Verbrauch von vollständig gebrochener Rüstung (oder Ailments) wird die Armbrust nachgeladen.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Exploits or consumes Fully Broken Armour on enemies for extra payoff damage.",
          de: "Nutzt oder verbraucht vollständig gebrochene Rüstung auf Gegnern für zusätzlichen Payoff-Schaden.",
        },
      };
    case "Stun":
      if (/primed for stun/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Exploits enemies Primed for Stun to trigger Heavy Stuns, shockwaves, or buffs.",
            de: "Nutzt für Betäubung vorbereitete Gegner (Primed for Stun) für Heavy Stuns, Schockwellen oder Buffs.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Exploits or consumes Stunned enemies for payoff damage or buffs.",
          de: "Nutzt oder verbraucht betäubte Gegner für Payoff-Schaden oder Buffs.",
        },
      };
    case "Parried":
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes the Parried debuff on hit for a counterattack burst or Frenzy Charge.",
          de: "Verbraucht den Pariert-Debuff beim Treffer für eine Gegenangriff-Explosion oder Raserei-Ladung.",
        },
      };
    case "Corpse":
      if (/explod|explosion|volatile core|bitter core/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Consumes Corpses to trigger explosions or seeking cores.",
            de: "Verbraucht Leichen, um Explosionen oder zielsuchende Geschosse auszulösen.",
          },
        };
      }
      if (/minion|zombie|construct|beetle/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Consumes Corpses to raise or empower minions.",
            de: "Verbraucht Leichen, um Diener zu beschwören oder zu verstärken.",
          },
        };
      }
      if (/power charge/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Consumes Corpses to generate Power Charges and sustain.",
            de: "Verbraucht Leichen, um Kraft-Ladungen und Regeneration zu gewinnen.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes nearby Corpses to fuel this skill's effect.",
          de: "Verbraucht nahe Leichen, um den Effekt dieses Skills auszulösen.",
        },
      };
    case "Rage":
      if (/extend.*duration|duration/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Spends Rage to empower the buff and extend its duration.",
            de: "Verbraucht Wut, um den Buff zu verstärken und seine Dauer zu verlängern.",
          },
        };
      }
      if (/frenzy charges?/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Consumes Rage to convert it into Frenzy Charges.",
            de: "Verbraucht Wut und wandelt sie in Raserei-Ladungen um.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes Rage to power up this skill's payoff damage or extra effects.",
          de: "Verbraucht Wut, um den Payoff-Schaden oder zusätzliche Effekte dieses Skills zu verstärken.",
        },
      };
    case "Mark":
      if (/additional shockwave/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Activates Mark on double hit and triggers an additional shockwave.",
            de: "Aktiviert Mal bei Doppeltreffer und löst eine zusätzliche Schockwelle aus.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Activates or consumes Mark on enemies for a payoff burst or bonus effect.",
          de: "Aktiviert oder verbraucht Mal auf Gegnern für eine Payoff-Explosion oder einen Zusatzeffekt.",
        },
      };
    case "PowerCharge":
    case "FrenzyCharge":
    case "EnduranceCharge": {
      const charge = getChargeLabels(mechanic);
      return {
        severity: "core",
        usageSummary: {
          en: `Consumes ${charge.enPlural} to empower this skill with extra damage, hits, or projectiles.`,
          de: `Verbraucht ${charge.dePlural}, um diesen Skill mit Bonusschaden, zusätzlichen Treffern oder Projektilen zu verstärken.`,
        },
      };
    }
    default:
      return {
        severity: "core",
        usageSummary: {
          en: `Consumes ${labelEn} to fuel this skill's payoff effect.`,
          de: `Verbraucht ${labelDe}, um den Payoff-Effekt dieses Skills auszulösen.`,
        },
      };
  }
}

/**
 * Classifies how a support gem consumes `mechanic` and returns a concise,
 * player-friendly EN/DE explanation derived from its effects, drawbacks, and description.
 *
 * Consumer supports are treated as `"core"` because the player explicitly socketed
 * the support to gain its mechanic-consuming payoff.
 */
export function describeSupportMechanicConsumption(
  support: SupportDefinition,
  mechanic: MechanicTag,
): ComboConsumerExplanation {
  const desc = support.description ?? "";
  const tax = getMechanicTaxonomy(mechanic);
  const labelEn = tax.label.en;
  const labelDe = tax.label.de ?? tax.label.en;

  const moreDamageEffect = support.effects.find(
    (effect) =>
      effect.kind === "moreDamage" &&
      effect.value !== undefined &&
      effect.value > 0,
  );
  const moreDamageValue = moreDamageEffect?.value;

  const rageSpendDrawback = support.drawbacks.find(
    (drawback) =>
      drawback.kind === "consumesResource" && /rage/i.test(drawback.label),
  );
  const rageCost =
    rageSpendDrawback?.value ??
    (() => {
      const match = /spends?\s+(\d+)\s+rage/i.exec(
        rageSpendDrawback?.label ?? "",
      );
      return match?.[1] ? Number(match[1]) : undefined;
    })();

  if (mechanic === "Freeze") {
    if (moreDamageValue !== undefined) {
      if (/leaving them chilled/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: `+${moreDamageValue}% more Damage against Frozen enemies (consumes Freeze, leaves Chill).`,
            de: `+${moreDamageValue} % More Damage gegen eingefrorene Gegner (verbraucht Einfrieren, hinterlässt Unterkühlung).`,
          },
        };
      }
      if (/trigger/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: `+${moreDamageValue}% more Damage against Frozen enemies and triggers a bonus effect on Freeze consumption.`,
            de: `+${moreDamageValue} % More Damage gegen eingefrorene Gegner und löst beim Verbrauch von Einfrieren einen Zusatzeffekt aus.`,
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: `+${moreDamageValue}% more Damage against Frozen enemies (consumes Freeze).`,
          de: `+${moreDamageValue} % More Damage gegen eingefrorene Gegner (verbraucht Einfrieren).`,
        },
      };
    }
    return {
      severity: "core",
      usageSummary: {
        en: "Consumes Freeze on hit to boost this skill's payoff damage.",
        de: "Verbraucht Einfrieren beim Treffer, um den Payoff-Schaden dieses Skills zu steigern.",
      },
    };
  }

  if (mechanic === "Rage") {
    if (/bypass.*cooldown/i.test(desc)) {
      const costEn = rageCost !== undefined ? `${rageCost} Rage` : "Rage";
      const costDe = rageCost !== undefined ? `${rageCost} Wut` : "Wut";
      return {
        severity: "core",
        usageSummary: {
          en: `Spends ${costEn} to bypass the supported Warcry's cooldown.`,
          de: `Verbraucht ${costDe}, um den Cooldown des unterstützten Kriegsschreis zu überspringen.`,
        },
      };
    }
    if (moreDamageValue !== undefined) {
      const costEn = rageCost !== undefined ? `${rageCost} Rage` : "Rage";
      const costDe = rageCost !== undefined ? `${rageCost} Wut` : "Wut";
      return {
        severity: "core",
        usageSummary: {
          en: `Spends ${costEn} for +${moreDamageValue}% more Damage (no bonus without enough Rage).`,
          de: `Verbraucht ${costDe} für +${moreDamageValue} % More Damage (ohne genug Wut kein Bonus).`,
        },
      };
    }
    if (/on spending rage with any skill/i.test(desc)) {
      return {
        severity: "core",
        usageSummary: {
          en: "Requires spending Rage elsewhere to build a buff that grants Rage on use.",
          de: "Erfordert Wut-Verbrauch durch einen anderen Skill, um einen Buff für zusätzliche Wut aufzubauen.",
        },
      };
    }
  }

  if (mechanic === "ArmourBreak" && /explosion/i.test(desc)) {
    return {
      severity: "core",
      usageSummary: {
        en: "Triggers a fiery explosion when Fully Breaking an enemy's Armour.",
        de: "Löst eine Feuer-Explosion aus, wenn die gegnerische Rüstung vollständig gebrochen wird.",
      },
    };
  }

  if (moreDamageValue !== undefined) {
    return {
      severity: "core",
      usageSummary: {
        en: `+${moreDamageValue}% more Damage by consuming ${labelEn}.`,
        de: `+${moreDamageValue} % More Damage durch Verbrauch von ${labelDe}.`,
      },
    };
  }

  return {
    severity: "core",
    usageSummary: {
      en: `Consumes ${labelEn} to activate this support's bonus effect.`,
      de: `Verbraucht ${labelDe}, um den Bonuseffekt dieses Supports auszulösen.`,
    },
  };
}

function resolveSlotConsumerExplanation(
  slot: ResolvedBuildSlotMechanics,
  mechanic: MechanicTag,
  sources: readonly ComboMechanicSource[],
): ComboConsumerExplanation {
  const explanations: ComboConsumerExplanation[] = [];

  for (const source of sources) {
    if (source.kind === "skill") {
      explanations.push(describeSkillMechanicConsumption(slot.skill, mechanic));
    } else if (source.kind === "socketedSkill") {
      const socketed = slot.activeSocketedSkills.find(
        (candidate) => candidate.id === source.skillId,
      );
      if (socketed) {
        explanations.push(describeSkillMechanicConsumption(socketed, mechanic));
      }
    } else {
      const support = slot.activeSupports.find(
        (candidate) => candidate.id === source.supportId,
      );
      if (support) {
        explanations.push(describeSupportMechanicConsumption(support, mechanic));
      }
    }
  }

  if (explanations.length === 0) {
    return describeSkillMechanicConsumption(slot.skill, mechanic);
  }

  const severity: ComboDependencySeverity = explanations.some(
    (item) => item.severity === "core",
  )
    ? "core"
    : "optional";

  const prioritized = explanations.filter((item) => item.severity === severity);
  const enParts: string[] = [];
  const deParts: string[] = [];
  for (const item of prioritized) {
    if (!enParts.includes(item.usageSummary.en)) {
      enParts.push(item.usageSummary.en);
    }
    const deText = item.usageSummary.de ?? item.usageSummary.en;
    if (!deParts.includes(deText)) {
      deParts.push(deText);
    }
  }

  return {
    severity,
    usageSummary: {
      en: enParts.join(" · "),
      de: deParts.join(" · "),
    },
  };
}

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
  const addWeapons = (reqs: readonly string[]) => {
    for (const weapon of reqs) {
      const normalized = normalizeTag(weapon);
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

const COMPACT_WEAPON_LABELS: Readonly<Record<string, LocalizedText>> = {
  onehandmace: { en: "Mace", de: "Streitkolben" },
  twohandmace: { en: "Mace", de: "Streitkolben" },
  onehandsword: { en: "Sword", de: "Schwert" },
  twohandsword: { en: "Sword", de: "Schwert" },
  dualswords: { en: "Dual Swords", de: "Zwei Schwerter" },
  dagger: { en: "Dagger", de: "Dolch" },
  dualdaggers: { en: "Dagger", de: "Dolch" },
  daggerparryingshield: { en: "Dagger & Shield", de: "Dolch & Schild" },
  anyshield: { en: "Shield", de: "Schild" },
  armouredshield: { en: "Shield", de: "Schild" },
  bow: { en: "Bow", de: "Bogen" },
  crossbow: { en: "Crossbow", de: "Armbrust" },
  quarterstaff: { en: "Quarterstaff", de: "Kampfstab" },
  spear: { en: "Spear", de: "Speer" },
  talisman: { en: "Talisman", de: "Talisman" },
  unarmed: { en: "Unarmed", de: "Unbewaffnet" },
  anymartialweapon: { en: "Martial Weapon", de: "Kriegswaffe" },
  anymeleemartialweapon: { en: "Melee Weapon", de: "Nahkampfwaffe" },
  anymeleemartialweaponorunarmed: {
    en: "Melee / Unarmed",
    de: "Nahkampf / Unbewaffnet",
  },
  anynontalismanmartialweapon: {
    en: "Non-Talisman Weapon",
    de: "Waffe (kein Talisman)",
  },
  anynontalismanmeleemartialweapon: {
    en: "Non-Talisman Melee",
    de: "Nahkampf (kein Talisman)",
  },
};

/**
 * Formats a skill's `weaponRequirements` into a compact, localized weapon badge
 * (e.g. `["One Hand Mace", "Two Hand Mace"]` -> `"Mace"` / `"Streitkolben"`,
 * `["Any Shield"]` -> `"Shield"` / `"Schild"`).
 */
export function formatWeaponRequirementSummary(
  weaponRequirements: readonly string[],
): LocalizedText | undefined {
  if (weaponRequirements.length === 0) {
    return undefined;
  }

  const enParts: string[] = [];
  const deParts: string[] = [];
  for (const raw of weaponRequirements) {
    const norm = normalizeTag(raw);
    const mapped = COMPACT_WEAPON_LABELS[norm];
    const enLabel = mapped?.en ?? raw;
    const deLabel = mapped?.de ?? mapped?.en ?? raw;
    if (!enParts.includes(enLabel)) {
      enParts.push(enLabel);
    }
    if (!deParts.includes(deLabel)) {
      deParts.push(deLabel);
    }
  }

  return {
    en: enParts.join(" / "),
    de: deParts.join(" / "),
  };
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
    const normalized = normalizeTag(weapon);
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
 * Returns candidate active skills that produce `mechanic`, classified by weapon
 * compatibility (`matched` / `generic` vs. `swap`), prioritized by weapon
 * compatibility and `focusTags` (without hard-excluding off-profile options),
 * and deterministically ordered.
 */
export function suggestProducerSkillsForMechanic(
  mechanic: MechanicTag,
  allSkills: readonly SkillDefinition[],
  options: SuggestProducerSkillsOptions = {},
): readonly SuggestedProducerSkill[] {
  const excludedSkillIds = options.excludedSkillIds ?? new Set<string>();
  const normalizedPreferredWeapons = new Set<string>();
  for (const weapon of options.preferredWeaponRequirements ?? []) {
    const norm = normalizeTag(weapon);
    if (norm.length > 0 && !GENERIC_WEAPON_REQUIREMENTS.has(norm)) {
      normalizedPreferredWeapons.add(norm);
    }
  }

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

/**
 * Produces a concise, 1-line localized trigger condition / mechanism summary
 * explaining *how* a producer support generates `mechanic`, leveraging
 * `support.triggerMechanics` and transparent description rules.
 */
export function describeSupportMechanicProduction(
  support: SupportDefinition,
  mechanic: MechanicTag,
): LocalizedText {
  const triggers = support.triggerMechanics ?? [];
  const desc = support.description ?? "";
  const tax = getMechanicTaxonomy(mechanic);
  const labelEn = tax.label.en;
  const labelDe = tax.label.de ?? tax.label.en;
  const isCharge = CHARGE_MECHANICS.has(mechanic);
  const charge = isCharge ? getChargeLabels(mechanic) : undefined;
  const targetEn = charge ? charge.enSingular : labelEn;
  const targetDeAcc = charge ? charge.deSingularAcc : labelDe;

  // 1) Explicit triggerMechanics from PoB2 data (#71)
  if (triggers.includes("Stun")) {
    return {
      en: `Grants ${targetEn} on Heavy Stun.`,
      de: `Gewährt ${targetDeAcc} bei Heavy Stun.`,
    };
  }
  if (triggers.includes("ArmourBreak")) {
    if (mechanic === "EnduranceCharge") {
      return {
        en: "Grants an Endurance Charge on Full Armour Break.",
        de: "Gewährt eine Ausdauer-Ladung bei Full Armour Break (vollständigem Rüstungsbruch).",
      };
    }
    return {
      en: `Applies ${targetEn} on Full Armour Break.`,
      de: `Erzeugt ${targetDeAcc} bei vollständigem Rüstungsbruch.`,
    };
  }
  if (triggers.includes("Freeze")) {
    if (mechanic === "Exposure") {
      return {
        en: "Inflicts Cold Exposure when Freezing enemies.",
        de: "Verursacht Kälte-Exposure beim Einfrieren von Gegnern.",
      };
    }
    if (mechanic === "Chill") {
      return {
        en: "Creates Chilled Ground around Frozen targets.",
        de: "Erzeugt unterkühlten Boden rund um eingefrorene Ziele.",
      };
    }
    if (mechanic === "ArmourBreak") {
      return {
        en: "Breaks Armour on Frozen targets.",
        de: "Bricht Rüstung bei eingefrorenen Zielen.",
      };
    }
    return {
      en: `Applies ${targetEn} when Freezing enemies.`,
      de: `Erzeugt ${targetDeAcc} beim Einfrieren von Gegnern.`,
    };
  }
  if (triggers.includes("Ignite")) {
    if (mechanic === "Exposure") {
      return {
        en: "Inflicts Fire Exposure when Igniting enemies.",
        de: "Verursacht Feuer-Exposure beim Entzünden von Gegnern.",
      };
    }
    return {
      en: `Applies ${targetEn} when Igniting enemies.`,
      de: `Erzeugt ${targetDeAcc} beim Entzünden von Gegnern.`,
    };
  }
  if (triggers.includes("Shock")) {
    if (mechanic === "Exposure") {
      return {
        en: "Inflicts Lightning Exposure when Shocking enemies.",
        de: "Verursacht Blitz-Exposure beim Schocken von Gegnern.",
      };
    }
    return {
      en: `Applies ${targetEn} when Shocking enemies.`,
      de: `Erzeugt ${targetDeAcc} beim Schocken von Gegnern.`,
    };
  }
  if (triggers.includes("Bleed")) {
    return {
      en: `Generates ${targetEn} when hitting Bleeding targets.`,
      de: `Erzeugt ${targetDeAcc} bei Treffern gegen blutende Ziele.`,
    };
  }
  if (triggers.includes("Pin")) {
    return {
      en: `Applies ${targetEn} against Pinned targets.`,
      de: `Erzeugt ${targetDeAcc} bei festgenagelten Zielen.`,
    };
  }
  if (triggers.includes("Poison")) {
    return {
      en: `Applies ${targetEn} through Poison damage.`,
      de: `Erzeugt ${targetDeAcc} über verursachten Gift-Schaden.`,
    };
  }
  if (triggers.includes("Parried")) {
    return {
      en: `Applies ${targetEn} when inflicting Parried.`,
      de: `Erzeugt ${targetDeAcc} beim Parieren von Gegnern.`,
    };
  }
  if (triggers.includes("Mark")) {
    return {
      en: `Applies ${targetEn} when the supported Mark activates.`,
      de: `Erzeugt ${targetDeAcc}, wenn das unterstützte Mal ausgelöst wird.`,
    };
  }

  // 2) Description-derived trigger conditions when triggerMechanics is empty
  if (/perfect timing/i.test(desc)) {
    return {
      en: `Grants ${targetEn} when hitting with Perfect Timing.`,
      de: `Gewährt ${targetDeAcc} bei Treffern mit perfektem Timing.`,
    };
  }
  if (/expending combo/i.test(desc)) {
    return {
      en: `Grants ${targetEn} when expending Combo.`,
      de: `Gewährt ${targetDeAcc} beim Ausgeben von Kombo.`,
    };
  }
  if (/consume.*parried/i.test(desc)) {
    return {
      en: `Consumes Parried on hit to grant ${targetEn}.`,
      de: `Verbraucht Pariert beim Treffer für ${targetDeAcc}.`,
    };
  }
  if (/consume.*maim/i.test(desc)) {
    return {
      en: `Consumes Maim on hit to apply ${targetEn}.`,
      de: `Verbraucht Verstümmeln beim Treffer für ${targetDeAcc}.`,
    };
  }
  if (/consume.*frenzy charge/i.test(desc)) {
    return {
      en: `Optionally consumes a Frenzy Charge to apply ${targetEn}.`,
      de: `Verbraucht optional eine Raserei-Ladung für ${targetDeAcc}.`,
    };
  }
  if (/consume.*power charge/i.test(desc)) {
    return {
      en: `Optionally consumes a Power Charge to apply ${targetEn}.`,
      de: `Verbraucht optional eine Kraft-Ladung für ${targetDeAcc}.`,
    };
  }
  if (/dismember/i.test(desc)) {
    return {
      en: `Grants ${targetEn} when Dismembering a target (bladed weapons).`,
      de: `Gewährt ${targetDeAcc} beim Abtrennen von Gliedmaßen (Klingenwaffen).`,
    };
  }
  if (/critically hit/i.test(desc)) {
    return {
      en: `Applies ${targetEn} on Critical Hit.`,
      de: `Erzeugt ${targetDeAcc} bei kritischem Treffer.`,
    };
  }
  if (/full life/i.test(desc)) {
    return {
      en: `Applies ${targetEn} on hit against Full-Life enemies.`,
      de: `Erzeugt ${targetDeAcc} bei Treffern gegen Gegner mit vollem Leben.`,
    };
  }
  if (/consuming darkness/i.test(desc)) {
    return {
      en: `Grants ${targetEn} when consuming Darkness.`,
      de: `Gewährt ${targetDeAcc} beim Verbrauchen von Dunkelheit.`,
    };
  }
  if (/on spending rage/i.test(desc)) {
    return {
      en: `Grants ${targetEn} after spending Rage with another skill.`,
      de: `Gewährt ${targetDeAcc}, nachdem ein anderer Skill Wut verbraucht hat.`,
    };
  }
  if (/shapeshift/i.test(desc)) {
    return {
      en: `Grants a ${labelEn} buff when shapeshifting.`,
      de: `Gewährt einen ${labelDe}-Buff beim Gestaltwandeln.`,
    };
  }
  if (/warcry|warcries|monster power/i.test(desc)) {
    return {
      en: `Grants ${targetEn} when using the supported Warcry.`,
      de: `Gewährt ${targetDeAcc} beim Einsatz des unterstützten Kriegsschreis.`,
    };
  }
  if (/banner/i.test(desc)) {
    return {
      en: `Applies ${targetEn} to enemies within the Banner area.`,
      de: `Erzeugt ${targetDeAcc} auf Gegnern im Bereich des Banners.`,
    };
  }
  if (/final strike/i.test(desc)) {
    return {
      en: `Applies ${targetEn} on the Final Strike of a combo.`,
      de: `Erzeugt ${targetDeAcc} beim letzten Schlag einer Kombo.`,
    };
  }
  if (/minion|companion/i.test(desc)) {
    return {
      en: `Minions apply ${targetEn} to nearby enemies.`,
      de: `Diener verursachen ${targetDeAcc} bei nahen Gegnern.`,
    };
  }
  if (/crush/i.test(desc) && /shield/i.test(desc)) {
    return {
      en: `Crushes targets with Shield hits and breaks Armour on Physical hit.`,
      de: `Zermalmt Ziele mit Schild-Treffern und bricht Rüstung bei physischem Schaden.`,
    };
  }
  if (/physical damage/i.test(desc)) {
    return {
      en: `Applies ${targetEn} based on Physical hit damage.`,
      de: `Erzeugt ${targetDeAcc} über physischen Treffer-Schaden.`,
    };
  }
  if (/chaos damage/i.test(desc)) {
    return {
      en: `Applies ${targetEn} via Chaos damage.`,
      de: `Erzeugt ${targetDeAcc} über Chaos-Schaden.`,
    };
  }
  if (/\bon hit\b|chance to (inflict|poison|bleed)|causing them to maim/i.test(desc)) {
    if (isCharge || mechanic === "Rage") {
      return {
        en: `Grants ${targetEn} directly on hit.`,
        de: `Gewährt ${targetDeAcc} direkt beim Treffer.`,
      };
    }
    return {
      en: `Applies ${targetEn} directly on hit.`,
      de: `Erzeugt ${targetDeAcc} direkt beim Treffer.`,
    };
  }

  return {
    en: `Enables the supported skill to produce ${targetEn}.`,
    de: `Ermöglicht dem unterstützten Skill, ${targetDeAcc} zu erzeugen.`,
  };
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
        de: `Liefert ${trigDe} · Spirit${fullSuffixDe}`,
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
      de: `Spirit-Buff${fullSuffixDe}`,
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
export function suggestProducerSupportFamiliesForMechanic(
  mechanic: MechanicTag,
  allSupports: readonly SupportDefinition[],
  resolvedSlots: readonly ResolvedBuildSlotMechanics[],
  options: SuggestProducerSupportsOptions = {},
): readonly SuggestedProducerSupportFamily[] {
  // Fetch all matching raw supports without raw-tier truncation; limit applies per family below.
  const rawSupports = suggestProducerSupportsForMechanic(
    mechanic,
    allSupports,
    resolvedSlots,
    {
      ...(options.supportFilter ? { supportFilter: options.supportFilter } : {}),
      ...(options.requireCompatibleSlot !== undefined
        ? { requireCompatibleSlot: options.requireCompatibleSlot }
        : {}),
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

    const conditionSummary = describeSupportMechanicProduction(
      representative,
      mechanic,
    );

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

  // Fetch all ranked producer skills first so compatible and weapon-swap buckets
  // each respect `maxSkillSuggestions` independently (ensuring off-weapon skills
  // remain accessible behind the optional UI toggle even when >= 6 compatible skills exist).
  const allRankedSkills = suggestProducerSkillsForMechanic(
    mechanic,
    catalog.skills,
    {
      focusTags,
      excludedSkillIds,
      preferredWeaponRequirements,
    },
  );

  const skillLimit =
    options.maxSkillSuggestions !== undefined && options.maxSkillSuggestions >= 0
      ? options.maxSkillSuggestions
      : undefined;

  const compatibleSkillsAll = allRankedSkills.filter(
    (entry) => !entry.requiresWeaponSwap,
  );
  const weaponSwapSkillsAll = allRankedSkills.filter(
    (entry) => entry.requiresWeaponSwap,
  );

  const compatibleSkills =
    skillLimit !== undefined
      ? compatibleSkillsAll.slice(0, skillLimit)
      : compatibleSkillsAll;
  const weaponSwapSkills =
    skillLimit !== undefined
      ? weaponSwapSkillsAll.slice(0, skillLimit)
      : weaponSwapSkillsAll;
  const skills =
    skillLimit !== undefined
      ? allRankedSkills.slice(0, skillLimit)
      : allRankedSkills;

  const supportFamilies = suggestProducerSupportFamiliesForMechanic(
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
  const consumersByMechanic = new Map<MechanicTag, ComboConsumerReference[]>();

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
      const explanation = resolveSlotConsumerExplanation(
        slot,
        entry.mechanic,
        entry.sources,
      );
      const ref: ComboConsumerReference = {
        slotId: slot.slotId,
        skillId: slot.skillId,
        sources: entry.sources,
        severity: explanation.severity,
        usageSummary: explanation.usageSummary,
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
  const activeSynergies: MechanicTag[] = [];
  const missingMechanics: MissingComboMechanic[] = [];
  const coreGaps: MissingComboMechanic[] = [];
  const optionalSynergies: MissingComboMechanic[] = [];
  const unconsumedMechanics: UnconsumedComboMechanic[] = [];
  const activeEffects: UnconsumedComboMechanic[] = [];
  const unusedResources: UnconsumedComboMechanic[] = [];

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
      const taxonomy = getMechanicTaxonomy(mechanic);
      const severity: ComboDependencySeverity = consumers.some(
        (ref) => ref.severity === "core",
      )
        ? "core"
        : "optional";
      const suggestions = buildSuggestionsForMechanic(
        mechanic,
        plan.focusTags,
        resolvedSlots,
        catalog,
        options,
      );
      const gap: MissingComboMechanic = {
        mechanic,
        severity,
        role: taxonomy.role,
        mechanicSummary: taxonomy.summary,
        consumerSlotIds: consumers.map((ref) => ref.slotId),
        consumers,
        suggestions,
      };
      missingMechanics.push(gap);
      if (severity === "core") {
        coreGaps.push(gap);
      } else {
        optionalSynergies.push(gap);
      }
      continue;
    }

    activeSynergies.push(mechanic);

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
          consumerSeverity: consumer.severity,
          consumerUsageSummary: consumer.usageSummary,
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
    const taxonomy = getMechanicTaxonomy(mechanic);
    const producers = producersByMechanic.get(mechanic) ?? [];
    const entry: UnconsumedComboMechanic = {
      mechanic,
      role: taxonomy.role,
      summary: taxonomy.summary,
      producerSlotIds: producers.map((ref) => ref.slotId),
      producers,
    };
    unconsumedMechanics.push(entry);
    if (taxonomy.hasStandaloneValue) {
      activeEffects.push(entry);
    } else {
      unusedResources.push(entry);
    }
  }

  return {
    slots: resolvedSlots,
    links,
    activeSynergies,
    activeSynergyCount: activeSynergies.length,
    activeLinkCount: links.length,
    missingMechanics,
    coreGaps,
    optionalSynergies,
    unconsumedMechanics,
    activeEffects,
    unusedResources,
    producedMechanics,
    consumedMechanics,
    unresolvedSlotIds,
  };
}
