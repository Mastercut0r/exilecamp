import type { MechanicTag, PassiveStatEffect } from "./data-types.js";
import type {
  OffensiveEffectKind,
  ParsedOffensiveEffect,
  PassiveDamageType,
} from "./passive-fit.js";
import type { SurvivalPillar } from "./passive-survival.js";
import type { PassiveUtility } from "./passive-verdict.js";

/**
 * The only place that gives PoB2 effect names a meaning for the passive planner. A name without an
 * entry stays open: the line then falls back to the text patterns in `passive-fit.ts`.
 */

interface EffectMeaning {
  readonly offense?: readonly ParsedOffensiveEffect[];
  readonly pillars?: readonly SurvivalPillar[];
  readonly utility?: PassiveUtility;
  /** Less of it is better, e.g. costs or effects on the player. */
  readonly lowerIsBetter?: true;
  /** As a flat value these are seconds, so there less is better. In percent more is. */
  readonly flatIsSeconds?: true;
  /** The effect hurts whenever it is present. */
  readonly harmful?: true;
  /** Neither more nor less of it is clearly better. */
  readonly ambiguousWhenReduced?: true;
  /** PoB2 modifier types this applies to. The others stay open. Default: all of `SCALING_TYPES`. */
  readonly types?: readonly string[];
}

const SCALING_TYPES = ["BASE", "INC", "MORE"] as const;
const PERCENT_TYPES = ["INC", "MORE"] as const;
const FLAG_TYPES = ["FLAG"] as const;

const kind = (
  effectKind: OffensiveEffectKind,
  damageType?: PassiveDamageType,
): EffectMeaning => ({
  offense: [{ kind: effectKind, ...(damageType ? { damageType } : {}) }],
});
const mechanics = (...tags: readonly MechanicTag[]): EffectMeaning => ({
  offense: tags.map((mechanic) => ({ kind: "mechanic", mechanic })),
});
const pillar = (...pillars: readonly SurvivalPillar[]): EffectMeaning => ({
  pillars,
});
const utility = (id: PassiveUtility): EffectMeaning => ({ utility: id });
const less = (meaning: EffectMeaning): EffectMeaning => ({
  ...meaning,
  lowerIsBetter: true,
});
const flag = (meaning: EffectMeaning): EffectMeaning => ({
  ...meaning,
  types: FLAG_TYPES,
});

const DAMAGE_TYPES = [
  "Physical",
  "Elemental",
  "Cold",
  "Fire",
  "Lightning",
  "Chaos",
] as const satisfies readonly PassiveDamageType[];

function buildDamageTypeMeanings(): Record<string, EffectMeaning> {
  const meanings: Record<string, EffectMeaning> = {
    DamageGainAsRandom: kind("extraDamage", "Elemental"),
  };
  for (const type of DAMAGE_TYPES) {
    meanings[`${type}Damage`] = {
      ...kind("damageType", type),
      types: PERCENT_TYPES,
    };
    meanings[`${type}Penetration`] = kind("penetration", type);
    meanings[`DamageGainAs${type}`] = kind("extraDamage", type);
    for (const sourceDamageType of DAMAGE_TYPES) {
      meanings[`${sourceDamageType}DamageGainAs${type}`] = {
        offense: [{ kind: "extraDamage", sourceDamageType, damageType: type }],
      };
    }
    meanings[`${type}Resist`] = pillar("resistance");
    meanings[`${type}ResistMax`] = pillar("resistance");
    meanings[`ArmourAppliesTo${type}DamageTaken`] = pillar("armour");
    meanings[`EvasionAppliesTo${type}DamageTaken`] = pillar("evasion");
    meanings[`${type}DamageTaken`] = less(pillar("mitigation"));
    meanings[`${type}DamageTakenFromManaBeforeLife`] = pillar("mitigation");
    meanings[`${type}EnergyShieldBypass`] = less(pillar("energyShield"));
    for (const takenAs of DAMAGE_TYPES) {
      meanings[`${type}DamageTakenAs${takenAs}`] = pillar("mitigation");
      meanings[`${type}DamageFromHitsTakenAs${takenAs}`] = pillar("mitigation");
      meanings[`${type}ResConvertTo${takenAs}`] = pillar("resistance");
      meanings[`${type}MaxResConvertTo${takenAs}`] = pillar("resistance");
    }
    meanings[`${type}LifeRecoup`] = pillar("recovery");
    meanings[`${type}EnergyShieldRecoup`] = pillar("energyShield");
    meanings[`${type}ExposureEffect`] = mechanics("Exposure");
  }
  return meanings;
}

