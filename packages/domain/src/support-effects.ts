import type { SupportDefinition } from "./data-types.js";
import {
  DEFAULT_LOCALE,
  resolveLocalizedText,
  type LocalizedText,
  type SupportedLocale,
} from "./i18n.js";

export const SUPPORT_DESIRED_EFFECTS = [
  "speed",
  "rageGeneration",
  "closeRangeDamage",
] as const;

export type SupportDesiredEffect = (typeof SUPPORT_DESIRED_EFFECTS)[number];

export interface SupportDesiredEffectMetadata {
  readonly id: SupportDesiredEffect;
  readonly label: LocalizedText;
}

export const SUPPORT_DESIRED_EFFECT_METADATA: Readonly<
  Record<SupportDesiredEffect, SupportDesiredEffectMetadata>
> = {
  speed: {
    id: "speed",
    label: {
      en: "Speed",
      de: "Tempo",
    },
  },
  rageGeneration: {
    id: "rageGeneration",
    label: {
      en: "Generate Rage",
      de: "Rausch erzeugen",
    },
  },
  closeRangeDamage: {
    id: "closeRangeDamage",
    label: {
      en: "Close-Range Damage",
      de: "Schaden aus nächster Nähe",
    },
  },
};

export type SupportDesiredEffectInput = Pick<
  SupportDefinition,
  "effects" | "constantStats" | "stats" | "addsProduces"
> &
  Partial<Pick<SupportDefinition, "drawbacks">>;

const POSITIVE_SPEED_STAT_RE =
  /(?:^|_)(?:attack_speed|cast_speed|skill_speed|action_speed|attack_and_cast_speed)_\+%/i;

const ATTACK_ONLY_SPEED_STAT_RE = /(?:^|_)attack_speed_\+%/i;
const CAST_ONLY_SPEED_STAT_RE = /(?:^|_)cast_speed_\+%/i;
const UNIVERSAL_SPEED_STAT_RE =
  /(?:^|_)(?:skill_speed|action_speed|attack_and_cast_speed)_\+%/i;
const CONDITIONAL_SPEED_STAT_RE =
  /(?:_while_|_if_|_per_|_on_|_when_|_non_final_strike|_mobile_assault|_in_weapon_set_)/i;
const WHILE_NOT_MAX_RAGE_SPEED_STAT_RE = /while_not_at_maximum_rage/i;

const EXCLUDED_SPEED_STAT_RE =
  /(?:movement_speed|projectile_speed|reload_speed|cooldown_speed|also_apply_to_projectile_speed|penalty|_-%)/i;

const POSITIVE_RAGE_GAIN_STAT_RE =
  /(?:^|_)(?:gain|grant|grants|generate)[a-z0-9_%]*_rage(?:$|_)/i;

const UNCONDITIONAL_MELEE_HIT_RAGE_STAT_RE =
  /(?:^|_)(?:gain|grant|grants|generate)[a-z0-9_%]*_rage_on_melee_hit(?:$|_)/i;

const CONDITIONAL_RAGE_STAT_RE =
  /(?:bleed|darkness|consumed|spent|kill|stun|crit|block|parry)/i;

const NEGATIVE_STAT_PREFIX_RE = /^(?:cannot|never|lose)_/i;

const CLOSE_RANGE_DAMAGE_STAT_RE =
  /(?:(?:close_combat|close_range|point_blank)[a-z0-9_%]*damage|damage[a-z0-9_%]*(?:close_combat|close_range|point_blank))/i;

const EXCLUDED_CLOSE_RANGE_STAT_RE =
  /(?:far_combat|pin_damage|knockback|distance_travelled|accuracy|stun|_-%)/i;

const FAR_RANGE_DAMAGE_STAT_RE =
  /(?:(?:far_combat|far_range|long_range)[a-z0-9_%]*damage|damage[a-z0-9_%]*(?:far_combat|far_range|long_range))/i;

const EXCLUDED_FAR_RANGE_STAT_RE =
  /(?:close_combat|close_range|point_blank|pin_damage|knockback|distance_travelled|accuracy|stun|_-%)/i;

