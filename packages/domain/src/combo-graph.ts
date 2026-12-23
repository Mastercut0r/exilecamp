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
  "anyweapon",
]);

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
