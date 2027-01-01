import type { BuildPlan } from "./build-plan-types.js";
import type { SkillDefinition } from "./data-types.js";
import { extractSkillForms, type PassiveDamageType } from "./passive-fit.js";
import type {
  PassiveGain,
  PassiveUptimeBonus,
  PlannedPassiveBonuses,
} from "./passive-gain-sources.js";
import { getLevelValue, type SkillLevelIndex } from "./skill-levels.js";
import {
  REFERENCE_GEM_LEVEL,
  amplifiesOwnDamage,
  readBuffUptime,
  readDamageBonus,
  type DamageBonus,
  type DamageGainSource,
  sumUptime,
  type UptimeSource,
} from "./support-gain.js";
import type { DamageElementTag, TargetSkillProfile } from "./support-ranking.js";

/** Where the damage bonuses of the rest of the build come from. */
export interface GainSourceBuildContext {
  readonly plan: Pick<BuildPlan, "skillSlots">;
  readonly currentSlotId: string;
  /** Without it, other skills are unknown and count for nothing. */
  readonly skillsById?: ReadonlyMap<string, SkillDefinition>;
  /** What the planned passives mean for supports. Without them, the tree counts for nothing. */
  readonly passives?: PlannedPassiveBonuses | undefined;
}

type GainTarget = Pick<
  TargetSkillProfile,
  "targetKind" | "skill" | "isPrimaryAttack" | "isPrimarySpell"
>;

/** Extra damage a skill's buff gives to the player. */
export interface GainBuff extends DamageBonus {
  readonly skill: SkillDefinition;
  readonly gainedType: DamageElementTag;
  readonly reach: "all" | "attack" | "spell";
}

/**
 * Only names that state the whole reach of the bonus. Any further wording, such
 * as "per stage" or "with spells from buff", is a condition we cannot check.
 */
const BUFF_GAIN_STAT_RE =
  /(?:^|_)(all|attack|spell)_damage_%_to_gain_as_(?:physical|fire|cold|lightning|chaos)(?:_damage)?$/;

/**
 * Marks need the enemy to be frozen or electrocuted, "HasUsageCondition" needs
 * e.g. Glory. The data does not say how often that happens.
 */
const CONDITIONAL_BUFF_SKILL_TYPES = ["Mark", "HasUsageCondition", "Triggered"];

/** Damage of these skills is dealt by allies with stats of their own. */
const MINION_SKILL_TYPES = ["Minion", "CreatesMinion", "CreatesCompanion"];
/** Damage of these skills is dealt by others, but the buffs are for the player. */
export const PROXY_DAMAGE_SKILL_TYPES: readonly string[] = [...MINION_SKILL_TYPES, "SummonsTotem"];

function hasAnyType(skill: SkillDefinition, types: readonly string[]): boolean {
  return types.some((type) => skill.skillTypes.includes(type));
}

function readGainBuffs(
  skill: SkillDefinition,
  skillLevels: SkillLevelIndex | undefined,
): readonly GainBuff[] {
  if (!amplifiesOwnDamage(skill)) return [];
  // Keyed by stat, because several parts of a skill can repeat the same one.
  // Values that are the same on every level are only in `constantStats`.
  const values = new Map(skill.constantStats.map(({ id, value }) => [id, value]));
  for (const part of skillLevels?.get(skill.grantedEffectId)?.parts ?? []) {
    for (const stat of part.stats) {
      values.set(stat.id, getLevelValue(stat.values, REFERENCE_GEM_LEVEL));
    }
  }
  return [...values].flatMap(([statId, value]) => {
    const reach = BUFF_GAIN_STAT_RE.exec(statId)?.[1] as GainBuff["reach"] | undefined;
    if (!reach) return [];
    const { gainedType, ...bonus } = readDamageBonus("addedDamage", statId, value);
    return gainedType ? [{ ...bonus, skill, gainedType, reach }] : [];
  });
}

function reaches(buff: Pick<GainBuff, "reach">, target: GainTarget): boolean {
  if (buff.reach === "attack") return target.isPrimaryAttack;
  if (buff.reach === "spell") return target.isPrimarySpell;
  return true;
}

function toSource(
  { skill, percent, gainedType, types }: GainBuff,
  origin: "ownBuff" | "buildBuff",
): DamageGainSource {
  return { percent, gainedType, types, origin, skillName: skill.localizedName };
}

/**
 * Extra damage the gem's own buff gives to a secondary skill. Skills the buff
 * triggers itself only exist while it runs, so its bonus always applies to them.
 */
export function readOwnBuffGainSources(
  gemSkill: SkillDefinition,
  target: GainTarget,
  skillLevels: SkillLevelIndex | undefined,
): readonly DamageGainSource[] {
  if (
    target.targetKind !== "secondary" ||
    !target.skill.skillTypes.includes("InbuiltTrigger")
  ) {
    return [];
  }
  return readGainBuffs(gemSkill, skillLevels)
    .filter((buff) => reaches(buff, target))
    .map((buff) => toSource(buff, "ownBuff"));
}