const EFFECT_MEANINGS: Readonly<Record<string, EffectMeaning>> = {
  ...buildDamageTypeMeanings(),

  // --- Offense ---
  // `Damage` and `Speed` depend on their flags, see `resolveByFlags`.
  Damage: { ...kind("genericDamage"), types: PERCENT_TYPES },
  Speed: { ...kind("attackAndCastSpeed"), types: PERCENT_TYPES },
  CritChance: kind("crit"),
  CritMultiplier: kind("crit"),
  // "Base Critical Hit Chance for Spells is 15%"
  CritChanceBase: { ...kind("crit"), types: ["OVERRIDE"] },
  InevitableCriticalHits: flag(kind("crit")),
  ApplyCriticalWeakness: flag(kind("crit")),
  IgnoreNonNegativeEleRes: flag(kind("penetration", "Elemental")),
  PhysicalLuckyHitsChance: kind("damageType", "Physical"),
  // Comes with the 30% more spell damage of the same line.
  EldritchEmpowerment: flag(kind("spellDamage")),
  Accuracy: kind("accuracy"),
  // "Chance to Hit with Attacks can exceed 100%"
  "Condition:HitChanceCanExceed100": flag(kind("accuracy")),
  AreaOfEffect: kind("areaOfEffect"),
  ProjectileSpeed: kind("projectile"),
  ProjectileCount: kind("projectile"),
  PierceCount: kind("projectile"),
  PierceChance: kind("projectile"),
  ChainChance: kind("projectile"),
  TerrainChainChance: kind("projectile"),
  ChainCountMax: kind("projectile"),
  ForkCountMax: kind("projectile"),
  TwoAdditionalProjectilesChance: kind("projectile"),
  SurpassingProjectileChance: kind("projectile"),
  CooldownRecovery: kind("cooldown"),
  Duration: { ...kind("duration"), ambiguousWhenReduced: true },
  WarcrySpeed: kind("warcry"),
  // One more totem attacks as well.
  ActiveTotemLimit: kind("genericDamage"),
  AftershockChance: kind("slam"),
  AncestralEmpowerment: flag(kind("slam")),
  "Condition:AncestrallyBoosted": flag(kind("slam")),
  // The condition says that it only applies to empowered attacks.
  EmpoweredIncrease: kind("attackDamage"),
  // Only attacks that warcries empower, not e.g. those of Barrage.
  ExtraEmpoweredAttacks: kind("warcry"),

  // --- Mechanics on enemies ---
  EnemyFreezeBuildup: mechanics("Freeze"),
  EnemyFreezeDuration: mechanics("Freeze"),
  EnemyChillMagnitude: mechanics("Chill"),
  EnemyChillDuration: mechanics("Chill"),
  // "All Damage from Hits Contributes to Chill Magnitude"
  CanChill: flag(mechanics("Chill")),
  ChillCanStack: flag(mechanics("Chill")),
  ChillStacksMax: { ...mechanics("Chill"), types: ["OVERRIDE"] },
  ChillMax: { ...mechanics("Chill"), types: ["OVERRIDE"] },
  EnemyShockMagnitude: mechanics("Shock"),
  EnemyShockDuration: mechanics("Shock"),
  EnemyShockChance: mechanics("Shock"),
  CanShock: flag(mechanics("Shock")),
  ShockCanStack: flag(mechanics("Shock")),
  ShockStacksMax: { ...mechanics("Shock"), types: ["OVERRIDE"] },
  EnemyIgniteChance: mechanics("Ignite"),
  EnemyIgniteDuration: mechanics("Ignite"),
  IgniteFaster: mechanics("Ignite"),
  EnemyPoisonDuration: mechanics("Poison"),
  PoisonChance: mechanics("Poison"),
  PoisonFaster: mechanics("Poison"),
  PoisonStacks: mechanics("Poison"),
  PoisonCanStack: flag(mechanics("Poison")),
  EnemyBleedDuration: mechanics("Bleed"),
  BleedChance: mechanics("Bleed"),
  BleedFaster: mechanics("Bleed"),
  // Without flags they apply to all ailments, see `resolveByFlags`.
  AilmentMagnitude: mechanics(
    "Bleed",
    "Chill",
    "Freeze",
    "Ignite",
    "Poison",
    "Shock",
  ),
  EnemyAilmentDuration: mechanics(
    "Bleed",
    "Chill",
    "Freeze",
    "Ignite",
    "Poison",
    "Shock",
  ),
  EnemyElementalAilmentDuration: mechanics("Chill", "Freeze", "Ignite", "Shock"),
  // Cold hits always chill, and freezing builds up. Neither has a chance.
  AilmentChance: mechanics("Bleed", "Ignite", "Poison", "Shock"),
  EnemyHeavyStunBuildup: mechanics("Stun"),
  EnemyPinBuildup: mechanics("Pin"),
  CanPin: flag(mechanics("Pin")),
  EnemyElectrocuteBuildup: mechanics("Electrocute"),
  EnemyImmobilisationBuildup: mechanics("Electrocute", "Freeze", "Pin", "Stun"),
  ArmourBreakPerHit: mechanics("ArmourBreak"),
  FullyBrokenArmourEffect: mechanics("ArmourBreak"),
  FullyBrokenArmourIncreasesAllDamageFromHits: flag(mechanics("ArmourBreak")),
  "Condition:CanArmourBreak": flag(mechanics("ArmourBreak")),
  "Condition:CanArmourBreakBelowZero": flag(mechanics("ArmourBreak")),
  BlindEffect: mechanics("Blind"),
  ExtraExposure: mechanics("Exposure"),
  CurseEffect: mechanics("Curse"),
  EnemyCurseLimit: mechanics("Curse"),
  CurseActivation: mechanics("Curse"),
  ParryDebuffDuration: mechanics("Parried"),
  ParryDebuffMagnitude: mechanics("Parried"),
  MaximumRage: mechanics("Rage"),
  RageEffect: mechanics("Rage"),
  RageRegen: mechanics("Rage"),
  RageRegenPercent: mechanics("Rage"),
  ManaRegenAppliesToRageRegen: flag(mechanics("Rage")),
  InherentRageLoss: less(mechanics("Rage")),
  InherentRageLossIsPrevented: flag(mechanics("Rage")),
  EnduranceChargesMax: mechanics("EnduranceCharge"),
  EnduranceChargesDuration: mechanics("EnduranceCharge"),
  FrenzyChargesMax: mechanics("FrenzyCharge"),
  FrenzyChargesDuration: mechanics("FrenzyCharge"),
  "Multiplier:ConsumedFrenzyChargeEffect": mechanics("FrenzyCharge"),
  PowerChargesMax: mechanics("PowerCharge"),
  PowerChargesDuration: mechanics("PowerCharge"),

  // --- Survival ---
  Life: pillar("lifePool"),
  LifeRegen: pillar("recovery"),
  LifeRegenPercent: pillar("recovery"),
  LifeRecoveryRate: pillar("recovery"),
  LifeRecoup: pillar("recovery"),
  PhysicalLifeRecoup: pillar("recovery"),
  LifeLeechAmount: pillar("recovery"),
  LifeLeechRate: pillar("recovery"),
  // "20% of Spell Damage Leeched as Life", "Life Leech recovers based on your Fire damage ..."
  DamageLifeLeech: pillar("recovery"),
  LifeLeechBasedOnElementalDamage: flag(pillar("recovery")),
  LifeLeechBasedOnFireDamage: flag(pillar("recovery")),
  LifeOnBlock: pillar("recovery"),
  LifeOnHit: pillar("recovery"),
  LifeOnKill: pillar("recovery"),
  Armour: pillar("armour"),
  ArmourDefense: { ...pillar("armour"), types: ["MAX"] },
  EvasionGainAsArmour: pillar("armour"),
  ArmourAndEvasion: pillar("armour", "evasion"),
  Evasion: pillar("evasion"),
  DeflectionRating: pillar("evasion"),
  EvasionGainAsDeflection: pillar("evasion"),
  ArmourGainAsDeflection: pillar("evasion"),
  DeflectEffect: pillar("evasion"),
  EnemyAccuracyDistancePenalty: flag(pillar("evasion")),
  EvadeChanceMax: { ...pillar("evasion"), types: ["MAX"], harmful: true },
  DeflectIsLucky: flag(pillar("evasion")),
  UnluckyEvade: { ...flag(pillar("evasion")), harmful: true },
  EnergyShield: pillar("energyShield"),
  EnergyShieldRecharge: pillar("energyShield"),
  EnergyShieldRechargeFaster: { ...pillar("energyShield"), flatIsSeconds: true },
  EnergyShieldRecoup: pillar("energyShield"),
  EnergyShieldLeechAmount: pillar("energyShield"),
  EnergyShieldOnBlock: pillar("energyShield"),
  NoEnergyShieldRecharge: { ...flag(pillar("energyShield")), harmful: true },
  BlockChance: pillar("block"),
  BlockChanceMax: pillar("block"),
  BlockRecovery: pillar("block"),
  StunThreshold: pillar("stability"),
  StunThresholdFromEnergyShield: pillar("stability"),
  StunRecovery: pillar("stability"),
  StunImmune: flag(pillar("stability")),
  AvoidStun: pillar("stability"),
  FreezeThreshold: pillar("stability"),
  AilmentThreshold: pillar("stability"),
  AilmentThresholdFromEnergyShield: pillar("stability"),
  BleedImmune: flag(pillar("stability")),
  BlindImmune: flag(pillar("stability")),
  ChillImmune: flag(pillar("stability")),
  CorruptedBloodImmune: flag(pillar("stability")),
  ExposureImmune: flag(pillar("stability")),
  HinderImmune: flag(pillar("stability")),
  IgniteImmune: flag(pillar("stability")),
  MaimImmune: flag(pillar("stability")),
  PoisonImmune: flag(pillar("stability")),
  ShockImmune: flag(pillar("stability")),
  SelfAilmentDuration: less(pillar("stability")),
  SelfFreezeDuration: less(pillar("stability")),
  SelfFreezeEffect: less(pillar("stability")),
  SelfChillEffect: less(pillar("stability")),
  SelfIgniteDuration: less(pillar("stability")),
  SelfIgniteEffect: less(pillar("stability")),
  SelfShockDuration: less(pillar("stability")),
  SelfShockEffect: less(pillar("stability")),
  SelfBleedEffect: less(pillar("stability")),
  SelfPoisonEffect: less(pillar("stability")),
  UnaffectedBySlows: flag(pillar("stability")),
  CurseEffectOnSelf: less(pillar("stability")),
  WitherEffectOnSelf: less(pillar("stability")),
  SlowEffectOnSelf: less(pillar("stability")),
  SelfDebuffExpirationRate: pillar("stability"),
  DamageTaken: { ...less(pillar("mitigation")), types: PERCENT_TYPES },
  DamageTakenWhenHit: less(pillar("mitigation")),
  DamageTakenFromManaBeforeLife: pillar("mitigation"),
  PhysicalDamageReduction: pillar("mitigation"),
  PhysicalDamageReductionMax: { ...pillar("mitigation"), types: ["MAX"], harmful: true },
  LifeLossPrevented: pillar("mitigation"),
  ReduceCritExtraDamage: pillar("mitigation"),
  EnemyUnluckyCrit: flag(pillar("mitigation")),
  // "You take 15% of damage from Blocked Hits"
  BlockEffect: less(pillar("block")),

  // --- Known, but not rated ---
  Mana: utility("mana"),
  ManaRegen: utility("mana"),
  ManaRegenPercent: utility("mana"),
  ManaRecoveryRate: utility("mana"),
  ManaRecoup: utility("mana"),
  ManaOnKill: utility("mana"),
  ManaOnBlock: utility("mana"),
  ManaLeechAmount: utility("mana"),
  ManaLeechRate: utility("mana"),
  ManaDegenPercent: less(utility("mana")),
  ManaCost: less(utility("mana")),
  Cost: less(utility("mana")),
  ManaCostEfficiency: utility("mana"),
  CostEfficiency: utility("mana"),
  MovementSpeed: utility("movementSpeed"),
  MovementSpeedPenalty: less(utility("movementSpeed")),
  Str: utility("attributes"),
  Dex: utility("attributes"),
  Int: utility("attributes"),
  StrDex: utility("attributes"),
  StrInt: utility("attributes"),
  DexInt: utility("attributes"),
  All: utility("attributes"),
  FlaskChargesGained: utility("flasks"),
  FlaskChanceNotConsumeCharges: utility("flasks"),
  FlaskDuration: utility("flasks"),
  FlaskLifeRecovery: { ...utility("flasks"), types: PERCENT_TYPES },
  FlaskLifeRecoveryRate: utility("flasks"),
  FlaskManaRecovery: { ...utility("flasks"), types: PERCENT_TYPES },
  LifeFlaskChargesGained: utility("flasks"),
  LifeFlaskChargesGenerated: utility("flasks"),
  ManaFlaskChargesGained: utility("flasks"),
  ManaFlaskChargesGenerated: utility("flasks"),
  ManaFlaskChargesUsed: less(utility("flasks")),
  CharmLimit: utility("charms"),
  CharmDuration: utility("charms"),
  CharmEffect: utility("charms"),
  CharmChargesGained: utility("charms"),
  CharmChargesGenerated: utility("charms"),
  Spirit: utility("spirit"),
  Reserved: less(utility("spirit")),
  ReservationEfficiency: utility("spirit"),
  SpiritReservationEfficiency: utility("spirit"),
  PresenceArea: utility("presence"),
  LightRadius: utility("lightRadius"),
};

