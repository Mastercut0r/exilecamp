import type {
  ComboConsumerExplanation,
  ComboDependencySeverity,
  ComboMechanicSource,
  ResolvedBuildSlotMechanics,
} from "./combo-types.js";
import type {
  MechanicTag,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import { findEffectInputs } from "./effect-inputs.js";
import type { LocalizedText } from "./i18n.js";
import { getMechanicTaxonomy } from "./mechanic-taxonomy.js";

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
        deSingularAcc: "eine Widerstands-Ladung",
        deSingularGen: "einer Widerstands-Ladung",
        dePlural: "Widerstands-Ladungen",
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
        deSingularAcc: "eine Energie-Ladung",
        deSingularGen: "einer Energie-Ladung",
        dePlural: "Energie-Ladungen",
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

export function normalizeComboTag(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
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
            de: "Benötigt 3 Energie- und/oder Widerstands-Ladungen, um das Totem zu beschwören.",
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
              de: "Kann optional Rausch verbrauchen, um das Kanalisieren zu verlängern – funktioniert auch ohne Rausch.",
            },
          };
        }
        return {
          severity: "optional",
          usageSummary: {
            en: "Optionally spends Rage for enhanced area or extra effects — works without Rage.",
            de: "Kann optional Rausch für verstärkte Fläche oder Zusatzeffekte ausgeben – funktioniert auch ohne Rausch.",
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

  // 4) Reacts to an effect without consuming it
  const input = findEffectInputs(desc).get(mechanic);
  if (input && input.alternatives.length > 0) {
    return {
      severity: "core",
      alternatives: input.alternatives,
      usageSummary:
        input.kind === "primed"
          ? {
              en: `Exploits enemies Primed for ${labelEn}, among other effects. One of them is enough.`,
              de: `Nutzt unter anderem für ${labelDe} vorbereitete Gegner (Primed for ${labelEn}). Einer dieser Effekte genügt.`,
            }
          : {
              en: `Reacts to ${labelEn} on enemies, among other effects. One of them is enough.`,
              de: `Reagiert unter anderem auf ${labelDe} bei Gegnern. Einer dieser Effekte genügt.`,
            },
    };
  }
  if (input?.kind === "inflicted") {
    return {
      severity: "core",
      usageSummary: {
        en: `Reacts to ${labelEn} on enemies without consuming it.`,
        de: `Reagiert auf ${labelDe} bei Gegnern, ohne den Effekt zu verbrauchen.`,
      },
    };
  }

  // 5) Core mechanic-specific payoff summaries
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
            de: "Verbraucht Leichen, um Energie-Ladungen und Regeneration zu gewinnen.",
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
            de: "Verbraucht Rausch, um den Buff zu verstärken und seine Dauer zu verlängern.",
          },
        };
      }
      if (/frenzy charges?/i.test(desc)) {
        return {
          severity: "core",
          usageSummary: {
            en: "Consumes Rage to convert it into Frenzy Charges.",
            de: "Verbraucht Rausch und wandelt ihn in Raserei-Ladungen um.",
          },
        };
      }
      return {
        severity: "core",
        usageSummary: {
          en: "Consumes Rage to power up this skill's payoff damage or extra effects.",
          de: "Verbraucht Rausch, um den Payoff-Schaden oder zusätzliche Effekte dieses Skills zu verstärken.",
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
      const costDe = rageCost !== undefined ? `${rageCost} Rausch` : "Rausch";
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
      const costDe = rageCost !== undefined ? `${rageCost} Rausch` : "Rausch";
      return {
        severity: "core",
        usageSummary: {
          en: `Spends ${costEn} for +${moreDamageValue}% more Damage (no bonus without enough Rage).`,
          de: `Verbraucht ${costDe} für +${moreDamageValue} % More Damage (ohne genug Rausch kein Bonus).`,
        },
      };
    }
    if (/on spending rage with any skill/i.test(desc)) {
      return {
        severity: "core",
        usageSummary: {
          en: "Requires spending Rage elsewhere to build a buff that grants Rage on use.",
          de: "Erfordert Rausch-Verbrauch durch einen anderen Skill, um einen Buff für zusätzlichen Rausch aufzubauen.",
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

export function resolveSlotConsumerExplanation(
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

  // Every source has to do without the mechanic, e.g. a support may still need it.
  const [first, ...others] = explanations.map(({ alternatives }) => alternatives ?? []);
  const alternatives = first!.filter((mechanic) =>
    others.every((list) => list.includes(mechanic)),
  );

  return {
    severity,
    usageSummary: {
      en: enParts.join(" · "),
      de: deParts.join(" · "),
    },
    ...(alternatives.length > 0 ? { alternatives } : {}),
  };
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
    const norm = normalizeComboTag(raw);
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
        de: "Gewährt eine Widerstands-Ladung bei Full Armour Break (vollständigem Rüstungsbruch).",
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
      de: `Verbraucht optional eine Energie-Ladung für ${targetDeAcc}.`,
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
      de: `Gewährt ${targetDeAcc}, nachdem ein anderer Skill Rausch verbraucht hat.`,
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
