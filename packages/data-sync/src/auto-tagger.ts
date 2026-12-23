import type {
  MechanicTag,
  StatValue,
  SupportDrawback,
  SupportEffectSummary,
  SupportIntent,
} from "@poe2-planner/domain";

export interface AutoTaggedSkillMechanics {
  readonly produces: readonly MechanicTag[];
  readonly consumes: readonly MechanicTag[];
}

export interface AutoTaggedSupport {
  readonly intents: readonly SupportIntent[];
  readonly effects: readonly SupportEffectSummary[];
  readonly drawbacks: readonly SupportDrawback[];
  readonly addsProduces: readonly MechanicTag[];
  readonly addsConsumes: readonly MechanicTag[];
}

const SKILL_TYPE_TO_CONSUMES: Readonly<Record<string, MechanicTag>> = {
  SkillConsumesFreeze: "Freeze",
  SkillConsumesIgnite: "Ignite",
  SkillConsumesShock: "Shock",
  SkillConsumesBleeding: "Bleed",
  SkillConsumesPoison: "Poison",
  ConsumesFullyBrokenArmour: "ArmourBreak",
  ConsumesRage: "Rage",
  SkillConsumesPowerChargesOnUse: "PowerCharge",
  SkillConsumesFrenzyChargesOnUse: "FrenzyCharge",
  SkillConsumesEnduranceChargesOnUse: "EnduranceCharge",
  ConsumesInfusion: "Infusion",
  SkillConsumesParried: "Parried",
  SkillConsumesDazed: "Daze",
  TargetsDestructibleCorpses: "Corpse",
  TargetsDestructibleRareCorpses: "Corpse",
};

const SKILL_TYPE_TO_PRODUCES: Readonly<Record<string, MechanicTag>> = {
  NonDamageArmourBreak: "ArmourBreak",
  AppliesCurse: "Curse",
  Mark: "Mark",
  AppliesMaim: "Maim",
  AppliesParried: "Parried",
  GeneratesInfusion: "Infusion",
  CanGainGlory: "Glory",
  Detonator: "Detonate",
  EmpowersOtherSkill: "Empower",
  ModifiesNextSkill: "Empower",
  CausesBurning: "Ignite",
  NonHitChill: "Chill",
  ChillingArea: "Chill",
};

function sortUnique<T extends string>(items: Iterable<T>): T[] {
  return [...new Set(items)].sort();
}

