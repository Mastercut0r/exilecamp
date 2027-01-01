import { getKillExplosion } from "./kill-explosions.js";
import type {
  MechanicTag,
  SecondarySkillDefinition,
  SkillDefinition,
  SupportDefinition,
} from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import { readSkillConversions } from "./profile-skill-evidence.js";
import {
  classifyRangedAttackSkill,
  type RangedAttackClassification,
} from "./skill-discovery.js";
import {
  getSupportSpeedEffectProfile,
  hasCloseRangeDamageEffect,
  hasFarRangeDamageEffect,
  hasRageGenerationEffect,
  hasUnconditionalMeleeHitRageGeneration,
  type SupportSpeedEffectProfile,
} from "./support-effects.js";

export type DamageElementTag =
  | "physical"
  | "fire"
  | "cold"
  | "lightning"
  | "chaos";

export const ALL_DAMAGE_TYPES: readonly DamageElementTag[] = [
  "physical",
  "fire",
  "cold",
  "lightning",
  "chaos",
];

export const ELEMENTAL_DAMAGE_TYPES: readonly DamageElementTag[] = [
  "fire",
  "cold",
  "lightning",
];

export const ELEMENTAL_AILMENT_MECHANICS: readonly MechanicTag[] = [
  "Freeze",
  "Chill",
  "Ignite",
  "Shock",
];

export const FOCUS_TAG_TO_DAMAGE_TYPE: Readonly<
  Record<string, DamageElementTag>
> = {
  physical: "physical",
  fire: "fire",
  cold: "cold",
  lightning: "lightning",
  chaos: "chaos",
};

export const FOCUS_TAG_TO_MECHANICS: Readonly<
  Record<string, readonly MechanicTag[]>
> = {
  freeze: ["Freeze", "Chill"],
  ignite: ["Ignite"],
  shock: ["Shock"],
  bleed: ["Bleed"],
  poison: ["Poison"],
  stun: ["Stun"],
  armourbreak: ["ArmourBreak"],
  rage: ["Rage"],
  charges: ["PowerCharge", "FrenzyCharge", "EnduranceCharge"],
};

/**
 * Direct primary mechanics explicitly requested by a profile focus tag
 * (e.g. selecting `Freeze` requests `Freeze`, not `Chill`).
 */
export const EXPLICIT_FOCUS_TAG_TO_MECHANICS: Readonly<
  Record<string, readonly MechanicTag[]>
> = {
  freeze: ["Freeze"],
  chill: ["Chill"],
  ignite: ["Ignite"],
  shock: ["Shock"],
  bleed: ["Bleed"],
  poison: ["Poison"],
  stun: ["Stun"],
  armourbreak: ["ArmourBreak"],
  rage: ["Rage"],
  charges: ["PowerCharge", "FrenzyCharge", "EnduranceCharge"],
};

export const SYNERGY_MECHANICS_BY_DAMAGE_TYPE: Readonly<
  Record<DamageElementTag, readonly MechanicTag[]>
> = {
  physical: ["Bleed", "Pin", "ArmourBreak", "Stun", "Maim"],
  fire: ["Ignite"],
  cold: ["Freeze", "Chill"],
  lightning: ["Shock"],
  chaos: ["Poison"],
};

export const SUPPORT_RANKING_REASON_KINDS = [
  "provenConflict",
  "localTradeoff",
  "openCondition",
  "conditionalSynergy",
  "provenSynergy",
  "directBenefit",
] as const;
export type SupportRankingReasonKind =
  (typeof SUPPORT_RANKING_REASON_KINDS)[number];

export const SUPPORT_RANKING_REASON_CODES = [
  // provenConflict
  "noFreezeBuildup",
  "targetBlocksSelfTriggerMechanic",
  "supportBlocksTargetDamageType",
  "supportBlocksTargetOrFocusAilment",
  "supportBlocksTargetPrimedFreeze",
  "targetBlocksSpeedModification",
  // localTradeoff
  "supportBlocksTargetOwnAilmentTradeoff",
  "supportBlocksTargetPrimedFreezeTradeoff",
  "supportCutsPartOfTargetDamage",
  "supportCutsFocusDamageType",
  "cooldownLimitedAttackSpeed",
  // openCondition
  "conditionalSpeedWhileNotAtMaxRage",
  "unprovenSelfTriggerMechanic",
  "targetStateProfileGoalOnly",
  "supportBlocksUncertainTargetAilment",
  "unmetTargetStateMechanic",
  "cooldownLimitedRageGeneration",
  "farRangeOnMeleeTarget",
  "closeRangeOnRangedTarget",
  "dotSupportOnNonDotTarget",
  "usageOrCooldownCondition",
  "unknownRuntimeCondition",
  // conditionalSynergy
  "freezePrimedWithoutBuildup",
  "freezePrimedTarget",
  "freezeBuildupOnly",
  "requiresFrozenTarget",
  // provenSynergy
  "fillsMissingComboMechanic",
  "provenSelfTriggerMechanic",
  "provenTargetStateMechanic",
  "focusRageGenerationMatch",
  // directBenefit
  "directAttackSpeedForAttack",
  "directCastSpeedForSpell",
  "closeRangeDamageForMelee",
  "farRangeDamageForRanged",
  "rageGenerationOnMeleeHit",
  "directPrimaryDamageMatch",
] as const;
export type SupportRankingReasonCode =
  (typeof SUPPORT_RANKING_REASON_CODES)[number];

export type SupportConditionScope =
  | "selfTrigger"
  | "targetState"
  | "profileGoal"
  | "runtimeState"
  | "range"
  | "damageType";

export interface SupportRankingReasonTarget {
  readonly skillId: string;
  readonly skillName: LocalizedText;
  readonly targetKind: "main" | "socketed" | "secondary";
}

export interface SupportRankingReasonSourceRef {
  readonly skillId: string;
  readonly skillName: LocalizedText;
}

/** Name of a planned notable or ascendancy node. */
export interface PlannedPassiveName extends LocalizedText {
  readonly isAscendancy?: true;
}

export interface SupportRankingReason {
  readonly kind: SupportRankingReasonKind;
  readonly code: SupportRankingReasonCode;
  /** Deterministic priority (lower value = higher priority). */
  readonly priority: number;
  /** Specific skill in this slot (main or Meta-socketed) this reason refers to. */
  readonly target: SupportRankingReasonTarget;
  readonly mechanic?: MechanicTag;
  readonly conditionScope?: SupportConditionScope;
  readonly focusTag?: string;
  /**
   * Skills of the plan that can supply what the reason asks for, e.g. Freeze Buildup for a
   * primed-freeze cull, or Shock through their Lightning damage.
   */
  readonly preparationSources?: readonly SupportRankingReasonSourceRef[];
  /** Planned notables and ascendancy nodes that build on the blocked mechanic. */
  readonly passiveNotables?: readonly PlannedPassiveName[];
}

const REASON_PRIORITY_BY_CODE: Readonly<
  Record<SupportRankingReasonCode, number>
> = {
  // 0xx: provenConflict
  targetBlocksSelfTriggerMechanic: 10,
  noFreezeBuildup: 15,
  supportBlocksTargetDamageType: 20,
  supportBlocksTargetOrFocusAilment: 30,
  supportBlocksTargetPrimedFreeze: 30,
  targetBlocksSpeedModification: 40,
  // 1xx: localTradeoff & openCondition
  supportBlocksTargetOwnAilmentTradeoff: 105,
  supportBlocksTargetPrimedFreezeTradeoff: 105,
  supportCutsPartOfTargetDamage: 106,
  supportCutsFocusDamageType: 107,
  cooldownLimitedAttackSpeed: 108,
  conditionalSpeedWhileNotAtMaxRage: 110,
  unprovenSelfTriggerMechanic: 120,
  targetStateProfileGoalOnly: 130,
  supportBlocksUncertainTargetAilment: 135,
  unmetTargetStateMechanic: 140,
  cooldownLimitedRageGeneration: 145,
  farRangeOnMeleeTarget: 150,
  closeRangeOnRangedTarget: 155,
  dotSupportOnNonDotTarget: 160,
  usageOrCooldownCondition: 170,
  unknownRuntimeCondition: 180,
  // conditionalSynergy
  requiresFrozenTarget: 188,
  freezePrimedWithoutBuildup: 189,
  freezePrimedTarget: 190,
  freezeBuildupOnly: 191,
  // 2xx: provenSynergy
  fillsMissingComboMechanic: 210,
  provenSelfTriggerMechanic: 220,
  provenTargetStateMechanic: 230,
  focusRageGenerationMatch: 240,
  // 3xx: directBenefit
  directAttackSpeedForAttack: 310,
  directCastSpeedForSpell: 315,
  closeRangeDamageForMelee: 320,
  farRangeDamageForRanged: 325,
  rageGenerationOnMeleeHit: 330,
  directPrimaryDamageMatch: 350,
};

