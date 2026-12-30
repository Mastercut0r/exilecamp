import type {
  SkillDefinition,
  SkillLevelTable,
  SupportDefinition,
  SupportEffectKind,
  SupportIntent,
} from "./data-types.js";
import {
  getLevelValue,
  type SkillLevelIndex,
} from "./skill-levels.js";
import type { SupportedSkillEffects } from "./support-compatibility.js";
import type { SkillRole } from "./build-plan-types.js";
import {
  addDamageTypeFromStatRestriction,
  type DamageElementTag,
  type SupportRankingSignals,
  type TargetSkillProfile,
} from "./support-ranking.js";
import {
  isAilmentOrStunBuildupStat,
  isConditionalContribution,
  isRepeatOnlyLessDamage,
  isRestrictedOffTypeLessDamage,
} from "./support-stat-rules.js";

/** Gem level the gain of further levels is measured from. */
export const REFERENCE_GEM_LEVEL = 20;

/** Rage assumed for buffs that Rage extends, see docs/SUPPORT_EVIDENCE.md. */
const REFERENCE_RAGE = 48;

export type SupportGainArea =
  | "damage"
  | "duration"
  | "speed"
  | "area"
  | "control"
  | "cost"
  | "survival";

export type SupportGainClass = "high" | "medium" | "low" | "none" | "unquantified";

export type SupportGainReason =
  | "damage"
  | "conditionalDamage"
  | "penetration"
  | "rage"
  | "netLessDamage"
  | "gemLevel"
  | "gemLevelBreakpoint"
  | "buffDuration"
  | "buffUptime"
  | "cooldown"
  | "speed"
  | "cooldownLimitedSpeed"
  | "area"
  | "control"
  | "cost"
  | "additionalUses"
  | "survival"
  | "unprovenTrigger";

export interface SupportAreaGain {
  readonly area: SupportGainArea;
  readonly reason: SupportGainReason;
  /**
   * Relative gain of the supported skill in this area. Absent when the data has
   * an effect but no number that can be compared.
   */
  readonly percent?: number;
}

/** Rough, explainable gain for one skill. Not a DPS estimate. */
export interface SupportGain {
  readonly gainClass: SupportGainClass;
  /** Area that matters most for the chosen role. Absent for `none`. */
  readonly primary?: SupportAreaGain;
  readonly areas: readonly SupportAreaGain[];
}

type AreaWeights = Readonly<Record<SupportGainArea, number>>;

/** Points for a 25% gain. The role only weighs areas, never supports. */
const ROLE_AREA_WEIGHTS: Readonly<Record<SkillRole, AreaWeights>> = {
  payoff: { damage: 48, speed: 42, control: 16, duration: 12, area: 10, cost: 6, survival: 6 },
  clear: { area: 40, damage: 34, speed: 34, control: 18, survival: 14, duration: 12, cost: 10 },
  setup: { control: 44, duration: 24, speed: 22, area: 20, survival: 16, cost: 12, damage: 8 },
  utility: { duration: 46, survival: 40, control: 28, speed: 28, cost: 20, area: 14, damage: 8 },
  spirit: { survival: 34, control: 30, cost: 26, duration: 24, damage: 22, speed: 20, area: 16 },
};

/**
 * For buffs that amplify the player's own damage, e.g. Lunar Blessing. Their
 * benefit is damage while the buff runs, so uptime and damage count most.
 */
const DAMAGE_BUFF_WEIGHTS: AreaWeights = {
  duration: 46, damage: 40, speed: 22, control: 16, survival: 12, area: 10, cost: 8,
};

/** A secondary skill is only a part of what the gem does. */
const SECONDARY_SKILL_SHARE = 0.6;
/** Effects that depend on a condition do not apply all the time. */
const CONDITIONAL_SHARE = 0.8;
/** Low Life covers only the last 35% of a life bar. */
const LOW_LIFE_SHARE = 0.4;
/** Damage of a type that neither the skill's own tags nor its data show. */
const UNMATCHED_DAMAGE_TYPE_SHARE = 0.4;
/** Position of effects without a comparable number, relative to a 25% gain. */
const UNQUANTIFIED_SHARE = 0.6;
/** Penetration always applies, only its size depends on the enemy. */
const PENETRATION_SHARE = 0.85;
/** Increased damage adds to other increases instead of multiplying. */
const INCREASED_DAMAGE_SHARE = 0.4;