export function classifySkillMechanics(input: {
  readonly skillTypes: readonly string[];
  readonly description: string;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
}): AutoTaggedSkillMechanics {
  const produces = new Set<MechanicTag>();
  const consumes = new Set<MechanicTag>();

  for (const st of input.skillTypes) {
    const consumed = SKILL_TYPE_TO_CONSUMES[st];
    if (consumed) consumes.add(consumed);
    const produced = SKILL_TYPE_TO_PRODUCES[st];
    if (produced) produces.add(produced);
  }

  const desc = input.description;
  const statIds = [
    ...input.constantStats.map((s) => s.id),
    ...input.stats,
  ].join(" ");

  // Rage production/consumption
  if (
    /\b(generat\w*|gain\w*|grant\w*)\s+[^.;]*\brage\b/i.test(desc) ||
    /gain_.*rage|rage_on_hit/i.test(statIds)
  ) {
    produces.add("Rage");
  }
  if (/\b(consum\w*|spend\w*)\s+[^.;]*\brage\b/i.test(desc)) {
    consumes.add("Rage");
  }

  // Specific Charge production & consumption
  if (/\b(generat\w*|gain\w*|grant\w*)\s+[^.;]*\bpower charge/i.test(desc)) {
    produces.add("PowerCharge");
  }
  if (/\b(generat\w*|gain\w*|grant\w*)\s+[^.;]*\bfrenzy charge/i.test(desc)) {
    produces.add("FrenzyCharge");
  }
  if (/\b(generat\w*|gain\w*|grant\w*)\s+[^.;]*\bendurance charge/i.test(desc)) {
    produces.add("EnduranceCharge");
  }
  if (/\b(consum\w*|spend\w*)\s+[^.;]*\bpower charge/i.test(desc)) {
    consumes.add("PowerCharge");
  }
  if (/\b(consum\w*|spend\w*)\s+[^.;]*\bfrenzy charge/i.test(desc)) {
    consumes.add("FrenzyCharge");
  }
  if (/\b(consum\w*|spend\w*)\s+[^.;]*\bendurance charge/i.test(desc)) {
    consumes.add("EnduranceCharge");
  }

  // Exposure / Armour Break / Stun / Ailments in description
  if (/\bexposure\b/i.test(desc)) {
    produces.add("Exposure");
  }
  if (
    /\bbreak\w*\s+(enemy\s+)?armour\b/i.test(desc) ||
    /armour_break/i.test(statIds)
  ) {
    if (!/cannot_break_armour/i.test(statIds)) {
      produces.add("ArmourBreak");
    }
  }
  if (/\bfully broken armour\b/i.test(desc) && /\bconsum/i.test(desc)) {
    consumes.add("ArmourBreak");
  }
  if (/\bprimed for stun\b/i.test(desc)) {
    consumes.add("Stun");
  }
  if (/\b(heavy stun|stun buildup|stuns? enemies)\b/i.test(desc)) {
    produces.add("Stun");
  }
  if (
    /\b(freezes?|freezing|freeze buildup)\b/i.test(desc) &&
    !/\b(cannot|never|consum\w*)\s+freeze\b/i.test(desc)
  ) {
    produces.add("Freeze");
  }
  if (
    /\b(chills?|chilling)\b/i.test(desc) &&
    !/\b(cannot|never)\s+chill\b/i.test(desc)
  ) {
    produces.add("Chill");
  }
  if (
    /\b(ignites?|igniting)\b/i.test(desc) &&
    !/\b(cannot|never|consum\w*)\s+ignite\b/i.test(desc)
  ) {
    produces.add("Ignite");
  }
  if (
    /\b(shocks?|shocking)\b/i.test(desc) &&
    !/\b(cannot|never|consum\w*)\s+shock\b/i.test(desc)
  ) {
    produces.add("Shock");
  }
  if (
    /\b(bleeds?|bleeding)\b/i.test(desc) &&
    !/\b(cannot|never|consum\w*)\s+bleed/i.test(desc)
  ) {
    produces.add("Bleed");
  }
  if (
    /\b(poisons?|poisoning)\b/i.test(desc) &&
    !/\b(cannot|never|consum\w*)\s+poison/i.test(desc)
  ) {
    produces.add("Poison");
  }
  if (/\b(blinds?|blinding)\b/i.test(desc)) {
    produces.add("Blind");
  }
  if (/\b(pins?|pinning)\b/i.test(desc)) {
    produces.add("Pin");
  }
  if (/\b(hinders?|hindering)\b/i.test(desc)) {
    produces.add("Hinder");
  }
  if (/\bdaze\b/i.test(desc) && !/\bconsum\w*\s+daze/i.test(desc)) {
    produces.add("Daze");
  }

  return {
    produces: sortUnique(produces),
    consumes: sortUnique(consumes),
  };
}

function addDrawbackIfNew(
  drawbacks: SupportDrawback[],
  entry: SupportDrawback,
): void {
  const exists = drawbacks.some(
    (d) =>
      d.kind === entry.kind &&
      d.statId === entry.statId &&
      d.label === entry.label,
  );
  if (!exists) {
    drawbacks.push(entry);
  }
}

function addEffectIfNew(
  effects: SupportEffectSummary[],
  entry: SupportEffectSummary,
): void {
  const exists = effects.some(
    (e) =>
      e.kind === entry.kind &&
      e.statId === entry.statId &&
      e.label === entry.label,
  );
  if (!exists) {
    effects.push(entry);
  }
}

