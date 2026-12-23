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
  readonly triggerMechanics: readonly MechanicTag[];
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
  if (
    /\b(consum\w*|spend\w*)\s+[^.;]*\bpower charge/i.test(desc) ||
    /\bexpend\w*\s+(?:an?\s+|all\s+|\d+\s+)?power charge/i.test(desc)
  ) {
    consumes.add("PowerCharge");
  }
  if (
    /\b(consum\w*|spend\w*)\s+[^.;]*\bfrenzy charge/i.test(desc) ||
    /\bexpend\w*\s+(?:an?\s+|all\s+|\d+\s+)?frenzy charge/i.test(desc)
  ) {
    consumes.add("FrenzyCharge");
  }
  if (
    /\b(consum\w*|spend\w*)\s+[^.;]*\bendurance charge/i.test(desc) ||
    /\bexpend\w*\s+(?:an?\s+|all\s+|\d+\s+)?endurance charge/i.test(desc)
  ) {
    consumes.add("EnduranceCharge");
  }

  // Non-Mark skills that explicitly activate or trigger off Marked enemies
  // (e.g. Cross Slash: "Hitting a Marked enemy with both gouges will Activate the Mark",
  //  Curtain Call: "Triggers when your Marks activate")
  if (
    !input.skillTypes.includes("Mark") &&
    (/\b(?:hitting|attacking|striking)\s+(?:a\s+)?marked\s+(?:enemy|target)\b/i.test(
      desc,
    ) ||
      /\bactivate(?:s|d)?\s+the\s+mark\b/i.test(desc) ||
      /\bwhen\s+your\s+marks?\s+activate\b/i.test(desc) ||
      /mark_activation/i.test(statIds))
  ) {
    consumes.add("Mark");
  }

  // Skills that directly react to or consume Freeze on Frozen enemies
  // (e.g. Shred: "Attacking a Frozen enemy will Trigger Ice Fragments",
  //  Fragmentation Rounds: "Bolts that hit a Frozen enemy Consume the Freeze",
  //  Frost Darts: "Projectiles that Hit a Chilled or Frozen target create chunks of ice",
  //  Concussive Trap: "Frozen targets Hit have their icy coating shattered")
  if (
    /\b(?:attacking|hitting|striking)\s+(?:a\s+|an\s+)?(?:chilled\s+or\s+)?frozen\s+(?:enemy|enemies|target|targets)\b/i.test(
      desc,
    ) ||
    /\bhits?\s+(?:a|an)\s+(?:chilled\s+or\s+)?frozen\s+(?:enemy|enemies|target|targets)\b/i.test(
      desc,
    ) ||
    /\bfrozen\s+(?:enemy|enemies|target|targets)\s+hit\b/i.test(desc) ||
    /\bconsum\w*\s+(?:the\s+)?freeze\b/i.test(desc) ||
    /_vs_frozen_enemies\b/i.test(statIds)
  ) {
    consumes.add("Freeze");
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
    !/\b(cannot|never|consum\w*)\s+(?:the\s+)?freeze\b/i.test(desc) &&
    !/\bfreeze\s+is\s+consumed\b/i.test(desc) &&
    !/\bnever_freeze(?:_or_chill)?\b/i.test(statIds)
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

function extractTriggerMechanicsFromStatId(
  statId: string,
): MechanicTag[] {
  const lower = statId.toLowerCase();
  const triggers: MechanicTag[] = [];

  if (
    /_on_freez(?:e|ing)(?:_|$)|^freeze_applies_|_(?:against|vs)_frozen(?:_|$)|_from_frozen_enemy|_hitting_frozen_enemy/.test(
      lower,
    )
  ) {
    triggers.push("Freeze");
  }
  if (
    /_on_ignite(?:_|$)|_when_you_ignite|_on_ignited_enemy|_vs_ignited(?:_|$)/.test(
      lower,
    )
  ) {
    triggers.push("Ignite");
  }
  if (
    /_on_shock(?:_|$)|_on_shock_or_electrocute|_killing_shocked_enemies|_targets_shocked_by_this/.test(
      lower,
    )
  ) {
    triggers.push("Shock");
  }
  if (
    /_on_heavy_stunn?(?:ing)?(?:_|$)|_on_stun(?:_|$)|_hitting_heavy_stunned/.test(
      lower,
    )
  ) {
    triggers.push("Stun");
  }
  if (
    /_on_full_armour_break(?:_|$)|_on_fully_armour_breaking|_fully_armour_broken(?:_|$)/.test(
      lower,
    )
  ) {
    triggers.push("ArmourBreak");
  }
  if (
    /_on_applying_bleed(?:_|$)|_bleeding_enem(?:y|ies)|_vs_bleeding(?:_|$)|_while_bleeding(?:_|$)/.test(
      lower,
    )
  ) {
    triggers.push("Bleed");
  }
  if (/_vs_poisoned(?:_|$)|_of_poison_damage_over_poison_duration/.test(lower)) {
    triggers.push("Poison");
  }
  if (/_on_pin(?:_|$)|^pinned_enemies_/.test(lower)) {
    triggers.push("Pin");
  }
  if (/_vs_blinded_enemies|_killing_a_blinded_enemy/.test(lower)) {
    triggers.push("Blind");
  }
  if (/_when_applying_parry/.test(lower)) {
    triggers.push("Parried");
  }
  if (/_on_mark_activate(?:_|$)|^marked_enemy_/.test(lower)) {
    triggers.push("Mark");
  }
  if (/_on_power_charge_gain_/.test(lower)) {
    triggers.push("PowerCharge");
  }
  if (/_on_frenzy_charge_gain_/.test(lower)) {
    triggers.push("FrenzyCharge");
  }
  if (/_on_endurance_charge_gain_/.test(lower)) {
    triggers.push("EnduranceCharge");
  }

  return triggers;
}

/**
 * Strips conditional/trigger clauses and gem-name prefixes from a PoB2 stat ID
 * so downstream production checks inspect only the stat's actual effect clause.
 */
function stripTriggerAndConditionalClauses(lower: string): string {
  return lower
    .replace(
      /^(?:support_)?(?:stunforged|stronger_ignites|deadly_poison|deep_cuts|pinned|bursting_plague|demolisher|increased_armour_break|lasting_shock|scouring_flame|frostfire|stormfire|creeping_chill|shocking_leap|chilly_blades?|chilling_ice|freezefork|mixed_maladies|knights_legacy|steadfast|overextend|stunning_magic|bloodlust|unseen|conduction|ignition|hypothermia)_/,
      "",
    )
    .replace(/^support_on_(?:power|frenzy|endurance)_charge_gain_/, "")
    .replace(/^freeze_applies_/, "")
    .replace(/^(?:pinned|marked)_enem(?:y|ies)_/, "")
    .replace(/^crushed_target_/, "")
    .replace(
      /_on_(?:full_armour_break|fully_armour_breaking|heavy_stunn?(?:ing)?|stun(?:_|$)|freeze(?:_|$)|freezing(?:_|$)|ignite(?:_|$)|ignited_|shock(?:_|$)|shock_or_electrocute|applying_bleed|pin(?:_|$)|mark_activate|killing_a_blinded_enemy|hit_bleeding_enemy|melee_kill_bleeding_enemy|striking_(?:rare_|unique_)?anvil_enemy|critical_hit).*$/,
      "",
    )
    .replace(/_(?:when|while|against|vs|if|instead_of)_.*$/, "")
    .replace(/_killing_(?:shocked|bleeding|blinded|frozen|ignited)_.*$/, "")
    .replace(/_for_%_of_poison_damage.*$/, "");
}

function isPureScalingOrDurationStat(effectClause: string): boolean {
  return (
    /_(?:duration|effect|amount|taken|threshold)_\+%/.test(effectClause) ||
    /(?:chance_to_(?:ignite|shock|freeze|bleed|poison)|shock_chance|ignite_chance|freeze_chance)_\+%/.test(
      effectClause,
    ) ||
    /faster_(?:poison|burn|bleed)|_proliferation_radius|_additional_poison_stacks|_store_%_poison_applied|_chance_to_shock_nearby_enemy|refresh_ignite_duration/.test(
      effectClause,
    )
  );
}

function extractConsumedMechanicsFromStatId(statId: string): MechanicTag[] {
  const lower = statId.toLowerCase();
  if (/^(?:cannot|never)_consume/.test(lower)) {
    return [];
  }

  const consumed: MechanicTag[] = [];
  if (
    /consume_(?:enemy_|all_)?freeze|consume_ignite_freeze_shock/.test(lower)
  ) {
    consumed.push("Freeze");
  }
  if (
    /consume_(?:enemy_|all_)?ignite|consume_ignite_freeze_shock/.test(lower)
  ) {
    consumed.push("Ignite");
  }
  if (
    /consume_(?:enemy_|all_)?shock|consume_ignite_freeze_shock/.test(lower)
  ) {
    consumed.push("Shock");
  }
  if (/consume_(?:enemy_)?(?:fully_broken_armour|armour_break)/.test(lower)) {
    consumed.push("ArmourBreak");
  }
  if (/consume_maim/.test(lower)) {
    consumed.push("Maim");
  }
  if (/consume_parry_debuff/.test(lower)) {
    consumed.push("Parried");
  }
  if (/(?:spending|consumes?)_x_rage/.test(lower)) {
    consumed.push("Rage");
  }
  if (/consume_(?:x_)?power_charges?/.test(lower)) {
    consumed.push("PowerCharge");
  }
  if (/consume_(?:x_)?frenzy_charges?/.test(lower)) {
    consumed.push("FrenzyCharge");
  }
  if (/consume_(?:x_)?endurance_charges?/.test(lower)) {
    consumed.push("EnduranceCharge");
  }

  return consumed;
}

function extractProducedMechanicsFromStat(
  effectClause: string,
): MechanicTag[] {
  if (isPureScalingOrDurationStat(effectClause)) {
    return [];
  }
  if (/_self(?:_|$)/.test(effectClause)) {
    return [];
  }

  const produced: MechanicTag[] = [];

  // Armour Break production (e.g. "break_%_armour", "as_armour_break", "apply_x_armour_break", "armour_break_for_%_of_...")
  if (
    (/(?:^|_)armour_break(?:$|_)/.test(effectClause) &&
      !/consume_/.test(effectClause)) ||
    /break_(?:%|x)_armour/.test(effectClause)
  ) {
    produced.push("ArmourBreak");
  }

  // Exposure application (excludes "exposure_effect_+%")
  if (/(?:apply|applies|inflict|all)_.*exposure/.test(effectClause)) {
    produced.push("Exposure");
  }

  // Direct ailment / control infliction or ground creation
  if (
    /base_chance_to_inflict_bleeding_%|bleed(?:ing)?_on_hit_%/.test(
      effectClause,
    )
  ) {
    produced.push("Bleed");
  }
  if (
    /base_chance_to_poison_on_hit_%|poison_on_hit_%/.test(effectClause)
  ) {
    produced.push("Poison");
  }
  if (/maim_on_hit_%|inflict_maim/.test(effectClause) && !/consume_maim/.test(effectClause)) {
    produced.push("Maim");
  }
  if (/blind_on_hit|blind_aura|inflict_blind/.test(effectClause)) {
    produced.push("Blind");
  }
  if (
    /minions_ignite_for_|base_chance_to_ignite_%|always_ignite|inflict_ignite/.test(
      effectClause,
    )
  ) {
    produced.push("Ignite");
  }
  if (/create_chilled_ground|always_chill|chill_on_hit/.test(effectClause)) {
    produced.push("Chill");
  }
  if (
    /allow_enemies_to_be_frozen|always_freeze|base_chance_to_freeze_%|inflict_freeze/.test(
      effectClause,
    )
  ) {
    produced.push("Freeze");
  }
  if (
    /create_shocked_ground|trigger_shocked_ground|always_shock|base_chance_to_shock_%|inflict_shock/.test(
      effectClause,
    )
  ) {
    produced.push("Shock");
  }
  if (/_can_pin(?:_|$)|buildup_pin_instead_of_stun/.test(effectClause)) {
    produced.push("Pin");
  }
  if (/hinder_on_hit|inflict_hinder|applies_hinder/.test(effectClause)) {
    produced.push("Hinder");
  }
  if (/inflict_daze|daze_on_hit|buildup_daze/.test(effectClause)) {
    produced.push("Daze");
  }

  // Explicit Charge / Rage generation (never consumption like "consume_power_charge" or "spending_x_rage")
  if (/(?:gain|grant)_(?:a_|x_)?power_charge/.test(effectClause)) {
    produced.push("PowerCharge");
  }
  if (/(?:gain|grant)_(?:a_|x_)?frenzy_charge/.test(effectClause)) {
    produced.push("FrenzyCharge");
  }
  if (/(?:gain|grant)_(?:a_|x_)?endurance_charge/.test(effectClause)) {
    produced.push("EnduranceCharge");
  }
  if (
    /(?:gain|grant)_(?:x%?_of_(?:maximum_|darkness_consumed_as_)?|x_)?rage|rage_on_(?:melee_)?hit/.test(
      effectClause,
    )
  ) {
    produced.push("Rage");
  }

  return produced;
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
  const triggerMechanics = new Set<MechanicTag>();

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
    const effectClause = stripTriggerAndConditionalClauses(lower);

    // Record structured trigger prerequisites from conditional stat clauses
    for (const trigger of extractTriggerMechanicsFromStatId(lower)) {
      triggerMechanics.add(trigger);
    }

    // Cooldown time added
    if (/cooldown_time_ms|interval_duration|interval_ms/.test(lower) && value > 0) {
      addDrawbackIfNew(drawbacks, {
        kind: "addedCooldown",
        value,
        statId: id,
        label: `${(value / 1000).toFixed(1).replace(/\.0$/, "")}s cooldown/interval`,
      });
    }

    // Resource consumption (explicit consume/spend stats only)
    for (const consumed of extractConsumedMechanicsFromStatId(lower)) {
      addsConsumes.add(consumed);
      if (consumed === "Freeze") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          statId: id,
          label: "Consumes Freeze on hit",
        });
      } else if (consumed === "Ignite") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          statId: id,
          label: "Consumes Ignite on hit",
        });
      } else if (consumed === "Shock") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          statId: id,
          label: "Consumes Shock on hit",
        });
      } else if (consumed === "Rage") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          value,
          statId: id,
          label: `Spends ${value} Rage`,
        });
      } else if (consumed === "ArmourBreak") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          statId: id,
          label: "Consumes Fully Broken Armour",
        });
      } else if (consumed === "PowerCharge") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          value,
          statId: id,
          label: "Consumes Power Charge",
        });
      } else if (consumed === "FrenzyCharge") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          value,
          statId: id,
          label: "Consumes Frenzy Charge",
        });
      } else if (consumed === "EnduranceCharge") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          value,
          statId: id,
          label: "Consumes Endurance Charge",
        });
      } else if (consumed === "Maim") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          statId: id,
          label: "Consumes Maim on hit",
        });
      } else if (consumed === "Parried") {
        addDrawbackIfNew(drawbacks, {
          kind: "consumesResource",
          statId: id,
          label: "Consumes Parried on hit",
        });
      }
    }

    // Defensive Stun / Ailment threshold (player defense, NOT enemy stun/ailment production)
    if (/(stun|ailment)_threshold_\+%/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "defense",
        value,
        statId: id,
        label: formatFlagLabel(id),
      });
      continue;
    }

    // Self-inflicted debuffs (drawback, NOT enemy ailment production)
    if (/_self(?:_|$)/.test(lower) && /\bdaze\b/.test(lower)) {
      addDrawbackIfNew(drawbacks, {
        kind: "other",
        value,
        statId: id,
        label: formatFlagLabel(id),
      });
      continue;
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

    // Armour Break / Stun / Ailments / Charges — evaluated ONLY against the effect clause
    // (trigger conditions like "_on_freeze", "_on_heavy_stun", "_on_full_armour_break" are stripped)
    const producedFromStat =
      value > 0 ? extractProducedMechanicsFromStat(effectClause) : [];
    for (const mechanic of producedFromStat) {
      addsProduces.add(mechanic);
    }

    if (
      (producedFromStat.includes("ArmourBreak") ||
        /armour_break_(?:amount|taken)_\+%/.test(effectClause)) &&
      value > 0
    ) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "armourBreak",
        value,
        statId: id,
        label: `+${value}% Armour Break`,
      });
    }
    if (
      /\bstun\b/.test(effectClause) &&
      !/_threshold_/.test(effectClause) &&
      value > 0
    ) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "stunBuildup",
        value,
        statId: id,
        label: `+${value}% Stun buildup`,
      });
    }
    const effectTokens = new Set(
      effectClause.split(/[^a-z0-9]+/).filter(Boolean),
    );
    const hasAilmentToken =
      effectTokens.has("freeze") ||
      effectTokens.has("frozen") ||
      effectTokens.has("chill") ||
      effectTokens.has("chilled") ||
      effectTokens.has("chilling") ||
      effectTokens.has("ignite") ||
      effectTokens.has("ignites") ||
      effectTokens.has("shock") ||
      effectTokens.has("shocked") ||
      effectTokens.has("bleed") ||
      effectTokens.has("bleeding") ||
      effectTokens.has("poison") ||
      effectTokens.has("electrocute") ||
      effectTokens.has("ailment") ||
      effectTokens.has("ailments") ||
      effectTokens.has("exposure") ||
      effectTokens.has("blind") ||
      effectTokens.has("maim") ||
      effectTokens.has("pin") ||
      effectTokens.has("pinning") ||
      effectTokens.has("hinder") ||
      effectTokens.has("daze") ||
      effectTokens.has("dazed");

    if (hasAilmentToken && value > 0) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "ailmentBuildup",
        value,
        statId: id,
        label: `+${value}% Ailment/Control effect`,
      });
    }

    // Charges / Rage generation (strictly gain/grant — never consume/spend/trigger-on-gain)
    if (
      (producedFromStat.includes("PowerCharge") ||
        producedFromStat.includes("FrenzyCharge") ||
        producedFromStat.includes("EnduranceCharge") ||
        producedFromStat.includes("Rage")) &&
      value > 0
    ) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "chargeGeneration",
        value,
        statId: id,
        label: "Generates Charges / Rage",
      });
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
    const effectClause = stripTriggerAndConditionalClauses(lower);

    for (const trigger of extractTriggerMechanicsFromStatId(lower)) {
      triggerMechanics.add(trigger);
    }

    if (
      /^(?:never_|cannot_(?:break_armour|cause_bleeding|cause_stun|poison|chill|freeze|ignite|shock|stun|inflict_)|active_skill_never_freeze_shock_ignite|base_cannot_apply_parried|skill_cannot_generate_)/.test(
        lower,
      )
    ) {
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

    const consumedFromFlag = extractConsumedMechanicsFromStatId(lower);
    for (const consumed of consumedFromFlag) {
      addsConsumes.add(consumed);
      intents.add("controlSynergy");
    }

    const producedFromFlag = extractProducedMechanicsFromStat(effectClause);
    for (const produced of producedFromFlag) {
      addsProduces.add(produced);
      intents.add("controlSynergy");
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
    } else if (consumedFromFlag.length > 0 || producedFromFlag.length > 0) {
      // Already classified above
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

  // 5. Description-based production fallback for supports where PoB2 omits the producer stat
  // (e.g. Armour Break II/III explicitly state "causing those Hits to Break Armour",
  //  while Tier-0 Armour Break / Break Endurance only triggers on Full Armour Break;
  //  DazeSupport has zero stats in PoB2; Creeping Chill creates Chilled Ground via description)
  const desc = input.description;
  const allStatsLower = [
    ...input.constantStats.map((s) => s.id.toLowerCase()),
    ...input.stats.map((s) => s.toLowerCase()),
  ];
  if (
    /\bcausing\b[^.]*\bhits\s+to\s+break\s+armour\b/i.test(desc) &&
    !allStatsLower.some((s) => /cannot_break_armour/.test(s))
  ) {
    addsProduces.add("ArmourBreak");
    intents.add("controlSynergy");
    addEffectIfNew(effects, {
      kind: "armourBreak",
      label: "Breaks Armour on Hit",
    });
  }
  if (/\bcausing\s+them\s+to\s+build\s+up\s+daze\b/i.test(desc)) {
    addsProduces.add("Daze");
    intents.add("controlSynergy");
  }
  if (/\bto\s+create\s+chilled\s+ground\b/i.test(desc)) {
    addsProduces.add("Chill");
    intents.add("controlSynergy");
  }

  // 6. Description fallback so uniquely coded supports still get accurate intent classification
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
  if (input.stats.some((s) => /never_freeze|cannot_freeze|cannot_inflict_elemental_ailments/i.test(s))) {
    addsProduces.delete("Freeze");
  }
  if (input.stats.some((s) => /never_chill|cannot_chill|cannot_inflict_elemental_ailments/i.test(s))) {
    addsProduces.delete("Chill");
  }
  if (input.stats.some((s) => /never_ignite|cannot_ignite|cannot_inflict_elemental_ailments/i.test(s))) {
    addsProduces.delete("Ignite");
  }
  if (input.stats.some((s) => /never_shock|cannot_shock|cannot_inflict_elemental_ailments/i.test(s))) {
    addsProduces.delete("Shock");
  }
  if (input.stats.some((s) => /cannot_break_armour/i.test(s))) {
    addsProduces.delete("ArmourBreak");
  }
  if (input.stats.some((s) => /cannot_cause_bleeding/i.test(s))) {
    addsProduces.delete("Bleed");
  }
  if (input.stats.some((s) => /cannot_inflict_maim/i.test(s))) {
    addsProduces.delete("Maim");
  }
  if (input.stats.some((s) => /cannot_inflict_blind/i.test(s))) {
    addsProduces.delete("Blind");
  }
  if (input.stats.some((s) => /cannot_poison/i.test(s))) {
    addsProduces.delete("Poison");
  }
  if (input.stats.some((s) => /cannot_cause_stun|pin_instead_of_stun/i.test(s))) {
    addsProduces.delete("Stun");
  }

  // Consumed mechanics belong exclusively in `addsConsumes`, not `triggerMechanics`
  for (const consumed of addsConsumes) {
    triggerMechanics.delete(consumed);
  }

  return {
    intents: sortUnique(intents),
    effects,
    drawbacks,
    addsProduces: sortUnique(addsProduces),
    addsConsumes: sortUnique(addsConsumes),
    triggerMechanics: sortUnique(triggerMechanics),
  };
}
