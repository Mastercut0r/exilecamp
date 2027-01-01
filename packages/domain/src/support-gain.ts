import type {
  SkillDefinition,
  SkillLevelTable,
  SupportDefinition,
  SupportDrawbackKind,
  SupportEffectKind,
  SupportEffectSummary,
  SupportIntent,
} from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import {
  getLevelValue,
  type SkillLevelIndex,
} from "./skill-levels.js";
import type { SupportedSkillEffects } from "./support-compatibility.js";
import type { SkillRole } from "./build-plan-types.js";
import {
  type DamageElementTag,
  type SupportRankingSignals,
  type TargetSkillProfile,
} from "./support-ranking.js";
import { getKillExplosion } from "./kill-explosions.js";
import { isOutOfBonusRange } from "./support-effects.js";
import {
  isAilmentOrStunBuildupStat,
  isConditionalContribution,
  isExtraHitOnlyDrawback,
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
  | "survival"
  /** What the Remnants of a skill are worth to the player. */
  | "remnants";

export type SupportGainClass =
  | "high"
  | "medium"
  | "low"
  | "none"
  | "unquantified"
  /** A bonus for the player that says nothing about the supported skill. */
  | "independent";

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
  | "repeatInterval"
  | "speed"
  | "cooldownLimitedSpeed"
  | "area"
  | "control"
  | "cost"
  | "additionalUses"
  | "additionalHits"
  | "higherLimit"
  | "fasterDetonation"
  | "strongerRemnants"
  | "additionalRemnants"
  | "remnantPickupRange"
  | "remnantsForAllies"
  | "remnantBuff"
  | "survival"
  | "killExplosion"
  | "unprovenTrigger";

export interface SupportAreaGain {
  readonly area: SupportGainArea;
  readonly reason: SupportGainReason;
  /**
   * Relative gain of the supported skill in this area. Absent when the data has
   * an effect but no number that can be compared.
   */
  readonly percent?: number;
  /** Part of the skill's damage an effect without a number works on. */
  readonly share?: number;
  /** Stronger or more Remnants, in percent. Not comparable with other gains. */
  readonly remnantIncrease?: number;
  /** Extra damage the skill already has, if it noticeably lowers this gain. */
  readonly reducedBy?: readonly DamageGainSource[];
  /** Extra damage the skill already has, if it noticeably raises this gain. */
  readonly raisedBy?: readonly DamageGainSource[];
  /** Increased damage from the tree noticeably lowers this gain. */
  readonly reducedByTreeIncrease?: true;
  /** The tree already keeps the buff running longer or more often, which noticeably lowers this gain. */
  readonly reducedByTreeUptime?: true;
  /** The same for increased damage from these ascendancy nodes. */
  readonly reducedByAscendancyIncrease?: readonly LocalizedText[];
  /** The same for uptime from these ascendancy nodes. */
  readonly reducedByAscendancyUptime?: readonly LocalizedText[];
}

/** Rough, explainable gain for one skill. Not a DPS estimate. */
export interface SupportGain {
  readonly gainClass: SupportGainClass;
  /** Area that matters most for the chosen role. Absent for `none`. */
  readonly primary?: SupportAreaGain;
  readonly areas: readonly SupportAreaGain[];
  /** Skills of the build that already do most of what the support does, see `build-effects.ts`. */
  readonly coveredBy?: readonly LocalizedText[];
}

type AreaWeights = Readonly<Record<SupportGainArea, number>>;

/** Points for a 25% gain. The role only weighs areas, never supports. */
const ROLE_AREA_WEIGHTS: Readonly<Record<SkillRole, AreaWeights>> = {
  payoff: { damage: 48, speed: 42, control: 16, duration: 12, area: 10, cost: 6, survival: 6, remnants: 28 },
  clear: { area: 40, damage: 34, speed: 34, control: 18, survival: 14, duration: 12, cost: 10, remnants: 28 },
  setup: { control: 44, duration: 24, speed: 22, area: 20, survival: 16, cost: 12, damage: 8, remnants: 28 },
  utility: { duration: 46, survival: 40, control: 28, speed: 28, cost: 20, area: 14, damage: 8, remnants: 28 },
  spirit: { survival: 34, control: 30, cost: 26, duration: 24, damage: 22, speed: 20, area: 16, remnants: 28 },
};

/**
 * For buffs that amplify the player's own damage, e.g. Lunar Blessing. Their
 * benefit is damage while the buff runs, so uptime and damage count most.
 */
const DAMAGE_BUFF_WEIGHTS: AreaWeights = {
  duration: 46, damage: 40, speed: 22, control: 16, survival: 12, area: 10, cost: 8, remnants: 28,
};

/** A secondary skill is only a part of what the gem does. */
const SECONDARY_SKILL_SHARE = 0.6;
/** Middle between no and every extra hit finding a target. */
const HALF = 0.5;
/**
 * What is left of an effect that another one covers. Both happen on the same kill, so the support
 * adds damage, but reaches no enemy that is not already hit. That damage only counts for enemies
 * that survive the other effect: between nothing and the full value.
 */
const COVERED_SHARE = HALF;
/** Effects that depend on a condition do not apply all the time. */
const CONDITIONAL_SHARE = 0.8;
/** Low Life covers only the last 35% of a life bar. */
const LOW_LIFE_SHARE = 0.4;
/** Position of effects without a comparable number, relative to a 25% gain. */
const UNQUANTIFIED_SHARE = 0.6;
/** Position of 25% stronger or more Remnants, relative to a 25% gain. */
const REMNANT_OUTPUT_SHARE = 0.5;
/** Pickup range or a buff on collection leave the Remnants as they are, so they count less. */
const UNCHANGED_REMNANT_SHARE = 0.4;
/** Remnants of these skills can already be collected from anywhere. */
const INFINITE_PICKUP_STAT_ID = "infusions_have_infinite_pickup_range";
/** Penetration always applies, only its size depends on the enemy. */
const PENETRATION_SHARE = 0.85;
/** Increased damage adds to other increases instead of multiplying. */
const INCREASED_DAMAGE_SHARE = 0.4;

/** Increased damage of the player's attacks, not of minions or thorns. */
const ATTACK_INCREASE_STAT_RE = /(?:^|_)attack_damage_\+%/i;

/**
 * What increased damage is worth next to the increases from the tree. The flat
 * share stands for 150% from all sources. The tree is only a part of them, so it
 * replaces the share only where it alone gives more than that.
 */
function getIncreasedDamageShare(statId = "", treeAttackIncrease: number): number {
  return ATTACK_INCREASE_STAT_RE.test(statId)
    ? Math.min(INCREASED_DAMAGE_SHARE, 100 / (100 + treeAttackIncrease))
    : INCREASED_DAMAGE_SHARE;
}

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
/** Buffs like Practical Magic accept every hit but only raise spell damage. */
const SPELL_DAMAGE_STAT_RE = /_spell_damage_\+%/i;
const EXTRA_HIT_STAT_RE = /(?:extra|additional)_(?:beams|projectiles)/i;
const ADDITIONAL_PROJECTILES_STAT_ID = "number_of_additional_projectiles";
/** The same grenade explodes again where it lies. */
const REPEATED_EXPLOSION_STAT_RE = /_chance_to_explode_twice$/i;
/** Projectiles fired in a circle spread away from one target. */
const CIRCLE_STAT_ID = "projectiles_nova";
const COOLDOWN_SPEED_STAT_RE = /^base_cooldown_speed_/i;
const ADDITIONAL_USES_STAT_RE = /additional_us(?:es|ages)/i;
const THORNS_STAT_RE = /thorns/i;
const RAGE_EXTENDS_BUFF_STAT_RE = /_extend_buff_by_X_ms_per_rage$/i;
const SKILL_DURATION_STAT_RE = /skill_effect_duration_\+%/i;
const AILMENT_DURATION_STAT_RE =
  /^(?:freeze|chill|shock|ignite|base_bleed|bleed|poison|daze|electrocute)\w*_duration_\+%/i;

/** The skill repeats its effect in an interval that cooldown recovery shortens. */
const COOLDOWN_REPEAT_INTERVAL_STAT_ID =
  "cooldown_recovery_modifiers_also_apply_to_repeat_interval";

/** True for skills like Ghost Dance, which is no skill with a cooldown itself. */
function repeatsWithCooldownRecovery(target: TargetSkillProfile): boolean {
  return !target.hasOwnCooldown && target.skill.stats.includes(COOLDOWN_REPEAT_INTERVAL_STAT_ID);
}

/**
 * True for supports that only use the skill as the carrier of their own bonus,
 * e.g. Mysticism. They accept every persistent buff and ask for nothing else, so
 * they cannot improve what a certain buff does. Supports that do, name the
 * property they work on, e.g. `GeneratesRemnants` or `Banner`.
 */
export function grantsSkillIndependentBonus(
  support: Pick<SupportDefinition, "requireSkillTypes">,
): boolean {
  const [first, second, operator, ...rest] = support.requireSkillTypes;
  return (
    rest.length === 0 &&
    operator === "AND" &&
    ((first === "Persistent" && second === "Buff") ||
      (first === "Buff" && second === "Persistent"))
  );
}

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

/** Projectiles one use fires, as far as the data says. */
function readProjectileCount(skill: SkillDefinition, table: SkillLevelTable | undefined): number {
  const fromLevels = table?.parts
    .flatMap((part) => part.stats)
    .find((stat) => stat.id === "base_number_of_projectiles");
  const read = (id: string) => skill.constantStats.find((stat) => stat.id === id)?.value;
  return Math.max(
    1,
    (fromLevels
      ? getLevelValue(fromLevels.values, REFERENCE_GEM_LEVEL)
      : read("base_number_of_projectiles") ?? 1) + (read(ADDITIONAL_PROJECTILES_STAT_ID) ?? 0),
  );
}

/**
 * Hits a support adds to each hit of the skill. `sameTarget` and `otherTargets`
 * are the parts that land on the same enemy and on further ones. An extra hit
 * only counts for the same enemy if the game data allows it, see
 * docs/SUPPORT_EVIDENCE.md.
 */
function readAdditionalHits(
  { kind, statId = "", value }: SupportEffectSummary,
  support: SupportDefinition,
  skill: SkillDefinition,
  table: SkillLevelTable | undefined,
): { readonly sameTarget: number; readonly otherTargets: number } | undefined {
  if (value === undefined) return undefined;
  if (kind === "additionalHits") {
    return REPEATED_EXPLOSION_STAT_RE.test(statId)
      ? { sameTarget: value, otherTargets: 0 }
      : { sameTarget: 0, otherTargets: value * HALF };
  }
  if (kind !== "additionalProjectiles" || statId !== ADDITIONAL_PROJECTILES_STAT_ID) return undefined;
  const half = (value * HALF) / readProjectileCount(skill, table);
  // Keywords "Projectile" and "Crossbow".
  const canShareTarget =
    skill.weaponRequirements.includes("Crossbow") && !support.stats.includes(CIRCLE_STAT_ID);
  return { sameTarget: canShareTarget ? half : 0, otherTargets: half };
}

/** Increased duration only works on the base, not on what Rage adds, see docs/SUPPORT_EVIDENCE.md. */
function readBuffDurations(skill: SkillDefinition, increasedDuration = 0) {
  let baseSeconds = 0;
  let extraSeconds = 0;
  for (const stat of skill.constantStats) {
    if (stat.id === "base_skill_effect_duration") baseSeconds = stat.value / 1000;
    else if (RAGE_EXTENDS_BUFF_STAT_RE.test(stat.id)) {
      extraSeconds = (stat.value * REFERENCE_RAGE) / 1000;
    }
  }
  baseSeconds *= toFactor(increasedDuration);
  return { baseSeconds, totalSeconds: baseSeconds + extraSeconds };
}

/** What the tree adds to a skill, in percent. Bonuses of the same kind add up. */
export interface UptimeIncrease {
  readonly cooldownRecovery: number;
  readonly duration: number;
}

/** The main tree, or one ascendancy node. */
export interface UptimeSource extends UptimeIncrease {
  readonly ascendancyNode?: LocalizedText;
}

export const sumUptime = (sources: readonly UptimeIncrease[]): UptimeIncrease => ({
  cooldownRecovery: sources.reduce((sum, source) => sum + source.cooldownRecovery, 0),
  duration: sources.reduce((sum, source) => sum + source.duration, 0),
});

export const NO_UPTIME_INCREASE: UptimeIncrease = { cooldownRecovery: 0, duration: 0 };

/** Like PoB2, a skill keeps at least a small part, no matter how much reduces it. */
const toFactor = (percent: number) => Math.max(0.01, 1 + percent / 100);

/**
 * Part of the time a buff runs if it is used whenever its cooldown is over, from
 * 0 to 1. `undefined` if the data lacks its duration or cooldown.
 */
export function readBuffUptime(
  skill: SkillDefinition,
  table: SkillLevelTable | undefined,
  tree: UptimeIncrease = NO_UPTIME_INCREASE,
): number | undefined {
  const cooldownSeconds = readCooldownSeconds(table);
  const { totalSeconds } = readBuffDurations(skill, tree.duration);
  return cooldownSeconds && totalSeconds > 0
    ? Math.min(1, (totalSeconds * toFactor(tree.cooldownRecovery)) / cooldownSeconds)
    : undefined;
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
  /** Where the skill hits, and the main skill if this one starts from there. */
  readonly reaches: readonly TargetSkillProfile["reach"][];
  /** Extra damage the skill already has without the support. */
  readonly gainSources: readonly DamageGainSource[];
  /** Increased damage that all attacks get from the tree, in percent. */
  readonly treeAttackIncrease: number;
  /** Ascendancy nodes with a part in `treeAttackIncrease`. */
  readonly attackIncreaseNodes: readonly LocalizedText[];
  /** Cooldown recovery and duration that the skill gets from the tree. */
  readonly treeUptime: readonly UptimeSource[];
}

const DAMAGE_TYPES: readonly DamageElementTag[] = [
  "physical", "fire", "cold", "lightning", "chaos",
];
const ELEMENTS: readonly DamageElementTag[] = ["fire", "cold", "lightning"];
const TYPED_DAMAGE_STAT_RE =
  /((?:(?:physical|fire|cold|lightning|chaos|elemental)_(?:and_)?)+)damage/i;
const GAINED_TYPE_STAT_RE =
  /gain(?:ed)?_as_(?:extra_)?(physical|fire|cold|lightning|chaos)|(physical|fire|cold|lightning|chaos)_(?:attack_)?damage/i;
const GAIN_SOURCE_STAT_RE =
  /(physical|fire|cold|lightning|chaos)_damage_%_to_gain_as_/i;

function readNamedTypes(text: string): ReadonlySet<DamageElementTag> {
  return new Set([
    ...DAMAGE_TYPES.filter((type) => text.includes(type)),
    ...(text.includes("elemental") ? ELEMENTS : []),
  ]);
}

/** Types a "more" or "less" stat is bound to. Empty for damage of any type. */
function readRestrictedTypes(statId = ""): ReadonlySet<DamageElementTag> {
  return readNamedTypes(TYPED_DAMAGE_STAT_RE.exec(statId)?.[1]?.toLowerCase() ?? "");
}

/** What the data says about the damage types of a skill. */
export type SkillDamageProfile = Pick<
  TargetSkillProfile,
  "damageShares" | "hasKnownConversion" | "isPrimaryAttack"
>;

/** Part of the skill's damage that has one of these types, from 0 to 1. */
export function getDamageShare(
  types: ReadonlySet<DamageElementTag>,
  target: SkillDamageProfile,
): number {
  let share = 0;
  for (const [type, part] of target.damageShares) if (types.has(type)) share += part;
  return share;
}

/** One damage bonus of a support, in percent. */
export interface DamageBonus {
  readonly percent: number;
  /** Extra damage of this type, taken from `types`. Otherwise a "more" bonus. */
  readonly gainedType?: DamageElementTag;
  /** Damage types the bonus works on. Empty for all. */
  readonly types: ReadonlySet<DamageElementTag>;
}

/** Extra damage the skill already has without the support, e.g. from a buff. */
export type DamageGainSource = DamageBonus & {
  readonly gainedType: DamageElementTag;
} & (
    | {
        readonly origin: "ownBuff" | "buildBuff";
        /** Skill that grants the buff. */
        readonly skillName: LocalizedText;
      }
    | { readonly origin: "passiveTree" }
    | { readonly origin: "ascendancy"; readonly nodeName: LocalizedText }
  );

/** Reads the damage types of a stat and what its value means for an average hit. */
export function readDamageBonus(
  kind: SupportEffectKind | SupportDrawbackKind,
  statId: string | undefined,
  value: number,
): DamageBonus {
  // Only the upper end of the damage range rises, so the average gains half of it.
  const percent = statId?.includes("maximum_physical_damage") ? value / 2 : value;
  if (kind !== "addedDamage" || !statId) {
    return { percent, types: readRestrictedTypes(statId) };
  }
  const match = GAINED_TYPE_STAT_RE.exec(statId);
  const gainedType = DAMAGE_TYPES.find(
    (type) => type === (match?.[1] ?? match?.[2])?.toLowerCase(),
  );
  const source = GAIN_SOURCE_STAT_RE.exec(statId)?.[1]?.toLowerCase() ?? "";
  return { percent, types: readNamedTypes(source), ...(gainedType ? { gainedType } : {}) };
}

/** True if a bound bonus works on all damage, as far as the data can tell. */
function worksOnAllDamage(
  { types, gainedType }: DamageBonus,
  target: SkillDamageProfile,
): boolean {
  if (types.size === 0 || target.damageShares.size === 0) return true;
  // Without conversion values, weapon damage may still be physical.
  return (
    !gainedType &&
    types.has("physical") &&
    target.isPrimaryAttack &&
    !target.hasKnownConversion
  );
}

/** What a bonus adds to the skill's own damage, in percent. */
export function getEffectivePercent(
  bonus: DamageBonus,
  target: SkillDamageProfile,
): number {
  return (
    bonus.percent *
    (worksOnAllDamage(bonus, target) ? 1 : getDamageShare(bonus.types, target))
  );
}

/**
 * Damage after all bonuses and cuts, relative to the skill's own damage and the
 * extra damage it already has from `gainSources`. Extra damage adds up, so a
 * support that grants more of it is worth less the more there already is.
 * Converted and gained damage scales only with its new type, as the in-game
 * keywords "Damage Conversion" and "Damage Gained as extra X" state.
 *
 * `shares` holds the part of the damage each bonus works on, from 0 to 1. For
 * "more" and "less" that includes the extra damage of all bonuses.
 */
export function computeDamageFactor(
  bonuses: readonly DamageBonus[],
  target: SkillDamageProfile,
  gainSources: readonly DamageGainSource[] = [],
): { readonly factor: number; readonly shares: readonly number[] } {
  const amounts = new Map<DamageElementTag | "unknown", number>(target.damageShares);
  if (amounts.size === 0) amounts.set("unknown", 1);

  // Gained damage first, because "more" and "less" also apply to it.
  const addGain = (type: DamageElementTag, amount: number) =>
    amounts.set(type, (amounts.get(type) ?? 0) + amount);
  let existingGain = 0;
  for (const source of gainSources) {
    const amount = getEffectivePercent(source, target) / 100;
    existingGain += amount;
    addGain(source.gainedType, amount);
  }
  for (const bonus of bonuses) {
    if (bonus.gainedType) addGain(bonus.gainedType, getEffectivePercent(bonus, target) / 100);
  }
  const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);
  const base = new Map(amounts);
  const baseTotal = sum(base.values());

  const shares = bonuses.map((bonus) => {
    if (bonus.gainedType) {
      return worksOnAllDamage(bonus, target) ? 1 : getDamageShare(bonus.types, target);
    }
    const factor = Math.max(0, 1 + bonus.percent / 100);
    // A cut needs proof that the skill deals this type, a bonus does not.
    const appliesToAll =
      bonus.types.size === 0 || (bonus.percent > 0 && worksOnAllDamage(bonus, target));
    const affected = [...base.keys()].filter(
      (type) => appliesToAll || (type !== "unknown" && bonus.types.has(type)),
    );
    for (const type of affected) amounts.set(type, (amounts.get(type) ?? 0) * factor);
    return appliesToAll ? 1 : sum(affected.map((type) => base.get(type) ?? 0)) / baseTotal;
  });
  return { factor: sum(amounts.values()) / (1 + existingGain), shares };
}