const INTENT_AREA: Readonly<Record<SupportIntent, SupportGainArea>> = {
  damage: "damage",
  clearAoe: "area",
  controlSynergy: "control",
  utilityDefense: "survival",
};

const UNQUANTIFIED_KIND_AREA: Partial<Record<SupportEffectKind, SupportGainArea>> = {
  damageOverTime: "damage",
  enemyDamageTaken: "damage",
  crit: "damage",
  comboPayoff: "damage",
  gemLevel: "damage",
  additionalProjectiles: "area",
  projectileModifier: "area",
  chain: "area",
  fork: "area",
  pierce: "area",
  aftershock: "area",
  ailmentBuildup: "control",
  armourBreak: "control",
  stunBuildup: "control",
  chargeGeneration: "control",
  trigger: "control",
  reloadSpeed: "speed",
  leechRecovery: "survival",
  defense: "survival",
  accuracy: "survival",
};

const DAMAGE_BUFF_STAT_RE =
  /damage_%_to_gain_as_(?:physical|fire|cold|lightning|chaos)|warcry_buff_\w*damage|buff_\w*added_\w*damage_to_grant/i;
const DAMAGE_VALUE_STAT_RE =
  /(?:minimum|maximum)_(?:base_|added_)?\w*damage$|damage_(?:min|max)(?:_|$)|damage_to_deal_per_minute$/i;
const GAIN_AS_STAT_RE = /damage_%_to_gain_as_/i;
/** Added damage that is given in percent of the skill's damage. */
const ADDED_PERCENT_STAT_RE = /_to_gain_as|_gained_as|gain_%|buff_grant_%/i;
/** The value counts per stack, second or resource, whose number is unknown. */
const PER_UNIT_STAT_RE = /_per_|_for_X_hits/i;
const LOW_LIFE_STAT_RE = /_low_life/i;
/** The bonus is a buff that something else has to trigger first. */
const TRIGGERED_BUFF_STAT_RE = /_buff_grant_|_to_grant_if_|_grant_\w*_on_|_with_momentum|_perfect_timing_/i;
const EXTRA_HIT_STAT_RE = /(?:extra|additional)_(?:beams|projectiles)/i;
const ADDITIONAL_USES_STAT_RE = /additional_us(?:es|ages)/i;
const THORNS_STAT_RE = /thorns/i;
const RAGE_EXTENDS_BUFF_STAT_RE = /_extend_buff_by_X_ms_per_rage$/i;
const SKILL_DURATION_STAT_RE = /skill_effect_duration_\+%/i;
const AILMENT_DURATION_STAT_RE =
  /^(?:freeze|chill|shock|ignite|base_bleed|bleed|poison|daze|electrocute)\w*_duration_\+%/i;

/** True for timed buffs that raise the player's own damage. */
export function amplifiesOwnDamage(
  skill: Pick<SkillDefinition, "skillTypes" | "constantStats" | "stats">,
): boolean {
  return (
    skill.skillTypes.includes("Buff") &&
    skill.skillTypes.includes("Duration") &&
    [...skill.stats, ...skill.constantStats.map((stat) => stat.id)].some((id) =>
      DAMAGE_BUFF_STAT_RE.test(id),
    )
  );
}

export interface GemLevelGain {
  readonly percent: number;
  /** A further beam or projectile appears on exactly these levels. */
  readonly hasBreakpoint: boolean;
}

/**
 * Relative damage gain of one granted effect for `levels` further gem levels,
 * averaged over its damage values. `undefined` if the data has none, e.g. for
 * minions.
 */