export function createSupportRankingReason(params: {
  readonly kind: SupportRankingReasonKind;
  readonly code: SupportRankingReasonCode;
  readonly target: SupportRankingReasonTarget;
  readonly mechanic?: MechanicTag;
  readonly conditionScope?: SupportConditionScope;
  readonly focusTag?: string;
  readonly preparationSources?: readonly SupportRankingReasonSourceRef[];
  readonly passiveNotables?: readonly PlannedPassiveName[];
}): SupportRankingReason {
  return {
    kind: params.kind,
    code: params.code,
    priority: REASON_PRIORITY_BY_CODE[params.code],
    target: params.target,
    ...(params.mechanic !== undefined ? { mechanic: params.mechanic } : {}),
    ...(params.conditionScope !== undefined
      ? { conditionScope: params.conditionScope }
      : {}),
    ...(params.focusTag !== undefined ? { focusTag: params.focusTag } : {}),
    ...(params.preparationSources && params.preparationSources.length > 0
      ? { preparationSources: params.preparationSources }
      : {}),
    ...(params.passiveNotables && params.passiveNotables.length > 0
      ? { passiveNotables: params.passiveNotables }
      : {}),
  };
}

export const GENERIC_SUPPORT_RANKING_REASON_CODES = [
  "usageOrCooldownCondition",
  "unknownRuntimeCondition",
] as const;
export type GenericSupportRankingReasonCode =
  (typeof GENERIC_SUPPORT_RANKING_REASON_CODES)[number];

export function isGenericRankingReasonCode(
  code: SupportRankingReasonCode,
): code is GenericSupportRankingReasonCode {
  return (
    code === "usageOrCooldownCondition" ||
    code === "unknownRuntimeCondition"
  );
}

export function isGenericRankingReason(
  reason: Pick<SupportRankingReason, "code">,
): boolean {
  return isGenericRankingReasonCode(reason.code);
}

/**
 * Selects the highest-priority specific, grounded ranking reason for display,
 * skipping generic unspecific placeholders (`usageOrCooldownCondition`,
 * `unknownRuntimeCondition`).
 */
export function selectPrimaryDisplayRankingReason(
  reasons: readonly SupportRankingReason[],
): SupportRankingReason | undefined {
  return reasons.find((reason) => !isGenericRankingReason(reason));
}

export function sortAndDeduplicateRankingReasons(
  reasons: readonly SupportRankingReason[],
): readonly SupportRankingReason[] {
  const seen = new Set<string>();
  const unique: SupportRankingReason[] = [];
  for (const reason of reasons) {
    const key = [
      reason.kind,
      reason.code,
      reason.target.skillId,
      reason.target.targetKind,
      reason.mechanic ?? "",
      reason.conditionScope ?? "",
      reason.focusTag ?? "",
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(reason);
  }

  return unique.sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    const codeCmp = a.code.localeCompare(b.code, "en");
    if (codeCmp !== 0) return codeCmp;
    const mechCmp = (a.mechanic ?? "").localeCompare(b.mechanic ?? "", "en");
    if (mechCmp !== 0) return mechCmp;
    return a.target.skillId.localeCompare(b.target.skillId, "en");
  });
}

export interface TargetSkillProfile {
  readonly skill: SkillDefinition;
  readonly targetKind: "main" | "socketed" | "secondary";
  readonly targetRef: SupportRankingReasonTarget;
  readonly rangedClassification: RangedAttackClassification;
  readonly isPrimaryAttack: boolean;
  readonly isPrimaryMelee: boolean;
  readonly isPurePrimaryMelee: boolean;
  readonly isPrimaryRanged: boolean;
  readonly isHybridMeleeRanged: boolean;
  /** Where the skill hits enemies. `undefined` if that can be near and far. */
  readonly reach: "near" | "far" | undefined;
  readonly isPrimarySpell: boolean;
  readonly isPurePrimarySpell: boolean;
  readonly isPrimaryStrike: boolean;
  readonly isPrimaryHit: boolean;
  readonly hasPhysicalHit: boolean;
  readonly hasKnockback: boolean;
  readonly isPrimaryDoT: boolean;
  readonly isMinionOrTotem: boolean;
  readonly hasOwnCooldown: boolean;
  readonly primaryDamageTypes: ReadonlySet<DamageElementTag>;
  readonly secondaryDamageTypes: ReadonlySet<DamageElementTag>;
  readonly allDamageTypes: ReadonlySet<DamageElementTag>;
  /**
   * Parts of the skill's damage by type after its own conversion, adding up to
   * 1, e.g. 0.8 cold and 0.2 physical for Lunar Assault. Empty if unknown.
   */
  readonly damageShares: ReadonlyMap<DamageElementTag, number>;
  /** The shares come from conversion values instead of the skill's types. */
  readonly hasKnownConversion: boolean;
  readonly hasPrimaryElementalDamage: boolean;
  readonly hasAnyElementalDamage: boolean;
  readonly blockedMechanics: ReadonlySet<MechanicTag>;
  readonly contradictoryMechanics: ReadonlySet<MechanicTag>;
  readonly hasMissingSkillData: boolean;
  readonly blocksAttackSpeedMod: boolean;
  readonly blocksCastSpeedMod: boolean;
  readonly freezeBuildup: "none" | "possible" | "unknown";
  readonly freezesPrimed: boolean;
  /**
   * The skill Heavy Stuns enemies that are Primed for Stun. Boneshatter and Wing
   * Blast do so although they build up no stun themselves (`cannot_heavy_stun`).
   */
  readonly heavyStunsPrimed: boolean;
  readonly empowersOnFrozenHit: boolean;
  readonly selfProduces: ReadonlySet<MechanicTag>;
  readonly skillMechanics: ReadonlySet<MechanicTag>;
}

export type TargetOwnMechanicCapability =
  | { readonly status: "alreadyBlocked" }
  | { readonly status: "proven"; readonly primedOnly?: true }
  | { readonly status: "uncertain"; readonly reason: "contradictory" | "missingData" | "unprovenHitElement" }
  | { readonly status: "none" };

const ELEMENTAL_AILMENT_REQUIRED_DAMAGE: Readonly<
  Partial<Record<MechanicTag, DamageElementTag>>
> = {
  Freeze: "cold",
  Chill: "cold",
  Ignite: "fire",
  Shock: "lightning",
};

/**
 * Assesses what a single target skill can actually inflict for `mechanic` on
 * its own BEFORE socketing the candidate support, strictly from structured
 * skill/part data and other active-variant supports.
 */
export function assessTargetOwnMechanicCapability(
  target: TargetSkillProfile,
  mechanic: MechanicTag,
): TargetOwnMechanicCapability {
  if (target.contradictoryMechanics.has(mechanic)) {
    return { status: "uncertain", reason: "contradictory" };
  }
  if (target.hasMissingSkillData) {
    return { status: "uncertain", reason: "missingData" };
  }
  if (target.blockedMechanics.has(mechanic)) {
    return { status: "alreadyBlocked" };
  }
  if (
    mechanic === "Freeze" &&
    target.freezeBuildup === "none" &&
    !target.freezesPrimed
  ) {
    return { status: "alreadyBlocked" };
  }
  if (target.selfProduces.has(mechanic)) {
    if (
      mechanic === "Freeze" &&
      target.freezesPrimed &&
      target.freezeBuildup === "none"
    ) {
      return { status: "proven", primedOnly: true };
    }
    return { status: "proven" };
  }

  const requiredElement = ELEMENTAL_AILMENT_REQUIRED_DAMAGE[mechanic];
  if (
    requiredElement !== undefined &&
    target.isPrimaryHit &&
    target.allDamageTypes.has(requiredElement)
  ) {
    if (mechanic !== "Freeze" || target.freezeBuildup === "unknown") {
      return { status: "uncertain", reason: "unprovenHitElement" };
    }
  }

  return { status: "none" };
}