/** Effects on enemies that make the player's own hits stronger. */
const ENEMY_EFFECT_MEANINGS: Readonly<Record<string, EffectMeaning>> = {
  BlindEffect: mechanics("Blind"),
  DamageTaken: { ...kind("genericDamage"), types: PERCENT_TYPES },
  ColdExposure: mechanics("Exposure"),
  FireExposure: mechanics("Exposure"),
  LightningExposure: mechanics("Exposure"),
  ...Object.fromEntries(
    DAMAGE_TYPES.flatMap((type) => [
      [
        `${type}DamageTaken`,
        { ...kind("damageType", type), types: PERCENT_TYPES },
      ],
      [`${type}Resist`, less(kind("penetration", type))],
    ]),
  ),
};

const LEVEL_MEANINGS: Readonly<Record<string, EffectMeaning>> =
  Object.fromEntries(
    DAMAGE_TYPES.map((type) => [
      `level:${type.toLowerCase()}`,
      kind("skillLevel", type),
    ]),
  );

const AILMENT_BY_FLAG: Readonly<Record<string, MechanicTag>> = {
  Bleed: "Bleed",
  Ignite: "Ignite",
  Poison: "Poison",
};

/** The rating has its own effect for these skills. */
const EFFECT_KIND_BY_SKILL_TYPE: Readonly<Record<string, OffensiveEffectKind>> =
  {
    Channel: "channelling",
    Herald: "herald",
    Slam: "slam",
    Warcry: "warcry",
  };

