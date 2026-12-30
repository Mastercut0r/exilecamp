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

const EXTRA_HIT_ONLY_STAT_RE =
  /_repeat_use_damage_|_forked_projectile_|_after_chaining|_if_pierced_enemy|_per_pierced_target|branching_fissure_|_for_cascade|_each_splinter|_with_spectral_projectiles|_from_support_dual_cascade_aftershocks/i;

/**
 * True for drawbacks of hits that come on top of the normal use, e.g. repeats,
 * forked projectiles or cascades. The use itself loses nothing.
 */
export function isExtraHitOnlyDrawback(statId?: string): boolean {
  return statId !== undefined && EXTRA_HIT_ONLY_STAT_RE.test(statId);
}

export function isReducedRatherThanLess(drawback: SupportDrawback): boolean {
  return /\breduced\b/i.test(drawback.label);
}