/**
 * True if the hits of the skill can cause the ailment, although its data does not name it. By the
 * in-game keywords "Shock", "Ignite", "Chill" and "Freeze", the damage type is enough.
 */
export function hitCanInflict(target: TargetSkillProfile, mechanic: MechanicTag): boolean {
  if (target.targetKind === "secondary") return secondaryHitCanInflict(target, mechanic);
  const capability = assessTargetOwnMechanicCapability(target, mechanic);
  return capability.status === "uncertain" && capability.reason === "unprovenHitElement";
}

/**
 * True if a secondary skill hits with the damage that inflicts `mechanic`. The
 * data lists no ailments for secondary skills, but by the in-game keywords
 * "Chill" and "Freeze" such hits can cause them by default.
 */
export function secondaryHitCanInflict(
  target: TargetSkillProfile,
  mechanic: MechanicTag,
): boolean {
  const element = ELEMENTAL_AILMENT_REQUIRED_DAMAGE[mechanic];
  return (
    target.targetKind === "secondary" &&
    target.isPrimaryHit &&
    // The tags belong to the whole gem, the skill types only to this skill.
    target.skill.skillTypes.some((type) => type.toLowerCase() === element)
  );
}

export function addDamageTypeFromStatRestriction(
  statId: string,
  target: Set<DamageElementTag>,
): void {
  // "Rapid fire" is a mechanic, and a speed stat may only name the damage type.
  const lower = statId.toLowerCase().replaceAll("rapid_fire", "");
  if (/damage_(?:attack|cast)_speed/.test(lower)) return;
  if (/elemental_damage/.test(lower)) {
    target.add("fire");
    target.add("cold");
    target.add("lightning");
    return;
  }
  if (/physical_damage/.test(lower)) target.add("physical");
  if (/chaos_damage/.test(lower)) target.add("chaos");
  if (/fire/.test(lower) && /damage/.test(lower)) target.add("fire");
  if (/cold/.test(lower) && /damage/.test(lower)) target.add("cold");
  if (/lightning/.test(lower) && /damage/.test(lower)) target.add("lightning");
}

/** Everything that `addBlockedMechanicsFromStat` can find. */
export const PREVENTABLE_MECHANICS: ReadonlySet<MechanicTag> = new Set<MechanicTag>([
  ...ELEMENTAL_AILMENT_MECHANICS,
  "ArmourBreak",
  "Bleed",
  "Blind",
  "EnduranceCharge",
  "FrenzyCharge",
  "Maim",
  "Parried",
  "Pin",
  "Poison",
  "PowerCharge",
  "Rage",
  "Stun",
]);

export function addBlockedMechanicsFromStat(
  statId: string,
  target: Set<MechanicTag>,
): void {
  const lower = statId.toLowerCase();
  if (
    /cannot_inflict_elemental_ailments|never_inflict_elemental_ailments/.test(
      lower,
    )
  ) {
    for (const mechanic of ELEMENTAL_AILMENT_MECHANICS) {
      target.add(mechanic);
    }
    return;
  }
  if (/never_freeze_shock_ignite/.test(lower)) {
    target.add("Freeze");
    target.add("Shock");
    target.add("Ignite");
    return;
  }
  if (/never_freeze_or_chill/.test(lower)) {
    target.add("Freeze");
    target.add("Chill");
    return;
  }
  if (/(never|cannot)_freeze/.test(lower)) target.add("Freeze");
  if (/(never|cannot)_chill/.test(lower)) target.add("Chill");
  if (/(never|cannot)_ignite/.test(lower)) target.add("Ignite");
  if (/(never|cannot)_shock/.test(lower)) target.add("Shock");
  if (/(never|cannot)_(cause_|inflict_)?bleed/.test(lower)) target.add("Bleed");
  if (/(never|cannot)_(inflict_)?poison/.test(lower)) target.add("Poison");
  if (/(never|cannot)_(cause_|inflict_)?(heavy_)?stun|pin_instead_of_stun/.test(lower)) {
    target.add("Stun");
  }
  if (/(never|cannot)_break_armour/.test(lower)) target.add("ArmourBreak");
  if (/(never|cannot)_inflict_blind/.test(lower)) target.add("Blind");
  if (/(never|cannot)_pin/.test(lower)) target.add("Pin");
  if (/(never|cannot)_inflict_maim/.test(lower)) target.add("Maim");
  if (/(never|cannot)_apply_parried/.test(lower)) target.add("Parried");
  if (/(never|cannot)_gain_rage/.test(lower)) target.add("Rage");
  if (/cannot_generate_frenzy_charges/.test(lower)) target.add("FrenzyCharge");
  if (/cannot_generate_power_charges/.test(lower)) target.add("PowerCharge");
  if (/cannot_generate_endurance_charges/.test(lower)) target.add("EnduranceCharge");
}

const DAMAGE_SKILL_TYPE_TO_TAG: Readonly<Record<string, DamageElementTag>> = {
  Physical: "physical",
  Fire: "fire",
  Cold: "cold",
  Lightning: "lightning",
  Chaos: "chaos",
};

const INHERENT_GAIN_STAT_RE =
  /^active_skill_base_(all|physical|fire|cold|lightning|chaos)_damage_%_to_gain_as_(physical|fire|cold|lightning|chaos)$/;

/** Crossbow ammunition only loads the shot, which carries the damage values. */
function getDamagingEffect(skill: SkillDefinition): SkillDefinition | SecondarySkillDefinition {
  const shot = skill.skillTypes.includes("CrossbowAmmoSkill")
    ? skill.secondarySkills?.[0]
    : undefined;
  return shot ?? skill;
}

/**
 * Splits the skill's damage by type from its own conversion and "gain as"
 * values. `undefined` without a conversion, or if it does not explain every
 * element of the skill, e.g. when each form of the skill converts differently.
 */
function readConvertedDamageShares(
  skill: SkillDefinition,
): ReadonlyMap<DamageElementTag, number> | undefined {
  const { constantStats, skillTypes } = getDamagingEffect(skill);
  const conversion = readSkillConversions({ ...skill, constantStats }).find(
    ({ from }) => from === "Physical",
  );
  if (!conversion) return undefined;

  const amounts = new Map<DamageElementTag, number>();
  const add = (type: DamageElementTag | undefined, amount: number) => {
    if (type && amount > 0) amounts.set(type, (amounts.get(type) ?? 0) + amount);
  };
  add("physical", conversion.remainingPercent / 100);
  for (const { to, percent } of conversion.targets) {
    add(DAMAGE_SKILL_TYPE_TO_TAG[to], percent / 100);
  }
  const converted = new Map(amounts);
  for (const { id, value } of constantStats) {
    const match = INHERENT_GAIN_STAT_RE.exec(id);
    if (!match) continue;
    const source =
      match[1] === "all" ? 1 : (converted.get(match[1] as DamageElementTag) ?? 0);
    add(match[2] as DamageElementTag, (source * value) / 100);
  }
  const isIncomplete = skillTypes.some((skillType) => {
    const type = DAMAGE_SKILL_TYPE_TO_TAG[skillType];
    return type !== undefined && type !== "physical" && !amounts.has(type);
  });
  if (isIncomplete) return undefined;

  const total = [...amounts.values()].reduce((sum, amount) => sum + amount, 0);
  return new Map([...amounts].map(([type, amount]) => [type, amount / total]));
}

const OWN_WEAPON_DAMAGE_STAT_RE =
  /^(?:main|off)_hand_weapon_minimum_(physical|fire|cold|lightning|chaos)_damage$/;

/**
 * True if an attack without a "physical" tag still hits with the physical
 * damage of the weapon, e.g. Maul or the strike of Viper Strike. Attacks only
 * name a damage type if they convert to it, gain it or inflict its ailment.
 */