export type SupportSpeedConditionKind =
  | "none"
  | "whileNotAtMaxRage"
  | "usageCondition"
  | "conditionalStat";

export interface SupportSpeedEffectProfile {
  readonly hasPositiveSpeed: boolean;
  readonly appliesToAttack: boolean;
  readonly appliesToCast: boolean;
  readonly isConditional: boolean;
  readonly conditionKind: SupportSpeedConditionKind;
}

export function getSupportDesiredEffectLabel(
  effect: SupportDesiredEffect,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const entry = SUPPORT_DESIRED_EFFECT_METADATA[effect];
  return resolveLocalizedText(entry.label, locale) ?? entry.label.en;
}

function getConstantStatValueMap(
  support: SupportDesiredEffectInput,
): ReadonlyMap<string, number> {
  const map = new Map<string, number>();
  for (const stat of support.constantStats) {
    map.set(stat.id.toLowerCase(), stat.value);
  }
  return map;
}

/**
 * Analyzes a single support variant's positive speed signals, separating attack
 * speed from cast speed and unconditional speed from conditional speed
 * (e.g. `while_not_at_maximum_rage` on Rage III vs direct `attack_speed_+%` on
 * Rapid Attacks).
 */
export function getSupportSpeedEffectProfile(
  support: SupportDesiredEffectInput,
): SupportSpeedEffectProfile {
  const constantValues = getConstantStatValueMap(support);
  const hasUsageCondition =
    support.drawbacks?.some((drawback) => drawback.kind === "usageCondition") ??
    false;

  let hasPositiveSpeed = false;
  let appliesToAttack = false;
  let appliesToCast = false;
  let hasUnconditionalSpeed = false;
  let hasWhileNotMaxRage = false;
  let hasConditionalStat = false;

  const recordSpeedStat = (statLower: string | undefined): void => {
    hasPositiveSpeed = true;
    if (!statLower) {
      appliesToAttack = true;
      appliesToCast = true;
      hasUnconditionalSpeed = true;
      return;
    }

    if (UNIVERSAL_SPEED_STAT_RE.test(statLower)) {
      appliesToAttack = true;
      appliesToCast = true;
    } else if (ATTACK_ONLY_SPEED_STAT_RE.test(statLower)) {
      appliesToAttack = true;
    } else if (CAST_ONLY_SPEED_STAT_RE.test(statLower)) {
      appliesToCast = true;
    } else if (/attack/.test(statLower) && !/cast/.test(statLower)) {
      appliesToAttack = true;
    } else if (/cast/.test(statLower) && !/attack/.test(statLower)) {
      appliesToCast = true;
    } else {
      appliesToAttack = true;
      appliesToCast = true;
    }

    if (WHILE_NOT_MAX_RAGE_SPEED_STAT_RE.test(statLower)) {
      hasWhileNotMaxRage = true;
    } else if (CONDITIONAL_SPEED_STAT_RE.test(statLower)) {
      hasConditionalStat = true;
    } else {
      hasUnconditionalSpeed = true;
    }
  };

  for (const effect of support.effects) {
    if (effect.kind !== "moreSpeed" && effect.kind !== "increasedSpeed") {
      continue;
    }
    if (effect.value !== undefined && effect.value <= 0) {
      continue;
    }
    if (effect.statId) {
      const statLower = effect.statId.toLowerCase();
      if (EXCLUDED_SPEED_STAT_RE.test(statLower)) {
        continue;
      }
      const constantVal = constantValues.get(statLower);
      if (constantVal !== undefined && constantVal <= 0) {
        continue;
      }
      recordSpeedStat(statLower);
    } else {
      recordSpeedStat(undefined);
    }
  }

  for (const stat of support.constantStats) {
    if (stat.value <= 0) {
      continue;
    }
    const statLower = stat.id.toLowerCase();
    if (
      POSITIVE_SPEED_STAT_RE.test(statLower) &&
      !EXCLUDED_SPEED_STAT_RE.test(statLower)
    ) {
      recordSpeedStat(statLower);
    }
  }

  if (!hasPositiveSpeed) {
    return {
      hasPositiveSpeed: false,
      appliesToAttack: false,
      appliesToCast: false,
      isConditional: false,
      conditionKind: "none",
    };
  }

  const isConditional = hasUsageCondition || !hasUnconditionalSpeed;
  const conditionKind: SupportSpeedConditionKind = !isConditional
    ? "none"
    : hasWhileNotMaxRage
      ? "whileNotAtMaxRage"
      : hasUsageCondition
        ? "usageCondition"
        : hasConditionalStat
          ? "conditionalStat"
          : "none";

  return {
    hasPositiveSpeed: true,
    appliesToAttack,
    appliesToCast,
    isConditional,
    conditionKind,
  };
}