export function estimateGemLevelGain(
  effectId: string,
  levels: number,
  index: SkillLevelIndex | undefined,
): GemLevelGain | undefined {
  if (!index) return undefined;
  const to = REFERENCE_GEM_LEVEL + levels;
  const table = index.get(effectId);
  if (!table) return undefined;

  const ratios: number[] = [];
  let extraHits = 1;
  const addRatio = (from: number, target: number) => {
    if (from > 0 && target !== from) ratios.push(target / from);
  };
  for (const part of table.parts) {
    if (part.damageMultiplier !== undefined) {
      addRatio(
        getLevelValue(part.damageMultiplier, REFERENCE_GEM_LEVEL),
        getLevelValue(part.damageMultiplier, to),
      );
    }
    // Minimum and maximum of one damage range count together, because small
    // rounded values would otherwise jump by half.
    const ranges = new Map<string, { from: number; to: number }>();
    for (const { id, values } of part.stats) {
      const fromValue = getLevelValue(values, REFERENCE_GEM_LEVEL);
      const toValue = getLevelValue(values, to);
      if (GAIN_AS_STAT_RE.test(id)) {
        addRatio(100 + fromValue, 100 + toValue);
      } else if (DAMAGE_VALUE_STAT_RE.test(id)) {
        const key = id.replace(/minimum|maximum|min|max/i, "");
        const range = ranges.get(key) ?? { from: 0, to: 0 };
        ranges.set(key, { from: range.from + fromValue, to: range.to + toValue });
      } else if (EXTRA_HIT_STAT_RE.test(id)) {
        extraHits = (toValue + 1) / (fromValue + 1);
      }
    }
    for (const range of ranges.values()) addRatio(range.from, range.to);
  }
  if (ratios.length === 0) return undefined;
  const perHit = ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length;
  // Between one hit and all hits landing, see docs/SUPPORT_EVIDENCE.md.
  const ratio = (perHit + perHit * extraHits) / 2;
  return { percent: (ratio - 1) * 100, hasBreakpoint: extraHits > 1 };
}

/**
 * Gain of further gem levels for a whole gem: the best of its supported main and
 * secondary skills, as in the ranking. `undefined` if the main skill is not
 * supported or the data has no damage values.
 */
export function estimateGemLevelGainForSkill(
  skill: Pick<SkillDefinition, "grantedEffectId">,
  supported: SupportedSkillEffects,
  levels: number,
  index: SkillLevelIndex | undefined,
): GemLevelGain | undefined {
  if (!supported.main) return undefined;
  return [skill.grantedEffectId, ...supported.secondaryEffectIds]
    .map((effectId) => estimateGemLevelGain(effectId, levels, index))
    .filter((gain) => gain !== undefined)
    .sort((a, b) => b.percent - a.percent)[0];
}

function readCooldownSeconds(table: SkillLevelTable | undefined): number | undefined {
  return table?.cooldownSeconds === undefined
    ? undefined
    : getLevelValue(table.cooldownSeconds, REFERENCE_GEM_LEVEL);
}

function readBuffDurations(skill: SkillDefinition) {
  let baseSeconds = 0;
  let extraSeconds = 0;
  for (const stat of skill.constantStats) {
    if (stat.id === "base_skill_effect_duration") baseSeconds = stat.value / 1000;
    else if (RAGE_EXTENDS_BUFF_STAT_RE.test(stat.id)) {
      extraSeconds = (stat.value * REFERENCE_RAGE) / 1000;
    }
  }
  return { baseSeconds, totalSeconds: baseSeconds + extraSeconds };
}

export interface SupportGainContext {
  readonly support: SupportDefinition;
  readonly signals: SupportRankingSignals;
  readonly target: TargetSkillProfile;
  readonly role: SkillRole;
  readonly skillLevels?: SkillLevelIndex | undefined;
  /** The support only works after a trigger the skill is not known to cause. */
  readonly hasUnprovenTrigger: boolean;
  /** The support needs a state or resource that nothing in the build provides. */
  readonly hasUnmetCondition: boolean;
}

/**
 * Part of the skill's damage that a drawback bound to damage types hits, e.g. 1
 * for "50% less Elemental Damage" on Spark. Only the skill counts here, not the
 * damage goals of the build. `undefined` if the stat names no damage type.
 */
function getRestrictedDamageShare(
  statId: string | undefined,
  target: TargetSkillProfile,
): number | undefined {
  const restricted = new Set<DamageElementTag>();
  if (statId) addDamageTypeFromStatRestriction(statId, restricted);
  if (restricted.size === 0) return undefined;
  const own = [...target.primaryDamageTypes];
  if (own.length === 0) {
    // Attacks start from weapon damage, which is physical in the data.
    return target.isPrimaryAttack && restricted.has("physical") ? 1 : 0;
  }
  return own.filter((type) => restricted.has(type)).length / own.length;
}