function hitsWithPhysicalWeaponDamage(skill: SkillDefinition): boolean {
  const { stats, constantStats, skillTypes, skillParts } = getDamagingEffect(skill);

  // Such base damage replaces that of the weapon, e.g. for Explosive Concoction.
  const ownDamageTypes = stats.flatMap(
    (id) => OWN_WEAPON_DAMAGE_STAT_RE.exec(id)?.[1] ?? [],
  );
  if (ownDamageTypes.length > 0) return ownDamageTypes.includes("physical");
  if (skillTypes.includes("NonWeaponAttack")) return false;
  // Grenades and traps only count with a known conversion that leaves some of it (#379).
  if (skill.tags.includes("grenade") || skill.tags.includes("trap")) return false;

  if (!skillParts?.length) {
    const conversion = readSkillConversions({ ...skill, constantStats }).find(
      ({ from }) => from === "Physical",
    );
    return !stats.includes("base_deal_no_damage") && conversion?.remainingPercent !== 0;
  }
  return skillParts.some(
    ({ dealsHitDamage, physicalConversion = [] }) =>
      dealsHitDamage &&
      physicalConversion.reduce((sum, { percent }) => sum + percent, 0) < 100,
  );
}

/** Shares for skills without conversion values: every named type counts the same. */
function estimateDamageShares(
  primaryDamageTypes: ReadonlySet<DamageElementTag>,
  isPrimaryAttack: boolean,
): ReadonlyMap<DamageElementTag, number> {
  if (primaryDamageTypes.size > 0) {
    const share = 1 / primaryDamageTypes.size;
    return new Map([...primaryDamageTypes].map((type) => [type, share]));
  }
  // Attacks start from weapon damage, which is physical in the data.
  return new Map(isPrimaryAttack ? [["physical", 1]] : []);
}

/** A secondary skill in the shape of a skill, so the same rules can score it. */
export function toStandaloneSkill(
  skill: SkillDefinition,
  secondary: SecondarySkillDefinition,
): SkillDefinition {
  const {
    secondarySkills: _secondarySkills,
    skillParts: _skillParts,
    coreEffects: _coreEffects,
    castTime: _castTime,
    ...gem
  } = skill;
  return {
    ...gem,
    grantedEffectId: secondary.effectId,
    localizedName: secondary.localizedName ?? skill.localizedName,
    skillTypes: secondary.skillTypes,
    constantStats: secondary.constantStats,
    stats: secondary.stats,
    ...(secondary.skillParts ? { skillParts: secondary.skillParts } : {}),
    produces: [],
    consumes: [],
  };
}

/** Distances in the data count 10 units per metre. Longshot starts to work beyond 3.5 metres. */
const MELEE_REACH_LIMIT = 35;
const REACH_STAT_IDS: ReadonlySet<string> = new Set([
  "active_skill_base_area_of_effect_radius",
  "attack_maximum_action_distance_+",
  "cascade_attack_base_total_distance",
]);
/** Hits that the data gives no distance for, e.g. the anvil of Molten Forge or the wave of Sunder. */
const FAR_MELEE_TEXT_RE = /from the sky|slam your target|\bhurl\b|\bfissures?\b/i;

/**
 * True if a skill with the type "Melee" also hits distant enemies. Strikes and
 * movement skills take the player to the enemy, however far they dash.
 */
function hitsBeyondMelee({ skillTypes, constantStats, description }: SkillDefinition): boolean {
  if (skillTypes.includes("Strike") || skillTypes.includes("Travel")) return false;
  return (
    constantStats.some(({ id, value }) => REACH_STAT_IDS.has(id) && value > MELEE_REACH_LIMIT) ||
    FAR_MELEE_TEXT_RE.test(description ?? "")
  );
}

/**
 * Derives an objective primary execution & damage profile for a single target
 * skill (never mixing unrelated skills from a Meta slot and never inspecting
 * gem names, IDs, or curated text).
 */
