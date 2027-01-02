import { planAscendancyPoints } from "./ascendancy-points.js";
import type { BuildPlan } from "./build-plan-types.js";
import type { ComboCatalog } from "./combo-types.js";
import type { GeneratedTreeDataset, MechanicTag, PassiveNode } from "./data-types.js";
import type { LocalizedText } from "./i18n.js";
import type { PassiveTreeIndex } from "./notable-advisor.js";
import { readIncreasedDamage } from "./passive-damage-gain.js";
import { EMPOWERED_ATTACKS } from "./empowered-attacks.js";
import {
  assessPassivesInSteps,
  buildSlotProfiles,
  lineMatchesSlotConstraints,
  parsePassiveStatLine,
  parsePassiveStatLines,
  type BuildConditionContext,
  type ParsedPassiveStatLine,
} from "./passive-fit.js";
import { resolvePassiveNodeForClass } from "./passive-node.js";
import {
  IMMOBILISED_STATE,
  IMMOBILISING_MECHANICS,
  analyzePassiveSentences,
  collectBuildTraits,
  isMechanicTag,
  reachesSlot,
  splitStatSentences,
} from "./passive-reach.js";
import {
  evaluateRouteProgress,
  getPassiveRouteKey,
  planPassiveRouteInSteps,
  type PassiveRoute,
  type Steps,
} from "./passive-route.js";
import {
  readGainedDamage,
  readUptimeBonuses,
  type GainedDamage,
  type UptimeBonus,
} from "./passive-stat-effects.js";
import {
  ELEMENTAL_AILMENT_MECHANICS,
  PREVENTABLE_MECHANICS,
  type PlannedPassiveName,
} from "./support-ranking.js";
import { finishSteps } from "./passive-steiner.js";
import { assessSurvivalInSteps } from "./passive-survival.js";

interface PlannedBonusOrigin {
  /** Name of the ascendancy node that gives the bonus. Missing for notables of the main tree. */
  readonly ascendancyNode?: LocalizedText;
}

/** Extra damage ("gained as") that a planned passive gives to the player's hits. */
export interface PassiveGain extends GainedDamage, PlannedBonusOrigin {
  /** The skill has to belong to all of these forms, e.g. "Shapeshift". */
  readonly forms: readonly string[];
}

/** Faster cooldown recovery or longer duration from a planned passive. */
export interface PassiveUptimeBonus extends UptimeBonus, PlannedBonusOrigin {
  /** As in `PassiveGain`. */
  readonly forms: readonly string[];
}

/** A planned passive that strengthens a state of enemies or only works with it. */
export interface PassiveMechanicUse {
  readonly notable: PlannedPassiveName;
  readonly mechanics: readonly MechanicTag[];
  /** The line names a group such as "Ailments", so it still works with any one of `mechanics`. */
  readonly isGroup: boolean;
  /** Only these skill slots gain from it. Without it, the state may come from any skill. */
  readonly slotIds?: readonly string[];
}

