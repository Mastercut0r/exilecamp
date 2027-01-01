import {
  findEffectInputs,
  removeUncausedEffects,
  type MechanicTag,
  type StatValue,
  type SupportDrawback,
  type SupportEffectKind,
  type SupportEffectSummary,
  type SupportIntent,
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

  // Keep the verb next to its resource. "Consume a corpse to gain a Power
  // Charge" spends the corpse only. Never match across separate stat IDs.
  const resources = [
    ["rage", "Rage"],
    ["power charge", "PowerCharge"],
    ["frenzy charge", "FrenzyCharge"],
    ["endurance charge", "EnduranceCharge"],
  ] as const;
  const qualifiers = String.raw`(?:(?:you|an?|all|your|current|up to|maximum|additional|extra|one|two|three|\d+)\s+)*`;
  for (const [name, mechanic] of resources) {
    const target = `${qualifiers}${name}s?\\b`;
    if (new RegExp(`\\b(?:generat|gain|grant)\\w*\\s+${target}`, "i").test(desc)) {
      produces.add(mechanic);
    }
    if (new RegExp(`\\b(?:consum|spend|expend)\\w*\\s+${target}`, "i").test(desc)) {
      consumes.add(mechanic);
    }
  }
  if (/(?:^|[ _])(?:gain_(?:x_)?(?:centi)?rage|rage_on_hit|rage_gain_per_pickup|rage_regeneration_per_minute)(?:[ _]|$)/i.test(statIds)
      && !/cannot_gain_rage/i.test(statIds)) {
    produces.add("Rage");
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
  // "When you Freeze an enemy" or "Primed for Freeze" does not cause the effect.
  const causing = removeUncausedEffects(desc);
  if (/\b(heavy stun|stun buildup|stuns? enemies|damaging and stunning enemies|be stunned)\b/i.test(causing)) {
    produces.add("Stun");
  }
  if (
    /\b(freezes?|freezing|freeze buildup)\b/i.test(causing) &&
    !/\b(cannot|never|consum\w*)\s+(?:the\s+)?freeze\b/i.test(causing) &&
    !/\bfreeze\s+is\s+consumed\b/i.test(causing) &&
    !/\bnever_freeze(?:_or_chill)?\b/i.test(statIds)
  ) {
    produces.add("Freeze");
  }
  if (
    /\b(chills?|chilling)\b/i.test(causing) &&
    !/\b(cannot|never)\s+chill\b/i.test(causing)
  ) {
    produces.add("Chill");
  }
  if (
    /\b(ignites?|igniting)\b/i.test(causing) &&
    !/\b(cannot|never|consum\w*)\s+ignite\b/i.test(causing)
  ) {
    produces.add("Ignite");
  }
  if (/\bcreates\s+(?:\w+\s+)?ignited ground\b/i.test(causing)) {
    produces.add("Ignite");
  }
  if (
    /\b(shocks?|shocking)\b/i.test(causing) &&
    !/\b(cannot|never|consum\w*)\s+shock\b/i.test(causing)
  ) {
    produces.add("Shock");
  }
  if (
    /\b(bleeds?|bleeding)\b/i.test(causing) &&
    !/\b(cannot|never|consum\w*)\s+bleed/i.test(causing)
  ) {
    produces.add("Bleed");
  }
  if (
    /\b(poisons?|poisoning)\b/i.test(causing) &&
    !/\b(cannot|never|consum\w*)\s+poison/i.test(causing)
  ) {
    produces.add("Poison");
  }
  if (/\b(blinds?|blinding)\b/i.test(causing)) {
    produces.add("Blind");
  }
  if (/\b(pins?|pinning)\b/i.test(causing)) {
    produces.add("Pin");
  }
  // Only what causes Electrocution. Voltaic Mark or Stormhunt merely add to buildup from elsewhere.
  if (
    /(?:^| )(?:base_lightning_damage_can_electrocute|active_skill_electrocutes_as_though)/i.test(
      statIds,
    ) ||
    /\belectrocuting\s+(?:them|enemies|targets|rod)\b|\bapply(?:ing)?\s+electrocution\s+buildup\b/i.test(
      causing,
    )
  ) {
    produces.add("Electrocute");
  }
  if (/\b(hinders?|hindering)\b/i.test(causing)) {
    produces.add("Hinder");
  }
  if (/\bdaze\b/i.test(causing) && !/\bconsum\w*\s+daze/i.test(causing)) {
    produces.add("Daze");
  }

  // An ailment mentioned as an input or explicitly forbidden is not evidence
  // of production. Preserve explicit skill-type producers.
  for (const [name, mechanic] of [
    ["freeze", "Freeze"], ["ignite", "Ignite"], ["shock", "Shock"],
    ["bleed(?:ing)?", "Bleed"], ["poison", "Poison"], ["chill", "Chill"],
    ["blind", "Blind"], ["pin", "Pin"], ["daze", "Daze"],
  ] as const) {
    const forbidden = new RegExp(`\\b(?:cannot|never)\\s+(?:(?:inflict|cause)\\s+)?${name}\\b`, "i");
    const flag = new RegExp(`(?:^|[ _])(?:cannot|never)_(?:(?:inflict|cause)_)?${name}(?:[ _]|$)`, "i");
    if (forbidden.test(desc) || flag.test(statIds) ||
        (consumes.has(mechanic) && !input.skillTypes.some((type) => SKILL_TYPE_TO_PRODUCES[type] === mechanic)
          && !new RegExp(`\\b(?:inflicts?|causes?)\\s+${name}\\b`, "i").test(desc))) {
      produces.delete(mechanic);
    }
  }

  // A skill that causes the effect itself needs no other skill for it.
  for (const mechanic of findEffectInputs(desc).keys()) {
    if (!produces.has(mechanic)) consumes.add(mechanic);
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

  const flat = lower.match(/(minimum|maximum)_added_(fire|cold)_damage/);
  if (flat?.[1] && flat[2]) {
    return `+${value} ${flat[1]} added ${capitalizeWord(flat[2])} Damage`;
  }
  const gainMatch = lower.match(/(?:gain|gained)_as_(?:extra_)?(cold|fire|lightning|chaos|physical)/);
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

function formatControlLabel(id: string, value: number): string {
  const subject = id.match(/(damaging_ailment|ailment|bleeding|bleed|ignite|shock|poison|blind|exposure)_effect_\+%/)?.[1];
  const mod = id.includes("_+%_final") ? "more" : "increased";
  if (subject) return `+${value}% ${mod} ${formatFlagLabel(subject)} Effect`;
  if (id.includes("exposure") && id.includes("_ms")) return `Applies Exposure for ${value / 1000}s`;
  if (id.includes("ground") && id.endsWith("_ms")) {
    return `${id.includes("shocked") ? "Shocked" : "Chilled"} Ground for ${value / 1000}s`;
  }
  if (id.includes("additional_poison_stacks")) return `+${value} maximum Poison stacks`;
  if (id.includes("refresh_ignite")) return `${value}% chance to refresh Ignite on Critical Strike`;
  if (id.includes("chance_to_shock_nearby")) return `${value}% chance to Shock a nearby enemy on Shock`;
  const chance = id.match(/chance_to_(?:inflict_)?(ignite|shock|poison|bleeding)/)?.[1];
  if (chance) return `${value}% ${id.includes("_+%") ? mod + " " : ""}chance to inflict ${capitalizeWord(chance)}`;
  if (id.endsWith("_radius")) return `${formatFlagLabel(id)}: ${value}`;
  return id.includes("%") ? `+${value}% Ailment/Control effect` : formatFlagLabel(id);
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
  if (/base_lightning_damage_can_electrocute/.test(effectClause)) {
    produced.push("Electrocute");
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

/** Flags without a value that are the main effect of their support. */
const FLAG_EFFECTS: Readonly<
  Record<string, { kind: SupportEffectKind; label: string; intent: SupportIntent }>
> = {
  projectiles_fork: { kind: "fork", label: "Projectiles Fork", intent: "clearAoe" },
  always_pierce: { kind: "pierce", label: "Always Pierces", intent: "clearAoe" },
  always_chain_from_shocked_enemies: {
    kind: "chain", label: "Chains from Shocked Targets", intent: "clearAoe",
  },
  projectile_randomly_fork_chain_or_pierce: {
    kind: "projectileModifier", label: "Randomly Forks, Chains or Pierces", intent: "clearAoe",
  },
  support_double_number_of_cooldown_uses: {
    kind: "additionalUses", label: "Doubles Cooldown Uses", intent: "utilityDefense",
  },
  remnants_affect_allies_in_presence_instead: {
    kind: "remnantsForAllies", label: "Remnants affect Allies instead of you", intent: "utilityDefense",
  },
  support_lineage_remnants_grant_cdr_buff_on_collection: {
    kind: "remnantBuff", label: "Cooldown Recovery buff when collecting Remnants", intent: "utilityDefense",
  },
};

/** What a support changes about the Remnants of a skill. */
function readRemnantEffect(
  statId: string,
  value: number,
): { readonly kind: SupportEffectKind; readonly label: string } | undefined {
  if (value <= 0) return undefined;
  switch (statId) {
    case "remnant_effect_+%":
      return { kind: "remnantEffect", label: `+${value}% Remnant Effect` };
    case "chance_%_to_create_additional_remnant":
      return { kind: "additionalRemnants", label: `${value}% chance to create an additional Remnant` };
    case "remnant_pickup_range_+%":
      return { kind: "remnantPickupRange", label: `+${value}% Remnant Pickup Range` };
    default:
      return undefined;
  }
}

function readAdditionalHits(
  statId: string,
  value: number,
): { readonly value?: number; readonly label: string } | undefined {
  if (value <= 0) return undefined;
  if (/number_of_cascades_per_side$/.test(statId)) {
    return { value: value * 2, label: `+${value * 2} Cascades` };
  }
  if (/number_of_additional_fissures$/.test(statId)) {
    return { value, label: `+${value} ${value === 1 ? "Fissure" : "Fissures"}` };
  }
  if (statId === "number_of_branching_fissures") {
    return { value, label: `+${value} Branching Fissures` };
  }
  if (/%_chance_to_explode_twice$/.test(statId)) {
    return { value: value / 100, label: `${value}% chance to explode twice` };
  }
  if (/maximum_spectral_arrows$/.test(statId)) {
    return { label: `Up to ${value} Spectral ${value === 1 ? "Projectile" : "Projectiles"}` };
  }
  return undefined;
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

    // Limits and display selectors are metadata, not a second bonus.
    if (/(?:_cap|_max|_art_variation)$/.test(lower) && !lower.endsWith("_up_to_cap")) {
      continue;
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

    // Match the modified quantity, not the gem name or the source of the buildup.
    const buildup = lower.match(
      /(?:^|_)(freeze|stun|pin|daze|electrocute|chill|shock|ignite)_(?:multiplier|buildup|damage)_\+%/,
    )?.[1];
    if (buildup && value !== 0) {
      const final = lower.includes("_+%_final");
      const mod = value > 0 ? (final ? "more" : "increased") : (final ? "less" : "reduced");
      const label = `${value > 0 ? "+" : ""}${value}% ${mod} ${capitalizeWord(buildup)} Buildup`;
      if (value > 0) {
        intents.add("controlSynergy");
        addEffectIfNew(effects, {
          kind: buildup === "stun" ? "stunBuildup" : "ailmentBuildup",
          statId: id, value, label,
        });
      } else {
        addDrawbackIfNew(drawbacks, { kind: "other", statId: id, value, label });
      }
      continue;
    }

    // Costs and self-inflicted debuffs must not grant recovery, defense or crit.
    if (/daze_self_|gain_corrupted_blood_|sacrifice_%_life_|lose_%_of_maximum_rage|consume_%_of_maximum_life_flask|minion_fire_damage_%_of_maximum_life_taken/.test(lower)) {
      addDrawbackIfNew(drawbacks, {
        kind: "other", value, statId: id,
        label: lower.includes("daze_self")
          ? `Dazed for ${value / 1000}s on Critical Hit`
          : formatFlagLabel(id).replace("%", `${value}%`),
      });
      continue;
    }

    // Projectile travel and reload do not change the attack/cast speed factor.
    if (/(?:projectile|reload)_speed_[+-]%/.test(lower) && value !== 0) {
      const projectile = lower.includes("projectile_speed");
      const delta = lower.includes("_-%") ? -value : value;
      const label = `${delta > 0 ? "+" : ""}${delta}% ${projectile ? "Projectile" : "Reload"} Speed`;
      if (delta < 0) {
        addDrawbackIfNew(drawbacks, { kind: "other", value: delta, statId: id, label });
      } else if (projectile) {
        intents.add("clearAoe");
        addEffectIfNew(effects, { kind: "projectileModifier", value: delta, statId: id, label });
      } else {
        intents.add("utilityDefense");
        addEffectIfNew(effects, { kind: "reloadSpeed", value: delta, statId: id, label });
      }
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
    if (/damage_taken(?:_while_bleeding)?_\+%/.test(lower)) {
      if (/enemy_|enemies_|jolt_|demolisher_|while_bleeding/.test(lower)) {
        const type = lower.includes("physical_damage") ? "Physical " : lower.includes("lightning_damage") ? "Lightning " : "";
        intents.add("damage");
        addEffectIfNew(effects, {
          kind: "enemyDamageTaken", value, statId: id,
          label: `Enemies take ${value}% increased ${type}Damage${lower.includes("per_stack") ? " per stack" : ""}`,
        });
        continue;
      }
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

    if (/critical_(?:strike|damage)_multiplier_/.test(lower) && value !== 0) {
      const mod = lower.includes("_+%_final") ? (value > 0 ? "more " : "less ") : "";
      const label = `${Math.abs(value)}% ${mod}Critical Damage Bonus${lower.includes("_per_second") ? " per second" : ""}`;
      if (value > 0) {
        intents.add("damage");
        addEffectIfNew(effects, { kind: "crit", statId: id, value, label });
      } else {
        addDrawbackIfNew(drawbacks, { kind: "other", statId: id, value, label });
      }
      continue;
    }

    if (/damage_over_time_\+%_final/.test(lower) && value > 0) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "damageOverTime", value, statId: id,
        label: `+${value}% more ${lower.includes("non_ailment") ? "non-Ailment " : ""}Damage over Time`,
      });
      continue;
    }

    // Only the damage operand itself may contribute to the hit multiplier.
    if (/(?:^|_)damage_(?:(?:vs_enemies_on_low_life|with_non_command_skills)_)?(?:\+%_)?final(?:_|$)/.test(lower)) {
      if (value > 0) {
        intents.add("damage");
        addEffectIfNew(effects, {
          kind: "moreDamage",
          value,
          statId: id,
          label: lower.includes("maximum_physical_damage")
            ? `+${value}% more Maximum Physical Damage`
            : `+${value}% more Damage`,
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
      continue;
    } else if (/gain_as_|added_.*damage|damage_(?:%_)?gained_as_|gain_%_(?:of_)?damage_as_|gain_%_fire_damage_with_attacks/.test(lower) && value > 0) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "addedDamage",
        value,
        statId: id,
        label: formatAddedDamageLabel(id, value),
      });
      continue;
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
      continue;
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
        kind: "accuracy",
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
    if (/critical_strike_chance_\+%|_crit_chance_\+%|critical_weakness_on_hit|maximum_critical_strike_chance_is/.test(lower) && value > 0) {
      intents.add("damage");
      addEffectIfNew(effects, {
        kind: "crit",
        value,
        statId: id,
        label: lower.includes("critical_weakness")
          ? `Applies ${value} stacks of Critical Weakness`
          : lower.includes("maximum_critical")
            ? `Maximum Critical Hit Chance: ${value}%`
            : `+${value}% Critical Hit Chance`,
      });
    }

    // Chances and relative modifiers must never be summed as projectile counts.
    const extra = lower.match(/chance_to_fire_(\d+)_additional_projectiles/)?.[1];
    if (extra || /chance_to_chain|chance_to_pierce|chain_count_\+%/.test(lower)) {
      intents.add("clearAoe");
      const label = extra
        ? `${value}% chance to fire ${extra} additional Projectiles${lower.includes("per_wildshard") ? " per Wildshard stack" : ""}`
        : lower.includes("chance_to_chain")
          ? `${value}% chance to Chain once from terrain`
          : lower.includes("chance_to_pierce")
            ? `${value}% chance to Pierce`
            : `${value}% more Chains`;
      addEffectIfNew(effects, { kind: "projectileModifier", statId: id, value, label });
      continue;
    }

    // Cascades, fissures and repeated explosions of the skill itself. The value
    // is the average number of extra hits, absent if the data only has a maximum.
    const extraHits = readAdditionalHits(lower, value);
    if (extraHits) {
      intents.add("clearAoe");
      addEffectIfNew(effects, { kind: "additionalHits", statId: id, ...extraHits });
    }
    if (/^added_cooldown_count/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "additionalUses", value, statId: id, label: `+${value} Cooldown Uses`,
      });
    }
    if (lower === "base_limit_+" && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, { kind: "higherLimit", value, statId: id, label: `+${value} Limit` });
    }
    if (/detonation_time_\+%/.test(lower) && value < 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "fasterDetonation", value: -value, statId: id,
        label: `${-value}% less Detonation Time`,
      });
    }

    const remnantEffect = readRemnantEffect(lower, value);
    if (remnantEffect) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, { ...remnantEffect, value, statId: id });
      continue;
    }
    if (lower === "remnant_delay_x_ms" && value > 0) {
      addDrawbackIfNew(drawbacks, {
        kind: "other", value, statId: id, label: `Remnant effect delayed by ${value / 1000}s`,
      });
      continue;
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
    if (/number_of_chains|additional_chains/.test(effectClause) && value > 0) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "chain",
        value,
        statId: id,
        label: `+${value} Chains`,
      });
    }
    if (/(?:^|_)fork(?:_|$)/.test(effectClause)) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "fork",
        statId: id,
        label: "Projectiles Fork",
      });
    }
    if (/(?:^|_)pierce(?:_|$)/.test(effectClause) && value > 0) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "pierce",
        value,
        statId: id,
        label: `+${value} Pierce`,
      });
    }
    if (/aftershock|shockwave|explosion|splash/.test(effectClause) && !/cooldown|delay|impale/.test(lower) && value > 0) {
      intents.add("clearAoe");
      addEffectIfNew(effects, {
        kind: "aftershock",
        value,
        statId: id,
        label: lower.includes("chance") ? `${value}% Aftershock / AoE proc` : formatFlagLabel(id),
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

    if (hasAilmentToken && /duration_\+%/.test(lower) && value > 0) {
      intents.add("controlSynergy");
    }
    if (hasAilmentToken && value > 0 &&
        !/duration_\+%|consume_(?:maim|freeze|shock|ignite)|remove_ailments|try_consuming|_on_consuming|stormfire_targets/.test(lower)) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "ailmentBuildup",
        value,
        statId: id,
        label: formatControlLabel(lower, value),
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

    if (/hazards_cant_trigger/.test(lower)) {
      addDrawbackIfNew(drawbacks, {
        kind: "limitRestriction", statId: id, value,
        label: `Hazards cannot trigger for ${value}s after creation`,
      });
      intents.add("utilityDefense");
      continue;
    }

    // Energy / Knockback / Intimidate / Hex spread / Rare mod steal / Consecrated Ground
    if (/energy_generated|refund.*energy|removing_charges|intimidate|transfer_hex|rare_monster_mod|knockback|consecrated_ground|consume_(?:up_to_x_)?corpses?|hazards_trigger|hazard_rearm|instability_on_critical|flesh_chunks/.test(lower)) {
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

    if (/duration_\+%|chance_to_shock_\+%/.test(lower) && value < 0) {
      const subject = lower.includes("chance_to_shock") ? "Shock Chance"
        : lower.includes("poison_duration") ? "Poison Duration"
        : lower.includes("curse_duration") ? "Curse Duration"
        : lower.includes("ailment_duration") ? "Skill Effect and Ailment Duration"
        : "Skill Effect Duration";
      addDrawbackIfNew(drawbacks, {
        kind: "other", value, statId: id,
        label: `${Math.abs(value)}% ${lower.includes("_final") ? "less" : "reduced"} ${subject}`,
      });
      continue;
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
    if (/cooldown_recovery|cooldown_speed/.test(lower) && value < 0) {
      addDrawbackIfNew(drawbacks, { kind: "other", statId: id, value, label: `${value}% Cooldown Recovery` });
      continue;
    }
    if (/cooldown_recovery|cooldown_speed/.test(lower) && value > 0) {
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "cooldownRecovery",
        value,
        statId: id,
        label: `+${value}% Cooldown Recovery`,
      });
      continue;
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
    if (/(leech|restore_%|recover|regen|heal_nearby_minions)/.test(lower) && value > 0) {
      const percent = lower.includes("permyriad") ? value / 100 : value;
      intents.add("utilityDefense");
      addEffectIfNew(effects, {
        kind: "leechRecovery",
        value: percent,
        statId: id,
        label: `+${percent}% Recovery / Leech${lower.includes("per_minute") ? " per minute" : ""}`,
      });
      continue;
    }
    if (/(armour|evasion|energy_shield|block|guard|movement_speed|maximum_life|resist)/.test(lower) && !/enemy|armour_break|break_%_armour|ignore|exposure|explode_on_low_life|required_count|hits_blocked|movement_speed_penalty/.test(lower) && value > 0) {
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
      /^(?:never_|cannot_(?:pin|break_armour|cause_bleeding|cause_stun|poison|chill|freeze|ignite|shock|stun|inflict_)|active_skill_never_freeze_shock_ignite|base_cannot_apply_parried|skill_cannot_generate_)/.test(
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

    if (/allowed_is_1|cannot_be_used|cannot_trigger|cannot_be_triggered/.test(lower)) {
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

    const flagEffect = FLAG_EFFECTS[lower];
    if (flagEffect) {
      intents.add(flagEffect.intent);
      addEffectIfNew(effects, { kind: flagEffect.kind, statId, label: flagEffect.label });
    } else if (lower === "marks_avoid_consumption_when_first_activated") {
      intents.add("controlSynergy");
      addEffectIfNew(effects, {
        kind: "trigger",
        statId,
        label: "Not Consumed on First Activation",
      });
    } else if (/(?:^|_)triggers?_/.test(lower)) {
      intents.add("controlSynergy");
      addEffectIfNew(effects, { kind: "trigger", statId, label: formatFlagLabel(statId) });
    } else if (/ignore_enemy_.*resistance/.test(lower)) {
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

  // Some mechanics only have flags, timers or trigger probabilities. Use those
  // to identify the purpose without inventing a numeric bonus from their value.
  if (intents.size === 0) {
    for (const stat of allStatsLower) {
      if (/grant_(?:minimum|maximum)_added_|treat_enemy_resistances_as_negated|vampiric_strikes/.test(stat)) {
        intents.add("damage");
      }
      if (/create_jagged_ground|cascadeable_spells|number_of_cascades|chance_to_explode_twice|wall_is_created_in_a_circle|explode_ice_crystals/.test(stat)) {
        intents.add("clearAoe");
      }
      if (/chance_to_trigger_|gain_archon_|knockback_wave|gain_x_perfection|puppeteer_stack|slow_magnitude|forged_in_flame|wind_blade_stacks/.test(stat)) {
        intents.add("controlSynergy");
      }
      if (/last_gasp_duration|empowers?_x_additional|exerted_attacks_to_not_reduce|sacrificial_lamb|chance_to_treat_all_resistances|fast_forward_detonation_time|traps_have_legs/.test(stat)) {
        intents.add("utilityDefense");
      }
    }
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
  if (input.stats.some((s) => /cannot_pin/i.test(s))) {
    addsProduces.delete("Pin");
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