export function buildTargetSkillProfile(
  skill: SkillDefinition,
  targetKind: "main" | "socketed" | "secondary",
  socketedSupportsForTarget: readonly SupportDefinition[] = [],
): TargetSkillProfile {
  const rangedClassification = classifyRangedAttackSkill(skill);
  const skillTypeSet = new Set(skill.skillTypes);
  const tagSetLower = new Set(skill.tags.map((tag) => tag.toLowerCase()));
  const hasPrimarySkillTypes = skill.skillTypes.length > 0;

  const isPrimaryAttack =
    skillTypeSet.has("Attack") ||
    (!hasPrimarySkillTypes && skill.gemType === "Attack");
  const isPrimaryMelee =
    skillTypeSet.has("Melee") ||
    (!hasPrimarySkillTypes &&
      tagSetLower.has("melee") &&
      !rangedClassification.isRangedAttack);
  const isPurePrimaryMelee =
    isPrimaryMelee && !rangedClassification.isRangedAttack;
  const isPrimaryRanged = rangedClassification.kind === "primary";
  const isHybridMeleeRanged = rangedClassification.kind === "hybrid";
  const reach = isPurePrimaryMelee
    ? hitsBeyondMelee(skill) ? undefined : "near"
    // Whirling Blades dashes through the enemies before it throws its knives.
    : isPrimaryRanged && !skill.constantStats.some(({ id }) => id === "base_melee_dash_range")
      ? "far"
      : undefined;
  const isPrimarySpell =
    skillTypeSet.has("Spell") ||
    (!hasPrimarySkillTypes && skill.gemType === "Spell");
  const isPurePrimarySpell = isPrimarySpell && !isPrimaryAttack;
  const isPrimaryStrike = skillTypeSet.has("Strike");
  const isPrimaryHit = skillTypeSet.has("Hit") || isPrimaryAttack;
  const isPrimaryDoT =
    skillTypeSet.has("DamageOverTime") ||
    skillTypeSet.has("DegenerationOnlySpellDamage");
  const isMinionOrTotem =
    skillTypeSet.has("CreatesMinion") ||
    skillTypeSet.has("SummonsTotem") ||
    skill.gemType === "Minion" ||
    skill.gemType === "Totem" ||
    tagSetLower.has("minion") ||
    tagSetLower.has("totem");
  const hasOwnCooldown = skillTypeSet.has("Cooldown");

  const primaryDamageTypes = new Set<DamageElementTag>();
  const secondaryDamageTypes = new Set<DamageElementTag>();

  for (const [skillType, dmgTag] of Object.entries(DAMAGE_SKILL_TYPE_TO_TAG)) {
    if (skillTypeSet.has(skillType)) {
      primaryDamageTypes.add(dmgTag);
    }
  }

  for (const stat of skill.constantStats) {
    if (stat.value <= 0) continue;
    const lower = stat.id.toLowerCase();
    for (const dmgTag of ALL_DAMAGE_TYPES) {
      if (
        lower.includes(`_to_convert_to_${dmgTag}`) ||
        (!lower.includes("_to_convert_to_") &&
          lower.includes(`base_${dmgTag}_damage`))
      ) {
        primaryDamageTypes.add(dmgTag);
      }
    }
  }

  const isCrossbowAmmo =
    skillTypeSet.has("CrossbowAmmoSkill") || skillTypeSet.has("CrossbowSkill");
  // When a primary Attack+Hit skill has NO elemental/damage skillType in its
  // primary `skillTypes`, no conversion in `constantStats`, is not a Crossbow
  // ammo wrapper, and carries the `trigger` tag, damage tags appearing solely in
  // aggregated `tags` belong to secondary triggered sub-effects (e.g. Shred's
  // Cold Ice Fragments) rather than the primary melee strike.
  const hasSecondaryTriggeredSubEffectTags =
    hasPrimarySkillTypes &&
    isPrimaryAttack &&
    isPrimaryHit &&
    !isCrossbowAmmo &&
    primaryDamageTypes.size === 0 &&
    tagSetLower.has("trigger");

  for (const dmgTag of ALL_DAMAGE_TYPES) {
    if (!tagSetLower.has(dmgTag) || primaryDamageTypes.has(dmgTag)) {
      continue;
    }
    if (hasSecondaryTriggeredSubEffectTags) {
      secondaryDamageTypes.add(dmgTag);
    } else {
      primaryDamageTypes.add(dmgTag);
    }
  }

  const allDamageTypes = new Set<DamageElementTag>([
    ...primaryDamageTypes,
    ...secondaryDamageTypes,
  ]);
  const hasPrimaryElementalDamage = ELEMENTAL_DAMAGE_TYPES.some((dmg) =>
    primaryDamageTypes.has(dmg),
  );
  const hasAnyElementalDamage = ELEMENTAL_DAMAGE_TYPES.some((dmg) =>
    allDamageTypes.has(dmg),
  );

  const hasMissingSkillData =
    skill.skillTypes.length === 0 &&
    skill.stats.length === 0 &&
    skill.constantStats.length === 0 &&
    (!skill.skillParts || skill.skillParts.length === 0);

  const blockedMechanics = new Set<MechanicTag>();
  const contradictoryMechanics = new Set<MechanicTag>();
  let blocksAttackSpeedMod = false;
  let blocksCastSpeedMod = false;
  for (const statId of skill.stats) {
    const lower = statId.toLowerCase();
    if (/attack_speed_cannot_be_modified/.test(lower)) {
      blocksAttackSpeedMod = true;
    }
    if (/spell_cast_time_cannot_be_modified/.test(lower)) {
      blocksCastSpeedMod = true;
    }
  }

  const physicalConversion = readSkillConversions(skill).find(
    (conversion) => conversion.from === "Physical",
  );
  const hasPhysicalHit =
    isPrimaryHit &&
    (physicalConversion
      ? physicalConversion.remainingPercent > 0
      : primaryDamageTypes.has("physical") ||
        (isPrimaryAttack && hitsWithPhysicalWeaponDamage(skill)));
  const convertedShares = readConvertedDamageShares(skill);

  const socketedBlockedMechanics = new Set<MechanicTag>();
  for (const support of socketedSupportsForTarget) {
    for (const stat of support.stats) {
      addBlockedMechanicsFromStat(stat, socketedBlockedMechanics);
    }
  }

  const multiplier = "active_skill_hit_damage_freeze_multiplier_+%_final";
  let freezeBuildup: "none" | "possible" | "unknown";
  let freezesPrimed: boolean;
  const selfProduces = new Set<MechanicTag>();

  if (skill.skillParts && skill.skillParts.length > 0) {
    const parts = skill.skillParts;
    const topLevelBlocked = new Set<MechanicTag>();
    for (const statId of skill.stats) {
      addBlockedMechanicsFromStat(statId, topLevelBlocked);
    }
    const part0Blocked = new Set<MechanicTag>(parts[0]?.blockedMechanics ?? []);
    const candidateBlocked = new Set<MechanicTag>();
    for (const part of parts) {
      const partBlocked = new Set<MechanicTag>(part.blockedMechanics ?? []);
      const partProduces = new Set<MechanicTag>(part.produces ?? []);
      for (const m of partBlocked) {
        candidateBlocked.add(m);
        if (
          partProduces.has(m) ||
          (m === "Freeze" &&
            (part.freezeBuildup === "possible" || part.freezesPrimed === true))
        ) {
          contradictoryMechanics.add(m);
        }
      }
    }

    for (const m of candidateBlocked) {
      if (contradictoryMechanics.has(m)) continue;
      const relevantParts = parts.filter(
        (part) =>
          part.dealsHitDamage ||
          part.produces?.includes(m) ||
          part.blockedMechanics?.includes(m),
      );
      if (
        relevantParts.length > 0 &&
        relevantParts.every((part) => part.blockedMechanics?.includes(m))
      ) {
        blockedMechanics.add(m);
      }
    }
    // Preserve explicit top-level `skill.stats` blocks that do not come from `parts[0]`
    // (e.g. direct overrides in tests or skill-wide flags).
    for (const m of topLevelBlocked) {
      if (!part0Blocked.has(m) && !contradictoryMechanics.has(m)) {
        blockedMechanics.add(m);
      }
    }
    for (const m of socketedBlockedMechanics) {
      blockedMechanics.add(m);
    }

    const freezeParts = parts.filter(
      (part) =>
        part.dealsHitDamage ||
        part.freezeBuildup !== undefined ||
        part.freezesPrimed === true ||
        part.blockedMechanics?.includes("Freeze"),
    );
    if (socketedBlockedMechanics.has("Freeze")) {
      freezeBuildup = "none";
      freezesPrimed = false;
    } else if (contradictoryMechanics.has("Freeze")) {
      freezeBuildup = "unknown";
      freezesPrimed = false;
    } else {
      const hasUnblockedFreezeBuildup = freezeParts.some(
        (part) =>
          part.freezeBuildup === "possible" &&
          !part.blockedMechanics?.includes("Freeze"),
      );
      const allFreezePartsHaveNoBuildup =
        freezeParts.length > 0 &&
        freezeParts.every(
          (part) =>
            part.blockedMechanics?.includes("Freeze") ||
            part.freezeBuildup === "none",
        );
      freezeBuildup = hasUnblockedFreezeBuildup
        ? "possible"
        : allFreezePartsHaveNoBuildup
          ? "none"
          : "unknown";
      freezesPrimed = parts.some(
        (part) =>
          part.freezesPrimed === true &&
          !part.blockedMechanics?.includes("Freeze"),
      );
    }

    for (const mechanic of skill.produces) {
      if (
        !blockedMechanics.has(mechanic) &&
        !contradictoryMechanics.has(mechanic)
      ) {
        selfProduces.add(mechanic);
      }
    }
    for (const part of parts) {
      for (const mechanic of part.produces ?? []) {
        if (
          !part.blockedMechanics?.includes(mechanic) &&
          !socketedBlockedMechanics.has(mechanic) &&
          !contradictoryMechanics.has(mechanic)
        ) {
          selfProduces.add(mechanic);
        }
      }
    }
  } else {
    const skillBlocked = new Set<MechanicTag>();
    for (const statId of skill.stats) {
      addBlockedMechanicsFromStat(statId, skillBlocked);
    }
    const fixed = skill.constantStats.find((stat) => stat.id === multiplier);
    const hasPositiveFreezeBuildup =
      skill.stats.includes(multiplier) || (fixed !== undefined && fixed.value > 0);
    const hasCull = skill.stats.includes("has_freeze_cull");
    if (skillBlocked.has("Freeze") && (hasPositiveFreezeBuildup || hasCull)) {
      contradictoryMechanics.add("Freeze");
    }
    for (const m of skillBlocked) {
      if (!contradictoryMechanics.has(m)) {
        blockedMechanics.add(m);
      }
    }
    for (const m of socketedBlockedMechanics) {
      blockedMechanics.add(m);
    }
    // A cull can freeze a primed enemy even with zero buildup. A prohibition
    // on freezing (including one from a socketed support) overrides both.
    freezeBuildup =
      socketedBlockedMechanics.has("Freeze")
        ? "none"
        : contradictoryMechanics.has("Freeze")
          ? "unknown"
          : blockedMechanics.has("Freeze") || (fixed && fixed.value <= -100)
            ? "none"
            : hasPositiveFreezeBuildup
              ? "possible"
              : "unknown";
    freezesPrimed =
      !blockedMechanics.has("Freeze") &&
      !contradictoryMechanics.has("Freeze") &&
      hasCull;

    for (const mechanic of skill.produces) {
      if (
        !blockedMechanics.has(mechanic) &&
        !contradictoryMechanics.has(mechanic)
      ) {
        selfProduces.add(mechanic);
      }
    }
  }

  for (const support of socketedSupportsForTarget) {
    for (const mechanic of support.addsProduces) {
      // A stage's own partial break cannot prove its full-break trigger.
      if (mechanic === "ArmourBreak" && support.triggerMechanics?.includes(mechanic)) continue;
      if (!blockedMechanics.has(mechanic) && !contradictoryMechanics.has(mechanic)) {
        selfProduces.add(mechanic);
      }
    }
  }

  if (
    !contradictoryMechanics.has("Freeze") &&
    (freezesPrimed || freezeBuildup === "possible")
  ) {
    selfProduces.add("Freeze");
  } else {
    selfProduces.delete("Freeze");
  }

  const skillMechanics = new Set<MechanicTag>([
    ...selfProduces,
    ...skill.consumes,
  ]);

  return {
    skill,
    targetKind,
    targetRef: {
      skillId: skill.id,
      skillName: skill.localizedName,
      targetKind,
    },
    rangedClassification,
    isPrimaryAttack,
    isPrimaryMelee,
    isPurePrimaryMelee,
    isPrimaryRanged,
    isHybridMeleeRanged,
    reach,
    isPrimarySpell,
    isPurePrimarySpell,
    isPrimaryStrike,
    isPrimaryHit,
    hasPhysicalHit,
    hasKnockback: skill.stats.includes("global_knockback"),
    isPrimaryDoT,
    isMinionOrTotem,
    hasOwnCooldown,
    primaryDamageTypes,
    secondaryDamageTypes,
    allDamageTypes,
    damageShares:
      convertedShares ?? estimateDamageShares(primaryDamageTypes, isPrimaryAttack),
    hasKnownConversion: convertedShares !== undefined,
    hasPrimaryElementalDamage,
    hasAnyElementalDamage,
    blockedMechanics,
    contradictoryMechanics,
    hasMissingSkillData,
    blocksAttackSpeedMod,
    blocksCastSpeedMod,
    freezeBuildup,
    freezesPrimed,
    heavyStunsPrimed:
      skill.stats.includes("crushing_blow") && !socketedBlockedMechanics.has("Stun"),
    empowersOnFrozenHit: skill.stats.includes("wolf_warcry_apply_effect_on_freeze"),
    selfProduces,
    skillMechanics,
  };
}