/** PoB2 stores thorns with the player's own damage, but no skill benefits from them. */
const OPEN_FLAGS: ReadonlySet<string> = new Set(["Thorns", "Trap", "Mine"]);

function getKindOfSkill({
  skillTypes = [],
}: PassiveStatEffect): OffensiveEffectKind | undefined {
  return skillTypes
    .map((type) => EFFECT_KIND_BY_SKILL_TYPE[type])
    .find((found) => found !== undefined);
}

function resolveDamageKind(has: (flag: string) => boolean): OffensiveEffectKind {
  if (has("Area")) return has("Attack") ? "attackAreaDamage" : "areaDamage";
  if (has("Melee")) return "meleeDamage";
  if (has("Projectile")) return "projectileDamage";
  if (has("Spell")) return "spellDamage";
  return has("Attack") ? "attackDamage" : "genericDamage";
}

function resolveSpeed(
  has: (flag: string) => boolean,
  isSkillSpeed: boolean,
): ParsedOffensiveEffect {
  if (isSkillSpeed) return { kind: "skillSpeed" };
  const elements = (["Cold", "Fire", "Lightning"] as const).filter(has);
  const damageType: PassiveDamageType | undefined =
    elements.length > 1 ? "Elemental" : has("Chaos") ? "Chaos" : elements[0];
  return {
    kind: has("Attack")
      ? "attackSpeed"
      : has("Cast")
        ? "castSpeed"
        : "attackAndCastSpeed",
    ...(damageType ? { damageType } : {}),
  };
}