/** Part of the damage, including extra damage it already has, with these types. */
function getShareWithSources(
  types: ReadonlySet<DamageElementTag>,
  target: SkillDamageProfile,
  gainSources: readonly DamageGainSource[],
): number {
  return computeDamageFactor([{ percent: 0, types }], target, gainSources).shares[0] ?? 0;
}

/** From this change in percentage points on, a source is worth naming. */
const NOTICEABLE_CHANGE = 1;

/** Sources that noticeably lower or raise a positive gain. */
export function findChangingSources(
  bonuses: readonly DamageBonus[],
  target: SkillDamageProfile,
  gainSources: readonly DamageGainSource[],
): Pick<SupportAreaGain, "reducedBy" | "raisedBy"> {
  if (gainSources.length === 0) return {};
  const getPercent = (sources: readonly DamageGainSource[]) =>
    (computeDamageFactor(bonuses, target, sources).factor - 1) * 100;
  const withAll = getPercent(gainSources);
  const withoutAny = getPercent([]);
  const loss = withoutAny - withAll;
  const isReduced = loss >= NOTICEABLE_CHANGE && withoutAny > 0;
  // Extra damage of the type a bonus works on raises its gain.
  const isRaised = -loss >= NOTICEABLE_CHANGE && withAll > 0;
  if (!isReduced && !isRaised) return {};
  const sources = gainSources.filter((source) => {
    const without = getPercent(gainSources.filter((other) => other !== source));
    return (isReduced ? without - withAll : withAll - without) > 1e-9;
  });
  return isReduced ? { reducedBy: sources } : { raisedBy: sources };
}

