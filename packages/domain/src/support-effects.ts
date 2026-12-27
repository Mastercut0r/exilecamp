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
      de: "Wut erzeugen",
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
>;

const POSITIVE_SPEED_STAT_RE =
  /(?:^|_)(?:attack_speed|cast_speed|skill_speed|action_speed|attack_and_cast_speed)_\+%/i;

const EXCLUDED_SPEED_STAT_RE =
  /(?:movement_speed|projectile_speed|reload_speed|cooldown_speed|also_apply_to_projectile_speed|penalty|_-%)/i;

const POSITIVE_RAGE_GAIN_STAT_RE =
  /(?:^|_)(?:gain|grant|grants|generate)[a-z0-9_%]*_rage(?:$|_)/i;

const NEGATIVE_STAT_PREFIX_RE = /^(?:cannot|never|lose)_/i;

const CLOSE_RANGE_DAMAGE_STAT_RE =
  /(?:(?:close_combat|close_range|point_blank)[a-z0-9_%]*damage|damage[a-z0-9_%]*(?:close_combat|close_range|point_blank))/i;

const EXCLUDED_CLOSE_RANGE_STAT_RE =
  /(?:far_combat|pin_damage|knockback|distance_travelled|accuracy|stun|_-%)/i;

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
 * Returns `true` when the support variant grants a positive attack, cast, or
 * skill speed bonus. Penalties (e.g. Heavy Swing `-10% attack speed`) and
 * unrelated speeds (movement, projectile, reload, cooldown) are excluded.
 */
export function hasPositiveSpeedEffect(
  support: SupportDesiredEffectInput,
): boolean {
  const constantValues = getConstantStatValueMap(support);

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
    }
    return true;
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
      return true;
    }
  }

  return false;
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