function resolveOffense(
  effect: PassiveStatEffect,
  offense: readonly ParsedOffensiveEffect[],
  isSkillSpeed: boolean,
): readonly ParsedOffensiveEffect[] {
  const has = (name: string) => effect.flags?.includes(name) ?? false;
  if (effect.name === "AilmentMagnitude") {
    const named = Object.keys(AILMENT_BY_FLAG).filter(has);
    return named.length > 0
      ? named.map((name) => ({
          kind: "mechanic",
          mechanic: AILMENT_BY_FLAG[name]!,
        }))
      : offense;
  }
  const isMechanic = offense.every((entry) => entry.kind === "mechanic");
  if (isMechanic) return offense;

  // "Area of Effect of Curses", "Slam Skills have ... Area of Effect"
  if (has("Curse")) return [{ kind: "mechanic", mechanic: "Curse" }];
  if (has("Warcry")) return [{ kind: "warcry" }];
  const kindOfSkill = getKindOfSkill(effect);
  if (kindOfSkill) return [{ kind: kindOfSkill }];

  if (effect.flags?.some((name) => name.endsWith("Dot"))) {
    return [{ kind: "damageOverTime" }];
  }
  if (effect.name === "Damage") return [{ kind: resolveDamageKind(has) }];
  if (effect.name === "Speed") return [resolveSpeed(has, isSkillSpeed)];
  if (effect.name === "AreaOfEffect" && has("Attack")) {
    return [{ kind: "attackAreaOfEffect" }];
  }
  return offense;
}

