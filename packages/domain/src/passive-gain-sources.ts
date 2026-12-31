import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type { GeneratedTreeDataset, PassiveNode } from "./data-types.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import { readIncreasedDamage } from "./passive-damage-gain.js";
import {
  assessPassives,
  buildPassiveConditionContext,
  parsePassiveStatLine,
} from "./passive-fit.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import { evaluateRouteProgress, planPassiveRoute } from "./passive-route.js";
import { readGainedDamage, type GainedDamage } from "./passive-stat-effects.js";
import { assessSurvival } from "./passive-survival.js";

/** Extra damage ("gained as") that a planned notable gives to the player's hits. */
export interface PassiveGain extends GainedDamage {
  /** The skill has to belong to all of these forms, e.g. "Shapeshift". */
  readonly forms: readonly string[];
}

/** What the planned notables add to the damage of the player's skills. Plain data, comparable as JSON. */
export interface PlannedPassiveBonuses {
  readonly gains: readonly PassiveGain[];
  /** Increased damage that every attack of the player has at any time, in percent. */
  readonly attackIncrease: number;
}

/** PoB2 drops who is meant in e.g. "Skills that have consumed a Frenzy Charge Gain ...". */
const PLAYER_GAIN_RE = /^(?:(?:attacks|spells)\s+)?gain\s/i;

/**
 * Increased damage of a line for all attacks. Leaves out bonuses to one damage type, weapon, or
 * skill type, and those with a condition: not every attack has them. "Reduced" always counts, so
 * that the sum is certain.
 */
function readAttackIncrease(stat: string): number {
  const line = readIncreasedDamage(stat);
  if (typeof line !== "object" || line.scopes.includes("spell")) return 0;
  const { value, scopes, skillTypes, damageType, weapon, enemyStates, clauses } = line;
  const isLimited =
    scopes.some((scope) => scope !== "attack") ||
    skillTypes.length + enemyStates.length + clauses.length > 0 ||
    damageType !== undefined ||
    weapon !== undefined;
  return value > 0 && isLimited ? 0 : value;
}

/**
 * Whether planning this node can change `PlannedPassiveBonuses` for any class. Needs no build, so
 * the app can tell from the marks alone whether it has to load the tree.
 */
export function isDamageBonusNotable(
  node: PassiveNode,
  statEffects: GeneratedTreeDataset["statEffects"],
): boolean {
  if (node.kind !== "notable") return false;
  const variants = Object.values(node.classVariants ?? {});
  return [...node.stats, ...variants.flatMap(({ stats }) => stats ?? [])].some((stat) => {
    const effects = statEffects?.[stat];
    if (!effects) return false;
    return (
      (PLAYER_GAIN_RE.test(stat) && readGainedDamage(effects).length > 0) ||
      readAttackIncrease(stat) !== 0
    );
  });
}

/** Notables marked "must" that the recommended route pays for within the point limit. */
export function collectPlannedNotableIds(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
): readonly number[] {
  const input = { tree, buildPlan, catalog };
  // The ratings decide the order of the route, so they have to be the same as in the tree planner.
  const route = planPassiveRoute({
    tree,
    buildPlan,
    fits: assessPassives(input).fits,
    survival: assessSurvival(input).fits,
  });
  const { reachedNodeIds } = evaluateRouteProgress(route, buildPlan.passivePlan?.pointLimit);
  const reached = new Set([...reachedNodeIds, ...route.alreadyOwned]);
  return (buildPlan.passivePlan?.marks ?? [])
    .filter(
      ({ nodeId, priority }) =>
        priority === "must" &&
        reached.has(nodeId) &&
        tree.getNodeById(nodeId)?.kind === "notable",
    )
    .map(({ nodeId }) => nodeId);
}

/**
 * Reads the damage bonuses of the planned notables. Only lines that PoB2 interprets count. Extra
 * damage with a condition is left out, except for the form, which each skill can be checked for.
 */
export function collectPlannedPassiveBonuses(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
): PlannedPassiveBonuses {
  const context = buildPassiveConditionContext(buildPlan, catalog, tree);
  const gains: PassiveGain[] = [];
  let attackIncrease = 0;
  for (const nodeId of collectPlannedNotableIds(tree, buildPlan, catalog)) {
    const node = tree.getNodeById(nodeId)!;
    const { stats } = resolvePassiveNodeForClass(node, buildPlan.meta.className);
    for (const [index, stat] of stats.entries()) {
      const { known, conditions } = parsePassiveStatLine(stat, index, context);
      if (!known) continue;
      attackIncrease += readAttackIncrease(stat);
      if (!PLAYER_GAIN_RE.test(stat)) continue;
      const forms = conditions.flatMap(({ kind, value }) =>
        kind === "form" && value !== undefined ? [value] : [],
      );
      if (forms.length < conditions.length) continue;
      for (const gain of readGainedDamage(context.statEffects?.[stat] ?? [])) {
        gains.push({ ...gain, forms });
      }
    }
  }
  return { gains, attackIncrease: Math.max(0, attackIncrease) };
}