function estimateAreaGains(context: SupportGainContext): SupportAreaGain[] {
  const { support, signals, target, skillLevels, hasUnprovenTrigger } = context;
  const { skill } = target;
  const table = skillLevels?.get(skill.grantedEffectId);
  const cooldownSeconds = readCooldownSeconds(table);
  const durations = readBuffDurations(skill);
  const isDamageBuff = amplifiesOwnDamage(skill);
  // Attacking faster does not make such a skill ready sooner, and it hits too
  // rarely to build up Rage.
  const isCooldownPayoffAttack =
    context.role === "payoff" && target.hasOwnCooldown && target.isPrimaryAttack;

  const gains: SupportAreaGain[] = [];
  const unquantified = new Set<SupportGainArea>();
  let damageFactor = 1;
  let damageReason: SupportGainReason | undefined;
  let speedPercent = 0;
  let areaPercent = 0;

  const conditionalShare = context.hasUnmetCondition
    ? CONDITIONAL_SHARE / 2
    : CONDITIONAL_SHARE;
  // Conditional bonuses rarely line up, so only the best one counts.
  let conditionalPercent = 0;
  let penetrates = false;
  let hasLessDamage = false;
  let generatesRage = false;
  let grantsAdditionalUses = false;
  const blocksSpeed =
    (target.isPrimaryAttack &&
      signals.speedProfile.appliesToAttack &&
      target.blocksAttackSpeedMod) ||
    (target.isPrimarySpell &&
      !target.isPrimaryAttack &&
      signals.speedProfile.appliesToCast &&
      target.blocksCastSpeedMod);
  let hasBlockedSpeed = false;

  const matchesDamageType = (statId: string | undefined): boolean => {
    const types = new Set<DamageElementTag>();
    if (statId && !GAIN_AS_STAT_RE.test(statId)) {
      addDamageTypeFromStatRestriction(statId, types);
    }
    if (types.size === 0 || target.allDamageTypes.size === 0) return true;
    // Attacks start from weapon damage, which is physical in the data.
    if (types.has("physical") && target.isPrimaryAttack) return true;
    return [...types].some((type) => target.primaryDamageTypes.has(type));
  };

  for (const effect of support.effects) {
    const { kind, statId, value } = effect;
    const isTriggeredBuff = statId !== undefined && TRIGGERED_BUFF_STAT_RE.test(statId);
    const isConditional =
      isTriggeredBuff || isConditionalContribution(support, statId);
    if (statId && THORNS_STAT_RE.test(statId)) {
      unquantified.add("survival");
    } else if (
      value !== undefined &&
      (kind === "moreDamage" || kind === "addedDamage" || kind === "increasedDamage") &&
      !isAilmentOrStunBuildupStat(statId)
    ) {
      const isRelative =
        kind !== "addedDamage" || (statId && ADDED_PERCENT_STAT_RE.test(statId));
      if (
        !isRelative ||
        (statId && PER_UNIT_STAT_RE.test(statId)) ||
        (hasUnprovenTrigger && isConditional)
      ) {
        unquantified.add("damage");
        continue;
      }
      let percent = value;
      if (kind === "increasedDamage") percent *= INCREASED_DAMAGE_SHARE;
      if (statId?.includes("maximum_physical_damage")) percent /= 2;
      if (!isTriggeredBuff && !matchesDamageType(statId)) {
        percent *= UNMATCHED_DAMAGE_TYPE_SHARE;
      }
      if (statId && LOW_LIFE_STAT_RE.test(statId)) {
        conditionalPercent = Math.max(conditionalPercent, percent * LOW_LIFE_SHARE);
      } else if (isConditional) {
        conditionalPercent = Math.max(conditionalPercent, percent * conditionalShare);
      } else {
        damageFactor *= 1 + percent / 100;
        damageReason = "damage";
      }
    } else if (kind === "penetration") {
      penetrates = true;
    } else if (kind === "gemLevel") {
      const levelGain = estimateGemLevelGain(
        skill.grantedEffectId,
        value ?? 1,
        skillLevels,
      );
      if (levelGain) {
        damageFactor *= 1 + levelGain.percent / 100;
        damageReason = levelGain.hasBreakpoint ? "gemLevelBreakpoint" : "gemLevel";
      } else {
        unquantified.add("damage");
      }
    } else if (kind === "moreSpeed" || kind === "increasedSpeed") {
      const applies =
        (target.isPrimaryAttack && signals.speedProfile.appliesToAttack) ||
        (target.isPrimarySpell && signals.speedProfile.appliesToCast);
      if (blocksSpeed) {
        hasBlockedSpeed = true;
      } else if (value === undefined || (statId && PER_UNIT_STAT_RE.test(statId))) {
        unquantified.add("speed");
      } else if (applies) {
        speedPercent += value * (isConditional ? CONDITIONAL_SHARE : 1);
      }
    } else if (kind === "cooldownRecovery") {
      if (value === undefined || !target.hasOwnCooldown) {
        unquantified.add("speed");
      } else if (isDamageBuff && cooldownSeconds && durations.totalSeconds > 0) {
        // More casts only help until the buff runs all the time.
        const uptime = Math.min(1, durations.totalSeconds / cooldownSeconds);
        gains.push({
          area: "duration",
          reason: "buffUptime",
          percent: Math.min(value, (1 / uptime - 1) * 100),
        });
      } else {
        gains.push({ area: "speed", reason: "cooldown", percent: value });
      }
    } else if (kind === "duration") {
      if (statId && AILMENT_DURATION_STAT_RE.test(statId)) {
        unquantified.add("control");
      } else if (statId && SKILL_DURATION_STAT_RE.test(statId) && value !== undefined) {
        gains.push({
          area: "duration",
          reason: "buffDuration",
          percent:
            durations.totalSeconds > 0
              ? (value * durations.baseSeconds) / durations.totalSeconds
              : value,
        });
      }
      // Durations of the support's own buff say nothing about the skill.
    } else if (kind === "areaOfEffect" && value !== undefined) {
      areaPercent += value;
    } else if (statId && ADDITIONAL_USES_STAT_RE.test(statId)) {
      unquantified.add("speed");
      grantsAdditionalUses = true;
    } else if (kind === "manaEfficiency") {
      if (value !== undefined && statId?.endsWith("_cost_+%_final")) {
        // Costs matter per second, so a long cooldown makes them negligible.
        const hasCost =
          !table || (table.manaCost !== undefined && getLevelValue(table.manaCost, REFERENCE_GEM_LEVEL) > 0);
        const usesPerSecond = !hasCost
          ? 0
          : cooldownSeconds
            ? Math.min(1, 1 / cooldownSeconds)
            : 1;
        gains.push({ area: "cost", reason: "cost", percent: value * usesPerSecond });
      } else {
        unquantified.add("cost");
      }
    } else if (kind === "moreDamage") {
      unquantified.add("control");
    } else {
      const area = UNQUANTIFIED_KIND_AREA[kind];
      if (area) unquantified.add(area);
      // Each point of Rage grants 1% more attack damage, but how much builds up
      // depends on the fight.
      if (
        kind === "chargeGeneration" &&
        signals.hasDirectMeleeHitRageGeneration &&
        target.isPrimaryMelee &&
        target.isPrimaryAttack &&
        !isCooldownPayoffAttack
      ) {
        unquantified.add("damage");
        generatesRage = true;
      }
    }
  }

  for (const drawback of support.drawbacks) {
    const typedShare = getRestrictedDamageShare(drawback.statId, target);
    if (drawback.kind === "cannotDealDamageType") {
      if (typedShare) {
        damageFactor *= 1 - typedShare;
        hasLessDamage = true;
      }
      continue;
    }
    if (drawback.value === undefined) continue;
    if (
      drawback.kind === "lessDamage" &&
      !isAilmentOrStunBuildupStat(drawback.statId) &&
      !isRepeatOnlyLessDamage(drawback.statId)
    ) {
      const share =
        typedShare ?? (isRestrictedOffTypeLessDamage(drawback.statId) ? 0 : 1);
      if (share === 0) continue;
      damageFactor *= Math.max(0, 1 + (drawback.value * share) / 100);
      hasLessDamage = true;
    } else if (drawback.kind === "lessSpeed") {
      if (!blocksSpeed) speedPercent += drawback.value;
    } else if (drawback.kind === "lessArea") {
      areaPercent += drawback.value;
    }
  }

  if (conditionalPercent > 0) {
    damageFactor *= 1 + conditionalPercent / 100;
    damageReason ??= "conditionalDamage";
  }
  if (hasLessDamage) damageReason ??= "netLessDamage";
  if (penetrates) gains.push({ area: "damage", reason: "penetration" });
  if (damageReason) {
    const percent = (damageFactor - 1) * 100;
    gains.push({
      area: "damage",
      reason: percent < 0 ? "netLessDamage" : damageReason,
      percent,
    });
  }
  if (speedPercent !== 0) {
    gains.push({
      area: "speed",
      reason: isCooldownPayoffAttack ? "cooldownLimitedSpeed" : "speed",
      percent: isCooldownPayoffAttack ? speedPercent * 0.4 : speedPercent,
    });
  }
  if (areaPercent !== 0) {
    gains.push({ area: "area", reason: "area", percent: areaPercent });
  }

  // Speed the skill cannot use is no gain, but still worth saying.
  if (hasBlockedSpeed && gains.length === 0 && unquantified.size === 0) {
    gains.push({ area: "speed", reason: "speed", percent: 0 });
  }

  // Purely described mechanics: only the category is known.
  if (gains.length === 0 && unquantified.size === 0) {
    for (const intent of support.intents) unquantified.add(INTENT_AREA[intent]);
  }
  const quantifiedAreas = new Set(gains.map((gain) => gain.area));
  for (const area of unquantified) {
    if (quantifiedAreas.has(area)) continue;
    gains.push({
      area,
      reason:
        area === "damage" && hasUnprovenTrigger
          ? "unprovenTrigger"
          : area === "damage" && generatesRage
            ? "rage"
            : area === "speed" && grantsAdditionalUses
              ? "additionalUses"
              : UNQUANTIFIED_REASON[area],
    });
  }
  return gains;
}

