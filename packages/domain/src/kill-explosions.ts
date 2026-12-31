import type { MechanicTag, SupportDefinition } from "./data-types.js";
import type { DamageElementTag } from "./support-ranking.js";

/** Explosion around an enemy that dies in a certain state, e.g. while Frozen. */
export interface KillExplosion {
  /** State the enemy has to die in. */
  readonly state: MechanicTag;
  /**
   * "hit": the supported skill deals the Killing Blow, anyone may cause the state.
   * "state": the supported skill causes the state, anyone may kill.
   */
  readonly needs: "hit" | "state";
  /** The support itself lets this damage cause the state. */
  readonly stateFromDamage?: DamageElementTag;
  /** Absent if the data has no fixed share of the enemy's Life. */
  readonly damage?: {
    readonly type: DamageElementTag;
    /** Percent of the slain enemy's maximum Life, for each explosion. */
    readonly lifePercent: number;
    readonly explosions?: number;
    readonly chancePercent?: number;
    readonly delaySeconds?: number;
  };
}

/**
 * The values are in the skills these supports grant (`additionalGrantedEffectId1`
 * in PoB2's `Gems.lua`), which `supports.json` does not contain. PoB2 only
 * assumes a value for Bone Shrapnel, and Bursting Plague depends on the Poison.
 */
const KILL_EXPLOSIONS: Readonly<Record<string, KillExplosion>> = {
  FrozenSpiteSupport: {
    state: "Freeze",
    needs: "hit",
    damage: { type: "cold", lifePercent: 10, explosions: 3, delaySeconds: 1.5 },
  },
  BoneShrapnelSupport: { state: "Pin", needs: "hit" },
  FieryDeathSupport: {
    state: "Ignite",
    needs: "state",
    damage: { type: "fire", lifePercent: 10, chancePercent: 60 },
  },
  EonyrsThunderSupport: {
    state: "Electrocute",
    needs: "state",
    stateFromDamage: "lightning",
    damage: { type: "lightning", lifePercent: 15, delaySeconds: 0.4 },
  },
  SupportBurstingPlague: { state: "Poison", needs: "state" },
};

/**
 * Explosions of enemies that die to the supported skill. They help against
 * groups, but do not make the skill itself stronger.
 */
export function getKillExplosion(
  support: Pick<SupportDefinition, "id">,
): KillExplosion | undefined {
  return KILL_EXPLOSIONS[support.id];
}
