import type { BuildPlan, SupportVariant } from "./build-plan-types.js";
import { getActiveSupportVariant } from "./build-plan.js";
import { PROXY_DAMAGE_SKILL_TYPES } from "./damage-gain-sources.js";
import type { MechanicTag, SkillDefinition, SupportDefinition } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import { getKillExplosion, type KillExplosion } from "./kill-explosions.js";

/**
 * When an effect happens. So far only kills. A further kind, e.g. a curse that lowers a
 * resistance, gets its own `event`.
 */
export interface KillTrigger {
  readonly event: "kill";
  /** State the enemy has to die in. Absent if any kill counts. */
  readonly state?: MechanicTag | "Decay";
  /**
   * "you": any of your kills. "attackHit": Killing Blow of an attack that is no Herald.
   * "supportedSkill": only the skill the support is
   * socketed in has to kill ("hit") or to cause the state ("state"), see `KillExplosion`.
   */
  readonly by: "you" | "attackHit" | "supportedSkill";
}

/** Something the build does by itself once its trigger happens. Derived from the plan, never saved. */
export interface BuildEffect {
  readonly source: {
    readonly kind: "skill" | "support";
    readonly id: string;
    readonly name: LocalizedText;
    readonly slotId: string;
  };
  readonly trigger: KillTrigger;
  readonly effect: "explosion" | "lightningBolts" | "poisonSpread";
  /** What it is good for. Effects with the same purpose can cover each other. */
  readonly purpose: "nearbyEnemies";
  /**
   * Whether it adds to another effect with the same trigger. `false` needs proof, and only then a
   * further one would be useless.
   */
  readonly stacks: boolean;
}

/** The skill itself, or the secondary skill that its totem or illusion uses. */
const PROXY_TYPES: readonly string[] = [...PROXY_DAMAGE_SKILL_TYPES, "UsedByProxy"];

type EffectRule = Omit<BuildEffect, "source">;

const onKill = (
  effect: BuildEffect["effect"],
  by: KillTrigger["by"],
  state?: KillTrigger["state"],
): EffectRule => ({
  trigger: { event: "kill", by, ...(state ? { state } : {}) },
  effect,
  purpose: "nearbyEnemies",
  // Each of them is dealt on its own, none of the texts sets a limit.
  stacks: true,
});

/**
 * Skills that harm the enemies around every enemy you kill in a certain state, from their
 * descriptions and `coreEffects`. Not listed are effects that do not happen on each such kill
 * (Herald of Ash needs Overkill damage, Harbinger of Madness has a cooldown, so several kills by
 * one hit count once) or only on enemies that the skill itself has prepared (Contagion, Infernal
 * Cry). A test lists every text about kills, so that new ones are noticed.
 */
const SKILL_EFFECTS: Readonly<Record<string, EffectRule>> = {
  // "Shattering an enemy with a non-Herald Attack Hit": only Frozen enemies shatter.
  HeraldOfIce: onKill("explosion", "attackHit", "Freeze"),
  // "killing Shocked enemies with a non-Herald Attack Hit"
  HeraldOfThunder: onKill("lightningBolts", "attackHit", "Shock"),
  // "killing a Poisoned enemy"
  HeraldOfPlague: onKill("poisonSpread", "you", "Poison"),
  // "Enemies with Blood Loss you kill explode"
  HeraldOfBlood: onKill("explosion", "you", "Bleed"),
  UniqueAtziriHerald: onKill("explosion", "you", "Bleed"),
  // "Attack Killing Blows on targets with Decay cause an Explosion"
  HeraldOfChayula: onKill("explosion", "attackHit", "Decay"),
};

export function getSkillEffect(skill: Pick<SkillDefinition, "id">): EffectRule | undefined {
  return SKILL_EFFECTS[skill.id];
}

export interface BuildEffectContext {
  readonly plan: Pick<BuildPlan, "skillSlots">;
  /** Without it, skills are unknown and count for nothing. */
  readonly skillsById?: ReadonlyMap<string, SkillDefinition>;
  /** The slot being planned, with the variant to rate instead of its active one. */
  readonly currentSlot?: Pick<SupportVariant, "supportIds" | "socketedSkillIds"> & {
    readonly id: string;
  };
}

/** All effects of the skills and the active supports of a build. */
export function collectBuildEffects(
  context: BuildEffectContext | undefined,
  supportsById: ReadonlyMap<string, SupportDefinition>,
): readonly BuildEffect[] {
  return (context?.plan.skillSlots ?? []).flatMap((slot) => {
    const variant =
      slot.id === context?.currentSlot?.id ? context.currentSlot : getActiveSupportVariant(slot);
    const skillIds = [slot.skillId, ...(variant?.socketedSkillIds ?? [])];
    const fromSkills = skillIds.flatMap((id): BuildEffect[] => {
      const skill = id ? context?.skillsById?.get(id) : undefined;
      const rule = skill && getSkillEffect(skill);
      return rule
        ? [{ ...rule, source: toSource("skill", skill, slot.id) }]
        : [];
    });
    const fromSupports = (variant?.supportIds ?? []).flatMap((id): BuildEffect[] => {
      const support = supportsById.get(id);
      const explosion = support && getKillExplosion(support);
      return explosion
        ? [{
            ...onKill("explosion", "supportedSkill", explosion.state),
            source: toSource("support", support, slot.id),
          }]
        : [];
    });
    return [...fromSkills, ...fromSupports];
  });
}

function toSource(
  kind: BuildEffect["source"]["kind"],
  { id, localizedName }: SkillDefinition | SupportDefinition,
  slotId: string,
): BuildEffect["source"] {
  return { kind, id, name: localizedName, slotId };
}

/**
 * Whether each kill that triggers the support with this skill also triggers the effect.
 *
 * Effects of other supports never do: they only follow what their own skill kills or afflicts.
 * Within a slot, no two supports share a state, and a support cannot cover itself.
 */
function isTriggeredBySameKill(
  { trigger }: BuildEffect,
  { state, needs }: KillExplosion,
  { skillTypes }: SkillDefinition,
): boolean {
  if (trigger.state !== undefined && trigger.state !== state) return false;
  // Kills by minions, totems and illusions are not proven to count as yours.
  if (PROXY_TYPES.some((type) => skillTypes.includes(type))) return false;
  switch (trigger.by) {
    case "you":
      return true;
    // If the support only needs the state, something else may kill, e.g. a spell.
    case "attackHit":
      return needs === "hit" && skillTypes.includes("Attack") && !skillTypes.includes("Herald");
    case "supportedSkill":
      return false;
  }
}

/**
 * Effects of the build that already do what this support does, at the same moment and for the same
 * purpose. The only place that decides on overlaps, for the support card and the comparison of
 * variants alike. Empty as soon as one of the supported skills gives the support a kill of its own.
 */
export function findCoveringEffects(
  support: Pick<SupportDefinition, "id">,
  /** All skills that the support works on. */
  supportedSkills: readonly SkillDefinition[],
  effects: readonly BuildEffect[],
): readonly BuildEffect[] {
  const explosion = getKillExplosion(support);
  const killers = supportedSkills.filter(({ skillTypes }) => skillTypes.includes("Hit"));
  if (!explosion || killers.length === 0) return [];
  const covering = effects.filter((effect) =>
    killers.every((skill) => isTriggeredBySameKill(effect, explosion, skill)),
  );
  // The same skill in two slots is one source.
  return [...new Map(covering.map((effect) => [effect.source.id, effect])).values()];
}