/** "All Damage from Hits Contributes to Shock Chance". PoB2 lists what cannot shock by itself. */
const ANY_DAMAGE_SHOCKS = ["PhysicalCanShock", "FireCanShock", "ColdCanShock", "ChaosCanShock"];

/** What a stat line does, if the planner understands every effect of it. */
export interface PassiveLineReading {
  readonly offense: readonly ParsedOffensiveEffect[];
  readonly pillars: readonly SurvivalPillar[];
  readonly utilities: readonly PassiveUtility[];
  /** Everything the line does is a downside. */
  readonly isDrawback: boolean;
  /** Skill types that a skill needs to benefit. */
  readonly skillTypes: readonly string[];
  /** Weapons that every effect needs, e.g. for "Bolt Speed". */
  readonly weapons: readonly string[];
}

/** PoB2 weapon flag -> weapon name of the planner. */
const WEAPON_BY_FLAG: Readonly<Record<string, string>> = {
  Axe: "Axe",
  Bow: "Bow",
  Claw: "Claw",
  Crossbow: "Crossbow",
  Dagger: "Dagger",
  Flail: "Flail",
  Mace: "Mace",
  Spear: "Spear",
  Staff: "Staff",
  Sword: "Sword",
  Talisman: "Talisman",
  Unarmed: "Unarmed",
  Wand: "Wand",
  Warstaff: "Quarterstaff",
};

function findMeaning(effect: PassiveStatEffect): EffectMeaning | undefined {
  if (effect.skillName !== undefined) return undefined;
  if (effect.flags?.some((name) => OPEN_FLAGS.has(name))) return undefined;
  const meaning =
    effect.keyword !== undefined
      ? LEVEL_MEANINGS[effect.keyword]
      : effect.actor === "enemy"
        ? ENEMY_EFFECT_MEANINGS[effect.name]
        : EFFECT_MEANINGS[effect.name];
  if (!meaning) return undefined;
  const types: readonly string[] =
    effect.keyword !== undefined ? ["LIST"] : (meaning.types ?? SCALING_TYPES);
  return types.includes(effect.type) ? meaning : undefined;
}

/**
 * Translates what PoB2 reads from a stat line. `undefined` if a single effect has no meaning here:
 * half a line must not pass as understood.
 */