/**
 * Returns `true` when the support variant grants a positive attack, cast, or
 * skill speed bonus. Penalties (e.g. Heavy Swing `-10% attack speed`) and
 * unrelated speeds (movement, projectile, reload, cooldown) are excluded.
 */
export function hasPositiveSpeedEffect(
  support: SupportDesiredEffectInput,
): boolean {
  return getSupportSpeedEffectProfile(support).hasPositiveSpeed;
}

/**
 * Returns `true` when the support variant provides a Rage source (`addsProduces`
 * includes `"Rage"` or a positive Rage-granting stat). Pure Rage consumers or
 * Rage-scaling supports without generation (e.g. Rageforged, Enraged Warcry)
 * return `false`.
 */
export function hasRageGenerationEffect(
  support: SupportDesiredEffectInput,
): boolean {
  if (support.addsProduces.includes("Rage")) {
    return true;
  }

  for (const stat of support.constantStats) {
    if (stat.value <= 0) {
      continue;
    }
    const statLower = stat.id.toLowerCase();
    if (
      !NEGATIVE_STAT_PREFIX_RE.test(statLower) &&
      POSITIVE_RAGE_GAIN_STAT_RE.test(statLower)
    ) {
      return true;
    }
  }

  for (const statId of support.stats) {
    const statLower = statId.toLowerCase();
    if (
      !NEGATIVE_STAT_PREFIX_RE.test(statLower) &&
      POSITIVE_RAGE_GAIN_STAT_RE.test(statLower)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Returns `true` when the support variant unconditionally grants Rage on melee
 * hits (e.g. `gain_x_rage_on_melee_hit`), excluding conditional Rage sources
 * that depend on Bleeding, Darkness consumption, or spending Rage first.
 */
export function hasUnconditionalMeleeHitRageGeneration(
  support: SupportDesiredEffectInput,
): boolean {
  for (const stat of support.constantStats) {
    if (stat.value <= 0) {
      continue;
    }
    const statLower = stat.id.toLowerCase();
    if (
      !NEGATIVE_STAT_PREFIX_RE.test(statLower) &&
      UNCONDITIONAL_MELEE_HIT_RAGE_STAT_RE.test(statLower) &&
      !CONDITIONAL_RAGE_STAT_RE.test(statLower)
    ) {
      return true;
    }
  }

  for (const statId of support.stats) {
    const statLower = statId.toLowerCase();
    if (
      !NEGATIVE_STAT_PREFIX_RE.test(statLower) &&
      UNCONDITIONAL_MELEE_HIT_RAGE_STAT_RE.test(statLower) &&
      !CONDITIONAL_RAGE_STAT_RE.test(statLower)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * True for a damage bonus that is zero at the distance a skill hits from, e.g.
 * Longshot for a skill that only hits nearby. Takes `reach` of every skill
 * involved, see `TargetSkillProfile`.
 */
export function isOutOfBonusRange(
  statId: string | undefined,
  reaches: readonly ("near" | "far" | undefined)[],
): boolean {
  if (!statId) return false;
  return (
    (FAR_RANGE_DAMAGE_STAT_RE.test(statId) && reaches.includes("near")) ||
    (CLOSE_RANGE_DAMAGE_STAT_RE.test(statId) && reaches.includes("far"))
  );
}

/**
 * Returns `true` when the support variant grants a positive damage bonus at
 * close range (e.g. Close Combat). Long-range bonuses (Longshot), Pin buildup
 * scaling (Lockdown), knockback distance, and movement distance are excluded.
 */
export function hasCloseRangeDamageEffect(
  support: SupportDesiredEffectInput,
): boolean {
  const constantValues = getConstantStatValueMap(support);

  for (const effect of support.effects) {
    if (effect.kind !== "moreDamage" && effect.kind !== "increasedDamage") {
      continue;
    }
    if (effect.value !== undefined && effect.value <= 0) {
      continue;
    }
    if (!effect.statId) {
      continue;
    }
    const statLower = effect.statId.toLowerCase();
    if (
      !CLOSE_RANGE_DAMAGE_STAT_RE.test(statLower) ||
      EXCLUDED_CLOSE_RANGE_STAT_RE.test(statLower)
    ) {
      continue;
    }
    const constantVal = constantValues.get(statLower);
    if (constantVal !== undefined && constantVal <= 0) {
      continue;
    }
    return true;
  }

  for (const stat of support.constantStats) {
    if (stat.value <= 0) {
      continue;
    }
    const statLower = stat.id.toLowerCase();
    if (
      CLOSE_RANGE_DAMAGE_STAT_RE.test(statLower) &&
      !EXCLUDED_CLOSE_RANGE_STAT_RE.test(statLower)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Returns `true` when the support variant grants a positive damage bonus at
 * long range (e.g. Longshot). Close-range bonuses (Close Combat), Pin buildup,
 * and movement/knockback distance stats are excluded.
 */
export function hasFarRangeDamageEffect(
  support: SupportDesiredEffectInput,
): boolean {
  const constantValues = getConstantStatValueMap(support);

  for (const effect of support.effects) {
    if (effect.kind !== "moreDamage" && effect.kind !== "increasedDamage") {
      continue;
    }
    if (effect.value !== undefined && effect.value <= 0) {
      continue;
    }
    if (!effect.statId) {
      continue;
    }
    const statLower = effect.statId.toLowerCase();
    if (
      !FAR_RANGE_DAMAGE_STAT_RE.test(statLower) ||
      EXCLUDED_FAR_RANGE_STAT_RE.test(statLower)
    ) {
      continue;
    }
    const constantVal = constantValues.get(statLower);
    if (constantVal !== undefined && constantVal <= 0) {
      continue;
    }
    return true;
  }

  for (const stat of support.constantStats) {
    if (stat.value <= 0) {
      continue;
    }
    const statLower = stat.id.toLowerCase();
    if (
      FAR_RANGE_DAMAGE_STAT_RE.test(statLower) &&
      !EXCLUDED_FAR_RANGE_STAT_RE.test(statLower)
    ) {
      return true;
    }
  }

  return false;
}

export function supportHasDesiredEffect(
  support: SupportDesiredEffectInput,
  effect: SupportDesiredEffect,
): boolean {
  switch (effect) {
    case "speed":
      return hasPositiveSpeedEffect(support);
    case "rageGeneration":
      return hasRageGenerationEffect(support);
    case "closeRangeDamage":
      return hasCloseRangeDamageEffect(support);
  }
}

/**
 * Computes all reusable desired-effect signals present on a single support
 * variant in deterministic canonical order (`SUPPORT_DESIRED_EFFECTS`).
 */
export function getSupportDesiredEffects(
  support: SupportDesiredEffectInput,
): readonly SupportDesiredEffect[] {
  const matched: SupportDesiredEffect[] = [];
  for (const effect of SUPPORT_DESIRED_EFFECTS) {
    if (supportHasDesiredEffect(support, effect)) {
      matched.push(effect);
    }
  }
  return matched;
}

export function matchesAnyDesiredEffect(
  support: SupportDesiredEffectInput,
  desiredEffects: readonly SupportDesiredEffect[],
): boolean {
  if (desiredEffects.length === 0) {
    return true;
  }
  return desiredEffects.some((effect) =>
    supportHasDesiredEffect(support, effect),
  );
}