export interface SupportRankingSignals {
  readonly damageTypes: ReadonlySet<DamageElementTag>;
  readonly isElementalUniversal: boolean;
  readonly mechanics: ReadonlySet<MechanicTag>;
  readonly explicitConsumes: ReadonlySet<MechanicTag>;
  /**
   * Mechanics the supported skill ITSELF must inflict/trigger for the support
   * effect to activate (e.g. Ice Bite's "Freezing a target with Supported Skills").
   */
  readonly selfTriggerMechanics: ReadonlySet<MechanicTag>;
  /**
   * Mechanics whose buildup/duration on the supported skill is enhanced
   * (conflicts if the skill explicitly blocks that mechanic, e.g. `never_freeze`).
   */
  readonly selfScalingMechanics: ReadonlySet<MechanicTag>;
  /**
   * Target-state or external-resource prerequisites (e.g. Biting Frost consuming
   * Freeze on Frozen targets, Blindside against Blinded targets, Rageforged
   * consuming Rage). Can be satisfied by an external producer in the build.
   */
  readonly targetStateMechanics: ReadonlySet<MechanicTag>;
  readonly blockedDamageTypes: ReadonlySet<DamageElementTag>;
  readonly blockedMechanics: ReadonlySet<MechanicTag>;
  readonly playstyleTokens: ReadonlySet<string>;
  readonly speedProfile: SupportSpeedEffectProfile;
  readonly hasRageGeneration: boolean;
  readonly hasDirectMeleeHitRageGeneration: boolean;
  readonly hasCloseRangeDamage: boolean;
  readonly hasFarRangeDamage: boolean;
  readonly isDoTOnlySupport: boolean;
  readonly hasUsageConditionDrawback: boolean;
  readonly hasAddedCooldownDrawback: boolean;
  readonly hasUnknownRuntimeCondition: boolean;
  readonly requiresMinionCondition: boolean;
  readonly requiresChargeHeldCondition: boolean;
}

const UNKNOWN_RUNTIME_STAT_RE =
  /(?:vs_enemies_on_low_life|while_on_low_life|vs_enemies_on_full_life|crystalshatter|per_mana_flask_charge_consumed|if_current_poise_is_nonzero|after_thorns_trigger|per_different_elemental_skill_used|with_momentum|per_second_up_to|if_surrounded|if_empowered|darkness_consumed)/i;

const UNKNOWN_RUNTIME_DESC_RE =
  /\b(?:on low life|on full life|when you destroy ice crystals|mana flask charge|while you have heavy stun buildup|after you retaliate with thorns|if you are surrounded|if you move a sufficient distance|reset if you dodge roll|for each elemental type of skills used|when supported attacks are empowered|when consuming darkness)\b/i;