/**
 * Cooldown recovery and duration that planned passives give to this skill. One source for the main
 * tree and one for each ascendancy node.
 */
export function readTreeUptime(
  skill: SkillDefinition,
  bonuses: readonly PassiveUptimeBonus[] = [],
): readonly UptimeSource[] {
  const forms = extractSkillForms(skill);
  const sources = new Map<string | undefined, UptimeSource>();
  for (const bonus of bonuses) {
    if (
      bonus.skillTypes.every((type) => skill.skillTypes.includes(type)) &&
      bonus.forms.every((form) => forms.has(form))
    ) {
      const { ascendancyNode, kind, percent } = bonus;
      const source = sources.get(ascendancyNode?.en) ?? {
        cooldownRecovery: 0,
        duration: 0,
        ...(ascendancyNode ? { ascendancyNode } : {}),
      };
      sources.set(ascendancyNode?.en, { ...source, [kind]: source[kind] + percent });
    }
  }
  return [...sources.values()];
}

/**
 * Buffs of the other skill slots, averaged over their cooldown. Only counts
 * buffs the player can use at any time once the cooldown is over.
 */
export function collectBuildGainBuffs(
  context: GainSourceBuildContext | undefined,
  skillLevels: SkillLevelIndex | undefined,
): readonly GainBuff[] {
  if (!context?.skillsById) return [];
  // The same buff from two slots does not stack.
  const skillIds = new Set(
    context.plan.skillSlots
      .filter((slot) => slot.id !== context.currentSlotId)
      .map((slot) => slot.skillId),
  );
  return [...skillIds].flatMap((skillId) => {
    const skill = skillId ? context.skillsById?.get(skillId) : undefined;
    if (!skill || hasAnyType(skill, CONDITIONAL_BUFF_SKILL_TYPES)) return [];
    const uptime = readBuffUptime(
      skill,
      skillLevels?.get(skill.grantedEffectId),
      sumUptime(readTreeUptime(skill, context.passives?.uptime)),
    );
    if (uptime === undefined) return [];
    return readGainBuffs(skill, skillLevels).map((buff) => ({
      ...buff,
      percent: buff.percent * uptime,
    }));
  });
}

const TYPE_TAGS: Readonly<Record<PassiveDamageType, readonly DamageElementTag[]>> = {
  Physical: ["physical"],
  Fire: ["fire"],
  Cold: ["cold"],
  Lightning: ["lightning"],
  Chaos: ["chaos"],
  Elemental: ["fire", "cold", "lightning"],
};

/** An animal skill triggers its secondary skills in its own form. */
function getForms(gemSkill: SkillDefinition, { skill }: GainTarget): ReadonlySet<string> {
  return new Set([...extractSkillForms(gemSkill), ...extractSkillForms(skill)]);
}

/**
 * Extra damage from the main tree and from each ascendancy node, one source for each pair of old
 * and new damage type.
 */
function readPassiveSources(
  gains: readonly PassiveGain[],
  gemSkill: SkillDefinition,
  target: GainTarget,
): readonly DamageGainSource[] {
  if (gains.length === 0 || hasAnyType(target.skill, MINION_SKILL_TYPES)) return [];
  const forms = getForms(gemSkill, target);
  const sources = new Map<string, DamageGainSource>();
  for (const gain of gains) {
    if (!reaches(gain, target) || !gain.forms.every((form) => forms.has(form))) continue;
    const gainedTypes = TYPE_TAGS[gain.gainedType];
    for (const gainedType of gainedTypes) {
      const { ascendancyNode } = gain;
      const key = `${ascendancyNode?.en}:${gain.sourceType}:${gainedType}`;
      sources.set(key, {
        // A random element is each of the three equally often.
        percent: (sources.get(key)?.percent ?? 0) + gain.percent / gainedTypes.length,
        gainedType,
        types: new Set(gain.sourceType ? TYPE_TAGS[gain.sourceType] : []),
        ...(ascendancyNode
          ? { origin: "ascendancy", nodeName: ascendancyNode }
          : { origin: "passiveTree" }),
      });
    }
  }
  return [...sources.values()];
}

/** All extra damage the target already has from its own gem and from the build. */
export function readGainSources(
  gemSkill: SkillDefinition,
  target: GainTarget,
  buildBuffs: readonly GainBuff[],
  skillLevels: SkillLevelIndex | undefined,
  passives?: PlannedPassiveBonuses,
): readonly DamageGainSource[] {
  const fromBuild = hasAnyType(target.skill, PROXY_DAMAGE_SKILL_TYPES)
    ? []
    : buildBuffs.filter((buff) => buff.skill.id !== gemSkill.id && reaches(buff, target));
  return [
    ...readOwnBuffGainSources(gemSkill, target, skillLevels),
    ...fromBuild.map((buff) => toSource(buff, "buildBuff")),
    ...readPassiveSources(passives?.gains ?? [], gemSkill, target),
  ];
}