export function readPassiveStatEffects(
  effects: readonly PassiveStatEffect[],
): PassiveLineReading | undefined {
  // PoB2 splits "Skill Speed" into three effects.
  const isSkillSpeed =
    effects.some(({ name }) => name === "Speed") &&
    effects.some(({ name }) => name === "WarcrySpeed");
  const anyDamageShocks = ANY_DAMAGE_SHOCKS.every((wanted) =>
    effects.some(({ name }) => name === wanted),
  );
  const relevant = isSkillSpeed
    ? effects.filter(
        ({ name }) => name !== "WarcrySpeed" && name !== "TotemPlacementSpeed",
      )
    : anyDamageShocks
      ? [{ name: "CanShock", type: "FLAG", value: true }]
      : effects;

  const offense = new Map<string, ParsedOffensiveEffect>();
  const pillars = new Set<SurvivalPillar>();
  const utilities = new Set<PassiveUtility>();
  const skillTypes = new Set<string>();
  let hasBenefit = false;
  let hasDrawback = false;
  for (const effect of relevant) {
    const meaning = findMeaning(effect);
    if (!meaning) return undefined;
    if (meaning.utility) utilities.add(meaning.utility);
    for (const type of effect.skillTypes ?? []) skillTypes.add(type);

    const isReduced = typeof effect.value === "number" && effect.value < 0;
    if (isReduced && meaning.ambiguousWhenReduced) continue;
    const lowerIsBetter =
      meaning.lowerIsBetter ?? (effect.type === "BASE" && meaning.flatIsSeconds === true);
    if (meaning.harmful || isReduced !== lowerIsBetter) {
      hasDrawback = true;
      continue;
    }
    hasBenefit = true;
    // "Reservation Efficiency of Herald Skills" helps heralds, whatever it is worth otherwise.
    const kindOfSkill = meaning.utility && getKindOfSkill(effect);
    if (kindOfSkill) offense.set(kindOfSkill, { kind: kindOfSkill });
    for (const id of meaning.pillars ?? []) pillars.add(id);
    if (meaning.offense) {
      for (const entry of resolveOffense(effect, meaning.offense, isSkillSpeed)) {
        offense.set(JSON.stringify(entry), entry);
      }
    }
  }
  return {
    offense: [...offense.values()],
    pillars: [...pillars],
    utilities: [...utilities],
    isDrawback: hasDrawback && !hasBenefit,
    skillTypes: [...skillTypes],
    weapons: Object.keys(WEAPON_BY_FLAG)
      .filter((name) => relevant.every(({ flags }) => flags?.includes(name)))
      .map((name) => WEAPON_BY_FLAG[name]!),
  };
}

/** "Gain 8% of Damage as Extra Cold Damage" */
export interface GainedDamage {
  readonly percent: number;
  readonly gainedType: PassiveDamageType;
  /** Without it, damage of any type counts. */
  readonly sourceType?: PassiveDamageType;
  readonly reach: "all" | "attack" | "spell";
}

/** The player's extra damage in a stat line. Empty if a part of it has limits we cannot check. */
export function readGainedDamage(
  effects: readonly PassiveStatEffect[],
): readonly GainedDamage[] {
  const gains: GainedDamage[] = [];
  for (const { actor, excludedSkillTypes, flags = [], skillTypes, ...effect } of effects) {
    const offense = findMeaning(effect)?.offense?.[0];
    if (offense?.kind !== "extraDamage" || !offense.damageType) continue;
    const [flag, ...otherFlags] = flags;
    if (
      actor !== undefined ||
      skillTypes ||
      excludedSkillTypes ||
      otherFlags.length > 0 ||
      (flag !== undefined && flag !== "Attack" && flag !== "Spell") ||
      effect.type !== "BASE" ||
      typeof effect.value !== "number"
    ) {
      return [];
    }
    gains.push({
      percent: effect.value,
      gainedType: offense.damageType,
      ...(offense.sourceDamageType ? { sourceType: offense.sourceDamageType } : {}),
      reach: flag === "Attack" ? "attack" : flag === "Spell" ? "spell" : "all",
    });
  }
  return gains;
}

/** "15% increased Cooldown Recovery Rate", "Warcry Skills have ..." */
export interface UptimeBonus {
  readonly kind: "cooldownRecovery" | "duration";
  /** Percent, negative for "reduced". */
  readonly percent: number;
  /** PoB2 skill types. A skill needs all of them. */
  readonly skillTypes: readonly string[];
}

const UPTIME_KINDS: Readonly<Record<string, UptimeBonus["kind"]>> = {
  CooldownRecovery: "cooldownRecovery",
  Duration: "duration",
};

/** How a stat line changes cooldown and duration of the player's skills. */
export function readUptimeBonuses(
  effects: readonly PassiveStatEffect[],
): readonly UptimeBonus[] {
  return effects.flatMap(
    ({ name, type, value, actor, flags = [], skillTypes = [], excludedSkillTypes, ...rest }) => {
      const kindOfBonus = UPTIME_KINDS[name];
      // Warcries are the only limit that PoB2 states as a flag here and that skills have as a type.
      if (
        !kindOfBonus ||
        type !== "INC" ||
        typeof value !== "number" ||
        actor !== undefined ||
        excludedSkillTypes ||
        rest.skillName !== undefined ||
        rest.keyword !== undefined ||
        flags.some((flag) => flag !== "Warcry")
      ) {
        return [];
      }
      return [{ kind: kindOfBonus, percent: value, skillTypes: [...skillTypes, ...flags] }];
    },
  );
}