export function analyzeSupportRankingSignals(
  support: SupportDefinition,
): SupportRankingSignals {
  const damageTypes = new Set<DamageElementTag>();
  const mechanics = new Set<MechanicTag>();
  const explicitConsumes = new Set<MechanicTag>(support.addsConsumes);
  const selfTriggerMechanics = new Set<MechanicTag>();
  const selfScalingMechanics = new Set<MechanicTag>();
  const targetStateMechanics = new Set<MechanicTag>();
  const blockedDamageTypes = new Set<DamageElementTag>();
  const blockedMechanics = new Set<MechanicTag>();
  const playstyleTokens = new Set<string>();

  const tagSetLower = new Set(support.tags.map((tag) => tag.toLowerCase()));
  for (const tag of tagSetLower) {
    playstyleTokens.add(tag);
  }

  for (const dmgType of ALL_DAMAGE_TYPES) {
    if (tagSetLower.has(dmgType)) {
      damageTypes.add(dmgType);
    }
  }

  for (const mechanic of support.addsProduces) {
    mechanics.add(mechanic);
  }
  for (const mechanic of support.addsConsumes) {
    mechanics.add(mechanic);
  }
  for (const mechanic of support.triggerMechanics ?? []) {
    mechanics.add(mechanic);
  }

  for (const statId of support.stats) {
    const lower = statId.toLowerCase();
    if (/deal_no_.*damage/.test(lower)) {
      addDamageTypeFromStatRestriction(lower, blockedDamageTypes);
    }
    addBlockedMechanicsFromStat(lower, blockedMechanics);
  }
  for (const { id, value } of support.constantStats) {
    if (value < 0 && /damage/.test(id.toLowerCase())) {
      addDamageTypeFromStatRestriction(id, blockedDamageTypes);
    }
  }
  for (const drawback of support.drawbacks) {
    if (drawback.statId) {
      if (
        drawback.kind === "cannotDealDamageType" ||
        drawback.kind === "lessDamage"
      ) {
        addDamageTypeFromStatRestriction(drawback.statId, blockedDamageTypes);
      }
      if (drawback.kind === "cannotInflictAilment") {
        addBlockedMechanicsFromStat(drawback.statId, blockedMechanics);
      }
    }
  }

  const hasAllThreeElements =
    damageTypes.has("cold") &&
    damageTypes.has("fire") &&
    damageTypes.has("lightning");
  const blocksAllElemental =
    blockedDamageTypes.has("cold") &&
    blockedDamageTypes.has("fire") &&
    blockedDamageTypes.has("lightning");

  let positiveElementalStat = false;
  for (const { id, value } of support.constantStats) {
    const lower = id.toLowerCase();
    if (
      value > 0 &&
      /(elemental_damage|penetrate_elemental_resistances|elemental_penetration|elemental_ailment)/.test(
        lower,
      )
    ) {
      positiveElementalStat = true;
    }
  }
  for (const statId of support.stats) {
    const lower = statId.toLowerCase();
    if (
      /ignore_enemy_elemental_resistance|elemental_damage/.test(lower) &&
      !/deal_no_|cannot_|never_/.test(lower)
    ) {
      positiveElementalStat = true;
    }
  }

  const desc = support.description;
  const allStatIds = [
    ...support.constantStats.map((entry) => entry.id.toLowerCase()),
    ...support.stats.map((entry) => entry.toLowerCase()),
  ];
  const positiveStatIds = [
    ...support.constantStats
      .filter((entry) => entry.value > 0)
      .map((entry) => entry.id.toLowerCase()),
    ...support.stats
      .map((entry) => entry.toLowerCase())
      .filter((entry) => !/^(never|cannot)_/.test(entry)),
  ].join(" ");
  const allStatIdsJoined = allStatIds.join(" ");

  const isElementalUniversal =
    !blocksAllElemental &&
    (hasAllThreeElements ||
      positiveElementalStat ||
      (/\belemental (damage|resistances?|ailments?)\b/i.test(desc) &&
        !blockedDamageTypes.has("cold") &&
        !blockedDamageTypes.has("fire") &&
        !blockedDamageTypes.has("lightning")));

  // Extract positive mechanic associations
  if (
    /\bfreeze|frozen\b/.test(positiveStatIds) ||
    /\bfreez(e|es|ing)|frozen\b/i.test(desc)
  ) {
    if (!blockedMechanics.has("Freeze") || explicitConsumes.has("Freeze")) {
      mechanics.add("Freeze");
    }
  }
  if (
    /\bchill(ing|ed)?\b/.test(positiveStatIds) ||
    /\bchill(s|ed|ing)?\b/i.test(desc)
  ) {
    if (!blockedMechanics.has("Chill")) {
      mechanics.add("Chill");
    }
  }
  if (
    /\bignite(s|d)?\b/.test(positiveStatIds) ||
    /\bignit(e|es|ed|ing)\b/i.test(desc)
  ) {
    if (!blockedMechanics.has("Ignite") || explicitConsumes.has("Ignite")) {
      mechanics.add("Ignite");
    }
  }
  if (
    /\bshock(s|ed|ing)?\b/.test(positiveStatIds) ||
    /\bshock(s|ed|ing)?\b/i.test(desc)
  ) {
    if (!blockedMechanics.has("Shock") || explicitConsumes.has("Shock")) {
      mechanics.add("Shock");
    }
  }
  if (
    /\bbleed(s|ing)?\b/.test(positiveStatIds) ||
    /\bbleed(s|ing)?\b/i.test(desc)
  ) {
    if (!blockedMechanics.has("Bleed") || explicitConsumes.has("Bleed")) {
      mechanics.add("Bleed");
    }
  }
  if (
    /\bpoison(s|ed|ing)?\b/.test(positiveStatIds) ||
    /\bpoison(s|ed|ing)?\b/i.test(desc)
  ) {
    if (!blockedMechanics.has("Poison") || explicitConsumes.has("Poison")) {
      mechanics.add("Poison");
    }
  }
  if (
    /\bstun\b/.test(positiveStatIds) ||
    /\bheavy stun|stun buildup\b/i.test(desc)
  ) {
    if (!blockedMechanics.has("Stun") || explicitConsumes.has("Stun")) {
      mechanics.add("Stun");
    }
  }
  if (
    /armour_break/.test(positiveStatIds) ||
    /\barmour break|break(s|ing)? (enemy )?armour|fully broken armour\b/i.test(
      desc,
    )
  ) {
    if (
      !blockedMechanics.has("ArmourBreak") ||
      explicitConsumes.has("ArmourBreak")
    ) {
      mechanics.add("ArmourBreak");
    }
  }
  if (/\brage\b/.test(positiveStatIds) || /\brage\b/i.test(desc)) {
    mechanics.add("Rage");
  }
  if (/power_charge/.test(positiveStatIds) || /\bpower charge/i.test(desc)) {
    mechanics.add("PowerCharge");
  }
  if (/frenzy_charge/.test(positiveStatIds) || /\bfrenzy charge/i.test(desc)) {
    mechanics.add("FrenzyCharge");
  }
  if (
    /endurance_charge/.test(positiveStatIds) ||
    /\bendurance charge/i.test(desc)
  ) {
    mechanics.add("EnduranceCharge");
  }
  if (/\bpin(ning|ned)?\b/.test(positiveStatIds) || /\bpin(s|ned|ning)?\b/i.test(desc)) {
    mechanics.add("Pin");
  }

  // Classify self-trigger vs self-scaling vs target-state prerequisites strictly
  // from stats, structured fields, and objective mechanic clauses.
  // --- Freeze ---
  const hasSelfFreezeTrigger =
    /\b(?:freezing a target with supported skills?|when (?:supported skills?|they|it|you) (?:inflicts? )?freeze|on freezing a target|targets? frozen by supported skills?)\b/i.test(
      desc,
    ) ||
    (/_on_freeze\b|freeze_applies_%_physical_damage_taken_as_armour_break/.test(positiveStatIds) &&
      !explicitConsumes.has("Freeze") &&
      !/vs_frozen_enemies/.test(positiveStatIds));
  if (hasSelfFreezeTrigger) {
    selfTriggerMechanics.add("Freeze");
  }
  const hasSelfFreezeScaling =
    !explicitConsumes.has("Freeze") &&
    !blockedMechanics.has("Freeze") &&
    (/freeze_multiplier_\+%_final|freeze_duration_\+%/.test(positiveStatIds) ||
      /\bmore effective at freezing|freeze (?:it|they) inflicts?\b/i.test(desc));
  if (hasSelfFreezeScaling) {
    selfScalingMechanics.add("Freeze");
  }
  if (
    explicitConsumes.has("Freeze") ||
    (!hasSelfFreezeTrigger &&
      (/\b(?:to|against|around|on) frozen (?:targets?|enem(?:y|ies))\b/i.test(
        desc,
      ) ||
        /vs_frozen_enemies|consume_enemy_freeze|on_hitting_frozen_enemy/.test(positiveStatIds)))
  ) {
    targetStateMechanics.add("Freeze");
  }

  // --- Ignite ---
  const hasSelfIgniteTrigger =
    /\b(?:igniting a target with supported skills?|when (?:supported skills?|they|it|you) (?:inflicts? )?ignite|targets? (?:it|they|supported skills?) ignites?|targets? ignited by supported skills?)\b/i.test(
      desc,
    ) ||
    (/_on_ignite\b/.test(positiveStatIds) &&
      !explicitConsumes.has("Ignite") &&
      !/vs_ignited_enemies|on_ignited_enemy/.test(positiveStatIds));
  if (hasSelfIgniteTrigger) {
    selfTriggerMechanics.add("Ignite");
  }
  if (
    !explicitConsumes.has("Ignite") &&
    !blockedMechanics.has("Ignite") &&
    (/ignite_chance_\+%|ignite_duration_\+%/.test(positiveStatIds) ||
      /\bmore effective at igniting|ignite (?:it|they) inflicts?\b/i.test(desc))
  ) {
    selfScalingMechanics.add("Ignite");
  }
  if (
    explicitConsumes.has("Ignite") ||
    (!hasSelfIgniteTrigger &&
      (/\b(?:to|against|on) ignited (?:targets?|enem(?:y|ies))\b|\bignited enem(?:y|ies)\b/i.test(
        desc,
      ) ||
        /vs_ignited_enemies|on_ignited_enemy/.test(positiveStatIds)))
  ) {
    targetStateMechanics.add("Ignite");
  }

  // --- Shock ---
  const hasSelfShockTrigger =
    /\b(?:shocking a target with supported skills?|when (?:supported skills?|they|it|you) (?:inflicts? )?shock|shocking or electrocuting|targets? shocked by supported skills?)\b/i.test(
      desc,
    ) ||
    (/_on_shock\b/.test(positiveStatIds) &&
      !explicitConsumes.has("Shock") &&
      !/vs_shocked_enemies/.test(positiveStatIds));
  if (hasSelfShockTrigger) {
    selfTriggerMechanics.add("Shock");
  }
  if (
    !explicitConsumes.has("Shock") &&
    !blockedMechanics.has("Shock") &&
    (/shock_chance_\+%|shock_duration_\+%/.test(positiveStatIds) ||
      /\bmore effective at shocking|shock (?:it|they) inflicts?\b/i.test(desc))
  ) {
    selfScalingMechanics.add("Shock");
  }
  if (
    explicitConsumes.has("Shock") ||
    (!hasSelfShockTrigger &&
      (/\b(?:to|against|near) shocked (?:targets?|enem(?:y|ies))\b|\bshocked (?:targets?|enem(?:y|ies))\b/i.test(
        desc,
      ) ||
        /vs_shocked_enemies/.test(positiveStatIds)))
  ) {
    targetStateMechanics.add("Shock");
  }

  // --- Stun ---
  const hasSelfStunTrigger =
    /\b(?:when (?:supported skills?|they|it|you) heavy stun|on (?:heavy )?stunning|heavy stun a target|heav(?:y|ily) stunning a target)\b/i.test(
      desc,
    ) || /_on_heavy_stun(?:ning)?\b/.test(positiveStatIds);
  if (hasSelfStunTrigger) {
    selfTriggerMechanics.add("Stun");
  }
  if (
    !explicitConsumes.has("Stun") &&
    !blockedMechanics.has("Stun") &&
    /stun_buildup_\+%/.test(positiveStatIds)
  ) {
    selfScalingMechanics.add("Stun");
  }
  if (
    explicitConsumes.has("Stun") ||
    (!hasSelfStunTrigger &&
      (/\bheavily stunned (?:targets?|enem(?:y|ies))\b/i.test(desc) ||
        /vs_heavy_stunned/.test(positiveStatIds)))
  ) {
    targetStateMechanics.add("Stun");
  }

  // --- ArmourBreak ---
  const hasSelfArmourBreakTrigger =
    /\b(?:when (?:supported skills?|they|it|you) fully break an enemy's armour|fully breaking armour with supported skills?)\b/i.test(
      desc,
    ) || /_on_full_armour_break\b/.test(positiveStatIds);
  if (hasSelfArmourBreakTrigger) {
    selfTriggerMechanics.add("ArmourBreak");
  }
  if (
    (explicitConsumes.has("ArmourBreak") && !hasSelfArmourBreakTrigger) ||
    (!hasSelfArmourBreakTrigger &&
      (/\bfully broken armour\b/i.test(desc) ||
        /consume_enemy_fully_broken_armour/.test(positiveStatIds)))
  ) {
    targetStateMechanics.add("ArmourBreak");
  }

  // --- Pin ---
  const hasSelfPinTrigger =
    /\b(?:when (?:supported skills?|they|it|you) pin|targets? pinned by supported skills?)\b/i.test(
      desc,
    );
  if (hasSelfPinTrigger) {
    selfTriggerMechanics.add("Pin");
  }
  if (
    explicitConsumes.has("Pin") ||
    (!hasSelfPinTrigger &&
      /\bpinned (?:targets?|enem(?:y|ies))\b/i.test(desc))
  ) {
    targetStateMechanics.add("Pin");
  }

  // --- Bleed ---
  const hasSelfBleedTrigger =
    /\b(?:when (?:supported skills?|they|it|you) (?:inflicts?|cause) bleed|targets? bled by supported skills?)\b/i.test(
      desc,
    );
  if (hasSelfBleedTrigger) {
    selfTriggerMechanics.add("Bleed");
  }
  if (
    explicitConsumes.has("Bleed") ||
    (!hasSelfBleedTrigger &&
      (/\bbleeding (?:targets?|enem(?:y|ies))\b/i.test(desc) ||
        /bleeding_enemy/.test(positiveStatIds)))
  ) {
    targetStateMechanics.add("Bleed");
  }

  // --- Poison ---
  const hasSelfPoisonTrigger =
    /\b(?:when (?:supported skills?|they|it|you) poison|targets? poisoned by supported skills?)\b/i.test(
      desc,
    );
  if (hasSelfPoisonTrigger) {
    selfTriggerMechanics.add("Poison");
  }
  if (
    explicitConsumes.has("Poison") ||
    (!hasSelfPoisonTrigger &&
      /\bpoisoned (?:targets?|enem(?:y|ies))\b/i.test(desc))
  ) {
    targetStateMechanics.add("Poison");
  }

  const killExplosion = getKillExplosion(support);
  if (killExplosion?.needs === "state" && !killExplosion.stateFromDamage) {
    selfTriggerMechanics.add(killExplosion.state);
  }

  // A bare Freeze trigger does not say who must freeze the enemy.
  const unknownFreezeTrigger = support.triggerMechanics?.includes("Freeze") === true &&
    !selfTriggerMechanics.has("Freeze") && !targetStateMechanics.has("Freeze");
  for (const mechanic of support.triggerMechanics ?? []) {
    if (mechanic === "Freeze" && unknownFreezeTrigger) continue;
    if (!selfTriggerMechanics.has(mechanic)) {
      targetStateMechanics.add(mechanic);
    }
  }
  for (const mechanic of explicitConsumes) {
    if (!selfTriggerMechanics.has(mechanic)) {
      targetStateMechanics.add(mechanic);
    }
  }

  // Enrich playstyle/defense tokens from effects and stats
  for (const effect of support.effects) {
    if (effect.kind === "crit") playstyleTokens.add("crit");
    if (effect.kind === "areaOfEffect") playstyleTokens.add("area");
    if (
      effect.kind === "additionalProjectiles" ||
      effect.kind === "projectileModifier" ||
      effect.kind === "fork" ||
      effect.kind === "pierce"
    ) {
      playstyleTokens.add("projectile");
    }
    if (effect.kind === "manaEfficiency") playstyleTokens.add("mana");
  }
  if (/energy_shield/.test(positiveStatIds) || /\benergy shield\b/i.test(desc)) {
    playstyleTokens.add("energyshield");
  }
  if (
    /\blife\b/.test(positiveStatIds) ||
    /\bleech.*life|recover.*life\b/i.test(desc)
  ) {
    playstyleTokens.add("life");
  }
  if (
    /\bmana\b/.test(positiveStatIds) ||
    /\bmana cost|recover.*mana|leech.*mana\b/i.test(desc)
  ) {
    playstyleTokens.add("mana");
  }
  if (
    /\barmour\b/.test(positiveStatIds) &&
    !/armour_break|armour_explosion/.test(positiveStatIds)
  ) {
    playstyleTokens.add("armour");
  }
  if (/\bevasion\b/.test(positiveStatIds)) {
    playstyleTokens.add("evasion");
  }
  if (/\bblock\b/.test(positiveStatIds)) {
    playstyleTokens.add("block");
  }
  if (
    /damage_over_time/.test(positiveStatIds) ||
    /\bdamage over time\b/i.test(desc)
  ) {
    playstyleTokens.add("dot");
  }

  const speedProfile = getSupportSpeedEffectProfile(support);
  const hasRageGeneration = hasRageGenerationEffect(support);
  const hasDirectMeleeHitRageGeneration =
    hasUnconditionalMeleeHitRageGeneration(support);
  const hasCloseRangeDamage = hasCloseRangeDamageEffect(support);
  const hasFarRangeDamage = hasFarRangeDamageEffect(support);

  const hasDoTEffect = support.effects.some(
    (effect) => effect.kind === "damageOverTime",
  );
  const hasDirectHitDamageEffect = support.effects.some(
    (effect) =>
      effect.kind === "moreDamage" ||
      effect.kind === "increasedDamage" ||
      effect.kind === "addedDamage" ||
      effect.kind === "penetration" ||
      effect.kind === "crit" ||
      effect.kind === "gemLevel" ||
      effect.kind === "enemyDamageTaken",
  );
  const isDoTOnlySupport = hasDoTEffect && !hasDirectHitDamageEffect;

  const hasUsageConditionDrawback = support.drawbacks.some(
    (drawback) => drawback.kind === "usageCondition",
  );
  const hasAddedCooldownDrawback = support.drawbacks.some(
    (drawback) => drawback.kind === "addedCooldown",
  );
  const requiresMinionCondition =
    /\bif you have a minion\b|\bdraining the life from one of your minions\b/i.test(
      desc,
    ) || /minion_pact/.test(allStatIdsJoined);
  const requiresChargeHeldCondition =
    /if_you_have_charge/.test(allStatIdsJoined) ||
    /\bif you have a charge\b/i.test(desc);
  const hasUnknownRuntimeCondition =
    unknownFreezeTrigger ||
    UNKNOWN_RUNTIME_STAT_RE.test(allStatIdsJoined) ||
    UNKNOWN_RUNTIME_DESC_RE.test(desc);

  return {
    damageTypes,
    isElementalUniversal,
    mechanics,
    explicitConsumes,
    selfTriggerMechanics,
    selfScalingMechanics,
    targetStateMechanics,
    blockedDamageTypes,
    blockedMechanics,
    playstyleTokens,
    speedProfile,
    hasRageGeneration,
    hasDirectMeleeHitRageGeneration,
    hasCloseRangeDamage,
    hasFarRangeDamage,
    isDoTOnlySupport,
    hasUsageConditionDrawback,
    hasAddedCooldownDrawback,
    hasUnknownRuntimeCondition,
    requiresMinionCondition,
    requiresChargeHeldCondition,
  };
}