/**
 * How a support that mainly raises damage does so. Extra damage ("gained") loses
 * value with every further source of it, "more" damage never does. `undefined`
 * if damage is not the main benefit or comes from something else.
 */
export function getDamageGainKind(
  support: Pick<SupportDefinition, "effects">,
  { primary }: SupportGain,
): "more" | "gained" | undefined {
  if (primary?.area !== "damage" || (primary.percent ?? 0) <= 0) return undefined;
  const isGained = support.effects.some(
    ({ kind, statId }) =>
      kind === "addedDamage" && statId !== undefined && ADDED_PERCENT_STAT_RE.test(statId),
  );
  if (isGained) return "gained";
  return support.effects.some(({ kind }) => kind === "moreDamage") ? "more" : undefined;
}

function estimateAreaGains(context: SupportGainContext): SupportAreaGain[] {
  const { support, signals, target, skillLevels, hasUnprovenTrigger, gainSources } =
    context;
  if (getKillExplosion(support)) {
    // Its other data only describes the explosion itself.
    const explosion: SupportAreaGain = { area: "area", reason: "killExplosion" };
    return support.addsProduces.length > 0
      ? [explosion, { area: "control", reason: "control" }]
      : [explosion];
  }
  /** Percentage points that increased damage loses to the tree. */
  let increaseLoss = 0;
  const { skill } = target;
  const table = skillLevels?.get(skill.grantedEffectId);
  const cooldownSeconds = readCooldownSeconds(table);
  const isDamageBuff = amplifiesOwnDamage(skill);
  const uptimeSources = isDamageBuff ? context.treeUptime : [];
  const treeUptime = sumUptime(uptimeSources);
  // Attacking faster does not make such a skill ready sooner, and it hits too
  // rarely to build up Rage.
  const isCooldownPayoffAttack =
    context.role === "payoff" && target.hasOwnCooldown && target.isPrimaryAttack;

  const gains: SupportAreaGain[] = [];
  const unquantified = new Set<SupportGainArea>();
  const damageBonuses: DamageBonus[] = [];
  let damageReason: SupportGainReason | undefined;
  let speedPercent = 0;
  let areaPercent = 0;
  let extraOnTarget = 0;
  let extraOnOthers = 0;
  const describedAreas = new Map<SupportGainArea, SupportGainReason>();

  const conditionalShare = context.hasUnmetCondition
    ? CONDITIONAL_SHARE / 2
    : CONDITIONAL_SHARE;
  // Conditional bonuses rarely line up, so only the best one counts.
  let conditionalBonus: DamageBonus | undefined;
  const getFactor = (bonuses: readonly DamageBonus[]) =>
    computeDamageFactor(bonuses, target, gainSources).factor;
  let penetrationShare: number | undefined;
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

  // Only for buffs of the player's damage. The duration of other skills means
  // something else, e.g. several walls or storms can stand side by side.
  const readDamageBuffUptime = (tree: UptimeIncrease) =>
    isDamageBuff ? readBuffUptime(skill, table, tree) : undefined;
  const repeatsInInterval = repeatsWithCooldownRecovery(target);
  const cooldownReason = repeatsInInterval ? "repeatInterval" : "cooldown";
  const nameUptimeSources = (
    getPercent: (tree: UptimeIncrease) => number,
    percent: number,
  ): Pick<SupportAreaGain, "reducedByTreeUptime" | "reducedByAscendancyUptime"> => {
    const reducing = uptimeSources.filter(
      (source) =>
        getPercent(sumUptime(uptimeSources.filter((other) => other !== source))) - percent > 1e-9,
    );
    // If each of them is enough by itself, no single one makes a difference.
    const named = reducing.length > 0 ? reducing : uptimeSources;
    const nodes = named.flatMap(({ ascendancyNode }) => ascendancyNode ?? []);
    return {
      ...(named.length > nodes.length ? { reducedByTreeUptime: true } : {}),
      ...(nodes.length > 0 ? { reducedByAscendancyUptime: nodes } : {}),
    };
  };
  /** `getFullPercent` gives the gain next to these bonuses of the tree, without a limit. */
  const addUptimeGain = (
    reason: "buffUptime" | "buffDuration",
    getFullPercent: (tree: UptimeIncrease) => number,
  ) => {
    // Nothing helps beyond what is missing until the buff runs all the time.
    const getPercent = (tree: UptimeIncrease) => {
      const uptime = readDamageBuffUptime(tree);
      const room = uptime === undefined ? Infinity : (1 / uptime - 1) * 100;
      return Math.min(getFullPercent(tree), room);
    };
    const percent = getPercent(treeUptime);
    const isReducedByTree = getPercent(NO_UPTIME_INCREASE) - percent >= NOTICEABLE_CHANGE;
    gains.push({
      area: "duration",
      reason: percent < getFullPercent(treeUptime) ? "buffUptime" : reason,
      percent,
      ...(isReducedByTree ? nameUptimeSources(getPercent, percent) : {}),
    });
  };

  const addBonus = (percent: number, reason: SupportGainReason) => {
    damageBonuses.push({ percent, types: new Set() });
    damageReason = reason;
  };

  for (const effect of support.effects) {
    const { kind, statId, value } = effect;
    const extraHits = readAdditionalHits(effect, support, skill, table);
    if (extraHits) {
      extraOnTarget += extraHits.sameTarget;
      extraOnOthers += extraHits.otherTargets;
      continue;
    }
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
      if (statId && SPELL_DAMAGE_STAT_RE.test(statId) && !target.isPrimarySpell) {
        gains.push({ area: "damage", reason: "conditionalDamage", percent: 0 });
        continue;
      }
      if (isOutOfBonusRange(statId, context.reaches)) {
        gains.push({ area: "damage", reason: "conditionalDamage", percent: 0 });
        continue;
      }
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
      const increasedShare = getIncreasedDamageShare(statId, context.treeAttackIncrease);
      if (kind === "increasedDamage") percent *= increasedShare;
      const isLowLife = statId !== undefined && LOW_LIFE_STAT_RE.test(statId);
      if (isLowLife) percent *= LOW_LIFE_SHARE;
      else if (isConditional) percent *= conditionalShare;
      if (kind === "increasedDamage") {
        increaseLoss += percent * (INCREASED_DAMAGE_SHARE / increasedShare - 1);
      }
      const bonus = readDamageBonus(kind, statId, percent);
      if (!isLowLife && !isConditional) {
        damageBonuses.push(bonus);
        damageReason = "damage";
      } else if (
        !conditionalBonus ||
        getFactor([bonus]) > getFactor([conditionalBonus])
      ) {
        conditionalBonus = bonus;
      }
    } else if (kind === "penetration") {
      const types = readNamedTypes(statId ?? "");
      penetrationShare =
        types.size === 0 || target.damageShares.size === 0
          ? 1
          : getShareWithSources(types, target, gainSources);
    } else if (kind === "gemLevel") {
      const levelGain = estimateGemLevelGain(
        skill.grantedEffectId,
        value ?? 1,
        skillLevels,
      );
      if (levelGain) {
        addBonus(
          levelGain.percent,
          levelGain.hasBreakpoint ? "gemLevelBreakpoint" : "gemLevel",
        );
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
      if (value === undefined || !(target.hasOwnCooldown || repeatsInInterval)) {
        unquantified.add("speed");
      } else if (readDamageBuffUptime(treeUptime) !== undefined) {
        // The bonuses of tree and support add up.
        addUptimeGain("buffUptime", (tree) => value / toFactor(tree.cooldownRecovery));
      } else {
        gains.push({ area: "speed", reason: cooldownReason, percent: value });
      }
    } else if (kind === "duration") {
      if (statId && AILMENT_DURATION_STAT_RE.test(statId)) {
        unquantified.add("control");
      } else if (statId && SKILL_DURATION_STAT_RE.test(statId) && value !== undefined) {
        addUptimeGain("buffDuration", (tree) => {
          const { baseSeconds, totalSeconds } = readBuffDurations(skill, tree.duration);
          return totalSeconds > 0 ? (value * baseSeconds) / totalSeconds : value;
        });
      }
      // Durations of the support's own buff say nothing about the skill.
    } else if (kind === "areaOfEffect" && value !== undefined) {
      areaPercent += value;
    } else if (
      kind === "additionalUses" ||
      (statId && ADDITIONAL_USES_STAT_RE.test(statId))
    ) {
      // An interval has no uses that could be stored.
      if (repeatsInInterval) continue;
      unquantified.add("speed");
      grantsAdditionalUses = true;
    } else if (kind === "higherLimit" || kind === "additionalHits") {
      unquantified.add("area");
      describedAreas.set("area", kind);
    } else if (kind === "fasterDetonation") {
      unquantified.add("speed");
      describedAreas.set("speed", kind);
    } else if (kind === "remnantEffect" || kind === "additionalRemnants") {
      gains.push({
        area: "remnants",
        reason: kind === "remnantEffect" ? "strongerRemnants" : kind,
        remnantIncrease: value ?? 0,
      });
    } else if (kind === "remnantPickupRange") {
      gains.push({
        area: "remnants",
        reason: kind,
        ...(skill.stats.includes(INFINITE_PICKUP_STAT_ID) ? { percent: 0 } : {}),
      });
    } else if (kind === "remnantsForAllies") {
      // The player gets nothing from the Remnants any more.
      gains.push({ area: "remnants", reason: kind, percent: -100 });
    } else if (kind === "remnantBuff") {
      // How many stacks are active depends on how often Remnants are collected.
      gains.push({ area: "remnants", reason: kind });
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

  // Damage and area of the extra hits, relative to a normal hit.
  let extraDamageFactor = 1;
  let extraAreaFactor = 1;
  for (const drawback of support.drawbacks) {
    if (isExtraHitOnlyDrawback(drawback.statId)) {
      const factor = 1 + (drawback.value ?? 0) / 100;
      if (drawback.kind === "lessDamage") extraDamageFactor *= factor;
      if (drawback.kind === "lessArea") extraAreaFactor *= factor;
      continue;
    }
    const types = readRestrictedTypes(drawback.statId);
    const hitsSkill = types.size === 0 || getShareWithSources(types, target, gainSources) > 0;
    if (drawback.kind === "cannotDealDamageType") {
      if (types.size > 0 && hitsSkill) hasLessDamage = true;
      if (types.size > 0) damageBonuses.push({ percent: -100, types });
      continue;
    }
    if (drawback.value === undefined) continue;
    if (
      drawback.kind === "lessDamage" &&
      !isAilmentOrStunBuildupStat(drawback.statId)
    ) {
      if (types.size === 0 && isRestrictedOffTypeLessDamage(drawback.statId)) continue;
      damageBonuses.push({ percent: drawback.value, types });
      if (hitsSkill) hasLessDamage = true;
    } else if (drawback.kind === "lessSpeed") {
      if (!blocksSpeed) speedPercent += drawback.value;
    } else if (drawback.kind === "lessArea") {
      areaPercent += drawback.value;
    } else if (
      drawback.statId &&
      COOLDOWN_SPEED_STAT_RE.test(drawback.statId) &&
      (target.hasOwnCooldown || repeatsInInterval) &&
      // More uses and a slower recovery balance each other over a longer fight.
      !grantsAdditionalUses
    ) {
      gains.push({ area: "speed", reason: cooldownReason, percent: drawback.value });
    }
  }
  if (extraOnTarget > 0) {
    addBonus(extraOnTarget * extraDamageFactor * 100, "additionalHits");
  }
  if (extraOnOthers > 0) {
    // Skills without an area reach further enemies with each extra hit instead.
    const reach = 1 + extraOnOthers * extraAreaFactor * extraDamageFactor;
    areaPercent = Math.round(((1 + areaPercent / 100) * reach - 1) * 1e5) / 1e3;
  }

  if (conditionalBonus) {
    damageBonuses.push(conditionalBonus);
    damageReason ??= "conditionalDamage";
  }
  if (hasLessDamage) damageReason ??= "netLessDamage";
  if (penetrationShare !== undefined) {
    gains.push({
      area: "damage",
      reason: "penetration",
      share: penetrationShare,
      ...(penetrationShare === 0 ? { percent: 0 } : {}),
    });
  }
  if (damageReason) {
    // Rounded, so that exact class limits do not depend on float noise.
    const percent = Math.round((getFactor(damageBonuses) - 1) * 1e5) / 1e3;
    gains.push({
      area: "damage",
      reason: percent < 0 ? "netLessDamage" : damageReason,
      percent,
      ...findChangingSources(damageBonuses, target, gainSources),
      ...(increaseLoss >= NOTICEABLE_CHANGE
        ? {
            reducedByTreeIncrease: true as const,
            ...(context.attackIncreaseNodes.length > 0
              ? { reducedByAscendancyIncrease: context.attackIncreaseNodes }
              : {}),
          }
        : {}),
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
    gains.push({
      area: "area",
      reason: extraOnOthers > 0 ? "additionalHits" : "area",
      percent: areaPercent,
    });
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
              : describedAreas.get(area) ?? UNQUANTIFIED_REASON[area],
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
  remnants: "strongerRemnants",
};

/** 1 for a 25% gain, with diminishing returns above and below zero alike. */
function gainValue(percent: number): number {
  const magnitude = Math.abs(percent);
  return (Math.sign(percent) * (magnitude / (magnitude + 20))) / (25 / 45);
}

/** Position of an effect without a comparable number, relative to a 25% gain. */
function unquantifiedValue({ reason, share, remnantIncrease }: SupportAreaGain): number {
  if (reason === "penetration") return PENETRATION_SHARE * (share ?? 1);
  if (reason === "remnantPickupRange" || reason === "remnantBuff") {
    return UNCHANGED_REMNANT_SHARE;
  }
  return remnantIncrease === undefined
    ? UNQUANTIFIED_SHARE
    : REMNANT_OUTPUT_SHARE * gainValue(remnantIncrease);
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
    /** Names of the effects from `findCoveringEffects`. */
    readonly coveredBy?: readonly LocalizedText[];
  },
): { readonly gain: SupportGain; readonly points: number } {
  const { role, gemSkill, target, coveredBy = [] } = context;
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
        (gain.percent !== undefined ? gainValue(gain.percent) : unquantifiedValue(gain)),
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
      ...(coveredBy.length > 0 ? { coveredBy } : {}),
    },
    points: Math.round(
      (best.points + Math.min(10, positive * 0.25)) * (coveredBy.length > 0 ? COVERED_SHARE : 1) +
        negative,
    ),
  };
}