/** What the planned notables and ascendancy nodes mean for the supports of the player's skills. Plain data, comparable as JSON. */
export interface PlannedPassiveBonuses {
  readonly gains: readonly PassiveGain[];
  /** Increased damage that every attack of the player has at any time, in percent. */
  readonly attackIncrease: number;
  /** Ascendancy nodes with a part in `attackIncrease`. */
  readonly attackIncreaseNodes?: readonly LocalizedText[];
  readonly uptime: readonly PassiveUptimeBonus[];
  readonly mechanicUses: readonly PassiveMechanicUse[];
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

/** The value grows with something the planner does not count. */
const VARIABLE_VALUE_RE = /\b(?:per|each|up\s+to)\b/i;

const readUptime = (
  stat: string,
  statEffects: GeneratedTreeDataset["statEffects"],
): readonly UptimeBonus[] =>
  VARIABLE_VALUE_RE.test(stat) ? [] : readUptimeBonuses(statEffects?.[stat] ?? []);

/** "if you've Chilled an Enemy Recently", "per Enemy you've Frozen in the past 8 seconds" */
const CAUSED_STATE_RE =
  /\byou(?:'ve|\s+have)\s+(\w+)\s+an\s+enemy\b|\benemy\s+you(?:'ve|\s+have)\s+(\w+)\b/i;
const MECHANIC_BY_PARTICIPLE: Readonly<Record<string, MechanicTag>> = {
  chilled: "Chill",
  electrocuted: "Electrocute",
  frozen: "Freeze",
  ignited: "Ignite",
  pinned: "Pin",
  poisoned: "Poison",
  shocked: "Shock",
  stunned: "Stun",
};
/** "affected by Elemental Ailments", "for each type of Elemental Ailment on Enemy" */
const ELEMENTAL_AILMENT_STATE_RE =
  /\baffected\s+by\s+elemental\s+ailments\b|\belemental\s+ailment\s+on\s+enem(?:y|ies)\b/i;

type MechanicNeed = Pick<PassiveMechanicUse, "mechanics" | "isGroup"> & {
  /** The skill itself has to cause it, because the line strengthens its effect. */
  readonly isOwnEffect: boolean;
};

/** Mechanics that a line strengthens and states of enemies it needs, if a support can prevent them. */
function readMechanicNeeds({
  known,
  isDrawback,
  offensiveEffects,
  conditions,
  raw,
}: ParsedPassiveStatLine): readonly MechanicNeed[] {
  if (!known || isDrawback) return [];
  const needs: MechanicNeed[] = [];
  const named = new Set<MechanicTag>();
  const group = new Set<MechanicTag>();
  for (const { mechanic, isGroupMember } of offensiveEffects) {
    if (mechanic) (isGroupMember ? group : named).add(mechanic);
  }
  for (const [mechanics, isGroup] of [[named, false], [group, true]] as const) {
    if (mechanics.size > 0) needs.push({ mechanics: [...mechanics], isGroup, isOwnEffect: true });
  }
  const states = conditions.flatMap(({ kind, value }) =>
    kind === "state" && isMechanicTag(value) ? [value] : [],
  );
  const caused = CAUSED_STATE_RE.exec(raw);
  const causedState = MECHANIC_BY_PARTICIPLE[(caused?.[1] ?? caused?.[2] ?? "").toLowerCase()];
  if (causedState) states.push(causedState);
  if (states.length > 0) needs.push({ mechanics: states, isGroup: false, isOwnEffect: false });
  if (conditions.some(({ kind, value }) => kind === "state" && value === IMMOBILISED_STATE)) {
    needs.push({ mechanics: IMMOBILISING_MECHANICS, isGroup: true, isOwnEffect: false });
  }
  if (ELEMENTAL_AILMENT_STATE_RE.test(raw)) {
    needs.push({ mechanics: ELEMENTAL_AILMENT_MECHANICS, isGroup: true, isOwnEffect: false });
  }
  // A group with a member that no support prevents always keeps working.
  return needs.filter(({ mechanics, isGroup }) =>
    isGroup
      ? mechanics.every((mechanic) => PREVENTABLE_MECHANICS.has(mechanic))
      : mechanics.some((mechanic) => PREVENTABLE_MECHANICS.has(mechanic)),
  );
}

/** For questions about a line that do not depend on the build. */
const NO_BUILD: Omit<BuildConditionContext, "statEffects"> = {
  className: "",
  importedNodeIds: new Set(),
  forms: new Set(),
  hasShapeshiftDamageSkill: false,
  weapons: new Set(),
  hasShieldSkill: false,
  hasTotemSkill: false,
  hasMinionSkill: false,
  hasCompanionSkill: false,
  producedMechanics: new Map(),
  consumedMechanics: new Set(),
  hasEmpoweredAttack: false,
  circumstanceTopics: new Set(),
};

/**
 * Whether marking or allocating this notable can change `PlannedPassiveBonuses` for any class. Needs
 * no build, so the app can tell from the plan alone whether it has to load the tree.
 */
export function isSupportRelevantNotable(
  node: PassiveNode,
  statEffects: GeneratedTreeDataset["statEffects"],
): boolean {
  if (node.kind !== "notable") return false;
  const variants = Object.values(node.classVariants ?? {});
  const sentences = [node, ...variants].flatMap(({ stats }) => splitStatSentences(stats ?? []));
  return sentences.some(({ text: stat }) => {
    const effects = statEffects?.[stat];
    if (!effects) return false;
    return (
      (PLAYER_GAIN_RE.test(stat) && readGainedDamage(effects).length > 0) ||
      readAttackIncrease(stat) !== 0 ||
      readUptime(stat, statEffects).length > 0 ||
      readMechanicNeeds(parsePassiveStatLine(stat, 0, { ...NO_BUILD, statEffects })).length > 0
    );
  });
}

/** Keeps the last route, so that it is only calculated again when something it depends on changes. */
export interface PlannedRouteCache {
  last?: {
    readonly tree: PassiveTreeIndex;
    readonly key: string;
    readonly route: PassiveRoute;
  };
}

/** `collectPlannedNotableIdsInSteps` in one go. */
export function collectPlannedNotableIds(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
): readonly number[] {
  return finishSteps(collectPlannedNotableIdsInSteps(tree, buildPlan, catalog));
}

/**
 * Allocated notables, and those marked "must" that the recommended route pays for within the point
 * limit. Each only once.
 */
export function* collectPlannedNotableIdsInSteps(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
  cache: PlannedRouteCache = {},
): Steps<readonly number[]> {
  const isNotable = (nodeId: number) => tree.getNodeById(nodeId)?.kind === "notable";
  const allocated = buildPlan.meta.importedNodeIds.filter(isNotable);
  // Only marks need the route, which takes long to calculate.
  if (!buildPlan.passivePlan?.marks.some(({ priority }) => priority === "must")) {
    return [...new Set(allocated)];
  }
  const input = { tree, buildPlan, catalog };
  // The ratings decide the order of the route, so they have to be the same as in the tree planner.
  const { fits } = yield* assessPassivesInSteps(input);
  yield;
  const { fits: survival } = yield* assessSurvivalInSteps(input);
  yield;
  const routeInput = { tree, buildPlan, fits, survival };
  const key = getPassiveRouteKey(routeInput);
  if (cache.last?.tree !== tree || cache.last.key !== key) {
    cache.last = { tree, key, route: yield* planPassiveRouteInSteps(routeInput) };
  }
  const { route } = cache.last;
  const { reachedNodeIds } = evaluateRouteProgress(route, buildPlan.passivePlan.pointLimit);
  const reached = new Set([...reachedNodeIds, ...route.alreadyOwned]);
  const marked = buildPlan.passivePlan.marks
    .filter(
      ({ nodeId, priority }) =>
        priority === "must" && reached.has(nodeId) && isNotable(nodeId),
    )
    .map(({ nodeId }) => nodeId);
  return [...new Set([...allocated, ...marked])];
}

interface PlannedPassive {
  readonly name: LocalizedText;
  readonly stats: readonly string[];
  readonly isAscendancy: boolean;
  /** Only works with one weapon set, and the planner does not know which skills use it. */
  readonly isForOneWeaponSet: boolean;
}

/**
 * All allocated nodes of the ascendancy plan, also the small ones on the way. Picks beyond the
 * points, and those of another ascendancy, do not count.
 */
export function listPlannedAscendancyNodes(
  tree: PassiveTreeIndex,
  { ascendancyPlan, meta: { ascendancyName } }: BuildPlan,
): PlannedPassive[] {
  if (!ascendancyPlan) return [];
  const { nodes, choiceIds } = planAscendancyPoints({
    tree,
    ascendancyName,
    picks: ascendancyPlan.picks,
  });
  return nodes.map(({ nodeId }) => {
    const node = resolvePassiveNodeForClass(tree.getNodeById(nodeId)!, ascendancyName);
    // An option with a node of its own is allocated itself.
    const choice = node.choices?.find(
      ({ id, ownNode }) => !ownNode && id === choiceIds.get(nodeId),
    );
    const { name, localizedName, stats } = choice ?? node;
    return {
      name: localizedName ?? { en: name },
      stats,
      isAscendancy: true,
      isForOneWeaponSet: node.onePerWeaponSet === true,
    };
  });
}

function listPlannedNotables(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  nodeIds: readonly number[],
): PlannedPassive[] {
  return nodeIds.map((nodeId) => {
    const { name, localizedName, stats } = resolvePassiveNodeForClass(
      tree.getNodeById(nodeId)!,
      buildPlan.meta.className,
    );
    return {
      name: localizedName ?? { en: name },
      stats,
      isAscendancy: false,
      isForOneWeaponSet: false,
    };
  });
}

/** Conditions of a line that the build can never meet, e.g. a weapon that no skill uses. */
const BUILD_CONDITION_KINDS: ReadonlySet<string> = new Set([
  "companion", "form", "minion", "shield", "totem", "weapon",
]);

/** `collectPlannedPassiveBonusesInSteps` in one go. May take more than a hundred milliseconds. */
export function collectPlannedPassiveBonuses(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
): PlannedPassiveBonuses {
  return finishSteps(collectPlannedPassiveBonusesInSteps(tree, buildPlan, catalog));
}

/**
 * Reads what the planned notables and ascendancy nodes mean for supports. The choice of an
 * ascendancy alone changes nothing. Only lines that PoB2 interprets count. Extra
 * damage and uptime with a condition are left out, except for the form, which each skill can be
 * checked for.
 */
export function* collectPlannedPassiveBonusesInSteps(
  tree: PassiveTreeIndex,
  buildPlan: BuildPlan,
  catalog: ComboCatalog,
  /** Pass the same object for every calculation of an app. */
  cache?: PlannedRouteCache,
): Steps<PlannedPassiveBonuses> {
  const nodeIds = yield* collectPlannedNotableIdsInSteps(tree, buildPlan, catalog, cache);
  yield;
  const { slots, context } = buildSlotProfiles(buildPlan, catalog, tree);
  const traits = collectBuildTraits({ buildPlan, catalog });
  const gains: PassiveGain[] = [];
  const uptime: PassiveUptimeBonus[] = [];
  const mechanicUses: PassiveMechanicUse[] = [];
  const attackIncreaseNodes: LocalizedText[] = [];
  let attackIncrease = 0;
  const planned = [
    ...listPlannedNotables(tree, buildPlan, nodeIds),
    ...listPlannedAscendancyNodes(tree, buildPlan),
  ];
  for (const { name, stats, isAscendancy, isForOneWeaponSet } of planned) {
    yield;
    const origin: PlannedBonusOrigin = isAscendancy ? { ascendancyNode: name } : {};
    const lines = parsePassiveStatLines(stats, context);
    const sentences = analyzePassiveSentences(stats, lines, traits);
    for (const line of lines) {
      const { raw: stat, known, conditions, statIndex } = line;
      const isImpossible = conditions.some(
        ({ kind, value, state }) =>
          state === "missing" &&
          (BUILD_CONDITION_KINDS.has(kind) || value === EMPOWERED_ATTACKS),
      );
      const needs = isImpossible ? [] : readMechanicNeeds(line);
      if (needs.length > 0) {
        const slotIds = slots
          .filter(
            (slot) =>
              [slot, ...slot.secondaryEffects].some((skill) =>
                lineMatchesSlotConstraints(line, skill),
              ) &&
              sentences.some(
                (sentence) =>
                  sentence.statIndexes.includes(statIndex) &&
                  reachesSlot(sentence, slot.slot.id, traits),
              ),
          )
          .map(({ slot }) => slot.id);
        for (const { isOwnEffect, ...need } of slotIds.length > 0 ? needs : []) {
          mechanicUses.push({
            notable: isAscendancy ? { ...name, isAscendancy } : name,
            ...need,
            ...(isOwnEffect ? { slotIds } : {}),
          });
        }
      }

      if (isForOneWeaponSet) continue;
      const forms = conditions.flatMap(({ kind, value }) =>
        kind === "form" && value !== undefined ? [value] : [],
      );
      const hasOnlyForms = forms.length === conditions.length;
      if (hasOnlyForms) {
        for (const bonus of readUptime(stat, context.statEffects)) {
          uptime.push({ ...bonus, forms, ...origin });
        }
      }
      if (!known) continue;
      const increase = readAttackIncrease(stat);
      attackIncrease += increase;
      if (isAscendancy && increase > 0) attackIncreaseNodes.push(name);
      if (!PLAYER_GAIN_RE.test(stat) || !hasOnlyForms) continue;
      for (const gain of readGainedDamage(context.statEffects?.[stat] ?? [])) {
        gains.push({ ...gain, forms, ...origin });
      }
    }
  }
  return {
    gains,
    attackIncrease: Math.max(0, attackIncrease),
    ...(attackIncreaseNodes.length > 0 ? { attackIncreaseNodes } : {}),
    uptime,
    mechanicUses,
  };
}