function formatFlagLabel(statId: string): string {
  return statId
    .replace(/^support_/, "")
    .replace(/^base_/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function capitalizeWord(word: string): string {
  return word.length > 0 ? word[0]!.toUpperCase() + word.slice(1) : word;
}

function formatLessDamageLabel(
  statId: string,
  value: number,
  modifier: "less" | "reduced",
): string {
  const lower = statId.toLowerCase();

  // Off-type elemental / damage-type restrictions
  if (/fire_and_lightning_damage/.test(lower)) {
    return `${value}% ${modifier} Fire & Lightning Damage`;
  }
  if (/cold_and_lightning_damage/.test(lower)) {
    return `${value}% ${modifier} Cold & Lightning Damage`;
  }
  if (/cold_and_fire_damage/.test(lower)) {
    return `${value}% ${modifier} Cold & Fire Damage`;
  }
  if (/elemental_damage/.test(lower)) {
    return `${value}% ${modifier} Elemental Damage`;
  }

  // Specific skill / delivery / conditional scopes
  if (/non_command_skills/.test(lower)) {
    return `${value}% ${modifier} Non-Command Minion Damage`;
  }
  if (/forked_projectile_damage/.test(lower)) {
    return `${value}% ${modifier} Forked Projectile Damage`;
  }
  if (/if_pierced_enemy/.test(lower)) {
    return `${value}% ${modifier} Projectile Damage after Piercing`;
  }
  if (/per_pierced_target/.test(lower)) {
    return `${value}% ${modifier} Damage per Pierced Target`;
  }
  if (/after_chaining/.test(lower)) {
    return `${value}% ${modifier} Hit Damage after Chaining`;
  }
  if (/repeat_use_damage/.test(lower)) {
    return `${value}% ${modifier} Damage on Repeats`;
  }
  if (/with_non_spectral_projectiles/.test(lower)) {
    return `${value}% ${modifier} Non-Spectral Projectile Damage`;
  }
  if (/with_spectral_projectiles/.test(lower)) {
    return `${value}% ${modifier} Spectral Projectile Damage`;
  }
  if (/each_splinter/.test(lower)) {
    return `${value}% ${modifier} Damage per Splinter`;
  }
  if (/in_weapon_set_one/.test(lower)) {
    return `${value}% ${modifier} Damage in Weapon Set I`;
  }
  if (/vs_lower_percent_life_target/.test(lower)) {
    return `${value}% ${modifier} Melee Damage vs. Lower-Life Targets`;
  }
  if (/aftershock_damage/.test(lower)) {
    return `${value}% ${modifier} Aftershock Damage`;
  }
  if (/offering_casted_spell_damage/.test(lower)) {
    return `${value}% ${modifier} Offering Spell Damage`;
  }
  if (/fractured_mimic_spell_damage/.test(lower)) {
    return `${value}% ${modifier} Mimic Spell Damage`;
  }
  if (/projectile_damage/.test(lower)) {
    return `${value}% ${modifier} Projectile Damage`;
  }
  if (/melee_damage/.test(lower)) {
    return `${value}% ${modifier} Melee Damage`;
  }
  if (/minion_damage/.test(lower)) {
    return `${value}% ${modifier} Minion Damage`;
  }
  if (/hit_damage/.test(lower)) {
    return `${value}% ${modifier} Hit Damage`;
  }

  return `${value}% ${modifier} Damage`;
}

function formatAddedDamageLabel(statId: string, value: number): string {
  const lower = statId.toLowerCase();

  const gainMatch = lower.match(/gain_as_(cold|fire|lightning|chaos|physical)/);
  if (gainMatch?.[1]) {
    return `+${value}% Gain as ${capitalizeWord(gainMatch[1])} Damage`;
  }

  if (!/minimum_|maximum_/.test(lower)) {
    const addedMatch = lower.match(
      /added_(cold|fire|lightning|chaos|physical)_(?:attack_|spell_)?damage/,
    );
    if (addedMatch?.[1]) {
      return `+${value}% added ${capitalizeWord(addedMatch[1])} Damage`;
    }
  }

  return `+${value}% extra/added Damage`;
}

export function classifySupport(input: {
  readonly manaMultiplier: number;
  readonly addSkillTypes: readonly string[];
  readonly tags: readonly string[];
  readonly description: string;
  readonly constantStats: readonly StatValue[];
  readonly stats: readonly string[];
}): AutoTaggedSupport {
  const intents = new Set<SupportIntent>();
  const effects: SupportEffectSummary[] = [];
  const drawbacks: SupportDrawback[] = [];
  const addsProduces = new Set<MechanicTag>();
  const addsConsumes = new Set<MechanicTag>();

  // 1. Mana multiplier
  if (input.manaMultiplier > 0) {
    addDrawbackIfNew(drawbacks, {
      kind: "manaMultiplier",
      value: input.manaMultiplier,
      label: `+${input.manaMultiplier}% Mana Cost`,
    });
  } else if (input.manaMultiplier < 0) {
    intents.add("utilityDefense");
    addEffectIfNew(effects, {
      kind: "manaEfficiency",
      value: Math.abs(input.manaMultiplier),
      label: `${input.manaMultiplier}% Mana Cost`,
    });
  }

  // 2. Added SkillTypes signals
  if (input.addSkillTypes.includes("HasUsageCondition")) {
    addDrawbackIfNew(drawbacks, {
      kind: "usageCondition",
      label: "Adds a usage condition",
    });
  }
  if (input.addSkillTypes.includes("Cooldown")) {
    addDrawbackIfNew(drawbacks, {
      kind: "addedCooldown",
      label: "Adds a cooldown",
    });
  }

  // 3. Constant numeric stats
  for (const { id, value } of input.constantStats) {
    const lower = id.toLowerCase();

    // Cooldown time added
    if (/cooldown_time_ms|interval_duration|interval_ms/.test(lower) && value > 0) {
      addDrawbackIfNew(drawbacks, {
        kind: "addedCooldown",
        value,
        statId: id,
        label: `${(value / 1000).toFixed(1).replace(/\.0$/, "")}s cooldown/interval`,
      });
    }

    // Resource consumption
    if (/consume_enemy_freeze/.test(lower)) {
      addsConsumes.add("Freeze");
      addDrawbackIfNew(drawbacks, {
        kind: "consumesResource",
        statId: id,
        label: "Consumes Freeze on hit",
      });
    }
    if (/consume_enemy_ignite/.test(lower)) {
      addsConsumes.add("Ignite");
      addDrawbackIfNew(drawbacks, {
        kind: "consumesResource",
        statId: id,
        label: "Consumes Ignite on hit",
      });
    }
    if (/consume_enemy_shock/.test(lower)) {
      addsConsumes.add("Shock");
      addDrawbackIfNew(drawbacks, {
        kind: "consumesResource",
        statId: id,
        label: "Consumes Shock on hit",
      });
    }
    if (/spending_x_rage|consume.*rage/.test(lower)) {
      addsConsumes.add("Rage");
      addDrawbackIfNew(drawbacks, {
        kind: "consumesResource",
        value,
        statId: id,
        label: `Spends ${value} Rage`,
      });
    }

    // Speed (Attack / Cast / Skill / Action) - check BEFORE generic damage regex
    // because some PoB2 stat IDs include the gem name like "support_melee_physical_damage_attack_speed_+%_final".
    if (/(attack|cast|skill|action|totem|trap)_speed_\+%_final/.test(lower)) {
      if (value > 0) {
        intents.add("damage");
        addEffectIfNew(effects, {
          kind: "moreSpeed",
          value,
          statId: id,
          label: `+${value}% more Speed`,
        });
      } else if (value < 0) {
        addDrawbackIfNew(drawbacks, {
          kind: "lessSpeed",
          value,
          statId: id,
          label: `${value}% less Speed`,
        });
      }
      continue;
    }
    if (/(attack|cast|skill|action)_speed_\+%/.test(lower)) {
      if (value > 0) {
        intents.add("damage");
        addEffectIfNew(effects, {
          kind: "increasedSpeed",
          value,
          statId: id,
          label: `+${value}% increased Speed`,
        });
      } else if (value < 0) {
        addDrawbackIfNew(drawbacks, {
          kind: "lessSpeed",
          value,
          statId: id,
          label: `${value}% reduced Speed`,
        });
      }
      continue;
    }

    // Area of Effect / growing radius - check BEFORE generic damage regex
    if (/area_of_effect_\+%|radius_\+%/.test(lower)) {
      if (value > 0) {
        intents.add("clearAoe");
        addEffectIfNew(effects, {
          kind: "areaOfEffect",
          value,
          statId: id,
          label: `+${value}% Area of Effect`,
        });
      } else if (value < 0) {
        addDrawbackIfNew(drawbacks, {
          kind: "lessArea",
          value,
          statId: id,
          label: `${value}% Area of Effect`,
        });
      }
      continue;
    }

    // Damage taken modifiers - check BEFORE generic damage regex so defensive
    // reductions (e.g. Meat Shield "Minions take 35% less Damage") are not
    // misclassified as lessDamage dealt.
    if (/damage_taken_\+%/.test(lower)) {
      const isFinal = /_final\b/.test(lower);
      const mod = isFinal ? "less" : "reduced";
      const incMod = isFinal ? "more" : "increased";
      if (value < 0) {
        intents.add("utilityDefense");
        addEffectIfNew(effects, {
          kind: "defense",
          value: Math.abs(value),
          statId: id,
          label: /minion/.test(lower)
            ? `Minions take ${Math.abs(value)}% ${mod} Damage`
            : `${Math.abs(value)}% ${mod} Damage taken`,
        });
      } else if (value > 0) {
        addDrawbackIfNew(drawbacks, {
          kind: "other",
          value,
          statId: id,
          label: /minion/.test(lower)
            ? `Minions take +${value}% ${incMod} Damage`
            : `+${value}% ${incMod} Damage taken`,
        });
      }
      continue;
    }

    // Critical Strike Chance penalty - check BEFORE generic damage regex
    // because some PoB2 stat IDs include the gem name "critical_damage"
    // (e.g. "support_critical_damage_critical_strike_chance_+%_final").
    if (/critical_strike_chance_\+%/.test(lower) && value < 0) {
      const mod = /_final\b/.test(lower) ? "less" : "reduced";
      addDrawbackIfNew(drawbacks, {
        kind: "other",
        value,
        statId: id,
        label: `${value}% ${mod} Critical Hit Chance`,
      });
      continue;
    }

    // Stun multiplier penalty - check BEFORE generic damage regex
    // (e.g. "support_fury_hit_damage_stun_multiplier_+%_final").
    if (/stun_multiplier_\+%/.test(lower) && value < 0) {
      const mod = /_final\b/.test(lower) ? "less" : "reduced";
      addDrawbackIfNew(drawbacks, {
        kind: "other",
        value,
        statId: id,
        label: `${value}% ${mod} Stun Buildup`,
      });
      continue;
    }

    // More / Less Damage
    if (/damage.*_\+%_final/.test(lower) || /_damage_final/.test(lower)) {
      if (value > 0) {
        intents.add("damage");
        addEffectIfNew(effects, {
          kind: "moreDamage",
          value,
          statId: id,
          label: `+${value}% more Damage`,
        });
      } else if (value < 0) {
        addDrawbackIfNew(drawbacks, {
          kind: "lessDamage",
          value,
          statId: id,
          label: formatLessDamageLabel(id, value, "less"),
        });
      }
      continue;
    }

    // Increased Damage / Added Damage
    if (/damage_\+%/.test(lower) && !/taken/.test(lower)) {
      if (value > 0) {
        intents.add("damage");
        addEffectIfNew(effects, {
          kind: "increasedDamage",
          value,
          statId: id,
          label: `+${value}% increased Damage`,
        });
      } else if (value < 0) {
        addDrawbackIfNew(drawbacks, {
          kind: "lessDamage",
          value,
          statId: id,
          label: formatLessDamageLabel(id, value, "reduced"),
        });
      }
    } else if (/gain_as_|added_.*damage/.test(lower) && value > 0) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "addedDamage",
        value,
        statId: id,
        label: formatAddedDamageLabel(id, value),
      });
    }

    // Penetration / Exposure
    if (/penetrat|resistance_reduction/.test(lower) && value !== 0) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "penetration",
        value: Math.abs(value),
        statId: id,
        label: `${Math.abs(value)}% Penetration / Res reduction`,
      });
    }

    // Gem level (+1/+2 skill level = base scaling boost, separated cleanly from moreDamage)
    if (/gem_level_\+/.test(lower) && value > 0) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "gemLevel",
        value,
        statId: id,
        label: `+${value} to Skill Gem Level`,
      });
    }

    // Accuracy (note: PoB2 has typo "accurary" in one stat ID)
    if (/accura[cr]y/.test(lower) && value > 0) {
      intents.add("damage");
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "increasedDamage",
        value,
        statId: id,
        label: `+${value}% Accuracy`,
      });
    }

    // Ancestral boost / Thorns / Impale / Decay
    if (/ancestral_slam|ancestral_boost|infernal_ancestors/.test(lower)) {
      intents.add("damage");
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "comboPayoff",
        statId: id,
        label: "Grants Ancestral Boost",
      });
    }
    if (/thorns_damage|impale|decay_inflicted/.test(lower) && value > 0) {
      intents.add("damage");
      if (/impale|decay/.test(lower)) {
        intents.add("controlSynergy");
      }
      addEffectIfNew(effects, {
        kind: "addedDamage",
        value,
        statId: id,
        label: formatFlagLabel(id),
      });
    }

    // Crit
    if (/critical/.test(lower) && value > 0) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "crit",
        value,
        statId: id,
        label: `+${value}% Critical bonus`,
      });
    }

    // Projectiles / Chain / Fork / Pierce / Aftershock
    if (/additional_projectile|crossbow_bolts_\+/.test(lower) && value > 0) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "additionalProjectiles",
        value,
        statId: id,
        label: `+${value} Projectiles`,
      });
    }
    if (/number_of_chains|chain_/.test(lower) && value > 0) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "chain",
        value,
        statId: id,
        label: `+${value} Chains`,
      });
    }
    if (/fork/.test(lower)) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "fork",
        statId: id,
        label: "Projectiles Fork",
      });
    }
    if (/pierce/.test(lower) && value > 0) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "pierce",
        value,
        statId: id,
        label: `+${value} Pierce`,
      });
    }
    if (/aftershock|shockwave|explosion|splash/.test(lower) && value > 0) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "aftershock",
        value,
        statId: id,
        label: `${value}% Aftershock / AoE proc`,
      });
    }

    // Armour Break / Stun / Ailments
    if (/armour_break/.test(lower) && value > 0) {
      intents.add("controlSynergy");
      addsProduces.add("ArmourBreak");
      addEffectIfNew(effects, {
        kind: "armourBreak",
        value,
        statId: id,
        label: `+${value}% Armour Break`,
      });
    }
    if (/stun/.test(lower) && value > 0) {
      intents.add("controlSynergy");
      addsProduces.add("Stun");
      addEffectIfNew(effects, {
        kind: "stunBuildup",
        value,
        statId: id,
        label: `+${value}% Stun buildup`,
      });
    }
    const tokens = new Set(lower.split(/[^a-z0-9]+/).filter(Boolean));
    const hasAilmentToken =
      tokens.has("freeze") ||
      tokens.has("frozen") ||
      tokens.has("chill") ||
      tokens.has("chilling") ||
      tokens.has("ignite") ||
      tokens.has("ignites") ||
      tokens.has("shock") ||
      tokens.has("shocked") ||
      tokens.has("bleed") ||
      tokens.has("bleeding") ||
      tokens.has("poison") ||
      tokens.has("electrocute") ||
      tokens.has("ailment") ||
      tokens.has("ailments") ||
      tokens.has("exposure") ||
      tokens.has("blind") ||
      tokens.has("maim") ||
      tokens.has("pin") ||
      tokens.has("pinning") ||
      tokens.has("hinder") ||
      tokens.has("daze") ||
      tokens.has("dazed");

    if (hasAilmentToken && value > 0) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "ailmentBuildup",
        value,
        statId: id,
        label: `+${value}% Ailment/Control effect`,
      });
      if (tokens.has("freeze") || tokens.has("frozen")) addsProduces.add("Freeze");
      if (tokens.has("chill") || tokens.has("chilling")) addsProduces.add("Chill");
      if (tokens.has("ignite") || tokens.has("ignites")) addsProduces.add("Ignite");
      if (tokens.has("shock") || tokens.has("shocked")) addsProduces.add("Shock");
      if (tokens.has("bleed") || tokens.has("bleeding")) addsProduces.add("Bleed");
      if (tokens.has("poison")) addsProduces.add("Poison");
      if (tokens.has("exposure")) addsProduces.add("Exposure");
      if (tokens.has("blind")) addsProduces.add("Blind");
      if (tokens.has("maim")) addsProduces.add("Maim");
      if (tokens.has("pin") || tokens.has("pinning")) addsProduces.add("Pin");
      if (tokens.has("hinder")) addsProduces.add("Hinder");
      if (tokens.has("daze") || tokens.has("dazed")) addsProduces.add("Daze");
    }

    // Charges / Rage / Combo / Seals
    if (/(power_charge|frenzy_charge|endurance_charge|gain.*rage)/.test(lower) && value > 0) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "chargeGeneration",
        value,
        statId: id,
        label: "Generates Charges / Rage",
      });
      if (/power_charge/.test(lower)) addsProduces.add("PowerCharge");
      if (/frenzy_charge/.test(lower)) addsProduces.add("FrenzyCharge");
      if (/endurance_charge/.test(lower)) addsProduces.add("EnduranceCharge");
      if (/rage/.test(lower)) addsProduces.add("Rage");
    }

    // Energy / Knockback / Intimidate / Hex spread / Rare mod steal / Consecrated Ground
    if (/energy_generated|refund.*energy|removing_charges|intimidate|transfer_hex|rare_monster_mod|knockback|consecrated_ground|corpse|hazard|flesh_chunks/.test(lower)) {
      intents.add("controlSynergy");
      if (/transfer_hex/.test(lower)) {
        intents.add("clearAoe");
      }
      addEffectIfNew(effects, {
        kind: "trigger",
        value,
        statId: id,
        label: formatFlagLabel(id),
      });
    }

    // Ammo / Bolt conservation / Durability / Extra uses
    if (/not_consume_ammo|load_a_bolt|additional_uses_before_expiry|additional_usages/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "manaEfficiency",
        value,
        statId: id,
        label: formatFlagLabel(id),
      });
    }

    // Utility & Defense
    if (/duration_\+%/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "duration",
        value,
        statId: id,
        label: `+${value}% Duration`,
      });
    }
    if (/cooldown_recovery|cooldown_speed/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "cooldownRecovery",
        value,
        statId: id,
        label: `+${value}% Cooldown Recovery`,
      });
    }
    if (/(mana_cost|skill_cost|cost_\+%)/.test(lower) && value < 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "manaEfficiency",
        value: Math.abs(value),
        statId: id,
        label: `${value}% Skill Cost`,
      });
    }
    if (/(leech|life_on|mana_on|recover|regen)/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "leechRecovery",
        value,
        statId: id,
        label: `+${value}% Recovery / Leech`,
      });
    }
    if (/(armour|evasion|energy_shield|block|guard|movement_speed|maximum_life|resist)/.test(lower) && !/enemy|armour_break|ignore/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "defense",
        value,
        statId: id,
        label: formatFlagLabel(id),
      });
    }
  }

  // 4. Boolean stat flags
  for (const statId of input.stats) {
    const lower = statId.toLowerCase();

    if (/^(never_|cannot_(break_armour|cause_bleeding|poison|chill|freeze|ignite|shock|stun))/.test(lower)) {
      addDrawbackIfNew(drawbacks, {
        kind: "cannotInflictAilment",
        statId,
        label: formatFlagLabel(statId),
      });
      continue;
    }

    if (/deal_no_.*damage/.test(lower)) {
      addDrawbackIfNew(drawbacks, {
        kind: "cannotDealDamageType",
        statId,
        label: formatFlagLabel(statId),
      });
      continue;
    }

    if (/allowed_is_1|cannot_be_used/.test(lower)) {
      addDrawbackIfNew(drawbacks, {
        kind: "limitRestriction",
        statId,
        label: formatFlagLabel(statId),
      });
      continue;
    }

    if (/ignore_enemy_.*resistance/.test(lower)) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "penetration",
        statId,
        label: formatFlagLabel(statId),
      });
    } else if (/armour_explosion|shockwave|aftershock|nova/.test(lower)) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "aftershock",
        statId,
        label: formatFlagLabel(statId),
      });
    } else if (/ancestral|repeat_last_step|combo/.test(lower)) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "comboPayoff",
        statId,
        label: formatFlagLabel(statId),
      });
    } else if (/consume_enemy_freeze/.test(lower)) {
      addsConsumes.add("Freeze");
      intents.add("controlSynergy");
    } else if (/curse|exposure|blind|maim|pin|hinder|bleed|ignite|freeze|chill|shock|poison|daze/.test(lower)) {
      intents.add("controlSynergy");
    } else if (/trigger|sealed|unleash/.test(lower)) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "trigger",
        statId,
        label: formatFlagLabel(statId),
      });
    }
  }

  // 5. Description fallback so uniquely coded supports still get accurate intent classification
  const desc = input.description;
  if (intents.size === 0 || effects.length === 0) {
    if (/\b(more damage|increased damage|extra .* damage|damage gained|lucky|critical|penetrates?|ignores? .* resistance|ancestral boost|ancestrally boosted|additional level|culls?|execution|culling strike|impale|thorns|accuracy|attack damage|spell damage|elemental damage|chaos damage|physical damage)\b/i.test(desc)) {
      intents.add("damage");
    }
    if (/\b(area of effect|aftershock|shockwave|explodes?|explosion|additional projectile|chains?|forks?|pierces?|splits?|nova|splash|fissures?|spreading|grow over time|radius)\b/i.test(desc)) {
      intents.add("clearAoe");
    }
    if (/\b(freeze|chill|ignite|shock|bleed|poison|armour break|break armour|stun|daze|blind|maim|pin|hinder|exposure|curse|hex|mark|charge|rage|infusion|combo|triggers?|remnants?|glory|parry|electrocute|wither|cull|minion|companion|totem|knockback|intimidate|corpse|energy|hazard|steal a modifier|consecrated ground|presence)\b/i.test(desc)) {
      intents.add("controlSynergy");
    }
    if (/\b(mana|cost|cooldown|duration|leech|recover|life|energy shield|armour|evasion|block|movement speed|moving|speed|guard|ward|flask|charm|reservation|spirit|defend|resist|stealth|ammo|bolt|reload|grenade|do not bounce|last longer|additional time|unable to take)\b/i.test(desc)) {
      intents.add("utilityDefense");
    }
  }

  // Remove any contradiction where support explicitly disables an ailment it mentioned
  if (input.stats.some((s) => /never_freeze|cannot_freeze/i.test(s))) {
    addsProduces.delete("Freeze");
  }
  if (input.stats.some((s) => /never_ignite|cannot_ignite/i.test(s))) {
    addsProduces.delete("Ignite");
  }
  if (input.stats.some((s) => /never_shock|cannot_shock/i.test(s))) {
    addsProduces.delete("Shock");
  }
  if (input.stats.some((s) => /cannot_break_armour/i.test(s))) {
    addsProduces.delete("ArmourBreak");
  }
  if (input.stats.some((s) => /cannot_cause_bleeding/i.test(s))) {
    addsProduces.delete("Bleed");
  }

  return {
    intents: sortUnique(intents),
    effects,
    drawbacks,
    addsProduces: sortUnique(addsProduces),
    addsConsumes: sortUnique(addsConsumes),
  };
}
