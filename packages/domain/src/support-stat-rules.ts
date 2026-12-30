import type { SupportDefinition, SupportDrawback } from "./data-types.js";

const AILMENT_OR_STUN_BUILDUP_STAT_RE =
  /(?:_|^)(stun|freeze|chill|shock|ignite|electrocute|pin|daze)_(multiplier|damage)/i;

const CRIT_MULTIPLIER_STAT_RE = /critical_damage_multiplier/i;

const RESTRICTED_OFF_TYPE_LESS_DAMAGE_STAT_RE =
  /(fire_and_lightning|cold_and_lightning|cold_and_fire|steel_infusion_elemental|non_command_skills|advancing_assault_projectile|retreating_assault_melee)_damage/i;

const CONDITIONAL_STAT_RE =
  /(_vs_|_if_|_while_|_when_|_per_|_recently|_after_|_against_|_from_distance|consume_enemy_|_on_low_life|_on_full_life|_on_heavy_stunning|_weapon_set_)/i;

/** True when the contribution only applies in some situations. */
export function isConditionalContribution(
  support: SupportDefinition,
  statId?: string,
): boolean {
  if (statId && CONDITIONAL_STAT_RE.test(statId)) {
    return true;
  }
  return support.drawbacks.some(
    (drawback) =>
      drawback.kind === "usageCondition" ||
      drawback.kind === "consumesResource",
  );
}

export function isAilmentOrStunBuildupStat(statId?: string): boolean {
  return statId !== undefined && AILMENT_OR_STUN_BUILDUP_STAT_RE.test(statId);
}

export function isCritMultiplierStat(statId?: string): boolean {
  return statId !== undefined && CRIT_MULTIPLIER_STAT_RE.test(statId);
}

export function isRestrictedOffTypeLessDamage(statId?: string): boolean {
  return (
    statId !== undefined &&
    RESTRICTED_OFF_TYPE_LESS_DAMAGE_STAT_RE.test(statId)
  );
}

/** Repeats come on top of the normal cast, so their malus is no net loss. */
export function isRepeatOnlyLessDamage(statId?: string): boolean {
  return statId !== undefined && /_repeat_use_damage_/i.test(statId);
}

export function isReducedRatherThanLess(drawback: SupportDrawback): boolean {
  return /\breduced\b/i.test(drawback.label);
}