const UNQUANTIFIED_REASON: Readonly<Record<SupportGainArea, SupportGainReason>> = {
  damage: "damage",
  duration: "buffDuration",
  speed: "speed",
  area: "area",
  control: "control",
  cost: "cost",
  survival: "survival",
};

/** 1 for a 25% gain, with diminishing returns above and below zero alike. */
function gainValue(percent: number): number {
  const magnitude = Math.abs(percent);
  return (Math.sign(percent) * (magnitude / (magnitude + 20))) / (25 / 45);
}

/** An area the role hardly counts cannot be a large gain, however big its number. */
function classifyGain(percent: number, areaWeight: number): SupportGainClass {
  if (percent < 1) return "none";
  if (percent < 10 || areaWeight < 12) return "low";
  return percent < 20 || areaWeight < 20 ? "medium" : "high";
}

/**
 * Estimates how much a support improves what the skill is meant to do and
 * turns that into ranking points. The role only weighs the areas.
 */
export function evaluateSupportGain(
  context: SupportGainContext & {
    /** The gem's main skill, which defines the purpose of its secondary skills. */
    readonly gemSkill: SkillDefinition;
  },
): { readonly gain: SupportGain; readonly points: number } {
  const { role, gemSkill, target } = context;
  const isPureDamageBuff =
    amplifiesOwnDamage(gemSkill) && !gemSkill.skillTypes.includes("Hit");
  const weights =
    role !== "setup" &&
    (isPureDamageBuff ||
      (amplifiesOwnDamage(gemSkill) && (role === "utility" || role === "spirit")))
      ? DAMAGE_BUFF_WEIGHTS
      : ROLE_AREA_WEIGHTS[role];
  const share = target.targetKind === "secondary" ? SECONDARY_SKILL_SHARE : 1;

  const ranked = estimateAreaGains(context)
    .map((gain) => ({
      gain,
      points:
        weights[gain.area] *
        share *
        (gain.percent !== undefined
          ? gainValue(gain.percent)
          : gain.reason === "penetration"
            ? PENETRATION_SHARE
            : UNQUANTIFIED_SHARE),
    }))
    .sort((a, b) => b.points - a.points);

  const [best, ...rest] = ranked;
  if (!best) return { gain: { gainClass: "none", areas: [] }, points: 0 };

  const positive = rest.reduce((sum, { points }) => sum + Math.max(0, points), 0);
  const negative = rest.reduce((sum, { points }) => sum + Math.min(0, points), 0);
  // Drawbacks in other areas lower the class just as they lower the rank.
  const netShare = best.points > 0 ? Math.max(0, 1 + negative / best.points) : 1;
  const gainClass =
    best.gain.percent === undefined
      ? netShare > 0
        ? "unquantified"
        : "none"
      : classifyGain(best.gain.percent * netShare, weights[best.gain.area]);
  return {
    gain: {
      gainClass,
      primary: best.gain,
      areas: ranked.map(({ gain }) => gain),
    },
    points: Math.round(best.points + Math.min(10, positive * 0.25) + negative),
  };
}
